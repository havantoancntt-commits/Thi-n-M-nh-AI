/**
 * Pure, deterministic smart Gmail sign-in suggestion logic.
 * Respects user privacy, avoids aggressive nagging, and tailors value propositions
 * honestly to the exact capabilities unlocked by signing in with Google (Gmail).
 */

import type { Language, ScreenId } from '../types';

export interface GmailPromptContext {
  priority: 'high' | 'normal';
  eyebrowVi: string;
  eyebrowEn: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  benefitsVi: [string, string, string];
  benefitsEn: [string, string, string];
}

export interface GmailPromptDismissState {
  dismissedAt: number;
  cooldownMs: number;
}

export const GMAIL_PROMPT_STORAGE_KEY = 'tm_smart_gmail_prompt_v1';
export const DEFAULT_DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours
export const LATER_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

const HIGH_INTENT_SCREENS = new Set<ScreenId>([
  'council',
  'forecast',
  'profile',
]);

/**
 * Returns honest, screen-specific value messaging describing what signing in with Gmail unlocks.
 */
export function getGmailPromptContext(screen: ScreenId): GmailPromptContext {
  if (screen === 'council' || screen === 'forecast') {
    return {
      priority: 'high',
      eyebrowVi: 'Mở Khóa Toàn Bộ Tính Năng',
      eyebrowEn: 'Unlock Full Access',
      titleVi: 'Đăng nhập Gmail để kích hoạt Hội Đồng AI & Dự Báo',
      titleEn: 'Sign in with Google to unlock AI Council & Forecasts',
      descriptionVi:
        'Các phiên phân tích đa mô hình, lưu lịch sử dự báo và kiểm chứng độ chính xác Brier cần gắn với tài khoản cá nhân để bảo mật và đồng bộ xuyên thiết bị.',
      descriptionEn:
        'Multi-model council sessions, forecast journals, and verified Brier tracking require an account for security and cross-device sync.',
      benefitsVi: [
        'Mở khóa Hội Đồng AI & nhật ký dự báo',
        'Lưu lịch sử kiểm chứng độ chính xác',
        'Đồng bộ an toàn trên mọi thiết bị',
      ],
      benefitsEn: [
        'Full AI Council & forecast journal',
        'Verified Brier accuracy history',
        'Secure sync across all devices',
      ],
    };
  }

  if (screen === 'bio-pulse') {
    return {
      priority: 'normal',
      eyebrowVi: 'Lưu Chuẩn Nhịp Cá Nhân',
      eyebrowEn: 'Save Your Pulse Baseline',
      titleVi: 'Đăng nhập Gmail để lưu lịch sử nhịp tim & tĩnh tại dài hạn',
      titleEn: 'Sign in with Google to keep your pulse history safe',
      descriptionVi:
        'Khi dùng chế độ khách, dữ liệu đo chỉ lưu tạm trên trình duyệt này. Đăng nhập Gmail giúp bạn theo dõi xu hướng trước/sau thiền trọn vẹn và mở toàn bộ 35 module.',
      descriptionEn:
        'Guest readings live only in this browser. Sign in with Google to preserve pre/post calm trends and unlock all 35 intelligence modules.',
      benefitsVi: [
        'Giữ vững chuẩn nhịp tim & HRV cá nhân',
        'Theo dõi hiệu quả Trước → Sau thiền',
        'Mở khóa trọn bộ 35 module & đồng bộ',
      ],
      benefitsEn: [
        'Keep personal BPM & HRV baseline',
        'Track Pre → Post Sanctuary gains',
        'Unlock all 35 modules & sync',
      ],
    };
  }

  if (screen === 'element-lens' || screen === 'sky-dome' || screen === 'solar-compass') {
    return {
      priority: 'normal',
      eyebrowVi: 'Đồng Bộ Cá Nhân Hóa',
      eyebrowEn: 'Sync Your Insights',
      titleVi: 'Đăng nhập Gmail để lưu bảng màu & cấu hình bản mệnh riêng',
      titleEn: 'Sign in with Google to sync saved palettes & sky charts',
      descriptionVi:
        'Tự động giữ lại bảng phối Ngũ Hành yêu thích, hồ sơ ngày sinh và truy cập đầy đủ công cụ phân tích cao cấp trên cả điện thoại lẫn máy tính.',
      descriptionEn:
        'Keep your saved Five-Element palettes, birth profile, and full advanced modules synchronized across mobile and desktop.',
      benefitsVi: [
        'Lưu vĩnh viễn bảng màu & góc phong thủy',
        'Đồng bộ lá số với Vòm Sao Thực Tại AR',
        'Sử dụng trọn bộ 35 module miễn phí',
      ],
      benefitsEn: [
        'Preserve saved palettes & directions',
        'Sync natal chart to AR Sky Dome',
        'Access all 35 modules seamlessly',
      ],
    };
  }

  if (
    screen === 'bat-tu' ||
    screen === 'tu-vi' ||
    screen === 'astrology' ||
    screen === 'numerology' ||
    screen === 'birth-input' ||
    screen === 'birth-chart' ||
    screen === 'profile'
  ) {
    return {
      priority: screen === 'profile' ? 'high' : 'normal',
      eyebrowVi: 'Bảo Toàn Hồ Sơ Bản Mệnh',
      eyebrowEn: 'Preserve Your Profile',
      titleVi: 'Đăng nhập Gmail để sao lưu & đồng bộ mọi thiết bị',
      titleEn: 'Sign in with Google to back up & sync across devices',
      descriptionVi:
        'Hồ sơ sinh đã được lưu bền vững trên thiết bị này. Liên kết Gmail một chạm để sao lưu đám mây, chuyển đổi mượt mà điện thoại / máy tính và mở khóa Hội Đồng AI.',
      descriptionEn:
        'Your birth details are already saved safely on this device. Connect Google in one tap for cloud backup across devices and AI Council access.',
      benefitsVi: [
        'Sao lưu lá số Bát Tự, Tử Vi & Bản đồ sao',
        'Mở khóa Hội Đồng AI & nhắc lịch hàng ngày',
        'Chuyển đổi mượt mà điện thoại / máy tính',
      ],
      benefitsEn: [
        'Back up Bát Tự, Tử Vi & Natal charts',
        'Unlock AI Council & daily reminders',
        'Seamless mobile & desktop continuity',
      ],
    };
  }

  return {
    priority: 'normal',
    eyebrowVi: 'Trải Nghiệm Trọn Vẹn',
    eyebrowEn: 'Complete Experience',
    titleVi: 'Đăng nhập Gmail để sử dụng toàn bộ 35 chức năng',
    titleEn: 'Sign in with Google to unlock all 35 modules',
    descriptionVi:
      'Một chạm bằng Gmail giúp mở khóa Hội Đồng AI, lưu nhật ký dự báo, nhắc lịch hàng ngày và đồng bộ an toàn toàn bộ hồ sơ của bạn.',
    descriptionEn:
      'One tap with Google unlocks AI Council, forecast journals, daily reminders, and secure cross-device backup for your entire profile.',
    benefitsVi: [
      'Mở khóa Hội Đồng AI & Dòng dự báo',
      'Lưu dữ liệu & lá số vĩnh viễn an toàn',
      'Nhận nhắc lịch năng lượng mỗi ngày',
    ],
    benefitsEn: [
      'Unlock AI Council & Forecast timeline',
      'Back up charts & history securely',
      'Receive daily energy reminders',
    ],
  };
}

/**
 * Decides intelligently whether the contextual Gmail prompt should appear right now.
 * Never nags signed-in users, honors dismissal cooldowns, and waits for genuine engagement
 * on open browsing modules while showing immediately on account-required screens.
 */
export function shouldShowSmartGmailPrompt(params: {
  isAuthenticated: boolean;
  screen: ScreenId;
  exploredCount: number;
  hasBirth: boolean;
  dismissedInSession: boolean;
  dismissState: GmailPromptDismissState | null;
  nowMs?: number;
}): boolean {
  const {
    isAuthenticated,
    screen,
    exploredCount,
    hasBirth,
    dismissedInSession,
    dismissState,
    nowMs = Date.now(),
  } = params;

  if (isAuthenticated) return false;
  if (dismissedInSession) return false;

  const isHighIntent = HIGH_INTENT_SCREENS.has(screen);

  // Respect persisted cooldown unless user intentionally opens a high-intent auth-needed screen
  if (dismissState && !isHighIntent) {
    if (nowMs - dismissState.dismissedAt < dismissState.cooldownMs) {
      return false;
    }
  }

  if (isHighIntent) return true;

  // On open modules, appear smartly after user actually engages (2+ modules explored or entered birth profile)
  return exploredCount >= 2 || hasBirth;
}

export function getGmailPrivacyLine(lang: Language): string {
  return lang === 'vi'
    ? 'Chỉ xác thực email & tên hiển thị — tuyệt đối không đọc thư Gmail.'
    : 'Verifies only your email & display name — never reads Gmail messages.';
}

export function loadGmailPromptDismissState(): GmailPromptDismissState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GMAIL_PROMPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.dismissedAt !== 'number' ||
      typeof parsed.cooldownMs !== 'number'
    ) {
      return null;
    }
    return parsed as GmailPromptDismissState;
  } catch {
    return null;
  }
}

export function saveGmailPromptDismissState(
  cooldownMs: number = DEFAULT_DISMISS_COOLDOWN_MS,
  nowMs: number = Date.now()
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GMAIL_PROMPT_STORAGE_KEY,
      JSON.stringify({ dismissedAt: nowMs, cooldownMs })
    );
  } catch {
    // ignore storage quota errors
  }
}
