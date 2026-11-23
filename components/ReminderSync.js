'use client';

import { useEffect } from 'react';
import { notificationsPlugin, refreshReminders } from '@/lib/reminders';

// Runs only inside the Android app: keeps the phone's scheduled reminders in step with the
// orders, and opens the order when a reminder is tapped. Renders nothing.
export default function ReminderSync() {
  useEffect(() => {
    const plugin = notificationsPlugin();
    if (!plugin) return undefined;

    let timer = null;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => refreshReminders().catch(() => {}), 800);
    };
    const onVisible = () => document.visibilityState === 'visible' && refresh();

    refresh();
    window.addEventListener('nids:orders-changed', refresh);
    document.addEventListener('visibilitychange', onVisible);

    let tapHandle = null;
    plugin
      .addListener('localNotificationActionPerformed', (action) => {
        const id = action && action.notification && action.notification.extra && action.notification.extra.orderId;
        if (id) window.location.assign('/customers?order=' + encodeURIComponent(id));
      })
      .then((handle) => (tapHandle = handle))
      .catch(() => {});

    return () => {
      clearTimeout(timer);
      window.removeEventListener('nids:orders-changed', refresh);
      document.removeEventListener('visibilitychange', onVisible);
      if (tapHandle) tapHandle.remove();
    };
  }, []);

  return null;
}
