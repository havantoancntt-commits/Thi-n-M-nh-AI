import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTALL_DISMISS_COOLDOWN_MS,
  buildAndroidChromeIntentUrl,
  detectDevicePlatform,
  detectInAppBrowserInfo,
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
  assert.equal(iosSafari.inAppBrowser, null);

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
  assert.equal(zaloAndroid.inAppBrowser?.appName, 'Zalo');
  assert.equal(zaloAndroid.inAppBrowser?.menuSymbol, '⋮');

  const standalone = detectDevicePlatform('Mozilla/5.0 (iPhone)', 5, true);
  assert.equal(standalone.platform, 'standalone');
  assert.equal(standalone.isStandalone, true);
  assert.equal(standalone.inAppBrowser, null);

  const desktopMacSafari = detectDevicePlatform(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15',
    0,
    false
  );
  assert.equal(desktopMacSafari.platform, 'desktop-safari');
});

test('detectInAppBrowserInfo identifies TikTok horizontal ••• menu accurately on Android and iOS', () => {
  const tiktokAndroid = detectInAppBrowserInfo(
    'Mozilla/5.0 (Linux; Android 15; SM-S938B; wv) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36 musical_ly_360204 BytedanceWebview/d8a21c6',
    5
  );
  assert.ok(tiktokAndroid);
  assert.equal(tiktokAndroid.appName, 'TikTok');
  assert.equal(tiktokAndroid.menuGlyph, 'horizontal');
  assert.equal(tiktokAndroid.menuSymbol, '•••');
  assert.equal(tiktokAndroid.targetBrowser, 'Chrome');

  const tiktokIOS = detectInAppBrowserInfo(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 ByteLocale/vi TikTok 36.2.0',
    5
  );
  assert.ok(tiktokIOS);
  assert.equal(tiktokIOS.appName, 'TikTok');
  assert.equal(tiktokIOS.menuSymbol, '•••');
  assert.equal(tiktokIOS.targetBrowser, 'Safari');

  const fbAndroid = detectInAppBrowserInfo(
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 [FBAN/FB4A;FBAV/475.0;]',
    5
  );
  assert.ok(fbAndroid);
  assert.equal(fbAndroid.appName, 'Facebook');
  assert.equal(fbAndroid.menuSymbol, '⋮');

  const genericWebview = detectInAppBrowserInfo(
    'Mozilla/5.0 (Linux; Android 13; SM-A546E; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36',
    5
  );
  assert.ok(genericWebview);
  assert.equal(genericWebview.id, 'webview');
  assert.equal(genericWebview.menuSymbol, '•••');

  const normalChrome = detectInAppBrowserInfo(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
    5
  );
  assert.equal(normalChrome, null);
});

test('buildAndroidChromeIntentUrl generates safe Chrome intent URL for https/http only', () => {
  const intent = buildAndroidChromeIntentUrl('https://thienmenhai.vercel.app/?screen=dashboard');
  assert.ok(intent);
  assert.equal(
    intent.startsWith('intent://thienmenhai.vercel.app/?screen=dashboard#Intent;scheme=https;package=com.android.chrome;'),
    true
  );
  assert.equal(buildAndroidChromeIntentUrl('javascript:alert(1)'), null);
  assert.equal(buildAndroidChromeIntentUrl('not-a-url'), null);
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
