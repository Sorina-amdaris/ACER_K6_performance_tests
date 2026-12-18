// Request wrapper and small utilities.

import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL, cfg } from './config.js';
import { authHeaders } from './auth.js';
import { ENDPOINTS } from './endpoints.js';
import { checkResponse } from './checks.js';

const ANY_NON_SERVER_ERROR = http.expectedStatuses({ min: 200, max: 499 });
const disabledWarned = new Set();

function toQueryString(query) {
  const pairs = Object.keys(query || {}).map(
    (key) => `${encodeURIComponent(key)}=${encodeURIComponent(query[key])}`
  );
  return pairs.length ? `?${pairs.join('&')}` : '';
}

// Calls a catalog endpoint with auth headers and tags, then runs the standard checks.
//   query   : query string parameters
//   body    : JSON request body
//   kind    : overrides the catalog kind for tagging (for example 'cleanup' or 'preflight')
//   lenient : setup/teardown housekeeping; no checks, and 4xx is not counted as a failed request
export function callApi(name, { query, body, kind, lenient } = {}) {
  const endpoint = ENDPOINTS[name];
  if (!endpoint) throw new Error(`Unknown endpoint "${name}".`);

  if (endpoint.disabled) {
    if (!disabledWarned.has(name)) {
      disabledWarned.add(name);
      console.warn(`[disabled] ${name} is never called: ${endpoint.disabled}`);
    }
    // No request is sent. status: 0 so callers that check `res.status === 200` degrade safely.
    return { status: 0, body: null, error: 'disabled', disabled: true };
  }

  const params = {
    headers: authHeaders(),
    timeout: cfg.requestTimeout,
    // `name` groups all query string variants of an endpoint into one metric series.
    tags: { name, endpoint: name, kind: kind || endpoint.kind, api_tag: endpoint.tag },
  };
  if (lenient) params.responseCallback = ANY_NON_SERVER_ERROR;

  const payload = body === undefined ? null : JSON.stringify(body);
  const res = http.request(endpoint.method, BASE_URL + endpoint.path + toQueryString(query), payload, params);
  if (!lenient) checkResponse(res, name, endpoint);
  return res;
}

export function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export function weightedPick(weights) {
  const names = Object.keys(weights);
  const total = names.reduce((sum, n) => sum + weights[n], 0);
  let roll = Math.random() * total;
  for (const n of names) {
    roll -= weights[n];
    if (roll < 0) return n;
  }
  return names[names.length - 1];
}

export function thinkTime() {
  const { min, max } = cfg.thinkTimeSeconds;
  sleep(min + Math.random() * (max - min));
}

// "90s", "10m", "1h30m" or a plain number of seconds.
export function parseDuration(text) {
  const value = String(text).trim();
  if (/^\d+$/.test(value)) return Number(value);
  if (!/^(\d+[hms])+$/.test(value)) {
    throw new Error(`Invalid duration "${text}". Use values such as 90s, 10m or 1h30m.`);
  }
  const unitSeconds = { h: 3600, m: 60, s: 1 };
  let seconds = 0;
  for (const part of value.match(/\d+[hms]/g)) {
    seconds += Number(part.slice(0, -1)) * unitSeconds[part.slice(-1)];
  }
  return seconds;
}

export function isoFromNow(days, hours) {
  return new Date(Date.now() + days * 86400000 + (hours || 0) * 3600000).toISOString();
}

// Letters and digits only, so it is valid in fields restricted to alphanumerics, spaces and hyphens.
export function uniqueId() {
  return `${Date.now().toString(36)}v${__VU}i${__ITER}`;
}
