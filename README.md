# ACER k6 performance tests

Plain JavaScript [k6](https://grafana.com/docs/k6/latest/) scripts for the ACER API.

> **Never run these tests against production.** They target the DEV environment only.
> The base URL comes from `BASE_URL`; it is never hardcoded. A guard in
> [k6/lib/guard.js](./k6/lib/guard.js) stops the run when `BASE_URL` is missing or looks like
> production. DEV is shared with real users, so agree a time slot before running anything
> heavier than the smoke test.

## Install

1. Install k6:
   - Windows: `winget install k6 --source winget` or `choco install k6`
   - macOS: `brew install k6`
   - Linux: see the [k6 installation guide](https://grafana.com/docs/k6/latest/set-up/install-k6/)
2. Install Node.js 18 or later. It is only used by the npm scripts; there are no npm dependencies.
3. Check the installation with `k6 version`. The scripts were verified with k6 v1.3.0.

## Configure

1. Copy `.env.example` to `.env` and set `BASE_URL` (the DEV API URL, including `/api`) and
   `TOKEN` (a bearer token of a DEV test user). `.env` is gitignored.
2. Copy `k6/data/seed.example.json` to `k6/data/seed.json` and replace every `REPLACE_ME` and `0`
   with real DEV IDs (see [Seed data](#seed-data)). `seed.json` is gitignored.

## Run

```
npm run perf:smoke
npm run perf:load
npm run perf:peak
npm run perf:spike
npm run perf:soak
```

Start with `perf:smoke`. Each command reads `.env`, checks `BASE_URL` and `TOKEN`, runs k6 and
writes `results/<scenario>-summary-<timestamp>.json` and `results/<scenario>-report-<timestamp>.html`,
where `<timestamp>` is the local run time (`YYYYMMDD-HHMMSS`), so repeated runs never overwrite an
earlier one. The console output names both files. Extra k6 arguments go after `--`, for example
`npm run perf:load -- --http-debug`.

Override the defaults for a single run with environment variables:

```
# PowerShell
$env:VUS = '10'; $env:DURATION = '5m'; npm run perf:load

# bash
VUS=10 DURATION=5m npm run perf:load
```

k6 can also be called directly. It does not read `.env`, so pass the values yourself:

```
k6 run -e BASE_URL=$BASE_URL -e TOKEN=$TOKEN k6/scenarios/smoke.js
```

## Scenarios

| Command | Script | Executor | Default profile | `VUS` / `DURATION` change |
|---|---|---|---|---|
| `perf:smoke` | [smoke.js](./k6/scenarios/smoke.js) | `per-vu-iterations` | 1 user, every read endpoint once | users / ignored |
| `perf:load` | [load.js](./k6/scenarios/load.js) | `ramping-vus` | 2m ramp to 25 users, 10m plateau, 1m ramp down | plateau users / plateau length |
| `perf:peak` | [peak.js](./k6/scenarios/peak.js) | `ramping-vus` | 2m to 25 users, 1m surge to 75, 5m hold, 2m down | peak users / hold length |
| `perf:spike` | [spike-voting.js](./k6/scenarios/spike-voting.js) | `per-vu-iterations` | 120 voters, one vote each, within 60s | voters / voting window |
| `perf:soak` | [soak.js](./k6/scenarios/soak.js) | `constant-vus` | 10 users for 45m | users / length |

The profiles, think time, read mix and thresholds live in [config/dev.json](./config/dev.json), so
they can be tuned without touching code. The user counts are assumptions derived from about 1,500
external users: 25 concurrent users is roughly 1.7% of them, 75 is 5%, and 120 is one full group
voting.

Read traffic is split across four journeys (`readMix`): cases 40%, appeals 25%, events and
registration 20%, voting 15%.

## Endpoints

Generated from [.github/docs/openapi.json](./.github/docs/openapi.json); the catalog is
[k6/lib/endpoints.js](./k6/lib/endpoints.js). The `servers` section of the spec is ignored.

| Endpoint | Method | Used in |
|---|---|---|
| `GetCases`, `GetCaseByNumber`, `GetCaseByAppealId` | GET | smoke, load, peak, soak |
| `GetAppeals`, `GetAppeal` | GET | smoke, load, peak, soak |
| `GetCaseMessages` *(disabled, see [Known gaps](#known-gaps))* | GET | not called |
| `GetCaseEvents` *(disabled, see [Known gaps](#known-gaps))* | GET | not called |
| `GetRegistrationForm`, `GetRegistrationResponses`, `GetRegistrationResponse` | GET | smoke, load, peak, soak |
| `GetCaseVotingSessions` *(disabled, see [Known gaps](#known-gaps))* | GET | not called |
| `GetVotingSessionPanelMembers` | POST (read) | smoke, load, peak, soak, when `panelMembersRequests` is seeded |
| `CastVote` | POST | spike |
| `AddEvent`, `UpdateEvent`, `AddGroupMember`, `ChangeGroupMemberRole` | POST | load, peak, soak with `ENABLE_WRITES=true` |
| `CreateCase`, `UpdateCase`, `CreateAppeal` | POST | load, peak, soak with `ENABLE_PERMANENT_WRITES=true` |
| `DeleteEvent`, `RemoveGroupMember` | POST | setup and teardown only |

Every other operation in the spec is deliberately left out: user management (real Azure AD
accounts), `UpdateEntity` and `DeleteEntity` (groups are created once), the voting session and
round lifecycle (seeded, not created by tests), status changes, proxies, registration writes,
case messages and anything that talks to Outlook.

## Writes: handle with care

All writes are **off by default**. DEV is connected to real Outlook mailboxes, and cases and
appeals cannot be deleted through the API.

> **Events clean themselves up immediately, not in teardown.** Cleanup would normally find
> `k6-perf` events via `GetCaseEvents`, but that endpoint is currently disabled (see
> [Known gaps](#known-gaps)) because it returns 403 for this token. Until it's re-enabled,
> [k6/lib/writes.js](./k6/lib/writes.js) deletes each event right after creating and updating it,
> in the same iteration — a documented, narrow exception to the "deletes only in setup/teardown"
> rule (see [copilot-instructions.md](./.github/copilot-instructions.md)). Remove that exception
> once `GetCaseEvents` works again and the usual teardown sweep can take over.

| Flag | What it adds | Side effects |
|---|---|---|
| `ENABLE_WRITES=true` | A draft event is created, updated and deleted again (same iteration); a reserved user is added to a group and has their role changed. Rate: `writesPerMinute` in the config. | Events are created as `Draft` with no attendees, so no invitation should go out. Confirm with the development team that a draft event sends nothing before enabling. Nothing should remain afterward: the event deletes itself immediately, and the group member reset happens in setup and teardown as before. |
| `ENABLE_PERMANENT_WRITES=true` | `PERMANENT_WRITES` iterations (default 2) of create case, update case, create appeal. | **Permanent.** The records stay in DEV. They are titled `k6-perf ...` and use case numbers in the years 9000 to 9999. The appellant is a company, the only appellant type without an email address. |
| `perf:spike` | One `CastVote` per voter. | Real votes, recorded for the user who owns `TOKEN`. Use an open voting round created for testing. |

`memberCandidates` in the seed file must be test users who are **not** members of the group:
cleanup removes them from it before and after each run.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `BASE_URL` | yes | DEV API base URL including `/api`. Must be https. Never production. |
| `TOKEN` | yes | Bearer token of a DEV test user. Never commit it. |
| `VUS` | no | Overrides the number of virtual users. |
| `DURATION` | no | Overrides the plateau, hold, window or soak length, for example `90s`, `10m`, `1h30m`. |
| `ENABLE_WRITES` | no | `true` adds the reversible writes to load, peak and soak. |
| `ENABLE_PERMANENT_WRITES` | no | `true` adds the permanent case and appeal writes. |
| `PERMANENT_WRITES` | no | Number of permanent write iterations (default 2). |
| `PROD_URL_PATTERNS` | no | Comma-separated fragments; a `BASE_URL` containing one of them is refused. |
| `TEST_ENV` | no | Selects `config/<name>.json` (default `dev`). |

The token is checked before any load is generated: the run stops if it has expired, if it would
expire before the run ends, or if the API rejects it.

## Seed data

`k6/data/seed.json` holds IDs of records that already exist in DEV. It is loaded with
`SharedArray`; the tests never create groups, voting sessions or rounds. Leave an array empty
(`[]`) to skip the endpoints that need it.

| Section | Fields | Needed for |
|---|---|---|
| `cases` | `id`, `caseNumber`, `boardEntityCode` | All read scenarios (required). Include cases with a long event history. |
| `appeals` | `id` | `GetAppeal`, `GetCaseByAppealId` |
| `events` | `id` | `GetRegistrationForm`, `GetRegistrationResponses` |
| `registrationResponses` | `id` | `GetRegistrationResponse` |
| `panelMembersRequests` | `boardEntityCode`, `votingSessionId` | `GetVotingSessionPanelMembers`. The spec does not document this body; shape confirmed from a browser capture: `{ "boardEntityCode": "...", "votingSessionId": 37 }`. |
| `votingRounds` | `id`; optional `caseId` and `boardEntityCode` | Spike (required). Voters are spread across the listed rounds. Remove `caseId` and `boardEntityCode` for rounds that do not belong to a case. |
| `writes` | `organizerUserId`, `eventCaseId`, `memberEntityId`, `memberCandidates`, `memberRoles` (two different roles) | Only with `ENABLE_WRITES=true` |

## Reading the results

k6 prints a summary at the end and the same data is saved to
`results/<scenario>-summary-<timestamp>.json`.

Each `npm run perf:*` run also writes `results/<scenario>-report-<timestamp>.html`, a report with
charts of response times, request rate and errors over time. Open it in a browser. While a test is
running, the same charts are live at `http://127.0.0.1:5665`. Set `K6_WEB_DASHBOARD=false` to
switch the report off. Calling `k6 run` directly does not produce it.

- **THRESHOLDS** is the verdict. A `✓` means the target was met, a `✗` means it was not.
  The exit code is `0` when every threshold passes and `99` when at least one fails.
- `http_req_duration{endpoint:...}` is the response time per endpoint. Read `p(95)`: 95% of
  requests were faster than this value. `{kind:read}`, `{kind:write}` and `{kind:vote}` aggregate
  by request type.
- `http_req_failed` is the share of requests that returned an error status or did not complete.
- `checks` lists each assertion (status code, response shape) with its pass rate. The first
  failures per endpoint are also logged with the status and the start of the response body.
- `throttled_429` is the share of requests the platform throttled. A value above zero means the
  environment limited the test, which is a capacity finding rather than slow application code.
- `http_reqs` and `iterations` show the throughput that was actually reached; `vus` shows the
  concurrency.
- Exit code `107` means the run stopped before generating load (bad token, unfilled seed file,
  refused URL). The reason is in the last error line.

Thresholds are in [config/dev.json](./config/dev.json):

| Target | Value |
|---|---|
| Failed requests | below 1% |
| Checks passed | above 99% |
| Reads, p(95) | below 1500 ms (2500 ms for the unpaginated lists `GetCases`, `GetAppeals`, `GetRegistrationResponses`) |
| Writes, p(95) | below 3000 ms |
| `CastVote`, p(95) | below 2000 ms |

These are **provisional baselines**. There are no NFRs for ACER yet; use the first runs to learn
the real numbers and replace the values once the SLOs are agreed.

## CI

[.github/workflows/perf.yml](./.github/workflows/perf.yml) runs on demand only
(`workflow_dispatch` with scenario, VUs, duration and an `enable_writes` switch). There is no
schedule. The k6 summary, HTML report and console output are uploaded as an artifact.

Repository secrets: `PERF_BASE_URL`, `PERF_TOKEN`, `PERF_SEED_JSON` (the content of `seed.json`).
Optional variable: `PERF_PROD_URL_PATTERNS`.

Refresh `PERF_TOKEN` before starting a run: a manually generated token expires, and the run stops
at the token check when it has.

## Project structure

```
config/dev.json            Profiles, think time, read mix and thresholds (no secrets, no URLs)
k6/scenarios/              smoke, load, peak, spike-voting, soak
k6/lib/guard.js            BASE_URL guard
k6/lib/config.js           Environment config, run overrides, thresholds
k6/lib/auth.js             Token handling and expiry check
k6/lib/endpoints.js        API catalog derived from the OpenAPI spec
k6/lib/checks.js           check() assertions
k6/lib/helpers.js          Request wrapper and utilities
k6/lib/data.js             Seed data (SharedArray)
k6/lib/flows.js            Read journeys and the vote flow
k6/lib/writes.js           Opt-in writes and their cleanup
k6/lib/lifecycle.js        Shared setup, teardown and write scenarios
k6/data/seed.example.json  Template for seed.json
scripts/run-k6.js          Runner behind the npm scripts
test/guard.test.js         Unit tests for the BASE_URL guard (npm test)
```

## Known gaps

- `GetCaseEvents`, `GetCaseMessages` and `GetCaseVotingSessions` return `403 Not authorized` on
  every call in DEV as of now; they look unimplemented rather than application-level failures.
  They are disabled in [k6/lib/endpoints.js](./k6/lib/endpoints.js) (the `disabled` field), so
  `callApi` never sends them — no HTTP request is made, and the per-endpoint threshold is
  skipped. The flows that used them (`browseCases`, `browseEvents`, `viewVoting`, the voting
  spike's session lookup) still run their other requests. **This also means the `ENABLE_WRITES`
  event cleanup can no longer find leftover `k6-perf` events to sweep up in setup/teardown**, so
  [k6/lib/writes.js](./k6/lib/writes.js) deletes each event immediately instead, as a documented
  exception (see [Writes: handle with care](#writes-handle-with-care)). Remove the `disabled`
  field, and that exception, once the application grants the test token access to these
  operations.
- The spec has no list or detail endpoints for groups (WG, TF, AB, BoR), members, group events
  or voting rounds, and no search or export. Events and voting sessions are only reachable
  through a case. The target mix of about 75% GET across those areas cannot be reproduced until
  they are documented; add them to `endpoints.js` and `flows.js` when they are.
- The voting spike uses one token for all voters, so every vote comes from the same user. This
  measures `CastVote` under concurrency, not 120 distinct ballots. If the API rejects repeat
  votes, the spike reports failed checks. A realistic spike needs one token per voter.
- `category` is optional per the spec on both `AddEvent` and `UpdateEvent`, but DEV rejects both
  without it (`400 "'Category' is required. 'Category' must be one of: On site, Hybrid, Online."`).
  The write flow in [k6/lib/writes.js](./k6/lib/writes.js) always sends `category: "Online"`.
- The production hostname is not known yet. Add it to `PRODUCTION_PATTERNS` in
  [k6/lib/guard.js](./k6/lib/guard.js) once it is.
- The spec does not match DEV everywhere. It documents list responses as bare arrays, but
  `GetCases` returns `{ "items": [...] }`, so the list check accepts both forms for every list
  endpoint. Other differences in status codes or request bodies show up as failed checks in the
  smoke run.

## Rules for AI agents

See [.github/copilot-instructions.md](./.github/copilot-instructions.md).
