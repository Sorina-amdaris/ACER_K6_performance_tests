// Central configuration: base URL guard, per-environment settings, run overrides, thresholds.

import { assertSafeBaseUrl } from './guard.js';
import { ENDPOINTS } from './endpoints.js';

// Stops the run when BASE_URL is missing or looks like production.
export const BASE_URL = assertSafeBaseUrl(__ENV.BASE_URL, __ENV.PROD_URL_PATTERNS);

const ENV_NAME = (__ENV.TEST_ENV || 'dev').trim().toLowerCase();

function loadEnvironmentConfig(name) {
  if (!/^[a-z0-9-]+$/.test(name)) {
    throw new Error(`TEST_ENV "${name}" is not a valid environment name.`);
  }
  let raw;
  try {
    raw = open(import.meta.resolve(`../../config/${name}.json`));
  } catch (_) {
    throw new Error(`No configuration found for TEST_ENV "${name}" (expected config/${name}.json).`);
  }
  // Editors on Windows often save JSON with a byte order mark, which JSON.parse rejects.
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

export const cfg = loadEnvironmentConfig(ENV_NAME);

function envText(name) {
  return String(__ENV[name] || '').trim();
}

export function envInt(name, fallback) {
  const text = envText(name);
  if (!text) return fallback;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, got "${text}".`);
  }
  return value;
}

export function envDuration(name, fallback) {
  return envText(name) || fallback;
}

export function envFlag(name) {
  return /^(1|true|yes)$/i.test(envText(name));
}

// Writes are opt-in: they persist data in a shared environment.
export const ENABLE_WRITES = envFlag('ENABLE_WRITES');
export const ENABLE_PERMANENT_WRITES = envFlag('ENABLE_PERMANENT_WRITES');
export const PERMANENT_WRITES = envInt('PERMANENT_WRITES', 2);

export const baseOptions = {
  userAgent: 'acer-k6-performance-tests',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

// One p(95) threshold per endpoint (so each endpoint shows up in the summary)
// plus one per request kind and the global error and check rates.
export function thresholdsFor(endpointNames) {
  const t = cfg.thresholds;
  const thresholds = {
    http_req_failed: [`rate<${t.errorRate}`],
    checks: [`rate>${t.checksRate}`],
  };
  const kinds = [];
  for (const name of endpointNames) {
    const endpoint = ENDPOINTS[name];
    if (!endpoint) throw new Error(`Unknown endpoint "${name}".`);
    if (endpoint.disabled) continue;
    if (!kinds.includes(endpoint.kind)) kinds.push(endpoint.kind);
    const p95 = (t.p95MsPerEndpoint || {})[name] || t.p95Ms[endpoint.kind];
    thresholds[`http_req_duration{endpoint:${name}}`] = [`p(95)<${p95}`];
  }
  for (const kind of kinds) {
    thresholds[`http_req_duration{kind:${kind}}`] = [`p(95)<${t.p95Ms[kind]}`];
  }
  return thresholds;
}
