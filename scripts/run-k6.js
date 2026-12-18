// Runs one k6 scenario with settings from the environment and, when present, the .env file.
//
//   node scripts/run-k6.js <smoke|load|peak|spike|soak> [extra k6 arguments]
//
// BASE_URL is passed to k6 with -e. TOKEN and the optional overrides reach k6 through the
// process environment, so the token never appears on a command line.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSafeBaseUrl } from '../k6/lib/guard.js';

const SCENARIOS = {
  smoke: 'smoke.js',
  load: 'load.js',
  peak: 'peak.js',
  spike: 'spike-voting.js',
  soak: 'soak.js',
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(`run-k6: ${message}`);
  process.exit(1);
}

// Values already present in the environment win over the .env file.
function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

const [scenario, ...extraArgs] = process.argv.slice(2);
if (!SCENARIOS[scenario]) {
  fail(`unknown scenario "${scenario || ''}". Use one of: ${Object.keys(SCENARIOS).join(', ')}.`);
}

loadDotEnv(join(root, '.env'));

let baseUrl;
try {
  baseUrl = assertSafeBaseUrl(process.env.BASE_URL, process.env.PROD_URL_PATTERNS);
} catch (error) {
  fail(error.message);
}
if (!String(process.env.TOKEN || '').trim()) {
  fail('TOKEN is not set. Put a DEV bearer token in .env or in the TOKEN environment variable.');
}

mkdirSync(join(root, 'results'), { recursive: true });

// HTML report from k6's built-in dashboard. Set K6_WEB_DASHBOARD=false to switch it off.
const SHORT_SCENARIOS = ['smoke', 'spike'];
const reportDefaults = {
  K6_WEB_DASHBOARD: 'true',
  K6_WEB_DASHBOARD_EXPORT: join('results', `${scenario}-report.html`),
  // k6 skips the report when a run is shorter than a few sampling periods.
  K6_WEB_DASHBOARD_PERIOD: SHORT_SCENARIOS.includes(scenario) ? '2s' : '10s',
};
for (const [name, value] of Object.entries(reportDefaults)) {
  if (!process.env[name]) process.env[name] = value;
}

const result = spawnSync(
  'k6',
  [
    'run',
    '-e',
    `BASE_URL=${baseUrl}`,
    '--summary-export',
    join('results', `${scenario}-summary.json`),
    ...extraArgs,
    join('k6', 'scenarios', SCENARIOS[scenario]),
  ],
  { cwd: root, stdio: 'inherit', env: process.env }
);

if (result.error) {
  fail(
    result.error.code === 'ENOENT'
      ? 'k6 was not found on the PATH. See the README for installation instructions.'
      : result.error.message
  );
}
process.exit(result.status === null ? 1 : result.status);
