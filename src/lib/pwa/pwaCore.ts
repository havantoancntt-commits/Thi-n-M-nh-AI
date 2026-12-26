/**
 * Pure cross-platform PWA detection, install-prompt cadence, and smart auto-update policy.
 * Zero DOM dependencies so all rules can be unit-tested cleanly via node:test.
 */

export type DevicePlatform =
  | 'standalone'
  | 'ios-safari'
  | 'ios-other'
  | 'android-chrome'
  | 'android-webview'
  | 'desktop-chromium'
  | 'desktop-safari'
  | 'desktop-firefox'
  | 'other';

export interface PlatformInfo {
  platform: DevicePlatform;
  isIOS: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  isInAppBrowser: boolean;
  isStandalone: boolean;
  supportsNativeInstallGuide: boolean;
}

export function detectDevicePlatform(
  userAgent: string,
  maxTouchPoints: number = 0,
  isStandalone: boolean = false
): PlatformInfo {
  const ua = (userAgent || '').toLowerCase();
  const isIPadOS = /macintosh/.test(ua) && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  const isAndroid = /android/.test(ua);
  const isMobile = isIOS || isAndroid || /mobile/.test(ua);

  const isInAppBrowser =
    /zalo|fban|fbav|instagram|line\/|micromessenger|wv\)|tiktok|bytedance/i.test(ua);

  if (isStandalone) {
    return {
      platform: 'standalone',
      isIOS,
      isAndroid,
      isMobile,
      isInAppBrowser: false,
      isStandalone: true,
      supportsNativeInstallGuide: false,
    };
  }

  if (isIOS) {
    const isOtherBrowser = /crios|fxios|edgios|opios|duckduckgo/.test(ua) || isInAppBrowser;
    return {
      platform: isOtherBrowser ? 'ios-other' : 'ios-safari',
      isIOS: true,
      isAndroid: false,
      isMobile: true,
      isInAppBrowser,
      isStandalone: false,
      supportsNativeInstallGuide: true,
    };
  }

  if (isAndroid) {
    return {
      platform: isInAppBrowser ? 'android-webview' : 'android-chrome',
      isIOS: false,
      isAndroid: true,
      isMobile: true,
      isInAppBrowser,
      isStandalone: false,
      supportsNativeInstallGuide: true,
    };
  }

  const isChromium = /chrome|chromium|edg\//.test(ua) && !/opr\//.test(ua);
  const isSafari = /safari/.test(ua) && !/chrome|chromium|edg\//.test(ua);
  const isFirefox = /firefox/.test(ua);

  if (isChromium) {
    return {
      platform: 'desktop-chromium',
      isIOS: false,
      isAndroid: false,
      isMobile: false,
      isInAppBrowser: false,
      isStandalone: false,
      supportsNativeInstallGuide: true,
    };
  }
  if (isSafari) {
    return {
      platform: 'desktop-safari',
      isIOS: false,
      isAndroid: false,
      isMobile: false,
      isInAppBrowser: false,
      isStandalone: false,
      supportsNativeInstallGuide: true,
    };
  }
  if (isFirefox) {
    return {
      platform: 'desktop-firefox',
      isIOS: false,
      isAndroid: false,
      isMobile: false,
      isInAppBrowser: false,
      isStandalone: false,
      supportsNativeInstallGuide: false,
    };
  }

  return {
    platform: 'other',
    isIOS: false,
    isAndroid: false,
    isMobile,
    isInAppBrowser,
    isStandalone: false,
    supportsNativeInstallGuide: false,
  };
}

export const INSTALL_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function shouldShowSmartInstallPrompt({
  isInstalled,
  dismissedAtMs,
  nowMs,
  cooldownMs = INSTALL_DISMISS_COOLDOWN_MS,
}: {
  isInstalled: boolean;
  dismissedAtMs: number | null;
  nowMs: number;
  cooldownMs?: number;
}): boolean {
  if (isInstalled) return false;
  if (dismissedAtMs === null || !Number.isFinite(dismissedAtMs)) return true;
  return nowMs - dismissedAtMs >= cooldownMs;
}

export const DEFAULT_UPDATE_CHECK_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes
export const VISIBILITY_UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export function isUpdateCheckDue({
  lastCheckedAtMs,
  nowMs,
  minIntervalMs = VISIBILITY_UPDATE_CHECK_INTERVAL_MS,
}: {
  lastCheckedAtMs: number;
  nowMs: number;
  minIntervalMs?: number;
}): boolean {
  if (!Number.isFinite(lastCheckedAtMs) || lastCheckedAtMs <= 0) return true;
  return nowMs - lastCheckedAtMs >= minIntervalMs;
}
