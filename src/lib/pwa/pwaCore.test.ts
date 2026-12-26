import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTALL_DISMISS_COOLDOWN_MS,
  detectDevicePlatform,
  isUpdateCheckDue,
  shouldShowSmartInstallPrompt,
} from './pwaCore';

test('detectDevicePlatform distinguishes iOS Safari, iPadOS, Android WebView, and desktop browsers', () => {
  const iosSafari = detectDevicePlatform(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    5,
    false
  );
  assert.equal(iosSafari.platform, 'ios-safari');
  assert.equal(iosSafari.isIOS, true);
  assert.equal(iosSafari.isInAppBrowser, false);

  const ipadOS = detectDevicePlatform(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
    5,
    false
  );
  assert.equal(ipadOS.platform, 'ios-safari');
  assert.equal(ipadOS.isIOS, true);

  const zaloAndroid = detectDevicePlatform(
    'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 Mobile Safari/537.36 Zalo/24.10',
    5,
    false
  );
  assert.equal(zaloAndroid.platform, 'android-webview');
  assert.equal(zaloAndroid.isInAppBrowser, true);

  const standalone = detectDevicePlatform('Mozilla/5.0 (iPhone)', 5, true);
  assert.equal(standalone.platform, 'standalone');
  assert.equal(standalone.isStandalone, true);

  const desktopMacSafari = detectDevicePlatform(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15',
    0,
    false
  );
  assert.equal(desktopMacSafari.platform, 'desktop-safari');
});

test('shouldShowSmartInstallPrompt respects installed flag and 7-day cooldown', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(shouldShowSmartInstallPrompt({ isInstalled: true, dismissedAtMs: null, nowMs: t0 }), false);
  assert.equal(shouldShowSmartInstallPrompt({ isInstalled: false, dismissedAtMs: null, nowMs: t0 }), true);
  assert.equal(
    shouldShowSmartInstallPrompt({ isInstalled: false, dismissedAtMs: t0, nowMs: t0 + 1000 }),
    false
  );
  assert.equal(
    shouldShowSmartInstallPrompt({
      isInstalled: false,
      dismissedAtMs: t0,
      nowMs: t0 + INSTALL_DISMISS_COOLDOWN_MS + 1,
    }),
    true
  );
});

test('isUpdateCheckDue throttles redundant network update checks accurately', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(isUpdateCheckDue({ lastCheckedAtMs: 0, nowMs: t0 }), true);
  assert.equal(isUpdateCheckDue({ lastCheckedAtMs: t0, nowMs: t0 + 30_000, minIntervalMs: 300_000 }), false);
  assert.equal(isUpdateCheckDue({ lastCheckedAtMs: t0, nowMs: t0 + 301_000, minIntervalMs: 300_000 }), true);
});
