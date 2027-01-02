import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  Brain,
  Briefcase,
  Calendar,
  CalendarClock,
  CalendarRange,
  Compass,
  FileText,
  Flame,
  Gavel,
  Globe2,
  Hand,
  Hash,
  Heart,
  HeartHandshake,
  HeartPulse,
  History,
  LayoutDashboard,
  LocateFixed,
  LogOut,
  Menu,
  Network,
  Orbit,
  Palette,
  Scale,
  ScanFace,
  ScrollText,
  Search,
  Settings,
  Shield,
  Sun,
  Telescope,
  TrendingUp,
  UserRound,
  Waves,
  X,
} from 'lucide-react';
import { CouncilConclaveIcon } from './ui/BrandMarks';
import type {
  AppConfigStatus,
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilSession,
  Language,
  NotificationItem,
  NotificationPreferences,
  PredictionCategory,
  PredictionRecord,
  ScreenId,
  UserAccount,
  UserConsent,
} from '../lib/types';
import { calculateBatTu } from '../lib/calculations/battu';
import { calculateTuVi } from '../lib/calculations/tuvi';
import { calculateNatalChart } from '../lib/calculations/astrology';
import { calculateBatTrach, calculateNumerology } from '../lib/calculations/numerology';
import { build12LifeCategories } from '../lib/knowledge/graph';
import { NAV_LABELS } from '../lib/i18n';
import { UserAvatar } from './ui/GoogleBrand';
import {
  BirthActionProvider,
  BirthRequiredCard,
  type BirthPayloadInput,
  type BirthSaveResult,
} from './ui/BirthRequiredCard';
import { SmartGmailPrompt } from './ui/SmartGmailPrompt';
import { useAppPrefs } from '../hooks/useAppPrefs';
import {
  DEFAULT_DISMISS_COOLDOWN_MS,
  LATER_COOLDOWN_MS,
  loadGmailPromptDismissState,
  saveGmailPromptDismissState,
  shouldShowSmartGmailPrompt,
  type GmailPromptDismissState,
} from '../lib/auth/smartGmailPrompt';
import type { LegalTab } from './ui/LegalModal';
import {
  BackToTopButton,
  CommandPalette,
  ScrollProgressRail,
  StarfieldCanvas,
} from './ui/SmartEffects';
import {
  AmbientCursorHalo,
  SacredAudioToggle,
} from './ui/SacredEffects';
import { AstrolabeLoader, transitionScreen } from './ui/LuxuryEffects';
import { DailyBriefingBanner } from './ui/DailyBriefingBanner';
import { AccessibilityQuickButton } from './ui/AccessibilityControl';
import { LanguageSwitcher } from './ui/LanguageSwitcher';
import { SocialChannels } from './ui/SocialChannels';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  buildPersonalizedNotifications,
} from '../lib/notifications/smartEngine';
import {
  NOTIF_PREFS_EVENT,
  SETTINGS_VAULT_RESTORED_EVENT,
  computeAccountScopeKey,
  loadBirthProfileForScope,
  loadNotifPrefsDraft,
  loadNotifPrefsRecord,
  reconcileNotifPrefsState,
  saveNotifPrefsDraft,
} from '../lib/pwa/appPrefs';
import { trackVisitEvent } from '../lib/notifications/pushClient';
import { useLiveStats } from '../hooks/useLiveStats';
import {
  computeDailyPulse,
  computeDailyStreak,
  type DailyCheckInEntry,
} from '../lib/calculations/dailyPulse';
import {
  computeMirrorStorageKey,
  getDecisionMirrorStatusForDate,
  loadMirrorEntries,
  toLocalDateIso,
} from '../lib/calculations/decisionMirror';
import { evaluatePredictions } from '../lib/forecast/metrics';
import type { ShareCardVariant } from '../lib/share/destinyCard';

const DestinyCardModal = lazy(() =>
  import('./ui/DestinyCardModal').then((m) => ({ default: m.DestinyCardModal }))
);
const NotificationCenterDrawer = lazy(() =>
  import('./ui/NotificationCenter').then((m) => ({ default: m.NotificationCenterDrawer }))
);
const DashboardScreen = lazy(() =>
  import('./screens/OverviewScreens').then((m) => ({ default: m.DashboardScreen }))
);
const ProfileScreen = lazy(() =>
  import('./screens/OverviewScreens').then((m) => ({ default: m.ProfileScreen }))
);
const BirthInputScreen = lazy(() =>
  import('./screens/OverviewScreens').then((m) => ({ default: m.BirthInputScreen }))
);
const BirthChartGraphScreen = lazy(() =>
  import('./screens/OverviewScreens').then((m) => ({ default: m.BirthChartGraphScreen }))
);
const SynthesisScreen = lazy(() =>
  import('./screens/OverviewScreens').then((m) => ({ default: m.SynthesisScreen }))
);

const TuViScreen = lazy(() => import('./screens/EasternScreens').then((m) => ({ default: m.TuViScreen })));
const BatTuScreen = lazy(() => import('./screens/EasternScreens').then((m) => ({ default: m.BatTuScreen })));
const KinhDichScreen = lazy(() => import('./screens/EasternScreens').then((m) => ({ default: m.KinhDichScreen })));
const PhysiognomyScreen = lazy(() => import('./screens/PhysiognomyScreen').then((m) => ({ default: m.PhysiognomyScreen })));
const PalmistryScreen = lazy(() => import('./screens/PalmistryScreen').then((m) => ({ default: m.PalmistryScreen })));
const NumerologyScreen = lazy(() => import('./screens/EasternScreens').then((m) => ({ default: m.NumerologyScreen })));
const AstrologyScreen = lazy(() => import('./screens/WesternHumanScreens').then((m) => ({ default: m.AstrologyScreen })));
const PsychologyScreen = lazy(() => import('./screens/WesternHumanScreens').then((m) => ({ default: m.PsychologyScreen })));
const CareerWealthScreen = lazy(() => import('./screens/WesternHumanScreens').then((m) => ({ default: m.CareerWealthScreen })));
const RelationshipsScreen = lazy(() => import('./screens/WesternHumanScreens').then((m) => ({ default: m.RelationshipsScreen })));
const CouncilScreen = lazy(() => import('./screens/CouncilForecastScreens').then((m) => ({ default: m.CouncilScreen })));
const ForecastScreen = lazy(() => import('./screens/CouncilForecastScreens').then((m) => ({ default: m.ForecastScreen })));
const LedgerScreen = lazy(() => import('./screens/CouncilForecastScreens').then((m) => ({ default: m.LedgerScreen })));
const MasterReportScreen = lazy(() => import('./screens/CouncilForecastScreens').then((m) => ({ default: m.MasterReportScreen })));
const SettingsScreen = lazy(() => import('./screens/CouncilForecastScreens').then((m) => ({ default: m.SettingsScreen })));
const TimingRadarScreen = lazy(() => import('./screens/ExclusiveScreens').then((m) => ({ default: m.TimingRadarScreen })));
const CalibrationPassportScreen = lazy(() => import('./screens/ExclusiveScreens').then((m) => ({ default: m.CalibrationPassportScreen })));
const PersonalCodexScreen = lazy(() => import('./screens/PersonalCodexScreen').then((m) => ({ default: m.PersonalCodexScreen })));
const DecadeMapScreen = lazy(() => import('./screens/DecadeMapScreen').then((m) => ({ default: m.DecadeMapScreen })));
const BiasCourtScreen = lazy(() => import('./screens/BiasCourtScreen').then((m) => ({ default: m.BiasCourtScreen })));
const AstrolabeScreen = lazy(() => import('./screens/AstrolabeScreen').then((m) => ({ default: m.AstrolabeScreen })));
const LifeChronicleScreen = lazy(() => import('./screens/LifeChronicleScreen').then((m) => ({ default: m.LifeChronicleScreen })));
const AnnualEventsScreen = lazy(() => import('./screens/AnnualEventsScreen').then((m) => ({ default: m.AnnualEventsScreen })));
const SanctuaryScreen = lazy(() => import('./screens/SanctuaryScreen').then((m) => ({ default: m.SanctuaryScreen })));
const PatternRadarScreen = lazy(() => import('./screens/PatternRadarScreen').then((m) => ({ default: m.PatternRadarScreen })));
const MeridianAtlasScreen = lazy(() => import('./screens/MeridianAtlasScreen').then((m) => ({ default: m.MeridianAtlasScreen })));
const SolarCompassScreen = lazy(() => import('./screens/SolarCompassScreen').then((m) => ({ default: m.SolarCompassScreen })));
const BioPulseScreen = lazy(() => import('./screens/BioPulseScreen').then((m) => ({ default: m.BioPulseScreen })));
const SkyDomeScreen = lazy(() => import('./screens/SkyDomeScreen').then((m) => ({ default: m.SkyDomeScreen })));
const ElementLensScreen = lazy(() => import('./screens/ElementLensScreen').then((m) => ({ default: m.ElementLensScreen })));
const AdminConsoleScreen = lazy(() => import('./screens/AdminConsoleScreen').then((m) => ({ default: m.AdminConsoleScreen })));

const ALLOWED_SW_SCREENS = new Set<ScreenId>([
  'dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis',
  'tu-vi', 'bat-tu', 'kinh-dich', 'physiognomy', 'palmistry', 'numerology', 'astrology',
  'psychology', 'career-wealth', 'relationships', 'council',
  'timing-radar', 'forecast', 'ledger', 'calibration', 'personal-codex', 'decade-map', 'bias-court', 'astrolabe', 'life-chronicle', 'annual-events', 'sanctuary', 'pattern-radar', 'meridian-atlas', 'solar-compass', 'bio-pulse', 'sky-dome', 'element-lens', 'report', 'settings', 'admin',
]);

function ModuleFallback() {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-3" role="status" aria-label="Đang tải chuyên mục">
      <AstrolabeLoader size="md" />
    </div>
  );
}

const SIDEBAR_GROUPS: { titleVi: string; titleEn: string; items: ScreenId[] }[] = [
  { titleVi: 'Trung tâm', titleEn: 'Core', items: ['dashboard', 'profile', 'birth-input', 'birth-chart', 'synthesis'] },
  { titleVi: 'Chiến lược độc quyền', titleEn: 'Exclusive Advisory', items: ['personal-codex', 'decade-map', 'bias-court', 'astrolabe', 'life-chronicle', 'annual-events', 'sanctuary', 'pattern-radar', 'meridian-atlas', 'solar-compass', 'bio-pulse', 'sky-dome', 'element-lens'] },
  { titleVi: 'Phương Đông', titleEn: 'Eastern', items: ['tu-vi', 'bat-tu', 'kinh-dich', 'physiognomy', 'palmistry', 'numerology'] },
  { titleVi: 'Phương Tây & Tâm lý', titleEn: 'Western & Human', items: ['astrology', 'psychology', 'career-wealth', 'relationships'] },
  { titleVi: 'AI & Kiểm chứng', titleEn: 'AI & Verification', items: ['council', 'timing-radar', 'forecast', 'ledger', 'calibration', 'report', 'settings'] },
];

const NAV_ICONS: Partial<Record<ScreenId, React.ReactNode>> = {
  dashboard: <LayoutDashboard className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  profile: <UserRound className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'birth-input': <Calendar className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'birth-chart': <Network className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  synthesis: <Compass className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'tu-vi': <Orbit className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'bat-tu': <Flame className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'kinh-dich': <BookOpen className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  physiognomy: <ScanFace className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  palmistry: <Hand className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  numerology: <Hash className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  astrology: <Sun className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  psychology: <Brain className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'career-wealth': <Briefcase className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  relationships: <HeartHandshake className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  council: <CouncilConclaveIcon className="h-[15px] w-[15px] shrink-0" />,
  'timing-radar': <CalendarRange className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  forecast: <TrendingUp className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  ledger: <Scale className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  calibration: <Award className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'personal-codex': <ScrollText className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'decade-map': <TrendingUp className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'bias-court': <Gavel className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  astrolabe: <Orbit className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'life-chronicle': <History className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'annual-events': <CalendarClock className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  sanctuary: <Waves className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'pattern-radar': <Activity className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'meridian-atlas': <Globe2 className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'solar-compass': <LocateFixed className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'bio-pulse': <HeartPulse className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'sky-dome': <Telescope className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  'element-lens': <Palette className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  report: <FileText className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  settings: <Settings className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
  admin: <Shield className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />,
};

export default function WorkspaceShell({
  lang,
  onToggleLang,
  onSelectLang,
  user,
  token,
  screen,
  setScreen,
  configStatus,
  birth,
  bigFive,
  behavior,
  predictions,
  councilSessions,
  onSaveBirth,
  onSaveBigFive,
  onSaveBehavior,
  onCreatePrediction,
  onVerifyPrediction,
  onSessionAdded,
  onConsentUpdate,
  onDeleteAccount,
  onLogout,
  onOpenAuth,
  onOpenSupport,
  onOpenLegal,
  onRefreshSession,
}: {
  lang: Language;
  onToggleLang: () => void;
  onSelectLang?: (next: Language) => void;
  user: UserAccount | null;
  token: string | null;
  screen: ScreenId;
  setScreen: (s: ScreenId) => void;
  configStatus: AppConfigStatus | null;
  birth: BirthProfile | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
  councilSessions: CouncilSession[];
  onSaveBirth: (p: Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>) => Promise<BirthSaveResult | void>;
  onSaveBigFive: (s: BigFiveScores) => Promise<void>;
  onSaveBehavior: (b: BehaviorProfile) => Promise<void>;
  onCreatePrediction: (input: {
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
  }) => Promise<void>;
  onVerifyPrediction: (
    id: string,
    status: 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA',
    note: string,
    method: string
  ) => Promise<void>;
  onSessionAdded: (s: CouncilSession) => void;
  onConsentUpdate: (consent: Omit<UserConsent, 'updatedAt'>, clientUpdatedAt?: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onLogout: () => void;
  onOpenAuth: () => void;
  onOpenSupport: () => void;
  onOpenLegal: (tab?: LegalTab) => void;
  onRefreshSession?: () => Promise<string | null>;
}) {
  const handleSelectLang = (next: Language) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifMounted, setNotifMounted] = useState(false);
  useEffect(() => {
    if (notifOpen) setNotifMounted(true);
  }, [notifOpen]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    () => loadNotifPrefsDraft(user?.id ?? 'guest') ?? DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [syncingNotifs, setSyncingNotifs] = useState(false);
  const [shareCard, setShareCard] = useState<{ open: boolean; variant: ShareCardVariant }>({
    open: false,
    variant: 'signature',
  });
  const [astrolabeTargetYear, setAstrolabeTargetYear] = useState<number | null>(null);
  const [chronicleTargetYear, setChronicleTargetYear] = useState<number | null>(null);
  const [birthReturnScreen, setBirthReturnScreen] = useState<ScreenId | null>(null);
  const [birthSyncToast, setBirthSyncToast] = useState<string | null>(null);
  const [exploredScreens, setExploredScreens] = useState<string[]>([screen]);
  const [gmailDismissedSession, setGmailDismissedSession] = useState(false);
  const { appPrefs } = useAppPrefs();
  const [gmailDismissState, setGmailDismissState] = useState<GmailPromptDismissState | null>(() =>
    loadGmailPromptDismissState()
  );

  // Honor persistent Screen Wake Lock preference during active sensor/mindfulness sessions
  useEffect(() => {
    const WAKE_SCREENS = new Set<ScreenId>([
      'solar-compass',
      'bio-pulse',
      'sanctuary',
      'sky-dome',
      'element-lens',
    ]);
    if (!appPrefs.keepScreenAwake || !WAKE_SCREENS.has(screen)) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const wl = (navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    }).wakeLock;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible' || !wl) return;
      try {
        sentinel = await wl.request('screen');
      } catch {
        sentinel = null;
      }
    };

    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release().catch(() => {});
    };
  }, [appPrefs.keepScreenAwake, screen]);

  useEffect(() => {
    setExploredScreens((prev) => (prev.includes(screen) ? prev : [...prev, screen]));
  }, [screen]);

  // Keep notification preferences synced across backup import, IndexedDB restore, and account switch
  useEffect(() => {
    const scope = user?.id ?? 'guest';
    const local = loadNotifPrefsDraft(scope);
    if (local) {
      setNotifPrefs(local);
    } else if (!user) {
      setNotifPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
    }
  }, [user?.id, user]);

  useEffect(() => {
    const onNotifEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<NotificationPreferences>).detail;
      if (detail) setNotifPrefs(detail);
    };
    const onVaultRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<{ notifPrefsRestored?: boolean }>).detail;
      if (detail?.notifPrefsRestored) {
        const restored = loadNotifPrefsDraft(user?.id ?? 'guest');
        if (restored) setNotifPrefs(restored);
      }
    };
    window.addEventListener(NOTIF_PREFS_EVENT, onNotifEvent);
    window.addEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    return () => {
      window.removeEventListener(NOTIF_PREFS_EVENT, onNotifEvent);
      window.removeEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    };
  }, [user?.id]);

  const showSmartGmailBanner = useMemo(
    () =>
      shouldShowSmartGmailPrompt({
        isAuthenticated: Boolean(user),
        screen,
        exploredCount: exploredScreens.length,
        hasBirth: Boolean(birth),
        dismissedInSession: gmailDismissedSession,
        dismissState: gmailDismissState,
      }),
    [birth, exploredScreens.length, gmailDismissState, gmailDismissedSession, screen, user]
  );

  const handleDismissGmailPrompt = (cooldownMs: number) => {
    setGmailDismissedSession(true);
    saveGmailPromptDismissState(cooldownMs);
    setGmailDismissState({ dismissedAt: Date.now(), cooldownMs });
  };

  const isSystemAdminUser = Boolean(
    user && user.role === 'admin' && user.email.toLowerCase() === 'prof.toan@gmail.com'
  );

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

  // Listen for Service Worker push notification click navigation messages (allowlist validated)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMsg = (e: MessageEvent) => {
      if (
        e.data?.type === 'TM_NAVIGATE_SCREEN' &&
        typeof e.data.screen === 'string' &&
        ALLOWED_SW_SCREENS.has(e.data.screen as ScreenId)
      ) {
        setScreen(e.data.screen as ScreenId);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMsg);
  }, [setScreen]);

  // Privacy-safe screen visit tracking & live presence heartbeat
  useEffect(() => {
    trackVisitEvent({ screen, lang, token });
  }, [screen, lang, token]);
  useLiveStats({ screen, lang, token, pollStats: false });

  // Deterministic calculations strictly computed from real user birth data.
  // Heavy engines not used by the active screen or share-card modal are gated
  // so mobile cold mounts skip redundant CPU work.
  const needsTuVi =
    shareCard.open ||
    screen === 'dashboard' ||
    screen === 'birth-chart' ||
    screen === 'synthesis' ||
    screen === 'tu-vi' ||
    screen === 'physiognomy' ||
    screen === 'palmistry' ||
    screen === 'council' ||
    screen === 'personal-codex' ||
    screen === 'astrolabe' ||
    screen === 'report';
  const needsNumerology =
    shareCard.open ||
    screen === 'dashboard' ||
    screen === 'birth-chart' ||
    screen === 'synthesis' ||
    screen === 'physiognomy' ||
    screen === 'palmistry' ||
    screen === 'numerology' ||
    screen === 'personal-codex' ||
    screen === 'report';
  const needsBatTrach =
    screen === 'numerology' || screen === 'meridian-atlas' || screen === 'solar-compass';
  const needsCategories = screen === 'synthesis' || screen === 'report';

  const batTu = useMemo(() => (birth ? calculateBatTu(birth) : null), [birth]);
  const tuVi = useMemo(() => (birth && needsTuVi ? calculateTuVi(birth) : null), [birth, needsTuVi]);
  const natal = useMemo(() => (birth ? calculateNatalChart(birth) : null), [birth]);
  const numerology = useMemo(
    () => (birth && needsNumerology ? calculateNumerology(birth) : null),
    [birth, needsNumerology]
  );
  const batTrach = useMemo(
    () => (birth && needsBatTrach ? calculateBatTrach(birth) : null),
    [birth, needsBatTrach]
  );
  const dailyPulse = useMemo(
    () => computeDailyPulse({ date: new Date(), birth, batTu, natal }),
    [birth, batTu, natal]
  );
  const evalStats = useMemo(
    () => (shareCard.open ? evaluatePredictions(predictions) : { verifiedCount: 0, brierScore: null }),
    [predictions, shareCard.open]
  );
  const categories = useMemo(
    () =>
      needsCategories && birth && batTu && tuVi && natal && numerology
        ? build12LifeCategories({
            birth,
            batTu,
            tuVi,
            natal,
            numerology,
            bigFive,
            behavior,
            predictions,
          })
        : [],
    [needsCategories, birth, batTu, tuVi, natal, numerology, bigFive, behavior, predictions]
  );

  // Sync smart personalized notifications (server-backed when signed in, deterministic local when guest)
  const syncNotifications = React.useCallback(async () => {
    setSyncingNotifs(true);
    try {
      let checkedInToday = false;
      let currentStreak = 0;
      try {
        const raw = window.localStorage.getItem('tm_daily_checkins_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as DailyCheckInEntry[];
          if (Array.isArray(parsed)) {
            const st = computeDailyStreak(parsed, new Date());
            checkedInToday = st.checkedInToday;
            currentStreak = st.currentStreak;
          }
        }
      } catch {
        // ignore storage errors
      }
      const localHour = new Date().getHours();
      const decisionMirrorStatus = getDecisionMirrorStatusForDate(
        loadMirrorEntries(computeMirrorStorageKey(user?.id ?? null)),
        toLocalDateIso(new Date())
      );

      if (token && user) {
        const res = await fetch('/api/notifications/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ localHour, checkedInToday, currentStreak, decisionMirrorStatus }),
        });
        if (res.ok) {
          const data = await res.json();
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
          if (data.preferences) {
            const accountKey = computeAccountScopeKey(user.email);
            const reconciled = reconcileNotifPrefsState({
              local: loadNotifPrefsRecord(),
              server: data.preferences,
              userId: user.id,
              accountKey,
            });
            setNotifPrefs(reconciled.effective);
            saveNotifPrefsDraft(reconciled.effective, {
              scope: user.id,
              accountKey,
              updatedAt: reconciled.effective.updatedAt,
              dirty: reconciled.shouldSyncToServer,
            });
            if (reconciled.shouldSyncToServer) {
              const { updatedAt: _u, ...payload } = reconciled.effective;
              void fetch('/api/notifications/preferences', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(payload),
              })
                .then(async (r) => {
                  if (!r.ok) return;
                  const saved = await r.json();
                  if (saved?.preferences) {
                    setNotifPrefs(saved.preferences);
                    saveNotifPrefsDraft(saved.preferences, {
                      scope: user.id,
                      accountKey,
                      updatedAt: saved.preferences.updatedAt,
                      dirty: false,
                    });
                  }
                })
                .catch(() => {});
            }
          }
          if (typeof data.pushSubscribed === 'boolean') setPushSubscribed(data.pushSubscribed);
        }
      } else {
        const localItems = buildPersonalizedNotifications({
          userId: 'local-guest',
          localHour,
          birth,
          batTu,
          natal,
          predictions,
          hasBigFive: Boolean(bigFive),
          includeDailyBriefing: true,
          checkedInToday,
          currentStreak,
          decisionMirrorStatus,
          preferences: notifPrefs,
        }).map((item, idx) => ({ ...item, id: `local-${idx}-${item.dedupeKey}` }));
        setNotifications(localItems);
        setPushSubscribed(false);
      }
    } finally {
      setSyncingNotifs(false);
    }
  }, [token, user, birth, batTu, natal, predictions, bigFive, notifPrefs]);

  useEffect(() => {
    syncNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.id, birth?.updatedAt, predictions.length]);

  const unreadNotifCount = notifications.filter((n) => !n.readAt).length;

  const handleMarkNotifRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    if (token && user && !id.startsWith('local-')) {
      await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const handleMarkAllNotifsRead = async () => {
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })));
    if (token && user) {
      await fetch('/api/notifications/read-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const handleDismissNotif = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (token && user && !id.startsWith('local-')) {
      await fetch(`/api/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const handleSaveNotifPrefs = async (prefs: Omit<NotificationPreferences, 'updatedAt'>) => {
    const scope = user?.id ?? 'guest';
    const accountKey = user ? computeAccountScopeKey(user.email) : undefined;
    const nowIso = new Date().toISOString();
    const updated = saveNotifPrefsDraft(
      { ...prefs, updatedAt: nowIso },
      { scope, accountKey, updatedAt: nowIso, dirty: Boolean(token && user) }
    );
    setNotifPrefs(updated);
    if (token && user) {
      try {
        const res = await fetch('/api/notifications/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(prefs),
        });
        if (res.ok) {
          const d = await res.json();
          if (d.preferences) {
            setNotifPrefs(d.preferences);
            saveNotifPrefsDraft(d.preferences, {
              scope,
              accountKey,
              updatedAt: d.preferences.updatedAt,
              dirty: false,
            });
          }
        }
      } catch {
        // Local copy stays marked dirty and auto-syncs on next connection
      }
    }
  };

  const sidebarGroupsVisible = useMemo(() => {
    if (!isSystemAdminUser) return SIDEBAR_GROUPS;
    return [
      ...SIDEBAR_GROUPS,
      { titleVi: 'Quản trị', titleEn: 'Admin', items: ['admin' as ScreenId] },
    ];
  }, [isSystemAdminUser]);

  const navigate = (next: ScreenId) => {
    setMobileDrawerOpen(false);
    if (next === screen) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (next === 'birth-input' && screen !== 'birth-input') {
      setBirthReturnScreen(screen);
    }
    transitionScreen(() => {
      setScreen(next);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    });
  };

  useEffect(() => {
    if (!birthSyncToast) return;
    const t = window.setTimeout(() => setBirthSyncToast(null), 5500);
    return () => window.clearTimeout(t);
  }, [birthSyncToast]);

  const guestBirthDraft = useMemo(
    () => (user && !birth ? loadBirthProfileForScope('guest') : null),
    [user, birth]
  );

  const handleQuickSaveBirth = async (payload: BirthPayloadInput) => {
    const res = await onSaveBirth(payload);
    if (res?.syncStatus === 'local-consent-needed') {
      setBirthSyncToast(
        lang === 'vi'
          ? 'Đã lưu trên thiết bị & mở khóa toàn bộ chuyên mục. Bật đồng ý trong Cài đặt nếu muốn đồng bộ tài khoản.'
          : 'Saved on device & unlocked all charts. Enable consent in Settings to sync with your account.'
      );
    } else if (res?.syncStatus === 'local-offline') {
      setBirthSyncToast(
        lang === 'vi'
          ? 'Đã lưu bền vững trên thiết bị & mở khóa toàn bộ chuyên mục (sẽ tự đồng bộ khi có mạng).'
          : 'Saved durably on device & unlocked all charts (will sync when online).'
      );
    } else {
      setBirthSyncToast(
        lang === 'vi'
          ? 'Đã lưu 1 lần & đồng bộ toàn bộ lá số Đông – Tây.'
          : 'Saved once & synchronized across all charts.'
      );
    }
    return res;
  };

  const handleApplyGuestBirthDraft = async () => {
    if (!guestBirthDraft) return;
    const { id: _id, userId: _uid, updatedAt: _u, ...payload } = guestBirthDraft;
    await handleQuickSaveBirth(payload);
  };

  const openAstrolabeAtYear = (year: number) => {
    setAstrolabeTargetYear(year);
    navigate('astrolabe');
  };

  const openChronicleAtYear = (year: number) => {
    setChronicleTargetYear(year);
    navigate('life-chronicle');
  };

  const renderMain = () => {
    switch (screen) {
      case 'dashboard':
        return (
          <DashboardScreen
            lang={lang}
            user={user}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            numerology={numerology}
            predictions={predictions}
            bigFive={bigFive}
            onNavigate={navigate}
            onOpenShareCard={(variant) => setShareCard({ open: true, variant })}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            lang={lang}
            user={user}
            birth={birth}
            bigFive={bigFive}
            behavior={behavior}
            onNavigate={navigate}
            onLogout={onLogout}
          />
        );
      case 'birth-input':
        return (
          <BirthInputScreen
            lang={lang}
            initial={birth}
            defaultFullName={user?.fullName}
            returnScreen={birthReturnScreen}
            onSave={onSaveBirth}
            onNavigate={navigate}
          />
        );
      case 'birth-chart':
        return birth && batTu && tuVi && natal && numerology ? (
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
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập thông tin sinh để dựng bản đồ tri thức" titleEn="Enter birth data to build the knowledge graph" onNavigate={navigate} />
        );
      case 'synthesis':
        return birth && categories.length > 0 ? (
          <SynthesisScreen lang={lang} categories={categories} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập thông tin sinh để xem 12 chuyên mục ODF" titleEn="Enter birth data for 12-domain synthesis" onNavigate={navigate} />
        );
      case 'tu-vi':
        return tuVi ? (
          <TuViScreen lang={lang} chart={tuVi} birth={birth} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập ngày giờ sinh để lập lá số Tử Vi" titleEn="Enter birth data for Tử Vi chart" onNavigate={navigate} />
        );
      case 'bat-tu':
        return batTu ? (
          <BatTuScreen lang={lang} chart={batTu} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập ngày giờ sinh để lập lá số Bát Tự" titleEn="Enter birth data for Four Pillars chart" onNavigate={navigate} />
        );
      case 'kinh-dich':
        return <KinhDichScreen lang={lang} user={user} birth={birth} onOpenSupport={onOpenSupport} />;
      case 'physiognomy':
        return (
          <PhysiognomyScreen
            lang={lang}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            numerology={numerology}
            onNavigate={navigate}
            onOpenSupport={onOpenSupport}
          />
        );
      case 'palmistry':
        return (
          <PalmistryScreen
            lang={lang}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            numerology={numerology}
            onNavigate={navigate}
            onOpenSupport={onOpenSupport}
          />
        );
      case 'numerology':
        return numerology && batTrach ? (
          <NumerologyScreen lang={lang} numerology={numerology} batTrach={batTrach} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập ngày sinh để tính Thần số học & Bát Trạch" titleEn="Enter birth data for Numerology & Bát Trạch" onNavigate={navigate} />
        );
      case 'astrology':
        return natal ? (
          <AstrologyScreen lang={lang} chart={natal} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập ngày giờ sinh để tính bản đồ sao phương Tây" titleEn="Enter birth data for Western Natal Chart" onNavigate={navigate} />
        );
      case 'psychology':
        return (
          <PsychologyScreen
            lang={lang}
            user={user}
            bigFive={bigFive}
            behavior={behavior}
            onSaveBigFive={onSaveBigFive}
            onSaveBehavior={onSaveBehavior}
            onConsentUpdate={onConsentUpdate}
            onNavigate={navigate}
          />
        );
      case 'career-wealth':
        return birth ? (
          <CareerWealthScreen lang={lang} birth={birth} behavior={behavior} onNavigate={navigate} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập thông tin sinh để tham khảo hướng sự nghiệp" titleEn="Enter birth data for career & finance reflection" onNavigate={navigate} />
        );
      case 'relationships':
        return birth && natal ? (
          <RelationshipsScreen lang={lang} birth={birth} behavior={behavior} natal={natal} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập thông tin sinh để mở Phòng thí nghiệm Tương hợp (Synastry)" titleEn="Enter birth data to unlock Dual-Chart Synastry" onNavigate={navigate} />
        );
      case 'council':
        return (
          <CouncilScreen
            lang={lang}
            user={user}
            token={token}
            configStatus={configStatus}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            bigFive={bigFive}
            behavior={behavior}
            predictions={predictions}
            sessions={councilSessions}
            onSessionAdded={onSessionAdded}
            onNavigate={navigate}
          />
        );
      case 'timing-radar':
        return birth && batTu && natal ? (
          <TimingRadarScreen lang={lang} birth={birth} batTu={batTu} natal={natal} />
        ) : (
          <BirthRequiredCard
            lang={lang}
            titleVi="Nhập ngày giờ sinh để lập Bản đồ Nhịp 12 tháng"
            titleEn="Enter birth data for your 12-Month Timing Radar"
            onNavigate={navigate}
          />
        );
      case 'forecast':
        return <ForecastScreen lang={lang} onCreatePrediction={onCreatePrediction} />;
      case 'ledger':
        return (
          <LedgerScreen
            lang={lang}
            predictions={predictions}
            onVerify={onVerifyPrediction}
            onNavigate={navigate}
          />
        );
      case 'calibration':
        return (
          <CalibrationPassportScreen
            lang={lang}
            predictions={predictions}
            onNavigate={navigate}
          />
        );
      case 'personal-codex':
        return birth && batTu && tuVi && natal && numerology ? (
          <PersonalCodexScreen
            lang={lang}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            numerology={numerology}
            bigFive={bigFive}
            behavior={behavior}
            predictions={predictions}
            onNavigate={navigate}
          />
        ) : (
          <BirthRequiredCard
            lang={lang}
            titleVi="Nhập dữ liệu sinh để khởi tạo Hiến Pháp Cá Nhân Sống"
            titleEn="Enter birth data to initialize your Living Personal Codex"
            onNavigate={navigate}
          />
        );
      case 'decade-map':
        return birth && batTu && natal ? (
          <DecadeMapScreen
            lang={lang}
            birth={birth}
            batTu={batTu}
            natal={natal}
            bigFive={bigFive}
            behavior={behavior}
            onNavigate={navigate}
          />
        ) : (
          <BirthRequiredCard
            lang={lang}
            titleVi="Nhập dữ liệu sinh để mở Bản Đồ Thế Cờ 10 Năm"
            titleEn="Enter birth data to unlock the 10-Year Strategic Map"
            onNavigate={navigate}
          />
        );
      case 'bias-court':
        return (
          <BiasCourtScreen
            lang={lang}
            user={user}
            batTu={batTu}
            bigFive={bigFive}
            behavior={behavior}
            predictions={predictions}
            onCreatePrediction={onCreatePrediction}
            onNavigate={navigate}
          />
        );
      case 'astrolabe':
        return birth && batTu && tuVi && natal ? (
          <AstrolabeScreen
            lang={lang}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            initialYear={astrolabeTargetYear}
            onNavigate={navigate}
            onOpenChronicleAtYear={openChronicleAtYear}
          />
        ) : (
          <BirthRequiredCard
            lang={lang}
            titleVi="Nhập dữ liệu sinh để khởi động Thiên Cầu Cơ Khí Sống"
            titleEn="Enter birth data to launch the Precision Astrolabe"
            onNavigate={navigate}
          />
        );
      case 'life-chronicle':
        return birth && batTu && natal ? (
          <LifeChronicleScreen
            lang={lang}
            user={user}
            birth={birth}
            batTu={batTu}
            natal={natal}
            predictions={predictions}
            initialYear={chronicleTargetYear}
            onNavigate={navigate}
            onOpenAstrolabeAtYear={openAstrolabeAtYear}
          />
        ) : (
          <BirthRequiredCard
            lang={lang}
            titleVi="Nhập dữ liệu sinh để mở Trục Thời Gian Ký Ức"
            titleEn="Enter birth data to open your Living Life-Arc Chronicle"
            onNavigate={navigate}
          />
        );
      case 'annual-events':
        return (
          <AnnualEventsScreen
            lang={lang}
            birth={birth}
            predictions={predictions}
            onNavigate={navigate}
            onOpenAstrolabeAtYear={openAstrolabeAtYear}
            onOpenChronicleAtYear={openChronicleAtYear}
          />
        );
      case 'sanctuary':
        return (
          <SanctuaryScreen
            lang={lang}
            user={user}
            birth={birth}
            batTu={batTu}
            dailyPulse={dailyPulse}
            onNavigate={navigate}
            onOpenSupport={onOpenSupport}
          />
        );
      case 'pattern-radar':
        return (
          <PatternRadarScreen
            lang={lang}
            user={user}
            birth={birth}
            onNavigate={navigate}
          />
        );
      case 'meridian-atlas':
        return (
          <MeridianAtlasScreen
            lang={lang}
            birth={birth}
            natal={natal}
            batTrach={batTrach}
            onNavigate={navigate}
          />
        );
      case 'solar-compass':
        return (
          <SolarCompassScreen
            lang={lang}
            birth={birth}
            batTrach={batTrach}
            onNavigate={navigate}
          />
        );
      case 'bio-pulse':
        return (
          <BioPulseScreen
            lang={lang}
            user={user}
            batTu={batTu}
            onNavigate={navigate}
          />
        );
      case 'sky-dome':
        return (
          <SkyDomeScreen
            lang={lang}
            birth={birth}
            natal={natal}
            onNavigate={navigate}
          />
        );
      case 'element-lens':
        return (
          <ElementLensScreen
            lang={lang}
            user={user}
            batTu={batTu}
            dailyPulse={dailyPulse}
            onNavigate={navigate}
          />
        );
      case 'report':
        return birth && categories.length > 0 ? (
          <MasterReportScreen lang={lang} birth={birth} categories={categories} predictions={predictions} />
        ) : (
          <BirthRequiredCard lang={lang} titleVi="Nhập thông tin sinh để xuất báo cáo tổng hợp" titleEn="Enter birth data to generate the master report" onNavigate={navigate} />
        );
      case 'settings':
        return (
          <SettingsScreen
            lang={lang}
            user={user}
            token={token}
            configStatus={configStatus}
            onToggleLang={onToggleLang}
            onSelectLang={handleSelectLang}
            onConsentUpdate={onConsentUpdate}
            onDeleteAccount={onDeleteAccount}
            onLogout={onLogout}
            onOpenAuth={onOpenAuth}
            onOpenLegal={onOpenLegal}
          />
        );
      case 'admin':
        return (
          <AdminConsoleScreen
            lang={lang}
            user={user}
            token={token}
            onRefreshSession={onRefreshSession}
          />
        );
      default:
        return null;
    }
  };

  const bottomTabs: { id: ScreenId; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: lang === 'vi' ? 'Tổng quan' : 'Home', icon: <LayoutDashboard className="h-5 w-5" /> },
    { id: 'synthesis', label: lang === 'vi' ? 'Bản mệnh' : 'Synthesis', icon: <Compass className="h-5 w-5" /> },
    { id: 'council', label: lang === 'vi' ? 'Hội đồng' : 'Council', icon: <CouncilConclaveIcon className="h-5 w-5" /> },
    { id: 'ledger', label: lang === 'vi' ? 'Sổ cái' : 'Ledger', icon: <Scale className="h-5 w-5" /> },
    { id: 'settings', label: lang === 'vi' ? 'Cài đặt' : 'Settings', icon: <Settings className="h-5 w-5" /> },
  ];

  return (
    <div className="sacred-sky-canvas relative flex min-h-screen text-[#F5F2EA]">
      <StarfieldCanvas
        className="no-print fixed inset-0 z-0 h-full w-full opacity-35"
        density={24}
      />
      <AmbientCursorHalo />
      <ScrollProgressRail />
      {/* Desktop Sidebar */}
      <aside className="no-print relative z-10 hidden w-64 shrink-0 border-r border-[#D4AF37]/15 bg-[#0A1020]/95 backdrop-blur-sm lg:flex lg:flex-col">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-[#D4AF37]/15 px-4">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="min-w-0 flex-1 text-left cursor-pointer"
          >
            <div className="truncate font-display text-[20px] font-semibold leading-[1.2] tracking-[0.005em] text-[#F5F2EA]">
              Thiên Mệnh AI
            </div>
            <div className="mt-1 font-mono text-[9px] tracking-[0.18em] text-[#D4AF37]/80">
              BY PROF.TOAN
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={lang === 'vi' ? 'Mở thông báo thông minh' : 'Open notifications'}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF37]/20 bg-[#060913]/70 text-slate-300 transition hover:border-[#D4AF37]/50 hover:text-[#E5C76B] cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {unreadNotifCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D4AF37] px-1 font-mono text-[9px] font-bold text-[#060913]">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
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
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3.5 py-5" aria-label="Điều hướng chính">
          {sidebarGroupsVisible.map((grp) => (
            <div key={grp.titleEn}>
              <p className="nav-group-label mb-2 px-2.5">
                {lang === 'vi' ? grp.titleVi : grp.titleEn}
              </p>
              <ul className="space-y-1">
                {grp.items.map((id) => {
                  const isActive = screen === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => navigate(id)}
                        className="nav-tab-item flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left whitespace-nowrap cursor-pointer"
                      >
                        <span className={isActive ? 'text-[#E5C76B]' : 'text-slate-400/80'}>
                          {NAV_ICONS[id]}
                        </span>
                        <span className="truncate">{NAV_LABELS[id][lang]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="space-y-2.5 border-t border-[#D4AF37]/15 p-4 text-[11px] text-slate-400">
          {user ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="flex w-full items-center gap-2.5 text-left transition hover:opacity-90 cursor-pointer"
              >
                <UserAvatar user={user} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-[#F5F2EA]">{user.fullName}</div>
                  <div className="truncate text-[10px] text-slate-400">
                    {user.authProvider === 'google' ? 'Google Verified' : user.email}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[34px] w-full items-center gap-2 rounded-lg border border-[#F5F2EA]/10 px-2.5 text-left text-[11px] font-medium text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{lang === 'vi' ? 'Đăng xuất' : 'Sign out'}</span>
              </button>
            </div>
          ) : (
            <SmartGmailPrompt
              variant="sidebar"
              screen={screen}
              lang={lang}
              onOpenAuth={onOpenAuth}
            />
          )}

          <div className="flex flex-col gap-1 border-t border-[#F5F2EA]/5 pt-2">
            <button
              type="button"
              onClick={onOpenSupport}
              className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2 text-left text-[11px] font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer"
            >
              <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'vi' ? 'Ủng hộ nghiên cứu' : 'Support Research'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="flex min-h-[32px] w-full items-center gap-2 rounded-lg px-2 text-left text-[11px] text-slate-400 transition hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA] cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'vi' ? 'Pháp lý & Riêng tư' : 'Legal & Privacy'}</span>
            </button>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#F5F2EA]/5 pt-2">
            <SocialChannels lang={lang} variant="compact" />
            <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} variant="sidebar" popoverAlign="left" popoverSide="top" />
            <AccessibilityQuickButton lang={lang} variant="sidebar" popoverAlign="left" popoverSide="top" />
            <div className="flex items-center justify-between gap-2">
              <SacredAudioToggle lang={lang} compact />
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#D4AF37]/15 bg-[#060913]/95 px-3 backdrop-blur-sm sm:px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label={lang === 'vi' ? 'Mở danh sách chuyên mục' : 'Open navigation menu'}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#F5F2EA] cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 truncate px-1 text-center font-display text-[19px] font-semibold tracking-[0.015em] text-[#F5F2EA] sm:text-[21px]">
            {NAV_LABELS[screen][lang]}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <AccessibilityQuickButton lang={lang} variant="header" popoverAlign="right" />
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={lang === 'vi' ? 'Mở thông báo thông minh' : 'Open notifications'}
              className="relative flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl text-[#F5F2EA] cursor-pointer"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unreadNotifCount > 0 && (
                <span className="absolute right-1 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D4AF37] px-1 font-mono text-[9px] font-bold text-[#060913]">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => (user ? navigate('profile') : onOpenAuth())}
              aria-label={user ? (lang === 'vi' ? 'Hồ sơ cá nhân' : 'Profile') : (lang === 'vi' ? 'Đăng nhập' : 'Sign in')}
              className="flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl cursor-pointer"
            >
              {user ? (
                <UserAvatar user={user} size="xs" />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C76B]">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                </div>
              )}
            </button>
          </div>
        </header>

        <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12">
          <div
            key={`sweep-${screen}`}
            aria-hidden="true"
            className="animate-horizon-sweep pointer-events-none mx-auto mb-3 h-px max-w-xl bg-gradient-to-r from-transparent via-[#E5C76B]/65 to-transparent"
          />
          <div key={screen} className="animate-screen-in">
            <DailyBriefingBanner
              lang={lang}
              pulse={dailyPulse}
              notifications={notifications}
              preferences={notifPrefs}
              ownerName={birth?.fullName || user?.fullName}
              onOpenNotifications={() => setNotifOpen(true)}
              onNavigate={navigate}
            />
            {showSmartGmailBanner && (
              <SmartGmailPrompt
                variant="inline"
                screen={screen}
                lang={lang}
                onOpenAuth={onOpenAuth}
                onDismiss={() => handleDismissGmailPrompt(DEFAULT_DISMISS_COOLDOWN_MS)}
                onLater={() => handleDismissGmailPrompt(LATER_COOLDOWN_MS)}
              />
            )}
            {birthSyncToast && (
              <div
                role="status"
                data-testid="birth-sync-toast"
                className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200"
              >
                <span>{birthSyncToast}</span>
                <button
                  type="button"
                  onClick={() => setBirthSyncToast(null)}
                  aria-label="Đóng thông báo"
                  className="shrink-0 text-emerald-200/80 hover:text-emerald-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <BirthActionProvider
              value={{
                defaultFullName: user?.fullName,
                guestDraft: guestBirthDraft,
                onQuickSaveBirth: handleQuickSaveBirth,
                onApplyGuestDraft: handleApplyGuestBirthDraft,
                onOpenFullBirthEntry: () => navigate('birth-input'),
              }}
            >
              <Suspense fallback={<ModuleFallback />}>
                {renderMain()}
              </Suspense>
            </BirthActionProvider>
          </div>
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Tab Bar */}
      <nav
        aria-label={lang === 'vi' ? 'Thanh điều hướng dưới' : 'Bottom navigation'}
        className="no-print fixed bottom-0 left-0 right-0 z-40 grid min-h-[64px] grid-cols-5 items-center border-t border-[#D4AF37]/20 bg-[#0A1020]/95 py-1 backdrop-blur-sm pb-safe lg:hidden"
      >
        {bottomTabs.map((tab) => {
          const active = screen === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(tab.id)}
              className={`relative flex min-h-[50px] flex-col items-center justify-center gap-1 transition active:scale-[0.94] cursor-pointer ${
                active ? 'text-[#E5C76B]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="animate-indicator absolute top-0 h-[2px] w-9 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F8E8B0] to-[#D4AF37] shadow-[0_0_10px_rgba(229,199,107,0.65)]"
                />
              )}
              <span className={`transition-transform duration-200 ${active ? 'scale-[1.06]' : ''}`}>
                {tab.icon}
              </span>
              <span className={`bottom-tab-label whitespace-nowrap ${active ? 'bottom-tab-label-active' : ''}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over All-Modules Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="animate-backdrop-in fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileDrawerOpen(false)} />
          <div className="animate-drawer-in relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#D4AF37]/25 bg-[#0A1020]/98 backdrop-blur-md">
            <div className="flex h-14 items-center justify-between border-b border-[#D4AF37]/15 px-4">
              <span className="font-display text-2xl font-semibold tracking-[0.015em] text-[#F5F2EA]">Thiên Mệnh AI</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Đóng menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-3.5 py-4">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    setCommandOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 px-3 text-[13px] font-medium text-slate-300 transition hover:border-[#D4AF37]/50 cursor-pointer"
                >
                  <Search className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
                  <span>{lang === 'vi' ? 'Tìm nhanh module…' : 'Jump to module…'}</span>
                </button>
                <SacredAudioToggle lang={lang} compact />
                <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} variant="drawer" popoverAlign="left" />
                <AccessibilityQuickButton lang={lang} variant="drawer" />
              </div>
              {sidebarGroupsVisible.map((grp) => (
                <div key={grp.titleEn}>
                  <p className="nav-group-label mb-1.5 px-2.5">
                    {lang === 'vi' ? grp.titleVi : grp.titleEn}
                  </p>
                  <div className="space-y-0.5">
                    {grp.items.map((id) => {
                      const isActive = screen === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => navigate(id)}
                          className="nav-tab-item flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left cursor-pointer"
                        >
                          <span className={isActive ? 'text-[#E5C76B]' : 'text-slate-400/80'}>
                            {NAV_ICONS[id]}
                          </span>
                          <span className="truncate">{NAV_LABELS[id][lang]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="space-y-1.5 border-t border-[#D4AF37]/15 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenSupport();
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
                >
                  <Heart className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'vi' ? 'Ủng hộ nghiên cứu (Vietcombank / ZaloPay)' : 'Support Research'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenLegal('terms');
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs text-slate-300 hover:bg-[#F5F2EA]/5 cursor-pointer"
                >
                  <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'vi' ? 'Pháp lý & Bảo vệ dữ liệu' : 'Legal & Privacy'}</span>
                </button>
                <SocialChannels lang={lang} variant="compact" />
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onLogout();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 text-left text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{lang === 'vi' ? `Đăng xuất (${user.email})` : 'Sign out'}</span>
                  </button>
                )}
              </div>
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
        onToggleLang={onToggleLang}
      />
      {notifMounted && (
        <Suspense fallback={null}>
          <NotificationCenterDrawer
            open={notifOpen}
            lang={lang}
            user={user}
            token={token}
            pulse={dailyPulse}
            ownerName={birth?.fullName || user?.fullName}
            notifications={notifications}
            preferences={notifPrefs}
            pushSubscribed={pushSubscribed}
            syncing={syncingNotifs}
            onClose={() => setNotifOpen(false)}
            onSync={syncNotifications}
            onMarkRead={handleMarkNotifRead}
            onMarkAllRead={handleMarkAllNotifsRead}
            onDismiss={handleDismissNotif}
            onSavePreferences={handleSaveNotifPrefs}
            onPushStatusChange={setPushSubscribed}
            onNavigate={navigate}
            onOpenAuth={onOpenAuth}
            onOpenShareCard={(variant) => setShareCard({ open: true, variant })}
          />
        </Suspense>
      )}
      {shareCard.open && (
        <Suspense fallback={null}>
          <DestinyCardModal
            open={shareCard.open}
            initialVariant={shareCard.variant}
            lang={lang}
            birth={birth}
            batTu={batTu}
            tuVi={tuVi}
            natal={natal}
            numerology={numerology}
            dailyPulse={dailyPulse}
            verifiedCount={evalStats.verifiedCount}
            brierScore={evalStats.brierScore}
            onClose={() => setShareCard((s) => ({ ...s, open: false }))}
          />
        </Suspense>
      )}
    </div>
  );
}
