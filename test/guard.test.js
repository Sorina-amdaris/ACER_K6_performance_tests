import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertSafeBaseUrl } from '../k6/lib/guard.js';

test('rejects a missing base URL', () => {
  assert.throws(() => assertSafeBaseUrl(undefined), /BASE_URL is not set/);
  assert.throws(() => assertSafeBaseUrl('   '), /BASE_URL is not set/);
});

test('rejects values that are not absolute http(s) URLs', () => {
  assert.throws(() => assertSafeBaseUrl('perf-host.example.test/api'), /absolute http\(s\) URL/);
  assert.throws(() => assertSafeBaseUrl('https://perf-host.example.test/api?code=1'), /absolute http\(s\) URL/);
});

test('rejects production-looking hosts and paths', () => {
  for (const url of [
    'https://acer-api-prod.example.test/api',
    'https://prod.example.test/api',
    'https://api.example.test/production/api',
    'https://acer-prd-api.example.test/api',
    'https://live.example.test/api',
    'https://ACER-API-PROD.example.test/api',
  ]) {
    assert.throws(() => assertSafeBaseUrl(url), /production/, url);
  }
});

test('rejects the placeholder production server from the OpenAPI spec', () => {
  assert.throws(() => assertSafeBaseUrl('https://your-function-app.azurewebsites.net/api'), /production/);
});

test('rejects hosts matching the extra production patterns', () => {
  assert.throws(() => assertSafeBaseUrl('https://acer-main.example.test/api', 'other, ACER-Main'), /production/);
});

test('does not treat words that merely contain a production token as production', () => {
  assert.equal(assertSafeBaseUrl('https://products-dev.example.test/api'), 'https://products-dev.example.test/api');
  assert.equal(assertSafeBaseUrl('https://delivery-dev.example.test/api'), 'https://delivery-dev.example.test/api');
});

test('requires https except for local hosts', () => {
  assert.throws(() => assertSafeBaseUrl('http://acer-dev.example.test/api'), /https/);
  assert.equal(assertSafeBaseUrl('http://localhost:7071/api'), 'http://localhost:7071/api');
  assert.equal(assertSafeBaseUrl('http://127.0.0.1:7071/api'), 'http://127.0.0.1:7071/api');
});

test('returns the URL without trailing slashes', () => {
  assert.equal(assertSafeBaseUrl(' https://acer-dev.example.test/api/ '), 'https://acer-dev.example.test/api');
});
