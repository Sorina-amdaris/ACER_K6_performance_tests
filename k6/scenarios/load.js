// Load: expected concurrency on a normal working day. Mostly reads; low-volume writes are opt-in.
//
// Overrides: VUS (users held at plateau), DURATION (length of the plateau).

import { baseOptions, cfg, envDuration, envInt, thresholdsFor } from '../lib/config.js';
import { parseDuration } from '../lib/helpers.js';
import { READ_ENDPOINTS, READ_SEED_SECTIONS, readIteration } from '../lib/flows.js';
import { setupRun, teardownRun, writeEndpoints, writeScenarios } from '../lib/lifecycle.js';

export { writeIteration as writes, permanentWriteIteration as permanentWrites } from '../lib/writes.js';

const profile = cfg.profiles.load;
const vus = envInt('VUS', profile.vus);
const plateau = envDuration('DURATION', profile.duration);
const totalSeconds = parseDuration(profile.rampUp) + parseDuration(plateau) + parseDuration(profile.rampDown);

export const options = {
  ...baseOptions,
  scenarios: {
    reads: {
      executor: 'ramping-vus',
      exec: 'reads',
      startVUs: 0,
      stages: [
        { duration: profile.rampUp, target: vus },
        { duration: plateau, target: vus },
        { duration: profile.rampDown, target: 0 },
      ],
      gracefulRampDown: '30s',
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
