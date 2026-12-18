// Read journeys (the bulk of the traffic) and the vote flow.
// Every step is optional when its seed section is empty, so a partial seed file still runs.

import { group } from 'k6';
import exec from 'k6/execution';
import { cfg } from './config.js';
import { seed } from './data.js';
import { callApi, randomItem, thinkTime, weightedPick } from './helpers.js';

export const READ_ENDPOINTS = [
  'GetCases',
  'GetCaseByNumber',
  'GetCaseByAppealId',
  'GetCaseEvents',
  'GetCaseMessages',
  'GetAppeals',
  'GetAppeal',
  'GetRegistrationForm',
  'GetRegistrationResponses',
  'GetRegistrationResponse',
  'GetCaseVotingSessions',
  'GetVotingSessionPanelMembers',
];
export const READ_SEED_SECTIONS = ['cases', 'appeals', 'events', 'registrationResponses', 'panelMembersRequests'];

export const VOTE_ENDPOINTS = ['GetCaseVotingSessions', 'CastVote'];
const VOTE_OPTIONS = ['Yes', 'No', 'Abstain'];

export function browseCases() {
  group('Cases: list and detail', () => {
    callApi('GetCases');
    thinkTime();
    const item = randomItem(seed.cases);
    callApi('GetCaseByNumber', { query: { caseNumber: item.caseNumber } });
    callApi('GetCaseEvents', { query: { caseId: item.id } });
    callApi('GetCaseMessages', { query: { caseId: item.id } });
  });
}

export function browseAppeals() {
  group('Appeals: list and detail', () => {
    callApi('GetAppeals');
    if (seed.appeals.length === 0) return;
    thinkTime();
    const appeal = randomItem(seed.appeals);
    callApi('GetAppeal', { query: { id: appeal.id } });
    callApi('GetCaseByAppealId', { query: { appealId: appeal.id } });
  });
}

export function browseEvents() {
  group('Events and registration', () => {
    callApi('GetCaseEvents', { query: { caseId: randomItem(seed.cases).id } });
    if (seed.events.length > 0) {
      thinkTime();
      const event = randomItem(seed.events);
      callApi('GetRegistrationForm', { query: { eventId: event.id } });
      callApi('GetRegistrationResponses', { query: { eventId: event.id } });
    }
    if (seed.registrationResponses.length > 0) {
      thinkTime();
      callApi('GetRegistrationResponse', { query: { responseId: randomItem(seed.registrationResponses).id } });
    }
  });
}

export function viewVoting() {
  group('Voting: sessions and panel', () => {
    const item = randomItem(seed.cases);
    callApi('GetCaseVotingSessions', { query: { caseId: item.id, boardEntityCode: item.boardEntityCode } });
    if (seed.panelMembersRequests.length > 0) {
      callApi('GetVotingSessionPanelMembers', { body: randomItem(seed.panelMembersRequests) });
    }
  });
}

const READ_FLOWS = { cases: browseCases, appeals: browseAppeals, events: browseEvents, voting: viewVoting };

for (const name of Object.keys(cfg.readMix)) {
  if (!READ_FLOWS[name]) throw new Error(`readMix "${name}" in the environment config is not a known read flow.`);
}

// One weighted journey per iteration.
export function readIteration() {
  READ_FLOWS[weightedPick(cfg.readMix)]();
  thinkTime();
}

// Every read journey once (smoke).
export function allReadsOnce() {
  for (const name of Object.keys(READ_FLOWS)) {
    READ_FLOWS[name]();
    thinkTime();
  }
}

// One member opens the voting session and casts one vote.
export function castVote() {
  const round = seed.votingRounds[(exec.vu.idInTest - 1) % seed.votingRounds.length];
  group('Voting: cast vote', () => {
    if (round.caseId && round.boardEntityCode) {
      callApi('GetCaseVotingSessions', { query: { caseId: round.caseId, boardEntityCode: round.boardEntityCode } });
      thinkTime();
    }
    callApi('CastVote', { body: { votingRoundId: round.id, option: randomItem(VOTE_OPTIONS) } });
  });
}
