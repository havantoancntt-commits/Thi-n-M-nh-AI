import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  LayoutDashboard,
  Menu,
  Scale,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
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
import {
  DEFAULT_BIRTH_PROFILE,
  DEMO_BEHAVIOR,
  DEMO_BIG_FIVE,
  DEMO_COUNCIL_SESSION,
  DEMO_PREDICTIONS,
} from './lib/demoData';
import { calculateBatTu } from './lib/calculations/battu';
import { calculateTuVi } from './lib/calculations/tuvi';
import { calculateNatalChart } from './lib/calculations/astrology';
import { calculateBatTrach, calculateNumerology } from './lib/calculations/numerology';
import { build12LifeCategories } from './lib/knowledge/graph';
import { NAV_LABELS } from './lib/i18n';
import { OfflineBanner } from './components/ui/Primitives';
import { UserAvatar } from './components/ui/GoogleBrand';
import {
  BackToTopButton,
  CommandPalette,
  ScrollProgressRail,
} from './components/ui/SmartEffects';
import { signOutGoogle } from './lib/auth/googleAuth';
import { LandingScreen } from './components/screens/LandingScreen';
import { AuthScreen } from './components/screens/AuthScreen';
import {
  BirthChartGraphScreen,
  BirthInputScreen,
  DashboardScreen,
  ProfileScreen,
  SynthesisScreen,
} from './components/screens/OverviewScreens';
import {
  BatTuScreen,
  KinhDichScreen,
  NumerologyScreen,
  TuViScreen,
} from './components/screens/EasternScreens';
import {
  AstrologyScreen,
  CareerWealthScreen,
  PsychologyScreen,
  RelationshipsScreen,
} from './components/screens/WesternHumanScreens';
import {
  CouncilScreen,
  ForecastScreen,
  LedgerScreen,
  MasterReportScreen,
  SettingsScreen,
} from './components/screens/CouncilForecastScreens';

const DEMO_USER: UserAccount = {
  id: 'demo-user',
  email: 'demo@thienmenh.local',
  fullName: 'Khách trải nghiệm (DEMO)',
  role: 'user',
  isDemo: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  preferredLanguage: 'vi',
  consent: {
    storeBirthData: false,
    storeAssessmentData: false,
    personalIntelligenceMemory: false,
    aiCouncilProcessing: false,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
};

const SIDEBAR_GROUPS: { titleVi: string; titleEn: string; items: ScreenId[] }[] = [
  { titleVi: 'Trung tâm', titleEn: 'Core', items: ['dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis'] },
  { titleVi: 'Phương Đông', titleEn: 'Eastern', items: ['tu-vi', 'bat-tu', 'kinh-dich', 'numerology'] },
  { titleVi: 'Phương Tây & Tâm lý', titleEn: 'Western & Human', items: ['astrology', 'psychology', 'career-wealth', 'relationships'] },
  { titleVi: 'AI & Kiểm chứng', titleEn: 'AI & Verification', items: ['council', 'forecast', 'ledger', 'report', 'settings'] },
];

export default function App() {
  const [lang, setLang] = useState<Language>('vi');
  const [screen, setScreen] = useState<ScreenId>('landing');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [token, setToken] = useState<string | null>(null); // held strictly in JS memory
  const [configStatus, setConfigStatus] = useState<AppConfigStatus | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [birth, setBirth] = useState<BirthProfile>(DEFAULT_BIRTH_PROFILE);
  const [bigFive, setBigFive] = useState<BigFiveScores | null>(DEMO_BIG_FIVE);
  const [behavior, setBehavior] = useState<BehaviorProfile | null>(DEMO_BEHAVIOR);
  const [predictions, setPredictions] = useState<PredictionRecord[]>(DEMO_PREDICTIONS);
  const [councilSessions, setCouncilSessions] = useState<CouncilSession[]>([DEMO_COUNCIL_SESSION]);

  // Global Cmd/Ctrl + K shortcut for instant Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Support ?autostart=1 to jump directly into the interactive Demo Dashboard
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setUser(DEMO_USER);
      setScreen('dashboard');
    }
    fetch('/api/status')
      .then((r) => r.json())
      .then((d: AppConfigStatus) => setConfigStatus(d))
      .catch(() => {});
  }, []);

  const enterDemo = () => {
    setUser(DEMO_USER);
    setToken(null);
    setBirth(DEFAULT_BIRTH_PROFILE);
    setBigFive(DEMO_BIG_FIVE);
    setBehavior(DEMO_BEHAVIOR);
    setPredictions(DEMO_PREDICTIONS);
    setCouncilSessions([DEMO_COUNCIL_SESSION]);
    setScreen('dashboard');
  };

  const handleAuthenticated = async (authedUser: UserAccount, bearer: string) => {
    setUser(authedUser);
    setToken(bearer);
    try {
      const res = await fetch('/api/workspace', {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (res.ok) {
        const ws = await res.json();
        setBirth(
          ws.birthProfile ?? {
            ...DEFAULT_BIRTH_PROFILE,
            userId: authedUser.id,
            fullName: authedUser.fullName,
            label: 'Hồ sơ chính',
          }
        );
        setBigFive(ws.bigFive ?? null);
        setBehavior(ws.behavior ?? null);
        setPredictions(ws.predictions ?? []);
        setCouncilSessions(ws.councilSessions ?? []);
      }
    } catch {
      // Keep clean empty user state
    }
    setScreen('dashboard');
  };

  const handleLogout = async () => {
    if (token) {
      fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
    await signOutGoogle();
    setUser(null);
    setToken(null);
    setScreen('landing');
  };

  const handleSaveBirth = async (payload: Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>) => {
    if (token && user && !user.isDemo) {
      const res = await fetch('/api/birth-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('SAVE_FAILED');
      const data = await res.json();
      setBirth(data.birthProfile);
      return;
    }
    setBirth({
      ...payload,
      id: birth.id,
      userId: user?.id ?? 'demo-user',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveBigFive = async (scores: BigFiveScores) => {
    if (token && user && !user.isDemo) {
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
      if (res.ok) {
        const d = await res.json();
        setBigFive(d.bigFive);
        return;
      }
    }
    setBigFive(scores);
  };

  const handleSaveBehavior = async (beh: BehaviorProfile) => {
    if (token && user && !user.isDemo) {
      const res = await fetch('/api/assessments/behavior', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(beh),
      });
      if (res.ok) {
        const d = await res.json();
        setBehavior(d.behavior);
        return;
      }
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
    if (token && user && !user.isDemo) {
      const res = await fetch('/api/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'FAILED');
      setPredictions((prev) => [d.prediction, ...prev]);
      return;
    }
    // Demo session immutable lock in client state with real SHA-256 via Web Crypto
    const now = new Date().toISOString();
    const predictionId = `DEMO-PRED-${String(predictions.length + 1).padStart(3, '0')}`;
    const canonical = `${predictionId}|${input.targetEvent}|${input.predictionProbability}|${now}`;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
    const hashHex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const record: PredictionRecord = {
      ...input,
      predictionId,
      userId: 'demo-user',
      createdAt: now,
      lockedAt: now,
      integrityHash: hashHex,
      modelVersion: 'ODF-Forecast-v1.0',
      epistemicClass: 'PROBABILISTIC',
      isDemo: true,
    };
    setPredictions((prev) => [record, ...prev]);
  };

  const handleVerifyPrediction = async (
    id: string,
    status: 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA',
    note: string,
    method: string
  ) => {
    if (token && user && !user.isDemo) {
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
      if (res.ok) {
        const d = await res.json();
        setPredictions((prev) => prev.map((p) => (p.predictionId === id ? d.prediction : p)));
      }
      return;
    }
    setPredictions((prev) =>
      prev.map((p) =>
        p.predictionId === id && !p.outcome
          ? {
              ...p,
              outcome: {
                outcomeId: `DEMO-OUT-${Date.now()}`,
                predictionId: id,
                status,
                observedResult: note,
                outcomeVerifiedAt: new Date().toISOString(),
                verificationMethod: method,
                verifierNote: 'DEMO',
              },
            }
          : p
      )
    );
  };

  const handleConsentUpdate = async (consent: Omit<UserConsent, 'updatedAt'>) => {
    if (token && user && !user.isDemo) {
      const res = await fetch('/api/user/consent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(consent),
      });
      if (res.ok) {
        const d = await res.json();
        setUser(d.user);
      }
      return;
    }
    if (user) {
      setUser({ ...user, consent: { ...consent, updatedAt: new Date().toISOString() } });
    }
  };

  const handleDeleteAccount = async () => {
    if (token && user && !user.isDemo) {
      await fetch('/api/user/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    }
    await signOutGoogle();
    setUser(null);
    setToken(null);
    setScreen('landing');
  };

  // Deterministic calculations recomputed immediately whenever birth profile changes
  const batTu = useMemo(() => calculateBatTu(birth), [birth]);
  const tuVi = useMemo(() => calculateTuVi(birth), [birth]);
  const natal = useMemo(() => calculateNatalChart(birth), [birth]);
  const numerology = useMemo(() => calculateNumerology(birth), [birth]);
  const batTrach = useMemo(() => calculateBatTrach(birth), [birth]);
  const categories = useMemo(
    () =>
      build12LifeCategories({
        birth,
        batTu,
        tuVi,
        natal,
        numerology,
        bigFive,
        behavior,
        predictions,
      }),
    [birth, batTu, tuVi, natal, numerology, bigFive, behavior, predictions]
  );

  const navigate = (next: ScreenId) => {
    setScreen(next);
    setMobileDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (screen === 'landing' || (!user && screen !== 'auth')) {
    return (
      <>
        <LandingScreen
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
          onEnterDemo={enterDemo}
          onOpenAuth={() => setScreen('auth')}
        />
        <OfflineBanner lang={lang} />
      </>
    );
  }

  if (screen === 'auth' && !user) {
    return (
      <AuthScreen
        lang={lang}
        onBack={() => setScreen('landing')}
        onAuthenticated={handleAuthenticated}
        onEnterDemo={enterDemo}
      />
    );
  }

  const activeUser = user ?? DEMO_USER;

  const renderMain = () => {
    switch (screen) {
      case 'dashboard':
        return (
          <DashboardScreen
            lang={lang}
            user={activeUser}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            numerology={numerology}
            predictions={predictions}
            bigFive={bigFive}
            onNavigate={navigate}
          />
        );
      case 'profile':
        return <ProfileScreen lang={lang} user={activeUser} birth={birth} bigFive={bigFive} behavior={behavior} onNavigate={navigate} />;
      case 'birth-input':
        return <BirthInputScreen lang={lang} initial={birth} onSave={handleSaveBirth} />;
      case 'birth-chart':
        return (
          <BirthChartGraphScreen
            lang={lang}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            numerology={numerology}
            bigFive={bigFive}
            behavior={behavior}
            predictions={predictions}
          />
        );
      case 'synthesis':
        return <SynthesisScreen lang={lang} categories={categories} />;
      case 'tu-vi':
        return <TuViScreen lang={lang} chart={tuVi} />;
      case 'bat-tu':
        return <BatTuScreen lang={lang} chart={batTu} />;
      case 'kinh-dich':
        return <KinhDichScreen lang={lang} />;
      case 'numerology':
        return <NumerologyScreen lang={lang} numerology={numerology} batTrach={batTrach} />;
      case 'astrology':
        return <AstrologyScreen lang={lang} chart={natal} />;
      case 'psychology':
        return (
          <PsychologyScreen
            lang={lang}
            bigFive={bigFive}
            behavior={behavior}
            onSaveBigFive={handleSaveBigFive}
            onSaveBehavior={handleSaveBehavior}
          />
        );
      case 'career-wealth':
        return <CareerWealthScreen lang={lang} birth={birth} behavior={behavior} onNavigate={navigate} />;
      case 'relationships':
        return <RelationshipsScreen lang={lang} behavior={behavior} natal={natal} />;
      case 'council':
        return (
          <CouncilScreen
            lang={lang}
            user={activeUser}
            token={token}
            configStatus={configStatus}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            bigFive={bigFive}
            behavior={behavior}
            sessions={councilSessions}
            onSessionAdded={(s) => setCouncilSessions((prev) => [s, ...prev])}
          />
        );
      case 'forecast':
        return <ForecastScreen lang={lang} onCreatePrediction={handleCreatePrediction} />;
      case 'ledger':
        return <LedgerScreen lang={lang} predictions={predictions} onVerify={handleVerifyPrediction} />;
      case 'report':
        return <MasterReportScreen lang={lang} birth={birth} categories={categories} predictions={predictions} />;
      case 'settings':
        return (
          <SettingsScreen
            lang={lang}
            user={activeUser}
            token={token}
            configStatus={configStatus}
            onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
            onConsentUpdate={handleConsentUpdate}
            onDeleteAccount={handleDeleteAccount}
            onLogout={handleLogout}
          />
        );
      default:
        return null;
    }
  };

  const bottomTabs: { id: ScreenId; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: lang === 'vi' ? 'Tổng quan' : 'Home', icon: <LayoutDashboard className="h-5 w-5" /> },
    { id: 'synthesis', label: lang === 'vi' ? 'Bản mệnh' : 'Synthesis', icon: <Compass className="h-5 w-5" /> },
    { id: 'council', label: lang === 'vi' ? 'Hội đồng' : 'Council', icon: <Sparkles className="h-5 w-5" /> },
    { id: 'ledger', label: lang === 'vi' ? 'Sổ cái' : 'Ledger', icon: <Scale className="h-5 w-5" /> },
    { id: 'settings', label: lang === 'vi' ? 'Cài đặt' : 'Settings', icon: <Settings className="h-5 w-5" /> },
  ];

  return (
    <div className="flex min-h-screen bg-[#060913] text-[#F5F2EA]">
      <ScrollProgressRail />
      {/* Desktop Sidebar (260px) */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-[#D4AF37]/15 bg-[#0A1020] lg:flex lg:flex-col">
        <div className="flex h-16 items-center justify-between border-b border-[#D4AF37]/15 px-5">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="text-left cursor-pointer"
          >
            <div className="font-display text-2xl font-semibold leading-none text-[#F5F2EA] whitespace-nowrap">
              Thiên Mệnh AI
            </div>
            <div className="mt-1 font-mono text-[9px] tracking-[0.18em] text-[#D4AF37]/80">
              BY PROF.TOAN
            </div>
          </button>
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label={lang === 'vi' ? 'Tìm nhanh module (Ctrl+K)' : 'Quick Search (Ctrl+K)'}
            title="Ctrl+K"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF37]/20 bg-[#060913]/70 text-slate-300 transition hover:border-[#D4AF37]/50 hover:text-[#E5C76B] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5" aria-label="Điều hướng chính">
          {SIDEBAR_GROUPS.map((grp) => (
            <div key={grp.titleEn}>
              <p className="mb-1.5 px-3 text-[11px] font-medium text-slate-500">
                {lang === 'vi' ? grp.titleVi : grp.titleEn}
              </p>
              <ul className="space-y-0.5">
                {grp.items.map((id) => {
                  const isActive = screen === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => navigate(id)}
                        className={`flex min-h-[38px] w-full items-center rounded-xl px-3 text-left text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[#D4AF37]/15 text-[#E5C76B]'
                            : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA]'
                        }`}
                      >
                        {NAV_LABELS[id][lang]}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#D4AF37]/15 p-4 text-[11px] text-slate-400">
          <button
            type="button"
            onClick={() => navigate('profile')}
            className="flex w-full items-center gap-2.5 text-left transition hover:opacity-90 cursor-pointer"
          >
            <UserAvatar user={activeUser} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-[#F5F2EA]">{activeUser.fullName}</div>
              <div className="truncate text-[10px] text-slate-400">
                {activeUser.isDemo
                  ? 'DEMO'
                  : activeUser.authProvider === 'google'
                  ? 'Google Verified'
                  : activeUser.email}
              </div>
            </div>
          </button>
          <div className="mt-2.5 flex items-center justify-between border-t border-[#F5F2EA]/5 pt-2">
            <span className="truncate text-[10px] text-slate-500">
              {activeUser.isDemo ? 'Preview mode' : activeUser.email}
            </span>
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
              className="ml-2 shrink-0 font-medium text-[#E5C76B] hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'EN' : 'VI'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Header (56px) */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#D4AF37]/15 bg-[#060913]/95 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label={lang === 'vi' ? 'Mở danh sách 18 màn hình' : 'Open navigation menu'}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#F5F2EA] cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="truncate font-display text-xl font-semibold text-[#F5F2EA]">
            {NAV_LABELS[screen][lang]}
          </span>
          <button
            type="button"
            onClick={() => navigate('profile')}
            aria-label={lang === 'vi' ? 'Hồ sơ cá nhân' : 'Profile'}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl cursor-pointer"
          >
            <UserAvatar user={activeUser} size="xs" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12">
          <div key={screen} className="animate-screen-in">
            {renderMain()}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Tab Bar (60px -> total sticky 116px <= 15% of 844px) */}
      <nav
        aria-label={lang === 'vi' ? 'Thanh điều hướng dưới' : 'Bottom navigation'}
        className="no-print fixed bottom-0 left-0 right-0 z-40 grid h-[60px] grid-cols-5 items-center border-t border-[#D4AF37]/15 bg-[#0A1020]/95 backdrop-blur-md pb-safe lg:hidden"
      >
        {bottomTabs.map((tab) => {
          const active = screen === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition active:scale-[0.94] cursor-pointer ${
                active ? 'text-[#E5C76B]' : 'text-slate-400'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="animate-indicator absolute top-0 h-[2px] w-8 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F8E8B0] to-[#D4AF37]"
                />
              )}
              {tab.icon}
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over All-Modules Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileDrawerOpen(false)} />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#D4AF37]/25 bg-[#0A1020]">
            <div className="flex h-14 items-center justify-between border-b border-[#D4AF37]/15 px-4">
              <span className="font-display text-xl font-semibold text-[#F5F2EA]">Thiên Mệnh AI</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Đóng menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  setCommandOpen(true);
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 px-3 text-xs text-slate-300 transition hover:border-[#D4AF37]/50 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                <span>{lang === 'vi' ? 'Tìm nhanh module…' : 'Jump to module…'}</span>
              </button>
              {SIDEBAR_GROUPS.map((grp) => (
                <div key={grp.titleEn}>
                  <p className="mb-1 px-3 text-[11px] text-slate-500">
                    {lang === 'vi' ? grp.titleVi : grp.titleEn}
                  </p>
                  {grp.items.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigate(id)}
                      className={`flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-medium cursor-pointer ${
                        screen === id ? 'bg-[#D4AF37]/15 text-[#E5C76B]' : 'text-slate-200'
                      }`}
                    >
                      {NAV_LABELS[id][lang]}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <BackToTopButton lang={lang} />
      <CommandPalette
        open={commandOpen}
        lang={lang}
        onClose={() => setCommandOpen(false)}
        onNavigate={navigate}
        onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
      />
      <OfflineBanner lang={lang} />
    </div>
  );
}
