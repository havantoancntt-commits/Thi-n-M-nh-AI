import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DISMISS_COOLDOWN_MS,
  getGmailPrivacyLine,
  getGmailPromptContext,
  LATER_COOLDOWN_MS,
  shouldShowSmartGmailPrompt,
} from './smartGmailPrompt';

test('getGmailPromptContext tailors honest benefits for high-intent and specialized screens', () => {
  const council = getGmailPromptContext('council');
  assert.equal(council.priority, 'high');
  assert.ok(council.titleVi.includes('Hội Đồng AI'));
  assert.equal(council.benefitsVi.length, 3);
  assert.equal(council.benefitsEn.length, 3);

  const pulse = getGmailPromptContext('bio-pulse');
  assert.equal(pulse.priority, 'normal');
  assert.ok(pulse.titleVi.toLowerCase().includes('nhịp tim'));

  const battu = getGmailPromptContext('bat-tu');
  assert.ok(battu.benefitsVi[0].includes('Bát Tự'));

  const fallback = getGmailPromptContext('dashboard');
  assert.ok(fallback.titleVi.includes('35'));
});

test('shouldShowSmartGmailPrompt never shows for authenticated or session-dismissed users', () => {
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: true,
      screen: 'council',
      exploredCount: 5,
      hasBirth: true,
      dismissedInSession: false,
      dismissState: null,
    }),
    false
  );
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'council',
      exploredCount: 5,
      hasBirth: true,
      dismissedInSession: true,
      dismissState: null,
    }),
    false
  );
});

test('shouldShowSmartGmailPrompt waits for engagement on browsing screens and obeys cooldowns', () => {
  const now = 1_700_000_000_000;

  // First open on dashboard with no birth data -> stay quiet (not nagging!)
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'dashboard',
      exploredCount: 1,
      hasBirth: false,
      dismissedInSession: false,
      dismissState: null,
      nowMs: now,
    }),
    false
  );

  // After exploring 2+ screens -> smartly appears
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'dashboard',
      exploredCount: 2,
      hasBirth: false,
      dismissedInSession: false,
      dismissState: null,
      nowMs: now,
    }),
    true
  );

  // After entering birth data -> smartly offers to back up profile
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'bat-tu',
      exploredCount: 1,
      hasBirth: true,
      dismissedInSession: false,
      dismissState: null,
      nowMs: now,
    }),
    true
  );

  // Dismissed 1 hour ago with 24h cooldown -> suppressed on normal screen
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'bio-pulse',
      exploredCount: 4,
      hasBirth: true,
      dismissedInSession: false,
      dismissState: { dismissedAt: now - 3600_000, cooldownMs: DEFAULT_DISMISS_COOLDOWN_MS },
      nowMs: now,
    }),
    false
  );

  // Cooldown expired -> allowed again
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'bio-pulse',
      exploredCount: 4,
      hasBirth: true,
      dismissedInSession: false,
      dismissState: { dismissedAt: now - LATER_COOLDOWN_MS - 1000, cooldownMs: LATER_COOLDOWN_MS },
      nowMs: now,
    }),
    true
  );

  // High-intent screen ('council') still explains clearly why sign-in is needed
  assert.equal(
    shouldShowSmartGmailPrompt({
      isAuthenticated: false,
      screen: 'council',
      exploredCount: 1,
      hasBirth: false,
      dismissedInSession: false,
      dismissState: { dismissedAt: now - 60_000, cooldownMs: DEFAULT_DISMISS_COOLDOWN_MS },
      nowMs: now,
    }),
    true
  );
});

test('getGmailPrivacyLine clearly guarantees Gmail messages are never read', () => {
  assert.ok(getGmailPrivacyLine('vi').includes('không đọc thư Gmail'));
  assert.ok(getGmailPrivacyLine('en').includes('never reads Gmail messages'));
});
