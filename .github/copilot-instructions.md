# Instructions for AI agents: ACER k6 performance tests

This repository holds k6 performance tests for the ACER API. It contains tests only.

## Hard rules

1. **DEV only, never production.** These tests exist for the DEV environment. Do not write,
   suggest or run anything that targets production.
2. **The base URL comes from `BASE_URL`; never hardcode it; never target production.** No real
   hostname may appear in any committed file: scripts, config, workflow, tests or documentation.
   Use placeholders such as `https://<perf-env-host>/api`.
3. **Ignore the `servers` section of `.github/docs/openapi.json`.** It lists other URLs, possibly
   production. Use the spec for paths, parameters and schemas only.
4. **Keep the guard.** `k6/lib/guard.js` (enforced by `k6/lib/config.js`) stops the run when
   `BASE_URL` is missing or matches a production pattern. Never remove, bypass or loosen it. Add
   patterns when a production hostname becomes known.
5. **Never modify the application's source code.** If a test exposes an application problem,
   report it; do not change the application, its configuration or its infrastructure.
6. **Never commit secrets.** Tokens come from environment variables (`TOKEN`). Never put a token,
   password, key or connection string in a script, config file, workflow, document or log
   message. `.env` and `k6/data/seed.json` stay gitignored. In CI, values come from GitHub
   Secrets and are passed through `env:`.

## Workload rules

- Model the real volumes: about 1,500 external users; about 120 members per group; about 9
  events per year per WG or TF (the oldest groups have events since 2011), 4 to 5 for AB, 8 to 10
  for BoR; about 45 voting sessions per year with one round on average; about 5 appeals per year,
  each with cases.
- Request mix: mostly GET (about 75%), a voting spike of about 120 members casting a vote in a
  short window, and low-volume writes.
- Entities (WG, TF, BOA, AB, BOR), voting sessions and rounds are created once outside the
  tests. Reference them through `k6/data/seed.json`; never create them in a test.
- Deletes run only in setup and teardown, for cleanup, with one documented exception: the
  `AddEvent`/`UpdateEvent` write pair in `k6/lib/writes.js` deletes the event it just created
  immediately afterward, in the same iteration. This exists because cleanup normally finds
  `k6-perf` events via `GetCaseEvents`, which is currently disabled (see the README's Known
  gaps), so the setup/teardown sweep cannot see them. Outside that one case, never put a delete
  in a load scenario, and only ever delete records the tests created (titles starting with
  `k6-perf`). Remove the exception once `GetCaseEvents` works again and teardown-based cleanup
  can take over.
- Writes stay opt-in behind `ENABLE_WRITES` and `ENABLE_PERMANENT_WRITES`. DEV is connected to
  real Outlook mailboxes: never add attendees to an event and never call an endpoint that sends
  email or invitations.
- Do not add the endpoints the README lists as left out (user management, entity update and
  delete, voting lifecycle, status changes, proxies, Outlook) unless the user asks for them.

## Tech choices

- Plain JavaScript k6 scripts. No TypeScript, no bundler, no npm dependencies.
- Layout: `k6/scenarios` (one file per scenario), `k6/lib` (shared code), `k6/data` (seed data),
  `config/<environment>.json` (profiles and thresholds, no secrets and no URLs).
- Scripts read the base URL with `__ENV.BASE_URL` and are run with
  `k6 run -e BASE_URL=$BASE_URL ...` or through the `perf:*` npm scripts.
- `.env` (gitignored) holds `BASE_URL` and `TOKEN` locally. `.env.example` holds placeholders
  only.
- Send every request through `callApi` in `k6/lib/helpers.js` so it gets auth headers, tags and
  checks. Thresholds come from `config/dev.json`, not from scenario files.

## Adding an endpoint

1. Add it to `k6/lib/endpoints.js` with the method, path, tag, kind and success status from the
   spec.
2. Call it from a flow in `k6/lib/flows.js` (reads) or `k6/lib/writes.js` (writes, opt-in, with
   cleanup in setup and teardown).
3. Take the IDs it needs from `k6/data/seed.json` and document the new fields in
   `k6/data/seed.example.json` and the README.
4. Run `npm test`, then `npm run perf:smoke` against DEV.
