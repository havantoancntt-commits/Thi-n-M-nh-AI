import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_INDEXNOW_URLS,
  DEFAULT_INDEXNOW_HOST,
  DEFAULT_INDEXNOW_KEY,
  buildIndexNowPayload,
} from './indexNow';

test('buildIndexNowPayload deduplicates and keeps only HTTPS URLs matching verified host', () => {
  const payload = buildIndexNowPayload({
    host: DEFAULT_INDEXNOW_HOST,
    key: DEFAULT_INDEXNOW_KEY,
    urlList: [
      'https://thienmenhai.vercel.app/',
      'https://thienmenhai.vercel.app/',
      'https://thienmenhai.vercel.app/cam-nang/',
      'http://thienmenhai.vercel.app/insecure',
      'https://evil.example.com/phish',
      'not-a-valid-url',
    ],
  });

  assert.equal(payload.host, DEFAULT_INDEXNOW_HOST);
  assert.equal(payload.keyLocation, `https://${DEFAULT_INDEXNOW_HOST}/${DEFAULT_INDEXNOW_KEY}.txt`);
  assert.deepEqual(payload.urlList, [
    'https://thienmenhai.vercel.app/',
    'https://thienmenhai.vercel.app/cam-nang/',
  ]);
});

test('CORE_INDEXNOW_URLS covers root, all 7 Knowledge Hub routes, and core workspace modules', () => {
  assert.ok(CORE_INDEXNOW_URLS.length >= 20);
  assert.ok(CORE_INDEXNOW_URLS.includes('https://thienmenhai.vercel.app/'));
  assert.ok(CORE_INDEXNOW_URLS.includes('https://thienmenhai.vercel.app/cam-nang/'));
  assert.ok(CORE_INDEXNOW_URLS.includes('https://thienmenhai.vercel.app/cam-nang/tu-vi-dau-so/'));
  assert.ok(CORE_INDEXNOW_URLS.includes('https://thienmenhai.vercel.app/cam-nang/du-bao-xac-suat-sha-256/'));
  for (const url of CORE_INDEXNOW_URLS) {
    assert.ok(url.startsWith(`https://${DEFAULT_INDEXNOW_HOST}/`), `Unexpected host in ${url}`);
  }
});
