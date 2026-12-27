import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ONLINE_TTL_MS,
  PresenceTracker,
  formatCompactCount,
  getVietnamDateKey,
  hashSessionId,
  isKnownCrawlerUserAgent,
} from './presenceTracker';

test('hashSessionId produces deterministic 16-char hex digest without leaking raw ID', () => {
  const h1 = hashSessionId('session-secret-abc-123');
  const h2 = hashSessionId('session-secret-abc-123');
  assert.equal(h1, h2);
  assert.match(h1, /^[a-f0-9]{16}$/);
  assert.ok(!h1.includes('session'));
});

test('getVietnamDateKey shifts UTC timestamps to Asia/Ho_Chi_Minh (UTC+7)', () => {
  // 2026-12-27T18:30:00Z is already 2026-12-28 01:30 in Vietnam (UTC+7)
  const utcEvening = Date.parse('2026-12-27T18:30:00.000Z');
  assert.equal(getVietnamDateKey(utcEvening), '2026-12-28');
  const utcMorning = Date.parse('2026-12-27T02:00:00.000Z');
  assert.equal(getVietnamDateKey(utcMorning), '2026-12-27');
});

test('isKnownCrawlerUserAgent blocks search/AI bots while allowing real browsers', () => {
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.0)'), true);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'), false);
  assert.equal(isKnownCrawlerUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0'), false);
  assert.equal(isKnownCrawlerUserAgent(undefined), false);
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

test('PresenceTracker deduplicates rapid duplicate visit mounts (React StrictMode guard)', () => {
  const tracker = new PresenceTracker();
  const t0 = 1_700_000_000_000;

  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 }), true);
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + 500 }), false);
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'dashboard', nowMs: t0 + 600 }), true);
  assert.equal(tracker.shouldCountVisit({ sessionHash: 'sess1', screen: 'landing', nowMs: t0 + 3_500 }), true);
});

test('formatCompactCount formats honest integers cleanly per locale', () => {
  assert.equal(formatCompactCount(0, 'vi'), '0');
  assert.equal(formatCompactCount(1250, 'en'), '1,250');
  assert.equal(formatCompactCount(-5, 'vi'), '0');
});
