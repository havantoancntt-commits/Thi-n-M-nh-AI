/**
 * Atomic file-backed persistent server store for Thiên Mệnh AI.
 * Provides UUID records, scrypt password hashing, Bearer token sessions,
 * strict per-user isolation, SHA-256 immutable prediction locking, and audit logging.
 * For hosted multi-instance deployment, see /database/supabase_schema.sql.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AuditLogEntry,
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilSession,
  PredictionOutcomeRecord,
  PredictionRecord,
  UserAccount,
  UserConsent,
} from '../src/lib/types';

interface StoredUser extends UserAccount {
  passwordHash: string;
  googleSub?: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

interface DatabaseState {
  users: StoredUser[];
  sessions: StoredSession[];
  birthProfiles: BirthProfile[];
  bigFive: Record<string, BigFiveScores>;
  behaviors: Record<string, BehaviorProfile>;
  predictions: PredictionRecord[];
  councilSessions: CouncilSession[];
  auditLogs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'thien_menh_store.json');

function ensureEmptyState(): DatabaseState {
  return {
    users: [],
    sessions: [],
    birthProfiles: [],
    bigFive: {},
    behaviors: {},
    predictions: [],
    councilSessions: [],
    auditLogs: [],
  };
}

let stateCache: DatabaseState | null = null;

function loadState(): DatabaseState {
  if (stateCache) return stateCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      stateCache = {
        ...ensureEmptyState(),
        ...parsed,
      };
      return stateCache;
    }
  } catch (err) {
    console.error('Failed to read store file, initializing clean state:', err);
  }
  stateCache = ensureEmptyState();
  return stateCache;
}

function saveState(state: DatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
  stateCache = state;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function computePredictionIntegrityHash(p: {
  predictionId: string;
  userId: string;
  targetEvent: string;
  successDefinition: string;
  predictionProbability: number;
  baselineProbability: number;
  targetDueDate: string;
  lockedAt: string;
  modelVersion: string;
}): string {
  const canonical = JSON.stringify({
    id: p.predictionId,
    u: p.userId,
    event: p.targetEvent,
    def: p.successDefinition,
    prob: Number(p.predictionProbability.toFixed(6)),
    base: Number(p.baselineProbability.toFixed(6)),
    due: p.targetDueDate,
    lockedAt: p.lockedAt,
    model: p.modelVersion,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function sanitizeAvatarUrl(url: string | undefined): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function toPublicUser(u: StoredUser): UserAccount {
  const { passwordHash: _ignored, googleSub: _ignoredSub, ...rest } = u;
  return rest;
}

export function logAudit(
  state: DatabaseState,
  userId: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string
): void {
  state.auditLogs.unshift({
    id: crypto.randomUUID(),
    userId,
    action,
    entityType,
    entityId,
    summary,
    timestamp: new Date().toISOString(),
  });
  if (state.auditLogs.length > 500) {
    state.auditLogs = state.auditLogs.slice(0, 500);
  }
}

export function createUser(email: string, password: string, fullName: string): { user: UserAccount; token: string } {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  if (state.users.some((u) => u.email === normalized)) {
    throw new Error('EMAIL_EXISTS');
  }
  const now = new Date().toISOString();
  const storedUser: StoredUser = {
    id: crypto.randomUUID(),
    email: normalized,
    fullName: fullName.trim(),
    role: state.users.length === 0 ? 'admin' : 'user',
    createdAt: now,
    preferredLanguage: 'vi',
    passwordHash: hashPassword(password),
    consent: {
      storeBirthData: true,
      storeAssessmentData: true,
      personalIntelligenceMemory: true,
      aiCouncilProcessing: true,
      updatedAt: now,
    },
  };
  state.users.push(storedUser);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const exp = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: storedUser.id,
    createdAt: now,
    expiresAt: exp,
  });
  logAudit(state, storedUser.id, 'USER_REGISTERED', 'user', storedUser.id, 'Khởi tạo tài khoản người dùng mới.');
  saveState(state);
  return { user: toPublicUser(storedUser), token: rawToken };
}

export function loginUser(email: string, password: string): { user: UserAccount; token: string } | null {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  const found = state.users.find((u) => u.email === normalized);
  if (!found || !verifyPassword(password, found.passwordHash)) {
    return null;
  }
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const now = new Date().toISOString();
  const exp = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: found.id,
    createdAt: now,
    expiresAt: exp,
  });
  logAudit(state, found.id, 'USER_LOGIN', 'user', found.id, 'Đăng nhập thành công.');
  saveState(state);
  return { user: toPublicUser(found), token: rawToken };
}

export function loginOrCreateGoogleUser(params: {
  email: string;
  fullName: string;
  googleSub: string;
  avatarUrl?: string;
  emailVerified: boolean;
}): { user: UserAccount; token: string; isNewUser: boolean } {
  const state = loadState();
  const normalized = params.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const safeAvatar = sanitizeAvatarUrl(params.avatarUrl);

  let found = state.users.find(
    (u) => (u.googleSub && u.googleSub === params.googleSub) || u.email === normalized
  );
  let isNewUser = false;

  if (!found) {
    isNewUser = true;
    const storedUser: StoredUser = {
      id: crypto.randomUUID(),
      email: normalized,
      fullName: params.fullName.trim() || normalized.split('@')[0],
      role: state.users.length === 0 ? 'admin' : 'user',
      authProvider: 'google',
      googleSub: params.googleSub,
      avatarUrl: safeAvatar,
      emailVerified: params.emailVerified,
      createdAt: now,
      preferredLanguage: 'vi',
      // Unusable random sentinel hash prevents password login on Google-only accounts
      passwordHash: '',
      consent: {
        storeBirthData: true,
        storeAssessmentData: true,
        personalIntelligenceMemory: true,
        aiCouncilProcessing: true,
        updatedAt: now,
      },
    };
    state.users.push(storedUser);
    found = storedUser;
    logAudit(
      state,
      storedUser.id,
      'USER_GOOGLE_REGISTERED',
      'user',
      storedUser.id,
      'Khởi tạo tài khoản bằng Google (Gmail) đã xác thực.'
    );
  } else {
    found.authProvider = 'google';
    found.googleSub = params.googleSub;
    found.emailVerified = params.emailVerified || found.emailVerified;
    if (safeAvatar) {
      found.avatarUrl = safeAvatar;
    }
    if (!found.fullName && params.fullName.trim()) {
      found.fullName = params.fullName.trim();
    }
    logAudit(
      state,
      found.id,
      'USER_GOOGLE_LOGIN',
      'user',
      found.id,
      'Đăng nhập trực tiếp bằng Google (Gmail) đã xác thực.'
    );
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const exp = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: found.id,
    createdAt: now,
    expiresAt: exp,
  });
  saveState(state);
  return { user: toPublicUser(found), token: rawToken, isNewUser };
}

export function getUserByToken(rawToken: string | undefined): UserAccount | null {
  if (!rawToken) return null;
  const state = loadState();
  const th = hashToken(rawToken);
  const sess = state.sessions.find((s) => s.tokenHash === th);
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() <= Date.now()) {
    return null;
  }
  const user = state.users.find((u) => u.id === sess.userId);
  return user ? toPublicUser(user) : null;
}

export function logoutToken(rawToken: string | undefined): void {
  if (!rawToken) return;
  const state = loadState();
  const th = hashToken(rawToken);
  state.sessions = state.sessions.filter((s) => s.tokenHash !== th);
  saveState(state);
}

export function getUserWorkspace(userId: string) {
  const state = loadState();
  return {
    birthProfile: state.birthProfiles.find((b) => b.userId === userId) ?? null,
    bigFive: state.bigFive[userId] ?? null,
    behavior: state.behaviors[userId] ?? null,
    predictions: state.predictions.filter((p) => p.userId === userId),
    councilSessions: state.councilSessions.filter((c) => c.userId === userId),
    auditLogs: state.auditLogs.filter((a) => a.userId === userId).slice(0, 50),
  };
}

export function upsertBirthProfile(userId: string, profile: Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>): BirthProfile {
  const state = loadState();
  const existingIdx = state.birthProfiles.findIndex((b) => b.userId === userId);
  const record: BirthProfile = {
    ...profile,
    id: existingIdx >= 0 ? state.birthProfiles[existingIdx].id : crypto.randomUUID(),
    userId,
    updatedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    state.birthProfiles[existingIdx] = record;
  } else {
    state.birthProfiles.push(record);
  }
  logAudit(state, userId, 'BIRTH_PROFILE_SAVED', 'birth_profile', record.id, `Cập nhật hồ sơ sinh (${record.day}/${record.month}/${record.year}).`);
  saveState(state);
  return record;
}

export function saveBigFive(userId: string, scores: BigFiveScores): BigFiveScores {
  const state = loadState();
  state.bigFive[userId] = scores;
  logAudit(state, userId, 'BIG_FIVE_COMPLETED', 'assessment', userId, 'Hoàn tất khảo sát Big Five (mini-15).');
  saveState(state);
  return scores;
}

export function saveBehavior(userId: string, behavior: BehaviorProfile): BehaviorProfile {
  const state = loadState();
  state.behaviors[userId] = behavior;
  logAudit(state, userId, 'BEHAVIOR_UPDATED', 'behavior', userId, 'Cập nhật hồ sơ hành vi & năng lực.');
  saveState(state);
  return behavior;
}

export function createLockedPrediction(
  userId: string,
  payload: Omit<
    PredictionRecord,
    'predictionId' | 'userId' | 'createdAt' | 'lockedAt' | 'integrityHash' | 'outcome'
  >
): PredictionRecord {
  const state = loadState();
  const now = new Date().toISOString();
  const predictionId = `PRED-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const integrityHash = computePredictionIntegrityHash({
    predictionId,
    userId,
    targetEvent: payload.targetEvent,
    successDefinition: payload.successDefinition,
    predictionProbability: payload.predictionProbability,
    baselineProbability: payload.baselineProbability,
    targetDueDate: payload.targetDueDate,
    lockedAt: now,
    modelVersion: payload.modelVersion,
  });
  const record: PredictionRecord = {
    ...payload,
    predictionId,
    userId,
    createdAt: now,
    lockedAt: now,
    integrityHash,
  };
  state.predictions.unshift(record);
  logAudit(
    state,
    userId,
    'PREDICTION_LOCKED',
    'prediction',
    predictionId,
    `Khóa dự báo bất biến ${Math.round(record.predictionProbability * 100)}% (hash: ${integrityHash.slice(0, 12)}...).`
  );
  saveState(state);
  return record;
}

export function verifyPredictionOutcome(
  userId: string,
  predictionId: string,
  outcomeInput: Omit<PredictionOutcomeRecord, 'outcomeId' | 'predictionId' | 'outcomeVerifiedAt'>
): PredictionRecord {
  const state = loadState();
  const pred = state.predictions.find((p) => p.predictionId === predictionId && p.userId === userId);
  if (!pred) {
    throw new Error('NOT_FOUND');
  }
  if (pred.outcome) {
    throw new Error('ALREADY_VERIFIED');
  }
  const outcome: PredictionOutcomeRecord = {
    ...outcomeInput,
    outcomeId: `OUT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    predictionId,
    outcomeVerifiedAt: new Date().toISOString(),
  };
  pred.outcome = outcome;
  logAudit(
    state,
    userId,
    'PREDICTION_VERIFIED',
    'prediction_outcome',
    outcome.outcomeId,
    `Xác minh kết quả dự báo ${predictionId}: ${outcome.status}.`
  );
  saveState(state);
  return pred;
}

export function saveCouncilSession(userId: string, session: CouncilSession): CouncilSession {
  const state = loadState();
  state.councilSessions.unshift(session);
  if (state.councilSessions.length > 100) {
    state.councilSessions = state.councilSessions.slice(0, 100);
  }
  logAudit(
    state,
    userId,
    'COUNCIL_SESSION_CREATED',
    'agent_session',
    session.sessionId,
    `Chạy Hội đồng 7 AI Agent (${session.mode}).`
  );
  saveState(state);
  return session;
}

export function updateUserConsent(userId: string, consent: Omit<UserConsent, 'updatedAt'>): UserAccount {
  const state = loadState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw new Error('NOT_FOUND');
  user.consent = { ...consent, updatedAt: new Date().toISOString() };
  logAudit(state, userId, 'CONSENT_UPDATED', 'user_consent', userId, 'Cập nhật tùy chọn đồng ý lưu trữ dữ liệu.');
  saveState(state);
  return toPublicUser(user);
}

export function deleteUserData(userId: string): void {
  const state = loadState();
  state.birthProfiles = state.birthProfiles.filter((b) => b.userId !== userId);
  delete state.bigFive[userId];
  delete state.behaviors[userId];
  state.predictions = state.predictions.filter((p) => p.userId !== userId);
  state.councilSessions = state.councilSessions.filter((c) => c.userId !== userId);
  state.auditLogs = state.auditLogs.filter((a) => a.userId !== userId);
  state.sessions = state.sessions.filter((s) => s.userId !== userId);
  state.users = state.users.filter((u) => u.id !== userId);
  saveState(state);
}

export function exportUserData(userId: string) {
  const state = loadState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) return null;
  return {
    exportedAt: new Date().toISOString(),
    user: toPublicUser(user),
    ...getUserWorkspace(userId),
  };
}
