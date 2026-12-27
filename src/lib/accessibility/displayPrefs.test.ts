import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DISPLAY_PREFS,
  TEXT_SCALE_META,
  buildDailyPulseSpeechText,
  cycleTextScale,
  isDefaultDisplayPrefs,
  sanitizeDisplayPrefs,
} from './displayPrefs';
import { computeDailyPulse } from '../calculations/dailyPulse';

test('sanitizeDisplayPrefs allows only valid text scales and boolean flags', () => {
  assert.deepEqual(sanitizeDisplayPrefs(null), DEFAULT_DISPLAY_PREFS);
  assert.deepEqual(sanitizeDisplayPrefs({ textScale: 'huge', highContrast: 1, reduceMotion: 'yes' }), {
    textScale: 'normal',
    highContrast: true,
    reduceMotion: true,
  });
  assert.deepEqual(
    sanitizeDisplayPrefs({ textScale: 'xlarge', highContrast: true, reduceMotion: false }),
    { textScale: 'xlarge', highContrast: true, reduceMotion: false }
  );
  assert.equal(isDefaultDisplayPrefs(DEFAULT_DISPLAY_PREFS), true);
  assert.equal(
    isDefaultDisplayPrefs({ textScale: 'large', highContrast: false, reduceMotion: false }),
    false
  );
});

test('cycleTextScale rotates cleanly through normal -> large -> xlarge -> normal', () => {
  assert.equal(cycleTextScale('normal'), 'large');
  assert.equal(cycleTextScale('large'), 'xlarge');
  assert.equal(cycleTextScale('xlarge'), 'normal');
  assert.ok(TEXT_SCALE_META.xlarge.rootPx > TEXT_SCALE_META.large.rootPx);
  assert.ok(TEXT_SCALE_META.large.rootPx > TEXT_SCALE_META.normal.rootPx);
  assert.ok(TEXT_SCALE_META.xlarge.speechRate < TEXT_SCALE_META.normal.speechRate);
});

test('buildDailyPulseSpeechText produces warm, plain-language VI and EN audio scripts', () => {
  const pulse = computeDailyPulse({ date: new Date(2026, 11, 27, 9, 0, 0) });

  const vi = buildDailyPulseSpeechText(pulse, 'vi', 'Cô Lan');
  assert.match(vi, /Xin chào Cô Lan\./);
  assert.match(vi, /trên 100 điểm/);
  assert.match(vi, /Giờ|giờ/i);
  assert.doesNotMatch(vi, /\*\*|##|`|\|/);

  const en = buildDailyPulseSpeechText(pulse, 'en', 'Mr. Minh');
  assert.match(en, /Hello Mr\. Minh\./);
  assert.match(en, /out of 100/);
  assert.match(en, /golden windows/i);
  assert.doesNotMatch(en, /\*\*|##|`|\|/);
});
