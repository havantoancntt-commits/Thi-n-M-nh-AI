import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_PREFS,
  buildSettingsBackupSnapshot,
  formatStorageBytes,
  parseSettingsBackupSnapshot,
  resolveInitialPWAScreen,
  sanitizeAppPrefs,
  sanitizeConsentDraft,
  sanitizeRestorableScreen,
} from './appPrefs';

test('sanitizeAppPrefs guards invalid values and preserves valid choices', () => {
  const clean = sanitizeAppPrefs({
    startupScreen: 'solar-compass',
    autoCheckUpdates: false,
    hapticsEnabled: false,
    keepScreenAwake: true,
    compassNorthRef: 'magnetic',
    updatedAt: '2027-01-01T00:00:00.000Z',
  });
  assert.equal(clean.startupScreen, 'solar-compass');
  assert.equal(clean.autoCheckUpdates, false);
  assert.equal(clean.hapticsEnabled, false);
  assert.equal(clean.keepScreenAwake, true);
  assert.equal(clean.compassNorthRef, 'magnetic');

  const fallback = sanitizeAppPrefs({ startupScreen: 'evil-screen', compassNorthRef: 'invalid' });
  assert.equal(fallback.startupScreen, 'last');
  assert.equal(fallback.autoCheckUpdates, true);
  assert.equal(fallback.hapticsEnabled, true);
  assert.equal(fallback.keepScreenAwake, false);
  assert.equal(fallback.compassNorthRef, 'true');
});

test('resolveInitialPWAScreen respects deep links, pinned startup screen, and last screen resume', () => {
  // Deep link always wins
  assert.equal(
    resolveInitialPWAScreen({
      queryScreen: 'tu-vi',
      isStandalone: true,
      isPwaSourceParam: true,
      lastSavedScreen: 'sanctuary',
      appPrefs: { ...DEFAULT_APP_PREFS, startupScreen: 'timing-radar' },
      hasGoogleHint: true,
    }),
    'tu-vi'
  );

  // Installed PWA with startupScreen='last' resumes exact last screen after close
  assert.equal(
    resolveInitialPWAScreen({
      queryScreen: null,
      isStandalone: true,
      isPwaSourceParam: false,
      lastSavedScreen: 'solar-compass',
      appPrefs: { ...DEFAULT_APP_PREFS, startupScreen: 'last' },
      hasGoogleHint: false,
    }),
    'solar-compass'
  );

  // Installed PWA with pinned startupScreen opens directly to pinned screen
  assert.equal(
    resolveInitialPWAScreen({
      queryScreen: null,
      isStandalone: false,
      isPwaSourceParam: true,
      lastSavedScreen: 'bio-pulse',
      appPrefs: { ...DEFAULT_APP_PREFS, startupScreen: 'sanctuary' },
      hasGoogleHint: false,
    }),
    'sanctuary'
  );

  // Normal web browser landing visit stays on landing
  assert.equal(
    resolveInitialPWAScreen({
      queryScreen: null,
      isStandalone: false,
      isPwaSourceParam: false,
      lastSavedScreen: 'dashboard',
      appPrefs: DEFAULT_APP_PREFS,
      hasGoogleHint: false,
    }),
    null
  );
});

test('settings backup snapshot round-trips cleanly and rejects foreign JSON', () => {
  const snap = buildSettingsBackupSnapshot({
    lang: 'en',
    displayPrefs: { textScale: 'xlarge', highContrast: true, reduceMotion: true },
    appPrefs: { ...DEFAULT_APP_PREFS, startupScreen: 'timing-radar', hapticsEnabled: false },
    lastScreen: 'bat-tu',
    consentDraft: {
      storeBirthData: true,
      storeAssessmentData: false,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: true,
    },
    nowIso: '2027-01-01T12:00:00.000Z',
  });

  const parsed = parseSettingsBackupSnapshot(JSON.stringify(snap));
  assert.ok(parsed);
  assert.equal(parsed.lang, 'en');
  assert.equal(parsed.displayPrefs.textScale, 'xlarge');
  assert.equal(parsed.displayPrefs.highContrast, true);
  assert.equal(parsed.appPrefs.startupScreen, 'timing-radar');
  assert.equal(parsed.appPrefs.hapticsEnabled, false);
  assert.equal(parsed.lastScreen, 'bat-tu');
  assert.equal(parsed.consentDraft?.storeBirthData, true);
  assert.equal(parsed.consentDraft?.storeAssessmentData, false);

  assert.equal(parseSettingsBackupSnapshot('{"app":"other"}'), null);
  assert.equal(parseSettingsBackupSnapshot('not-json'), null);
});

test('sanitizeRestorableScreen, sanitizeConsentDraft, and formatStorageBytes handle edge cases', () => {
  assert.equal(sanitizeRestorableScreen('settings'), 'settings');
  assert.equal(sanitizeRestorableScreen('admin'), null);
  assert.equal(sanitizeRestorableScreen('__proto__'), null);
  assert.equal(sanitizeConsentDraft(null), null);
  assert.equal(formatStorageBytes(null), '—');
  assert.equal(formatStorageBytes(512), '512 B');
  assert.equal(formatStorageBytes(2048), '2.0 KB');
  assert.equal(formatStorageBytes(2 * 1024 * 1024), '2.0 MB');
});
