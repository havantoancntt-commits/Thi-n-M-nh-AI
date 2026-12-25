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
  | 'numerology'
  | 'astrology'
  | 'psychology'
  | 'career-wealth'
  | 'relationships'
  | 'council'
  | 'forecast'
  | 'ledger'
  | 'report'
  | 'settings';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  authProvider?: 'password' | 'google';
  avatarUrl?: string;
  emailVerified?: boolean;
  isDemo?: boolean;
  createdAt: string;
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
  isDemo?: boolean;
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
  mode: 'LIVE_GEMINI' | 'DEMO_SAMPLE';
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

export interface AppConfigStatus {
  geminiConfigured: boolean;
  googleAuthEnabled?: boolean;
  storageMode: 'SERVER_JSON_STORE';
  schemaExportAvailable: boolean;
  authMode: 'SESSION_BEARER_MEMORY';
  version: string;
  modelName: string;
}
