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
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import defaultFirebaseConfig from '../../../firebase-applet-config.json';
import type { Language } from '../types';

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
// Explicitly keep Google auth session across page refreshes & PWA relaunches (IndexedDB).
void setPersistence(auth, browserLocalPersistence).catch(() => {});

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
  authorizedDomainsUrl: string;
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
  const ua = navigator.userAgent || '';
  if (/Zalo/i.test(ua)) return 'Zalo';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook / Messenger';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) return 'TikTok';
  if (/Line\//i.test(ua)) return 'LINE';
  return null;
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

export async function getFreshGoogleIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return (await auth.currentUser.getIdToken()) || null;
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
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? '';
    const idToken = await result.user.getIdToken();
    if (!idToken) {
      throw new Error('MISSING_ID_TOKEN');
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
    typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const inApp = Boolean(detectInAppBrowser());

  const base = {
    code,
    hostname,
    isUnauthorizedDomain: code === 'auth/unauthorized-domain',
    isPopupBlocked: code === 'auth/popup-blocked',
    isInAppBrowser: inApp || code === 'auth/web-storage-unsupported',
    authorizedDomainsUrl: FIREBASE_AUTHORIZED_DOMAINS_URL,
  };

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        ...base,
        message: isVi
          ? 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất. Vui lòng thử lại.'
          : 'The Google sign-in window was closed before completing. Please try again.',
      };
    case 'auth/cancelled-popup-request':
      return {
        ...base,
        message: isVi
          ? 'Yêu cầu đăng nhập trước đã bị hủy. Vui lòng nhấn đăng nhập lại.'
          : 'The previous sign-in request was cancelled. Please click again.',
      };
    case 'auth/popup-blocked':
      return {
        ...base,
        message: isVi
          ? 'Trình duyệt đã chặn cửa sổ bật lên (pop-up). Bạn có thể chuyển sang chế độ đăng nhập toàn màn hình bên dưới.'
          : 'Your browser blocked the sign-in pop-up. Switch to full-screen redirect sign-in below.',
      };
    case 'auth/network-request-failed':
      return {
        ...base,
        message: isVi
          ? 'Không thể kết nối tới Google lúc này. Vui lòng kiểm tra kết nối mạng.'
          : 'Network error while reaching Google. Please check your connection.',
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
    default:
      return {
        ...base,
        message: isVi
          ? 'Không thể hoàn tất đăng nhập Google. Vui lòng thử lại hoặc dùng Email & Mật khẩu.'
          : 'Unable to complete Google sign-in. Please try again or use Email & Password.',
      };
  }
}

export function formatGoogleAuthError(err: unknown, lang: Language): string {
  return extractGoogleAuthErrorInfo(err, lang).message;
}
