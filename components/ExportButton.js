'use client';

import { useState } from 'react';
import { downloadFile } from '@/lib/download';

// A button that downloads /api/export?what=… (optionally with from/to dates). Works in the
// browser and inside the Android app.
export default function ExportButton({ what, from = '', to = '', label = 'Export', className = 'btn btn-quiet', onError }) {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const params = new URLSearchParams({ what });
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      await downloadFile('/api/export?' + params.toString(), 'nids-' + what + '.csv');
    } catch (error) {
      if (onError) onError(error.message);
      else window.alert(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={className} onClick={run} disabled={busy}>
      <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v11M7 10l5 5 5-5M5 19h14" />
      </svg>
      {busy ? 'Preparing…' : label}
    </button>
  );
}
