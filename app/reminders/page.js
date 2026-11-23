'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Toast from '@/components/Toast';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/customers';
import {
  loadSettings,
  saveSettings,
  notificationsPlugin,
  scheduleReminders,
  testReminder,
  upcomingReminders,
} from '@/lib/reminders';

function whenLabel(date) {
  const now = new Date();
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(date) - start(now)) / 86400000);
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return 'Today, ' + time;
  if (days === 1) return 'Tomorrow, ' + time;
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + time;
}

export default function RemindersPage() {
  const [settings, setSettings] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [native, setNative] = useState(false);
  const [status, setStatus] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    setSettings(loadSettings());
    setNative(!!notificationsPlugin());
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      setOrders(await api('/api/reminders'));
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Reschedule on the phone whenever the settings or the orders change.
  useEffect(() => {
    if (!settings || loading || !native) return;
    scheduleReminders(orders, { ask: true })
      .then(setStatus)
      .catch((error) => setStatus({ error: error.message }));
  }, [settings, orders, loading, native]);

  function change(field, value) {
    const next = { ...settings, [field]: value };
    setSettings(next);
    saveSettings(next);
  }

  async function test() {
    try {
      const ok = await testReminder();
      setToast(ok ? 'Test reminder in 5 seconds' : 'Allow notifications for Nids Inventory in phone settings');
    } catch (error) {
      setPageError(error.message);
    }
  }

  async function exactAlarms() {
    const plugin = notificationsPlugin();
    if (plugin && plugin.changeExactNotificationSetting) await plugin.changeExactNotificationSetting().catch(() => {});
  }

  if (!settings) return null;
  const list = upcomingReminders(orders, settings);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Reminders</h1>
        <p>A ring before each due date and aim-to-finish date of pending orders.</p>
      </div>

      {!native && (
        <div className="hint">
          Reminders ring on your phone in the <strong>Nids Inventory Android app</strong>, even when it is closed. A
          browser can&apos;t ring while the page is closed, so here you just see the list. The settings below apply to the
          device you change them on.
        </div>
      )}

      {native && status && status.permission === false && (
        <div className="notice">
          Notifications are blocked. Open phone Settings → Apps → Nids Inventory → Notifications and turn them on.
        </div>
      )}

      {pageError && <div className="notice">{pageError}</div>}

      <section className="card stack">
        <label className="switch-row">
          <span>
            <strong>Reminders</strong>
            <small>{settings.enabled ? 'On' : 'Off'}</small>
          </span>
          <input type="checkbox" className="switch" checked={settings.enabled} onChange={(e) => change('enabled', e.target.checked)} />
        </label>

        <div className="field-row">
          <div className="field">
            <label htmlFor="r-time">Remind me at</label>
            <input id="r-time" type="time" className="input" value={settings.time} onChange={(e) => e.target.value && change('time', e.target.value)} disabled={!settings.enabled} />
          </div>
          <div className="field">
            <label htmlFor="r-days">Also remind</label>
            <select id="r-days" className="input" value={settings.daysBefore} onChange={(e) => change('daysBefore', Number(e.target.value))} disabled={!settings.enabled}>
              <option value={0}>Only on the day</option>
              <option value={1}>1 day before</option>
              <option value={2}>2 days before</option>
              <option value={3}>3 days before</option>
              <option value={7}>1 week before</option>
            </select>
          </div>
        </div>

        {native ? (
          <div className="action-row" style={{ marginBottom: 0 }}>
            <button className="btn btn-quiet" onClick={test}>Send a test</button>
            <button className="btn btn-quiet" onClick={exactAlarms}>Exact timing</button>
          </div>
        ) : null}
        {native && (
          <p className="field-hint" style={{ margin: 0 }}>
            {status && status.scheduled !== undefined
              ? status.scheduled + ' reminder' + (status.scheduled === 1 ? '' : 's') + ' set on this phone.'
              : 'Setting reminders…'}{' '}
            If they arrive a few minutes late, tap <strong>Exact timing</strong> and allow &ldquo;Alarms &amp; reminders&rdquo;.
          </p>
        )}
      </section>

      <h2 className="section-title">Coming up</h2>
      {loading && <div className="skeleton" style={{ height: 120 }} />}
      {!loading && (!settings.enabled || list.length === 0) && (
        <div className="empty slim">
          <p>
            {!settings.enabled
              ? 'Reminders are off.'
              : 'Nothing coming up. Pending orders with a due date or aim-to-finish date show here.'}
          </p>
        </div>
      )}
      {!loading && settings.enabled && list.length > 0 && (
        <div className="card stack">
          {list.slice(0, 40).map((r) => (
            <Link key={r.id} href={'/customers?order=' + r.orderId} className="reminder-row">
              <span className={'reminder-dot ' + r.kind} aria-hidden="true" />
              <span className="reminder-text">
                <strong>{r.name}</strong>
                <small>
                  {r.kind === 'due' ? 'Due' : 'Aim to finish'} {formatDate(r.day)}
                  {r.item ? ' · ' + r.item : ''}
                </small>
              </span>
              <span className="reminder-when">{whenLabel(r.fireAt)}</span>
            </Link>
          ))}
        </div>
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}
