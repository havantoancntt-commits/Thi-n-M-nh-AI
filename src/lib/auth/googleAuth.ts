/**
 * Client-side Firebase Authentication with GoogleAuthProvider (Gmail direct sign-in).
 * Requests strictly minimal scopes (userinfo.email & userinfo.profile) — never reads Gmail messages.
 * OAuth access tokens are cached exclusively in JS memory (never localStorage/sessionStorage).
 */

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';
import type { Language } from '../types';

export const GOOGLE_SIGN_IN_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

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

export async function signInWithGooglePopup(): Promise<GoogleSignInResult> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? '';
    const idToken = await result.user.getIdToken();
    if (!idToken) {
      throw new Error('MISSING_ID_TOKEN');
    }
    cachedAccessToken = accessToken || null;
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
  try {
    await signOut(auth);
  } catch {
    // Best-effort sign-out; server session token is revoked separately.
  }
}

export function formatGoogleAuthError(err: unknown, lang: Language): string {
  const isVi = lang === 'vi';
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return isVi
        ? 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất. Vui lòng thử lại.'
        : 'The Google sign-in window was closed before completing. Please try again.';
    case 'auth/cancelled-popup-request':
      return isVi
        ? 'Yêu cầu đăng nhập trước đã bị hủy. Vui lòng nhấn đăng nhập lại.'
        : 'The previous sign-in request was cancelled. Please click again.';
    case 'auth/popup-blocked':
      return isVi
        ? 'Trình duyệt đã chặn cửa sổ bật lên (pop-up). Hãy cho phép pop-up cho trang này rồi thử lại.'
        : 'Your browser blocked the sign-in pop-up. Please allow pop-ups and try again.';
    case 'auth/network-request-failed':
      return isVi
        ? 'Không thể kết nối tới Google lúc này. Vui lòng kiểm tra kết nối mạng.'
        : 'Network error while reaching Google. Please check your connection.';
    case 'auth/unauthorized-domain':
      return isVi
        ? 'Tên miền hiện tại chưa được cấp phép cho đăng nhập Google. Vui lòng thử lại trên đường dẫn chính thức của ứng dụng.'
        : 'This domain is not yet authorized for Google sign-in. Please use the app’s official URL.';
    case 'auth/operation-not-allowed':
      return isVi
        ? 'Phương thức đăng nhập Google chưa được kích hoạt trong dự án.'
        : 'Google sign-in is not enabled for this project yet.';
    default:
      return isVi
        ? 'Không thể hoàn tất đăng nhập Google. Vui lòng thử lại hoặc dùng Email & Mật khẩu.'
        : 'Unable to complete Google sign-in. Please try again or use Email & Password.';
  }
}
