/**
 * Pure cross-platform PWA detection, in-app browser identification,
 * install-prompt cadence, and smart auto-update policy.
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

export interface InAppBrowserInfo {
  id: 'tiktok' | 'zalo' | 'facebook' | 'messenger' | 'instagram' | 'line' | 'telegram' | 'wechat' | 'webview';
  appName: string;
  /** 'horizontal' for ••• (e.g. TikTok, iOS social apps), 'vertical' for ⋮ (e.g. Android Zalo/FB). */
  menuGlyph: 'horizontal' | 'vertical';
  menuSymbol: '•••' | '⋮';
  targetBrowser: 'Safari' | 'Chrome';
  openActionVi: string;
  openActionEn: string;
  headerTitleVi: string;
  headerTitleEn: string;
}

export interface PlatformInfo {
  platform: DevicePlatform;
  isIOS: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  isInAppBrowser: boolean;
  inAppBrowser: InAppBrowserInfo | null;
  isStandalone: boolean;
  supportsNativeInstallGuide: boolean;
}

/**
 * Identifies restricted social/messaging in-app browsers common globally and in Vietnam
 * (TikTok, Zalo, Facebook, Messenger, Instagram, LINE, Telegram, WeChat, generic Android WebView)
 * where Google Sign-In, PWA installation, and Web Push are blocked or degraded.
 */
export function detectInAppBrowserInfo(
  userAgent: string,
  maxTouchPoints: number = 0
): InAppBrowserInfo | null {
  const ua = userAgent || '';
  const lower = ua.toLowerCase();
  const isIPadOS = /macintosh/.test(lower) && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(lower) || isIPadOS;
  const targetBrowser: 'Safari' | 'Chrome' = isIOS ? 'Safari' : 'Chrome';

  // TikTok uses ByteDance WebView identifiers across Android & iOS (horizontal ••• in top-right)
  if (/tiktok|bytedancewebview|musical_ly|bytelocale|trill|aweme|appname\/musical_ly/i.test(ua)) {
    return {
      id: 'tiktok',
      appName: 'TikTok',
      menuGlyph: 'horizontal',
      menuSymbol: '•••',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng trình duyệt (Safari)' : 'Mở bằng trình duyệt',
      openActionEn: isIOS ? 'Open in Browser (Safari)' : 'Open in browser',
      headerTitleVi: 'Trình duyệt web',
      headerTitleEn: 'Web browser',
    };
  }

  if (/zalo/i.test(ua)) {
    return {
      id: 'zalo',
      appName: 'Zalo',
      menuGlyph: isIOS ? 'horizontal' : 'vertical',
      menuSymbol: isIOS ? '•••' : '⋮',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in browser',
      headerTitleVi: 'Zalo Web',
      headerTitleEn: 'Zalo Browser',
    };
  }

  if (/messenger|orca-android|fb_iab\/messenger/i.test(ua)) {
    return {
      id: 'messenger',
      appName: 'Messenger',
      menuGlyph: isIOS ? 'horizontal' : 'vertical',
      menuSymbol: isIOS ? '•••' : '⋮',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt bên ngoài',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in external browser',
      headerTitleVi: 'Messenger',
      headerTitleEn: 'Messenger',
    };
  }

  if (/fban|fbav|fb_iab|fbios|facebook/i.test(ua)) {
    return {
      id: 'facebook',
      appName: 'Facebook',
      menuGlyph: isIOS ? 'horizontal' : 'vertical',
      menuSymbol: isIOS ? '•••' : '⋮',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt bên ngoài',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in external browser',
      headerTitleVi: 'Facebook',
      headerTitleEn: 'Facebook',
    };
  }

  if (/instagram/i.test(ua)) {
    return {
      id: 'instagram',
      appName: 'Instagram',
      menuGlyph: isIOS ? 'horizontal' : 'vertical',
      menuSymbol: isIOS ? '•••' : '⋮',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt bên ngoài',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in external browser',
      headerTitleVi: 'Instagram',
      headerTitleEn: 'Instagram',
    };
  }

  if (/line\//i.test(ua)) {
    return {
      id: 'line',
      appName: 'LINE',
      menuGlyph: 'vertical',
      menuSymbol: '⋮',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt mặc định',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in default browser',
      headerTitleVi: 'LINE',
      headerTitleEn: 'LINE',
    };
  }

  if (/telegram/i.test(ua)) {
    return {
      id: 'telegram',
      appName: 'Telegram',
      menuGlyph: 'vertical',
      menuSymbol: '⋮',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng Chrome',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in Chrome',
      headerTitleVi: 'Telegram',
      headerTitleEn: 'Telegram',
    };
  }

  if (/micromessenger/i.test(ua)) {
    return {
      id: 'wechat',
      appName: 'WeChat',
      menuGlyph: 'horizontal',
      menuSymbol: '•••',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in browser',
      headerTitleVi: 'WeChat',
      headerTitleEn: 'WeChat',
    };
  }

  // Generic Android/iOS embedded WebView fallback (e.g. wv) token)
  if (/; wv\)|\bwv\)|webview/i.test(ua)) {
    return {
      id: 'webview',
      appName: 'ứng dụng khác',
      menuGlyph: 'horizontal',
      menuSymbol: '•••',
      targetBrowser,
      openActionVi: isIOS ? 'Mở bằng Safari' : 'Mở bằng trình duyệt',
      openActionEn: isIOS ? 'Open in Safari' : 'Open in browser',
      headerTitleVi: 'Trình duyệt web',
      headerTitleEn: 'Web browser',
    };
  }

  return null;
}

/**
 * Builds an Android Chrome Intent URL to launch the current page directly in Chrome
 * from in-app browsers that permit external intents. Returns null for non-HTTPS/non-HTTP URLs.
 */
export function buildAndroidChromeIntentUrl(currentUrl: string): string | null {
  try {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const scheme = parsed.protocol.replace(':', '');
    const pathAndQuery = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    const fallback = encodeURIComponent(currentUrl);
    return `intent://${pathAndQuery}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
  } catch {
    return null;
  }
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

  if (isStandalone) {
    return {
      platform: 'standalone',
      isIOS,
      isAndroid,
      isMobile,
      isInAppBrowser: false,
      inAppBrowser: null,
      isStandalone: true,
      supportsNativeInstallGuide: false,
    };
  }

  const inAppBrowser = detectInAppBrowserInfo(userAgent, maxTouchPoints);
  const isInAppBrowser = inAppBrowser !== null;

  if (isIOS) {
    const isOtherBrowser = /crios|fxios|edgios|opios|duckduckgo/.test(ua) || isInAppBrowser;
    return {
      platform: isOtherBrowser ? 'ios-other' : 'ios-safari',
      isIOS: true,
      isAndroid: false,
      isMobile: true,
      isInAppBrowser,
      inAppBrowser,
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
      inAppBrowser,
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
      inAppBrowser: null,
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
      inAppBrowser: null,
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
      inAppBrowser: null,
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
    inAppBrowser,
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
