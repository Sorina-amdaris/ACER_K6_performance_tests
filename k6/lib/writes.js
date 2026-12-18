// Low-volume writes and their cleanup. Everything here is opt-in (see ENABLE_WRITES and
// ENABLE_PERMANENT_WRITES in config.js) because it persists data in a shared environment.
//
// Deletes happen only in setup and teardown, never inside a load iteration, with one documented
// exception: writeEvent() below deletes the event it just created right away, because cleanup
// normally finds it through GetCaseEvents, which is currently disabled (see endpoints.js and the
// README's Known gaps). Remove that exception once GetCaseEvents works again.

import { group } from 'k6';
import { seed } from './data.js';
import { listItems, safeJson } from './checks.js';
import { callApi, isoFromNow, uniqueId } from './helpers.js';

// Marks everything these tests create, and is the only thing cleanup ever deletes.
const PREFIX = 'k6-perf';
const NOTE = 'Created by the k6 performance tests. Safe to delete.';

export const WRITE_ENDPOINTS = ['AddEvent', 'UpdateEvent', 'AddGroupMember', 'ChangeGroupMemberRole'];
export const PERMANENT_WRITE_ENDPOINTS = ['CreateCase', 'UpdateCase', 'CreateAppeal'];

export function assertWritesSeedReady() {
  const w = seed.writes[0] || {};
  const missing = [];
  if (!w.organizerUserId) missing.push('organizerUserId');
  if (!w.eventCaseId) missing.push('eventCaseId');
  if (!w.memberEntityId) missing.push('memberEntityId');
  if (!Array.isArray(w.memberCandidates) || w.memberCandidates.length === 0) missing.push('memberCandidates');
  if (!Array.isArray(w.memberRoles) || w.memberRoles.length !== 2 || w.memberRoles[0] === w.memberRoles[1]) {
    missing.push('memberRoles (two different roles)');
  }
  if (missing.length) {
    throw new Error(`[data] ENABLE_WRITES needs these fields in the "writes" section of seed.json: ${missing.join(', ')}.`);
  }
}

// Draft event with no attendees, so no Outlook invitation goes out to real people.
function writeEvent() {
  const w = seed.writes[0];
  group('Write: create and update event', () => {
    const title = `${PREFIX} event ${uniqueId()}`;
    const created = callApi('AddEvent', {
      body: {
        title,
        description: NOTE,
        eventDate: isoFromNow(30, 0),
        endDate: isoFromNow(30, 1),
        isAllDayEvent: false,
        location: 'k6 performance test',
        // The spec marks this optional on both AddEvent and UpdateEvent, but DEV rejects both
        // without it (400 "'Category' is required"). Must be one of: On site, Hybrid, Online.
        category: 'Online',
        status: 'Draft',
        caseId: w.eventCaseId,
      },
    });
    const event = created.status === 200 ? safeJson(created) : null;
    if (!event || !event.id) return;
    callApi('UpdateEvent', {
      body: {
        id: event.id,
        title,
        description: `${NOTE} Updated.`,
        status: 'Draft',
        // Same DEV-only requirement as AddEvent above.
        category: 'Online',
        organizerUserId: w.organizerUserId,
      },
    });
    // Self-cleaning exception to "deletes only in setup/teardown" (see the file header comment):
    // GetCaseEvents is disabled, so the usual cleanup sweep can't find this event afterward.
    // Deleting it immediately keeps the guarantee that writes are reversible.
    callApi('DeleteEvent', {
      body: {
        eventId: event.id,
        status: event.status,
        outlookEventId: event.outlookEventId,
        organizerUserId: w.organizerUserId,
      },
    });
  });
}

// First pass adds each reserved candidate to the group; later passes flip their role.
function writeMember(sequence) {
  const w = seed.writes[0];
  const userId = w.memberCandidates[sequence % w.memberCandidates.length];
  const pass = Math.floor(sequence / w.memberCandidates.length);
  const [roleA, roleB] = w.memberRoles;
  group('Write: add and update group member', () => {
    if (pass === 0) {
      callApi('AddGroupMember', { body: { entityId: w.memberEntityId, userId, role: roleA } });
    } else {
      const oldRole = pass % 2 === 1 ? roleA : roleB;
      const newRole = pass % 2 === 1 ? roleB : roleA;
      callApi('ChangeGroupMemberRole', { body: { entityId: w.memberEntityId, userId, oldRole, newRole } });
    }
  });
}

// The writes scenario runs on a single VU, so this per-VU counter is a reliable sequence.
let writeCount = 0;

export function writeIteration() {
  const n = writeCount++;
  if (n % 2 === 0) writeEvent();
  else writeMember((n - 1) / 2);
}

// Case numbers must match A-ddd-yyyy. Years 9000-9999 keep test cases apart from real ones.
function perfCaseNumber() {
  const number = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
  return `A-${number}-${9000 + Math.floor(Math.random() * 1000)}`;
}

// Cases and appeals cannot be deleted through the API, so these records stay in the environment.
// The appellant is a company because that is the only appellant type without an email address.
export function permanentWriteIteration() {
  group('Write: create case and appeal (permanent)', () => {
    const id = uniqueId();
    const title = `${PREFIX} case ${id}`;
    const created = callApi('CreateCase', { body: { caseNumber: perfCaseNumber(), title, description: NOTE } });
    const createdCase = created.status === 200 ? safeJson(created) : null;
    if (!createdCase || !createdCase.id) return;
    callApi('UpdateCase', { body: { id: createdCase.id, title, description: `${NOTE} Updated.` } });
    callApi('CreateAppeal', {
      body: {
        caseId: createdCase.id,
        appellantType: 'CompanyAssociation',
        title: `${PREFIX} appeal ${id}`,
        description: NOTE,
        companyAssociationName: 'k6 performance test',
        companyRegistrationNumber: `K6-${id}`,
        companyCountryOfIncorporation: 'Slovenia',
        companyAddress: 'k6 performance test',
        companyLegalRepresentativeName: 'k6 performance test',
      },
    });
  });
}

// Removes what the reversible writes left behind: the reserved member candidates, plus any
// pre-existing k6-perf events found via GetCaseEvents. This is a secondary safety net for
// events now (writeEvent() deletes its own event immediately, see above); it still matters for
// leftovers from before that fix, or from a run that crashed mid-iteration, and it will resume
// working on its own once GetCaseEvents is enabled again. Runs before the test (leftovers of an
// aborted run) and after it.
export function cleanupWrites(phase) {
  const w = seed.writes[0];
  let deleted = 0;
  let failed = 0;
  group(`Cleanup (${phase})`, () => {
    const listed = callApi('GetCaseEvents', { query: { caseId: w.eventCaseId }, kind: 'cleanup', lenient: true });
    const events = listed.status === 200 ? listItems(safeJson(listed)) : undefined;
    if (!events) {
      console.warn(`[cleanup:${phase}] Could not list events (HTTP ${listed.status}); k6-perf events were not removed.`);
    }
    for (const event of events || []) {
      if (typeof event.title !== 'string' || !event.title.startsWith(`${PREFIX} `)) continue;
      const res = callApi('DeleteEvent', {
        body: {
          eventId: event.id,
          status: event.status,
          outlookEventId: event.outlookEventId,
          organizerUserId: w.organizerUserId,
        },
        lenient: true,
      });
      if (res.status >= 200 && res.status < 300) deleted++;
      else failed++;
    }
    for (const userId of w.memberCandidates) {
      for (const role of w.memberRoles) {
        callApi('RemoveGroupMember', { body: { entityId: w.memberEntityId, userId, role }, lenient: true });
      }
    }
  });
  console.log(
    `[cleanup:${phase}] deleted ${deleted} k6-perf event(s), ${failed} failed; reset ${w.memberCandidates.length} member candidate(s).`
  );
}
