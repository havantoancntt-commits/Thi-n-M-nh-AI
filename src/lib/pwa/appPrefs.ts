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

import type { Language, ScreenId, UserConsent } from '../types';
import {
  DEFAULT_DISPLAY_PREFS,
  DISPLAY_PREFS_STORAGE_KEY,
  sanitizeDisplayPrefs,
  type DisplayPreferences,
} from '../accessibility/displayPrefs';
import { LANGUAGE_STORAGE_KEY, parseLanguageParam } from '../i18n/languages';

export const APP_PREFS_STORAGE_KEY = 'tm_pwa_app_prefs_v1';
export const APP_PREFS_EVENT = 'tm:app-prefs-changed';
export const GUEST_CONSENT_STORAGE_KEY = 'tm_guest_consent_v1';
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
}

export function buildSettingsBackupSnapshot(params: {
  lang: Language;
  displayPrefs: DisplayPreferences;
  appPrefs: PWAAppPreferences;
  lastScreen: ScreenId | null;
  consentDraft: Omit<UserConsent, 'updatedAt'> | null;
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

export function loadConsentDraft(): Omit<UserConsent, 'updatedAt'> | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(GUEST_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeConsentDraft(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveConsentDraft(draft: Omit<UserConsent, 'updatedAt'>): void {
  if (typeof window === 'undefined') return;
  const clean = sanitizeConsentDraft(draft);
  if (!clean) return;
  const serialized = JSON.stringify(clean);
  try {
    window.localStorage.setItem(GUEST_CONSENT_STORAGE_KEY, serialized);
  } catch {
    // ignore storage errors
  }
  void idbMirrorSet(GUEST_CONSENT_STORAGE_KEY, serialized);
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
}> {
  const restoredKeys: string[] = [];
  let langRestored: Language | null = null;
  let displayRestored = false;
  let appPrefsRestored = false;
  if (typeof window === 'undefined' || !window.localStorage) {
    return { restoredKeys, langRestored, displayRestored, appPrefsRestored };
  }

  const mirrorKeys = [
    LANGUAGE_STORAGE_KEY,
    DISPLAY_PREFS_STORAGE_KEY,
    APP_PREFS_STORAGE_KEY,
    GUEST_CONSENT_STORAGE_KEY,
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
      }
    } catch {
      // ignore quota errors
    }
  }

  return { restoredKeys, langRestored, displayRestored, appPrefsRestored };
}
