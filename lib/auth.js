// Password login for the whole app. One shared password (ADMIN_PASSWORD), no user accounts.
// A signed cookie keeps you logged in; it works in middleware (Edge) and in API routes (Node),
// because it only uses Web Crypto.

export const SESSION_COOKIE = 'nids_session';
export const SESSION_DAYS = 30;

const encoder = new TextEncoder();

// Changing ADMIN_PASSWORD (or AUTH_SECRET) logs out every device.
function secret() {
  const base = process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD || '';
  return base ? 'nids-session:' + base : '';
}

export function passwordConfigured() {
  return Boolean(String(process.env.ADMIN_PASSWORD || '').length);
}

async function hmacHex(key, message) {
  const cryptoKey = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Same-length hex strings compared without stopping at the first difference.
function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function checkPassword(input) {
  const expected = String(process.env.ADMIN_PASSWORD || '');
  if (!expected) return false;
  // Hash both sides first so the comparison takes the same time whatever was typed.
  const key = 'nids-password-check';
  return sameHex(await hmacHex(key, String(input || '')), await hmacHex(key, expected));
}

// Token: "<expiry ms>.<signature>"
export async function createSessionToken(now = Date.now()) {
  const expires = String(now + SESSION_DAYS * 24 * 60 * 60 * 1000);
  return expires + '.' + (await hmacHex(secret(), expires));
}

export async function verifySessionToken(token, now = Date.now()) {
  if (!secret() || typeof token !== 'string') return false;
  const [expires, signature] = token.split('.');
  if (!/^\d+$/.test(expires || '') || Number(expires) < now) return false;
  return sameHex(signature, await hmacHex(secret(), expires));
}

export function sessionCookieOptions(maxAgeSeconds = SESSION_DAYS * 24 * 60 * 60) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}
