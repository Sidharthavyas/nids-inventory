'use client';

import { useEffect } from 'react';
import { canNotify, listenForTaps, refreshReminders } from '@/lib/reminders';

// Runs only inside the Android app: keeps the phone's scheduled reminders in step with the
// orders, and opens the order when a reminder is tapped. Renders nothing, and never lets a
// reminder problem break the page.
export default function ReminderSync() {
  useEffect(() => {
    if (!canNotify()) return undefined;

    let timer = null;
    let stopTaps = null;
    let gone = false;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        refreshReminders({ ask: true }).catch((error) => console.error('Reminders', error));
      }, 800);
    };
    const onVisible = () => document.visibilityState === 'visible' && refresh();

    refresh();
    window.addEventListener('nids:orders-changed', refresh);
    document.addEventListener('visibilitychange', onVisible);
    listenForTaps((orderId) => window.location.assign('/customers?order=' + encodeURIComponent(orderId)))
      .then((stop) => (gone ? stop() : (stopTaps = stop)))
      .catch((error) => console.error('Reminder taps', error));

    return () => {
      gone = true;
      clearTimeout(timer);
      window.removeEventListener('nids:orders-changed', refresh);
      document.removeEventListener('visibilitychange', onVisible);
      if (stopTaps) stopTaps();
    };
  }, []);

  return null;
}
