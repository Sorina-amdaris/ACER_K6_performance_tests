// Peak: normal load first, then a surge to the busiest expected concurrency, held for a while.
//
// Overrides: VUS (users at the peak), DURATION (how long the peak is held).

import { baseOptions, cfg, envDuration, envInt, thresholdsFor } from '../lib/config.js';
import { parseDuration } from '../lib/helpers.js';
import { READ_ENDPOINTS, READ_SEED_SECTIONS, readIteration } from '../lib/flows.js';
import { setupRun, teardownRun, writeEndpoints, writeScenarios } from '../lib/lifecycle.js';

export { writeIteration as writes, permanentWriteIteration as permanentWrites } from '../lib/writes.js';

const profile = cfg.profiles.peak;
const peakVus = envInt('VUS', profile.vus);
const baselineVus = Math.min(profile.baselineVus, peakVus);
const hold = envDuration('DURATION', profile.duration);
const totalSeconds =
  parseDuration(profile.rampUp) + parseDuration(profile.surge) + parseDuration(hold) + parseDuration(profile.rampDown);

export const options = {
  ...baseOptions,
  scenarios: {
    reads: {
      executor: 'ramping-vus',
      exec: 'reads',
      startVUs: 0,
      stages: [
        { duration: profile.rampUp, target: baselineVus },
        { duration: profile.surge, target: peakVus },
        { duration: hold, target: peakVus },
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
