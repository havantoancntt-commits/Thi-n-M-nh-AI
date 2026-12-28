/**
 * Client-side Firebase Authentication with GoogleAuthProvider (Gmail direct sign-in).
 * Requests strictly minimal scopes (userinfo.email & userinfo.profile) — never reads Gmail messages.
 * Optimized for custom production domains (e.g., https://thienmenhai.vercel.app/),
 * mobile browsers, installed PWAs, and Vietnamese in-app WebViews (Zalo/Facebook/TikTok).
 * OAuth access tokens are cached exclusively in JS memory (never localStorage/sessionStorage).
 */

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import defaultFirebaseConfig from '../../../firebase-applet-config.json';
import type { Language } from '../types';
import { detectInAppBrowserInfo } from '../pwa/pwaCore';

export const GOOGLE_SIGN_IN_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

export const REDIRECT_PENDING_KEY = 'tm_google_redirect_pending';
// Non-secret boolean UI hint only (never stores tokens, email, or personal info).
// Lets the app skip loading Firebase on reload for anonymous guests while silently
// restoring persisted Google sessions for signed-in users.
export const GOOGLE_SESSION_HINT_KEY = 'tm_has_google_session';

// Optional Vercel VITE_FIREBASE_* overrides with safe fallback to firebase-applet-config.json
const env = import.meta.env as Record<string, string | undefined>;
const resolvedFirebaseConfig = {
  ...defaultFirebaseConfig,
  apiKey: env.VITE_FIREBASE_API_KEY?.trim() || defaultFirebaseConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || defaultFirebaseConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() || defaultFirebaseConfig.projectId,
  appId: env.VITE_FIREBASE_APP_ID?.trim() || defaultFirebaseConfig.appId,
};

export const FIREBASE_PROJECT_ID = resolvedFirebaseConfig.projectId;
export const FIREBASE_AUTHORIZED_DOMAINS_URL = `https://console.firebase.google.com/project/${encodeURIComponent(
  FIREBASE_PROJECT_ID
)}/authentication/settings`;

const app = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);
const auth = getAuth(app);

// Initialize persistence with safe fallback chain for strict mobile/private browsers (Samsung Internet, Safari ITP).
let persistencePromise: Promise<void> | null = null;
function ensurePersistenceReady(): Promise<void> {
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserLocalPersistence)
      .catch(() => setPersistence(auth, browserSessionPersistence))
      .catch(() => setPersistence(auth, inMemoryPersistence))
      .catch(() => {});
  }
  return persistencePromise;
}
void ensurePersistenceReady();

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_SIGN_IN_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface GoogleSignInResult {
  firebaseUser: User;
  accessToken: string;
  idToken: string;
}

export interface GoogleAuthErrorInfo {
  code: string;
  message: string;
  hostname: string;
  isUnauthorizedDomain: boolean;
  isPopupBlocked: boolean;
  isInAppBrowser: boolean;
  shouldOfferRedirectFallback: boolean;
  isSamsungInternet: boolean;
  authorizedDomainsUrl: string;
}

export function isSamsungInternetBrowser(ua?: string): boolean {
  const source = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /SamsungBrowser/i.test(source);
}

export function getCurrentHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

export function isTopLevelWindow(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/**
 * Detects restricted social in-app WebViews common in Vietnam (Zalo, Facebook, Messenger, TikTok, Instagram)
 * where Google OAuth rejects sign-in with 403 disallowed_useragent.
 */
export function detectInAppBrowser(): string | null {
  if (typeof navigator === 'undefined') return null;
  const info = detectInAppBrowserInfo(navigator.userAgent || '', navigator.maxTouchPoints || 0);
  return info ? info.appName : null;
}

export function hasPendingGoogleRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function hasGoogleSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(GOOGLE_SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGoogleSessionHint(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) window.localStorage.setItem(GOOGLE_SESSION_HINT_KEY, '1');
    else window.localStorage.removeItem(GOOGLE_SESSION_HINT_KEY);
  } catch {
    // ignore storage errors in private/restricted WebViews
  }
}

/**
 * Waits for Firebase Auth to finish hydrating its persisted IndexedDB session
 * on page reload and returns a fresh verified ID token without storing tokens in Web Storage.
 */
export async function waitForGoogleSessionIdToken(
  timeoutMs = 7000
): Promise<{ idToken: string; email: string | null } | null> {
  if (auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) return { idToken, email: auth.currentUser.email };
    } catch {
      return null;
    }
  }

  return new Promise((resolve) => {
    let settled = false;
    let unsubscribe = () => {};
    const finish = (val: { idToken: string; email: string | null } | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      unsubscribe();
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        finish(null);
        return;
      }
      try {
        const idToken = await user.getIdToken();
        if (idToken) finish({ idToken, email: user.email });
        else finish(null);
      } catch {
        finish(null);
      }
    });
  });
}

export async function getFreshGoogleIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return (await auth.currentUser.getIdToken(forceRefresh)) || null;
  } catch {
    return null;
  }
}

function setPendingGoogleRedirect(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) window.sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    else window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {
    // ignore storage errors in private mode
  }
}

export function initGoogleAuth(
  onAuthReady?: (user: User, accessToken: string | null) => void,
  onSignedOut?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (!isSigningIn && onAuthReady) {
        onAuthReady(user, cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      if (onSignedOut) onSignedOut();
    }
  });
}

export async function signInWithGooglePopup(lang: Language = 'vi'): Promise<GoogleSignInResult> {
  isSigningIn = true;
  auth.languageCode = lang;
  await ensurePersistenceReady();
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? '';
    const idToken = await result.user.getIdToken();
    if (!idToken) {
      throw Object.assign(new Error('MISSING_ID_TOKEN'), { code: 'MISSING_ID_TOKEN' });
    }
    cachedAccessToken = accessToken || null;
    setPendingGoogleRedirect(false);
    setGoogleSessionHint(true);
    return {
      firebaseUser: result.user,
      accessToken,
      idToken,
    };
  } finally {
    isSigningIn = false;
  }
}

/**
 * Starts full-page redirect Google Sign-In for top-level production domains
 * (e.g., https://thienmenhai.vercel.app/) and installed PWAs where pop-ups may be blocked.
 */
export async function startGoogleRedirectSignIn(lang: Language = 'vi'): Promise<void> {
  if (!isTopLevelWindow()) {
    throw Object.assign(new Error('REDIRECT_REQUIRES_TOP_LEVEL'), {
      code: 'auth/popup-blocked',
    });
  }
  auth.languageCode = lang;
  await ensurePersistenceReady();
  setPendingGoogleRedirect(true);
  try {
    await signInWithRedirect(auth, provider);
  } catch (err) {
    setPendingGoogleRedirect(false);
    throw err;
  }
}

/**
 * Completes a previously initiated Google redirect sign-in on app load.
 * No-ops immediately if no redirect was initiated in this tab.
 */
export async function consumeGoogleRedirectResult(): Promise<GoogleSignInResult | null> {
  if (!hasPendingGoogleRedirect()) return null;
  setPendingGoogleRedirect(false);
  isSigningIn = true;
  await ensurePersistenceReady();
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? '';
    const idToken = await result.user.getIdToken();
    if (!idToken) return null;
    cachedAccessToken = accessToken || null;
    setGoogleSessionHint(true);
    return {
      firebaseUser: result.user,
      accessToken,
      idToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  setPendingGoogleRedirect(false);
  setGoogleSessionHint(false);
  try {
    await signOut(auth);
  } catch {
    // Best-effort sign-out; server session token is revoked separately.
  }
}

export function extractGoogleAuthErrorInfo(err: unknown, lang: Language): GoogleAuthErrorInfo {
  const isVi = lang === 'vi';
  const hostname = getCurrentHostname();
  const code =
    typeof err === 'object' && err && 'code' in err
      ? String((err as { code?: unknown }).code)
      : err instanceof Error && err.message
        ? err.message.slice(0, 64)
        : 'unknown';
  const inApp = Boolean(detectInAppBrowser());
  const samsung = isSamsungInternetBrowser();
  const redirectFallbackCodes = new Set([
    'auth/popup-blocked',
    'auth/internal-error',
    'auth/web-storage-unsupported',
    'auth/operation-not-supported-in-this-environment',
    'auth/missing-initial-state',
    'auth/popup-closed-by-user',
    'auth/cancelled-popup-request',
  ]);

  const base: Omit<GoogleAuthErrorInfo, 'message'> = {
    code,
    hostname,
    isUnauthorizedDomain: code === 'auth/unauthorized-domain',
    isPopupBlocked: code === 'auth/popup-blocked',
    isInAppBrowser: inApp || code === 'auth/web-storage-unsupported',
    shouldOfferRedirectFallback: !inApp && redirectFallbackCodes.has(code),
    isSamsungInternet: samsung,
    authorizedDomainsUrl: FIREBASE_AUTHORIZED_DOMAINS_URL,
  };

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        ...base,
        message: isVi
          ? 'Cửa sổ đăng nhập Google đã đóng trước khi hoàn tất. Bạn có thể thử lại hoặc dùng đăng nhập toàn màn hình bên dưới.'
          : 'The Google sign-in window closed before completing. Try again or use full-screen sign-in below.',
      };
    case 'auth/cancelled-popup-request':
      return {
        ...base,
        message: isVi
          ? 'Yêu cầu đăng nhập trước đã bị hủy. Vui lòng nhấn thử lại hoặc chọn đăng nhập toàn màn hình.'
          : 'The previous sign-in request was cancelled. Please retry or use full-screen sign-in.',
      };
    case 'auth/popup-blocked':
      return {
        ...base,
        message: isVi
          ? 'Trình duyệt đã chặn cửa sổ bật lên (pop-up). Chạm nút đăng nhập toàn màn hình bên dưới để vào bằng Gmail.'
          : 'Your browser blocked the sign-in pop-up. Tap full-screen sign-in below to continue with Google.',
      };
    case 'auth/internal-error':
      return {
        ...base,
        message: isVi
          ? samsung
            ? 'Trình duyệt Samsung Internet đã chặn phiên pop-up Google. Hãy bấm “Đăng nhập toàn màn hình” bên dưới hoặc mở bằng Chrome.'
            : 'Kết nối cửa sổ pop-up Google bị trình duyệt chặn tạm thời. Hãy bấm “Đăng nhập toàn màn hình” bên dưới để hoàn tất.'
          : samsung
            ? 'Samsung Internet blocked the Google pop-up session. Tap “Full-screen sign-in” below or open in Chrome.'
            : 'Your browser blocked the Google pop-up handshake. Tap “Full-screen sign-in” below to continue.',
      };
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/missing-initial-state':
      return {
        ...base,
        message: isVi
          ? 'Trình duyệt đang giới hạn bộ nhớ tạm/cookie cho cửa sổ pop-up. Hãy thử “Đăng nhập toàn màn hình” hoặc tắt chế độ ẩn danh.'
          : 'Browser storage/cookies are restricted for pop-ups. Try full-screen sign-in or exit private browsing.',
      };
    case 'auth/network-request-failed':
      return {
        ...base,
        message: isVi
          ? 'Không thể kết nối tới máy chủ Google lúc này. Vui lòng kiểm tra kết nối mạng (Wi-Fi / 4G).'
          : 'Network error while reaching Google. Please check your Wi-Fi or mobile connection.',
      };
    case 'auth/too-many-requests':
      return {
        ...base,
        message: isVi
          ? 'Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng đợi khoảng 1 phút rồi thử lại.'
          : 'Too many sign-in attempts in a row. Please wait about a minute and try again.',
      };
    case 'auth/unauthorized-domain':
      return {
        ...base,
        message: isVi
          ? `Tên miền ${hostname || 'hiện tại'} chưa có trong danh sách Authorized domains của Firebase Authentication.`
          : `Domain ${hostname || 'current'} is not yet listed in Firebase Authentication Authorized domains.`,
      };
    case 'auth/operation-not-allowed':
      return {
        ...base,
        message: isVi
          ? 'Phương thức đăng nhập Google chưa được kích hoạt trong dự án Firebase.'
          : 'Google sign-in is not enabled for this Firebase project yet.',
      };
    case 'auth/invalid-api-key':
    case 'auth/auth-domain-config-required':
      return {
        ...base,
        message: isVi
          ? 'Cấu hình khóa xác thực Google chưa khớp với tên miền hiện tại.'
          : 'Google authentication configuration does not match the current domain.',
      };
    case 'auth/user-disabled':
      return {
        ...base,
        message: isVi
          ? 'Tài khoản Google này hiện đang bị vô hiệu hóa.'
          : 'This Google account is currently disabled.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        ...base,
        message: isVi
          ? 'Email này đã được đăng ký bằng phương thức khác. Vui lòng đăng nhập bằng Email & Mật khẩu.'
          : 'An account already exists with this email using a different sign-in method.',
      };
    default:
      return {
        ...base,
        shouldOfferRedirectFallback: !inApp,
        message: isVi
          ? `Không thể hoàn tất đăng nhập Google (${code}). Bạn có thể thử “Đăng nhập toàn màn hình” bên dưới hoặc dùng Email & Mật khẩu.`
          : `Unable to complete Google sign-in (${code}). Try “Full-screen sign-in” below or use Email & Password.`,
      };
  }
}

export function formatGoogleAuthError(err: unknown, lang: Language): string {
  return extractGoogleAuthErrorInfo(err, lang).message;
}
