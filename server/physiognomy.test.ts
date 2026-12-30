import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectInteractionStream,
  decodeAndValidatePortrait,
  extractInteractionText,
  inferStreamStage,
  parseInteractionJson,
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

test('getGeminiApiKey sanitizes quotes and resolves Google API key aliases', async () => {
  const { getGeminiApiKey, isGeminiConfigured } = await import('./geminiCouncil');
  const prev = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
  };
  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    assert.equal(getGeminiApiKey(), '');
    assert.equal(isGeminiConfigured(), false);

    process.env.GOOGLE_API_KEY = '  "test-alias-key-123456"  ';
    assert.equal(getGeminiApiKey(), 'test-alias-key-123456');
    assert.equal(isGeminiConfigured(), true);

    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "'gen-ai-alias-key-987654'";
    assert.equal(getGeminiApiKey(), 'gen-ai-alias-key-987654');

    process.env.GEMINI_API_KEY = 'primary-gemini-key-555555';
    assert.equal(getGeminiApiKey(), 'primary-gemini-key-555555');
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('extractInteractionText reads output_text or trailing model_output steps', () => {
  assert.equal(extractInteractionText({ output_text: ' {"ok":true} ' }), '{"ok":true}');
  assert.equal(
    extractInteractionText({
      steps: [
        { type: 'thought', content: [{ type: 'text', text: 'thinking' }] },
        { type: 'model_output', content: [{ type: 'text', text: '{"hand":' }, { type: 'text', text: '"right"}' }] },
      ],
    }),
    '{"hand":"right"}'
  );
  assert.equal(extractInteractionText(null), '');
});

test('collectInteractionStream captures completed fallback text and surfaces stream error events', async () => {
  async function* completedOnlyStream() {
    yield { event_type: 'interaction.created' };
    yield { event_type: 'interaction.completed', interaction: { output_text: '{"ok":true}' } };
  }
  const ok = await collectInteractionStream(completedOnlyStream(), Date.now());
  assert.equal(ok.text, '{"ok":true}');
  assert.equal(ok.completed, true);
  assert.equal(ok.streamError, null);

  async function* errorStream() {
    yield { event_type: 'interaction.created' };
    yield { event_type: 'error', error: { code: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } };
  }
  const failed = await collectInteractionStream(errorStream(), Date.now());
  assert.equal(failed.text, '');
  assert.equal(failed.completed, false);
  assert.equal(failed.streamError?.code, 'RESOURCE_EXHAUSTED');
  assert.equal(failed.streamError?.message, 'Quota exceeded');

  assert.deepEqual(parseInteractionJson<{ ok: boolean }>('```json\n{"ok":true}\n```'), { ok: true });
  assert.equal(parseInteractionJson('{"truncated":'), null);
});

