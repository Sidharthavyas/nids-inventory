'use client';

// Due-date and aim-to-finish reminders.
// In the Android app they are real notifications scheduled on the phone (Capacitor Local
// Notifications), so they ring even when the app is closed. In a browser nothing can ring
// while the page is closed, so the website only shows them on the Reminders page/dashboard.

import { orderRef, toISODate } from '@/lib/customers';
import { isNativeApp, nativePlugin } from '@/lib/native';

const SETTINGS_KEY = 'nids-reminders';
const CHANNEL_ID = 'nids-reminders';
// Android allows plenty, but there is no point scheduling months ahead; the list is
// rebuilt every time the app opens.
const MAX_SCHEDULED = 64;

export const DEFAULT_SETTINGS = { enabled: true, time: '09:00', daysBefore: 1 };

export function loadSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null');
    return saved ? { ...DEFAULT_SETTINGS, ...saved } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode etc.: settings just won't be remembered.
  }
}

// True inside the Android app (where reminders can ring).
export function canNotify() {
  return isNativeApp();
}

// Never return the plugin itself from an async function (see lib/native.js); pass it on instead.
async function notifications() {
  return nativePlugin('LocalNotifications');
}

// A yyyy-mm-dd day at hh:mm in the phone's own time.
function at(iso, time) {
  const [y, m, d] = iso.split('-').map(Number);
  const [hh, mm] = String(time || '09:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
}

function shiftDays(iso, by) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + by));
  return date.toISOString().slice(0, 10);
}

// Stable small integer id, so the same reminder always gets the same id.
function idFor(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 2000000000) + 1;
}

function whenText(days) {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return 'in ' + days + ' days';
}

/**
 * Every reminder still to come for these orders, soonest first.
 * Only Pending orders get them: once an order is Completed it is made, so the
 * finish-by and aim-to-finish dates no longer matter.
 */
export function upcomingReminders(orders, settings = DEFAULT_SETTINGS, now = new Date()) {
  const list = [];
  const before = Math.max(0, Math.min(7, Number(settings.daysBefore) || 0));
  const offsets = before > 0 ? [before, 0] : [0];

  for (const o of orders || []) {
    if ((o.status || 'Pending') !== 'Pending') continue;
    const item = String(o.itemName || '').split('\n')[0];
    const kinds = [
      ['due', toISODate(o.dueDate), 'Due'],
      ['aim', toISODate(o.completionDate), 'Aim to finish'],
    ];
    for (const [kind, day, label] of kinds) {
      if (!day) continue;
      for (const offset of offsets) {
        const fireAt = at(shiftDays(day, -offset), settings.time);
        if (fireAt <= now) continue;
        list.push({
          id: idFor(String(o._id) + ':' + kind + ':' + offset),
          orderId: String(o._id),
          name: o.name,
          item,
          kind,
          day,
          fireAt,
          title: (kind === 'due' ? '🧶 ' : '🎯 ') + label + ' ' + whenText(offset) + ': ' + o.name,
          body: [orderRef(o), item].filter(Boolean).join(' · '),
        });
      }
    }
  }
  return list.sort((a, b) => a.fireAt - b.fireAt);
}

async function ensureChannel(plugin) {
  try {
    await plugin.createChannel({
      id: CHANNEL_ID,
      name: 'Order reminders',
      description: 'Due dates and aim-to-finish dates',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#E8A0A8',
    });
  } catch {
    // Older Android has no channels; that's fine.
  }
}

// Asks for notification permission if needed. Returns true when reminders can be shown.
export async function ensurePermission(plugin, ask = true) {
  let status = await plugin.checkPermissions();
  if (status.display === 'prompt' || status.display === 'prompt-with-rationale') {
    if (!ask) return false;
    status = await plugin.requestPermissions();
  }
  return status.display === 'granted';
}

// Whether Android currently lets us ring at the exact minute ("Alarms & reminders").
// Asking for exact alarms without it makes the plugin open that settings screen on every
// schedule, so without it reminders use normal timing (may be a few minutes late) and the
// Reminders page offers the setting instead.
async function exactAllowed(plugin) {
  try {
    const status = await plugin.checkExactNotificationSetting();
    return status && status.exact_alarm === 'granted';
  } catch {
    return false;
  }
}

// Replaces every scheduled Nids reminder with a fresh set built from the orders.
export async function scheduleReminders(orders, { ask = true } = {}) {
  const { plugin } = await notifications();
  if (!plugin) return { native: false };
  const settings = loadSettings();

  const pending = await plugin.getPending().catch(() => ({ notifications: [] }));
  const ours = (pending.notifications || []).filter((n) => n.extra && n.extra.nids);
  if (ours.length) await plugin.cancel({ notifications: ours.map((n) => ({ id: n.id })) });

  if (!settings.enabled) return { native: true, scheduled: 0, enabled: false };
  if (!(await ensurePermission(plugin, ask))) return { native: true, scheduled: 0, permission: false };
  await ensureChannel(plugin);

  const exact = await exactAllowed(plugin);
  const list = upcomingReminders(orders, settings).slice(0, MAX_SCHEDULED);
  if (list.length) {
    await plugin.schedule({
      notifications: list.map((r) => ({
        isExactNotification: exact,
        id: r.id,
        title: r.title,
        body: r.body,
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_yarn',
        iconColor: '#C97C86',
        autoCancel: true,
        schedule: { at: r.fireAt, allowWhileIdle: true },
        extra: { nids: true, orderId: r.orderId },
      })),
    });
  }
  return { native: true, scheduled: list.length, next: list[0] || null };
}

// A notification a few seconds from now, to check sound and permission.
export async function testReminder() {
  const { plugin } = await notifications();
  if (!plugin) return false;
  if (!(await ensurePermission(plugin, true))) return false;
  await ensureChannel(plugin);
  const exact = await exactAllowed(plugin);
  await plugin.schedule({
    notifications: [
      {
        isExactNotification: exact,
        id: 1,
        title: '🧶 Test reminder',
        body: 'Order reminders will look like this.',
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_yarn',
        iconColor: '#C97C86',
        schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
        extra: { nids: true },
      },
    ],
  });
  return true;
}

// Fetches the open orders and reschedules. Used on app start and after an order changes.
export async function refreshReminders(options) {
  if (!isNativeApp()) return { native: false };
  const response = await fetch('/api/reminders', { cache: 'no-store' });
  if (!response.ok) return { native: true, error: true };
  return scheduleReminders(await response.json(), options);
}

// Opens Android's "Alarms & reminders" setting so reminders ring on time.
export async function openExactAlarmSetting() {
  const { plugin } = await notifications();
  if (plugin) await plugin.changeExactNotificationSetting();
}

// Tapping a reminder calls onTap(orderId). Returns a function that stops listening.
export async function listenForTaps(onTap) {
  const { plugin } = await notifications();
  if (!plugin) return () => {};
  const handle = await plugin.addListener('localNotificationActionPerformed', (action) => {
    const extra = action && action.notification && action.notification.extra;
    if (extra && extra.orderId) onTap(extra.orderId);
  });
  return () => handle.remove();
}

// Pages call this after saving an order so the phone's reminders follow along.
export function ordersChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('nids:orders-changed'));
}
