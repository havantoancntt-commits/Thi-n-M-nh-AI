import React, { Suspense, lazy, useEffect, useState } from 'react';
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
import type { LegalTab } from './components/ui/LegalModal';
import { LandingScreen } from './components/screens/LandingScreen';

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

function ScreenFallback({ lang }: { lang: Language }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#060913] text-[#F5F2EA]"
      role="status"
      aria-label={lang === 'vi' ? 'Đang mở giao diện' : 'Loading view'}
    >
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D4AF37]/20 border-t-[#E5C76B]" />
      <p className="text-xs tracking-wide text-slate-400">
        {lang === 'vi' ? 'Đang mở không gian Thiên Mệnh AI…' : 'Opening Thiên Mệnh AI…'}
      </p>
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>('vi');
  const [screen, setScreen] = useState<ScreenId>('landing');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [token, setToken] = useState<string | null>(null); // held strictly in JS memory
  const [guestMode, setGuestMode] = useState(false);
  const [configStatus, setConfigStatus] = useState<AppConfigStatus | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<{ open: boolean; tab: LegalTab }>({
    open: false,
    tab: 'terms',
  });

  // Zero fake/demo seed data: strictly empty until the user authenticates or enters real input
  const [birth, setBirth] = useState<BirthProfile | null>(null);
  const [bigFive, setBigFive] = useState<BigFiveScores | null>(null);
  const [behavior, setBehavior] = useState<BehaviorProfile | null>(null);
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [councilSessions, setCouncilSessions] = useState<CouncilSession[]>([]);

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((d: AppConfigStatus) => setConfigStatus(d))
      .catch(() => {});

    // Handle deep-link from Web Push notification click (?screen=...)
    const validDeepLinks = new Set<ScreenId>([
      'dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis',
      'tu-vi', 'bat-tu', 'kinh-dich', 'numerology', 'astrology',
      'psychology', 'career-wealth', 'relationships', 'council',
      'timing-radar', 'forecast', 'ledger', 'calibration', 'report', 'settings',
    ]);
    const qsRaw = new URLSearchParams(window.location.search).get('screen') as ScreenId | null;
    const qsScreen = qsRaw && validDeepLinks.has(qsRaw) ? qsRaw : null;
    if (qsScreen) {
      setGuestMode(true);
      setScreen(qsScreen);
    }

    // Complete pending Google redirect sign-in cleanly (only loads Firebase if redirect was initiated)
    try {
      if (window.sessionStorage.getItem('tm_google_redirect_pending') === '1') {
        import('./lib/auth/googleAuth')
          .then(async ({ consumeGoogleRedirectResult }) => {
            const res = await consumeGoogleRedirectResult();
            if (!res?.idToken) return;
            const verify = await fetch('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken: res.idToken }),
            });
            if (!verify.ok) return;
            const data = await verify.json();
            if (data?.user && data?.token) {
              handleAuthenticated(data.user, data.token);
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore sessionStorage access errors
    }

    // Privacy-safe visit event for landing
    import('./lib/notifications/pushClient')
      .then(({ trackVisitEvent }) => {
        trackVisitEvent({ screen: qsScreen || 'landing', lang: 'vi', token: null });
      })
      .catch(() => {});

    // Quietly prefetch WorkspaceShell during browser idle time so entering the app feels instant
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
  }, []);

  const openLegal = (tab: LegalTab = 'terms') => {
    setLegalModal({ open: true, tab });
  };

  const startGuestWorkspace = () => {
    setGuestMode(true);
    setToken(null);
    setUser(null);
    setScreen('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuthScreen = () => {
    setGuestMode(false);
    setScreen('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
  };

  const handleAuthenticated = async (authedUser: UserAccount, bearer: string) => {
    setUser(authedUser);
    setToken(bearer);
    setGuestMode(false);
    try {
      const res = await fetch('/api/workspace', {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (res.ok) {
        const ws = await res.json();
        setBirth(ws.birthProfile ?? null);
        setBigFive(ws.bigFive ?? null);
        setBehavior(ws.behavior ?? null);
        setPredictions(Array.isArray(ws.predictions) ? ws.predictions : []);
        setCouncilSessions(Array.isArray(ws.councilSessions) ? ws.councilSessions : []);
      } else {
        setBirth(null);
        setBigFive(null);
        setBehavior(null);
        setPredictions([]);
        setCouncilSessions([]);
      }
    } catch {
      setBirth(null);
      setBigFive(null);
      setBehavior(null);
      setPredictions([]);
      setCouncilSessions([]);
    }
    setScreen('dashboard');
  };

  const safeSignOutGoogle = async () => {
    try {
      const { signOutGoogle } = await import('./lib/auth/googleAuth');
      await signOutGoogle();
    } catch {
      // ignore if firebase module wasn't loaded
    }
  };

  const handleLogout = async () => {
    if (token) {
      fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
    await safeSignOutGoogle();
    resetWorkspaceState();
    setScreen('landing');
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

  const handleSaveBirth = async (payload: Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>) => {
    if (token && user) {
      const res = await fetch('/api/birth-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể lưu hồ sơ sinh.' : 'Could not save birth profile.')
        );
      }
      const data = await res.json();
      setBirth(data.birthProfile);
      return;
    }
    setBirth({
      ...payload,
      id: birth?.id ?? `local-${Date.now()}`,
      userId: 'local-guest',
      updatedAt: new Date().toISOString(),
    });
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

  const handleConsentUpdate = async (consent: Omit<UserConsent, 'updatedAt'>) => {
    if (token && user) {
      const res = await fetch('/api/user/consent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(consent),
      });
      if (!res.ok) {
        throw new Error(
          await extractError(res, lang === 'vi' ? 'Không thể cập nhật quyền riêng tư.' : 'Could not update consent.')
        );
      }
      const d = await res.json();
      setUser(d.user);
    }
  };

  const handleDeleteAccount = async () => {
    if (token && user) {
      await fetch('/api/user/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    }
    await safeSignOutGoogle();
    resetWorkspaceState();
    setScreen('landing');
  };

  const globalOverlays = (
    <>
      {supportOpen && (
        <Suspense fallback={null}>
          <SupportModal open={supportOpen} lang={lang} onClose={() => setSupportOpen(false)} />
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
      <OfflineBanner lang={lang} />
    </>
  );

  const inWorkspace = Boolean(user || guestMode);

  if (screen === 'landing' || (!inWorkspace && screen !== 'auth')) {
    return (
      <>
        <LandingScreen
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
          onStartFree={startGuestWorkspace}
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
        onLogout={handleLogout}
        onOpenAuth={openAuthScreen}
        onOpenSupport={() => setSupportOpen(true)}
        onOpenLegal={openLegal}
      />
      {globalOverlays}
    </Suspense>
  );
}
