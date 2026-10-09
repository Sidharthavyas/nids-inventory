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
  const [showPassword, setShowPassword] = useState(false);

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
        <div className="login-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="#c97c86" strokeWidth="1.6">
            <circle cx="12" cy="12" r="9" />
            <path d="M6 7c4 2.5 6.5 6 8 11M18 7c-3.5 3-5 7-5.5 11M3.5 14.5c5-1 9.5-4 12-8.5" />
          </svg>
        </div>
        <h1>Nidsscrochet</h1>
        <p className="login-sub">Inventory &amp; orders</p>

        {!configured && (
          <div className="notice">
            Login is not set up yet. In Vercel, open Settings → Environment Variables, add <strong>ADMIN_PASSWORD</strong>,
            then redeploy.
          </div>
        )}

        <form onSubmit={submit}>
          {error && <div className="form-error">{error}</div>}
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <div className="password-wrap">
              <input
                id="login-password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={busy || !password || !configured}>
            {busy ? 'Checking…' : 'Log in'}
          </button>
        </form>

        <p className="login-foot">You stay logged in on this device for 30 days.</p>
      </div>
    </div>
  );
}
