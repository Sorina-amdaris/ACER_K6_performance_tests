// Shared setup/teardown and the optional write scenarios.

import { ENABLE_WRITES, ENABLE_PERMANENT_WRITES, PERMANENT_WRITES } from './config.js';
import { assertTokenCoversRun } from './auth.js';
import { assertSeedReady } from './data.js';
import { callApi } from './helpers.js';
import {
  WRITE_ENDPOINTS,
  PERMANENT_WRITE_ENDPOINTS,
  assertWritesSeedReady,
  cleanupWrites,
} from './writes.js';

// Allowance for graceful stops and teardown on top of the planned run length.
const TOKEN_MARGIN_SECONDS = 60;

// Scenarios to merge into options.scenarios. Empty unless the write flags are set.
export function writeScenarios({ seconds, perMinute }) {
  const scenarios = {};
  if (ENABLE_WRITES) {
    scenarios.writes = {
      executor: 'constant-arrival-rate',
      exec: 'writes',
      rate: perMinute,
      timeUnit: '1m',
      duration: `${seconds}s`,
      preAllocatedVUs: 1,
      maxVUs: 1,
    };
  }
  if (ENABLE_PERMANENT_WRITES) {
    scenarios.permanent_writes = {
      executor: 'shared-iterations',
      exec: 'permanentWrites',
      vus: 1,
      iterations: PERMANENT_WRITES,
      maxDuration: `${seconds}s`,
    };
  }
  return scenarios;
}

export function writeEndpoints() {
  return [
    ...(ENABLE_WRITES ? WRITE_ENDPOINTS : []),
    ...(ENABLE_PERMANENT_WRITES ? PERMANENT_WRITE_ENDPOINTS : []),
  ];
}

// One request before any load: confirms the environment answers and accepts the token.
function preflight() {
  const res = callApi('GetCases', { kind: 'preflight', lenient: true });
  if (res.status === 401 || res.status === 403) {
    throw new Error(`[preflight] The API rejected the token (HTTP ${res.status}). No load was generated.`);
  }
  if (res.status !== 200) {
    const detail = res.error ? ` (${res.error})` : '';
    throw new Error(`[preflight] GET /GetCases returned HTTP ${res.status}${detail}. No load was generated.`);
  }
}

// required/used: seed sections, see assertSeedReady. writes: whether this scenario honours ENABLE_WRITES.
export function setupRun({ plannedSeconds, required, used, writes }) {
  const withWrites = Boolean(writes) && ENABLE_WRITES;
  assertTokenCoversRun(plannedSeconds + TOKEN_MARGIN_SECONDS);
  assertSeedReady({
    required: withWrites ? [...required, 'writes'] : required,
    used: withWrites ? [...used, 'writes'] : used,
  });
  if (withWrites) assertWritesSeedReady();
  preflight();
  if (withWrites) cleanupWrites('setup');
}

export function teardownRun({ writes }) {
  if (writes && ENABLE_WRITES) cleanupWrites('teardown');
}
