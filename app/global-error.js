'use client';

// Last-resort screen when the whole app shell fails (the menu included).
export default function GlobalError({ error }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#fbf5f0', color: '#3a2c2a' }}>
        <div style={{ maxWidth: 420, margin: '15vh auto', padding: 24, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px' }}>Nids Inventory couldn&apos;t start</h2>
          <p style={{ color: '#8b7672' }}>Your data is safe. Please reload.</p>
          <p style={{ fontSize: 12, color: '#b4564f', wordBreak: 'break-word' }}>
            {String((error && error.message) || error || 'Unknown error').slice(0, 300)}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: 12, minHeight: 48, padding: '0 24px', border: 0, borderRadius: 14, background: '#e8a0a8', color: '#fff', fontSize: 16, fontWeight: 600 }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
