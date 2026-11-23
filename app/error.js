'use client';

import { useEffect } from 'react';

// Shown instead of Next.js's blank "Application error" screen when a page crashes.
// After a new deploy, a page left open (often in the app) can ask for code files that no
// longer exist; reloading once fixes that, so it happens automatically.
const RELOAD_KEY = 'nids-reloaded-after-error';

function isStaleCode(error) {
  const text = String((error && (error.name + ' ' + error.message)) || '');
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module/i.test(text);
}

export default function PageError({ error, reset }) {
  useEffect(() => {
    console.error(error);
    if (!isStaleCode(error)) return;
    try {
      if (!window.sessionStorage.getItem(RELOAD_KEY)) {
        window.sessionStorage.setItem(RELOAD_KEY, '1');
        window.location.reload();
      }
    } catch {
      // no storage: just show the message
    }
  }, [error]);

  return (
    <div className="page">
      <div className="empty" style={{ marginTop: 24 }}>
        <h3>Something went wrong on this page</h3>
        <p>Your data is safe. Try again, or reload the app.</p>
        <p className="error-detail">{String((error && error.message) || error || 'Unknown error').slice(0, 300)}</p>
        <div className="sheet-actions" style={{ marginTop: 16 }}>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button className="btn btn-quiet" onClick={() => reset()}>
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}
