'use client';

import { useEffect, useState } from 'react';

// Only send people back to a page inside this app.
function safeNext() {
  const next = new URLSearchParams(window.location.search).get('next') || '/';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    fetch('/api/auth/login', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setConfigured(Boolean(d.configured)))
      .catch(() => {});
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not log in.');
      window.location.assign(safeNext());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="page login-page">
      <div className="card login-card">
        <h1>Nidsscrochet</h1>
        <p className="login-sub">Inventory &amp; orders</p>

        {!configured && (
          <div className="notice">
            Login is not set up yet. In Vercel, open Settings → Environment Variables, add <strong>ADMIN_PASSWORD</strong>,
            then redeploy.
          </div>
        )}

        <form onSubmit={submit} className="stack">
          {error && <div className="form-error">{error}</div>}
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="input"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={busy || !password || !configured}>
            {busy ? 'Checking…' : 'Log in'}
          </button>
        </form>
      </div>
    </div>
  );
}
