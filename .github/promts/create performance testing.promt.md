You are helping me build a K6 performance-testing project (JavaScript) for the ACER application.

## Context
- Separate repo from the Playwright functional tests. Only perf-environment URLs and perf tokens are used here.
- OpenAPI spec: <path to openapi file, e.g. ./openapi/acer.yaml>
- Target environment: <perf env base URL>. Never run against production.
- Auth: <describe: bearer token, how it's obtained, expiry>. Provide it via env vars (-e TOKEN=...), never hardcode or commit it.

## Domain
Entities: WG, TF, BOA (Board of Appeal), AB, BOR. They are created once and are not created during tests.
Each has members and events; there are voting sessions with rounds.
BOA also has Appeals with Cases.

## Realistic data volumes (model the test on these)
- About 1,500 external users in total.
- About 120 members per group (max and avg).
- About 9 events per year per WG/TF (oldest groups have events since 2011); AB 4-5/yr; BoR 8-10/yr.
- About 45 voting sessions per year, 1 round on average per session.
- About 5 appeals per year (with cases).

## Request mix to test
- About 75% GET: list and detail endpoints for groups, members (with pagination and filters), events (including old groups with long history), voting sessions and rounds, appeals and cases, and any search or export endpoints.
- Spike scenario: about 120 members casting a vote (POST) within a short window.
- Low-volume writes: create/update event, add/update member, create appeal/case.
- DELETE only in setup and teardown for cleanup, not in load scenarios.

## Deliverables
1. Project structure: k6/scenarios (smoke, load, peak, spike-voting, soak), k6/lib (config, auth, checks, helpers), k6/data, config per environment (no secrets).
2. Scripts generated from the OpenAPI spec for the endpoints above, using groups/tags, check() assertions, and thresholds (for example http_req_failed < 1%, p(95) < 800ms for GET, p(95) < 1500ms for writes; adjust per endpoint).
3. Seed data: the IDs of existing groups, sessions and rounds are provided via a JSON file loaded with SharedArray. Do not create the entities in the tests.
4. Executors: ramping-vus or ramping-arrival-rate for load and peak, a constant or spike profile for voting.
5. npm scripts or Makefile targets: perf:smoke, perf:load, perf:peak, perf:spike, perf:soak.
6. GitHub Actions workflow with workflow_dispatch (inputs: scenario, VUs, duration) and a nightly or weekly schedule; secrets from GitHub Secrets; upload the k6 summary as an artifact.
7. README: how to install k6, how to run locally, environment variables, how to read results, and a warning to never run against production.
8. Guardrail instructions for AI agents: never modify the application's source code, never commit secrets.

## Before you write code
Read the OpenAPI spec, list the endpoints you plan to include with their method and scenario, and ask me about anything missing:
- how auth tokens are obtained and when they expire
- the SLOs (target response times)
- the IDs of the seeded groups and sessions
- which endpoints write to a database or send notifications and should be treated with care
Then implement.