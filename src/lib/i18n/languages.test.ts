import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SUPPORTED_LOCALES,
  detectPreferredLanguage,
  getLocaleMeta,
  parseLanguageParam,
} from './languages';

test('parseLanguageParam normalizes locale tags cleanly and rejects unsupported values', () => {
  assert.equal(parseLanguageParam('vi'), 'vi');
  assert.equal(parseLanguageParam('VI-VN'), 'vi');
  assert.equal(parseLanguageParam('en'), 'en');
  assert.equal(parseLanguageParam('en-US'), 'en');
  assert.equal(parseLanguageParam('fr'), null);
  assert.equal(parseLanguageParam(''), null);
  assert.equal(parseLanguageParam(null), null);
});

test('detectPreferredLanguage honors priority: URL query > saved preference > browser language > vi default', () => {
  // URL ?lang=en overrides saved Vietnamese preference (matches SEO hreflang links)
  assert.equal(
    detectPreferredLanguage({ search: '?screen=tu-vi&lang=en', saved: 'vi', browserLanguages: ['vi-VN'] }),
    'en'
  );
  // Saved preference overrides browser language
  assert.equal(
    detectPreferredLanguage({ search: '', saved: 'vi', browserLanguages: ['en-US'] }),
    'vi'
  );
  // International browser (non-vi) defaults to English automatically
  assert.equal(
    detectPreferredLanguage({ search: '', saved: null, browserLanguages: ['en-GB', 'fr-FR'] }),
    'en'
  );
  assert.equal(
    detectPreferredLanguage({ search: '', saved: null, browserLanguages: ['ja-JP'] }),
    'en'
  );
  // Vietnamese browser defaults to Vietnamese
  assert.equal(
    detectPreferredLanguage({ search: '', saved: null, browserLanguages: ['vi-VN', 'en-US'] }),
    'vi'
  );
  // Fallback when nothing is present
  assert.equal(detectPreferredLanguage({}), 'vi');
});

test('SUPPORTED_LOCALES contains only complete VI and EN locales with valid metadata', () => {
  assert.equal(SUPPORTED_LOCALES.length, 2);
  assert.equal(getLocaleMeta('vi').shortCode, 'VI');
  assert.equal(getLocaleMeta('en').shortCode, 'EN');
  assert.equal(getLocaleMeta('vi').nativeName, 'Tiếng Việt');
  assert.equal(getLocaleMeta('en').nativeName, 'English');
});
