export type Language = 'vi' | 'en';

export type EpistemicClass =
  | 'VERIFIED'
  | 'PROBABILISTIC'
  | 'SYMBOLIC'
  | 'HYPOTHESIS'
  | 'UNKNOWN';

export type GenderConvention = 'male' | 'female';

export type CalendarInputType = 'solar' | 'lunar';

export type ScreenId =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'profile'
  | 'birth-input'
  | 'birth-chart'
  | 'synthesis'
  | 'tu-vi'
  | 'bat-tu'
  | 'kinh-dich'
  | 'physiognomy'
  | 'palmistry'
  | 'numerology'
  | 'astrology'
  | 'psychology'
  | 'career-wealth'
  | 'relationships'
  | 'council'
  | 'timing-radar'
  | 'forecast'
  | 'ledger'
  | 'calibration'
  | 'personal-codex'
  | 'decade-map'
  | 'bias-court'
  | 'astrolabe'
  | 'life-chronicle'
  | 'annual-events'
  | 'sanctuary'
  | 'pattern-radar'
  | 'meridian-atlas'
  | 'solar-compass'
  | 'bio-pulse'
  | 'sky-dome'
  | 'element-lens'
  | 'report'
  | 'settings'
  | 'admin';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  status?: 'active' | 'suspended';
  authProvider?: 'password' | 'google';
  avatarUrl?: string;
  emailVerified?: boolean;
  createdAt: string;
  lastActiveAt?: string;
  preferredLanguage: Language;
  consent: UserConsent;
}

export interface UserConsent {
  storeBirthData: boolean;
  storeAssessmentData: boolean;
  personalIntelligenceMemory: boolean;
  aiCouncilProcessing: boolean;
  updatedAt: string;
}

export interface BirthProfile {
  id: string;
  userId: string;
  label: string;
  fullName: string;
  inputType: CalendarInputType;
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  isLunarLeapMonth?: boolean;
  timeCertainty: 'exact' | 'approximate' | 'unknown';
  genderConvention: GenderConvention;
  birthPlace: string;
  latitude: number;
  longitude: number;
  timezoneOffsetHours: number; // e.g., 7 for Asia/Ho_Chi_Minh
  timezoneIana: string;
  currentGoals: string[];
  updatedAt: string;
}

export interface BigFiveScores {
  openness: number; // 0..100
  conscientiousness: number;
  extraversion: number;
  agreeableness: number;
  neuroticism: number;
  completedAt: string;
  itemCount: number;
}

export interface BehaviorProfile {
  decisionStyle: 'analytical' | 'intuitive' | 'balanced' | 'cautious';
  financialHabit: 'conservative' | 'balanced' | 'growth' | 'opportunistic';
  disciplineScore: number; // 1..10
  resilienceScore: number; // 1..10
  primarySkills: string[];
  socialBoundaryStyle: 'open' | 'selective' | 'structured';
  updatedAt: string;
}

export type PredictionCategory =
  | 'career'
  | 'finance'
  | 'learning'
  | 'habit'
  | 'relationship'
  | 'project'
  | 'other';

export type PredictionOutcomeStatus =
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'INSUFFICIENT_DATA';

export interface ScenarioBlock {
  label: 'OPTIMISTIC' | 'BASELINE' | 'ADVERSE';
  title: string;
  description: string;
  probabilityShare: number; // sums to ~100%
  triggers: string[];
}

export interface PredictionRecord {
  predictionId: string;
  userId: string;
  predictionCategory: PredictionCategory;
  targetEvent: string;
  successDefinition: string;
  predictionProbability: number; // 0..1
  baselineProbability: number; // 0..1 base rate for comparison
  forecastHorizonDays: number;
  targetDueDate: string; // ISO date
  createdAt: string;
  lockedAt: string; // ISO timestamp - immutable after creation
  integrityHash: string; // SHA-256 hex of canonical locked fields
  modelVersion: string;
  evidenceSnapshot: string;
  assumptions: string[];
  uncertaintyFactors: string[];
  verificationMethod: string;
  scenarios: ScenarioBlock[];
  epistemicClass: 'PROBABILISTIC';
  outcome?: PredictionOutcomeRecord;
}

export interface PredictionOutcomeRecord {
  outcomeId: string;
  predictionId: string;
  status: Exclude<PredictionOutcomeStatus, 'PENDING'>;
  observedResult: string; // 1 (succeeded), 0 (failed), or notes
  outcomeVerifiedAt: string;
  verificationMethod: string;
  verifierNote: string;
}

export interface KnowledgeSource {
  id: string;
  name: string;
  school: string;
  version: string;
  description: string;
  epistemicClass: EpistemicClass;
  limitations: string;
}

export interface CouncilAgentOutput {
  agentId:
    | 'EASTERN_METAPHYSICS'
    | 'WESTERN_ASTROLOGY'
    | 'HUMAN_PSYCHOLOGY'
    | 'DATA_INTELLIGENCE'
    | 'FORECASTING'
    | 'CRITICAL_THINKING'
    | 'SUPREME_SYNTHESIS';
  agentName: string;
  roleTitle: string;
  status: 'COMPLETED' | 'INSUFFICIENT_DATA';
  epistemicClass: EpistemicClass;
  summary: string;
  arguments: string[];
  evidenceSources: string[];
  assumptions: string[];
  limitations: string[];
  contradictionsFound: string[];
  actionableGuidance: string[];
}

export interface CouncilSession {
  sessionId: string;
  userId: string;
  question: string;
  domain: string;
  mode: 'LIVE_GEMINI' | 'LIVE_OPENAI_COMPAT' | 'LOCAL_EXPERT_ENGINE';
  modelVersion: string;
  createdAt: string;
  overallStatus: 'COMPLETED' | 'INSUFFICIENT_DATA';
  dataQualityNote: string;
  agents: CouncilAgentOutput[];
  synthesis: {
    coreInsight: string;
    convergences: string[];
    divergences: string[];
    verifiedFacts: string[];
    symbolicThemes: string[];
    hypotheses: string[];
    unknowns: string[];
    recommendedActions: string[];
    ethicsReminder: string;
  };
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  timestamp: string;
}

export interface LifeCategoryReport {
  id: string;
  index: number;
  titleVi: string;
  titleEn: string;
  epistemicClass: EpistemicClass;
  overview: string;
  detailedAnalysis: string;
  inputsUsed: string[];
  methodsUsed: string[];
  strengths: string[];
  limitations: string[];
  opportunities: string[];
  risks: string[];
  assumptions: string[];
  uncertaintyLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  actionRecommendations: string[];
  revisionHistory: { date: string; note: string }[];
}

export interface KnowledgeNode {
  id: string;
  label: string;
  type:
    | 'UserProfile'
    | 'BirthData'
    | 'SymbolicSystem'
    | 'AstrologyRule'
    | 'PsychologyTrait'
    | 'Behavior'
    | 'LifeEvent'
    | 'Prediction'
    | 'Outcome'
    | 'Evidence'
    | 'ModelVersion';
  epistemicClass: EpistemicClass;
  detail: string;
}

export interface KnowledgeEdge {
  id: string;
  source: string;
  target: string;
  relation:
    | 'DERIVED_FROM'
    | 'SUPPORTS'
    | 'CONTRADICTS'
    | 'CORRELATES_WITH'
    | 'PREDICTS'
    | 'VERIFIED_BY'
    | 'INVALIDATED_BY';
}

export type NotificationCategory =
  | 'daily_briefing'
  | 'golden_window'
  | 'prediction_due'
  | 'solar_term'
  | 'calibration_check'
  | 'streak_saver'
  | 'profile_nudge'
  | 'admin_message';

export type NotificationPriority = 'high' | 'normal' | 'low';

export interface NotificationItem {
  id: string;
  userId: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  titleVi: string;
  titleEn: string;
  bodyVi: string;
  bodyEn: string;
  targetScreen: ScreenId;
  dedupeKey: string;
  createdAt: string;
  readAt?: string | null;
  dismissedAt?: string | null;
  deliveredViaPush?: boolean;
  senderRole?: 'system' | 'admin';
  actionLabelVi?: string;
  actionLabelEn?: string;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  dailyBriefing: boolean;
  goldenWindow: boolean;
  streakSaver: boolean;
  predictionDue: boolean;
  solarTerm: boolean;
  calibrationCheck: boolean;
  profileNudge: boolean;
  adminAnnouncements: boolean;
  quietHoursEnabled: boolean;
  quietStartHour: number; // 0..23
  quietEndHour: number; // 0..23
  preferredHour: number; // 0..23
  maxDailyAlerts: number; // 1..8
  updatedAt: string;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  authProvider: 'password' | 'google';
  emailVerified: boolean;
  createdAt: string;
  lastActiveAt: string | null;
  hasBirthProfile: boolean;
  hasBigFive: boolean;
  predictionCount: number;
  verifiedCount: number;
  councilCount: number;
  pushSubscribed: boolean;
  visitCount: number;
}

export interface AdminDailyVisit {
  date: string; // YYYY-MM-DD
  visits: number;
  uniqueSessions: number;
}

export interface PublicLiveStats {
  onlineNow: number;
  peakOnlineToday: number;
  todayVisits: number;
  uniqueSessionsToday: number;
  totalVisits: number;
  screenViewsToday?: number;
  totalScreenViews?: number;
  returningSessionsToday?: number;
  dateKey: string;
  storageScope: 'GLOBAL_PERSISTENT_KV' | 'PERSISTENT_STORE' | 'SERVERLESS_EPHEMERAL';
  updatedAt: string;
}

export interface AdminLivePresence {
  onlineNow: number;
  onlineAuthenticated: number;
  onlineDevices: { mobile: number; desktop: number; tablet: number };
  onlineScreens: { screen: string; count: number }[];
  peakOnlineToday: number;
  uniqueSessionsToday: number;
  returningSessionsToday?: number;
  storageScope: 'GLOBAL_PERSISTENT_KV' | 'PERSISTENT_STORE' | 'SERVERLESS_EPHEMERAL';
}

export interface AdminOverviewStats {
  generatedAt: string;
  adminEmail: string;
  totals: {
    users: number;
    verifiedGoogleUsers: number;
    activeUsers24h: number;
    activeUsers7d: number;
    suspendedUsers: number;
    totalVisits: number;
    todayVisits: number;
    uniqueSessions7d: number;
    totalScreenViews?: number;
    screenViewsToday?: number;
    avgViewsPerVisit?: number;
    predictionsTotal: number;
    predictionsVerified: number;
    councilSessionsTotal: number;
    pushSubscribers: number;
    notificationsSent: number;
    notificationsRead: number;
  };
  livePresence?: AdminLivePresence;
  dailyVisits14d: AdminDailyVisit[];
  topScreens: { screen: string; count: number }[];
  deviceSplit: { mobile: number; desktop: number; tablet: number };
  languageSplit: { vi: number; en: number };
  recentAudit: AuditLogEntry[];
  vapidMode: 'env' | 'ephemeral';
  geminiConfigured: boolean;
}

export interface AdminSecurityEvent {
  id: string;
  kind:
    | 'PROBE_BLOCKED'
    | 'RATE_LIMITED'
    | 'IP_JAILED'
    | 'BRUTE_FORCE_LOCKED'
    | 'PAYLOAD_REJECTED'
    | 'QUERY_BLOCKED';
  actorHash: string;
  target: string;
  timestamp: string;
}

export interface AdminSecuritySnapshot {
  status: 'active';
  distributedRateLimit: boolean;
  blockedProbes: number;
  rateLimitedCount: number;
  bruteForceLockouts: number;
  payloadRejections: number;
  queryBlocks: number;
  activeJailedClients: number;
  recentEvents: AdminSecurityEvent[];
  uptimeSince: string;
}

export interface AppConfigStatus {
  geminiConfigured: boolean;
  openaiCompatConfigured?: boolean;
  aiProviderMode?: 'GEMINI' | 'OPENAI_COMPAT' | 'LOCAL_ENGINE';
  aiProviderLabel?: string;
  localEngineAvailable?: boolean;
  googleAuthEnabled?: boolean;
  webPushConfigured?: boolean;
  storageMode: 'SERVER_JSON_STORE' | 'SERVERLESS_TMP_STORE';
  schemaExportAvailable: boolean;
  authMode: 'SESSION_BEARER_MEMORY' | 'STATELESS_HMAC_SHA256';
  version: string;
  modelName: string;
}

export type PhysiognomyRegionStatus = 'OBSERVED' | 'PARTIAL' | 'UNOBSERVABLE';

export interface PhysiognomyAngleInput {
  angle: 'front' | 'left45' | 'right45';
  mimeType: string;
  dataBase64: string;
}

export interface PhysiognomyTamDinhItem {
  zone: 'Thượng Đình' | 'Trung Đình' | 'Hạ Đình';
  span: string;
  status: PhysiognomyRegionStatus;
  visualObservation: string;
  symbolicMeaning: string;
  proportionNote: string;
}

export interface PhysiognomyNguQuanItem {
  organ: string;
  classicalName: string;
  status: PhysiognomyRegionStatus;
  visualObservation: string;
  classicalMeaning: string;
  temperamentReflection: string;
}

export interface PhysiognomyPalaceItem {
  palace: string;
  area: string;
  status: PhysiognomyRegionStatus;
  observation: string;
  symbolicReading: string;
}

export interface PhysiognomyAnalysis {
  analysisId: string;
  modelVersion: string;
  epistemicClass: 'SYMBOLIC';
  analyzedAt: string;
  processingMs?: number;
  faceDetected: boolean;
  imageQualitySummary: string;
  anglesReceived: string[];
  retakeAdvice: string[];
  elementArchetype: {
    primaryElement: 'Kim' | 'Mộc' | 'Thủy' | 'Hỏa' | 'Thổ' | 'Chưa đủ dữ liệu';
    secondaryElement: string;
    faceShape: string;
    visualEvidence: string;
    classicalInterpretation: string;
  };
  tamDinh: PhysiognomyTamDinhItem[];
  nguQuan: PhysiognomyNguQuanItem[];
  twelvePalaces: PhysiognomyPalaceItem[];
  tuongMenhCrossCheck: {
    hasBirthContext: boolean;
    alignmentLabel: string;
    synthesis: string;
  };
  keyStrengths: string[];
  growthSuggestions: string[];
  limitationsAndHonesty: string[];
  ethicsNote: string;
}

export type PalmHandId = 'left' | 'right';

export interface PalmLineItem {
  id: 'life' | 'head' | 'heart' | 'fate';
  name: string;
  classicalName: string;
  status: PhysiognomyRegionStatus;
  clarityScore: number; // 0..100 observable edge contrast estimate
  visualObservation: string;
  symbolicMeaning: string;
  reflectionPrompt: string;
}

export interface PalmMountItem {
  mount: string;
  planetOrElement: string;
  location: string;
  status: PhysiognomyRegionStatus;
  observation: string;
  symbolicReading: string;
}

export interface PalmOverlayPaths {
  life: string; // SVG cubic path in 0..100 x 0..100 coordinate space
  head: string;
  heart: string;
  fate: string;
}

export interface PalmistryAnalysis {
  analysisId: string;
  modelVersion: string;
  epistemicClass: 'SYMBOLIC';
  analyzedAt: string;
  processingMs?: number;
  handDetected: boolean;
  dominantHand: PalmHandId;
  handsReceived: PalmHandId[];
  imageQualitySummary: string;
  retakeAdvice: string[];
  handArchetype: {
    element: 'Kim' | 'Mộc' | 'Thủy' | 'Hỏa' | 'Thổ' | 'Chưa đủ dữ liệu';
    westernArchetype: string;
    palmShape: string;
    visualEvidence: string;
    classicalInterpretation: string;
  };
  majorLines: PalmLineItem[];
  mounts: PalmMountItem[];
  dualHandSynthesis: {
    hasBothHands: boolean;
    innateVsAcquired: string;
  };
  palmDestinyCrossCheck: {
    hasBirthContext: boolean;
    alignmentLabel: string;
    synthesis: string;
  };
  keyStrengths: string[];
  growthSuggestions: string[];
  limitationsAndHonesty: string[];
  ethicsNote: string;
  overlayPaths?: PalmOverlayPaths;
}


