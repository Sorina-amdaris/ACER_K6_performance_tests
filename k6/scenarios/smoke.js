// Smoke: every read endpoint once with a single user. Confirms the scripts, the seed data,
// the token and the environment before any real load. No writes, no votes.
//
// Overrides: VUS. DURATION is ignored.

import { baseOptions, cfg, envInt, thresholdsFor } from '../lib/config.js';
import { READ_ENDPOINTS, READ_SEED_SECTIONS, allReadsOnce } from '../lib/flows.js';
import { setupRun } from '../lib/lifecycle.js';

const MAX_SECONDS = 300;

export const options = {
  ...baseOptions,
  scenarios: {
    smoke: {
      executor: 'per-vu-iterations',
      vus: envInt('VUS', cfg.profiles.smoke.vus),
      iterations: 1,
      maxDuration: `${MAX_SECONDS}s`,
    },
  },
  thresholds: thresholdsFor(READ_ENDPOINTS),
};

export function setup() {
  setupRun({ plannedSeconds: MAX_SECONDS, required: ['cases'], used: READ_SEED_SECTIONS, writes: false });
}

export default function () {
  allReadsOnce();
}
