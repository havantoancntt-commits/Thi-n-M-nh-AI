import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_PREFS,
  buildSettingsBackupSnapshot,
  computeAccountScopeKey,
  formatStorageBytes,
  parseSettingsBackupSnapshot,
  reconcileBirthState,
  reconcileConsentState,
  reconcileNotifPrefsState,
  resolveInitialPWAScreen,
  sanitizeAppPrefs,
  sanitizeBirthProfile,
  sanitizeBirthRecord,
  sanitizeConsentDraft,
  sanitizeConsentRecord,
  sanitizeNotifPrefsRecord,
  sanitizeNotificationPrefs,
  sanitizeRestorableScreen,
  sanitizeSettingsUiPrefs,
  sanitizeSupportPrefs,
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

test('reconcileConsentState isolates accounts and protects newer local choices from stale/reset server data', () => {
  // Legacy plain object migrates safely as untagged guest with epoch timestamp
  const legacy = sanitizeConsentRecord({
    storeBirthData: true,
    storeAssessmentData: true,
    personalIntelligenceMemory: false,
    aiCouncilProcessing: true,
  });
  assert.ok(legacy);
  assert.equal(legacy.scope, 'guest');
  assert.equal(legacy.dirty, false);

  // Privacy rule (PDPL 91/2025): different user or guest draft NEVER leaks into another account
  const crossAccount = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: true,
      scope: 'user-A',
      updatedAt: '2027-05-01T10:00:00.000Z',
      dirty: true,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '2027-01-01T00:00:00.000Z',
    },
    userId: 'user-B',
  });
  assert.equal(crossAccount.source, 'server');
  assert.equal(crossAccount.shouldSyncToServer, false);
  assert.equal(crossAccount.effective.storeBirthData, false);

  // Same account with newer local record (e.g. after serverless /tmp reset) wins & triggers server re-sync
  const newerLocal = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: false,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: false,
      scope: 'user-A',
      updatedAt: '2027-05-02T12:00:00.000Z',
      dirty: false,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '2027-01-01T00:00:00.000Z',
    },
    userId: 'user-A',
  });
  assert.equal(newerLocal.source, 'local');
  assert.equal(newerLocal.shouldSyncToServer, true);
  assert.equal(newerLocal.effective.storeBirthData, true);
  assert.equal(newerLocal.effective.personalIntelligenceMemory, true);

  // Same account with newer server record updates cleanly without redundant re-sync
  const newerServer = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      scope: 'user-A',
      updatedAt: '2027-01-01T00:00:00.000Z',
      dirty: false,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: true,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: true,
      updatedAt: '2027-06-01T00:00:00.000Z',
    },
    userId: 'user-A',
  });
  assert.equal(newerServer.source, 'server');
  assert.equal(newerServer.shouldSyncToServer, false);
  assert.equal(newerServer.effective.storeAssessmentData, true);
  assert.equal(newerServer.effective.aiCouncilProcessing, true);

  // Same account with dirty flag at equal timestamp still syncs local choice
  const dirtyTie = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      scope: 'user-A',
      updatedAt: '2027-06-01T00:00:00.000Z',
      dirty: true,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '2027-06-01T00:00:00.000Z',
    },
    userId: 'user-A',
  });
  assert.equal(dirtyTie.source, 'local');
  assert.equal(dirtyTie.shouldSyncToServer, true);
  assert.equal(dirtyTie.effective.storeBirthData, true);
});

test('notification prefs sanitize bounds, reconcile timestamps, and round-trip in backup snapshots', () => {
  const clean = sanitizeNotificationPrefs({
    dailyBriefing: false,
    quietStartHour: 99,
    quietEndHour: -4,
    preferredHour: 6.4,
    maxDailyAlerts: 50,
    updatedAt: '2027-04-01T08:00:00.000Z',
  });
  assert.equal(clean.dailyBriefing, false);
  assert.equal(clean.quietStartHour, 23);
  assert.equal(clean.quietEndHour, 0);
  assert.equal(clean.preferredHour, 6);
  assert.equal(clean.maxDailyAlerts, 8);

  const rec = sanitizeNotifPrefsRecord({ prefs: clean, scope: 'user-Z', dirty: true });
  assert.ok(rec);
  const reconciled = reconcileNotifPrefsState({
    local: rec,
    server: { ...clean, dailyBriefing: true, updatedAt: '1970-01-01T00:00:00.000Z' },
    userId: 'user-Z',
  });
  assert.equal(reconciled.source, 'local');
  assert.equal(reconciled.shouldSyncToServer, true);
  assert.equal(reconciled.effective.dailyBriefing, false);

  const snap = buildSettingsBackupSnapshot({
    lang: 'vi',
    displayPrefs: { textScale: 'large', highContrast: false, reduceMotion: true },
    appPrefs: DEFAULT_APP_PREFS,
    lastScreen: 'settings',
    consentDraft: null,
    notifPrefs: clean,
    nowIso: '2027-04-01T08:05:00.000Z',
  });
  const parsed = parseSettingsBackupSnapshot(JSON.stringify(snap));
  assert.ok(parsed?.notifPrefs);
  assert.equal(parsed.notifPrefs.dailyBriefing, false);
  assert.equal(parsed.notifPrefs.maxDailyAlerts, 8);
});

test('settings UI and support/donate prefs sanitize cleanly and protect against cold-start resets', () => {
  const ui = sanitizeSettingsUiPrefs({
    activeSection: 'privacy',
    scrollY: 642.8,
    updatedAt: '2027-01-02T00:00:00.000Z',
  });
  assert.equal(ui.activeSection, 'privacy');
  assert.equal(ui.scrollY, 643);

  const badUi = sanitizeSettingsUiPrefs({ activeSection: 'evil', scrollY: -20 });
  assert.equal(badUi.activeSection, 'all');
  assert.equal(badUi.scrollY, 0);

  const sup = sanitizeSupportPrefs({
    channel: 'zalopay',
    selectedPreset: 200000,
    customAmount: '150,000abc',
    senderNote: 'Cam on Thien Menh AI rat nhieu 12345',
    updatedAt: '2027-01-02T00:00:00.000Z',
  });
  assert.equal(sup.channel, 'zalopay');
  assert.equal(sup.selectedPreset, 200000);
  assert.equal(sup.customAmount, '150000');
  assert.equal(sup.senderNote.length, 24);

  const badSup = sanitizeSupportPrefs({ channel: 'crypto', selectedPreset: 9999 });
  assert.equal(badSup.channel, 'vcb');
  assert.equal(badSup.selectedPreset, 50000);

  // Cold-start serverless /tmp user rehydration emits epoch timestamp; saved client consent MUST win
  const afterColdStart = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: true,
      scope: 'admin-1',
      updatedAt: '2027-01-02T14:50:00.000Z',
      dirty: false,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    userId: 'admin-1',
  });
  assert.equal(afterColdStart.source, 'local');
  assert.equal(afterColdStart.shouldSyncToServer, true);
  assert.equal(afterColdStart.effective.storeBirthData, true);
  assert.equal(afterColdStart.effective.aiCouncilProcessing, true);
});

test('computeAccountScopeKey preserves consent & notif prefs across serverless user.id changes without leaking across accounts', () => {
  const keyA = computeAccountScopeKey('Alice@Gmail.com');
  const keyANorm = computeAccountScopeKey('  alice@gmail.com  ');
  const keyB = computeAccountScopeKey('bob@gmail.com');

  assert.ok(keyA && /^[a-f0-9]{16}$/.test(keyA));
  assert.equal(keyA, keyANorm);
  assert.notEqual(keyA, keyB);
  assert.equal(computeAccountScopeKey(''), undefined);

  // Same verified Gmail gets a different user.id on a cold serverless instance -> saved consent survives & re-syncs
  const survivedConsent = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: true,
      scope: 'old-random-uuid-111',
      accountKey: keyA,
      updatedAt: '2027-01-02T16:34:05.000Z',
      dirty: false,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    userId: 'new-deterministic-uuid-222',
    accountKey: keyA,
  });
  assert.equal(survivedConsent.source, 'local');
  assert.equal(survivedConsent.shouldSyncToServer, true);
  assert.equal(survivedConsent.effective.storeBirthData, true);
  assert.equal(survivedConsent.effective.storeAssessmentData, true);
  assert.equal(survivedConsent.effective.personalIntelligenceMemory, true);
  assert.equal(survivedConsent.effective.aiCouncilProcessing, true);

  // Different Gmail NEVER inherits Alice's consent even when server is at epoch default
  const blockedCrossAccount = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: true,
      scope: 'old-random-uuid-111',
      accountKey: keyA,
      updatedAt: '2027-01-02T16:34:05.000Z',
      dirty: false,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    userId: 'bob-uuid-333',
    accountKey: keyB,
  });
  assert.equal(blockedCrossAccount.source, 'server');
  assert.equal(blockedCrossAccount.shouldSyncToServer, false);
  assert.equal(blockedCrossAccount.effective.storeBirthData, false);

  // Guest draft NEVER leaks into an authenticated user even if tagged with accountKey
  const blockedGuest = reconcileConsentState({
    local: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: true,
      scope: 'guest',
      accountKey: keyA,
      updatedAt: '2027-01-02T16:34:05.000Z',
      dirty: false,
    },
    server: {
      storeBirthData: false,
      storeAssessmentData: false,
      personalIntelligenceMemory: false,
      aiCouncilProcessing: false,
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    userId: 'new-deterministic-uuid-222',
    accountKey: keyA,
  });
  assert.equal(blockedGuest.source, 'server');
  assert.equal(blockedGuest.effective.storeBirthData, false);

  // Notification preferences also survive a user.id change for the same Gmail
  const notifBase = sanitizeNotificationPrefs({
    dailyBriefing: false,
    preferredHour: 9,
    updatedAt: '2027-01-02T16:34:05.000Z',
  });
  const survivedNotif = reconcileNotifPrefsState({
    local: { prefs: notifBase, scope: 'old-uuid-111', accountKey: keyA, dirty: false },
    server: { ...notifBase, dailyBriefing: true, preferredHour: 7, updatedAt: '1970-01-01T00:00:00.000Z' },
    userId: 'new-uuid-222',
    accountKey: keyA,
  });
  assert.equal(survivedNotif.source, 'local');
  assert.equal(survivedNotif.shouldSyncToServer, true);
  assert.equal(survivedNotif.effective.dailyBriefing, false);
  assert.equal(survivedNotif.effective.preferredHour, 9);
});

test('birth profile sanitizes strictly and reconciles across serverless resets without leaking between accounts or guests', () => {
  assert.equal(sanitizeBirthProfile(null), null);
  assert.equal(sanitizeBirthProfile({ year: 1800, month: 5, day: 10, hour: 8, minute: 0 }), null);

  const validProfile = sanitizeBirthProfile({
    id: 'bp-1',
    userId: 'user-a',
    fullName: 'Nguyen Van A',
    inputType: 'solar',
    year: 1994,
    month: 8,
    day: 15,
    hour: 9,
    minute: 30,
    timeCertainty: 'exact',
    genderConvention: 'male',
    birthPlace: 'Hà Nội, Việt Nam',
    latitude: 21.0285,
    longitude: 105.8542,
    timezoneOffsetHours: 7,
    timezoneIana: 'Asia/Ho_Chi_Minh',
    updatedAt: '2027-01-02T16:50:00.000Z',
  });
  assert.ok(validProfile);
  assert.equal(validProfile.year, 1994);
  assert.equal(validProfile.fullName, 'Nguyen Van A');

  const keyA = computeAccountScopeKey('usera@gmail.com');
  const keyB = computeAccountScopeKey('userb@gmail.com');
  const localRec = sanitizeBirthRecord({
    profile: validProfile,
    scope: 'old-uuid-a',
    accountKey: keyA,
    dirty: true,
    updatedAt: '2027-01-02T16:50:00.000Z',
  });
  assert.ok(localRec);

  // Serverless cold start returns server === null -> local birth survives for same Gmail and triggers re-sync
  const survivedColdStart = reconcileBirthState({
    local: localRec,
    server: null,
    userId: 'new-uuid-a',
    accountKey: keyA,
  });
  assert.equal(survivedColdStart.source, 'local');
  assert.equal(survivedColdStart.shouldSyncToServer, true);
  assert.equal(survivedColdStart.effective?.fullName, 'Nguyen Van A');

  // Different Gmail NEVER inherits User A's birth profile
  const blockedOtherAccount = reconcileBirthState({
    local: localRec,
    server: null,
    userId: 'uuid-b',
    accountKey: keyB,
  });
  assert.equal(blockedOtherAccount.source, 'none');
  assert.equal(blockedOtherAccount.shouldSyncToServer, false);
  assert.equal(blockedOtherAccount.effective, null);

  // Guest draft NEVER auto-leaks into a signed-in account
  const guestRec = sanitizeBirthRecord({
    profile: validProfile,
    scope: 'guest',
    accountKey: keyA,
    dirty: false,
    updatedAt: '2027-01-02T16:50:00.000Z',
  });
  const blockedGuest = reconcileBirthState({
    local: guestRec,
    server: null,
    userId: 'new-uuid-a',
    accountKey: keyA,
  });
  assert.equal(blockedGuest.source, 'none');
  assert.equal(blockedGuest.effective, null);

  // Newer server profile wins cleanly without redundant re-sync
  const newerServer = sanitizeBirthProfile({
    ...validProfile,
    fullName: 'Nguyen Van A (Updated)',
    updatedAt: '2027-01-02T17:10:00.000Z',
  });
  const serverWins = reconcileBirthState({
    local: localRec,
    server: newerServer,
    userId: 'new-uuid-a',
    accountKey: keyA,
  });
  assert.equal(serverWins.source, 'server');
  assert.equal(serverWins.shouldSyncToServer, false);
  assert.equal(serverWins.effective?.fullName, 'Nguyen Van A (Updated)');
});
