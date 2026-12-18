// check() assertions shared by every request.

import { check } from 'k6';
import { Rate } from 'k6/metrics';

// Share of requests answered with 429. Throttling points at the platform, not at application code.
export const throttled = new Rate('throttled_429');

const MAX_WARNINGS_PER_ENDPOINT = 3;
const warnings = {};

export function safeJson(res) {
  try {
    return res.json();
  } catch (_) {
    return undefined;
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The API returns lists either as a bare array (as the spec says) or wrapped as { "items": [...] }.
export function listItems(json) {
  if (Array.isArray(json)) return json;
  return isPlainObject(json) && Array.isArray(json.items) ? json.items : undefined;
}

export function checkResponse(res, name, endpoint) {
  throttled.add(res.status === 429, { endpoint: name });

  const assertions = {};
  assertions[`${name}: status is ${endpoint.ok.join(' or ')}`] = (r) => endpoint.ok.includes(r.status);
  if (endpoint.body === 'list') {
    assertions[`${name}: body is a list`] = (r) => listItems(safeJson(r)) !== undefined;
  } else if (endpoint.body === 'object') {
    assertions[`${name}: body is a JSON object`] = (r) => isPlainObject(safeJson(r));
  }

  const passed = check(res, assertions, { endpoint: name });
  if (!passed) {
    warnings[name] = (warnings[name] || 0) + 1;
    if (warnings[name] <= MAX_WARNINGS_PER_ENDPOINT) {
      const detail = res.error || String(res.body || '').slice(0, 200);
      console.warn(`[check] ${name} returned ${res.status}: ${detail}`);
    }
  }
  return passed;
}
