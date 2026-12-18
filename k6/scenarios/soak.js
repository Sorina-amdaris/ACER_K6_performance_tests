// Soak: moderate constant load over a long period, to surface leaks and slow degradation.
//
// Overrides: VUS, DURATION. The bearer token must stay valid for the whole run.

import { baseOptions, cfg, envDuration, envInt, thresholdsFor } from '../lib/config.js';
import { parseDuration } from '../lib/helpers.js';
import { READ_ENDPOINTS, READ_SEED_SECTIONS, readIteration } from '../lib/flows.js';
import { setupRun, teardownRun, writeEndpoints, writeScenarios } from '../lib/lifecycle.js';

export { writeIteration as writes, permanentWriteIteration as permanentWrites } from '../lib/writes.js';

const profile = cfg.profiles.soak;
const duration = envDuration('DURATION', profile.duration);
const totalSeconds = parseDuration(duration);

export const options = {
  ...baseOptions,
  scenarios: {
    reads: {
      executor: 'constant-vus',
      exec: 'reads',
      vus: envInt('VUS', profile.vus),
      duration,
    },
    ...writeScenarios({ seconds: totalSeconds, perMinute: profile.writesPerMinute }),
  },
  thresholds: thresholdsFor([...READ_ENDPOINTS, ...writeEndpoints()]),
};

export function setup() {
  setupRun({ plannedSeconds: totalSeconds, required: ['cases'], used: READ_SEED_SECTIONS, writes: true });
}

export function reads() {
  readIteration();
}

export function teardown() {
  teardownRun({ writes: true });
}
