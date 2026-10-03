// Minimal Google Calendar client for the server. Never import this from a page or component:
// it reads credentials from environment variables, which must not reach the browser.
//
// Two ways to authenticate (pick one, see README → Google Calendar):
//   1. Service account (recommended): GOOGLE_SERVICE_ACCOUNT_JSON, or
//      GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY. Share your calendar with the
//      service account's email ("Make changes to events") and set GOOGLE_CALENDAR_ID.
//   2. OAuth refresh token: GOOGLE_OAUTH_CLIENT_ID + GOOGLE_OAUTH_CLIENT_SECRET +
//      GOOGLE_OAUTH_REFRESH_TOKEN. GOOGLE_CALENDAR_ID defaults to "primary".
//
// Uses plain fetch + node:crypto, so no extra npm packages are needed.

import crypto from 'node:crypto';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API_BASE = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const REQUEST_TIMEOUT_MS = 8000;

export class CalendarError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'CalendarError';
    this.status = status;
  }
}

function env(name) {
  return String(process.env[name] || '').trim();
}

// Accepts the private key as pasted from the JSON file, with real or escaped newlines.
function normaliseKey(key) {
  return String(key || '').replace(/\\n/g, '\n').trim();
}

function readServiceAccountJson() {
  const raw = env('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!raw) return null;
  try {
    const textValue = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const json = JSON.parse(textValue);
    return { email: json.client_email || '', key: normaliseKey(json.private_key) };
  } catch {
    return { email: '', key: '', invalid: true };
  }
}

/**
 * What the integration is set up with. Safe to call anywhere on the server.
 * Returns { enabled, mode, calendarId, problem } — never the secrets themselves.
 */
export function calendarConfig() {
  if (env('GOOGLE_CALENDAR_SYNC').toLowerCase() === 'off') {
    return { enabled: false, mode: null, calendarId: '', problem: 'Turned off with GOOGLE_CALENDAR_SYNC=off.' };
  }

  const json = readServiceAccountJson();
  const saEmail = (json && json.email) || env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const saKey = (json && json.key) || normaliseKey(env('GOOGLE_PRIVATE_KEY'));
  const oauth = {
    clientId: env('GOOGLE_OAUTH_CLIENT_ID'),
    clientSecret: env('GOOGLE_OAUTH_CLIENT_SECRET'),
    refreshToken: env('GOOGLE_OAUTH_REFRESH_TOKEN'),
  };

  let mode = null;
  if (json && json.invalid) {
    return { enabled: false, mode: null, calendarId: '', problem: 'GOOGLE_SERVICE_ACCOUNT_JSON could not be read.' };
  }
  if (saEmail && saKey) mode = 'service_account';
  else if (oauth.clientId && oauth.clientSecret && oauth.refreshToken) mode = 'oauth';

  if (!mode) {
    return { enabled: false, mode: null, calendarId: '', problem: 'Google Calendar credentials are not set.' };
  }

  const calendarId = env('GOOGLE_CALENDAR_ID') || (mode === 'oauth' ? 'primary' : '');
  if (!calendarId || (mode === 'service_account' && calendarId === 'primary')) {
    return {
      enabled: false,
      mode,
      calendarId: '',
      problem: 'Set GOOGLE_CALENDAR_ID to your calendar (usually your Gmail address) and share it with the service account.',
    };
  }

  return { enabled: true, mode, calendarId, problem: '' };
}

// ---------- access tokens ----------

let tokenCache = globalThis._nidsGoogleToken;
if (!tokenCache) tokenCache = globalThis._nidsGoogleToken = { key: '', token: '', expiresAt: 0 };

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function postToken(params) {
  let response;
  try {
    response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new CalendarError('Could not reach Google to sign in: ' + error.message);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    const reason = data.error_description || data.error || 'HTTP ' + response.status;
    throw new CalendarError('Google sign-in failed: ' + reason, response.status);
  }
  return data;
}

async function accessToken() {
  const json = readServiceAccountJson();
  const saEmail = (json && json.email) || env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const saKey = (json && json.key) || normaliseKey(env('GOOGLE_PRIVATE_KEY'));
  const mode = calendarConfig().mode;
  const cacheKey = mode + ':' + (mode === 'service_account' ? saEmail : env('GOOGLE_OAUTH_CLIENT_ID'));

  if (tokenCache.key === cacheKey && tokenCache.token && tokenCache.expiresAt - 60_000 > Date.now()) {
    return tokenCache.token;
  }

  let data;
  if (mode === 'service_account') {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64url(
      JSON.stringify({ iss: saEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })
    );
    let signature;
    try {
      signature = crypto
        .createSign('RSA-SHA256')
        .update(header + '.' + claims)
        .sign(saKey)
        .toString('base64')
        .replace(/=+$/, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
    } catch {
      throw new CalendarError('GOOGLE_PRIVATE_KEY is not a valid private key.');
    }
    data = await postToken({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: header + '.' + claims + '.' + signature,
    });
  } else if (mode === 'oauth') {
    data = await postToken({
      grant_type: 'refresh_token',
      client_id: env('GOOGLE_OAUTH_CLIENT_ID'),
      client_secret: env('GOOGLE_OAUTH_CLIENT_SECRET'),
      refresh_token: env('GOOGLE_OAUTH_REFRESH_TOKEN'),
    });
  } else {
    throw new CalendarError('Google Calendar is not configured.');
  }

  tokenCache.key = cacheKey;
  tokenCache.token = data.access_token;
  tokenCache.expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  return tokenCache.token;
}

// ---------- requests ----------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(method, path, { body, query } = {}) {
  const url = new URL(API_BASE + path);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  // One retry for rate limits, server errors and an expired token.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await accessToken();
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt === 0) {
        await sleep(400);
        continue;
      }
      throw new CalendarError('Could not reach Google Calendar: ' + error.message);
    }

    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (response.ok) return data;

    if (response.status === 401 && attempt === 0) {
      tokenCache.token = '';
      continue;
    }
    if ((response.status === 429 || response.status >= 500) && attempt === 0) {
      await sleep(800);
      continue;
    }

    const message = (data && data.error && data.error.message) || 'HTTP ' + response.status;
    throw new CalendarError('Google Calendar: ' + message, response.status);
  }
  throw new CalendarError('Google Calendar did not respond.');
}

const enc = encodeURIComponent;

/**
 * Create or update the event with this id, so calling it any number of times leaves exactly one event.
 *   1. update (PUT) the event if it exists — also restores one that was deleted earlier
 *   2. otherwise insert it with our own id
 *   3. if the insert says the id is taken (a deleted event still holds it), update again
 */
export async function upsertEvent(calendarId, eventId, event) {
  const body = { ...event, id: eventId, status: 'confirmed' };
  const path = '/calendars/' + enc(calendarId) + '/events';
  try {
    return await request('PUT', path + '/' + enc(eventId), { body });
  } catch (error) {
    if (!(error instanceof CalendarError) || (error.status !== 404 && error.status !== 410)) throw error;
  }
  try {
    return await request('POST', path, { body });
  } catch (error) {
    if (error instanceof CalendarError && error.status === 409) {
      return request('PUT', path + '/' + enc(eventId), { body });
    }
    throw error;
  }
}

// Delete the event. Already gone counts as success.
export async function deleteEvent(calendarId, eventId) {
  try {
    await request('DELETE', '/calendars/' + enc(calendarId) + '/events/' + enc(eventId));
    return true;
  } catch (error) {
    if (error instanceof CalendarError && (error.status === 404 || error.status === 410)) return false;
    throw error;
  }
}

// Every live event tagged with this private extended property, e.g. source=nids-inventory.
export async function listTaggedEvents(calendarId, tag) {
  const events = [];
  let pageToken;
  do {
    const data = await request('GET', '/calendars/' + enc(calendarId) + '/events', {
      query: { privateExtendedProperty: tag, maxResults: 250, showDeleted: false, pageToken },
    });
    events.push(...((data && data.items) || []));
    pageToken = data && data.nextPageToken;
  } while (pageToken);
  return events;
}
