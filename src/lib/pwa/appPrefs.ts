/**
 * Durable, Versioned PWA & App Preferences Engine (Dual-Layer Persistence).
 * Zero DOM dependencies in pure validation/merge helpers so rules are unit-testable via node:test.
 *
 * Guarantees user options NEVER silently reset when closing/reopening the installed PWA:
 * 1. Primary fast synchronous store: localStorage (read synchronously before first paint)
 * 2. Secondary durable mirror: IndexedDB (survives browser memory pressure & partial eviction)
 * 3. Optional OS-level protection: navigator.storage.persist() status & request
 * 4. Cross-tab / multi-window real-time sync via storage events + CustomEvent
 * 5. Portable JSON Export / Import settings snapshot (preferences only — zero secrets/tokens)
 */

import type {
  BirthProfile,
  Language,
  NotificationPreferences,
  ScreenId,
  UserConsent,
} from '../types';
import {
  DEFAULT_DISPLAY_PREFS,
  DISPLAY_PREFS_STORAGE_KEY,
  sanitizeDisplayPrefs,
  type DisplayPreferences,
} from '../accessibility/displayPrefs';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../notifications/smartEngine';
import { LANGUAGE_STORAGE_KEY, parseLanguageParam } from '../i18n/languages';

export const APP_PREFS_STORAGE_KEY = 'tm_pwa_app_prefs_v1';
export const APP_PREFS_EVENT = 'tm:app-prefs-changed';
export const GUEST_CONSENT_STORAGE_KEY = 'tm_guest_consent_v1';
export const NOTIFICATION_PREFS_STORAGE_KEY = 'tm_notif_prefs_v1';
export const SETTINGS_UI_STORAGE_KEY = 'tm_settings_ui_v1';
export const SUPPORT_PREFS_STORAGE_KEY = 'tm_support_prefs_v1';
export const COMPASS_PREFS_STORAGE_KEY = 'tm_compass_prefs_v1';
export const SOLAR_GPS_STORAGE_KEY = 'tm_solar_compass_gps_v1';
export const ICHING_HISTORY_STORAGE_KEY = 'tm_iching_history_v1';
export const BIRTH_PROFILE_STORAGE_KEY = 'tm_birth_profile_v1';
export const NOTIF_PREFS_EVENT = 'tm:notif-prefs-changed';
export const SETTINGS_VAULT_RESTORED_EVENT = 'tm:settings-vault-restored';
export const LAST_SCREEN_LOCAL_KEY = 'tm_last_screen_v1';
export const SETTINGS_VAULT_DB = 'thienmenh_settings_vault';
export const SETTINGS_VAULT_STORE = 'kv';
export const SETTINGS_VAULT_SCHEMA_VERSION = 1;

export type PWAStartupScreenMode =
  | 'last'
  | 'dashboard'
  | 'timing-radar'
  | 'sanctuary'
  | 'solar-compass';

export type CompassNorthRef = 'true' | 'magnetic';

export interface PWAAppPreferences {
  schemaVersion: number;
  startupScreen: PWAStartupScreenMode;
  autoCheckUpdates: boolean;
  hapticsEnabled: boolean;
  keepScreenAwake: boolean;
  compassNorthRef: CompassNorthRef;
  updatedAt: string;
}

export const DEFAULT_APP_PREFS: PWAAppPreferences = {
  schemaVersion: SETTINGS_VAULT_SCHEMA_VERSION,
  startupScreen: 'last',
  autoCheckUpdates: true,
  hapticsEnabled: true,
  keepScreenAwake: false,
  compassNorthRef: 'true',
  updatedAt: '1970-01-01T00:00:00.000Z',
};

export const STARTUP_SCREEN_OPTIONS: ReadonlyArray<{
  id: PWAStartupScreenMode;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}> = [
  {
    id: 'last',
    labelVi: 'Mở lại trang đang xem',
    labelEn: 'Resume last screen',
    descVi: 'Tự quay về đúng mục bạn vừa đóng',
    descEn: 'Pick up right where you closed the app',
  },
  {
    id: 'dashboard',
    labelVi: 'Bảng điều khiển Nhịp ngày',
    labelEn: 'Daily Rhythm Dashboard',
    descVi: 'Tổng quan năng lượng & Giờ Hoàng Đạo',
    descEn: 'Today’s overview & golden windows',
  },
  {
    id: 'timing-radar',
    labelVi: 'Radar 12 tháng',
    labelEn: '12-Month Timing Radar',
    descVi: 'Mở thẳng nhịp thời gian cả năm',
    descEn: 'Jump directly into annual rhythm',
  },
  {
    id: 'sanctuary',
    labelVi: 'Không gian Tĩnh tâm',
    labelEn: 'Resonance Sanctuary',
    descVi: 'Vào thẳng phiên thở & cân bằng âm thanh',
    descEn: 'Open straight into breath & soundscape',
  },
  {
    id: 'solar-compass',
    labelVi: 'La bàn Mặt Trời',
    labelEn: 'Solar Compass',
    descVi: 'Mở nhanh la bàn phương vị & nắng',
    descEn: 'Instant heading & solar alignment',
  },
];

const ALLOWED_STARTUP = new Set<PWAStartupScreenMode>([
  'last',
  'dashboard',
  'timing-radar',
  'sanctuary',
  'solar-compass',
]);

const RESTORABLE_SCREENS = new Set<ScreenId>([
  'dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis',
  'tu-vi', 'bat-tu', 'kinh-dich', 'physiognomy', 'palmistry', 'numerology', 'astrology',
  'psychology', 'career-wealth', 'relationships', 'council',
  'timing-radar', 'forecast', 'ledger', 'calibration', 'personal-codex', 'decade-map',
  'bias-court', 'astrolabe', 'life-chronicle', 'annual-events', 'sanctuary',
  'pattern-radar', 'meridian-atlas', 'solar-compass', 'bio-pulse', 'sky-dome',
  'element-lens', 'report', 'settings',
]);

export function sanitizeAppPrefs(raw: unknown): PWAAppPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APP_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const startupRaw = obj.startupScreen;
  const startupScreen: PWAStartupScreenMode =
    typeof startupRaw === 'string' && ALLOWED_STARTUP.has(startupRaw as PWAStartupScreenMode)
      ? (startupRaw as PWAStartupScreenMode)
      : 'last';

  const compassRaw = obj.compassNorthRef;
  const compassNorthRef: CompassNorthRef = compassRaw === 'magnetic' ? 'magnetic' : 'true';

  return {
    schemaVersion: SETTINGS_VAULT_SCHEMA_VERSION,
    startupScreen,
    autoCheckUpdates: obj.autoCheckUpdates !== false,
    hapticsEnabled: obj.hapticsEnabled !== false,
    keepScreenAwake: obj.keepScreenAwake === true,
    compassNorthRef,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.length >= 10
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

export interface StoredConsentRecord extends Omit<UserConsent, 'updatedAt'> {
  updatedAt: string;
  scope: string; // 'guest' or exact account userId
  accountKey?: string; // non-reversible 16-hex email hash to survive legacy serverless ID changes
  dirty: boolean;
}

export interface StoredNotifPrefsRecord {
  prefs: NotificationPreferences;
  scope: string; // 'guest' or exact account userId
  accountKey?: string;
  dirty: boolean;
}

/**
 * Pure synchronous non-reversible 16-hex hash of a normalized account email.
 * Keeps zero raw PII in Web Storage while preserving strict account isolation
 * even if a legacy backend instance ever issued a different random UUID.
 */
export function computeAccountScopeKey(email: string | null | undefined): string | undefined {
  if (typeof email !== 'string') return undefined;
  const norm = email.trim().toLowerCase();
  if (!norm) return undefined;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < norm.length; i++) {
    const ch = norm.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

function sanitizeAccountKey(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  return /^[a-f0-9]{16}$/.test(trimmed) ? trimmed : undefined;
}

export const DEFAULT_CONSENT_FLAGS: Omit<UserConsent, 'updatedAt'> = {
  storeBirthData: false,
  storeAssessmentData: false,
  personalIntelligenceMemory: false,
  aiCouncilProcessing: false,
};

function parseValidTimestampMs(iso: unknown): number {
  if (typeof iso !== 'string' || iso.length < 10) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function sanitizeConsentDraft(raw: unknown): Omit<UserConsent, 'updatedAt'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    storeBirthData: Boolean(obj.storeBirthData),
    storeAssessmentData: Boolean(obj.storeAssessmentData),
    personalIntelligenceMemory: Boolean(obj.personalIntelligenceMemory),
    aiCouncilProcessing: Boolean(obj.aiCouncilProcessing),
  };
}

export function extractConsentFlags(
  consent: Pick<
    UserConsent,
    'storeBirthData' | 'storeAssessmentData' | 'personalIntelligenceMemory' | 'aiCouncilProcessing'
  >
): Omit<UserConsent, 'updatedAt'> {
  return {
    storeBirthData: Boolean(consent.storeBirthData),
    storeAssessmentData: Boolean(consent.storeAssessmentData),
    personalIntelligenceMemory: Boolean(consent.personalIntelligenceMemory),
    aiCouncilProcessing: Boolean(consent.aiCouncilProcessing),
  };
}

export function sanitizeConsentRecord(raw: unknown): StoredConsentRecord | null {
  const flags = sanitizeConsentDraft(raw);
  if (!flags) return null;
  const obj = raw as Record<string, unknown>;
  const scopeRaw = typeof obj.scope === 'string' && obj.scope.trim().length > 0 ? obj.scope.trim() : 'guest';
  const accountKey = sanitizeAccountKey(obj.accountKey);
  const updatedMs = parseValidTimestampMs(obj.updatedAt);
  return {
    ...flags,
    scope: scopeRaw,
    ...(accountKey ? { accountKey } : {}),
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : '1970-01-01T00:00:00.000Z',
    dirty: Boolean(obj.dirty),
  };
}

/**
 * Pure timestamp-aware consent reconciliation.
 * Privacy rule (PDPL 91/2025/QH15 & Decree 13/2023/NĐ-CP):
 * - A different account (or untagged guest draft) NEVER leaks into an authenticated user.
 * - For the same userId (or matching non-PII accountKey from the same verified Gmail),
 *   a newer or dirty local record wins over a stale/reset server record
 *   and flags `shouldSyncToServer: true` so the client auto-restores it to the backend.
 */
export function reconcileConsentState(params: {
  local: StoredConsentRecord | null;
  server: UserConsent | null;
  userId: string;
  accountKey?: string;
}): {
  effective: Omit<UserConsent, 'updatedAt'>;
  updatedAt: string;
  source: 'local' | 'server' | 'default';
  shouldSyncToServer: boolean;
} {
  const matchesAccount =
    params.local &&
    (params.local.scope === params.userId ||
      (Boolean(params.accountKey) &&
        params.local.scope !== 'guest' &&
        params.local.accountKey === params.accountKey));
  const localForUser = matchesAccount ? params.local : null;
  const server = params.server ? extractConsentFlags(params.server) : null;
  const localMs = localForUser ? parseValidTimestampMs(localForUser.updatedAt) : 0;
  const serverMs = params.server ? parseValidTimestampMs(params.server.updatedAt) : 0;

  if (localForUser && server) {
    const flagsDiffer =
      localForUser.storeBirthData !== server.storeBirthData ||
      localForUser.storeAssessmentData !== server.storeAssessmentData ||
      localForUser.personalIntelligenceMemory !== server.personalIntelligenceMemory ||
      localForUser.aiCouncilProcessing !== server.aiCouncilProcessing;

    if ((localForUser.dirty && localMs >= serverMs) || localMs > serverMs) {
      return {
        effective: extractConsentFlags(localForUser),
        updatedAt: localForUser.updatedAt,
        source: 'local',
        shouldSyncToServer: flagsDiffer || localForUser.dirty,
      };
    }
    return {
      effective: server,
      updatedAt: serverMs > 0 ? new Date(serverMs).toISOString() : new Date(0).toISOString(),
      source: 'server',
      shouldSyncToServer: false,
    };
  }

  if (localForUser) {
    return {
      effective: extractConsentFlags(localForUser),
      updatedAt: localForUser.updatedAt,
      source: 'local',
      shouldSyncToServer: true,
    };
  }

  if (server) {
    return {
      effective: server,
      updatedAt: serverMs > 0 ? new Date(serverMs).toISOString() : new Date(0).toISOString(),
      source: 'server',
      shouldSyncToServer: false,
    };
  }

  return {
    effective: { ...DEFAULT_CONSENT_FLAGS },
    updatedAt: '1970-01-01T00:00:00.000Z',
    source: 'default',
    shouldSyncToServer: false,
  };
}

export function sanitizeNotificationPrefs(raw: unknown): NotificationPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  const updatedMs = parseValidTimestampMs(obj.updatedAt);
  return {
    pushEnabled: obj.pushEnabled === true,
    dailyBriefing: obj.dailyBriefing !== false,
    goldenWindow: obj.goldenWindow !== false,
    streakSaver: obj.streakSaver !== false,
    predictionDue: obj.predictionDue !== false,
    solarTerm: obj.solarTerm !== false,
    calibrationCheck: obj.calibrationCheck !== false,
    profileNudge: obj.profileNudge !== false,
    adminAnnouncements: obj.adminAnnouncements !== false,
    quietHoursEnabled: obj.quietHoursEnabled !== false,
    quietStartHour: clampInt(obj.quietStartHour, 0, 23, DEFAULT_NOTIFICATION_PREFERENCES.quietStartHour),
    quietEndHour: clampInt(obj.quietEndHour, 0, 23, DEFAULT_NOTIFICATION_PREFERENCES.quietEndHour),
    preferredHour: clampInt(obj.preferredHour, 0, 23, DEFAULT_NOTIFICATION_PREFERENCES.preferredHour),
    maxDailyAlerts: clampInt(obj.maxDailyAlerts, 1, 8, DEFAULT_NOTIFICATION_PREFERENCES.maxDailyAlerts),
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : DEFAULT_NOTIFICATION_PREFERENCES.updatedAt,
  };
}

export function sanitizeNotifPrefsRecord(raw: unknown): StoredNotifPrefsRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.prefs && typeof obj.prefs === 'object') {
    const scope = typeof obj.scope === 'string' && obj.scope.trim().length > 0 ? obj.scope.trim() : 'guest';
    const accountKey = sanitizeAccountKey(obj.accountKey);
    return {
      prefs: sanitizeNotificationPrefs(obj.prefs),
      scope,
      ...(accountKey ? { accountKey } : {}),
      dirty: Boolean(obj.dirty),
    };
  }
  return {
    prefs: sanitizeNotificationPrefs(obj),
    scope: 'guest',
    dirty: false,
  };
}

export function reconcileNotifPrefsState(params: {
  local: StoredNotifPrefsRecord | null;
  server: NotificationPreferences | null;
  userId: string;
  accountKey?: string;
}): {
  effective: NotificationPreferences;
  source: 'local' | 'server' | 'default';
  shouldSyncToServer: boolean;
} {
  const matchesAccount =
    params.local &&
    (params.local.scope === params.userId ||
      (Boolean(params.accountKey) &&
        params.local.scope !== 'guest' &&
        params.local.accountKey === params.accountKey));
  const localForUser = matchesAccount ? params.local : null;
  const server = params.server ? sanitizeNotificationPrefs(params.server) : null;
  const localMs = localForUser ? parseValidTimestampMs(localForUser.prefs.updatedAt) : 0;
  const serverMs = server ? parseValidTimestampMs(server.updatedAt) : 0;

  if (localForUser && server) {
    if ((localForUser.dirty && localMs >= serverMs) || localMs > serverMs) {
      return {
        effective: localForUser.prefs,
        source: 'local',
        shouldSyncToServer: true,
      };
    }
    return {
      effective: server,
      source: 'server',
      shouldSyncToServer: false,
    };
  }

  if (localForUser) {
    return {
      effective: localForUser.prefs,
      source: 'local',
      shouldSyncToServer: true,
    };
  }

  if (server) {
    return {
      effective: server,
      source: 'server',
      shouldSyncToServer: false,
    };
  }

  return {
    effective: { ...DEFAULT_NOTIFICATION_PREFERENCES },
    source: 'default',
    shouldSyncToServer: false,
  };
}

// =====================================================================
// Birth Profile Dual-Layer Persistence & Account-Isolated Reconciliation
// =====================================================================

export interface StoredBirthRecord {
  profile: BirthProfile;
  scope: string; // 'guest' or exact account userId
  accountKey?: string;
  dirty: boolean;
  updatedAt: string;
}

export function sanitizeBirthProfile(raw: unknown): BirthProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const year = Math.round(Number(obj.year));
  const month = Math.round(Number(obj.month));
  const day = Math.round(Number(obj.day));
  const hour = Math.round(Number(obj.hour));
  const minute = Math.round(Number(obj.minute));
  if (
    !Number.isInteger(year) || year < 1900 || year > 2100 ||
    !Number.isInteger(month) || month < 1 || month > 12 ||
    !Number.isInteger(day) || day < 1 || day > 31 ||
    !Number.isInteger(hour) || hour < 0 || hour > 23 ||
    !Number.isInteger(minute) || minute < 0 || minute > 59
  ) {
    return null;
  }
  const lat = Number(obj.latitude);
  const lon = Number(obj.longitude);
  const tz = Number(obj.timezoneOffsetHours);
  const inputType = obj.inputType === 'lunar' ? 'lunar' : 'solar';
  const genderConvention = obj.genderConvention === 'female' ? 'female' : 'male';
  const timeCertainty: BirthProfile['timeCertainty'] =
    obj.timeCertainty === 'exact' || obj.timeCertainty === 'unknown' ? obj.timeCertainty : 'approximate';
  const updatedMs = parseValidTimestampMs(obj.updatedAt);
  const goals = Array.isArray(obj.currentGoals)
    ? obj.currentGoals.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).map((g) => g.trim()).slice(0, 10)
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id.trim().length > 0 ? obj.id.trim() : `local-${Date.now()}`,
    userId: typeof obj.userId === 'string' && obj.userId.trim().length > 0 ? obj.userId.trim() : 'local-guest',
    label: typeof obj.label === 'string' && obj.label.trim().length > 0 ? obj.label.trim().slice(0, 60) : 'Hồ sơ chính',
    fullName: typeof obj.fullName === 'string' ? obj.fullName.trim().slice(0, 120) : '',
    inputType,
    year,
    month,
    day,
    hour,
    minute,
    ...(obj.isLunarLeapMonth ? { isLunarLeapMonth: true } : {}),
    timeCertainty,
    genderConvention,
    birthPlace: typeof obj.birthPlace === 'string' && obj.birthPlace.trim().length > 0 ? obj.birthPlace.trim().slice(0, 120) : 'TP. Hồ Chí Minh, Việt Nam',
    latitude: Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : 10.7769,
    longitude: Number.isFinite(lon) && lon >= -180 && lon <= 180 ? lon : 106.7009,
    timezoneOffsetHours: Number.isFinite(tz) && tz >= -12 && tz <= 14 ? tz : 7,
    timezoneIana: typeof obj.timezoneIana === 'string' && obj.timezoneIana.trim().length > 0 ? obj.timezoneIana.trim().slice(0, 60) : 'Asia/Ho_Chi_Minh',
    currentGoals: goals,
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : new Date().toISOString(),
  };
}

export function sanitizeBirthRecord(raw: unknown): StoredBirthRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const profile = sanitizeBirthProfile(obj.profile);
  if (!profile) return null;
  const scope = typeof obj.scope === 'string' && obj.scope.trim().length > 0 ? obj.scope.trim() : 'guest';
  const accountKey = sanitizeAccountKey(obj.accountKey);
  const updatedMs = parseValidTimestampMs(obj.updatedAt ?? profile.updatedAt);
  return {
    profile,
    scope,
    ...(accountKey ? { accountKey } : {}),
    dirty: Boolean(obj.dirty),
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : profile.updatedAt,
  };
}

/**
 * Pure timestamp-aware BirthProfile reconciliation.
 * Privacy rule (PDPL 91/2025 & Decree 13/2023):
 * - A different account or guest draft NEVER auto-leaks into an authenticated user.
 * - For the same account (matching userId or non-PII accountKey), a saved local profile
 *   survives cold serverless resets (`server === null`) and newer/dirty edits auto-sync back.
 */
export function reconcileBirthState(params: {
  local: StoredBirthRecord | null;
  server: BirthProfile | null;
  userId: string;
  accountKey?: string;
}): {
  effective: BirthProfile | null;
  source: 'local' | 'server' | 'none';
  shouldSyncToServer: boolean;
} {
  const matchesAccount =
    params.local &&
    (params.local.scope === params.userId ||
      (Boolean(params.accountKey) &&
        params.local.scope !== 'guest' &&
        params.local.accountKey === params.accountKey));
  const localForUser = matchesAccount ? params.local : null;
  const server = params.server ? sanitizeBirthProfile(params.server) : null;
  const localMs = localForUser ? parseValidTimestampMs(localForUser.updatedAt) : 0;
  const serverMs = server ? parseValidTimestampMs(server.updatedAt) : 0;

  if (localForUser && server) {
    if ((localForUser.dirty && localMs >= serverMs) || localMs > serverMs) {
      return {
        effective: localForUser.profile,
        source: 'local',
        shouldSyncToServer: true,
      };
    }
    return {
      effective: server,
      source: 'server',
      shouldSyncToServer: false,
    };
  }

  if (localForUser) {
    return {
      effective: localForUser.profile,
      source: 'local',
      shouldSyncToServer: true,
    };
  }

  if (server) {
    return {
      effective: server,
      source: 'server',
      shouldSyncToServer: false,
    };
  }

  return {
    effective: null,
    source: 'none',
    shouldSyncToServer: false,
  };
}

export type SettingsSectionId = 'all' | 'display' | 'app' | 'privacy' | 'support';

export interface SettingsUiPrefs {
  activeSection: SettingsSectionId;
  scrollY: number;
  updatedAt: string;
}

export const DEFAULT_SETTINGS_UI_PREFS: SettingsUiPrefs = {
  activeSection: 'all',
  scrollY: 0,
  updatedAt: '1970-01-01T00:00:00.000Z',
};

const ALLOWED_SETTINGS_SECTIONS = new Set<SettingsSectionId>([
  'all',
  'display',
  'app',
  'privacy',
  'support',
]);

export function sanitizeSettingsUiPrefs(raw: unknown): SettingsUiPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS_UI_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const sec = obj.activeSection;
  const activeSection: SettingsSectionId =
    typeof sec === 'string' && ALLOWED_SETTINGS_SECTIONS.has(sec as SettingsSectionId)
      ? (sec as SettingsSectionId)
      : 'all';
  const scrollRaw = typeof obj.scrollY === 'number' ? obj.scrollY : Number(obj.scrollY);
  const scrollY = Number.isFinite(scrollRaw) && scrollRaw >= 0 ? Math.min(20000, Math.round(scrollRaw)) : 0;
  const updatedMs = parseValidTimestampMs(obj.updatedAt);
  return {
    activeSection,
    scrollY,
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : DEFAULT_SETTINGS_UI_PREFS.updatedAt,
  };
}

export interface SupportDraftPrefs {
  channel: 'vcb' | 'zalopay';
  selectedPreset: number;
  customAmount: string;
  senderNote: string;
  updatedAt: string;
}

export const DEFAULT_SUPPORT_PREFS: SupportDraftPrefs = {
  channel: 'vcb',
  selectedPreset: 50000,
  customAmount: '',
  senderNote: '',
  updatedAt: '1970-01-01T00:00:00.000Z',
};

const ALLOWED_DONATE_PRESETS = new Set([0, 20000, 50000, 100000, 200000, 500000]);

export function sanitizeSupportPrefs(raw: unknown): SupportDraftPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SUPPORT_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const channel: 'vcb' | 'zalopay' = obj.channel === 'zalopay' ? 'zalopay' : 'vcb';
  const presetRaw = typeof obj.selectedPreset === 'number' ? obj.selectedPreset : Number(obj.selectedPreset);
  const selectedPreset = ALLOWED_DONATE_PRESETS.has(presetRaw) ? presetRaw : 50000;
  const customAmount =
    typeof obj.customAmount === 'string'
      ? obj.customAmount.replace(/[^\d]/g, '').slice(0, 9)
      : '';
  const senderNote =
    typeof obj.senderNote === 'string' ? obj.senderNote.slice(0, 24) : '';
  const updatedMs = parseValidTimestampMs(obj.updatedAt);
  return {
    channel,
    selectedPreset,
    customAmount,
    senderNote,
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : DEFAULT_SUPPORT_PREFS.updatedAt,
  };
}

export function sanitizeRestorableScreen(raw: unknown): ScreenId | null {
  if (typeof raw !== 'string') return null;
  return RESTORABLE_SCREENS.has(raw as ScreenId) ? (raw as ScreenId) : null;
}

/**
 * Pure launch-target resolver for PWA cold open / browser reopen.
 * Priority:
 * 1. Explicit deep link query (?screen=...) from push notifications or shortcuts
 * 2. When launched as installed PWA (standalone or ?source=pwa) OR user had saved workspace screen:
 *    - If startupScreen === 'last' -> reopen lastScreen (or 'dashboard' when standalone)
 *    - Otherwise -> open user's pinned startupScreen
 * 3. Normal web browser landing visit -> null (shows landing page)
 */
export function resolveInitialPWAScreen(params: {
  queryScreen: ScreenId | null;
  isStandalone: boolean;
  isPwaSourceParam: boolean;
  lastSavedScreen: ScreenId | null;
  appPrefs: PWAAppPreferences;
  hasGoogleHint: boolean;
}): ScreenId | null {
  if (params.queryScreen) return params.queryScreen;
  if (params.hasGoogleHint) {
    if (params.appPrefs.startupScreen === 'last') {
      return params.lastSavedScreen ?? 'dashboard';
    }
    return params.appPrefs.startupScreen;
  }
  if (params.isStandalone || params.isPwaSourceParam) {
    if (params.appPrefs.startupScreen === 'last') {
      return params.lastSavedScreen ?? 'dashboard';
    }
    return params.appPrefs.startupScreen;
  }
  return null;
}

export interface SettingsBackupSnapshot {
  app: 'thien-menh-ai';
  schemaVersion: number;
  exportedAt: string;
  lang: Language;
  displayPrefs: DisplayPreferences;
  appPrefs: PWAAppPreferences;
  lastScreen: ScreenId | null;
  consentDraft: Omit<UserConsent, 'updatedAt'> | null;
  notifPrefs?: NotificationPreferences | null;
}

export function buildSettingsBackupSnapshot(params: {
  lang: Language;
  displayPrefs: DisplayPreferences;
  appPrefs: PWAAppPreferences;
  lastScreen: ScreenId | null;
  consentDraft: Omit<UserConsent, 'updatedAt'> | null;
  notifPrefs?: NotificationPreferences | null;
  nowIso?: string;
}): SettingsBackupSnapshot {
  return {
    app: 'thien-menh-ai',
    schemaVersion: SETTINGS_VAULT_SCHEMA_VERSION,
    exportedAt: params.nowIso ?? new Date().toISOString(),
    lang: params.lang === 'en' ? 'en' : 'vi',
    displayPrefs: sanitizeDisplayPrefs(params.displayPrefs),
    appPrefs: sanitizeAppPrefs(params.appPrefs),
    lastScreen: sanitizeRestorableScreen(params.lastScreen),
    consentDraft: sanitizeConsentDraft(params.consentDraft),
    ...(params.notifPrefs ? { notifPrefs: sanitizeNotificationPrefs(params.notifPrefs) } : {}),
  };
}

export function parseSettingsBackupSnapshot(rawJson: string): SettingsBackupSnapshot | null {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.app !== 'thien-menh-ai') return null;
    const lang = parseLanguageParam(typeof parsed.lang === 'string' ? parsed.lang : null) ?? 'vi';
    return {
      app: 'thien-menh-ai',
      schemaVersion: SETTINGS_VAULT_SCHEMA_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      lang,
      displayPrefs: sanitizeDisplayPrefs(parsed.displayPrefs ?? DEFAULT_DISPLAY_PREFS),
      appPrefs: sanitizeAppPrefs(parsed.appPrefs ?? DEFAULT_APP_PREFS),
      lastScreen: sanitizeRestorableScreen(parsed.lastScreen),
      consentDraft: sanitizeConsentDraft(parsed.consentDraft),
      ...(parsed.notifPrefs ? { notifPrefs: sanitizeNotificationPrefs(parsed.notifPrefs) } : {}),
    };
  } catch {
    return null;
  }
}

export function formatStorageBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// =====================================================================
// Dual-Layer Browser Storage Vault (localStorage + IndexedDB mirror)
// =====================================================================

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(SETTINGS_VAULT_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SETTINGS_VAULT_STORE)) {
          db.createObjectStore(SETTINGS_VAULT_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbMirrorSet(key: string, value: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(SETTINGS_VAULT_STORE, 'readwrite');
      tx.objectStore(SETTINGS_VAULT_STORE).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function idbMirrorGet(key: string): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(SETTINGS_VAULT_STORE, 'readonly');
      const req = tx.objectStore(SETTINGS_VAULT_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        resolve(typeof val === 'string' ? val : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export function loadAppPrefs(): PWAAppPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_APP_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(APP_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_PREFS };
    return sanitizeAppPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_APP_PREFS };
  }
}

export function saveAppPrefs(prefs: Partial<PWAAppPreferences>): PWAAppPreferences {
  const current = loadAppPrefs();
  const next = sanitizeAppPrefs({
    ...current,
    ...prefs,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(next);
    try {
      window.localStorage.setItem(APP_PREFS_STORAGE_KEY, serialized);
    } catch {
      // ignore quota errors
    }
    void idbMirrorSet(APP_PREFS_STORAGE_KEY, serialized);
    try {
      window.dispatchEvent(
        new CustomEvent<PWAAppPreferences>(APP_PREFS_EVENT, { detail: next })
      );
    } catch {
      // ignore restricted environments
    }
  }
  return next;
}

export function loadLastScreenLocal(): ScreenId | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const fromLocal = sanitizeRestorableScreen(window.localStorage.getItem(LAST_SCREEN_LOCAL_KEY));
    if (fromLocal) return fromLocal;
    // Migrate legacy sessionStorage value if present
    const legacy = sanitizeRestorableScreen(window.sessionStorage.getItem('tm_last_screen'));
    if (legacy) {
      window.localStorage.setItem(LAST_SCREEN_LOCAL_KEY, legacy);
      void idbMirrorSet(LAST_SCREEN_LOCAL_KEY, legacy);
      return legacy;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastScreenLocal(screenId: ScreenId | null): void {
  if (typeof window === 'undefined') return;
  const safe = sanitizeRestorableScreen(screenId);
  try {
    if (safe) {
      window.localStorage.setItem(LAST_SCREEN_LOCAL_KEY, safe);
      void idbMirrorSet(LAST_SCREEN_LOCAL_KEY, safe);
    } else {
      window.localStorage.removeItem(LAST_SCREEN_LOCAL_KEY);
      void idbMirrorSet(LAST_SCREEN_LOCAL_KEY, '');
    }
  } catch {
    // ignore storage errors
  }
}

export function loadConsentRecord(): StoredConsentRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(GUEST_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeConsentRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveConsentRecord(
  draft: Omit<UserConsent, 'updatedAt'>,
  opts?: { scope?: string; accountKey?: string; updatedAt?: string; dirty?: boolean }
): StoredConsentRecord | null {
  const clean = sanitizeConsentDraft(draft);
  if (!clean) return null;
  const accountKey = sanitizeAccountKey(opts?.accountKey);
  const record: StoredConsentRecord = {
    ...clean,
    scope: opts?.scope && opts.scope.trim().length > 0 ? opts.scope.trim() : 'guest',
    ...(accountKey ? { accountKey } : {}),
    updatedAt: opts?.updatedAt ?? new Date().toISOString(),
    dirty: Boolean(opts?.dirty),
  };
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(record);
    try {
      window.localStorage.setItem(GUEST_CONSENT_STORAGE_KEY, serialized);
    } catch {
      // ignore storage errors
    }
    void idbMirrorSet(GUEST_CONSENT_STORAGE_KEY, serialized);
  }
  return record;
}

export function loadConsentDraft(): Omit<UserConsent, 'updatedAt'> | null {
  const record = loadConsentRecord();
  return record ? extractConsentFlags(record) : null;
}

export function loadConsentDraftForScope(scope: string): Omit<UserConsent, 'updatedAt'> | null {
  const record = loadConsentRecord();
  if (!record || record.scope !== scope) return null;
  return extractConsentFlags(record);
}

export function saveConsentDraft(
  draft: Omit<UserConsent, 'updatedAt'>,
  opts?: { scope?: string; updatedAt?: string; dirty?: boolean }
): void {
  saveConsentRecord(draft, opts);
}

export function clearConsentDraftForScope(scope: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = loadConsentRecord();
    if (!current || current.scope !== scope) return;
    window.localStorage.removeItem(GUEST_CONSENT_STORAGE_KEY);
    void idbMirrorSet(GUEST_CONSENT_STORAGE_KEY, '');
  } catch {
    // ignore storage errors
  }
}

export function loadNotifPrefsRecord(): StoredNotifPrefsRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeNotifPrefsRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadNotifPrefsDraft(scope?: string): NotificationPreferences | null {
  const record = loadNotifPrefsRecord();
  if (!record) return null;
  if (scope && record.scope !== scope) return null;
  return record.prefs;
}

export function saveNotifPrefsDraft(
  prefs: Partial<NotificationPreferences>,
  opts?: { scope?: string; accountKey?: string; updatedAt?: string; dirty?: boolean }
): NotificationPreferences {
  const current = loadNotifPrefsDraft() ?? DEFAULT_NOTIFICATION_PREFERENCES;
  const clean = sanitizeNotificationPrefs({
    ...current,
    ...prefs,
    updatedAt: opts?.updatedAt ?? prefs.updatedAt ?? new Date().toISOString(),
  });
  const accountKey = sanitizeAccountKey(opts?.accountKey);
  const record: StoredNotifPrefsRecord = {
    prefs: clean,
    scope: opts?.scope && opts.scope.trim().length > 0 ? opts.scope.trim() : 'guest',
    ...(accountKey ? { accountKey } : {}),
    dirty: Boolean(opts?.dirty),
  };
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(record);
    try {
      window.localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, serialized);
    } catch {
      // ignore quota errors
    }
    void idbMirrorSet(NOTIFICATION_PREFS_STORAGE_KEY, serialized);
    try {
      window.dispatchEvent(
        new CustomEvent<NotificationPreferences>(NOTIF_PREFS_EVENT, { detail: clean })
      );
    } catch {
      // ignore restricted environments
    }
  }
  return clean;
}

export function clearNotifPrefsForScope(scope: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = loadNotifPrefsRecord();
    if (!current || current.scope !== scope) return;
    window.localStorage.removeItem(NOTIFICATION_PREFS_STORAGE_KEY);
    void idbMirrorSet(NOTIFICATION_PREFS_STORAGE_KEY, '');
  } catch {
    // ignore storage errors
  }
}

export function loadBirthRecord(): StoredBirthRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(BIRTH_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeBirthRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveBirthRecord(
  profile: BirthProfile,
  opts?: { scope?: string; accountKey?: string; updatedAt?: string; dirty?: boolean }
): StoredBirthRecord | null {
  const clean = sanitizeBirthProfile(profile);
  if (!clean) return null;
  const accountKey = sanitizeAccountKey(opts?.accountKey);
  const updatedAt = opts?.updatedAt ?? clean.updatedAt ?? new Date().toISOString();
  const record: StoredBirthRecord = {
    profile: { ...clean, updatedAt },
    scope: opts?.scope && opts.scope.trim().length > 0 ? opts.scope.trim() : 'guest',
    ...(accountKey ? { accountKey } : {}),
    dirty: Boolean(opts?.dirty),
    updatedAt,
  };
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(record);
    try {
      window.localStorage.setItem(BIRTH_PROFILE_STORAGE_KEY, serialized);
    } catch {
      // ignore quota errors
    }
    void idbMirrorSet(BIRTH_PROFILE_STORAGE_KEY, serialized);
  }
  return record;
}

export function loadBirthProfileForScope(scope: string, accountKey?: string): BirthProfile | null {
  const record = loadBirthRecord();
  if (!record) return null;
  if (record.scope === scope) return record.profile;
  if (scope !== 'guest' && accountKey && record.scope !== 'guest' && record.accountKey === accountKey) {
    return record.profile;
  }
  return null;
}

export function clearBirthRecordForScope(scope: string, accountKey?: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = loadBirthRecord();
    if (!current) return;
    const matches =
      current.scope === scope ||
      (scope !== 'guest' && Boolean(accountKey) && current.scope !== 'guest' && current.accountKey === accountKey);
    if (!matches) return;
    window.localStorage.removeItem(BIRTH_PROFILE_STORAGE_KEY);
    void idbMirrorSet(BIRTH_PROFILE_STORAGE_KEY, '');
  } catch {
    // ignore storage errors
  }
}

export function loadSettingsUiPrefs(): SettingsUiPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SETTINGS_UI_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_UI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS_UI_PREFS };
    return sanitizeSettingsUiPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS_UI_PREFS };
  }
}

export function saveSettingsUiPrefs(patch: Partial<SettingsUiPrefs>): SettingsUiPrefs {
  const current = loadSettingsUiPrefs();
  const next = sanitizeSettingsUiPrefs({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(next);
    try {
      window.localStorage.setItem(SETTINGS_UI_STORAGE_KEY, serialized);
    } catch {
      // ignore quota errors
    }
    void idbMirrorSet(SETTINGS_UI_STORAGE_KEY, serialized);
  }
  return next;
}

export function loadSupportPrefs(): SupportDraftPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SUPPORT_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(SUPPORT_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SUPPORT_PREFS };
    return sanitizeSupportPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SUPPORT_PREFS };
  }
}

export function saveSupportPrefs(patch: Partial<SupportDraftPrefs>): SupportDraftPrefs {
  const current = loadSupportPrefs();
  const next = sanitizeSupportPrefs({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(next);
    try {
      window.localStorage.setItem(SUPPORT_PREFS_STORAGE_KEY, serialized);
    } catch {
      // ignore quota errors
    }
    void idbMirrorSet(SUPPORT_PREFS_STORAGE_KEY, serialized);
  }
  return next;
}

export interface StoragePersistenceInfo {
  supported: boolean;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export async function inspectStoragePersistence(): Promise<StoragePersistenceInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false, usageBytes: null, quotaBytes: null };
  }
  let persisted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    persisted = false;
  }
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    // ignore
  }
  return {
    supported: typeof navigator.storage.persist === 'function',
    persisted,
    usageBytes,
    quotaBytes,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/**
 * Hydrates missing localStorage preference keys from the IndexedDB mirror on cold launch.
 * Guarantees that if the browser evicted localStorage while closed, user settings are
 * seamlessly restored rather than silently reset to defaults.
 */
export async function hydrateMissingPrefsFromVault(): Promise<{
  restoredKeys: string[];
  langRestored: Language | null;
  displayRestored: boolean;
  appPrefsRestored: boolean;
  consentRestored: boolean;
  notifPrefsRestored: boolean;
  birthRestored: boolean;
}> {
  const restoredKeys: string[] = [];
  let langRestored: Language | null = null;
  let displayRestored = false;
  let appPrefsRestored = false;
  let consentRestored = false;
  let notifPrefsRestored = false;
  let birthRestored = false;
  if (typeof window === 'undefined' || !window.localStorage) {
    return {
      restoredKeys,
      langRestored,
      displayRestored,
      appPrefsRestored,
      consentRestored,
      notifPrefsRestored,
      birthRestored,
    };
  }

  const mirrorKeys = [
    LANGUAGE_STORAGE_KEY,
    DISPLAY_PREFS_STORAGE_KEY,
    APP_PREFS_STORAGE_KEY,
    GUEST_CONSENT_STORAGE_KEY,
    NOTIFICATION_PREFS_STORAGE_KEY,
    SETTINGS_UI_STORAGE_KEY,
    SUPPORT_PREFS_STORAGE_KEY,
    COMPASS_PREFS_STORAGE_KEY,
    SOLAR_GPS_STORAGE_KEY,
    ICHING_HISTORY_STORAGE_KEY,
    BIRTH_PROFILE_STORAGE_KEY,
    LAST_SCREEN_LOCAL_KEY,
  ];

  for (const key of mirrorKeys) {
    let existing: string | null = null;
    try {
      existing = window.localStorage.getItem(key);
    } catch {
      continue;
    }
    if (existing !== null && existing !== '') {
      // Keep IndexedDB mirror fresh in the background
      void idbMirrorSet(key, existing);
      continue;
    }
    const backup = await idbMirrorGet(key);
    if (!backup) continue;
    try {
      window.localStorage.setItem(key, backup);
      restoredKeys.push(key);
      if (key === LANGUAGE_STORAGE_KEY) {
        langRestored = parseLanguageParam(backup);
      } else if (key === DISPLAY_PREFS_STORAGE_KEY) {
        displayRestored = true;
      } else if (key === APP_PREFS_STORAGE_KEY) {
        appPrefsRestored = true;
      } else if (key === GUEST_CONSENT_STORAGE_KEY) {
        consentRestored = true;
      } else if (key === NOTIFICATION_PREFS_STORAGE_KEY) {
        notifPrefsRestored = true;
      } else if (key === BIRTH_PROFILE_STORAGE_KEY) {
        birthRestored = true;
      }
    } catch {
      // ignore quota errors
    }
  }

  return {
    restoredKeys,
    langRestored,
    displayRestored,
    appPrefsRestored,
    consentRestored,
    notifPrefsRestored,
    birthRestored,
  };
}
