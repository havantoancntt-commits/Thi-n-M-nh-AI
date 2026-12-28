/**
 * Production-grade Application-Layer Security Shield for Thiên Mệnh AI.
 * Provides:
 * - Privacy-safe SHA-256 hashed IP bucketing & temporary auto-jail for repeat attackers.
 * - Exploit probe / scanner path blocking (env, git, wp-admin, SQL/PHP dumps, traversal).
 * - Global & per-route sliding-window rate limiting with standard RateLimit-* / Retry-After headers.
 * - Optional distributed Upstash Redis / Vercel KV rate limiting when configured.
 * - Prototype-pollution, deep-JSON bomb, null-byte & oversized-array payload defense.
 * - Per-account brute-force progressive lockout (hashed email + IP).
 * - HMAC-SHA256 origin proof header signing and real-time anonymized admin telemetry.
 */

import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getPersistentKvConfig } from './persistentCounter';

export const MAX_JSON_DEPTH = 12;
export const MAX_ARRAY_LENGTH = 200;
export const MAX_BUCKETS = 10_000;
export const MAX_SECURITY_EVENTS = 80;

const JAIL_STRIKE_THRESHOLD = 5;
const JAIL_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const STRIKE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const AUTH_FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const AUTH_LOCKOUT_SHORT_MS = 5 * 60 * 1000; // 5 min after 5 failures
const AUTH_LOCKOUT_LONG_MS = 15 * 60 * 1000; // 15 min after 8 failures

const PROBE_PATH_REGEX =
  /(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git|\.svn|\.hg|\.aws|\.htaccess|\.htpasswd|wp-admin|wp-login\.php|wp-content|wp-includes|xmlrpc\.php|phpmyadmin|pma|adminer|cgi-bin|server-status|server-info|actuator|composer\.(?:json|lock)|package-lock\.json|web\.config|id_rsa|config\.php)(?:$|\/|\?)|\.(?:php|asp|aspx|jsp|sql|bak|swp|old|tar\.gz|zip|ini)$/i;

const TRAVERSAL_REGEX = /(?:\.\.[\\/]|%2e%2e|%252e%252e|\\x00|%00|\0)/i;

const SUSPICIOUS_QUERY_REGEX =
  /(?:<script\b|javascript:|vbscript:|onerror\s*=|onload\s*=|\bunion\s+select\b|\bdrop\s+table\b|\binformation_schema\b|\bsleep\s*\(|\bbenchmark\s*\(|\bexec\s*\()/i;

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type SecurityEventKind =
  | 'PROBE_BLOCKED'
  | 'RATE_LIMITED'
  | 'IP_JAILED'
  | 'BRUTE_FORCE_LOCKED'
  | 'PAYLOAD_REJECTED'
  | 'QUERY_BLOCKED';

export interface SecurityEvent {
  id: string;
  kind: SecurityEventKind;
  actorHash: string;
  target: string;
  timestamp: string;
}

export interface ShieldSnapshot {
  status: 'active';
  distributedRateLimit: boolean;
  blockedProbes: number;
  rateLimitedCount: number;
  bruteForceLockouts: number;
  payloadRejections: number;
  queryBlocks: number;
  activeJailedClients: number;
  recentEvents: SecurityEvent[];
  uptimeSince: string;
}

function hashActor(raw: string): string {
  return crypto
    .createHash('sha256')
    .update(`tm-shield-v1:${raw.slice(0, 200)}`)
    .digest('hex')
    .slice(0, 14);
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function isExploitProbePath(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let decoded = rawUrl;
  try {
    decoded = decodeURIComponent(rawUrl);
  } catch {
    // Malformed percent encoding in probe URLs
    if (/%[0-9a-f]{0,1}$/i.test(rawUrl)) return true;
  }
  const pathOnly = decoded.split('?')[0] || '';
  if (TRAVERSAL_REGEX.test(rawUrl) || TRAVERSAL_REGEX.test(decoded)) {
    return true;
  }
  // Never block legitimate public verification / SEO assets
  if (
    /^\/(?:robots\.txt|sitemap\.xml|llms(?:-full)?\.txt|ai\.txt|google[a-f0-9]+\.html|[a-f0-9]{32}\.txt|\.well-known\/mcp\.json)$/i.test(
      pathOnly
    )
  ) {
    return false;
  }
  return PROBE_PATH_REGEX.test(pathOnly);
}

export function hasSuspiciousQuery(rawUrl: string): boolean {
  const qIdx = rawUrl.indexOf('?');
  if (qIdx === -1) return false;
  const rawQuery = rawUrl.slice(qIdx + 1);
  if (rawQuery.length > 2048) return true;
  let decoded = rawQuery;
  try {
    decoded = decodeURIComponent(rawQuery);
  } catch {
    return true;
  }
  return TRAVERSAL_REGEX.test(rawQuery) || SUSPICIOUS_QUERY_REGEX.test(decoded);
}

export function validateSafePayload(
  value: unknown,
  maxDepth = MAX_JSON_DEPTH,
  maxArrayLength = MAX_ARRAY_LENGTH
): { ok: true } | { ok: false; reason: string } {
  const visit = (node: unknown, depth: number): string | null => {
    if (depth > maxDepth) return 'MAX_DEPTH_EXCEEDED';
    if (node === null || node === undefined || typeof node !== 'object') return null;

    if (Array.isArray(node)) {
      if (node.length > maxArrayLength) return 'MAX_ARRAY_LENGTH_EXCEEDED';
      for (let i = 0; i < node.length; i += 1) {
        const err = visit(node[i], depth + 1);
        if (err) return err;
      }
      return null;
    }

    const keys = Object.keys(node as Record<string, unknown>);
    if (keys.length > 100) return 'TOO_MANY_KEYS';
    for (const key of keys) {
      if (DANGEROUS_KEYS.has(key)) return 'FORBIDDEN_KEY';
      if (key.length > 120) return 'KEY_TOO_LONG';
      const err = visit((node as Record<string, unknown>)[key], depth + 1);
      if (err) return err;
    }
    return null;
  };

  const err = visit(value, 0);
  if (err) return { ok: false, reason: err };
  return { ok: true };
}

export function computeOriginProof(params: {
  method: string;
  path: string;
  timestampMs: number;
  secretKey: Buffer;
}): string {
  const tsSec = Math.floor(params.timestampMs / 1000);
  const sig = crypto
    .createHmac('sha256', params.secretKey)
    .update(`tm-origin-v1:${params.method.toUpperCase()}:${params.path.slice(0, 120)}:${tsSec}`)
    .digest('base64url')
    .slice(0, 22);
  return `v1.${tsSec}.${sig}`;
}

export interface RateCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

interface AuthFailureState {
  count: number;
  firstAtMs: number;
  lockedUntilMs: number;
}

interface StrikeState {
  count: number;
  firstAtMs: number;
}

export class SecurityShield {
  private rateBuckets = new Map<string, number[]>();
  private strikes = new Map<string, StrikeState>();
  private jailedUntil = new Map<string, number>();
  private authFailures = new Map<string, AuthFailureState>();
  private recentEvents: SecurityEvent[] = [];

  private blockedProbes = 0;
  private rateLimitedCount = 0;
  private bruteForceLockouts = 0;
  private payloadRejections = 0;
  private queryBlocks = 0;
  private readonly startedAtIso = new Date().toISOString();

  private recordEvent(kind: SecurityEventKind, actorHash: string, target: string, nowMs: number): void {
    this.recentEvents.unshift({
      id: crypto.randomUUID(),
      kind,
      actorHash,
      target: target.slice(0, 96),
      timestamp: new Date(nowMs).toISOString(),
    });
    if (this.recentEvents.length > MAX_SECURITY_EVENTS) {
      this.recentEvents.length = MAX_SECURITY_EVENTS;
    }
  }

  private pruneMaps(nowMs: number): void {
    for (const [k, until] of this.jailedUntil.entries()) {
      if (until <= nowMs) this.jailedUntil.delete(k);
    }
    for (const [k, st] of this.strikes.entries()) {
      if (nowMs - st.firstAtMs > STRIKE_WINDOW_MS) this.strikes.delete(k);
    }
    for (const [k, st] of this.authFailures.entries()) {
      if (st.lockedUntilMs <= nowMs && nowMs - st.firstAtMs > AUTH_FAILURE_WINDOW_MS) {
        this.authFailures.delete(k);
      }
    }
    if (this.rateBuckets.size > MAX_BUCKETS) {
      const dropCount = this.rateBuckets.size - Math.floor(MAX_BUCKETS * 0.75);
      let dropped = 0;
      for (const k of this.rateBuckets.keys()) {
        this.rateBuckets.delete(k);
        dropped += 1;
        if (dropped >= dropCount) break;
      }
    }
  }

  isJailed(rawIp: string, nowMs: number = Date.now()): { jailed: boolean; retryAfterSec: number } {
    const actorHash = hashActor(rawIp);
    const until = this.jailedUntil.get(actorHash);
    if (!until || until <= nowMs) {
      if (until) this.jailedUntil.delete(actorHash);
      return { jailed: false, retryAfterSec: 0 };
    }
    return { jailed: true, retryAfterSec: Math.max(1, Math.ceil((until - nowMs) / 1000)) };
  }

  addStrike(rawIp: string, kind: SecurityEventKind, target: string, weight = 1, nowMs: number = Date.now()): boolean {
    const actorHash = hashActor(rawIp);
    if (kind === 'PROBE_BLOCKED') this.blockedProbes += 1;
    else if (kind === 'RATE_LIMITED') this.rateLimitedCount += 1;
    else if (kind === 'PAYLOAD_REJECTED') this.payloadRejections += 1;
    else if (kind === 'QUERY_BLOCKED') this.queryBlocks += 1;

    this.recordEvent(kind, actorHash, target, nowMs);

    const prev = this.strikes.get(actorHash);
    const current: StrikeState =
      !prev || nowMs - prev.firstAtMs > STRIKE_WINDOW_MS
        ? { count: weight, firstAtMs: nowMs }
        : { count: prev.count + weight, firstAtMs: prev.firstAtMs };

    this.strikes.set(actorHash, current);
    this.pruneMaps(nowMs);

    if (current.count >= JAIL_STRIKE_THRESHOLD) {
      this.jailedUntil.set(actorHash, nowMs + JAIL_DURATION_MS);
      this.strikes.delete(actorHash);
      this.recordEvent('IP_JAILED', actorHash, target, nowMs);
      return true;
    }
    return false;
  }

  checkRateLimit(
    bucketKey: string,
    maxHits: number,
    windowMs: number,
    nowMs: number = Date.now()
  ): RateCheckResult {
    const existing = this.rateBuckets.get(bucketKey);
    const fresh = existing ? existing.filter((t) => nowMs - t < windowMs) : [];
    const oldest = fresh[0] ?? nowMs;
    const resetAtMs = oldest + windowMs;

    if (fresh.length >= maxHits) {
      this.rateBuckets.set(bucketKey, fresh);
      return {
        allowed: false,
        limit: maxHits,
        remaining: 0,
        resetAtMs,
        retryAfterSec: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
      };
    }

    fresh.push(nowMs);
    this.rateBuckets.set(bucketKey, fresh);
    if (this.rateBuckets.size > MAX_BUCKETS) {
      this.pruneMaps(nowMs);
    }

    return {
      allowed: true,
      limit: maxHits,
      remaining: Math.max(0, maxHits - fresh.length),
      resetAtMs,
      retryAfterSec: 0,
    };
  }

  checkAuthLockout(
    rawIp: string,
    email: string,
    nowMs: number = Date.now()
  ): { locked: boolean; retryAfterSec: number } {
    const key = hashActor(`auth:${rawIp}:${email.trim().toLowerCase()}`);
    const st = this.authFailures.get(key);
    if (!st || st.lockedUntilMs <= nowMs) {
      return { locked: false, retryAfterSec: 0 };
    }
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((st.lockedUntilMs - nowMs) / 1000)),
    };
  }

  recordAuthFailure(rawIp: string, email: string, nowMs: number = Date.now()): { locked: boolean; retryAfterSec: number } {
    const key = hashActor(`auth:${rawIp}:${email.trim().toLowerCase()}`);
    const prev = this.authFailures.get(key);
    const nextCount =
      !prev || nowMs - prev.firstAtMs > AUTH_FAILURE_WINDOW_MS ? 1 : prev.count + 1;
    const firstAtMs =
      !prev || nowMs - prev.firstAtMs > AUTH_FAILURE_WINDOW_MS ? nowMs : prev.firstAtMs;

    let lockedUntilMs = prev && prev.lockedUntilMs > nowMs ? prev.lockedUntilMs : 0;
    if (nextCount >= 8) {
      lockedUntilMs = nowMs + AUTH_LOCKOUT_LONG_MS;
      this.bruteForceLockouts += 1;
      this.recordEvent('BRUTE_FORCE_LOCKED', key, '/api/auth/login', nowMs);
    } else if (nextCount >= 5) {
      lockedUntilMs = nowMs + AUTH_LOCKOUT_SHORT_MS;
      this.bruteForceLockouts += 1;
      this.recordEvent('BRUTE_FORCE_LOCKED', key, '/api/auth/login', nowMs);
    }

    this.authFailures.set(key, { count: nextCount, firstAtMs, lockedUntilMs });
    this.pruneMaps(nowMs);

    if (lockedUntilMs > nowMs) {
      return { locked: true, retryAfterSec: Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)) };
    }
    return { locked: false, retryAfterSec: 0 };
  }

  clearAuthFailures(rawIp: string, email: string): void {
    const key = hashActor(`auth:${rawIp}:${email.trim().toLowerCase()}`);
    this.authFailures.delete(key);
  }

  getSnapshot(nowMs: number = Date.now()): ShieldSnapshot {
    this.pruneMaps(nowMs);
    return {
      status: 'active',
      distributedRateLimit: Boolean(getPersistentKvConfig()),
      blockedProbes: this.blockedProbes,
      rateLimitedCount: this.rateLimitedCount,
      bruteForceLockouts: this.bruteForceLockouts,
      payloadRejections: this.payloadRejections,
      queryBlocks: this.queryBlocks,
      activeJailedClients: this.jailedUntil.size,
      recentEvents: this.recentEvents.slice(0, 20),
      uptimeSince: this.startedAtIso,
    };
  }
}

/**
 * Optional distributed rate limiter backed by Upstash Redis / Vercel KV REST API.
 * Silently returns null if unconfigured or unreachable so caller falls back to local sliding window.
 */
export async function checkDistributedKvRateLimit(params: {
  key: string;
  limit: number;
  windowSec: number;
  fetchFn?: typeof fetch;
}): Promise<boolean | null> {
  const cfg = getPersistentKvConfig();
  if (!cfg) return null;
  const fetchFn = params.fetchFn ?? fetch;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const redisKey = `tm:rl:${params.key}`;
    const res = await fetchFn(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, params.windowSec, 'NX'],
      ]),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: unknown }[];
    if (!Array.isArray(data)) return null;
    const count = Number(data[0]?.result);
    if (!Number.isFinite(count)) return null;
    return count <= params.limit;
  } catch {
    return null;
  }
}

export function createShieldMiddleware(shield: SecurityShield) {
  return (req: Request, res: Response, next: NextFunction) => {
    const rawIp = extractClientIp(req);
    const rawUrl = req.originalUrl || req.url || '/';

    // 1. Check active temporary jail for repeat attackers
    const jail = shield.isJailed(rawIp);
    if (jail.jailed) {
      res.setHeader('Retry-After', String(jail.retryAfterSec));
      res.status(429).json({
        error: 'TEMPORARILY_BLOCKED',
        message: 'Địa chỉ truy cập tạm thời bị hạn chế do phát hiện lưu lượng bất thường.',
      });
      return;
    }

    // 2. Block exploit probes & directory traversal immediately
    if (isExploitProbePath(rawUrl)) {
      shield.addStrike(rawIp, 'PROBE_BLOCKED', rawUrl.split('?')[0] || '/', 2);
      res.status(403).json({
        error: 'FORBIDDEN_REQUEST',
        message: 'Yêu cầu bị từ chối bởi hệ thống bảo vệ.',
      });
      return;
    }

    // 3. Block suspicious SQLi / XSS / null-byte query payloads
    if (hasSuspiciousQuery(rawUrl)) {
      shield.addStrike(rawIp, 'QUERY_BLOCKED', req.path || '/', 2);
      res.status(400).json({
        error: 'INVALID_QUERY',
        message: 'Tham số truy vấn không hợp lệ.',
      });
      return;
    }

    // 4. Global burst anti-DDoS shield for API routes (skip static Vite assets in dev)
    if (rawUrl.startsWith('/api/')) {
      const actor = hashActor(rawIp);
      const check = shield.checkRateLimit(`global:${actor}`, 240, 60_000);
      res.setHeader('RateLimit-Limit', String(check.limit));
      res.setHeader('RateLimit-Remaining', String(check.remaining));
      res.setHeader('RateLimit-Reset', String(Math.ceil(check.resetAtMs / 1000)));
      if (!check.allowed) {
        shield.addStrike(rawIp, 'RATE_LIMITED', req.path || '/api/', 1);
        res.setHeader('Retry-After', String(check.retryAfterSec));
        res.status(429).json({
          error: 'RATE_LIMITED',
          message: 'Lưu lượng vượt giới hạn an toàn. Vui lòng thử lại sau ít phút.',
        });
        return;
      }
    }

    next();
  };
}

export function createPayloadGuardMiddleware(shield: SecurityShield) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      const check = validateSafePayload(req.body);
      if (!check.ok) {
        const rawIp = extractClientIp(req);
        shield.addStrike(rawIp, 'PAYLOAD_REJECTED', `${req.path}:${check.reason}`, 2);
        res.status(400).json({
          error: 'INVALID_PAYLOAD',
          message: 'Dữ liệu gửi lên không đúng cấu trúc an toàn.',
        });
        return;
      }
    }
    next();
  };
}

export function createRouteRateLimit(
  shield: SecurityShield,
  maxHits: number,
  windowMs: number,
  opts?: { distributed?: boolean }
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const rawIp = extractClientIp(req);
    const routePattern = req.route?.path ? String(req.route.path) : req.path;
    const key = `${hashActor(rawIp)}:${req.method}:${req.baseUrl}${routePattern}`;
    const check = shield.checkRateLimit(key, maxHits, windowMs);

    res.setHeader('RateLimit-Limit', String(check.limit));
    res.setHeader('RateLimit-Remaining', String(check.remaining));
    res.setHeader('RateLimit-Reset', String(Math.ceil(check.resetAtMs / 1000)));

    if (!check.allowed) {
      shield.addStrike(rawIp, 'RATE_LIMITED', `${req.method} ${req.path}`, 1);
      res.setHeader('Retry-After', String(check.retryAfterSec));
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
      });
      return;
    }

    if (opts?.distributed) {
      const kvAllowed = await checkDistributedKvRateLimit({
        key,
        limit: maxHits,
        windowSec: Math.max(10, Math.ceil(windowMs / 1000)),
      });
      if (kvAllowed === false) {
        shield.addStrike(rawIp, 'RATE_LIMITED', `${req.method} ${req.path}`, 1);
        res.setHeader('Retry-After', String(Math.max(5, Math.ceil(windowMs / 2000))));
        res.status(429).json({
          error: 'RATE_LIMITED',
          message: 'Quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
        });
        return;
      }
    }

    next();
  };
}
