// Bearer token handling. The token comes from the TOKEN environment variable only.
// It is never hardcoded, committed or logged.

import encoding from 'k6/encoding';

const TOKEN = String(__ENV.TOKEN || '').trim().replace(/^Bearer\s+/i, '');

if (!TOKEN) {
  throw new Error('TOKEN is not set. Put a DEV bearer token in .env or in the TOKEN environment variable.');
}

export function authHeaders() {
  return {
    Authorization: `Bearer ${TOKEN}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

// Seconds until the JWT `exp` claim, or null when the token is not a readable JWT.
export function tokenSecondsLeft() {
  const parts = TOKEN.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(encoding.b64decode(parts[1], 'rawurl', 's'));
    if (typeof payload.exp !== 'number') return null;
    return payload.exp - Math.floor(Date.now() / 1000);
  } catch (_) {
    return null;
  }
}

// Fails fast instead of producing a run full of 401s when the token cannot outlive the test.
export function assertTokenCoversRun(plannedSeconds) {
  const left = tokenSecondsLeft();
  if (left === null) {
    console.warn('[auth] The token expiry could not be read, so it is not verified against the run length.');
    return;
  }
  if (left <= 0) {
    throw new Error('[auth] TOKEN has expired. Generate a new DEV token and try again.');
  }
  if (left < plannedSeconds) {
    throw new Error(
      `[auth] TOKEN expires in ${Math.floor(left / 60)} min but this run needs about ${Math.ceil(plannedSeconds / 60)} min. ` +
        'Use a fresh token or a shorter DURATION.'
    );
  }
}
