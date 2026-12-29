import test from 'node:test';
import assert from 'node:assert/strict';
import { palmistryRequestSchema } from './palmistry';

const FAKE_JPEG_BASE64 = 'A'.repeat(180);

test('palmistryRequestSchema accepts valid 2-hand request with consent', () => {
  const res = palmistryRequestSchema.safeParse({
    language: 'vi',
    consentAccepted: true,
    dominantHand: 'right',
    images: [
      { hand: 'right', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
      { hand: 'left', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
    ],
    birthContext: { dayMasterElement: 'Mộc', lifePath: 7 },
  });
  assert.equal(res.success, true);
});

test('palmistryRequestSchema rejects missing consent', () => {
  const res = palmistryRequestSchema.safeParse({
    language: 'vi',
    consentAccepted: false,
    dominantHand: 'left',
    images: [{ hand: 'left', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 }],
  });
  assert.equal(res.success, false);
});

test('palmistryRequestSchema rejects duplicate hand entries and >2 images', () => {
  const dup = palmistryRequestSchema.safeParse({
    language: 'en',
    consentAccepted: true,
    dominantHand: 'right',
    images: [
      { hand: 'right', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
      { hand: 'right', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
    ],
  });
  assert.equal(dup.success, false);

  const tooMany = palmistryRequestSchema.safeParse({
    language: 'vi',
    consentAccepted: true,
    dominantHand: 'right',
    images: [
      { hand: 'right', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
      { hand: 'left', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
      { hand: 'left', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 },
    ],
  });
  assert.equal(tooMany.success, false);
});

test('palmistryRequestSchema rejects invalid hand side or dominantHand', () => {
  const bad = palmistryRequestSchema.safeParse({
    language: 'vi',
    consentAccepted: true,
    dominantHand: 'center',
    images: [{ hand: 'both', mimeType: 'image/jpeg', dataBase64: FAKE_JPEG_BASE64 }],
  });
  assert.equal(bad.success, false);
});
