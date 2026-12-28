import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OWNERSHIP_WATERMARK_ID,
  attachOwnershipAttribution,
  decodeZeroWidthSignature,
  encodeZeroWidthSignature,
  evaluateOriginIntegrity,
} from './clientGuard';

test('evaluateOriginIntegrity classifies official production, preview/dev, and unverified clone hosts accurately', () => {
  const prod = evaluateOriginIntegrity('thienmenhai.vercel.app');
  assert.equal(prod.trusted, true);
  assert.equal(prod.mode, 'OFFICIAL_PROD');

  const preview = evaluateOriginIntegrity('ais-dev-abc123.asia-east1.run.app');
  assert.equal(preview.trusted, true);
  assert.equal(preview.mode, 'PREVIEW_OR_DEV');

  const local = evaluateOriginIntegrity('localhost');
  assert.equal(local.trusted, true);
  assert.equal(local.mode, 'PREVIEW_OR_DEV');

  const clone = evaluateOriginIntegrity('fake-copycat-site.example.com');
  assert.equal(clone.trusted, false);
  assert.equal(clone.mode, 'UNVERIFIED_CLONE');
});

test('zero-width ownership signature round-trips invisibly for copyright provenance', () => {
  const encoded = encodeZeroWidthSignature(OWNERSHIP_WATERMARK_ID);
  assert.ok(encoded.length > 0);
  const watermarked = attachOwnershipAttribution('Bản luận giải Thiên Mệnh AI');
  assert.equal(decodeZeroWidthSignature(watermarked), OWNERSHIP_WATERMARK_ID);
  assert.equal(decodeZeroWidthSignature('plain text without watermark'), null);
});
