/**
 * Shared Express API factory for Thiên Mệnh AI – Omni Destiny Intelligence.
 * Reused by both AI Studio / Node entry (`server.ts`) and Vercel Serverless (`api/index.ts`).
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { z } from 'zod';
import {
  leaveKvPresence,
  readKvLiveStats,
  recordKvVisit,
  touchKvPresence,
} from './persistentCounter';
import {
  IS_SERVERLESS,
  createAdminBroadcast,
  createLockedPrediction,
  createUser,
  deleteUserData,
  dismissNotification,
  escapeCsvCell,
  exportUserData,
  getAdminAuditLogs,
  getAdminOverview,
  getOriginSigningKey,
  getOrCreateVerifiedGoogleUser,
  getPublicLiveStats,
  getUserByToken,
  getUserNotificationPrefs,
  getUserNotifications,
  getUserPushSubscriptions,
  getUserWorkspace,
  hasStableSessionSecret,
  isSystemAdmin,
  isTokenRevoked,
  leavePresence,
  listAdminUsers,
  loginOrCreateGoogleUser,
  loginUser,
  logoutToken,
  markAllNotificationsRead,
  markNotificationRead,
  recordVisitEvent,
  removeExpiredPushSubscription,
  removePushSubscription,
  saveBehavior,
  saveBigFive,
  saveCouncilSession,
  saveUserNotificationPrefs,
  setAdminUserStatus,
  syncUserSmartNotifications,
  touchPresence,
  updateUserConsent,
  upsertBirthProfile,
  upsertPushSubscription,
  verifyPredictionOutcome,
} from './db';
import { looksLikeJwt, verifyFirebaseIdTokenRS256 } from './firebaseTokenVerifier';
import { convertLunarToSolar } from '../src/lib/calculations/calendar';
import { NewVisitIpLimiter, isKnownCrawlerUserAgent, isValidSessionId } from './presenceTracker';
import { getVapidPublicInfo, sendWebPushMessage } from './pushService';
import { isWithinQuietHours } from '../src/lib/notifications/smartEngine';
import { getAiGatewayStatus, runSmartCouncilGateway } from './aiGateway';
import {
  decodeAndValidatePortrait,
  physiognomyRequestSchema,
  runPhysiognomyAnalysis,
} from './physiognomy';
import {
  palmistryRequestSchema,
  runPalmistryAnalysis,
} from './palmistry';
import {
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  handleMcpRequest,
} from './mcpServer';
import {
  CORE_INDEXNOW_URLS,
  resolveIndexNowConfig,
  submitIndexNow,
} from './indexNow';
import {
  SecurityShield,
  computeOriginProof,
  createPayloadGuardMiddleware,
  createRouteRateLimit,
  createShieldMiddleware,
  extractClientIp,
} from './securityShield';
import type { ScreenId, UserAccount } from '../src/lib/types';

// Global layered anti-DDoS, exploit-probe, brute-force & payload shield
const securityShield = new SecurityShield();

function rateLimit(maxHits: number, windowMs: number, distributed = false) {
  return createRouteRateLimit(securityShield, maxHits, windowMs, { distributed });
}

interface AuthedRequest extends Request {
  authUser?: UserAccount;
  authToken?: string;
}

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const token = extractBearer(req);
    if (!token || isTokenRevoked(token)) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      });
      return;
    }

    let user = getUserByToken(token);

    if (!user && looksLikeJwt(token)) {
      const fb = readFirebaseConfig();
      if (fb?.projectId) {
        const claims = await verifyFirebaseIdTokenRS256(token, fb.projectId);
        if (claims) {
          try {
            user = getOrCreateVerifiedGoogleUser({
              email: claims.email,
              fullName: claims.fullName,
              googleSub: claims.googleSub,
              avatarUrl: claims.avatarUrl,
              emailVerified: claims.emailVerified,
            });
          } catch (e) {
            if ((e as Error).message === 'ACCOUNT_SUSPENDED') {
              res.status(403).json({
                error: 'ACCOUNT_SUSPENDED',
                message: 'Tài khoản này đang tạm bị khóa bởi Quản trị hệ thống.',
              });
              return;
            }
            throw e;
          }
        }
      }
    }

    if (!user) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
    });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || !isSystemAdmin(req.authUser)) {
    res.status(403).json({
      error: 'FORBIDDEN_ADMIN_ONLY',
      message: 'Khu vực này chỉ dành riêng cho tài khoản Quản trị hệ thống đã xác thực.',
    });
    return;
  }
  next();
}

function readFirebaseConfig(): { apiKey?: string; projectId?: string; oAuthClientId?: string } | null {
  const envApiKey = process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim();
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envOAuthClientId =
    process.env.FIREBASE_OAUTH_CLIENT_ID?.trim() || process.env.VITE_FIREBASE_OAUTH_CLIENT_ID?.trim();

  if (envApiKey && envOAuthClientId) {
    return { apiKey: envApiKey, projectId: envProjectId, oAuthClientId: envOAuthClientId };
  }

  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    return JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      apiKey?: string;
      projectId?: string;
      oAuthClientId?: string;
    };
  } catch {
    return null;
  }
}

// ---------- Validation schemas ----------
const registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  consentAccepted: z.literal(true),
});

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
});

const googleAuthSchema = z.object({
  idToken: z.string().min(20).max(4096),
  includeWorkspace: z.boolean().optional(),
});

const birthProfileSchema = z
  .object({
    label: z.string().min(1).max(80).default('Hồ sơ chính'),
    fullName: z.string().min(1).max(120),
    inputType: z.enum(['solar', 'lunar']),
    year: z.number().int().min(1900).max(2100),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    isLunarLeapMonth: z.boolean().optional(),
    timeCertainty: z.enum(['exact', 'approximate', 'unknown']),
    genderConvention: z.enum(['male', 'female']),
    birthPlace: z.string().min(1).max(160),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    timezoneOffsetHours: z.number().min(-12).max(14),
    timezoneIana: z.string().min(1).max(80),
    currentGoals: z.array(z.string().max(200)).max(10),
  })
  .refine(
    (d) => {
      if (d.inputType === 'lunar') {
        if (d.day < 1 || d.day > 30) return false;
        try {
          convertLunarToSolar(
            d.day,
            d.month,
            d.year,
            Boolean(d.isLunarLeapMonth),
            d.timezoneOffsetHours
          );
          return true;
        } catch {
          return false;
        }
      }
      const isLeap = (d.year % 4 === 0 && d.year % 100 !== 0) || d.year % 400 === 0;
      const maxDays = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][d.month - 1] ?? 31;
      return d.day >= 1 && d.day <= maxDays;
    },
    { message: 'Ngày sinh hoặc tháng nhuận âm lịch không hợp lệ cho năm đã chọn.' }
  );

const bigFiveSchema = z.object({
  openness: z.number().min(0).max(100),
  conscientiousness: z.number().min(0).max(100),
  extraversion: z.number().min(0).max(100),
  agreeableness: z.number().min(0).max(100),
  neuroticism: z.number().min(0).max(100),
  itemCount: z.number().int().min(5).max(120),
});

const behaviorSchema = z.object({
  decisionStyle: z.enum(['analytical', 'intuitive', 'balanced', 'cautious']),
  financialHabit: z.enum(['conservative', 'balanced', 'growth', 'opportunistic']),
  disciplineScore: z.number().int().min(1).max(10),
  resilienceScore: z.number().int().min(1).max(10),
  primarySkills: z.array(z.string().max(80)).max(15),
  socialBoundaryStyle: z.enum(['open', 'selective', 'structured']),
});

const scenarioSchema = z.object({
  label: z.enum(['OPTIMISTIC', 'BASELINE', 'ADVERSE']),
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  probabilityShare: z.number().min(0).max(100),
  triggers: z.array(z.string().max(160)).max(6),
});

const predictionSchema = z.object({
  predictionCategory: z.enum(['career', 'finance', 'learning', 'habit', 'relationship', 'project', 'other']),
  targetEvent: z.string().min(8).max(400),
  successDefinition: z.string().min(5).max(400),
  predictionProbability: z.number().min(0.01).max(0.99),
  baselineProbability: z.number().min(0.01).max(0.99).default(0.5),
  forecastHorizonDays: z.number().int().min(1).max(1825),
  targetDueDate: z
    .string()
    .min(8)
    .max(32)
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Ngày đáo hạn dự báo không hợp lệ.' }),
  evidenceSnapshot: z.string().min(3).max(800),
  assumptions: z.array(z.string().max(240)).max(10),
  uncertaintyFactors: z.array(z.string().max(240)).max(10),
  verificationMethod: z.string().min(3).max(240),
  scenarios: z
    .array(scenarioSchema)
    .length(3)
    .refine(
      (arr) => {
        const sum = arr.reduce((a, b) => a + b.probabilityShare, 0);
        return Math.abs(sum - 100) <= 1;
      },
      { message: 'Tổng tỷ trọng 3 kịch bản phải bằng 100%.' }
    ),
});

const verifyOutcomeSchema = z.object({
  status: z.enum(['SUCCEEDED', 'FAILED', 'INSUFFICIENT_DATA']),
  observedResult: z.string().min(3).max(600),
  verificationMethod: z.string().min(2).max(200),
  verifierNote: z.string().max(500).default(''),
});

const councilSchema = z.object({
  question: z.string().trim().min(8).max(800),
  domain: z.string().trim().min(2).max(120),
  language: z.enum(['vi', 'en']).default('vi'),
  enginePreference: z.enum(['auto', 'local']).default('auto'),
});

const consentSchema = z.object({
  storeBirthData: z.boolean(),
  storeAssessmentData: z.boolean(),
  personalIntelligenceMemory: z.boolean(),
  aiCouncilProcessing: z.boolean(),
});

const visitTelemetrySchema = z.object({
  sessionId: z.string().refine(isValidSessionId, { message: 'INVALID_SESSION_ID' }),
  screen: z.string().min(1).max(40),
  device: z.enum(['mobile', 'desktop', 'tablet']).default('desktop'),
  lang: z.enum(['vi', 'en']).default('vi'),
  referrerHost: z.string().max(120).optional().nullable(),
});

const presenceHeartbeatSchema = z.object({
  sessionId: z.string().refine(isValidSessionId, { message: 'INVALID_SESSION_ID' }),
  screen: z.string().min(1).max(40),
  device: z.enum(['mobile', 'desktop', 'tablet']).default('desktop'),
  lang: z.enum(['vi', 'en']).default('vi'),
});

const presenceLeaveSchema = z.object({
  sessionId: z.string().refine(isValidSessionId, { message: 'INVALID_SESSION_ID' }),
});

const notificationPrefsSchema = z.object({
  pushEnabled: z.boolean(),
  dailyBriefing: z.boolean().default(true),
  goldenWindow: z.boolean().default(true),
  streakSaver: z.boolean().default(true),
  predictionDue: z.boolean(),
  solarTerm: z.boolean(),
  calibrationCheck: z.boolean(),
  profileNudge: z.boolean(),
  adminAnnouncements: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietStartHour: z.number().int().min(0).max(23),
  quietEndHour: z.number().int().min(0).max(23),
  preferredHour: z.number().int().min(0).max(23),
  maxDailyAlerts: z.number().int().min(1).max(8),
});

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(16).max(256),
    auth: z.string().min(8).max(128),
  }),
});

const adminUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

const ALLOWED_SCREENS = new Set<ScreenId>([
  'landing',
  'auth',
  'dashboard',
  'profile',
  'birth-input',
  'birth-chart',
  'synthesis',
  'tu-vi',
  'bat-tu',
  'kinh-dich',
  'physiognomy',
  'palmistry',
  'numerology',
  'astrology',
  'psychology',
  'career-wealth',
  'relationships',
  'council',
  'timing-radar',
  'forecast',
  'ledger',
  'calibration',
  'personal-codex',
  'decade-map',
  'bias-court',
  'astrolabe',
  'life-chronicle',
  'annual-events',
  'sanctuary',
  'pattern-radar',
  'meridian-atlas',
  'solar-compass',
  'bio-pulse',
  'sky-dome',
  'element-lens',
  'report',
  'settings',
  'admin',
]);

const newVisitIpLimiter = new NewVisitIpLimiter(12, 10 * 60 * 1000);

const adminBroadcastSchema = z.object({
  audience: z.enum(['all', 'pending_predictions', 'missing_birth', 'push_only', 'single']),
  targetUserId: z.string().max(120).optional(),
  titleVi: z.string().min(3).max(120),
  bodyVi: z.string().min(5).max(500),
  titleEn: z.string().max(120).optional(),
  bodyEn: z.string().max(500).optional(),
  targetScreen: z.string().default('dashboard'),
  priority: z.enum(['high', 'normal', 'low']).default('normal'),
});

const indexNowSubmitSchema = z.object({
  urls: z.array(z.string().url().max(512)).max(100).optional(),
});

export function createApiApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers + CSP (never set X-Frame-Options because AI Studio preview runs inside an iframe)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()'
    );
    const isLocalHttp =
      req.hostname === 'localhost' ||
      req.hostname === '127.0.0.1' ||
      process.env.NODE_ENV !== 'production';
    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.google.com https://www.gstatic.com https://*.gstatic.com https://*.firebaseapp.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://apis.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://content.googleapis.com https://clients6.google.com https://www.google.com https://*.googleapis.com https://*.gstatic.com https://*.firebaseio.com https://*.firebaseapp.com https://accounts.google.com https://fonts.googleapis.com https://fonts.gstatic.com ws: wss:",
      "frame-src 'self' https://apis.google.com https://accounts.google.com https://www.google.com https://*.firebaseapp.com",
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app",
      "form-action 'self' https://apis.google.com https://accounts.google.com https://www.google.com https://*.firebaseapp.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      ...(isLocalHttp ? [] : ['upgrade-insecure-requests']),
    ];
    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

    if ((req.originalUrl || req.url || '').startsWith('/api/')) {
      res.setHeader(
        'X-TM-Origin-Proof',
        computeOriginProof({
          method: req.method,
          path: req.path || '/api',
          timestampMs: Date.now(),
          secretKey: getOriginSigningKey(),
        })
      );
    }
    next();
  });

  // Layered exploit probe blocker, jail check, query sanitizer & global burst DDoS limiter
  app.use(createShieldMiddleware(securityShield));

  // Route-scoped body limit ONLY for portrait upload analysis; all other endpoints stay capped at 100kb
  const physiognomyJsonParser = express.json({ limit: '6mb', strict: true });
  const defaultJsonParser = express.json({ limit: '100kb', strict: true });
  app.use((req, res, next) => {
    if (
      req.method === 'POST' &&
      (req.path === '/api/physiognomy/analyze' || req.path === '/api/palmistry/analyze')
    ) {
      physiognomyJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });
  app.use(express.text({ type: 'text/plain', limit: '4kb' }));

  // Prototype-pollution, deep-JSON bomb & oversized-array defense
  app.use(createPayloadGuardMiddleware(securityShield));

  // Lightweight built-in gzip compression for API JSON payloads
  app.use((req, res, next) => {
    const accept = req.headers['accept-encoding'] || '';
    if (!accept.includes('gzip') || req.method === 'HEAD') {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = (body: unknown) => {
      const raw = Buffer.from(JSON.stringify(body));
      if (raw.length < 1024 || res.headersSent) {
        return origJson(body);
      }
      zlib.gzip(raw, (err, compressed) => {
        if (err || res.headersSent) {
          origJson(body);
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        res.end(compressed);
      });
      return res;
    };
    next();
  });

  // ---------- Public Health & Status ----------
  app.get('/api/status', (_req, res) => {
    const fb = readFirebaseConfig();
    const aiStatus = getAiGatewayStatus();
    res.json({
      geminiConfigured: aiStatus.geminiConfigured,
      openaiCompatConfigured: aiStatus.openaiCompatConfigured,
      aiProviderMode: aiStatus.providerMode,
      aiProviderLabel: aiStatus.providerLabel,
      localEngineAvailable: aiStatus.localEngineAvailable,
      googleAuthEnabled: Boolean(fb?.apiKey && fb?.oAuthClientId),
      webPushConfigured: true,
      storageMode: IS_SERVERLESS ? 'SERVERLESS_TMP_STORE' : 'SERVER_JSON_STORE',
      schemaExportAvailable: fs.existsSync(path.resolve(process.cwd(), 'database/supabase_schema.sql')),
      authMode: hasStableSessionSecret()
        ? 'STATELESS_HMAC_SHA256'
        : fb?.projectId
          ? 'STATELESS_FIREBASE_RS256'
          : 'SESSION_BEARER_MEMORY',
      version: '1.3.0',
      modelName: aiStatus.modelName,
    });
  });

  app.get('/api/schema/supabase', requireAuth, requireAdmin, (_req, res) => {
    const schemaPath = path.resolve(process.cwd(), 'database/supabase_schema.sql');
    if (!fs.existsSync(schemaPath)) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Schema file missing.' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="supabase_schema.sql"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(fs.readFileSync(schemaPath, 'utf-8'));
  });

  // ---------- Authentication ----------
  app.post('/api/auth/register', rateLimit(10, 60_000, true), (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Vui lòng điền đủ thông tin (mật khẩu ≥ 8 ký tự) và đồng ý Chính sách bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP).',
      });
      return;
    }
    try {
      const result = createUser(
        parsed.data.email,
        parsed.data.password,
        parsed.data.fullName,
        parsed.data.consentAccepted
      );
      res.status(201).json(result);
    } catch (e) {
      const code = (e as Error).message;
      if (code === 'RESERVED_ADMIN_EMAIL') {
        res.status(403).json({
          error: 'RESERVED_ADMIN_EMAIL',
          message: 'Email quản trị hệ thống chỉ cho phép đăng nhập qua Google (Gmail) đã xác thực.',
        });
        return;
      }
      if (code === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Email này đã được đăng ký.' });
        return;
      }
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Không thể tạo tài khoản.' });
    }
  });

  app.post('/api/auth/login', rateLimit(15, 60_000, true), (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Email hoặc mật khẩu không hợp lệ.' });
      return;
    }
    const clientIp = extractClientIp(req);
    const lockout = securityShield.checkAuthLockout(clientIp, parsed.data.email);
    if (lockout.locked) {
      res.setHeader('Retry-After', String(lockout.retryAfterSec));
      res.status(429).json({
        error: 'ACCOUNT_TEMPORARILY_LOCKED',
        message: 'Tài khoản tạm khóa bảo vệ do nhập sai nhiều lần. Vui lòng thử lại sau ít phút.',
      });
      return;
    }
    try {
      const result = loginUser(parsed.data.email, parsed.data.password);
      if (!result) {
        const nextLock = securityShield.recordAuthFailure(clientIp, parsed.data.email);
        if (nextLock.locked) {
          res.setHeader('Retry-After', String(nextLock.retryAfterSec));
        }
        res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không chính xác.' });
        return;
      }
      securityShield.clearAuthFailures(clientIp, parsed.data.email);
      res.json(result);
    } catch (e) {
      if ((e as Error).message === 'ACCOUNT_SUSPENDED') {
        res.status(403).json({
          error: 'ACCOUNT_SUSPENDED',
          message: 'Tài khoản này đang tạm bị khóa bởi Quản trị hệ thống.',
        });
        return;
      }
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Không thể đăng nhập.' });
    }
  });

  app.post('/api/auth/google', rateLimit(20, 60_000, true), async (req, res) => {
    const fb = readFirebaseConfig();
    if (!fb?.apiKey || !fb?.oAuthClientId) {
      res.status(503).json({
        error: 'GOOGLE_AUTH_NOT_CONFIGURED',
        message: 'Đăng nhập Google chưa được cấu hình trên máy chủ.',
      });
      return;
    }

    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Mã xác thực Google không hợp lệ.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      let verifyRes: globalThis.Response;
      try {
        verifyRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: parsed.data.idToken }),
          }
        );
      } finally {
        clearTimeout(timer);
      }

      if (!verifyRes.ok) {
        const errPayload = (await verifyRes.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        const reason = String(errPayload?.error?.message || `HTTP_${verifyRes.status}`);
        console.warn('Google token lookup rejected:', reason);
        res.status(401).json({
          error: 'INVALID_GOOGLE_TOKEN',
          message: `Phiên xác thực Google không hợp lệ hoặc đã hết hạn (${reason.slice(0, 60)}). Vui lòng thử đăng nhập lại.`,
        });
        return;
      }

      const data = (await verifyRes.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
          photoUrl?: string;
          providerUserInfo?: Array<{ providerId?: string; federatedId?: string; photoUrl?: string }>;
        }>;
      };

      const gUser = data.users?.[0];
      const googleProvider = gUser?.providerUserInfo?.find((p) => p.providerId === 'google.com');

      if (!gUser?.email || !gUser.localId || !googleProvider) {
        res.status(401).json({
          error: 'NOT_GOOGLE_ACCOUNT',
          message: 'Tài khoản này chưa được xác thực trực tiếp qua Google.',
        });
        return;
      }

      if (!gUser.emailVerified) {
        res.status(403).json({
          error: 'EMAIL_NOT_VERIFIED',
          message: 'Địa chỉ Gmail chưa được Google xác minh.',
        });
        return;
      }

      const result = loginOrCreateGoogleUser({
        email: gUser.email,
        fullName: gUser.displayName || gUser.email.split('@')[0],
        googleSub: googleProvider.federatedId || gUser.localId,
        avatarUrl: gUser.photoUrl || googleProvider.photoUrl,
        emailVerified: true,
      });

      const extraWorkspace = parsed.data.includeWorkspace
        ? { workspace: getUserWorkspace(result.user.id) }
        : {};

      if (!hasStableSessionSecret()) {
        res.json({
          ...result,
          ...extraWorkspace,
          token: parsed.data.idToken,
          authStrategy: 'firebase-rs256',
        });
        return;
      }

      res.json({
        ...result,
        ...extraWorkspace,
        authStrategy: 'hmac-tm1',
      });
    } catch (err) {
      if ((err as Error).message === 'ACCOUNT_SUSPENDED') {
        res.status(403).json({
          error: 'ACCOUNT_SUSPENDED',
          message: 'Tài khoản này đang tạm bị khóa bởi Quản trị hệ thống.',
        });
        return;
      }
      console.error('Google token verification failed:', err);
      res.status(502).json({
        error: 'GOOGLE_VERIFY_FAILED',
        message: 'Không thể xác minh phiên đăng nhập với Google lúc này. Vui lòng thử lại.',
      });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    logoutToken(extractBearer(req));
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // ---------- Protected User Workspace ----------
  app.get('/api/workspace', requireAuth, (req: AuthedRequest, res) => {
    res.json(getUserWorkspace(req.authUser!.id));
  });

  app.put('/api/birth-profile', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authUser!.consent.storeBirthData) {
      res.status(403).json({
        error: 'CONSENT_REQUIRED',
        message: 'Bạn cần bật đồng ý lưu dữ liệu sinh trong mục Cài đặt & Riêng tư (Nghị định 13/2023/NĐ-CP).',
      });
      return;
    }
    const parsed = birthProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Dữ liệu ngày giờ sinh chưa hợp lệ.' });
      return;
    }
    const saved = upsertBirthProfile(req.authUser!.id, parsed.data);
    res.json({ birthProfile: saved });
  });

  app.put('/api/assessments/big-five', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authUser!.consent.storeAssessmentData) {
      res.status(403).json({
        error: 'CONSENT_REQUIRED',
        message: 'Bạn cần bật đồng ý lưu dữ liệu khảo sát tâm lý trong mục Cài đặt & Riêng tư (Nghị định 13/2023/NĐ-CP).',
      });
      return;
    }
    const parsed = bigFiveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Điểm khảo sát Big Five chưa hợp lệ.' });
      return;
    }
    const saved = saveBigFive(req.authUser!.id, {
      ...parsed.data,
      completedAt: new Date().toISOString(),
    });
    res.json({ bigFive: saved });
  });

  app.put('/api/assessments/behavior', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authUser!.consent.storeAssessmentData) {
      res.status(403).json({
        error: 'CONSENT_REQUIRED',
        message: 'Bạn cần bật đồng ý lưu dữ liệu khảo sát hành vi trong mục Cài đặt & Riêng tư (Nghị định 13/2023/NĐ-CP).',
      });
      return;
    }
    const parsed = behaviorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Dữ liệu hành vi chưa hợp lệ.' });
      return;
    }
    const saved = saveBehavior(req.authUser!.id, {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    });
    res.json({ behavior: saved });
  });

  // ---------- Immutable Prediction Ledger ----------
  app.post('/api/predictions', requireAuth, (req: AuthedRequest, res) => {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Thông tin dự báo chưa đầy đủ hoặc sai định dạng.' });
      return;
    }
    const record = createLockedPrediction(req.authUser!.id, {
      ...parsed.data,
      modelVersion: 'ODF-Forecast-v1.0',
      epistemicClass: 'PROBABILISTIC',
    });
    res.status(201).json({ prediction: record });
  });

  app.post('/api/predictions/:id/verify', requireAuth, (req: AuthedRequest, res) => {
    const parsed = verifyOutcomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Kết quả xác minh chưa hợp lệ.' });
      return;
    }
    try {
      const updated = verifyPredictionOutcome(req.authUser!.id, String(req.params.id), parsed.data);
      res.json({ prediction: updated });
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy dự báo này.' });
        return;
      }
      if (msg === 'ALREADY_VERIFIED') {
        res.status(409).json({ error: 'ALREADY_VERIFIED', message: 'Dự báo này đã được xác minh và không thể sửa đổi.' });
        return;
      }
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Không thể lưu kết quả xác minh.' });
    }
  });

  app.put('/api/predictions/:id', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'IMMUTABLE_LEDGER',
      message: 'Dự báo đã khóa vào Sổ cái kiểm chứng không thể chỉnh sửa nội dung gốc.',
    });
  });

  app.delete('/api/predictions/:id', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'IMMUTABLE_LEDGER',
      message: 'Không được phép xóa dự báo (bao gồm cả dự báo sai) khỏi Sổ cái kiểm chứng.',
    });
  });

  // ---------- Smart Multi-Provider + Zero-Key Local Council ----------
  app.post('/api/council/analyze', requireAuth, rateLimit(15, 60_000, true), async (req: AuthedRequest, res) => {
    const parsed = councilSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Câu hỏi tối thiểu 8 ký tự.' });
      return;
    }
    const workspace = getUserWorkspace(req.authUser!.id);
    const hasExternalAiConsent = Boolean(req.authUser!.consent.aiCouncilProcessing);
    try {
      const { session, fallbackUsed, fallbackReason } = await runSmartCouncilGateway({
        userId: req.authUser!.id,
        question: parsed.data.question,
        domain: parsed.data.domain,
        language: parsed.data.language,
        contextSnapshot: {},
        enginePreference: parsed.data.enginePreference,
        hasExternalAiConsent,
        workspace,
      });
      saveCouncilSession(req.authUser!.id, session);
      res.status(201).json({ session, fallbackUsed, fallbackReason });
    } catch (err) {
      console.error('Council gateway error:', err);
      res.status(500).json({
        error: 'COUNCIL_ENGINE_ERROR',
        message: 'Không thể khởi tạo phiên phân tích Hội đồng lúc này.',
      });
    }
  });

  // ---------- AI Physiognomy Studio (Stateless, Zero Biometric Retention) ----------
  app.post('/api/physiognomy/analyze', rateLimit(8, 60_000, true), async (req: Request, res: Response) => {
    const parsed = physiognomyRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message:
          parsed.error.issues[0]?.message ||
          'Vui lòng đồng ý điều khoản xử lý ảnh tạm thời và cung cấp tối thiểu 1 ảnh khuôn mặt hợp lệ (tối đa 3 góc).',
      });
      return;
    }

    const validatedImages: Array<{
      angle: 'front' | 'left45' | 'right45';
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      cleanBase64: string;
    }> = [];

    for (const img of parsed.data.images) {
      const check = decodeAndValidatePortrait(img);
      if (!check.ok) {
        res.status(400).json({ error: check.code, message: check.message });
        return;
      }
      validatedImages.push({
        angle: img.angle,
        mimeType: check.mimeType,
        cleanBase64: check.cleanBase64,
      });
    }

    const wantsStream = (req.headers.accept || '').includes('text/event-stream');
    const lang = parsed.data.language;

    const mapError = (err: unknown): { httpStatus: number; error: string; message: string } => {
      const code = (err as { code?: string; status?: number })?.code;
      const status = (err as { status?: number })?.status;
      const rawMsg = String((err as { message?: string })?.message || '');
      if (code === 'GEMINI_API_KEY_NOT_CONFIGURED') {
        return {
          httpStatus: 503,
          error: 'GEMINI_NOT_CONFIGURED',
          message:
            lang === 'en'
              ? 'Live AI vision analysis is temporarily unavailable on this server. You can still use the guided camera framing tool and all Bát Tự, Tử Vi, Numerology, and I Ching modules.'
              : 'Dịch vụ phân tích ảnh AI tạm thời chưa sẵn sàng trên máy chủ này. Bạn vẫn có thể dùng khung căn góc camera và toàn bộ các mục Bát Tự, Tử Vi, Thần số học & Kinh Dịch.',
        };
      }
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
        return {
          httpStatus: 502,
          error: 'UPSTREAM_AUTH_ERROR',
          message:
            lang === 'en'
              ? 'The vision analysis service could not authenticate right now. Please try again later while the service configuration is updated.'
              : 'Dịch vụ phân tích ảnh AI chưa thể xác thực kết nối lúc này. Vui lòng thử lại sau khi quản trị viên kiểm tra cấu hình máy chủ.',
        };
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
        return {
          httpStatus: 429,
          error: 'QUOTA_EXCEEDED',
          message:
            lang === 'en'
              ? 'Vision service quota reached. Please try again shortly.'
              : 'Dịch vụ phân tích đang đạt giới hạn lượt gọi. Vui lòng thử lại sau ít phút.',
        };
      }
      console.error('Physiognomy analysis error:', err);
      return {
        httpStatus: 502,
        error: 'PHYSIOGNOMY_ENGINE_ERROR',
        message:
          lang === 'en'
            ? 'Could not analyze the portrait right now. Please try again with a clearer image.'
            : 'Không thể hoàn tất phân tích hình ảnh lúc này. Vui lòng thử lại với ảnh rõ nét hơn.',
      };
    };

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      let closed = false;
      res.on('close', () => {
        closed = true;
      });
      const emit = (event: string, data: unknown) => {
        if (closed) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      emit('progress', { stage: 'validating', charsReceived: 0, elapsedMs: 0 });
      try {
        const analysis = await runPhysiognomyAnalysis({
          language: lang,
          images: validatedImages,
          birthContext: parsed.data.birthContext,
          onProgress: (evt) => emit('progress', evt),
        });
        emit('result', { analysis });
      } catch (err) {
        const mapped = mapError(err);
        emit('error', { error: mapped.error, message: mapped.message });
      } finally {
        if (!closed) res.end();
      }
      return;
    }

    try {
      const analysis = await runPhysiognomyAnalysis({
        language: lang,
        images: validatedImages,
        birthContext: parsed.data.birthContext,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ analysis });
    } catch (err) {
      const mapped = mapError(err);
      res.status(mapped.httpStatus).json({ error: mapped.error, message: mapped.message });
    }
  });

  // ---------- AI Palmistry Studio (Stateless, Zero Biometric Retention) ----------
  app.post('/api/palmistry/analyze', rateLimit(8, 60_000, true), async (req: Request, res: Response) => {
    const parsed = palmistryRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message:
          parsed.error.issues[0]?.message ||
          'Vui lòng đồng ý điều khoản xử lý ảnh tạm thời và cung cấp tối thiểu 1 ảnh lòng bàn tay hợp lệ (tối đa 2 tay).',
      });
      return;
    }

    const validatedImages: Array<{
      hand: 'left' | 'right';
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      cleanBase64: string;
    }> = [];

    for (const img of parsed.data.images) {
      const check = decodeAndValidatePortrait({
        angle: img.hand,
        mimeType: img.mimeType,
        dataBase64: img.dataBase64,
      });
      if (!check.ok) {
        res.status(400).json({ error: check.code, message: check.message });
        return;
      }
      validatedImages.push({
        hand: img.hand,
        mimeType: check.mimeType,
        cleanBase64: check.cleanBase64,
      });
    }

    const wantsStream = (req.headers.accept || '').includes('text/event-stream');
    const lang = parsed.data.language;

    const mapError = (err: unknown): { httpStatus: number; error: string; message: string } => {
      const code = (err as { code?: string; status?: number })?.code;
      const status = (err as { status?: number })?.status;
      const rawMsg = String((err as { message?: string })?.message || '');
      if (code === 'GEMINI_API_KEY_NOT_CONFIGURED') {
        return {
          httpStatus: 503,
          error: 'GEMINI_NOT_CONFIGURED',
          message:
            lang === 'en'
              ? 'Live AI palmistry is unavailable on this server right now. Switching to instant on-device geometry mode keeps everything private and functional.'
              : 'Dịch vụ phân tích chỉ tay AI đám mây tạm chưa sẵn sàng trên máy chủ này. Chế độ Hình học Cục bộ trên thiết bị vẫn hoạt động tức thì và bảo mật 100%.',
        };
      }
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
        return {
          httpStatus: 502,
          error: 'UPSTREAM_AUTH_ERROR',
          message:
            lang === 'en'
              ? 'The palm analysis service could not authenticate right now. Please try on-device mode or retry later.'
              : 'Dịch vụ phân tích chỉ tay chưa thể xác thực kết nối lúc này. Bạn có thể chuyển sang chế độ Trên thiết bị hoặc thử lại sau.',
        };
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
        return {
          httpStatus: 429,
          error: 'QUOTA_EXCEEDED',
          message:
            lang === 'en'
              ? 'Analysis quota reached. Please try again shortly.'
              : 'Dịch vụ phân tích đang đạt giới hạn lượt gọi. Vui lòng thử lại sau ít phút.',
        };
      }
      console.error('Palmistry analysis error:', err);
      return {
        httpStatus: 502,
        error: 'PALMISTRY_ENGINE_ERROR',
        message:
          lang === 'en'
            ? 'Could not analyze the palm image right now. Please retry with a clearer photo.'
            : 'Không thể hoàn tất phân tích ảnh bàn tay lúc này. Vui lòng thử lại với ảnh rõ nét hơn.',
      };
    };

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      let closed = false;
      res.on('close', () => {
        closed = true;
      });
      const emit = (event: string, data: unknown) => {
        if (closed) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      emit('progress', { stage: 'validating', charsReceived: 0, elapsedMs: 0 });
      try {
        const analysis = await runPalmistryAnalysis({
          language: lang,
          dominantHand: parsed.data.dominantHand,
          images: validatedImages,
          birthContext: parsed.data.birthContext,
          onProgress: (evt) => emit('progress', evt),
        });
        emit('result', { analysis });
      } catch (err) {
        const mapped = mapError(err);
        emit('error', { error: mapped.error, message: mapped.message });
      } finally {
        if (!closed) res.end();
      }
      return;
    }

    try {
      const analysis = await runPalmistryAnalysis({
        language: lang,
        dominantHand: parsed.data.dominantHand,
        images: validatedImages,
        birthContext: parsed.data.birthContext,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ analysis });
    } catch (err) {
      const mapped = mapError(err);
      res.status(mapped.httpStatus).json({ error: mapped.error, message: mapped.message });
    }
  });

  // ---------- Privacy, Consent, Export & Delete ----------
  app.put('/api/user/consent', requireAuth, (req: AuthedRequest, res) => {
    const parsed = consentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Tùy chọn quyền riêng tư chưa hợp lệ.' });
      return;
    }
    const updated = updateUserConsent(req.authUser!.id, parsed.data);
    res.json({ user: updated });
  });

  app.get('/api/user/export', requireAuth, (req: AuthedRequest, res) => {
    const payload = exportUserData(req.authUser!.id);
    res.setHeader('Content-Disposition', 'attachment; filename="thien-menh-ai-export.json"');
    res.json(payload);
  });

  app.delete('/api/user/account', requireAuth, (req: AuthedRequest, res) => {
    deleteUserData(req.authUser!.id);
    res.json({ ok: true });
  });

  // ---------- Privacy-Safe Visit Telemetry & Real-Time Presence ----------
  app.post('/api/telemetry/visit', rateLimit(120, 60_000), async (req, res) => {
    if (isKnownCrawlerUserAgent(req.headers['user-agent'])) {
      res.status(204).end();
      return;
    }
    const parsed = visitTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR' });
      return;
    }
    const maybeUser = getUserByToken(extractBearer(req));
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.screen as ScreenId)
      ? parsed.data.screen
      : 'dashboard';
    const allowNewVisitIncrement = newVisitIpLimiter.allow(extractClientIp(req));
    const localResult = recordVisitEvent({
      sessionId: parsed.data.sessionId,
      userId: maybeUser?.id ?? null,
      screen: safeScreen,
      device: parsed.data.device,
      lang: parsed.data.lang,
      referrerHost: parsed.data.referrerHost ?? null,
      allowNewVisitIncrement,
    });
    const kvResult = await recordKvVisit({
      sessionId: parsed.data.sessionId,
      seedLifetime: localResult.stats.totalVisits,
      isScreenView: localResult.isScreenView,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ stats: kvResult?.stats ?? localResult.stats });
  });

  app.post('/api/telemetry/heartbeat', rateLimit(120, 60_000), async (req, res) => {
    if (isKnownCrawlerUserAgent(req.headers['user-agent'])) {
      res.status(204).end();
      return;
    }
    const parsed = presenceHeartbeatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR' });
      return;
    }
    const maybeUser = getUserByToken(extractBearer(req));
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.screen as ScreenId)
      ? parsed.data.screen
      : 'landing';
    const localStats = touchPresence({
      sessionId: parsed.data.sessionId,
      screen: safeScreen,
      device: parsed.data.device,
      lang: parsed.data.lang,
      userId: maybeUser?.id ?? null,
    });
    const kvStats = await touchKvPresence({ sessionId: parsed.data.sessionId });
    res.setHeader('Cache-Control', 'no-store');
    res.json(kvStats ?? localStats);
  });

  app.post('/api/telemetry/leave', rateLimit(120, 60_000), async (req, res) => {
    let rawBody: unknown = req.body;
    if (typeof rawBody === 'string') {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        res.status(204).end();
        return;
      }
    }
    const parsed = presenceLeaveSchema.safeParse(rawBody);
    if (!parsed.success) {
      res.status(204).end();
      return;
    }
    leavePresence(parsed.data.sessionId);
    await leaveKvPresence({ sessionId: parsed.data.sessionId });
    res.status(204).end();
  });

  app.get('/api/stats/live', rateLimit(180, 60_000), async (_req, res) => {
    const kvStats = await readKvLiveStats();
    res.setHeader('Cache-Control', 'no-store');
    res.json(kvStats ?? getPublicLiveStats());
  });

  // ---------- Smart Notifications & Web Push ----------
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const notifications = getUserNotifications(req.authUser!.id);
    const preferences = getUserNotificationPrefs(req.authUser!.id);
    const pushSubscribed = getUserPushSubscriptions(req.authUser!.id).length > 0;
    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
      preferences,
      pushSubscribed,
    });
  });

  app.post('/api/notifications/sync', requireAuth, rateLimit(20, 60_000), async (req: AuthedRequest, res) => {
    const clientHourRaw = Number(req.body?.localHour);
    const localHour = Number.isFinite(clientHourRaw)
      ? Math.max(0, Math.min(23, Math.floor(clientHourRaw)))
      : new Date().getHours();
    const checkedInToday =
      typeof req.body?.checkedInToday === 'boolean' ? req.body.checkedInToday : undefined;
    const currentStreakRaw = Number(req.body?.currentStreak);
    const currentStreak = Number.isFinite(currentStreakRaw)
      ? Math.max(0, Math.min(999, Math.floor(currentStreakRaw)))
      : undefined;

    const rawMirrorStatus = req.body?.decisionMirrorStatus;
    const decisionMirrorStatus: 'none' | 'locked_pending_review' | 'reviewed' | undefined =
      rawMirrorStatus === 'none' ||
      rawMirrorStatus === 'locked_pending_review' ||
      rawMirrorStatus === 'reviewed'
        ? rawMirrorStatus
        : undefined;

    const { created, notifications } = syncUserSmartNotifications(req.authUser!.id, {
      localHour,
      checkedInToday,
      currentStreak,
      decisionMirrorStatus,
    });
    const prefs = getUserNotificationPrefs(req.authUser!.id);
    const subs = getUserPushSubscriptions(req.authUser!.id);

    const canPushNow = prefs.pushEnabled && subs.length > 0 && !isWithinQuietHours(localHour, prefs);

    let pushAttempted = 0;
    let pushDelivered = 0;
    if (canPushNow && created.length > 0) {
      const topAlert = created[0];
      const isEn = req.authUser!.preferredLanguage === 'en';
      for (const sub of subs) {
        pushAttempted += 1;
        const result = await sendWebPushMessage(sub, {
          title: isEn ? topAlert.titleEn : topAlert.titleVi,
          body: isEn ? topAlert.bodyEn : topAlert.bodyVi,
          tag: topAlert.dedupeKey,
          targetScreen: topAlert.targetScreen,
        });
        if (result.ok) pushDelivered += 1;
        if (result.expired) removeExpiredPushSubscription(sub.endpoint);
      }
    }

    res.json({
      createdCount: created.length,
      pushAttempted,
      pushDelivered,
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
      preferences: prefs,
      pushSubscribed: subs.length > 0,
    });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const item = markNotificationRead(req.authUser!.id, String(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy thông báo.' });
      return;
    }
    res.json({ notification: item });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const count = markAllNotificationsRead(req.authUser!.id);
    res.json({ updated: count });
  });

  app.delete('/api/notifications/:id', requireAuth, (req: AuthedRequest, res) => {
    const ok = dismissNotification(req.authUser!.id, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy thông báo.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/notifications/preferences', requireAuth, (req: AuthedRequest, res) => {
    res.json({ preferences: getUserNotificationPrefs(req.authUser!.id) });
  });

  app.put('/api/notifications/preferences', requireAuth, (req: AuthedRequest, res) => {
    const parsed = notificationPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Cài đặt thông báo không hợp lệ.' });
      return;
    }
    const saved = saveUserNotificationPrefs(req.authUser!.id, parsed.data);
    res.json({ preferences: saved });
  });

  app.get('/api/push/public-key', (_req, res) => {
    res.json(getVapidPublicInfo());
  });

  app.post('/api/push/subscribe', requireAuth, rateLimit(15, 60_000), (req: AuthedRequest, res) => {
    const parsed = pushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Đăng ký thông báo đẩy không hợp lệ.' });
      return;
    }
    try {
      upsertPushSubscription(
        req.authUser!.id,
        parsed.data,
        String(req.headers['user-agent'] || '')
      );
      res.status(201).json({ ok: true });
    } catch (e) {
      if ((e as Error).message === 'INVALID_PUSH_ENDPOINT') {
        res.status(400).json({ error: 'INVALID_ENDPOINT', message: 'Endpoint thông báo đẩy không an toàn.' });
        return;
      }
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Không thể đăng ký thông báo đẩy.' });
    }
  });

  app.delete('/api/push/unsubscribe', requireAuth, (req: AuthedRequest, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : undefined;
    removePushSubscription(req.authUser!.id, endpoint);
    res.json({ ok: true });
  });

  app.post('/api/push/test', requireAuth, rateLimit(6, 60_000), async (req: AuthedRequest, res) => {
    const subs = getUserPushSubscriptions(req.authUser!.id);
    if (subs.length === 0) {
      res.status(400).json({
        error: 'NO_PUSH_SUBSCRIPTION',
        message: 'Thiết bị này chưa bật quyền thông báo đẩy.',
      });
      return;
    }
    let delivered = 0;
    let lastError: string | undefined;
    for (const sub of subs) {
      const result = await sendWebPushMessage(sub, {
        title: 'Thiên Mệnh AI · Thử nghiệm thành công',
        body: 'Thông báo đẩy thông minh cá nhân hóa đã sẵn sàng hoạt động trên thiết bị này.',
        tag: 'tm-push-test',
        targetScreen: 'dashboard',
      });
      if (result.ok) delivered += 1;
      else {
        lastError = result.error;
        if (result.expired) removeExpiredPushSubscription(sub.endpoint);
      }
    }
    res.json({ delivered, total: subs.length, lastError });
  });

  // ---------- System Administration (Strictly prof.toan@gmail.com) ----------
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const vapid = getVapidPublicInfo();
    const aiStatus = getAiGatewayStatus();
    res.json(getAdminOverview(vapid.mode, aiStatus.geminiConfigured || aiStatus.openaiCompatConfigured));
  });

  app.get('/api/admin/security', requireAuth, requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(securityShield.getSnapshot());
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q : '';
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    res.json({ users: listAdminUsers(search, filter) });
  });

  app.patch('/api/admin/users/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const parsed = adminUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Trạng thái không hợp lệ.' });
      return;
    }
    try {
      const updated = setAdminUserStatus(req.authUser!.id, String(req.params.id), parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy người dùng.' });
        return;
      }
      res.json({ user: updated });
    } catch (e) {
      if ((e as Error).message === 'CANNOT_SUSPEND_ADMIN') {
        res.status(403).json({
          error: 'CANNOT_SUSPEND_ADMIN',
          message: 'Không thể tạm khóa tài khoản Quản trị hệ thống gốc.',
        });
        return;
      }
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Không thể cập nhật trạng thái tài khoản.' });
    }
  });

  app.get('/api/admin/audit', requireAuth, requireAdmin, (req, res) => {
    const limit = Number(req.query.limit || 100);
    res.json({ logs: getAdminAuditLogs(Number.isFinite(limit) ? limit : 100) });
  });

  app.get('/api/admin/export-csv', requireAuth, requireAdmin, (_req, res) => {
    const rows = listAdminUsers('', 'all');
    const header = [
      'email',
      'fullName',
      'role',
      'status',
      'authProvider',
      'emailVerified',
      'hasBirthProfile',
      'predictionCount',
      'verifiedCount',
      'councilCount',
      'pushSubscribed',
      'visitCount',
      'createdAt',
      'lastActiveAt',
    ];
    const lines = [
      header.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        [
          r.email,
          r.fullName,
          r.role,
          r.status,
          r.authProvider,
          r.emailVerified,
          r.hasBirthProfile,
          r.predictionCount,
          r.verifiedCount,
          r.councilCount,
          r.pushSubscribed,
          r.visitCount,
          r.createdAt,
          r.lastActiveAt ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="thien-menh-users-report.csv"');
    res.send('\uFEFF' + lines.join('\r\n'));
  });

  app.post('/api/admin/notifications/send', requireAuth, requireAdmin, rateLimit(20, 60_000), async (req: AuthedRequest, res) => {
    const parsed = adminBroadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Nội dung thông báo chưa đầy đủ.' });
      return;
    }
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.targetScreen as ScreenId)
      ? (parsed.data.targetScreen as ScreenId)
      : 'dashboard';

    const { count, pushTargets } = createAdminBroadcast({
      adminId: req.authUser!.id,
      audience: parsed.data.audience,
      targetUserId: parsed.data.targetUserId,
      titleVi: parsed.data.titleVi,
      bodyVi: parsed.data.bodyVi,
      titleEn: parsed.data.titleEn,
      bodyEn: parsed.data.bodyEn,
      targetScreen: safeScreen,
      priority: parsed.data.priority,
    });

    let pushDelivered = 0;
    for (const target of pushTargets) {
      const result = await sendWebPushMessage(target.subscription, {
        title: target.title,
        body: target.body,
        tag: target.tag,
        targetScreen: target.targetScreen,
      });
      if (result.ok) pushDelivered += 1;
      if (result.expired) removeExpiredPushSubscription(target.subscription.endpoint);
    }

    res.status(201).json({
      inAppSent: count,
      pushTargets: pushTargets.length,
      pushDelivered,
    });
  });

  // ---------- SEO IndexNow (Strictly System Admin) ----------
  app.get('/api/seo/indexnow-status', requireAuth, requireAdmin, (_req, res) => {
    const cfg = resolveIndexNowConfig();
    res.json({
      configured: true,
      host: cfg.host,
      keyLocation: cfg.keyLocation,
      urlCount: CORE_INDEXNOW_URLS.length,
    });
  });

  app.post('/api/seo/indexnow', requireAuth, requireAdmin, rateLimit(6, 60_000), async (req, res) => {
    const parsed = indexNowSubmitSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Danh sách URL gửi tới IndexNow chưa hợp lệ.',
      });
      return;
    }
    const result = await submitIndexNow(parsed.data.urls);
    res.status(result.ok ? 200 : 502).json(result);
  });

  // ---------- Public Read-Only MCP Server (Model Context Protocol JSON-RPC 2.0) ----------
  const setMcpCors = (res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id');
  };

  app.options('/api/mcp', (_req, res) => {
    setMcpCors(res);
    res.status(204).end();
  });

  app.get('/.well-known/mcp.json', (_req, res) => {
    setMcpCors(res);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({
      schema_version: MCP_PROTOCOL_VERSION,
      name: MCP_SERVER_INFO.name,
      display_name: MCP_SERVER_INFO.title,
      description:
        'Public read-only MCP server providing deterministic Daily Cosmic Pulse, Four Pillars (Bát Tự), Pythagorean Numerology, and ODF module discovery founded by Giáo Sư – Prof.TOAN.',
      author: MCP_SERVER_INFO.founder,
      homepage: MCP_SERVER_INFO.websiteUrl,
      documentation: 'https://thienmenhai.vercel.app/llms-full.txt',
      transport: {
        type: 'streamable-http',
        endpoint: 'https://thienmenhai.vercel.app/api/mcp',
        methods: ['POST', 'GET'],
      },
      authentication: { type: 'none', note: 'Stateless, deterministic, read-only public tools.' },
      capabilities: { tools: true, resources: true, prompts: true },
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    });
  });

  app.get('/api/mcp', (_req, res) => {
    setMcpCors(res);
    res.json({
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverInfo: MCP_SERVER_INFO,
      readOnly: true,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      resources: MCP_RESOURCES.map((r) => ({ uri: r.uri, name: r.name })),
      manifest: '/.well-known/mcp.json',
      docs: '/llms-full.txt',
    });
  });

  app.post('/api/mcp', rateLimit(60, 60_000, true), (req, res) => {
    setMcpCors(res);
    const body = req.body;
    if (Array.isArray(body)) {
      if (body.length === 0 || body.length > 20) {
        res.status(400).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: 'Batch size must be between 1 and 20.' },
        });
        return;
      }
      const replies = body.map((item) => handleMcpRequest(item)).filter((r) => r !== null);
      if (replies.length === 0) {
        res.status(202).end();
        return;
      }
      res.json(replies);
      return;
    }

    const reply = handleMcpRequest(body);
    if (reply === null) {
      res.status(202).end();
      return;
    }
    res.json(reply);
  });

  // Safe JSON error handler (avoids exposing HTML stack traces on malformed bodies)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'INVALID_JSON', message: 'Dữ liệu gửi lên không đúng định dạng JSON.' });
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'PAYLOAD_TOO_LARGE', message: 'Dung lượng dữ liệu gửi lên vượt quá giới hạn.' });
      return;
    }
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Đã xảy ra lỗi máy chủ.' });
    }
  });

  return app;
}
