/**
 * Optional zero-dependency global persistent counter adapter using Upstash Redis / Vercel KV REST API.
 * Automatically activates when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 * (or Vercel's KV_REST_API_URL + KV_REST_API_TOKEN) are set in server environment variables.
 *
 * Guarantees:
 * - True atomic permanent accumulation across Vercel cold starts, regions, and redeploys.
 * - Global 30-min session deduplication via atomic SET NX EX 1800.
 * - Global real-time online count via sorted set TTL pruning.
 * - Zero fake numbers: returns null cleanly when unconfigured or unreachable so caller falls back to local store.
 */

import {
  ONLINE_TTL_MS,
  VISIT_SESSION_TIMEOUT_MS,
  getVietnamDateKey,
  hashSessionId,
  type PublicLiveStats,
} from './presenceTracker';

const KEY_LIFETIME = 'tm:visits:lifetime';
const KEY_DAILY_PREFIX = 'tm:visits:daily:';
const KEY_VIEWS_LIFETIME = 'tm:views:lifetime';
const KEY_VIEWS_DAILY_PREFIX = 'tm:views:daily:';
const KEY_UNIQUE_PREFIX = 'tm:visits:unique:';
const KEY_PEAK_PREFIX = 'tm:presence:peak:';
const KEY_ONLINE_ZSET = 'tm:presence:online';
const KEY_SESSION_LOCK_PREFIX = 'tm:visits:lock:';
const KEY_SEEDED = 'tm:visits:seeded_v1';

// Atomic max update prevents concurrent serverless instances from overwriting a higher daily peak.
const LUA_UPDATE_MAX =
  "local cur = tonumber(redis.call('GET', KEYS[1]) or '0') local nextVal = tonumber(ARGV[1]) if nextVal > cur then redis.call('SET', KEYS[1], nextVal, 'EX', ARGV[2]) return nextVal end return cur";

const SESSION_LOCK_SEC = Math.floor(VISIT_SESSION_TIMEOUT_MS / 1000);
const DAILY_RETENTION_SEC = 400 * 86_400; // keep daily counters 400 days; lifetime key never expires

export interface PersistentKvConfig {
  url: string;
  token: string;
}

export function getPersistentKvConfig(env: NodeJS.ProcessEnv = process.env): PersistentKvConfig | null {
  const url = (
    env.UPSTASH_REDIS_REST_URL ||
    env.KV_REST_API_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const token = (
    env.UPSTASH_REDIS_REST_TOKEN ||
    env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (!url || !token || !url.startsWith('https://')) {
    return null;
  }
  return { url, token };
}

type FetchLike = typeof fetch;

async function execPipeline(
  config: PersistentKvConfig,
  commands: (string | number)[][],
  fetchFn: FetchLike = fetch
): Promise<{ result?: unknown; error?: string }[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetchFn(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function asNonNegativeInt(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Seeds the global lifetime counter once from existing real local store data if the KV key
 * does not exist yet — never overwrites an existing higher global value.
 */
async function ensureSeededFromRealBaseline(
  config: PersistentKvConfig,
  seedLifetime: number,
  fetchFn: FetchLike = fetch
): Promise<void> {
  if (seedLifetime <= 0) return;
  const check = await execPipeline(
    config,
    [['SET', KEY_SEEDED, '1', 'NX'], ['GET', KEY_LIFETIME]],
    fetchFn
  );
  if (!check) return;
  const acquired = check[0]?.result === 'OK';
  const current = asNonNegativeInt(check[1]?.result);
  if (acquired && current < seedLifetime) {
    await execPipeline(config, [['SET', KEY_LIFETIME, Math.floor(seedLifetime)]], fetchFn);
  }
}

export async function recordKvVisit(params: {
  sessionId: string;
  seedLifetime?: number;
  isScreenView?: boolean;
  nowMs?: number;
  config?: PersistentKvConfig | null;
  fetchFn?: FetchLike;
}): Promise<{ counted: boolean; stats: PublicLiveStats } | null> {
  const config = params.config === undefined ? getPersistentKvConfig() : params.config;
  if (!config) return null;

  const fetchFn = params.fetchFn ?? fetch;
  const nowMs = params.nowMs ?? Date.now();
  const dateKey = getVietnamDateKey(nowMs);
  const sessionHash = hashSessionId(params.sessionId);

  if (params.seedLifetime && params.seedLifetime > 0) {
    await ensureSeededFromRealBaseline(config, params.seedLifetime, fetchFn);
  }

  // Step 1: Atomically claim 30-min visit lock & refresh global online presence
  const step1 = await execPipeline(
    config,
    [
      ['SET', `${KEY_SESSION_LOCK_PREFIX}${sessionHash}`, '1', 'NX', 'EX', SESSION_LOCK_SEC],
      ['ZADD', KEY_ONLINE_ZSET, nowMs, sessionHash],
      ['ZREMRANGEBYSCORE', KEY_ONLINE_ZSET, '-inf', nowMs - ONLINE_TTL_MS],
      ['ZCARD', KEY_ONLINE_ZSET],
      ['GET', `${KEY_PEAK_PREFIX}${dateKey}`],
    ],
    fetchFn
  );
  if (!step1) return null;

  const counted = step1[0]?.result === 'OK';
  const onlineNow = asNonNegativeInt(step1[3]?.result);
  const prevPeak = asNonNegativeInt(step1[4]?.result);
  let peakOnlineToday = Math.max(onlineNow, prevPeak);

  // Step 2: Increment lifetime + daily + unique sets only if this is a genuinely new 30m visit.
  // Screen views are tracked independently and never inflate visit counts.
  const cmds: (string | number)[][] = [];
  if (counted) {
    cmds.push(['INCR', KEY_LIFETIME]);
    cmds.push(['INCR', `${KEY_DAILY_PREFIX}${dateKey}`]);
    cmds.push(['EXPIRE', `${KEY_DAILY_PREFIX}${dateKey}`, DAILY_RETENTION_SEC]);
    cmds.push(['SADD', `${KEY_UNIQUE_PREFIX}${dateKey}`, sessionHash]);
    cmds.push(['EXPIRE', `${KEY_UNIQUE_PREFIX}${dateKey}`, DAILY_RETENTION_SEC]);
  } else {
    cmds.push(['GET', KEY_LIFETIME]);
    cmds.push(['GET', `${KEY_DAILY_PREFIX}${dateKey}`]);
  }
  const uniqueIdx = cmds.length;
  cmds.push(['SCARD', `${KEY_UNIQUE_PREFIX}${dateKey}`]);

  const viewsLifetimeIdx = cmds.length;
  if (params.isScreenView) {
    cmds.push(['INCR', KEY_VIEWS_LIFETIME]);
    cmds.push(['INCR', `${KEY_VIEWS_DAILY_PREFIX}${dateKey}`]);
    cmds.push(['EXPIRE', `${KEY_VIEWS_DAILY_PREFIX}${dateKey}`, DAILY_RETENTION_SEC]);
  } else {
    cmds.push(['GET', KEY_VIEWS_LIFETIME]);
    cmds.push(['GET', `${KEY_VIEWS_DAILY_PREFIX}${dateKey}`]);
  }
  const viewsDailyIdx = viewsLifetimeIdx + 1;

  const peakEvalIdx = onlineNow > prevPeak ? cmds.length : -1;
  if (peakEvalIdx >= 0) {
    cmds.push(['EVAL', LUA_UPDATE_MAX, 1, `${KEY_PEAK_PREFIX}${dateKey}`, onlineNow, DAILY_RETENTION_SEC]);
  }

  const step2 = await execPipeline(config, cmds, fetchFn);
  if (!step2) return null;

  const totalVisits = asNonNegativeInt(step2[0]?.result);
  const todayVisits = asNonNegativeInt(step2[1]?.result);
  const uniqueSessionsToday = asNonNegativeInt(step2[uniqueIdx]?.result);
  const totalScreenViews = asNonNegativeInt(step2[viewsLifetimeIdx]?.result);
  const screenViewsToday = asNonNegativeInt(step2[viewsDailyIdx]?.result);
  if (peakEvalIdx >= 0) {
    const evalPeak = asNonNegativeInt(step2[peakEvalIdx]?.result);
    if (evalPeak > 0) peakOnlineToday = Math.max(peakOnlineToday, evalPeak);
  }

  return {
    counted,
    stats: {
      onlineNow,
      peakOnlineToday,
      todayVisits,
      uniqueSessionsToday,
      totalVisits,
      screenViewsToday,
      totalScreenViews,
      dateKey,
      storageScope: 'GLOBAL_PERSISTENT_KV',
      updatedAt: new Date(nowMs).toISOString(),
    },
  };
}

export async function touchKvPresence(params: {
  sessionId: string;
  nowMs?: number;
  config?: PersistentKvConfig | null;
  fetchFn?: FetchLike;
}): Promise<PublicLiveStats | null> {
  const config = params.config === undefined ? getPersistentKvConfig() : params.config;
  if (!config) return null;

  const fetchFn = params.fetchFn ?? fetch;
  const nowMs = params.nowMs ?? Date.now();
  const dateKey = getVietnamDateKey(nowMs);
  const sessionHash = hashSessionId(params.sessionId);

  const res = await execPipeline(
    config,
    [
      ['ZADD', KEY_ONLINE_ZSET, nowMs, sessionHash],
      ['ZREMRANGEBYSCORE', KEY_ONLINE_ZSET, '-inf', nowMs - ONLINE_TTL_MS],
      ['ZCARD', KEY_ONLINE_ZSET],
      ['GET', `${KEY_PEAK_PREFIX}${dateKey}`],
      ['GET', KEY_LIFETIME],
      ['GET', `${KEY_DAILY_PREFIX}${dateKey}`],
      ['SCARD', `${KEY_UNIQUE_PREFIX}${dateKey}`],
      ['GET', KEY_VIEWS_DAILY_PREFIX + dateKey],
      ['GET', KEY_VIEWS_LIFETIME],
    ],
    fetchFn
  );
  if (!res) return null;

  const onlineNow = asNonNegativeInt(res[2]?.result);
  const prevPeak = asNonNegativeInt(res[3]?.result);
  let peakOnlineToday = Math.max(onlineNow, prevPeak);
  if (onlineNow > prevPeak) {
    const peakRes = await execPipeline(
      config,
      [['EVAL', LUA_UPDATE_MAX, 1, `${KEY_PEAK_PREFIX}${dateKey}`, onlineNow, DAILY_RETENTION_SEC]],
      fetchFn
    );
    const evalPeak = asNonNegativeInt(peakRes?.[0]?.result);
    if (evalPeak > 0) peakOnlineToday = Math.max(peakOnlineToday, evalPeak);
  }

  return {
    onlineNow,
    peakOnlineToday,
    todayVisits: asNonNegativeInt(res[5]?.result),
    uniqueSessionsToday: asNonNegativeInt(res[6]?.result),
    totalVisits: asNonNegativeInt(res[4]?.result),
    screenViewsToday: asNonNegativeInt(res[7]?.result),
    totalScreenViews: asNonNegativeInt(res[8]?.result),
    dateKey,
    storageScope: 'GLOBAL_PERSISTENT_KV',
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export async function leaveKvPresence(params: {
  sessionId: string;
  config?: PersistentKvConfig | null;
  fetchFn?: FetchLike;
}): Promise<void> {
  const config = params.config === undefined ? getPersistentKvConfig() : params.config;
  if (!config) return;
  const sessionHash = hashSessionId(params.sessionId);
  await execPipeline(config, [['ZREM', KEY_ONLINE_ZSET, sessionHash]], params.fetchFn ?? fetch);
}

export async function readKvLiveStats(params?: {
  nowMs?: number;
  config?: PersistentKvConfig | null;
  fetchFn?: FetchLike;
}): Promise<PublicLiveStats | null> {
  const config = params?.config === undefined ? getPersistentKvConfig() : params.config;
  if (!config) return null;

  const fetchFn = params?.fetchFn ?? fetch;
  const nowMs = params?.nowMs ?? Date.now();
  const dateKey = getVietnamDateKey(nowMs);

  const res = await execPipeline(
    config,
    [
      ['ZREMRANGEBYSCORE', KEY_ONLINE_ZSET, '-inf', nowMs - ONLINE_TTL_MS],
      ['ZCARD', KEY_ONLINE_ZSET],
      ['GET', `${KEY_PEAK_PREFIX}${dateKey}`],
      ['GET', KEY_LIFETIME],
      ['GET', `${KEY_DAILY_PREFIX}${dateKey}`],
      ['SCARD', `${KEY_UNIQUE_PREFIX}${dateKey}`],
      ['GET', KEY_VIEWS_DAILY_PREFIX + dateKey],
      ['GET', KEY_VIEWS_LIFETIME],
    ],
    fetchFn
  );
  if (!res) return null;

  const onlineNow = asNonNegativeInt(res[1]?.result);
  const peakOnlineToday = Math.max(onlineNow, asNonNegativeInt(res[2]?.result));

  return {
    onlineNow,
    peakOnlineToday,
    todayVisits: asNonNegativeInt(res[4]?.result),
    uniqueSessionsToday: asNonNegativeInt(res[5]?.result),
    totalVisits: asNonNegativeInt(res[3]?.result),
    screenViewsToday: asNonNegativeInt(res[6]?.result),
    totalScreenViews: asNonNegativeInt(res[7]?.result),
    dateKey,
    storageScope: 'GLOBAL_PERSISTENT_KV',
    updatedAt: new Date(nowMs).toISOString(),
  };
}
