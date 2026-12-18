// API catalog derived from .github/docs/openapi.json.
// Only the paths are used. The `servers` section of the spec is ignored on purpose:
// the base URL comes from BASE_URL only.
//
// kind : read | write | vote | cleanup - drives the request tags and the thresholds
// ok   : success status codes documented in the spec
// body : JSON shape of a successful response when the spec defines one.
//        'list' accepts a bare array or { "items": [...] }: the spec documents arrays,
//        but GetCases really returns the wrapped form.

export const ENDPOINTS = {
  // Cases
  GetCases: { method: 'GET', path: '/GetCases', tag: 'Cases', kind: 'read', ok: [200], body: 'list' },
  GetCaseByNumber: { method: 'GET', path: '/GetCaseByNumber', tag: 'Cases', kind: 'read', ok: [200], body: 'object' },
  GetCaseByAppealId: { method: 'GET', path: '/GetCaseByAppealId', tag: 'Cases', kind: 'read', ok: [200], body: 'object' },
  CreateCase: { method: 'POST', path: '/CreateCase', tag: 'Cases', kind: 'write', ok: [200], body: 'object' },
  UpdateCase: { method: 'POST', path: '/UpdateCase', tag: 'Cases', kind: 'write', ok: [200] },

  // Appeals
  GetAppeals: { method: 'GET', path: '/GetAppeals', tag: 'Appeals', kind: 'read', ok: [200], body: 'list' },
  GetAppeal: { method: 'GET', path: '/GetAppeal', tag: 'Appeals', kind: 'read', ok: [200], body: 'object' },
  GetCaseMessages: { method: 'GET', path: '/GetCaseMessages', tag: 'Appeals', kind: 'read', ok: [200], body: 'list' },
  CreateAppeal: { method: 'POST', path: '/CreateAppeal', tag: 'Appeals', kind: 'write', ok: [200], body: 'object' },

  // Events
  GetCaseEvents: { method: 'GET', path: '/GetCaseEvents', tag: 'Events', kind: 'read', ok: [200], body: 'list' },
  AddEvent: { method: 'POST', path: '/AddEvent', tag: 'Events', kind: 'write', ok: [200], body: 'object' },
  UpdateEvent: { method: 'POST', path: '/UpdateEvent', tag: 'Events', kind: 'write', ok: [200], body: 'object' },
  DeleteEvent: { method: 'POST', path: '/DeleteEvent', tag: 'Events', kind: 'cleanup', ok: [204] },

  // Registration
  GetRegistrationForm: { method: 'GET', path: '/GetRegistrationForm', tag: 'Registration', kind: 'read', ok: [200], body: 'object' },
  GetRegistrationResponses: { method: 'GET', path: '/GetRegistrationResponses', tag: 'Registration', kind: 'read', ok: [200], body: 'list' },
  GetRegistrationResponse: { method: 'GET', path: '/GetRegistrationResponse', tag: 'Registration', kind: 'read', ok: [200], body: 'object' },

  // Voting
  GetCaseVotingSessions: { method: 'GET', path: '/GetCaseVotingSessions', tag: 'Voting', kind: 'read', ok: [200], body: 'list' },
  // A read exposed as POST. The spec does not document its request body.
  GetVotingSessionPanelMembers: { method: 'POST', path: '/GetVotingSessionPanelMembers', tag: 'Voting', kind: 'read', ok: [200] },
  CastVote: { method: 'POST', path: '/CastVote', tag: 'Voting', kind: 'vote', ok: [200] },

  // Entities (group members)
  AddGroupMember: { method: 'POST', path: '/AddGroupMember', tag: 'Entities', kind: 'write', ok: [200] },
  ChangeGroupMemberRole: { method: 'POST', path: '/ChangeGroupMemberRole', tag: 'Entities', kind: 'write', ok: [200] },
  RemoveGroupMember: { method: 'POST', path: '/RemoveGroupMember', tag: 'Entities', kind: 'cleanup', ok: [204] },
};
