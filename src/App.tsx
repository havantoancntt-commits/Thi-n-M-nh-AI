import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppConfigStatus,
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilSession,
  Language,
  PredictionCategory,
  PredictionRecord,
  ScreenId,
  UserAccount,
  UserConsent,
} from './lib/types';
import { OfflineBanner } from './components/ui/Primitives';
import { PWAUpdateToast } from './components/ui/PWAExperience';
import { InAppBrowserGuide, openInAppBrowserGuide } from './components/ui/InAppBrowserGuide';
import { detectInAppBrowserInfo } from './lib/pwa/pwaCore';
import {
  SETTINGS_VAULT_RESTORED_EVENT,
  clearBirthRecordForScope,
  clearConsentDraftForScope,
  clearNotifPrefsForScope,
  computeAccountScopeKey,
  hydrateMissingPrefsFromVault,
  idbMirrorSet,
  loadAppPrefs,
  loadBirthProfileForScope,
  loadBirthRecord,
  loadConsentRecord,
  loadLastScreenLocal,
  reconcileBirthState,
  resolveInitialPWAScreen,
  saveBirthRecord,
  saveConsentRecord,
  saveLastScreenLocal,
} from './lib/pwa/appPrefs';
import type { BirthSaveResult } from './components/ui/BirthRequiredCard';
import { applyDocumentSeo } from './lib/seo/seoMeta';
import { LANGUAGE_STORAGE_KEY, detectPreferredLanguage, parseLanguageParam } from './lib/i18n/languages';
import type { LegalTab } from './components/ui/LegalModal';
import { LandingScreen } from './components/screens/LandingScreen';
import type { InstantBirthDraft } from './components/ui/InstantDestinyPreview';
import {
  AstrolabeLoader,
  CelestialAurora,
  GlobalCardSpotlight,
  GoldenBurstCanvas,
  VisualToastHost,
} from './components/ui/LuxuryEffects';

// Lazy-load heavy routes/modals so the initial landing bundle stays tiny & instant on mobile
const AuthScreen = lazy(() =>
  import('./components/screens/AuthScreen').then((m) => ({ default: m.AuthScreen }))
);
const WorkspaceShell = lazy(() => import('./components/WorkspaceShell'));
const SupportModal = lazy(() =>
  import('./components/ui/SupportDonate').then((m) => ({ default: m.SupportModal }))
);
const LegalModal = lazy(() =>
  import('./components/ui/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const LogoutConfirmModal = lazy(() =>
  import('./components/ui/LogoutConfirmModal').then((m) => ({ default: m.LogoutConfirmModal }))
);

const WORKSPACE_SCREENS = new Set<ScreenId>([
  'dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis',
  'tu-vi', 'bat-tu', 'kinh-dich', 'physiognomy', 'palmistry', 'numerology', 'astrology',
  'psychology', 'career-wealth', 'relationships', 'council',
  'timing-radar', 'forecast', 'ledger', 'calibration', 'personal-codex', 'decade-map', 'bias-court', 'astrolabe', 'life-chronicle', 'annual-events', 'sanctuary', 'pattern-radar', 'meridian-atlas', 'solar-compass', 'bio-pulse', 'sky-dome', 'element-lens', 'report', 'settings', 'admin',
]);

function readSavedScreen(): ScreenId | null {
  const saved = loadLastScreenLocal();
  return saved && WORKSPACE_SCREENS.has(saved) ? saved : null;
}

function writeSavedScreen(screenId: ScreenId | null): void {
  saveLastScreenLocal(screenId && WORKSPACE_SCREENS.has(screenId) ? screenId : null);
}

function readGoogleHintSafe(): boolean {
  try {
    return window.localStorage.getItem('tm_has_google_session') === '1';
  } catch {
    return false;
  }
}

function readRedirectPendingSafe(): boolean {
  try {
    return window.sessionStorage.getItem('tm_google_redirect_pending') === '1';
  } catch {
    return false;
  }
}

function ScreenFallback({
  lang,
  message,
  onSkip,
}: {
  lang: Language;
  message?: string;
  onSkip?: () => void;
}) {
  const [showSkip, setShowSkip] = useState(false);

  useEffect(() => {
    if (!onSkip) return;
    const t = window.setTimeout(() => setShowSkip(true), 1600);
    return () => window.clearTimeout(t);
  }, [onSkip]);

  return (
    <div
      className="sacred-sky-canvas flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#F5F2EA]"
      role="status"
      aria-label={message || (lang === 'vi' ? 'Đang mở giao diện' : 'Loading view')}
    >
      <AstrolabeLoader size="lg" />
      <p className="font-display text-xl font-medium tracking-wide text-[#F8E8B0]">
        Thiên Mệnh AI
      </p>
      <p className="text-xs tracking-wide text-slate-400">
        {message || (lang === 'vi' ? 'Đang mở không gian Thiên Mệnh AI…' : 'Opening Thiên Mệnh AI…')}
      </p>
      {showSkip && onSkip && (
        <button
          type="button"
          onClick={onSkip}
          data-testid="skip-auth-restore-btn"
          className="mt-2 inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer"
        >
          {lang === 'vi' ? 'Vào dùng ngay (không cần chờ)' : 'Enter now without waiting'}
        </button>
      )}
    </div>
  );
}

function detectInitialLang(): Language {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  const browserLanguages =
    typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : [];
  return detectPreferredLanguage({
    search: typeof window !== 'undefined' ? window.location.search : '',
    saved,
    browserLanguages,
  });
}

function resolveInitialScreenSync(): { screen: ScreenId; guestMode: boolean } {
  if (typeof window === 'undefined') return { screen: 'landing', guestMode: false };
  try {
    const params = new URLSearchParams(window.location.search);
    const qsRaw = params.get('screen') as ScreenId | null;
    const qsScreen = qsRaw && WORKSPACE_SCREENS.has(qsRaw) && qsRaw !== 'admin' ? qsRaw : null;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const isPwaSourceParam = params.get('source') === 'pwa';
    const hasGoogleHint = readRedirectPendingSafe() || readGoogleHintSafe();
    const initialTarget = resolveInitialPWAScreen({
      queryScreen: qsScreen,
      isStandalone,
      isPwaSourceParam,
      lastSavedScreen: readSavedScreen(),
      appPrefs: loadAppPrefs(),
      hasGoogleHint,
    });
    if (initialTarget && !hasGoogleHint) {
      return { screen: initialTarget, guestMode: true };
    }
    if (qsScreen) {
      return { screen: qsScreen, guestMode: true };
    }
  } catch {
    // fallback to landing
  }
  return { screen: 'landing', guestMode: false };
}

function createFetchSignal(timeoutMs: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => window.clearTimeout(id) };
}

export default function App() {
  const [initialRoute] = useState<{ screen: ScreenId; guestMode: boolean }>(() =>
    resolveInitialScreenSync()
  );
  const [lang, setLang] = useState<Language>(() =>
    typeof window !== 'undefined' ? detectInitialLang() : 'vi'
  );
  const [screen, setScreen] = useState<ScreenId>(initialRoute.screen);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [token, setToken] = useState<string | null>(null); // held strictly in JS memory
  const [guestMode, setGuestMode] = useState(initialRoute.guestMode);
  const [configStatus, setConfigStatus] = useState<AppConfigStatus | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<{
    message: string;
    tone: 'error' | 'success';
    retryRestore?: boolean;
  } | null>(null);
  const [restoringAuth, setRestoringAuth] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return readRedirectPendingSafe() || readGoogleHintSafe();
  });
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [legalModal, setLegalModal] = useState<{ open: boolean; tab: LegalTab }>({
    open: false,
    tab: 'terms',
  });

  // Zero fake/demo seed data: hydrate only real user-entered birth data for the active guest scope
  // (when a Google session restore is pending, wait for handleAuthenticated to reconcile cleanly)
  const [birth, setBirth] = useState<BirthProfile | null>(() => {
    if (typeof window === 'undefined') return null;
    const hasGoogleHint = readRedirectPendingSafe() || readGoogleHintSafe();
    return hasGoogleHint ? null : loadBirthProfileForScope('guest');
  });
  const [bigFive, setBigFive] = useState<BigFiveScores | null>(null);
  const [behavior, setBehavior] = useState<BehaviorProfile | null>(null);
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [councilSessions, setCouncilSessions] = useState<CouncilSession[]>([]);
  const birthRef = useRef<BirthProfile | null>(birth);
  birthRef.current = birth;
  const userRef = useRef<UserAccount | null>(user);
  userRef.current = user;
  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;
  const birthSyncSeqRef = useRef(0);

  const syncBirthProfileToServerBackground = useCallback(
    async (profile: BirthProfile, authedUser: UserAccount, bearer: string) => {
      const seq = birthSyncSeqRef.current;
      const accountKey = computeAccountScopeKey(authedUser.email);
      const { id: _id, userId: _userId, updatedAt: _updatedAt, ...payload } = profile;
      try {
        const res = await fetch('/api/birth-profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!data?.birthProfile) return;
        if (birthSyncSeqRef.current !== seq) return;
        setBirth(data.birthProfile);
        saveBirthRecord(data.birthProfile, {
          scope: authedUser.id,
          accountKey,
          updatedAt: data.birthProfile.updatedAt,
          dirty: false,
        });
      } catch {
        // Keep local birth vault intact with dirty: true for next sync attempt
      }
    },
    []
  );

  const handleAuthenticated = useCallback(
    async (
      authedUser: UserAccount,
      bearer: string,
      targetScreenOverride?: ScreenId,
      preloadedWorkspace?: {
        birthProfile?: BirthProfile | null;
        bigFive?: BigFiveScores | null;
        behavior?: BehaviorProfile | null;
        predictions?: PredictionRecord[];
        councilSessions?: CouncilSession[];
      } | null
    ) => {
      setUser(authedUser);
      setToken(bearer);
      setGuestMode(false);
      setAuthNotice(null);
      const accountKey = computeAccountScopeKey(authedUser.email);
      let serverBirth: BirthProfile | null = null;
      let loadedFromServer = false;

      if (preloadedWorkspace) {
        serverBirth = preloadedWorkspace.birthProfile ?? null;
        loadedFromServer = true;
        setBigFive(preloadedWorkspace.bigFive ?? null);
        setBehavior(preloadedWorkspace.behavior ?? null);
        setPredictions(Array.isArray(preloadedWorkspace.predictions) ? preloadedWorkspace.predictions : []);
        setCouncilSessions(
          Array.isArray(preloadedWorkspace.councilSessions) ? preloadedWorkspace.councilSessions : []
        );
      } else {
        try {
          const res = await fetch('/api/workspace', {
            headers: { Authorization: `Bearer ${bearer}` },
          });
          if (res.ok) {
            const ws = await res.json();
            serverBirth = ws.birthProfile ?? null;
            loadedFromServer = true;
            setBigFive(ws.bigFive ?? null);
            setBehavior(ws.behavior ?? null);
            setPredictions(Array.isArray(ws.predictions) ? ws.predictions : []);
            setCouncilSessions(Array.isArray(ws.councilSessions) ? ws.councilSessions : []);
          } else {
            setBigFive(null);
            setBehavior(null);
            setPredictions([]);
            setCouncilSessions([]);
          }
        } catch {
          setBigFive(null);
          setBehavior(null);
          setPredictions([]);
          setCouncilSessions([]);
        }
      }

      // Reconcile server vs account-scoped local/IDB birth vault so cold starts never wipe saved birth info
      const reconciled = reconcileBirthState({
        local: loadBirthRecord(),
        server: serverBirth,
        userId: authedUser.id,
        accountKey,
      });
      setBirth(reconciled.effective);
      if (reconciled.source === 'server' && reconciled.effective) {
        saveBirthRecord(reconciled.effective, {
          scope: authedUser.id,
          accountKey,
          updatedAt: reconciled.effective.updatedAt,
          dirty: false,
        });
      } else if (reconciled.source === 'local' && reconciled.effective && reconciled.shouldSyncToServer && loadedFromServer) {
        void syncBirthProfileToServerBackground(reconciled.effective, authedUser, bearer);
      }

      const nextScreen = targetScreenOverride ?? 'dashboard';
      const safeNext: ScreenId =
        nextScreen === 'admin' &&
        !(authedUser.role === 'admin' && authedUser.email.toLowerCase() === 'prof.toan@gmail.com')
          ? 'dashboard'
          : nextScreen;
      setScreen(safeNext);
      writeSavedScreen(safeNext);
    },
    [syncBirthProfileToServerBackground]
  );

  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const refreshGoogleSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }
    const task = (async () => {
      try {
        const mod = await import('./lib/auth/googleAuth');
        let freshIdToken = await mod.getFreshGoogleIdToken(true);
        if (!freshIdToken) {
          const waited = await mod.waitForGoogleSessionIdToken(5000);
          freshIdToken = waited?.idToken ?? null;
        }
        if (!freshIdToken) return null;
        const verify = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: freshIdToken }),
        });
        if (!verify.ok) return null;
        const data = await verify.json();
        if (data?.user && data?.token) {
          setUser(data.user);
          setToken(data.token);
          return String(data.token);
        }
        return null;
      } catch {
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();
    refreshPromiseRef.current = task;
    return task;
  }, []);

  // Silently restore persisted Gmail session on reload (zero tokens saved in Web Storage)
  const restoreGoogleSession = useCallback(
    async (preferredScreen?: ScreenId | null) => {
      setRestoringAuth(true);
      try {
        // Download WorkspaceShell in parallel with Firebase Auth so the workspace mounts instantly
        void import('./components/WorkspaceShell').catch(() => {});
        const mod = await import('./lib/auth/googleAuth');
        let idToken: string | null = null;

        if (mod.hasPendingGoogleRedirect()) {
          const redirectRes = await mod.consumeGoogleRedirectResult();
          idToken = redirectRes?.idToken ?? null;
        }

        if (!idToken && mod.hasGoogleSessionHint()) {
          const persisted = await mod.waitForGoogleSessionIdToken(3500);
          idToken = persisted?.idToken ?? null;
        }

        if (!idToken) {
          // Firebase confirmed no persisted Google session remains
          mod.setGoogleSessionHint(false);
          return;
        }

        const authAbort = createFetchSignal(4500);
        let verify: Response;
        try {
          verify = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken, includeWorkspace: true }),
            signal: authAbort.signal,
          });
        } finally {
          authAbort.clear();
        }

        if (verify.status === 401 || verify.status === 403) {
          const errData = await verify.json().catch(() => null);
          await mod.signOutGoogle();
          setAuthNotice({
            tone: 'error',
            message:
              errData?.message ||
              'Phiên Google không còn hợp lệ. Vui lòng đăng nhập lại bằng Gmail.',
          });
          return;
        }

        if (!verify.ok) {
          setAuthNotice({
            tone: 'error',
            retryRestore: true,
            message:
              'Máy chủ tạm thời chưa phản hồi để khôi phục phiên Gmail. Tài khoản của bạn vẫn được giữ nguyên.',
          });
          return;
        }

        const data = await verify.json();
        if (data?.user && data?.token) {
          void hydrateMissingPrefsFromVault().catch(() => {});
          const queryParamScreen = (() => {
            try {
              const raw = new URLSearchParams(window.location.search).get('screen') as ScreenId | null;
              return raw && WORKSPACE_SCREENS.has(raw) ? raw : null;
            } catch {
              return null;
            }
          })();
          const isStandalone =
            typeof window !== 'undefined' &&
            (window.matchMedia?.('(display-mode: standalone)').matches ||
              window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
              (window.navigator as unknown as { standalone?: boolean }).standalone === true);
          const resolved = resolveInitialPWAScreen({
            queryScreen: queryParamScreen,
            isStandalone,
            isPwaSourceParam:
              typeof window !== 'undefined' &&
              new URLSearchParams(window.location.search).get('source') === 'pwa',
            lastSavedScreen: readSavedScreen(),
            appPrefs: loadAppPrefs(),
            hasGoogleHint: true,
          });
          const restoreTarget = resolved ?? preferredScreen ?? readSavedScreen() ?? 'dashboard';
          await handleAuthenticated(data.user, data.token, restoreTarget, data.workspace ?? null);
        }
      } catch (err) {
        let message =
          lang === 'vi'
            ? 'Chưa thể kết nối mạng để khôi phục phiên Gmail. Bạn có thể thử lại khi kết nối ổn định.'
            : 'Unable to reach server to restore your Google session. Please retry when online.';
        try {
          const mod = await import('./lib/auth/googleAuth');
          const code =
            typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
          if (code && code !== 'auth/network-request-failed') {
            message = mod.extractGoogleAuthErrorInfo(err, lang).message;
          }
        } catch {
          // keep fallback message
        }
        setAuthNotice({
          tone: 'error',
          retryRestore: true,
          message,
        });
      } finally {
        setRestoringAuth(false);
      }
    },
    [handleAuthenticated, lang]
  );

  // Track whether the initial language was explicitly chosen (?lang= or localStorage)
  // so cold launch NEVER overwrites an IndexedDB backup before vault hydration finishes.
  const langPersistedRef = useRef<boolean | null>(null);
  if (langPersistedRef.current === null) {
    let hasSaved = false;
    try {
      const hasQuery = new URLSearchParams(window.location.search).has('lang');
      const hasLocal = Boolean(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
      hasSaved = hasQuery || hasLocal;
    } catch {
      hasSaved = false;
    }
    langPersistedRef.current = hasSaved;
  }
  const prevLangRef = useRef<Language>(lang);

  // Persist language choice across localStorage + IndexedDB mirror and keep <html lang> accurate
  useEffect(() => {
    const userChanged = prevLangRef.current !== lang;
    prevLangRef.current = lang;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
    if (!userChanged && !langPersistedRef.current) {
      return;
    }
    langPersistedRef.current = true;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
    void idbMirrorSet(LANGUAGE_STORAGE_KEY, lang);
  }, [lang]);

  // Apply restored language & birth profile from IndexedDB vault if localStorage was evicted while closed
  useEffect(() => {
    const onVaultRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<{ langRestored?: Language | null; birthRestored?: boolean }>).detail;
      if (detail?.langRestored) {
        langPersistedRef.current = true;
        setLang(detail.langRestored);
      }
      if (detail?.birthRestored) {
        const currentUser = userRef.current;
        const currentToken = tokenRef.current;
        if (!currentUser) {
          if (!birthRef.current) {
            const restoredGuest = loadBirthProfileForScope('guest');
            if (restoredGuest) setBirth(restoredGuest);
          }
        } else {
          const accountKey = computeAccountScopeKey(currentUser.email);
          const reconciled = reconcileBirthState({
            local: loadBirthRecord(),
            server: birthRef.current,
            userId: currentUser.id,
            accountKey,
          });
          if (reconciled.source === 'local' && reconciled.effective) {
            setBirth(reconciled.effective);
            if (currentToken && reconciled.shouldSyncToServer) {
              void syncBirthProfileToServerBackground(reconciled.effective, currentUser, currentToken);
            }
          }
        }
      }
    };
    window.addEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    return () => window.removeEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
  }, [syncBirthProfileToServerBackground]);

  // Sync language across multiple open browser tabs / PWA windows
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === LANGUAGE_STORAGE_KEY && ev.newValue) {
        const next = parseLanguageParam(ev.newValue);
        if (next) setLang(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Persist current workspace screen ID for BOTH signed-in users and guests (survives PWA close)
  useEffect(() => {
    if ((user || guestMode) && WORKSPACE_SCREENS.has(screen)) {
      writeSavedScreen(screen);
    }
    applyDocumentSeo(screen, lang);
  }, [user, guestMode, screen, lang]);

  // Auto-dismiss success notices smoothly
  useEffect(() => {
    if (!authNotice || authNotice.tone !== 'success') return;
    const t = window.setTimeout(() => setAuthNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [authNotice]);

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((d: AppConfigStatus) => setConfigStatus(d))
      .catch(() => {});

    // Handle deep-link from Web Push notification click (?screen=...)
    const validDeepLinks = new Set<ScreenId>([
      'dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis',
      'tu-vi', 'bat-tu', 'kinh-dich', 'physiognomy', 'palmistry', 'numerology', 'astrology',
      'psychology', 'career-wealth', 'relationships', 'council',
      'timing-radar', 'forecast', 'ledger', 'calibration', 'personal-codex', 'decade-map', 'bias-court', 'astrolabe', 'life-chronicle', 'annual-events', 'sanctuary', 'pattern-radar', 'meridian-atlas', 'solar-compass', 'bio-pulse', 'sky-dome', 'element-lens', 'report', 'settings',
    ]);
    const params = new URLSearchParams(window.location.search);
    const qsRaw = params.get('screen') as ScreenId | null;
    const qsScreen = qsRaw && validDeepLinks.has(qsRaw) ? qsRaw : null;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const isPwaSourceParam = params.get('source') === 'pwa';
    const hasGoogleHint = readRedirectPendingSafe() || readGoogleHintSafe();
    const initialTarget = resolveInitialPWAScreen({
      queryScreen: qsScreen,
      isStandalone,
      isPwaSourceParam,
      lastSavedScreen: readSavedScreen(),
      appPrefs: loadAppPrefs(),
      hasGoogleHint,
    });
    if (initialTarget && !hasGoogleHint) {
      setGuestMode(true);
      setScreen(initialTarget);
    } else if (qsScreen) {
      setGuestMode(true);
      setScreen(qsScreen);
    }

    // Complete pending redirect OR silently restore persisted Gmail session
    if (hasGoogleHint) {
      void restoreGoogleSession(initialTarget ?? qsScreen);
    }

    // Privacy-safe visit event for landing
    import('./lib/notifications/pushClient')
      .then(({ trackVisitEvent }) => {
        trackVisitEvent({ screen: qsScreen || 'landing', lang: detectInitialLang(), token: null });
      })
      .catch(() => {});

    // Skip eager background prefetch on Save-Data or slow 2G connections
    const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const isConstrained = Boolean(conn?.saveData) || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g';
    if (isConstrained) return;

    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
      .requestIdleCallback;
    const timer = idle
      ? idle(() => {
          import('./components/WorkspaceShell').catch(() => {});
        }, { timeout: 3500 })
      : window.setTimeout(() => {
          import('./components/WorkspaceShell').catch(() => {});
        }, 2500);
    return () => {
      const cancelIdle = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idle && cancelIdle) cancelIdle(timer);
      else window.clearTimeout(timer);
    };
  }, [restoreGoogleSession]);

  const openLegal = (tab: LegalTab = 'terms') => {
    setLegalModal({ open: true, tab });
  };

  const startGuestWorkspace = () => {
    setGuestMode(true);
    setToken(null);
    setUser(null);
    if (!birthRef.current) {
      const savedGuest = loadBirthProfileForScope('guest');
      if (savedGuest) setBirth(savedGuest);
    }
    setScreen('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startGuestWithBirth = (draft: InstantBirthDraft) => {
    const nowIso = new Date().toISOString();
    const newProfile: BirthProfile = {
      ...draft,
      id: `local-${Date.now()}`,
      userId: 'local-guest',
      updatedAt: nowIso,
    };
    setGuestMode(true);
    setToken(null);
    setUser(null);
    setBirth(newProfile);
    saveBirthRecord(newProfile, { scope: 'guest', updatedAt: nowIso, dirty: false });
    setScreen('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuthScreen = () => {
    setGuestMode(false);
    setScreen('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (
      typeof navigator !== 'undefined' &&
      detectInAppBrowserInfo(navigator.userAgent || '', navigator.maxTouchPoints || 0)
    ) {
      window.setTimeout(() => openInAppBrowserGuide('google-auth'), 120);
    }
  };

  const resetWorkspaceState = () => {
    setUser(null);
    setToken(null);
    setGuestMode(false);
    setBirth(null);
    setBigFive(null);
    setBehavior(null);
    setPredictions([]);
    setCouncilSessions([]);
    writeSavedScreen(null);
  };

  const safeSignOutGoogle = async () => {
    try {
      const { signOutGoogle } = await import('./lib/auth/googleAuth');
      await signOutGoogle();
    } catch {
      try {
        window.localStorage.removeItem('tm_has_google_session');
        window.sessionStorage.removeItem('tm_google_redirect_pending');
      } catch {
        // ignore storage errors
      }
    }
  };

  const requestLogout = () => {
    setLogoutModalOpen(true);
  };

  const performLogout = async () => {
    setLoggingOut(true);
    const wasGoogle = user?.authProvider === 'google';
    try {
      if (token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
      await safeSignOutGoogle();
      resetWorkspaceState();
      setLogoutModalOpen(false);
      setScreen('landing');
      setAuthNotice({
        tone: 'success',
        message:
          lang === 'vi'
            ? wasGoogle
              ? 'Đã đăng xuất khỏi tài khoản Gmail an toàn. Dữ liệu của bạn vẫn được lưu trên máy chủ.'
              : 'Đã đăng xuất an toàn. Dữ liệu của bạn vẫn được lưu trên máy chủ.'
            : 'Signed out safely. Your saved server data remains intact.',
      });
    } finally {
      setLoggingOut(false);
    }
  };

  const extractError = async (res: Response, fallback: string) => {
    try {
      const d = await res.json();
      if (d?.error === 'CONSENT_REQUIRED') {
        return lang === 'vi'
          ? 'Cần bật đồng ý xử lý dữ liệu theo Nghị định 13/2023/NĐ-CP trong mục Cài đặt trước khi lưu.'
          : 'Please enable data processing consent in Settings before saving.';
      }
      return d?.message || fallback;
    } catch {
      return fallback;
    }
  };

  const handleSaveBirth = async (
    payload: Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>
  ): Promise<BirthSaveResult> => {
    const nowIso = new Date().toISOString();
    const seq = ++birthSyncSeqRef.current;
    const isAuthed = Boolean(token && user);
    const scope = user?.id ?? 'guest';
    const accountKey = user ? computeAccountScopeKey(user.email) : undefined;
    const localProfile: BirthProfile = {
      ...payload,
      id: birth?.id ?? `local-${Date.now()}`,
      userId: user?.id ?? 'local-guest',
      updatedAt: nowIso,
    };

    // Always commit locally first so ALL 30+ screens unlock instantaneously (zero re-entry, zero blocking)
    setBirth(localProfile);
    saveBirthRecord(localProfile, {
      scope,
      accountKey,
      updatedAt: nowIso,
      dirty: isAuthed,
    });

    if (!isAuthed || !token || !user) {
      return { syncStatus: 'local-guest' };
    }

    try {
      const res = await fetch('/api/birth-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.birthProfile && birthSyncSeqRef.current === seq) {
          setBirth(data.birthProfile);
          saveBirthRecord(data.birthProfile, {
            scope: user.id,
            accountKey,
            updatedAt: data.birthProfile.updatedAt,
            dirty: false,
          });
        }
        return { syncStatus: 'synced' };
      }
      const errBody = await res.json().catch(() => null);
      if (res.status === 403 && errBody?.error === 'CONSENT_REQUIRED') {
        return { syncStatus: 'local-consent-needed' };
      }
      return { syncStatus: 'local-offline' };
    } catch {
      return { syncStatus: 'local-offline' };
    }
  };

  const handleSaveBigFive = async (scores: BigFiveScores) => {
    if (token && user) {
      const res = await fetch('/api/assessments/big-five', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          openness: scores.openness,
          conscientiousness: scores.conscientiousness,
          extraversion: scores.extraversion,
          agreeableness: scores.agreeableness,
          neuroticism: scores.neuroticism,
          itemCount: scores.itemCount,
        }),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể lưu kết quả Big Five.' : 'Could not save Big Five scores.')
        );
      }
      const d = await res.json();
      setBigFive(d.bigFive);
      return;
    }
    setBigFive(scores);
  };

  const handleSaveBehavior = async (beh: BehaviorProfile) => {
    if (token && user) {
      const res = await fetch('/api/assessments/behavior', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(beh),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể lưu hồ sơ hành vi.' : 'Could not save behavior profile.')
        );
      }
      const d = await res.json();
      setBehavior(d.behavior);
      return;
    }
    setBehavior(beh);
  };

  const handleCreatePrediction = async (input: {
    predictionCategory: PredictionCategory;
    targetEvent: string;
    successDefinition: string;
    predictionProbability: number;
    baselineProbability: number;
    forecastHorizonDays: number;
    targetDueDate: string;
    evidenceSnapshot: string;
    assumptions: string[];
    uncertaintyFactors: string[];
    verificationMethod: string;
    scenarios: PredictionRecord['scenarios'];
  }) => {
    if (token && user) {
      const res = await fetch('/api/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể khóa dự báo.' : 'Could not lock prediction.')
        );
      }
      const d = await res.json();
      setPredictions((prev) => [d.prediction, ...prev]);
      return;
    }
    const now = new Date().toISOString();
    const predictionId = `LOCAL-PRED-${String(predictions.length + 1).padStart(3, '0')}`;
    const canonical = `${predictionId}|${input.targetEvent}|${input.predictionProbability}|${now}`;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
    const hashHex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const record: PredictionRecord = {
      ...input,
      predictionId,
      userId: 'local-guest',
      createdAt: now,
      lockedAt: now,
      integrityHash: hashHex,
      modelVersion: 'ODF-Forecast-v1.0',
      epistemicClass: 'PROBABILISTIC',
    };
    setPredictions((prev) => [record, ...prev]);
  };

  const handleVerifyPrediction = async (
    id: string,
    status: 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA',
    note: string,
    method: string
  ) => {
    if (token && user) {
      const res = await fetch(`/api/predictions/${encodeURIComponent(id)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          status,
          observedResult: note,
          verificationMethod: method,
          verifierNote: '',
        }),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể xác minh dự báo.' : 'Could not verify prediction.')
        );
      }
      const d = await res.json();
      setPredictions((prev) => prev.map((p) => (p.predictionId === id ? d.prediction : p)));
      return;
    }
    setPredictions((prev) =>
      prev.map((p) =>
        p.predictionId === id && !p.outcome
          ? {
              ...p,
              outcome: {
                outcomeId: `LOCAL-OUT-${Date.now()}`,
                predictionId: id,
                status,
                observedResult: note,
                outcomeVerifiedAt: new Date().toISOString(),
                verificationMethod: method,
                verifierNote: lang === 'vi' ? 'Phiên tạm' : 'Guest session',
              },
            }
          : p
      )
    );
  };

  const handleConsentUpdate = async (
    consent: Omit<UserConsent, 'updatedAt'>,
    clientUpdatedAt?: string
  ) => {
    if (token && user) {
      const res = await fetch('/api/user/consent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          storeBirthData: Boolean(consent.storeBirthData),
          storeAssessmentData: Boolean(consent.storeAssessmentData),
          personalIntelligenceMemory: Boolean(consent.personalIntelligenceMemory),
          aiCouncilProcessing: Boolean(consent.aiCouncilProcessing),
        }),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể cập nhật quyền riêng tư.' : 'Could not update consent.')
        );
      }
      const d = await res.json();
      if (d?.user?.id && d?.user?.consent) {
        const accountKey = computeAccountScopeKey(d.user.email);
        const latestLocal = loadConsentRecord();
        const localMs = latestLocal ? Date.parse(latestLocal.updatedAt) : 0;
        const reqMs = clientUpdatedAt ? Date.parse(clientUpdatedAt) : 0;
        const matchesUser =
          latestLocal &&
          (latestLocal.scope === d.user.id ||
            (Boolean(accountKey) && latestLocal.scope !== 'guest' && latestLocal.accountKey === accountKey));
        const hasNewerLocalPending =
          Boolean(matchesUser && latestLocal?.dirty && reqMs > 0 && localMs > reqMs);

        if (hasNewerLocalPending && latestLocal) {
          setUser({
            ...d.user,
            consent: {
              storeBirthData: latestLocal.storeBirthData,
              storeAssessmentData: latestLocal.storeAssessmentData,
              personalIntelligenceMemory: latestLocal.personalIntelligenceMemory,
              aiCouncilProcessing: latestLocal.aiCouncilProcessing,
              updatedAt: latestLocal.updatedAt,
            },
          });
          return;
        }
        setUser(d.user);
        saveConsentRecord(d.user.consent, {
          scope: d.user.id,
          accountKey,
          updatedAt: d.user.consent.updatedAt,
          dirty: false,
        });
      }
    }
  };

  const handleDeleteAccount = async () => {
    const deletedUserId = user?.id ?? null;
    const deletedAccountKey = computeAccountScopeKey(user?.email);
    if (token && user) {
      await fetch('/api/user/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    }
    if (deletedUserId) {
      clearConsentDraftForScope(deletedUserId);
      clearNotifPrefsForScope(deletedUserId);
      clearBirthRecordForScope(deletedUserId, deletedAccountKey);
    }
    await safeSignOutGoogle();
    resetWorkspaceState();
    setScreen('landing');
  };

  const globalOverlays = (
    <>
      {supportOpen && (
        <Suspense fallback={null}>
          <SupportModal
            open={supportOpen}
            lang={lang}
            onClose={() => setSupportOpen(false)}
            onOpenLegal={(tab) => setLegalModal({ open: true, tab })}
          />
        </Suspense>
      )}
      {legalModal.open && (
        <Suspense fallback={null}>
          <LegalModal
            open={legalModal.open}
            lang={lang}
            initialTab={legalModal.tab}
            onClose={() => setLegalModal((m) => ({ ...m, open: false }))}
          />
        </Suspense>
      )}
      {logoutModalOpen && (
        <Suspense fallback={null}>
          <LogoutConfirmModal
            open={logoutModalOpen}
            lang={lang}
            user={user}
            loading={loggingOut}
            onCancel={() => setLogoutModalOpen(false)}
            onConfirm={performLogout}
          />
        </Suspense>
      )}
      {authNotice && (
        <div
          role={authNotice.tone === 'error' ? 'alert' : 'status'}
          className={`fixed left-1/2 top-4 z-50 flex w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 flex-col items-stretch gap-2.5 rounded-2xl border px-4 py-3 text-xs leading-relaxed shadow-[0_18px_45px_rgba(0,0,0,0.55)] backdrop-blur-sm sm:w-auto sm:max-w-lg sm:flex-row sm:items-center sm:gap-4 ${
            authNotice.tone === 'success'
              ? 'border-emerald-400/40 bg-[#071A15]/96 text-emerald-100'
              : 'border-rose-400/45 bg-[#1B0E16]/96 text-rose-100'
          }`}
        >
          <span className="min-w-0 flex-1 break-words">{authNotice.message}</span>
          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-white/10 pt-2 sm:border-t-0 sm:pt-0">
            {authNotice.retryRestore && (
              <button
                type="button"
                onClick={() => {
                  setAuthNotice(null);
                  void restoreGoogleSession();
                }}
                className="min-h-[32px] whitespace-nowrap font-semibold text-[#E5C76B] hover:underline cursor-pointer"
              >
                {lang === 'vi' ? 'Thử lại' : 'Retry'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAuthNotice(null)}
              className="min-h-[32px] whitespace-nowrap font-semibold opacity-85 hover:opacity-100 hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'Đóng' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}
      <OfflineBanner lang={lang} />
      <PWAUpdateToast lang={lang} />
      <InAppBrowserGuide lang={lang} />
      <div className="cosmic-grain no-print" aria-hidden="true" />
      <CelestialAurora />
      <GlobalCardSpotlight />
      <GoldenBurstCanvas />
      <VisualToastHost />
    </>
  );

  if (restoringAuth && !user) {
    return (
      <>
        <ScreenFallback
          lang={lang}
          message={lang === 'vi' ? 'Đang khôi phục phiên đăng nhập Gmail…' : 'Restoring your Google session…'}
          onSkip={() => {
            setRestoringAuth(false);
            setGuestMode(true);
            if (!birthRef.current) {
              const savedGuest = loadBirthProfileForScope('guest');
              if (savedGuest) setBirth(savedGuest);
            }
            setScreen((prev) => (WORKSPACE_SCREENS.has(prev) ? prev : readSavedScreen() ?? 'dashboard'));
          }}
        />
        {globalOverlays}
      </>
    );
  }

  const inWorkspace = Boolean(user || guestMode);

  if (screen === 'landing' || (!inWorkspace && screen !== 'auth')) {
    return (
      <>
        <LandingScreen
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
          onSelectLang={setLang}
          onStartFree={startGuestWorkspace}
          onStartWithBirth={startGuestWithBirth}
          onOpenAuth={openAuthScreen}
          onOpenSupport={() => setSupportOpen(true)}
          onOpenLegal={openLegal}
        />
        {globalOverlays}
      </>
    );
  }

  if (screen === 'auth' && !user) {
    return (
      <Suspense fallback={<ScreenFallback lang={lang} />}>
        <AuthScreen
          lang={lang}
          onSelectLang={setLang}
          onBack={() => setScreen('landing')}
          onAuthenticated={handleAuthenticated}
          onStartGuest={startGuestWorkspace}
          onOpenLegal={openLegal}
        />
        {globalOverlays}
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<ScreenFallback lang={lang} />}>
      <WorkspaceShell
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
        onSelectLang={setLang}
        user={user}
        token={token}
        screen={screen}
        setScreen={setScreen}
        configStatus={configStatus}
        birth={birth}
        bigFive={bigFive}
        behavior={behavior}
        predictions={predictions}
        councilSessions={councilSessions}
        onSaveBirth={handleSaveBirth}
        onSaveBigFive={handleSaveBigFive}
        onSaveBehavior={handleSaveBehavior}
        onCreatePrediction={handleCreatePrediction}
        onVerifyPrediction={handleVerifyPrediction}
        onSessionAdded={(s) => setCouncilSessions((prev) => [s, ...prev])}
        onConsentUpdate={handleConsentUpdate}
        onDeleteAccount={handleDeleteAccount}
        onLogout={requestLogout}
        onOpenAuth={openAuthScreen}
        onOpenSupport={() => setSupportOpen(true)}
        onOpenLegal={openLegal}
        onRefreshSession={user?.authProvider === 'google' ? refreshGoogleSession : undefined}
      />
      {globalOverlays}
    </Suspense>
  );
}
