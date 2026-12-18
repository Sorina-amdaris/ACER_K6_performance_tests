// Base URL guard. Pure JavaScript (no k6 imports) so it is shared by the k6
// scripts, the Node runner and the unit tests.
//
// Rule: the base URL comes from BASE_URL; never hardcode it; never target production.

const PRODUCTION_PATTERNS = [
  /(^|[^a-z0-9])(prod|production|prd|live)([^a-z0-9]|$)/,
  // Host of the "Production API" entry in the OpenAPI `servers` section, which must never be used.
  /your-function-app/,
  // Add the real production hostname here once it is known.
];

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

export function assertSafeBaseUrl(rawBaseUrl, extraProductionPatterns) {
  const value = String(rawBaseUrl || '').trim();
  if (!value) {
    throw new Error('BASE_URL is not set. Put it in .env or pass it with: k6 run -e BASE_URL=$BASE_URL ...');
  }

  const match = /^(https?):\/\/([^/?#\s]+)(\/[^?#\s]*)?$/i.exec(value);
  if (!match) {
    throw new Error('BASE_URL must be an absolute http(s) URL without a query string.');
  }

  const scheme = match[1].toLowerCase();
  const authority = match[2].toLowerCase();
  const host = authority.replace(/^.*@/, '').replace(/:\d+$/, '');
  if (scheme !== 'https' && !LOCAL_HOSTS.includes(host)) {
    throw new Error('BASE_URL must use https (the bearer token would otherwise travel in clear text).');
  }

  const target = authority + (match[3] || '').toLowerCase();
  const extras = String(extraProductionPatterns || '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (PRODUCTION_PATTERNS.some((re) => re.test(target)) || extras.some((p) => target.includes(p))) {
    throw new Error('BASE_URL looks like a production URL. These tests must never run against production.');
  }

  return value.replace(/\/+$/, '');
}
