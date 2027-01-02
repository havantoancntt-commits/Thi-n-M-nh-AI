/**
 * Atomic file-backed persistent server store for Thiên Mệnh AI.
 * Provides UUID records, scrypt password hashing, Bearer token sessions,
 * strict per-user isolation, SHA-256 immutable prediction locking, and audit logging.
 * For hosted multi-instance deployment, see /database/supabase_schema.sql.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { calculateBatTu } from '../src/lib/calculations/battu';
import { calculateNatalChart } from '../src/lib/calculations/astrology';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  buildPersonalizedNotifications,
  isValidPushEndpointUrl,
} from '../src/lib/notifications/smartEngine';
import {
  PresenceTracker,
  getVietnamDateKey,
  hashSessionId,
  pruneDailyCountsWithArchive,
  recomputeCanonicalDailyVisits,
  reconcileMonotonicTotal,
  type ActivePresenceEntry,
  type DeviceKind,
} from './presenceTracker';
import { decodeJwtExpMsUnsafe, looksLikeJwt } from './firebaseTokenVerifier';
import type {
  AdminOverviewStats,
  AdminUserRow,
  AuditLogEntry,
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilSession,
  Language,
  NotificationItem,
  NotificationPreferences,
  NotificationPriority,
  PredictionOutcomeRecord,
  PredictionRecord,
  PublicLiveStats,
  PushSubscriptionPayload,
  ScreenId,
  UserAccount,
  UserConsent,
} from '../src/lib/types';

export const SYSTEM_ADMIN_EMAIL = 'prof.toan@gmail.com';

export function isSystemAdmin(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === 'admin' &&
    user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL &&
    Boolean(user.emailVerified)
  );
}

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

interface StoredVisitEvent {
  id: string;
  sessionHash: string;
  userId: string | null;
  screen: string;
  device: 'mobile' | 'desktop' | 'tablet';
  lang: Language;
  referrerHost: string | null;
  timestamp: string;
}

interface StoredPushSubscription {
  id: string;
  userId: string;
  subscription: PushSubscriptionPayload;
  userAgent: string;
  createdAt: string;
  updatedAt: string;
}

interface RevokedTokenEntry {
  jti: string;
  exp: number;
}

interface DatabaseState {
  users: StoredUser[];
  sessions: StoredSession[];
  revokedTokenIds?: RevokedTokenEntry[];
  birthProfiles: BirthProfile[];
  bigFive: Record<string, BigFiveScores>;
  behaviors: Record<string, BehaviorProfile>;
  predictions: PredictionRecord[];
  councilSessions: CouncilSession[];
  auditLogs: AuditLogEntry[];
  visitEvents: StoredVisitEvent[];
  visitMetricsVersion?: number;
  totalVisitsLifetime?: number;
  totalScreenViewsLifetime?: number;
  archivedVisitsBeforeWindow?: number;
  dailyVisitCounts?: Record<string, number>;
  lastVisitCountedBySession?: Record<string, number>;
  peakOnlineByDate?: Record<string, number>;
  activePresence?: ActivePresenceEntry[];
  notifications: NotificationItem[];
  notificationPrefs: Record<string, NotificationPreferences>;
  pushSubscriptions: StoredPushSubscription[];
}

const presenceTracker = new PresenceTracker();
let lastPresenceFlushMs = 0;

export const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const DATA_DIR = IS_SERVERLESS
  ? path.join('/tmp', 'thien-menh-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'thien_menh_store.json');

// Cryptographic signing secret strictly from server-only env vars.
// Never derived from public client config; falls back to random ephemeral bytes if unset.
let ephemeralSigningKey: Buffer | null = null;
function getRawStableSecret(): string | null {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.VAPID_PRIVATE_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    null
  );
}

export function hasStableSessionSecret(): boolean {
  return Boolean(getRawStableSecret());
}

function getSessionSigningKey(): Buffer {
  const raw = getRawStableSecret();
  if (raw) {
    return crypto.createHash('sha256').update(`tm-session-v1:${raw}`).digest();
  }
  if (!ephemeralSigningKey) {
    ephemeralSigningKey = crypto.randomBytes(32);
  }
  return ephemeralSigningKey;
}

export function getOriginSigningKey(): Buffer {
  const base = getSessionSigningKey();
  return crypto.createHash('sha256').update('tm-origin-proof-v1').update(base).digest();
}

interface SignedTokenPayload {
  sub: string;
  email: string;
  fullName: string;
  role: 'admin' | 'user';
  authProvider: 'google' | 'password';
  emailVerified: boolean;
  avatarUrl?: string;
  iat: number;
  exp: number;
  jti: string;
}

function signSessionToken(user: StoredUser, ttlMs = 7 * 24 * 3600 * 1000): { token: string; expIso: string } {
  const now = Date.now();
  const exp = now + ttlMs;
  const isAllowedAdmin =
    user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user.emailVerified);
  const payload: SignedTokenPayload = {
    sub: user.id,
    email: user.email.trim().toLowerCase(),
    fullName: user.fullName,
    role: isAllowedAdmin ? 'admin' : 'user',
    authProvider: user.authProvider ?? 'password',
    emailVerified: Boolean(user.emailVerified),
    avatarUrl: sanitizeAvatarUrl(user.avatarUrl),
    iat: now,
    exp,
    jti: crypto.randomUUID(),
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`tm1.${bodyB64}`)
    .digest('base64url');
  return {
    token: `tm1.${bodyB64}.${sigB64}`,
    expIso: new Date(exp).toISOString(),
  };
}

function verifySignedSessionToken(rawToken: string): SignedTokenPayload | null {
  if (!rawToken.startsWith('tm1.')) return null;
  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;
  const [, bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`tm1.${bodyB64}`)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (expectedSig.length !== providedSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as Partial<SignedTokenPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return null;
    }
    if (parsed.exp <= Date.now()) return null;
    const emailNorm = parsed.email.trim().toLowerCase();
    const emailVerified = Boolean(parsed.emailVerified);
    const isAllowedAdmin = emailNorm === SYSTEM_ADMIN_EMAIL && emailVerified;
    return {
      sub: parsed.sub,
      email: emailNorm,
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : emailNorm.split('@')[0],
      role: isAllowedAdmin ? 'admin' : 'user',
      authProvider: parsed.authProvider === 'google' ? 'google' : 'password',
      emailVerified,
      avatarUrl: sanitizeAvatarUrl(parsed.avatarUrl),
      iat: typeof parsed.iat === 'number' ? parsed.iat : Date.now(),
      exp: parsed.exp,
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

function ensureEmptyState(): DatabaseState {
  return {
    users: [],
    sessions: [],
    revokedTokenIds: [],
    birthProfiles: [],
    bigFive: {},
    behaviors: {},
    predictions: [],
    councilSessions: [],
    auditLogs: [],
    visitEvents: [],
    notifications: [],
    notificationPrefs: {},
    pushSubscriptions: [],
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
      const loaded: DatabaseState = {
        ...ensureEmptyState(),
        ...parsed,
      };
      // Enforce strict admin ownership rule on load
      for (const u of loaded.users) {
        const isAllowedAdmin =
          u.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(u.emailVerified);
        u.role = isAllowedAdmin ? 'admin' : 'user';
        if (!u.status) u.status = 'active';
      }
      if (typeof loaded.archivedVisitsBeforeWindow !== 'number') {
        loaded.archivedVisitsBeforeWindow = 0;
      }
      if (typeof loaded.totalScreenViewsLifetime !== 'number') {
        loaded.totalScreenViewsLifetime = loaded.visitEvents.length;
      }
      // One-time canonical migration (v2): heal legacy stores where totalVisitsLifetime or early
      // dailyVisitCounts were accidentally populated with raw screen-view counts (visitEvents.length).
      if (loaded.visitMetricsVersion !== 2) {
        const canonical = recomputeCanonicalDailyVisits(loaded.visitEvents);
        const existingDaily = loaded.dailyVisitCounts ?? {};
        const mergedDaily: Record<string, number> = { ...existingDaily };
        for (const [day, count] of Object.entries(canonical.dailyVisitCounts)) {
          mergedDaily[day] = count;
        }
        loaded.dailyVisitCounts = mergedDaily;
        const dailyTotal = Object.values(mergedDaily).reduce(
          (acc, val) => acc + (typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.floor(val) : 0),
          0
        );
        loaded.totalVisitsLifetime = loaded.archivedVisitsBeforeWindow + dailyTotal;
        loaded.totalScreenViewsLifetime = Math.max(
          loaded.totalScreenViewsLifetime ?? 0,
          loaded.visitEvents.length
        );
        loaded.visitMetricsVersion = 2;
        try {
          saveState(loaded);
        } catch {
          // defer persistence if filesystem is read-only during boot
        }
      } else {
        loaded.totalVisitsLifetime = reconcileMonotonicTotal({
          storedLifetime: loaded.totalVisitsLifetime ?? 0,
          archivedBeforeWindow: loaded.archivedVisitsBeforeWindow,
          dailyVisitCounts: loaded.dailyVisitCounts,
        });
      }
      if (!loaded.peakOnlineByDate || typeof loaded.peakOnlineByDate !== 'object') {
        loaded.peakOnlineByDate = {};
      }
      const nowMs = Date.now();
      presenceTracker.hydrateEntries(loaded.activePresence, nowMs);
      presenceTracker.hydrateVisitDedupe(loaded.lastVisitCountedBySession, nowMs);
      stateCache = loaded;
      return stateCache;
    }
  } catch (err) {
    console.error('Failed to read store file, initializing clean state:', err);
  }
  stateCache = ensureEmptyState();
  stateCache.visitMetricsVersion = 2;
  return stateCache;
}

function saveState(state: DatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  // Protect cumulative counters against accidental regression from concurrent writers.
  // Never use visitEvents.length as a visit floor — visitEvents are screen views, not visits.
  try {
    if (fs.existsSync(DB_FILE)) {
      const diskRaw = fs.readFileSync(DB_FILE, 'utf-8');
      const disk = JSON.parse(diskRaw) as Partial<DatabaseState>;
      if (state.visitMetricsVersion === 2 && disk.visitMetricsVersion === 2) {
        const diskLifetime = reconcileMonotonicTotal({
          storedLifetime: disk.totalVisitsLifetime ?? 0,
          archivedBeforeWindow: disk.archivedVisitsBeforeWindow ?? 0,
          dailyVisitCounts: disk.dailyVisitCounts,
        });
        state.totalVisitsLifetime = Math.max(state.totalVisitsLifetime ?? 0, diskLifetime);
      }
      if (typeof disk.totalScreenViewsLifetime === 'number') {
        state.totalScreenViewsLifetime = Math.max(
          state.totalScreenViewsLifetime ?? 0,
          disk.totalScreenViewsLifetime
        );
      }
      if (typeof disk.archivedVisitsBeforeWindow === 'number') {
        state.archivedVisitsBeforeWindow = Math.max(
          state.archivedVisitsBeforeWindow ?? 0,
          disk.archivedVisitsBeforeWindow
        );
      }
    }
  } catch {
    // ignore read error during merge guard; atomic write proceeds cleanly
  }
  const tmpFile = `${DB_FILE}.${process.pid}.${crypto.randomUUID()}.tmp`;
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
  if (!stored || !stored.includes(':')) return false;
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

export function createUser(
  email: string,
  password: string,
  fullName: string,
  consentAccepted = false
): { user: UserAccount; token: string } {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  if (normalized === SYSTEM_ADMIN_EMAIL) {
    throw new Error('RESERVED_ADMIN_EMAIL');
  }
  if (state.users.some((u) => u.email === normalized)) {
    throw new Error('EMAIL_EXISTS');
  }
  const now = new Date().toISOString();
  const storedUser: StoredUser = {
    id: crypto.randomUUID(),
    email: normalized,
    fullName: fullName.trim(),
    role: 'user',
    status: 'active',
    authProvider: 'password',
    createdAt: now,
    lastActiveAt: now,
    preferredLanguage: 'vi',
    passwordHash: hashPassword(password),
    consent: {
      storeBirthData: consentAccepted,
      storeAssessmentData: consentAccepted,
      personalIntelligenceMemory: consentAccepted,
      aiCouncilProcessing: consentAccepted,
      updatedAt: now,
    },
  };
  state.users.push(storedUser);
  const { token: rawToken, expIso: exp } = signSessionToken(storedUser);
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
  if (found.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }
  const now = new Date().toISOString();
  found.lastActiveAt = now;
  found.role =
    found.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(found.emailVerified)
      ? 'admin'
      : 'user';
  const { token: rawToken, expIso: exp } = signSessionToken(found);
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

export function deriveStableGoogleUserId(params: { googleSub?: string; email: string }): string {
  const normalized = params.email.trim().toLowerCase();
  const sub = params.googleSub?.trim();
  const seed = sub ? `tm-google-sub-v1:${sub}` : `tm-google-email-v1:${normalized}`;
  const hex = crypto.createHash('sha256').update(seed).digest('hex');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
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

  const isAdminEmail = normalized === SYSTEM_ADMIN_EMAIL && params.emailVerified;

  if (!found) {
    isNewUser = true;
    const storedUser: StoredUser = {
      id: deriveStableGoogleUserId({ googleSub: params.googleSub, email: normalized }),
      email: normalized,
      fullName: params.fullName.trim() || normalized.split('@')[0],
      role: isAdminEmail ? 'admin' : 'user',
      status: 'active',
      authProvider: 'google',
      googleSub: params.googleSub,
      avatarUrl: safeAvatar,
      emailVerified: params.emailVerified,
      createdAt: now,
      lastActiveAt: now,
      preferredLanguage: 'vi',
      passwordHash: '',
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: '1970-01-01T00:00:00.000Z',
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
      isAdminEmail
        ? 'Khởi tạo tài khoản Quản trị hệ thống qua Google (Gmail) xác thực.'
        : 'Khởi tạo tài khoản bằng Google (Gmail) đã xác thực.'
    );
  } else {
    if (found.status === 'suspended' && !isAdminEmail) {
      throw new Error('ACCOUNT_SUSPENDED');
    }
    found.authProvider = 'google';
    found.googleSub = params.googleSub;
    found.emailVerified = params.emailVerified || found.emailVerified;
    found.role = isAdminEmail ? 'admin' : 'user';
    found.lastActiveAt = now;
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

  const { token: rawToken, expIso: exp } = signSessionToken(found);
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

export function isTokenRevoked(rawToken: string | undefined): boolean {
  if (!rawToken) return false;
  const state = loadState();
  const revoked = state.revokedTokenIds ?? [];
  if (revoked.length === 0) return false;
  const now = Date.now();
  if (rawToken.startsWith('tm1.')) {
    const payload = verifySignedSessionToken(rawToken);
    if (!payload) return false;
    return revoked.some((r) => r.jti === payload.jti && r.exp > now);
  }
  const th = hashToken(rawToken);
  return revoked.some((r) => r.jti === th && r.exp > now);
}

/**
 * Quietly resolves or rehydrates a verified Google user from a cryptographically
 * verified Firebase RS256 ID token without writing audit logs on every read request.
 * Only writes to disk when creating a missing user record or updating changed metadata.
 */
export function getOrCreateVerifiedGoogleUser(params: {
  email: string;
  fullName: string;
  googleSub: string;
  avatarUrl?: string;
  emailVerified: boolean;
}): UserAccount {
  const state = loadState();
  const normalized = params.email.trim().toLowerCase();
  const safeAvatar = sanitizeAvatarUrl(params.avatarUrl);
  const isAdminEmail = normalized === SYSTEM_ADMIN_EMAIL && params.emailVerified;
  const expectedRole: 'admin' | 'user' = isAdminEmail ? 'admin' : 'user';
  const now = new Date().toISOString();

  let found = state.users.find(
    (u) => (u.googleSub && u.googleSub === params.googleSub) || u.email === normalized
  );

  if (!found) {
    found = {
      id: deriveStableGoogleUserId({ googleSub: params.googleSub, email: normalized }),
      email: normalized,
      fullName: params.fullName.trim() || normalized.split('@')[0],
      role: expectedRole,
      status: 'active',
      authProvider: 'google',
      googleSub: params.googleSub,
      avatarUrl: safeAvatar,
      emailVerified: params.emailVerified,
      createdAt: now,
      lastActiveAt: now,
      preferredLanguage: 'vi',
      passwordHash: '',
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: '1970-01-01T00:00:00.000Z',
      },
    };
    state.users.push(found);
    saveState(state);
    return toPublicUser(found);
  }

  if (found.status === 'suspended' && !isAdminEmail) {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  let changed = false;
  if (found.role !== expectedRole) {
    found.role = expectedRole;
    changed = true;
  }
  if (found.authProvider !== 'google') {
    found.authProvider = 'google';
    changed = true;
  }
  if (params.googleSub && found.googleSub !== params.googleSub) {
    found.googleSub = params.googleSub;
    changed = true;
  }
  if (params.emailVerified && !found.emailVerified) {
    found.emailVerified = true;
    changed = true;
  }
  if (safeAvatar && found.avatarUrl !== safeAvatar) {
    found.avatarUrl = safeAvatar;
    changed = true;
  }
  if (!found.fullName && params.fullName.trim()) {
    found.fullName = params.fullName.trim();
    changed = true;
  }

  if (changed) {
    found.lastActiveAt = now;
    saveState(state);
  }
  return toPublicUser(found);
}

export function getUserByToken(rawToken: string | undefined): UserAccount | null {
  if (!rawToken) return null;
  const state = loadState();

  // 1. Stateless HMAC-SHA256 signed session tokens (works across all Vercel serverless instances)
  if (rawToken.startsWith('tm1.')) {
    const payload = verifySignedSessionToken(rawToken);
    if (!payload) return null;
    const now = Date.now();
    const revoked = state.revokedTokenIds ?? [];
    if (revoked.some((r) => r.jti === payload.jti && r.exp > now)) {
      return null;
    }
    const user = state.users.find((u) => u.id === payload.sub || u.email === payload.email);
    if (user) {
      if (user.status === 'suspended') return null;
      const isAllowedAdmin =
        user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user.emailVerified);
      user.role = isAllowedAdmin ? 'admin' : 'user';
      return toPublicUser(user);
    }
    // Cold serverless container rehydration: recreate verified user record in this instance's store
    const nowIso = new Date(now).toISOString();
    const rehydrated: StoredUser = {
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      role: payload.role,
      status: 'active',
      authProvider: payload.authProvider,
      avatarUrl: payload.avatarUrl,
      emailVerified: payload.emailVerified,
      createdAt: new Date(payload.iat).toISOString(),
      lastActiveAt: nowIso,
      preferredLanguage: 'vi',
      passwordHash: '',
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: '1970-01-01T00:00:00.000Z',
      },
    };
    state.users.push(rehydrated);
    saveState(state);
    return toPublicUser(rehydrated);
  }

  // 2. Legacy stateful token lookup (backwards-compatible with existing local sessions)
  const th = hashToken(rawToken);
  const sess = state.sessions.find((s) => s.tokenHash === th);
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() <= Date.now()) {
    return null;
  }
  const user = state.users.find((u) => u.id === sess.userId);
  if (!user || user.status === 'suspended') return null;
  return toPublicUser(user);
}

export function logoutToken(rawToken: string | undefined): void {
  if (!rawToken) return;
  const state = loadState();
  const now = Date.now();
  const th = hashToken(rawToken);
  if (rawToken.startsWith('tm1.')) {
    const payload = verifySignedSessionToken(rawToken);
    if (payload) {
      const kept = (state.revokedTokenIds ?? []).filter((r) => r.exp > now);
      kept.push({ jti: payload.jti, exp: payload.exp });
      state.revokedTokenIds = kept.slice(-1000);
    }
  } else if (looksLikeJwt(rawToken)) {
    const exp = decodeJwtExpMsUnsafe(rawToken) ?? now + 3600_000;
    const kept = (state.revokedTokenIds ?? []).filter((r) => r.exp > now);
    kept.push({ jti: th, exp });
    state.revokedTokenIds = kept.slice(-1000);
  }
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
  delete state.notificationPrefs[userId];
  state.predictions = state.predictions.filter((p) => p.userId !== userId);
  state.councilSessions = state.councilSessions.filter((c) => c.userId !== userId);
  state.notifications = state.notifications.filter((n) => n.userId !== userId);
  state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.userId !== userId);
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
    notifications: state.notifications.filter((n) => n.userId === userId),
    notificationPreferences: getUserNotificationPrefs(userId),
  };
}

/* =========================================================================
 * Privacy-Safe Visit Telemetry (Zero Raw IPs, Decree 13/2023 Compliant)
 * ========================================================================= */

export function recordVisitEvent(params: {
  sessionId: string;
  userId?: string | null;
  screen: string;
  device: DeviceKind;
  lang: Language;
  referrerHost?: string | null;
  allowNewVisitIncrement?: boolean;
}): { counted: boolean; isScreenView: boolean; stats: PublicLiveStats } {
  const state = loadState();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const sessionHash = hashSessionId(params.sessionId);

  // Always refresh real-time presence
  const onlineNow = presenceTracker.touch({
    sessionHash,
    screen: params.screen,
    device: params.device,
    lang: params.lang,
    authenticated: Boolean(params.userId),
    nowMs,
  });

  const dateKey = getVietnamDateKey(nowMs);
  state.peakOnlineByDate = state.peakOnlineByDate ?? {};
  if (onlineNow > (state.peakOnlineByDate[dateKey] ?? 0)) {
    state.peakOnlineByDate[dateKey] = onlineNow;
  }

  // Real visit counting: strictly 1 per unique anonymous visitor per 30-min inactivity window
  const candidateNewVisit = presenceTracker.shouldCountVisit({
    sessionHash,
    nowMs,
  });
  const shouldCountVisit = candidateNewVisit && (params.allowNewVisitIncrement ?? true);
  // Screen view logging: deduped per screen with 3s StrictMode guard (never inflates totalVisits!)
  const shouldLogView = presenceTracker.shouldCountScreenView({
    sessionHash,
    screen: params.screen,
    nowMs,
  });

  if (shouldLogView) {
    state.visitEvents.unshift({
      id: crypto.randomUUID(),
      sessionHash,
      userId: params.userId ?? null,
      screen: params.screen.slice(0, 40),
      device: params.device,
      lang: params.lang,
      referrerHost: params.referrerHost ? params.referrerHost.slice(0, 120) : null,
      timestamp: now,
    });
    if (state.visitEvents.length > 5000) {
      state.visitEvents = state.visitEvents.slice(0, 5000);
    }
    state.totalScreenViewsLifetime = (state.totalScreenViewsLifetime ?? 0) + 1;
  }

  if (shouldCountVisit) {
    state.dailyVisitCounts = state.dailyVisitCounts ?? {};
    state.dailyVisitCounts[dateKey] = (state.dailyVisitCounts[dateKey] ?? 0) + 1;

    // Archive days older than 400 days instead of dropping them — zero historical loss ever
    const pruned = pruneDailyCountsWithArchive({
      dailyVisitCounts: state.dailyVisitCounts,
      archivedBeforeWindow: state.archivedVisitsBeforeWindow ?? 0,
      maxDays: 400,
    });
    state.dailyVisitCounts = pruned.dailyVisitCounts;
    state.archivedVisitsBeforeWindow = pruned.archivedBeforeWindow;

    state.totalVisitsLifetime = reconcileMonotonicTotal({
      storedLifetime: (state.totalVisitsLifetime ?? 0) + 1,
      archivedBeforeWindow: state.archivedVisitsBeforeWindow,
      dailyVisitCounts: state.dailyVisitCounts,
    });

    if (params.userId) {
      const u = state.users.find((usr) => usr.id === params.userId);
      if (u) u.lastActiveAt = now;
    }
  }

  if (shouldCountVisit || shouldLogView || nowMs - lastPresenceFlushMs > 30_000) {
    state.activePresence = presenceTracker.exportEntries(nowMs);
    state.lastVisitCountedBySession = presenceTracker.exportVisitDedupe(nowMs);
    lastPresenceFlushMs = nowMs;
    saveState(state);
  }

  return { counted: shouldCountVisit, isScreenView: shouldLogView, stats: computePublicLiveStats(state, nowMs) };
}

export function touchPresence(params: {
  sessionId: string;
  screen: string;
  device: DeviceKind;
  lang: Language;
  userId?: string | null;
}): PublicLiveStats {
  const state = loadState();
  const nowMs = Date.now();
  const sessionHash = hashSessionId(params.sessionId);
  const onlineNow = presenceTracker.touch({
    sessionHash,
    screen: params.screen,
    device: params.device,
    lang: params.lang,
    authenticated: Boolean(params.userId),
    nowMs,
  });

  const dateKey = getVietnamDateKey(nowMs);
  state.peakOnlineByDate = state.peakOnlineByDate ?? {};
  const reachedNewPeak = onlineNow > (state.peakOnlineByDate[dateKey] ?? 0);
  if (reachedNewPeak) {
    state.peakOnlineByDate[dateKey] = onlineNow;
  }

  // Persist presence sparingly (on new daily peak or every 30s) to minimize disk writes
  if (reachedNewPeak || nowMs - lastPresenceFlushMs > 30_000) {
    state.activePresence = presenceTracker.exportEntries(nowMs);
    lastPresenceFlushMs = nowMs;
    saveState(state);
  }

  return computePublicLiveStats(state, nowMs);
}

export function leavePresence(sessionId: string): PublicLiveStats {
  const state = loadState();
  const nowMs = Date.now();
  const sessionHash = hashSessionId(sessionId);
  presenceTracker.leave(sessionHash, nowMs);
  state.activePresence = presenceTracker.exportEntries(nowMs);
  lastPresenceFlushMs = nowMs;
  saveState(state);
  return computePublicLiveStats(state, nowMs);
}

function computePublicLiveStats(state: DatabaseState, nowMs: number = Date.now()): PublicLiveStats {
  const dateKey = getVietnamDateKey(nowMs);
  const { onlineNow } = presenceTracker.getOnlineBreakdown(nowMs);
  const peakOnlineToday = Math.max(onlineNow, state.peakOnlineByDate?.[dateKey] ?? 0);

  const uniqueToday = new Set<string>();
  const priorSessions = new Set<string>();
  let screenViewsToday = 0;
  for (const v of state.visitEvents) {
    const ts = Date.parse(v.timestamp);
    const day = Number.isNaN(ts) ? v.timestamp.slice(0, 10) : getVietnamDateKey(ts);
    if (day === dateKey) {
      uniqueToday.add(v.sessionHash);
      screenViewsToday += 1;
    } else if (day < dateKey) {
      priorSessions.add(v.sessionHash);
    }
  }

  let returningSessionsToday = 0;
  for (const hash of uniqueToday) {
    if (priorSessions.has(hash)) returningSessionsToday += 1;
  }

  // Strictly read canonical 30-min visits from dailyVisitCounts (never raw screen views)
  const todayVisits = Math.max(0, Math.floor(state.dailyVisitCounts?.[dateKey] ?? 0));
  const totalVisits = reconcileMonotonicTotal({
    storedLifetime: state.totalVisitsLifetime ?? 0,
    archivedBeforeWindow: state.archivedVisitsBeforeWindow ?? 0,
    dailyVisitCounts: state.dailyVisitCounts,
  });

  return {
    onlineNow,
    peakOnlineToday,
    todayVisits,
    uniqueSessionsToday: uniqueToday.size,
    totalVisits,
    screenViewsToday,
    totalScreenViews: Math.max(state.totalScreenViewsLifetime ?? 0, state.visitEvents.length),
    returningSessionsToday,
    dateKey,
    storageScope: IS_SERVERLESS ? 'SERVERLESS_EPHEMERAL' : 'PERSISTENT_STORE',
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export function getPublicLiveStats(): PublicLiveStats {
  const state = loadState();
  return computePublicLiveStats(state, Date.now());
}

/* =========================================================================
 * Smart Notifications & Web Push Subscriptions
 * ========================================================================= */

export function getUserNotificationPrefs(userId: string): NotificationPreferences {
  const state = loadState();
  return state.notificationPrefs[userId] ?? {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
  };
}

export function saveUserNotificationPrefs(
  userId: string,
  prefs: Omit<NotificationPreferences, 'updatedAt'>
): NotificationPreferences {
  const state = loadState();
  const saved: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...prefs,
    quietStartHour: Math.max(0, Math.min(23, Math.floor(prefs.quietStartHour))),
    quietEndHour: Math.max(0, Math.min(23, Math.floor(prefs.quietEndHour))),
    preferredHour: Math.max(0, Math.min(23, Math.floor(prefs.preferredHour))),
    maxDailyAlerts: Math.max(1, Math.min(8, Math.floor(prefs.maxDailyAlerts))),
    updatedAt: new Date().toISOString(),
  };
  state.notificationPrefs[userId] = saved;
  saveState(state);
  return saved;
}

export function getUserNotifications(userId: string): NotificationItem[] {
  const state = loadState();
  return state.notifications
    .filter((n) => n.userId === userId && !n.dismissedAt)
    .slice(0, 60);
}

export function syncUserSmartNotifications(
  userId: string,
  options?: {
    localHour?: number;
    checkedInToday?: boolean;
    currentStreak?: number;
    decisionMirrorStatus?: 'none' | 'locked_pending_review' | 'reviewed';
  }
): {
  created: NotificationItem[];
  notifications: NotificationItem[];
} {
  const state = loadState();
  const birth = state.birthProfiles.find((b) => b.userId === userId) ?? null;
  const batTu = birth ? calculateBatTu(birth) : null;
  const natal = birth ? calculateNatalChart(birth) : null;
  const predictions = state.predictions.filter((p) => p.userId === userId);
  const hasBigFive = Boolean(state.bigFive[userId]);
  const preferences: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(state.notificationPrefs[userId] ?? {}),
  };
  const existingDedupeKeys = new Set(
    state.notifications.filter((n) => n.userId === userId).map((n) => n.dedupeKey)
  );

  const candidates = buildPersonalizedNotifications({
    userId,
    localHour: options?.localHour,
    birth,
    batTu,
    natal,
    predictions,
    hasBigFive,
    includeDailyBriefing: true,
    checkedInToday: options?.checkedInToday,
    currentStreak: options?.currentStreak,
    decisionMirrorStatus: options?.decisionMirrorStatus,
    preferences,
    existingDedupeKeys,
  });

  const created: NotificationItem[] = candidates.map((c) => ({
    ...c,
    id: crypto.randomUUID(),
  }));

  if (created.length > 0) {
    state.notifications.unshift(...created);
    if (state.notifications.length > 2000) {
      state.notifications = state.notifications.slice(0, 2000);
    }
    saveState(state);
  }

  return {
    created,
    notifications: state.notifications
      .filter((n) => n.userId === userId && !n.dismissedAt)
      .slice(0, 60),
  };
}

export function markNotificationRead(userId: string, notifId: string): NotificationItem | null {
  const state = loadState();
  const item = state.notifications.find((n) => n.id === notifId && n.userId === userId);
  if (!item) return null;
  if (!item.readAt) {
    item.readAt = new Date().toISOString();
    saveState(state);
  }
  return item;
}

export function markAllNotificationsRead(userId: string): number {
  const state = loadState();
  const now = new Date().toISOString();
  let updated = 0;
  for (const n of state.notifications) {
    if (n.userId === userId && !n.readAt && !n.dismissedAt) {
      n.readAt = now;
      updated += 1;
    }
  }
  if (updated > 0) saveState(state);
  return updated;
}

export function dismissNotification(userId: string, notifId: string): boolean {
  const state = loadState();
  const item = state.notifications.find((n) => n.id === notifId && n.userId === userId);
  if (!item) return false;
  item.dismissedAt = new Date().toISOString();
  saveState(state);
  return true;
}

export function upsertPushSubscription(
  userId: string,
  subscription: PushSubscriptionPayload,
  userAgent: string
): void {
  if (!isValidPushEndpointUrl(subscription.endpoint)) {
    throw new Error('INVALID_PUSH_ENDPOINT');
  }
  const state = loadState();
  const now = new Date().toISOString();
  const existing = state.pushSubscriptions.find(
    (s) => s.userId === userId && s.subscription.endpoint === subscription.endpoint
  );
  if (existing) {
    existing.subscription = subscription;
    existing.updatedAt = now;
    existing.userAgent = userAgent.slice(0, 180);
  } else {
    state.pushSubscriptions.unshift({
      id: crypto.randomUUID(),
      userId,
      subscription,
      userAgent: userAgent.slice(0, 180),
      createdAt: now,
      updatedAt: now,
    });
    // Cap at 5 devices per user
    const userSubs = state.pushSubscriptions.filter((s) => s.userId === userId);
    if (userSubs.length > 5) {
      const keepIds = new Set(userSubs.slice(0, 5).map((s) => s.id));
      state.pushSubscriptions = state.pushSubscriptions.filter(
        (s) => s.userId !== userId || keepIds.has(s.id)
      );
    }
  }
  const prefs = state.notificationPrefs[userId] ?? {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    updatedAt: now,
  };
  prefs.pushEnabled = true;
  prefs.updatedAt = now;
  state.notificationPrefs[userId] = prefs;
  saveState(state);
}

export function removePushSubscription(userId: string, endpoint?: string): void {
  const state = loadState();
  if (endpoint) {
    state.pushSubscriptions = state.pushSubscriptions.filter(
      (s) => !(s.userId === userId && s.subscription.endpoint === endpoint)
    );
  } else {
    state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.userId !== userId);
  }
  const stillHas = state.pushSubscriptions.some((s) => s.userId === userId);
  if (!stillHas && state.notificationPrefs[userId]) {
    state.notificationPrefs[userId].pushEnabled = false;
    state.notificationPrefs[userId].updatedAt = new Date().toISOString();
  }
  saveState(state);
}

export function removeExpiredPushSubscription(endpoint: string): void {
  const state = loadState();
  state.pushSubscriptions = state.pushSubscriptions.filter(
    (s) => s.subscription.endpoint !== endpoint
  );
  saveState(state);
}

export function getUserPushSubscriptions(userId: string): PushSubscriptionPayload[] {
  const state = loadState();
  return state.pushSubscriptions
    .filter((s) => s.userId === userId)
    .map((s) => s.subscription);
}

/* =========================================================================
 * System Administration (Strictly Authorized for prof.toan@gmail.com)
 * ========================================================================= */

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function getAdminOverview(
  vapidMode: 'env' | 'ephemeral',
  geminiConfigured: boolean
): AdminOverviewStats {
  const state = loadState();
  const now = Date.now();
  const dayMs = 86_400_000;
  const todayStr = getVietnamDateKey(now);

  const active24h = state.users.filter((u) => {
    const t = Date.parse(u.lastActiveAt || u.createdAt);
    return !Number.isNaN(t) && now - t <= dayMs;
  }).length;
  const active7d = state.users.filter((u) => {
    const t = Date.parse(u.lastActiveAt || u.createdAt);
    return !Number.isNaN(t) && now - t <= 7 * dayMs;
  }).length;

  const visits7d = state.visitEvents.filter((v) => {
    const t = Date.parse(v.timestamp);
    return !Number.isNaN(t) && now - t <= 7 * dayMs;
  });

  // 14-day daily visits series (Vietnam UTC+7 boundaries)
  const dailyMap = new Map<string, { screenViews: number; sessions: Set<string> }>();
  for (let i = 13; i >= 0; i--) {
    const d = getVietnamDateKey(now - i * dayMs);
    dailyMap.set(d, { screenViews: 0, sessions: new Set<string>() });
  }
  const screenCounts = new Map<string, number>();
  const deviceSplit = { mobile: 0, desktop: 0, tablet: 0 };
  const languageSplit = { vi: 0, en: 0 };
  const uniqueTodaySessions = new Set<string>();
  const priorSessions = new Set<string>();
  let screenViewsToday = 0;

  for (const v of state.visitEvents) {
    const ts = Date.parse(v.timestamp);
    const day = Number.isNaN(ts) ? v.timestamp.slice(0, 10) : getVietnamDateKey(ts);
    if (day === todayStr) {
      screenViewsToday += 1;
      uniqueTodaySessions.add(v.sessionHash);
    } else if (day < todayStr) {
      priorSessions.add(v.sessionHash);
    }
    const bucket = dailyMap.get(day);
    if (bucket) {
      bucket.screenViews += 1;
      bucket.sessions.add(v.sessionHash);
    }
    screenCounts.set(v.screen, (screenCounts.get(v.screen) ?? 0) + 1);
    deviceSplit[v.device] += 1;
    languageSplit[v.lang] += 1;
  }

  let returningSessionsToday = 0;
  for (const hash of uniqueTodaySessions) {
    if (priorSessions.has(hash)) returningSessionsToday += 1;
  }

  const dailyVisits14d = Array.from(dailyMap.entries()).map(([date, info]) => ({
    date,
    visits: Math.max(0, Math.floor(state.dailyVisitCounts?.[date] ?? 0)),
    uniqueSessions: info.sessions.size,
  }));

  const topScreens = Array.from(screenCounts.entries())
    .map(([screen, count]) => ({ screen, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const uniquePushUsers = new Set(state.pushSubscriptions.map((s) => s.userId)).size;
  const presence = presenceTracker.getOnlineBreakdown(now);
  const peakOnlineToday = Math.max(presence.onlineNow, state.peakOnlineByDate?.[todayStr] ?? 0);
  const todayVisits = Math.max(0, Math.floor(state.dailyVisitCounts?.[todayStr] ?? 0));
  const totalVisits = reconcileMonotonicTotal({
    storedLifetime: state.totalVisitsLifetime ?? 0,
    archivedBeforeWindow: state.archivedVisitsBeforeWindow ?? 0,
    dailyVisitCounts: state.dailyVisitCounts,
  });
  const totalScreenViews = Math.max(state.totalScreenViewsLifetime ?? 0, state.visitEvents.length);
  const avgViewsPerVisit = totalVisits > 0 ? Math.round((totalScreenViews / totalVisits) * 10) / 10 : 0;

  return {
    generatedAt: new Date(now).toISOString(),
    adminEmail: SYSTEM_ADMIN_EMAIL,
    totals: {
      users: state.users.length,
      verifiedGoogleUsers: state.users.filter((u) => u.authProvider === 'google' && u.emailVerified).length,
      activeUsers24h: active24h,
      activeUsers7d: active7d,
      suspendedUsers: state.users.filter((u) => u.status === 'suspended').length,
      totalVisits,
      todayVisits,
      uniqueSessions7d: new Set(visits7d.map((v) => v.sessionHash)).size,
      totalScreenViews,
      screenViewsToday,
      avgViewsPerVisit,
      predictionsTotal: state.predictions.length,
      predictionsVerified: state.predictions.filter((p) => Boolean(p.outcome)).length,
      councilSessionsTotal: state.councilSessions.length,
      pushSubscribers: uniquePushUsers,
      notificationsSent: state.notifications.length,
      notificationsRead: state.notifications.filter((n) => Boolean(n.readAt)).length,
    },
    livePresence: {
      onlineNow: presence.onlineNow,
      onlineAuthenticated: presence.onlineAuthenticated,
      onlineDevices: presence.onlineDevices,
      onlineScreens: presence.onlineScreens,
      peakOnlineToday,
      uniqueSessionsToday: uniqueTodaySessions.size,
      returningSessionsToday,
      storageScope: IS_SERVERLESS ? 'SERVERLESS_EPHEMERAL' : 'PERSISTENT_STORE',
    },
    dailyVisits14d,
    topScreens,
    deviceSplit,
    languageSplit,
    recentAudit: state.auditLogs.slice(0, 40),
    vapidMode,
    geminiConfigured,
  };
}

export function listAdminUsers(search = '', filter = 'all'): AdminUserRow[] {
  const state = loadState();
  const q = search.trim().toLowerCase();
  const rows: AdminUserRow[] = state.users.map((u) => {
    const preds = state.predictions.filter((p) => p.userId === u.id);
    const verifiedCount = preds.filter((p) => Boolean(p.outcome)).length;
    const councilCount = state.councilSessions.filter((c) => c.userId === u.id).length;
    const visitCount = state.visitEvents.filter((v) => v.userId === u.id).length;
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      status: u.status ?? 'active',
      authProvider: u.authProvider ?? 'password',
      emailVerified: Boolean(u.emailVerified),
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt ?? null,
      hasBirthProfile: state.birthProfiles.some((b) => b.userId === u.id),
      hasBigFive: Boolean(state.bigFive[u.id]),
      predictionCount: preds.length,
      verifiedCount,
      councilCount,
      pushSubscribed: state.pushSubscriptions.some((s) => s.userId === u.id),
      visitCount,
    };
  });

  return rows
    .filter((r) => {
      if (q && !r.email.toLowerCase().includes(q) && !r.fullName.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'google') return r.authProvider === 'google';
      if (filter === 'password') return r.authProvider === 'password';
      if (filter === 'suspended') return r.status === 'suspended';
      if (filter === 'has-birth') return r.hasBirthProfile;
      if (filter === 'push') return r.pushSubscribed;
      return true;
    })
    .sort((a, b) => Date.parse(b.lastActiveAt || b.createdAt) - Date.parse(a.lastActiveAt || a.createdAt));
}

export function setAdminUserStatus(
  adminId: string,
  targetUserId: string,
  status: 'active' | 'suspended'
): AdminUserRow | null {
  const state = loadState();
  const target = state.users.find((u) => u.id === targetUserId);
  if (!target) return null;
  if (target.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL) {
    throw new Error('CANNOT_SUSPEND_ADMIN');
  }
  target.status = status;
  if (status === 'suspended') {
    state.sessions = state.sessions.filter((s) => s.userId !== targetUserId);
  }
  logAudit(
    state,
    adminId,
    status === 'suspended' ? 'ADMIN_SUSPENDED_USER' : 'ADMIN_REACTIVATED_USER',
    'user',
    targetUserId,
    `${status === 'suspended' ? 'Tạm khóa' : 'Mở khóa'} tài khoản ${target.email}.`
  );
  saveState(state);
  return listAdminUsers('', 'all').find((r) => r.id === targetUserId) ?? null;
}

export function createAdminBroadcast(params: {
  adminId: string;
  audience: 'all' | 'pending_predictions' | 'missing_birth' | 'push_only' | 'single';
  targetUserId?: string;
  titleVi: string;
  bodyVi: string;
  titleEn?: string;
  bodyEn?: string;
  targetScreen: ScreenId;
  priority: NotificationPriority;
}): { count: number; pushTargets: { userId: string; subscription: PushSubscriptionPayload; title: string; body: string; tag: string; targetScreen: ScreenId }[] } {
  const state = loadState();
  const now = new Date().toISOString();
  const batchKey = `admin-msg:${Date.now()}`;

  const recipients = state.users.filter((u) => {
    if (u.status === 'suspended') return false;
    const prefs = state.notificationPrefs[u.id] ?? DEFAULT_NOTIFICATION_PREFERENCES;
    if (params.audience !== 'single' && !prefs.adminAnnouncements) return false;
    if (params.audience === 'single') return u.id === params.targetUserId;
    if (params.audience === 'pending_predictions') {
      return state.predictions.some((p) => p.userId === u.id && !p.outcome);
    }
    if (params.audience === 'missing_birth') {
      return !state.birthProfiles.some((b) => b.userId === u.id);
    }
    if (params.audience === 'push_only') {
      return state.pushSubscriptions.some((s) => s.userId === u.id);
    }
    return true;
  });

  const created: NotificationItem[] = [];
  const pushTargets: { userId: string; subscription: PushSubscriptionPayload; title: string; body: string; tag: string; targetScreen: ScreenId }[] = [];

  for (const u of recipients) {
    const item: NotificationItem = {
      id: crypto.randomUUID(),
      userId: u.id,
      category: 'admin_message',
      priority: params.priority,
      titleVi: params.titleVi.trim(),
      titleEn: (params.titleEn?.trim() || params.titleVi.trim()),
      bodyVi: params.bodyVi.trim(),
      bodyEn: (params.bodyEn?.trim() || params.bodyVi.trim()),
      targetScreen: params.targetScreen,
      dedupeKey: `${batchKey}:${u.id}`,
      createdAt: now,
      readAt: null,
      dismissedAt: null,
      senderRole: 'admin',
    };
    created.push(item);

    const subs = state.pushSubscriptions.filter((s) => s.userId === u.id);
    for (const sub of subs) {
      pushTargets.push({
        userId: u.id,
        subscription: sub.subscription,
        title: u.preferredLanguage === 'en' ? item.titleEn : item.titleVi,
        body: u.preferredLanguage === 'en' ? item.bodyEn : item.bodyVi,
        tag: batchKey,
        targetScreen: item.targetScreen,
      });
    }
  }

  if (created.length > 0) {
    state.notifications.unshift(...created);
    if (state.notifications.length > 2000) {
      state.notifications = state.notifications.slice(0, 2000);
    }
  }
  logAudit(
    state,
    params.adminId,
    'ADMIN_SENT_NOTIFICATION',
    'notification',
    batchKey,
    `Gửi thông báo "${params.titleVi.slice(0, 60)}" tới ${created.length} người dùng (${params.audience}).`
  );
  saveState(state);

  return { count: created.length, pushTargets };
}

export function getAdminAuditLogs(limit = 100): AuditLogEntry[] {
  const state = loadState();
  return state.auditLogs.slice(0, Math.max(10, Math.min(300, limit)));
}
