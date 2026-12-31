import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NewVisitIpLimiter,
  ONLINE_TTL_MS,
  PresenceTracker,
  VISIT_SESSION_TIMEOUT_MS,
  formatCompactCount,
  getVietnamDateKey,
  hashSessionId,
  isKnownCrawlerUserAgent,
  isValidSessionId,
  pruneDailyCountsWithArchive,
  recomputeCanonicalDailyVisits,
  reconcileMonotonicTotal,
} from './presenceTracker';

test('hashSessionId produces deterministic 16-char hex digest without leaking raw ID', () => {
  const h1 = hashSessionId('session-secret-abc-123');
  const h2 = hashSessionId('session-secret-abc-123');
  assert.equal(h1, h2);
  assert.match(h1, /^[a-f0-9]{16}$/);
  assert.ok(!h1.includes('session'));
});

test('isValidSessionId accepts UUIDs/safe IDs and rejects malformed or short spam IDs', () => {
  assert.equal(isValidSessionId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidSessionId('sid_1735600000_abcd'), true);
  assert.equal(isValidSessionId('abc'), false);
  assert.equal(isValidSessionId('bad id with spaces!'), false);
  assert.equal(isValidSessionId('a'.repeat(129)), false);
  assert.equal(isValidSessionId(null), false);
});

test('getVietnamDateKey shifts UTC timestamps to Asia/Ho_Chi_Minh (UTC+7)', () => {
  // 2026-12-27T18:30:00Z is already 2026-12-28 01:30 in Vietnam (UTC+7)
  const utcEvening = Date.parse('2026-12-27T18:30:00.000Z');
  assert.equal(getVietnamDateKey(utcEvening), '2026-12-28');
  const utcMorning = Date.parse('2026-12-27T02:00:00.000Z');
  assert.equal(getVietnamDateKey(utcMorning), '2026-12-27');
});

test('isKnownCrawlerUserAgent blocks search/AI/headless/CLI/empty UAs while allowing real browsers', () => {
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.0)'), true);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 HeadlessChrome/131.0.0.0 Safari/537.36'), true);
  assert.equal(isKnownCrawlerUserAgent('curl/8.7.1'), true);
  assert.equal(isKnownCrawlerUserAgent('UptimeRobot/2.0'), true);
  assert.equal(isKnownCrawlerUserAgent(''), true);
  assert.equal(isKnownCrawlerUserAgent(undefined), true);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'), false);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0'), false);
});

test('recomputeCanonicalDailyVisits accurately separates 30-min visits from raw screen views', () => {
  const base = Date.parse('2026-12-28T03:00:00.000Z'); // 10:00 UTC+7
  const events = [
    { sessionHash: 'u1', timestamp: new Date(base).toISOString() },
    { sessionHash: 'u1', timestamp: new Date(base + 10_000).toISOString() },
    { sessionHash: 'u1', timestamp: new Date(base + 120_000).toISOString() },
    { sessionHash: 'u2', timestamp: new Date(base + 60_000).toISOString() },
    { sessionHash: 'u1', timestamp: new Date(base + VISIT_SESSION_TIMEOUT_MS + 5_000).toISOString() },
  ];
  const res = recomputeCanonicalDailyVisits(events);
  assert.equal(res.totalVisits, 3);
  assert.equal(res.dailyVisitCounts['2026-12-28'], 3);
});

test('NewVisitIpLimiter caps rapid synthetic session rotation per IP window', () => {
  const limiter = new NewVisitIpLimiter(2, 60_000);
  const t0 = 1_700_000_000_000;
  assert.equal(limiter.allow('203.0.113.10', t0), true);
  assert.equal(limiter.allow('203.0.113.10', t0 + 1_000), true);
  assert.equal(limiter.allow('203.0.113.10', t0 + 2_000), false);
  // Different IP is unaffected
  assert.equal(limiter.allow('203.0.113.11', t0 + 2_000), true);
  // Window expiry restores quota
  assert.equal(limiter.allow('203.0.113.10', t0 + 61_000), true);
});

test('PresenceTracker tracks real active sessions, prunes expired TTL, and handles instant leave', () => {
  const tracker = new PresenceTracker();
  const t0 = 1_700_000_000_000;

  assert.equal(tracker.getOnlineBreakdown(t0).onlineNow, 0);

  tracker.touch({ sessionHash: 'aaaa1111', screen: 'landing', device: 'mobile', lang: 'vi', authenticated: false, nowMs: t0 });
  tracker.touch({ sessionHash: 'bbbb2222', screen: 'tu-vi', device: 'desktop', lang: 'vi', authenticated: true, nowMs: t0 + 10_000 });
  tracker.touch({ sessionHash: 'aaaa1111', screen: 'dashboard', device: 'mobile', lang: 'vi', authenticated: false, nowMs: t0 + 20_000 });

  const snap1 = tracker.getOnlineBreakdown(t0 + 25_000);
  assert.equal(snap1.onlineNow, 2);
  assert.equal(snap1.onlineAuthenticated, 1);
  assert.equal(snap1.onlineDevices.mobile, 1);
  assert.equal(snap1.onlineDevices.desktop, 1);
  assert.equal(snap1.onlineScreens.length, 2);

  // Instant leave removes session immediately
  assert.equal(tracker.leave('bbbb2222', t0 + 26_000), 1);

  // After TTL expires with no heartbeat, online count honestly drops to 0
  const snapExpired = tracker.getOnlineBreakdown(t0 + 20_000 + ONLINE_TTL_MS + 1);
  assert.equal(snapExpired.onlineNow, 0);
  assert.equal(snapExpired.onlineAuthenticated, 0);
});

test('PresenceTracker counts 1 real visit per session per 30 minutes across tab switches and reloads', () => {
  const tracker = new PresenceTracker();
  const t0 = 1_700_000_000_000;

  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 }), true);
  // Rapid reload on same screen -> NOT counted
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + 500 }), false);
  // Switching modules inside same visit -> NOT counted
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'dashboard', nowMs: t0 + 5_000 }), false);
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'tu-vi', nowMs: t0 + 60_000 }), false);
  // Different anonymous visitor -> counted
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess2', screen: 'landing', nowMs: t0 + 61_000 }), true);
  // Still inside 30-min window -> NOT counted
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + VISIT_SESSION_TIMEOUT_MS - 1 }), false);
  // After 30-min inactivity window -> NEW real visit counted
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + VISIT_SESSION_TIMEOUT_MS }), true);
});

test('PresenceTracker deduplicates screen views with 3s StrictMode window independently of real visits', () => {
  const tracker = new PresenceTracker();
  const t0 = 1_700_000_000_000;

  assert.equal(tracker.shouldCountScreenView({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 }), true);
  assert.equal(tracker.shouldCountScreenView({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + 500 }), false);
  assert.equal(tracker.shouldCountScreenView({ sessionHash: 'sess1', screen: 'dashboard', nowMs: t0 + 600 }), true);
  assert.equal(tracker.shouldCountScreenView({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + 3_500 }), true);
});

test('PresenceTracker exports and hydrates visit dedupe timestamps across restarts', () => {
  const t0 = 1_700_000_000_000;
  const tracker1 = new PresenceTracker();
  assert.equal(tracker1.shouldCountVisit({ sessionHash: 'persist1', nowMs: t0 }), true);
  const exported = tracker1.exportVisitDedupe(t0 + 10_000);
  assert.equal(exported.persist1, t0);

  const tracker2 = new PresenceTracker();
  tracker2.hydrateVisitDedupe({ ...exported, expiredOne: t0 - VISIT_SESSION_TIMEOUT_MS - 500 }, t0 + 10_000);
  // Hydrated active session must NOT double-count after restart
  assert.equal(tracker2.shouldCountVisit({ sessionHash: 'persist1', nowMs: t0 + 15_000 }), false);
  // Expired session is ignored during hydration so returning visitor counts honestly
  assert.equal(tracker2.shouldCountVisit({ sessionHash: 'expiredOne', nowMs: t0 + 15_000 }), true);
});

test('reconcileMonotonicTotal never drops below archived history, daily sum, or disk floor', () => {
  assert.equal(
    reconcileMonotonicTotal({
      storedLifetime: 120,
      archivedBeforeWindow: 50,
      dailyVisitCounts: { '2026-12-26': 90, '2026-12-27': 10 },
      minFloor: 153,
    }),
    153
  );
  assert.equal(
    reconcileMonotonicTotal({
      storedLifetime: 100,
      archivedBeforeWindow: 100,
      dailyVisitCounts: { '2026-12-26': 90, '2026-12-27': 59, '2026-12-28': 4 },
    }),
    253
  );
  assert.equal(
    reconcileMonotonicTotal({
      storedLifetime: 300,
      archivedBeforeWindow: 20,
      dailyVisitCounts: { '2026-12-28': 4 },
    }),
    300
  );
});

test('pruneDailyCountsWithArchive rolls expired days into archive without losing a single visit', () => {
  const daily: Record<string, number> = {
    '2026-01-01': 12,
    '2026-01-02': 8,
    '2026-01-03': 5,
    '2026-01-04': 7,
  };
  const { dailyVisitCounts, archivedBeforeWindow } = pruneDailyCountsWithArchive({
    dailyVisitCounts: daily,
    archivedBeforeWindow: 100,
    maxDays: 2,
  });
  assert.deepEqual(Object.keys(dailyVisitCounts), ['2026-01-03', '2026-01-04']);
  assert.equal(archivedBeforeWindow, 120);
  const totalAfter = reconcileMonotonicTotal({
    storedLifetime: 0,
    archivedBeforeWindow,
    dailyVisitCounts,
  });
  assert.equal(totalAfter, 132);
});

test('formatCompactCount formats honest integers cleanly per locale', () => {
  assert.equal(formatCompactCount(0, 'vi'), '0');
  assert.equal(formatCompactCount(1250, 'en'), '1,250');
  assert.equal(formatCompactCount(-5, 'vi'), '0');
});
