// Keeps one Google Calendar event per order "due date". Server only.
//
// Idempotency comes from three things:
//   • The event id is derived from the order id ("nids" + Mongo id), so Google itself
//     refuses a second event for the same order — even if we crash between the API call
//     and saving the id.
//   • A fingerprint of the last written event is stored on the order; an unchanged order
//     makes no API call at all, so running sync twice changes nothing.
//   • "Sync now" also lists every event tagged source=nids-inventory and deletes any that
//     no order wants any more (deleted orders, leftovers from failed calls).
//
// Nothing here ever throws to the caller: a calendar failure is recorded on the order
// (calendarSync.status = 'failed') and retried later. Orders are always saved first.

import crypto from 'node:crypto';
import Customer from '@/models/Customer';
import { calendarConfig, upsertEvent, deleteEvent, listTaggedEvents } from '@/lib/googleCalendar';
import { money } from '@/lib/helpers';
import {
  PAYMENT_MODE_LABELS,
  PAYMENT_STATUS_LABELS,
  amountReceived,
  balance,
  formatDate,
  nextDayISO,
  orderRef,
  orderTotal,
  paymentModeOf,
  paymentStatus,
  toISODate,
} from '@/lib/customers';

export const EVENT_SOURCE = 'nids-inventory';

// Only orders still being made need a "due" event. When an order is Completed (made),
// Delivered or Cancelled the deadline no longer matters, so its event is removed.
// Moving it back to Pending brings the same event back.
const STATUSES_WITH_EVENT = ['Pending'];

// How long a request handler waits for the calendar before answering. The order is already
// saved by then; anything unfinished is picked up by "Sync now" or the daily cron.
const INLINE_BUDGET_MS = 6000;

export function calendarEventId(order) {
  // Google event ids allow a–v and 0–9; a Mongo id is lowercase hex, so this is always valid.
  return 'nids' + String(order._id).toLowerCase();
}

function appUrl() {
  const explicit = String(process.env.NIDS_APP_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  const vercel = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  return vercel ? 'https://' + vercel.replace(/\/+$/, '') : '';
}

export function orderLink(order) {
  const base = appUrl();
  return base ? base + '/customers?order=' + String(order._id) : '';
}

function firstLine(value, max = 80) {
  const line = String(value || '').split('\n')[0].trim();
  return line.length > max ? line.slice(0, max - 1).trimEnd() + '…' : line;
}

function includeAmounts() {
  return String(process.env.GOOGLE_CALENDAR_SHOW_AMOUNTS || '').trim().toLowerCase() !== 'false';
}

/**
 * The event this order should have, or null when it should have none.
 * Only name, item, dates, status and money go in — never phone or address.
 */
export function buildEvent(order) {
  const due = toISODate(order.dueDate);
  if (!due || !STATUSES_WITH_EVENT.includes(order.status || 'Pending')) return null;

  const item = firstLine(order.itemName) || 'Order';
  const customer = firstLine(order.name, 40) || 'Customer';
  const mode = paymentModeOf(order);
  const ref = orderRef(order);
  const link = orderLink(order);

  const lines = [
    'Order: ' + ref,
    'Item: ' + String(order.itemName || '').trim().slice(0, 500),
    'Customer: ' + customer,
    'Due (finish by): ' + formatDate(due, true),
    'Status: ' + (order.status || 'Pending'),
    'Payment: ' + PAYMENT_MODE_LABELS[mode] + ' · ' + PAYMENT_STATUS_LABELS[paymentStatus(order)],
  ];
  if (includeAmounts()) {
    lines.push(
      'Total: ' + money(orderTotal(order)) + ' · Paid: ' + money(amountReceived(order)) + ' · ' +
        (mode === 'COD' ? 'Collect on delivery: ' : 'Balance: ') + money(balance(order))
    );
  }
  if (link) lines.push('', 'Open in Nids Inventory: ' + link);
  lines.push('', 'Added by Nids Inventory. Edit the order there — changes made here are overwritten.');

  const event = {
    summary: '🧶 Nids Order Due — ' + item + ' — ' + customer,
    description: lines.join('\n'),
    start: { date: due },
    end: { date: nextDayISO(due) },
    transparency: 'transparent',
    extendedProperties: {
      private: { source: EVENT_SOURCE, nidsOrderId: String(order._id), nidsOrderRef: ref },
    },
  };
  if (link) event.source = { title: 'Nids Inventory · ' + ref, url: link };
  return event;
}

function fingerprint(calendarId, event) {
  if (!event) return 'none';
  return crypto.createHash('sha1').update(calendarId + '\n' + JSON.stringify(event)).digest('hex').slice(0, 20);
}

function cleanError(error) {
  return String((error && error.message) || error || 'Unknown error').slice(0, 300);
}

async function saveState(orderId, set, inc) {
  // timestamps: false — a sync must not change updatedAt, which the Completed page sorts by.
  const update = { $set: set };
  if (inc) update.$inc = inc;
  await Customer.updateOne({ _id: orderId }, update, { timestamps: false });
}

/**
 * Bring one order's calendar event in line with the order.
 * Returns { status, error? } where status is one of:
 *   disabled · unchanged · synced · removed · none · failed
 */
export async function syncOrderCalendar(order, options = {}) {
  try {
    return await syncOrderCalendarUnguarded(order, options);
  } catch (error) {
    // Last line of defence: a bug here must never turn a saved order into an error response.
    console.error('[calendar] unexpected sync error', error);
    return { status: 'failed', error: cleanError(error) };
  }
}

async function syncOrderCalendarUnguarded(order, { force = false } = {}) {
  const config = calendarConfig();
  if (!config.enabled) return { status: 'disabled', error: config.problem };
  if (!order || !order._id) return { status: 'failed', error: 'Order not found.' };

  const state = order.calendarSync || {};
  const eventId = calendarEventId(order);
  const event = buildEvent(order);
  const hash = fingerprint(config.calendarId, event);

  const settled = ['synced', 'removed', 'none'].includes(state.status);
  if (!force && settled && state.hash === hash && state.calendarId === config.calendarId) {
    return { status: 'unchanged' };
  }

  const now = new Date();
  try {
    // The calendar was switched: take the event off the old one first (best effort).
    if (state.calendarId && state.calendarId !== config.calendarId && order.googleCalendarEventId) {
      await deleteEvent(state.calendarId, order.googleCalendarEventId).catch((error) =>
        console.error('[calendar] could not remove event from previous calendar', error)
      );
    }

    if (event) {
      await upsertEvent(config.calendarId, eventId, event);
      await saveState(order._id, {
        googleCalendarEventId: eventId,
        calendarSync: { status: 'synced', calendarId: config.calendarId, hash, error: '', attempts: 0, syncedAt: now, lastAttemptAt: now },
      });
      return { status: 'synced' };
    }

    // No event wanted. Delete one if it may exist (a previous success, or a failure that
    // might have got as far as creating it). Already gone is fine.
    const mayExist = Boolean(order.googleCalendarEventId) || ['synced', 'failed'].includes(state.status) || force;
    if (mayExist) await deleteEvent(config.calendarId, eventId);
    const status = mayExist ? 'removed' : 'none';
    await saveState(order._id, {
      googleCalendarEventId: null,
      calendarSync: { status, calendarId: config.calendarId, hash, error: '', attempts: 0, syncedAt: now, lastAttemptAt: now },
    });
    return { status };
  } catch (error) {
    console.error('[calendar] sync failed for order ' + String(order._id), error);
    const message = cleanError(error);
    await saveState(
      order._id,
      { 'calendarSync.status': 'failed', 'calendarSync.error': message, 'calendarSync.lastAttemptAt': now },
      { 'calendarSync.attempts': 1 }
    ).catch((saveError) => console.error('[calendar] could not record sync failure', saveError));
    return { status: 'failed', error: message };
  }
}

/**
 * For request handlers: sync, but never hold the response longer than INLINE_BUDGET_MS.
 * If Google is slow the order is still saved and the sync is left for a retry.
 */
export async function syncOrderCalendarInline(order) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(
      () => resolve({ status: 'pending', error: 'Google Calendar is slow to respond. Use "Sync now" to retry.' }),
      INLINE_BUDGET_MS
    );
  });
  try {
    return await Promise.race([syncOrderCalendar(order), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// The order was deleted: remove its event. Best effort; "Sync now" cleans up anything left.
export async function removeDeletedOrderEvent(order) {
  const config = calendarConfig();
  if (!config.enabled) return { status: 'disabled', error: config.problem };
  const calendarId = (order.calendarSync && order.calendarSync.calendarId) || config.calendarId;
  try {
    await deleteEvent(calendarId, calendarEventId(order));
    return { status: 'removed' };
  } catch (error) {
    console.error('[calendar] could not remove event for deleted order ' + String(order._id), error);
    return { status: 'failed', error: cleanError(error) };
  }
}

// Run fn over items, `limit` at a time, stopping new work once the deadline has passed.
async function eachLimited(items, limit, deadline, fn) {
  let index = 0;
  let started = 0;
  async function worker() {
    while (index < items.length && Date.now() < deadline) {
      const item = items[index];
      index += 1;
      started += 1;
      await fn(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return started;
}

function needsWork(order, calendarId) {
  const state = order.calendarSync || {};
  if (!['synced', 'removed', 'none'].includes(state.status)) return true;
  if (state.calendarId !== calendarId) return true;
  return state.hash !== fingerprint(calendarId, buildEvent(order));
}

function emptyCounts() {
  return { synced: 0, removed: 0, none: 0, unchanged: 0, failed: 0, pending: 0 };
}

/**
 * Sync a batch of orders (e.g. right after a sheet import) within a time budget.
 * Whatever does not fit is left for "Sync now" / the cron.
 */
export async function syncOrdersCalendar(orders, { budgetMs = INLINE_BUDGET_MS, concurrency = 4 } = {}) {
  const config = calendarConfig();
  const counts = emptyCounts();
  if (!config.enabled) return { configured: false, problem: config.problem, ...counts };

  const deadline = Date.now() + budgetMs;
  const started = await eachLimited(orders, concurrency, deadline, async (order) => {
    const result = await syncOrderCalendar(order);
    counts[result.status] = (counts[result.status] || 0) + 1;
  });
  counts.pending = orders.length - started;
  return { configured: true, ...counts };
}

/**
 * Full sync: every order that is out of date, then remove events no order wants.
 * Safe to run any number of times. `force` re-sends every order (e.g. after someone
 * deleted events by hand in Google Calendar).
 */
export async function syncAllOrders({ force = false, budgetMs = 45000, concurrency = 4 } = {}) {
  const config = calendarConfig();
  if (!config.enabled) return { configured: false, problem: config.problem };

  const deadline = Date.now() + budgetMs;
  const orders = await Customer.find().lean();
  const todo = force ? orders : orders.filter((order) => needsWork(order, config.calendarId));

  const counts = emptyCounts();
  const errors = [];
  const started = await eachLimited(todo, concurrency, deadline, async (order) => {
    const result = await syncOrderCalendar(order, { force });
    counts[result.status] = (counts[result.status] || 0) + 1;
    if (result.status === 'failed' && errors.length < 5) {
      errors.push({ order: orderRef(order), name: order.name, error: result.error });
    }
  });
  counts.pending = todo.length - started;
  counts.unchanged += orders.length - todo.length;

  // Clean-up pass: any Nids event on the calendar that no current order wants.
  let orphansRemoved = 0;
  let cleanupError = '';
  if (Date.now() < deadline) {
    try {
      const wanted = new Set(orders.filter((order) => buildEvent(order)).map(calendarEventId));
      const events = await listTaggedEvents(config.calendarId, 'source=' + EVENT_SOURCE);
      for (const event of events) {
        if (Date.now() >= deadline) break;
        if (wanted.has(event.id)) continue;
        // Re-read the order in case it was created or changed while this sync was running.
        const orderId = event.extendedProperties && event.extendedProperties.private
          ? event.extendedProperties.private.nidsOrderId
          : '';
        if (/^[a-f\d]{24}$/i.test(orderId || '')) {
          const fresh = await Customer.findById(orderId).lean();
          if (fresh && buildEvent(fresh) && calendarEventId(fresh) === event.id) continue;
        }
        await deleteEvent(config.calendarId, event.id);
        orphansRemoved += 1;
      }
    } catch (error) {
      console.error('[calendar] clean-up pass failed', error);
      cleanupError = cleanError(error);
    }
  }

  return { configured: true, orders: orders.length, ...counts, orphansRemoved, cleanupError, errors };
}

// Counts for the status bar on the Customers page. No API calls.
export async function calendarStatus() {
  const config = calendarConfig();
  if (!config.enabled) return { configured: false, problem: config.problem };
  const orders = await Customer.find().select('-address -phone').lean();
  const failed = orders.filter((order) => (order.calendarSync || {}).status === 'failed').length;
  const outOfDate = orders.filter((order) => needsWork(order, config.calendarId)).length - failed;
  const onCalendar = orders.filter((order) => buildEvent(order)).length;
  return { configured: true, mode: config.mode, onCalendar, failed, outOfDate };
}
