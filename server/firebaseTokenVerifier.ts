/**
 * Zero-dependency Firebase Auth RS256 ID Token verifier using Google's official
 * public X.509 certificates (`securetoken@system.gserviceaccount.com`).
 * Enables 100% stateless verification across Vercel Serverless instances even
 * when no shared SESSION_SECRET environment variable is configured.
 */

import crypto from 'crypto';

const GOOGLE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_MAX_AGE_MS = 60 * 60 * 1000;
const MIN_REFRESH_COOLDOWN_MS = 5_000;
const CLOCK_SKEW_SEC = 300;

export interface VerifiedFirebaseGoogleClaims {
  uid: string;
  email: string;
  emailVerified: true;
  fullName: string;
  avatarUrl?: string;
  googleSub: string;
  expMs: number;
  iatMs: number;
}

export interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
  lastFetchMs: number;
}

export type CertFetcher = () => Promise<{ certs: Record<string, string>; maxAgeMs: number }>;

const defaultCache: CertCache = {
  certs: {},
  expiresAtMs: 0,
  lastFetchMs: 0,
};

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_MAX_AGE_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_MAX_AGE_MS;
  const sec = Number(match[1]);
  if (!Number.isFinite(sec) || sec <= 0) return DEFAULT_MAX_AGE_MS;
  return Math.min(Math.max(sec, 60), 24 * 3600) * 1000;
}

async function fetchGooglePublicCerts(): Promise<{ certs: Record<string, string>; maxAgeMs: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(GOOGLE_CERT_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`GOOGLE_CERT_HTTP_${res.status}`);
    }
    const certs = (await res.json()) as Record<string, string>;
    if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
      throw new Error('GOOGLE_CERT_EMPTY');
    }
    return {
      certs,
      maxAgeMs: parseMaxAgeMs(res.headers.get('cache-control')),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function getCertForKid(
  kid: string,
  cache: CertCache,
  fetcher: CertFetcher,
  nowMs: number
): Promise<string | null> {
  if (cache.expiresAtMs > nowMs && cache.certs[kid]) {
    return cache.certs[kid];
  }
  const canRefresh =
    cache.expiresAtMs <= nowMs || nowMs - cache.lastFetchMs >= MIN_REFRESH_COOLDOWN_MS;
  if (!canRefresh) {
    return cache.certs[kid] ?? null;
  }
  const fresh = await fetcher();
  cache.certs = fresh.certs;
  cache.lastFetchMs = nowMs;
  cache.expiresAtMs = nowMs + fresh.maxAgeMs;
  return cache.certs[kid] ?? null;
}

export function looksLikeJwt(token: string | undefined): boolean {
  if (!token || token.startsWith('tm1.')) return false;
  const parts = token.split('.');
  return parts.length === 3 && parts[0].length > 10 && parts[1].length > 10 && parts[2].length > 10;
}

export function decodeJwtExpMsUnsafe(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      exp?: unknown;
    };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdTokenRS256(
  rawToken: string,
  expectedProjectId: string,
  opts?: {
    cache?: CertCache;
    fetcher?: CertFetcher;
    nowMs?: number;
  }
): Promise<VerifiedFirebaseGoogleClaims | null> {
  const projectId = expectedProjectId?.trim();
  if (!projectId || !looksLikeJwt(rawToken)) return null;

  const parts = rawToken.split('.');
  const [headerB64, payloadB64, sigB64] = parts;

  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  let signature: Buffer;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    signature = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const nowMs = opts?.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  // Pre-verify cheap claims before any cert network lookup
  if (payload.iss !== expectedIssuer || payload.aud !== projectId) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + CLOCK_SKEW_SEC) return null;
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    return null;
  }
  if (typeof payload.email !== 'string' || !payload.email.includes('@')) return null;
  if (payload.email_verified !== true) return null;

  const firebaseMeta = payload.firebase as
    | { sign_in_provider?: unknown; identities?: Record<string, unknown> }
    | undefined;
  if (!firebaseMeta || firebaseMeta.sign_in_provider !== 'google.com') {
    return null;
  }

  let certPem: string | null;
  try {
    certPem = await getCertForKid(
      header.kid,
      opts?.cache ?? defaultCache,
      opts?.fetcher ?? fetchGooglePublicCerts,
      nowMs
    );
  } catch {
    return null;
  }
  if (!certPem) return null;

  const signedContent = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  let verified = false;
  try {
    verified = crypto.verify('RSA-SHA256', signedContent, certPem, signature);
  } catch {
    return null;
  }
  if (!verified) return null;

  const googleIds = Array.isArray(firebaseMeta.identities?.['google.com'])
    ? (firebaseMeta.identities?.['google.com'] as unknown[])
    : [];
  const googleSub =
    typeof googleIds[0] === 'string' && googleIds[0].trim()
      ? googleIds[0].trim()
      : payload.sub.trim();
  const email = payload.email.trim().toLowerCase();
  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const avatarUrl = typeof payload.picture === 'string' ? payload.picture.trim() : undefined;

  return {
    uid: payload.sub.trim(),
    email,
    emailVerified: true,
    fullName: rawName || email.split('@')[0],
    avatarUrl,
    googleSub,
    expMs: payload.exp * 1000,
    iatMs: payload.iat * 1000,
  };
}
