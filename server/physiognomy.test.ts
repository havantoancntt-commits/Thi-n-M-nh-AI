import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeAndValidatePortrait,
  inferStreamStage,
  physiognomyRequestSchema,
  verifyImageMagicBytes,
} from './physiognomy';

const VALID_JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00,
]);

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const VALID_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

test('verifyImageMagicBytes accepts genuine JPEG, PNG, and WebP headers', () => {
  assert.equal(verifyImageMagicBytes(VALID_JPEG_BYTES, 'image/jpeg'), true);
  assert.equal(verifyImageMagicBytes(VALID_PNG_BYTES, 'image/png'), true);
  assert.equal(verifyImageMagicBytes(VALID_WEBP_BYTES, 'image/webp'), true);
  assert.equal(verifyImageMagicBytes(Buffer.from('<script>alert(1)</script>'), 'image/jpeg'), false);
  assert.equal(verifyImageMagicBytes(VALID_PNG_BYTES, 'image/jpeg'), false);
});

test('decodeAndValidatePortrait strips data URL prefix and rejects spoofed payloads', () => {
  const valid = decodeAndValidatePortrait({
    angle: 'front',
    mimeType: 'image/jpeg',
    dataBase64: `data:image/jpeg;base64,${VALID_JPEG_BYTES.toString('base64')}`,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.mimeType, 'image/jpeg');
    assert.equal(valid.byteLength, VALID_JPEG_BYTES.length);
  }

  const spoofed = decodeAndValidatePortrait({
    angle: 'front',
    mimeType: 'image/jpeg',
    dataBase64: `data:image/jpeg;base64,${Buffer.from('not-actually-a-jpeg-image').toString('base64')}`,
  });
  assert.equal(spoofed.ok, false);
  if (!spoofed.ok) {
    assert.equal(spoofed.code, 'INVALID_IMAGE_SIGNATURE');
  }

  const svg = decodeAndValidatePortrait({
    angle: 'front',
    mimeType: 'image/svg+xml',
    dataBase64: Buffer.from('<svg></svg>').toString('base64'),
  });
  assert.equal(svg.ok, false);
});

test('physiognomyRequestSchema enforces consent, angle uniqueness, and max 3 images', () => {
  const fakeImg = 'A'.repeat(120);
  assert.equal(
    physiognomyRequestSchema.safeParse({
      language: 'vi',
      consentAccepted: false,
      images: [{ angle: 'front', mimeType: 'image/jpeg', dataBase64: fakeImg }],
    }).success,
    false
  );

  assert.equal(
    physiognomyRequestSchema.safeParse({
      language: 'vi',
      consentAccepted: true,
      images: [
        { angle: 'front', mimeType: 'image/jpeg', dataBase64: fakeImg },
        { angle: 'front', mimeType: 'image/jpeg', dataBase64: fakeImg },
      ],
    }).success,
    false
  );

  assert.equal(
    physiognomyRequestSchema.safeParse({
      language: 'vi',
      consentAccepted: true,
      images: [
        { angle: 'front', mimeType: 'image/jpeg', dataBase64: fakeImg },
        { angle: 'left45', mimeType: 'image/jpeg', dataBase64: fakeImg },
        { angle: 'right45', mimeType: 'image/jpeg', dataBase64: fakeImg },
      ],
      birthContext: { dayMasterElement: 'Mộc', lifePath: 7 },
    }).success,
    true
  );
});

test('inferStreamStage progresses cleanly across buffer sizes', () => {
  assert.equal(inferStreamStage(0), 'scanning_features');
  assert.equal(inferStreamStage(200), 'scanning_features');
  assert.equal(inferStreamStage(600), 'mapping_palaces');
  assert.equal(inferStreamStage(2000), 'cross_checking');
});
