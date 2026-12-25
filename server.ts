/**
 * Express Full-Stack Entry Point for Thiên Mệnh AI – Omni Destiny Intelligence.
 * Serves /api/* backend endpoints securely and mounts Vite middlewares in development
 * or static dist/ assets in production. Port 3000.
 */

import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  createLockedPrediction,
  createUser,
  deleteUserData,
  exportUserData,
  getUserByToken,
  getUserWorkspace,
  loginOrCreateGoogleUser,
  loginUser,
  logoutToken,
  saveBehavior,
  saveBigFive,
  saveCouncilSession,
  updateUserConsent,
  upsertBirthProfile,
  verifyPredictionOutcome,
} from './server/db';
import { COUNCIL_MODEL, isGeminiConfigured, runLiveGeminiCouncil } from './server/geminiCouncil';
import type { UserAccount } from './src/lib/types';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Security headers (never set X-Frame-Options because AI Studio runs inside preview iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxHits: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
      });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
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

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const user = getUserByToken(token);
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
}

// ---------- Validation schemas ----------
const registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
});

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
});

const googleAuthSchema = z.object({
  idToken: z.string().min(20).max(4096),
});

function readFirebaseConfig(): { apiKey?: string; projectId?: string; oAuthClientId?: string } | null {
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

const birthProfileSchema = z.object({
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
});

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
  targetDueDate: z.string().min(8).max(32),
  evidenceSnapshot: z.string().min(3).max(800),
  assumptions: z.array(z.string().max(240)).max(10),
  uncertaintyFactors: z.array(z.string().max(240)).max(10),
  verificationMethod: z.string().min(3).max(240),
  scenarios: z.array(scenarioSchema).min(3).max(3),
});

const verifyOutcomeSchema = z.object({
  status: z.enum(['SUCCEEDED', 'FAILED', 'INSUFFICIENT_DATA']),
  observedResult: z.string().min(3).max(600),
  verificationMethod: z.string().min(2).max(200),
  verifierNote: z.string().max(500).default(''),
});

const councilSchema = z.object({
  question: z.string().min(8).max(800),
  domain: z.string().min(2).max(120),
  language: z.enum(['vi', 'en']).default('vi'),
  contextSnapshot: z.record(z.string(), z.unknown()).default({}),
});

const consentSchema = z.object({
  storeBirthData: z.boolean(),
  storeAssessmentData: z.boolean(),
  personalIntelligenceMemory: z.boolean(),
  aiCouncilProcessing: z.boolean(),
});

// ---------- Public Health & Status ----------
app.get('/api/status', (_req, res) => {
  const fb = readFirebaseConfig();
  res.json({
    geminiConfigured: isGeminiConfigured(),
    googleAuthEnabled: Boolean(fb?.apiKey && fb?.oAuthClientId),
    storageMode: 'SERVER_JSON_STORE',
    schemaExportAvailable: fs.existsSync(path.resolve(process.cwd(), 'database/supabase_schema.sql')),
    authMode: 'SESSION_BEARER_MEMORY',
    version: '1.0.0',
    modelName: COUNCIL_MODEL,
  });
});

app.get('/api/schema/supabase', (_req, res) => {
  const schemaPath = path.resolve(process.cwd(), 'database/supabase_schema.sql');
  if (!fs.existsSync(schemaPath)) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Schema file missing.' });
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(fs.readFileSync(schemaPath, 'utf-8'));
});

// ---------- Authentication ----------
app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Thông tin đăng ký chưa hợp lệ (mật khẩu tối thiểu 8 ký tự).' });
    return;
  }
  try {
    const result = createUser(parsed.data.email, parsed.data.password, parsed.data.fullName);
    res.status(201).json(result);
  } catch (e) {
    if ((e as Error).message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Email này đã được đăng ký.' });
      return;
    }
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Không thể tạo tài khoản.' });
  }
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Email hoặc mật khẩu không hợp lệ.' });
    return;
  }
  const result = loginUser(parsed.data.email, parsed.data.password);
  if (!result) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không chính xác.' });
    return;
  }
  res.json(result);
});

app.post('/api/auth/google', rateLimit(20, 60_000), async (req, res) => {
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
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: parsed.data.idToken }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({
        error: 'INVALID_GOOGLE_TOKEN',
        message: 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn.',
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

    res.json(result);
  } catch (err) {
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
  const parsed = birthProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Dữ liệu ngày giờ sinh chưa hợp lệ.' });
    return;
  }
  const saved = upsertBirthProfile(req.authUser!.id, parsed.data);
  res.json({ birthProfile: saved });
});

app.put('/api/assessments/big-five', requireAuth, (req: AuthedRequest, res) => {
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

// Explicitly block mutation/deletion of locked predictions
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

// ---------- Live Gemini Multi-Agent Council ----------
app.post('/api/council/analyze', requireAuth, rateLimit(8, 60_000), async (req: AuthedRequest, res) => {
  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'Biến môi trường GEMINI_API_KEY chưa được cấu hình trên máy chủ. Hãy thêm khóa trong Settings > Secrets.',
    });
    return;
  }
  const parsed = councilSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Câu hỏi tối thiểu 8 ký tự.' });
    return;
  }
  try {
    const session = await runLiveGeminiCouncil({
      userId: req.authUser!.id,
      ...parsed.data,
    });
    saveCouncilSession(req.authUser!.id, session);
    res.status(201).json({ session });
  } catch (err) {
    console.error('Gemini Council error:', err);
    res.status(502).json({
      error: 'UPSTREAM_AI_ERROR',
      message: 'Không thể nhận phản hồi hợp lệ từ dịch vụ Gemini lúc này. Vui lòng thử lại hoặc kiểm tra GEMINI_API_KEY.',
    });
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

// ---------- Frontend Serving ----------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Thiên Mệnh AI server running on http://localhost:${PORT} (Gemini configured: ${isGeminiConfigured()})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
