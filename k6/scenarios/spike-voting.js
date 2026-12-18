// Voting spike: a whole group (about 120 members) casts a vote within a short window.
// Each virtual member arrives at a random moment in the window and votes exactly once.
//
// Overrides: VUS (number of voters), DURATION (length of the voting window).
//
// Votes are real writes: point the seed file at an open voting round created for testing.

import { sleep } from 'k6';
import { baseOptions, cfg, envDuration, envInt, thresholdsFor } from '../lib/config.js';
import { parseDuration } from '../lib/helpers.js';
import { VOTE_ENDPOINTS, castVote } from '../lib/flows.js';
import { setupRun } from '../lib/lifecycle.js';

const profile = cfg.profiles.spike;
const voters = envInt('VUS', profile.voters);
const windowSeconds = parseDuration(envDuration('DURATION', profile.window));
// Room for the slowest voter to finish after arriving at the very end of the window.
const maxSeconds = windowSeconds + 120;

export const options = {
  ...baseOptions,
  scenarios: {
    voting_spike: {
      executor: 'per-vu-iterations',
      vus: voters,
      iterations: 1,
      maxDuration: `${maxSeconds}s`,
    },
  },
  thresholds: thresholdsFor(VOTE_ENDPOINTS),
};

export function setup() {
  setupRun({ plannedSeconds: maxSeconds, required: ['votingRounds'], used: ['votingRounds'], writes: false });
}

export default function () {
  sleep(Math.random() * windowSeconds);
  castVote();
}
