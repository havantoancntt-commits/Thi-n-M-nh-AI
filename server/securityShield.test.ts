import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  SecurityShield,
  checkDistributedKvRateLimit,
  computeOriginProof,
  hasSuspiciousQuery,
  isExploitProbePath,
  validateSafePayload,
} from './securityShield';

test('isExploitProbePath blocks common hack/recon paths and traversal while allowing public SEO files', () => {
  assert.equal(isExploitProbePath('/.env'), true);
  assert.equal(isExploitProbePath('/.git/config'), true);
  assert.equal(isExploitProbePath('/wp-admin/setup-config.php'), true);
  assert.equal(isExploitProbePath('/phpmyadmin/index.php'), true);
  assert.equal(isExploitProbePath('/api/../../etc/passwd'), true);
  assert.equal(isExploitProbePath('/api/%2e%2e%2fsecret'), true);
  assert.equal(isExploitProbePath('/backup.sql'), true);

  // Legitimate public files must stay allowed
  assert.equal(isExploitProbePath('/robots.txt'), false);
  assert.equal(isExploitProbePath('/sitemap.xml'), false);
  assert.equal(isExploitProbePath('/llms.txt'), false);
  assert.equal(isExploitProbePath('/llms-full.txt'), false);
  assert.equal(isExploitProbePath('/googlecb1631a9b2a9f955.html'), false);
  assert.equal(isExploitProbePath('/c7e4a9b2f1064d8e9a3c5b7d2e8f4a61.txt'), false);
  assert.equal(isExploitProbePath('/.well-known/mcp.json'), false);
  assert.equal(isExploitProbePath('/api/stats/live'), false);
});

test('hasSuspiciousQuery detects XSS, SQLi, null bytes, and oversized query strings', () => {
  assert.equal(hasSuspiciousQuery('/api/mcp?q=%3Cscript%3Ealert(1)%3C/script%3E'), true);
  assert.equal(hasSuspiciousQuery('/api/users?id=1%20UNION%20SELECT%20*'), true);
  assert.equal(hasSuspiciousQuery('/api/status?x=abc%00def'), true);
  assert.equal(hasSuspiciousQuery(`/api/status?x=${'a'.repeat(2100)}`), true);
  assert.equal(hasSuspiciousQuery('/?screen=dashboard&lang=vi'), false);
});

test('validateSafePayload blocks prototype pollution, deep JSON bombs, and oversized arrays', () => {
  assert.equal(validateSafePayload({ ok: true, nested: { a: [1, 2, 3] } }).ok, true);

  const protoPayload = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.deepEqual(validateSafePayload(protoPayload), { ok: false, reason: 'FORBIDDEN_KEY' });

  let deep: Record<string, unknown> = { leaf: 1 };
  for (let i = 0; i < 15; i += 1) deep = { next: deep };
  assert.deepEqual(validateSafePayload(deep), { ok: false, reason: 'MAX_DEPTH_EXCEEDED' });

  assert.deepEqual(validateSafePayload({ items: new Array(250).fill(0) }), {
    ok: false,
    reason: 'MAX_ARRAY_LENGTH_EXCEEDED',
  });
});

test('SecurityShield enforces sliding-window rate limits, repeat-offender auto-jail, and expiry', () => {
  const shield = new SecurityShield();
  const t0 = 1_700_000_000_000;

  assert.equal(shield.checkRateLimit('k1', 2, 60_000, t0).allowed, true);
  assert.equal(shield.checkRateLimit('k1', 2, 60_000, t0 + 100).allowed, true);
  const blocked = shield.checkRateLimit('k1', 2, 60_000, t0 + 200);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  // After window expires, normal traffic resumes
  assert.equal(shield.checkRateLimit('k1', 2, 60_000, t0 + 61_000).allowed, true);

  // Repeat strikes trigger temporary auto-jail
  assert.equal(shield.addStrike('203.0.113.9', 'PROBE_BLOCKED', '/.env', 2, t0), false);
  assert.equal(shield.addStrike('203.0.113.9', 'PROBE_BLOCKED', '/.git', 2, t0 + 1000), false);
  assert.equal(shield.addStrike('203.0.113.9', 'PROBE_BLOCKED', '/wp-admin', 2, t0 + 2000), true);
  assert.equal(shield.isJailed('203.0.113.9', t0 + 3000).jailed, true);
  // Unrelated IP stays unaffected
  assert.equal(shield.isJailed('198.51.100.5', t0 + 3000).jailed, false);

  const snap = shield.getSnapshot(t0 + 4000);
  assert.equal(snap.blockedProbes, 3);
  assert.equal(snap.activeJailedClients, 1);
  assert.ok(snap.recentEvents.every((e) => !e.actorHash.includes('203.0.113.9')));

  // Jail expires cleanly after 15 minutes
  assert.equal(shield.isJailed('203.0.113.9', t0 + 16 * 60_000).jailed, false);
});

test('SecurityShield enforces per-account brute-force lockout and resets on success', () => {
  const shield = new SecurityShield();
  const t0 = 1_700_000_000_000;

  for (let i = 0; i < 4; i += 1) {
    const res = shield.recordAuthFailure('203.0.113.7', 'user@example.com', t0 + i * 1000);
    assert.equal(res.locked, false);
  }
  const locked = shield.recordAuthFailure('203.0.113.7', 'user@example.com', t0 + 5000);
  assert.equal(locked.locked, true);
  assert.equal(shield.checkAuthLockout('203.0.113.7', 'USER@example.com', t0 + 6000).locked, true);

  // Success clears lockout immediately
  shield.clearAuthFailures('203.0.113.7', 'user@example.com');
  assert.equal(shield.checkAuthLockout('203.0.113.7', 'user@example.com', t0 + 6000).locked, false);
});

test('computeOriginProof produces deterministic verifiable HMAC signatures', () => {
  const key = crypto.randomBytes(32);
  const p1 = computeOriginProof({
    method: 'GET',
    path: '/api/stats/live',
    timestampMs: 1_700_000_000_000,
    secretKey: key,
  });
  const p2 = computeOriginProof({
    method: 'GET',
    path: '/api/stats/live',
    timestampMs: 1_700_000_000_000,
    secretKey: key,
  });
  const p3 = computeOriginProof({
    method: 'POST',
    path: '/api/stats/live',
    timestampMs: 1_700_000_000_000,
    secretKey: key,
  });
  assert.equal(p1, p2);
  assert.notEqual(p1, p3);
  assert.match(p1, /^v1\.\d+\.[A-Za-z0-9_-]{22}$/);
});

test('checkDistributedKvRateLimit returns null safely when KV env is absent', async () => {
  const allowed = await checkDistributedKvRateLimit({
    key: 'test',
    limit: 10,
    windowSec: 60,
  });
  assert.equal(allowed, null);
});
