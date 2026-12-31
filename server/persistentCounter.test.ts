import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPersistentKvConfig,
  leaveKvPresence,
  readKvLiveStats,
  recordKvVisit,
  touchKvPresence,
  type PersistentKvConfig,
} from './persistentCounter';

const TEST_CONFIG: PersistentKvConfig = {
  url: 'https://example-kv.upstash.io',
  token: 'test-token-123',
};

function makeFakeRedis() {
  const kv = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  const zsets = new Map<string, Map<string, number>>();
  const log: (string | number)[][][] = [];

  const fetchFn: typeof fetch = async (_url, init) => {
    const cmds = JSON.parse(String(init?.body ?? '[]')) as (string | number)[][];
    log.push(cmds);
    const out: { result: unknown }[] = [];

    for (const cmd of cmds) {
      const op = String(cmd[0]).toUpperCase();
      const key = String(cmd[1]);

      if (op === 'SET') {
        const val = String(cmd[2]);
        const hasNx = cmd.includes('NX');
        if (hasNx && kv.has(key)) {
          out.push({ result: null });
        } else {
          kv.set(key, val);
          out.push({ result: 'OK' });
        }
      } else if (op === 'GET') {
        out.push({ result: kv.get(key) ?? null });
      } else if (op === 'INCR') {
        const next = (Number(kv.get(key) ?? 0) || 0) + 1;
        kv.set(key, String(next));
        out.push({ result: next });
      } else if (op === 'EXPIRE') {
        out.push({ result: 1 });
      } else if (op === 'SADD') {
        if (!sets.has(key)) sets.set(key, new Set());
        const s = sets.get(key)!;
        const before = s.size;
        s.add(String(cmd[2]));
        out.push({ result: s.size - before });
      } else if (op === 'SCARD') {
        out.push({ result: sets.get(key)?.size ?? 0 });
      } else if (op === 'ZADD') {
        if (!zsets.has(key)) zsets.set(key, new Map());
        zsets.get(key)!.set(String(cmd[3]), Number(cmd[2]));
        out.push({ result: 1 });
      } else if (op === 'ZREM') {
        const removed = zsets.get(key)?.delete(String(cmd[2])) ? 1 : 0;
        out.push({ result: removed });
      } else if (op === 'ZREMRANGEBYSCORE') {
        const maxScore = Number(cmd[3]);
        const map = zsets.get(key);
        let removed = 0;
        if (map) {
          for (const [m, score] of map.entries()) {
            if (score <= maxScore) {
              map.delete(m);
              removed += 1;
            }
          }
        }
        out.push({ result: removed });
      } else if (op === 'ZCARD') {
        out.push({ result: zsets.get(key)?.size ?? 0 });
      } else if (op === 'EVAL') {
        // Simulates LUA_UPDATE_MAX: EVAL script 1 targetKey nextVal ttl
        const targetKey = String(cmd[3]);
        const nextVal = Number(cmd[4]);
        const cur = Number(kv.get(targetKey) ?? 0) || 0;
        if (nextVal > cur) {
          kv.set(targetKey, String(nextVal));
          out.push({ result: nextVal });
        } else {
          out.push({ result: cur });
        }
      } else {
        out.push({ result: null });
      }
    }

    return new Response(JSON.stringify(out), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return { kv, sets, zsets, log, fetchFn };
}

test('getPersistentKvConfig reads Upstash or Vercel KV env vars and rejects missing/non-https values', () => {
  assert.equal(getPersistentKvConfig({}), null);
  assert.equal(
    getPersistentKvConfig({
      UPSTASH_REDIS_REST_URL: 'http://insecure.example.com',
      UPSTASH_REDIS_REST_TOKEN: 'tok',
    }),
    null
  );
  assert.deepEqual(
    getPersistentKvConfig({
      UPSTASH_REDIS_REST_URL: 'https://upstash.example.com///',
      UPSTASH_REDIS_REST_TOKEN: 'tok-upstash',
    }),
    { url: 'https://upstash.example.com', token: 'tok-upstash' }
  );
  assert.deepEqual(
    getPersistentKvConfig({
      KV_REST_API_URL: 'https://kv.example.com',
      KV_REST_API_TOKEN: 'tok-vercel',
    }),
    { url: 'https://kv.example.com', token: 'tok-vercel' }
  );
});

test('recordKvVisit returns null gracefully when KV is unconfigured', async () => {
  const res = await recordKvVisit({ sessionId: 'abc', config: null });
  assert.equal(res, null);
});

test('recordKvVisit seeds once from real baseline, increments once per 30m session, and never overwrites higher KV total', async () => {
  const fake = makeFakeRedis();
  const t0 = Date.parse('2026-12-28T03:00:00.000Z'); // 10:00 UTC+7

  // First visit seeds from real baseline 153 then increments to 154
  const first = await recordKvVisit({
    sessionId: 'visitor-alpha',
    seedLifetime: 153,
    isScreenView: true,
    nowMs: t0,
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  assert.ok(first);
  assert.equal(first.counted, true);
  assert.equal(first.stats.storageScope, 'GLOBAL_PERSISTENT_KV');
  assert.equal(first.stats.totalVisits, 154);
  assert.equal(first.stats.todayVisits, 1);
  assert.equal(first.stats.uniqueSessionsToday, 1);
  assert.equal(first.stats.screenViewsToday, 1);
  assert.equal(first.stats.totalScreenViews, 1);
  assert.equal(first.stats.onlineNow, 1);

  // Repeat screen view from SAME visitor inside 30m increments screenViews ONLY, NOT visits
  const repeat = await recordKvVisit({
    sessionId: 'visitor-alpha',
    seedLifetime: 999, // even a higher seed after seeded_v1 must NOT overwrite KV
    isScreenView: true,
    nowMs: t0 + 120_000,
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  assert.ok(repeat);
  assert.equal(repeat.counted, false);
  assert.equal(repeat.stats.totalVisits, 154);
  assert.equal(repeat.stats.todayVisits, 1);
  assert.equal(repeat.stats.uniqueSessionsToday, 1);
  assert.equal(repeat.stats.screenViewsToday, 2);
  assert.equal(repeat.stats.totalScreenViews, 2);

  // Second distinct visitor increments lifetime to 155 and online to 2
  const second = await recordKvVisit({
    sessionId: 'visitor-beta',
    isScreenView: true,
    nowMs: t0 + 130_000,
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  assert.ok(second);
  assert.equal(second.counted, true);
  assert.equal(second.stats.totalVisits, 155);
  assert.equal(second.stats.todayVisits, 2);
  assert.equal(second.stats.uniqueSessionsToday, 2);
  assert.equal(second.stats.screenViewsToday, 3);
  assert.equal(second.stats.totalScreenViews, 3);
  assert.equal(second.stats.onlineNow, 2);
  assert.equal(second.stats.peakOnlineToday, 2);

  // Heartbeat keeps online fresh without incrementing visits
  const hb = await touchKvPresence({
    sessionId: 'visitor-alpha',
    nowMs: t0 + 140_000,
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  assert.ok(hb);
  assert.equal(hb.totalVisits, 155);
  assert.equal(hb.onlineNow, 2);

  // Leave drops online count immediately while preserving peak and lifetime total
  await leaveKvPresence({
    sessionId: 'visitor-beta',
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  const live = await readKvLiveStats({
    nowMs: t0 + 145_000,
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  assert.ok(live);
  assert.equal(live.onlineNow, 1);
  assert.equal(live.peakOnlineToday, 2);
  assert.equal(live.totalVisits, 155);
});

test('seed never overwrites an existing higher KV lifetime total', async () => {
  const fake = makeFakeRedis();
  fake.kv.set('tm:visits:lifetime', '500');

  const res = await recordKvVisit({
    sessionId: 'new-user',
    seedLifetime: 153,
    config: TEST_CONFIG,
    fetchFn: fake.fetchFn,
  });
  assert.ok(res);
  assert.equal(res.stats.totalVisits, 501);
});

test('recordKvVisit returns null gracefully when network request fails', async () => {
  const failingFetch: typeof fetch = async () => {
    throw new Error('network down');
  };
  const res = await recordKvVisit({
    sessionId: 'abc',
    config: TEST_CONFIG,
    fetchFn: failingFetch,
  });
  assert.equal(res, null);
});
