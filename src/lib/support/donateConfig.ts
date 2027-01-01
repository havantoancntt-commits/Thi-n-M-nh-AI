import type { Language } from '../types';

/**
 * Official voluntary support account details for Thiên Mệnh AI.
 * Strictly non-commercial research & infrastructure patronage — NOT charity fundraising (NĐ 93/2021)
 * and NOT fees for spiritual services or fortune-telling (Điều 320 BLHS / NĐ 38/2021).
 */
export const DONATE_INFO = {
  bankName: 'Vietcombank',
  bankShort: 'VCB',
  accountNumber: '0501000160764',
  accountName: 'HA VAN TOAN',
  zalopayPhone: '0974313633',
  zalopayName: 'HA VAN TOAN',
  transferMemo: 'UNG HO THIEN MENH AI',
} as const;

export const MAX_DONATE_VND = 500_000_000;
export const MAX_VIETQR_MEMO_LEN = 50;
export const SUPPORT_SNOOZE_STORAGE_PREFIX = 'tm_support_snooze_v1_';
export const DEFAULT_DISMISS_SNOOZE_DAYS = 7;
export const DEFAULT_DONATED_SNOOZE_DAYS = 30;

export type DonateChannel = 'vcb' | 'zalopay';

export interface DonateTier {
  value: number;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
  impactVi: string;
  impactEn: string;
}

/**
 * Transparent infrastructure-impact anchors (strictly secular, zero spiritual promises, zero fake numbers).
 */
export const DONATE_TIERS: readonly DonateTier[] = [
  {
    value: 0,
    labelVi: 'Tự nhập',
    labelEn: 'Custom',
    shortVi: 'Bất kỳ',
    shortEn: 'Any amount',
    impactVi: 'Mọi mức đóng góp tự nguyện đều góp phần giữ ứng dụng mở và không quảng cáo.',
    impactEn: 'Any voluntary amount helps keep the platform open and ad-free.',
  },
  {
    value: 20000,
    labelVi: '20.000₫',
    labelEn: '20k₫',
    shortVi: 'Băng thông',
    shortEn: 'Bandwidth',
    impactVi: 'Góp phần chi trả băng thông CDN, SSL và chi phí vận hành tên miền.',
    impactEn: 'Helps cover CDN bandwidth, SSL, and domain upkeep.',
  },
  {
    value: 50000,
    labelVi: '50.000₫',
    labelEn: '50k₫',
    shortVi: 'API & máy chủ',
    shortEn: 'API & server',
    impactVi: 'Hỗ trợ chi phí máy chủ tính toán, phân tích AI và tài nguyên âm thanh.',
    impactEn: 'Supports compute hosting, AI analysis APIs, and audio synthesis.',
  },
  {
    value: 100000,
    labelVi: '100.000₫',
    labelEn: '100k₫',
    shortVi: 'Duy trì mở',
    shortEn: 'Open access',
    impactVi: 'Đồng hành giữ toàn bộ 35 module miễn phí, không quảng cáo cho cộng đồng.',
    impactEn: 'Helps keep all 35 modules free and ad-free for the community.',
  },
  {
    value: 200000,
    labelVi: '200.000₫',
    labelEn: '200k₫',
    shortVi: 'Nghiên cứu',
    shortEn: 'Research',
    impactVi: 'Tài trợ nâng cấp thuật toán xác định, kiểm thử tự động và bảo mật dữ liệu.',
    impactEn: 'Funds deterministic algorithm upgrades, testing, and security audits.',
  },
  {
    value: 500000,
    labelVi: '500.000₫',
    labelEn: '500k₫',
    shortVi: 'Dài hạn',
    shortEn: 'Long-term',
    impactVi: 'Hỗ trợ dài hạn cho hạ tầng lưu trữ, tối ưu PWA và phát triển tính năng mới.',
    impactEn: 'Long-term backing for infrastructure, PWA reliability, and open features.',
  },
] as const;

export const SUPPORT_COST_CATEGORIES: readonly {
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
}[] = [
  {
    titleVi: 'Máy chủ & Tên miền',
    titleEn: 'Hosting & Domain',
    descVi: 'Vận hành hệ thống ổn định, tốc độ cao, không chèn quảng cáo gây nhiễu.',
    descEn: 'Reliable hosting, fast edge delivery, and zero intrusive ads.',
  },
  {
    titleVi: 'Tài nguyên AI & API',
    titleEn: 'AI & Compute APIs',
    descVi: 'Phục vụ các lượt phân tích Hội đồng AI, ảnh đa góc và đồng bộ đám mây.',
    descEn: 'Powers AI Council reviews, multi-angle analysis, and cloud sync.',
  },
  {
    titleVi: 'Bảo mật & Nghiên cứu',
    titleEn: 'Security & Research',
    descVi: 'Bảo trì bảo mật dữ liệu cá nhân, kiểm thử thuật toán và cập nhật miễn phí.',
    descEn: 'Privacy hardening, deterministic test suites, and open improvements.',
  },
];

export function formatVnd(amount: number): string {
  const safe = sanitizeAmountVnd(amount);
  return `${new Intl.NumberFormat('vi-VN').format(safe)}₫`;
}

export function sanitizeAmountVnd(input: number | string): number {
  const raw = typeof input === 'number' ? input : Number(String(input).replace(/[^\d]/g, ''));
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(MAX_DONATE_VND, Math.round(raw));
}

/**
 * Strip Vietnamese diacritics and symbols for Napas 24/7 VietQR compatibility.
 */
export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function sanitizeTransferMemo(
  baseMemo: string = DONATE_INFO.transferMemo,
  optionalNote = ''
): string {
  const cleanBase = stripVietnameseDiacritics(baseMemo)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanNote = stripVietnameseDiacritics(optionalNote)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const fallback = cleanBase || DONATE_INFO.transferMemo;
  const combined = cleanNote ? `${fallback} ${cleanNote}` : fallback;
  return combined.slice(0, MAX_VIETQR_MEMO_LEN).trim();
}

export function buildVietQrUrl(params: {
  amount?: number;
  memo?: string;
  optionalNote?: string;
}): string {
  const safeAmount = sanitizeAmountVnd(params.amount ?? 0);
  const safeMemo = sanitizeTransferMemo(params.memo ?? DONATE_INFO.transferMemo, params.optionalNote ?? '');
  const qs = new URLSearchParams();
  if (safeAmount > 0) {
    qs.set('amount', String(safeAmount));
  }
  qs.set('addInfo', safeMemo);
  qs.set('accountName', DONATE_INFO.accountName);
  return `https://img.vietqr.io/image/${DONATE_INFO.bankShort}-${DONATE_INFO.accountNumber}-compact2.png?${qs.toString()}`;
}

export function findDonateTier(amount: number): DonateTier {
  const safe = sanitizeAmountVnd(amount);
  return DONATE_TIERS.find((t) => t.value === safe) ?? DONATE_TIERS[0];
}

export function formatFullTransferSummary(params: {
  channel: DonateChannel;
  amount: number;
  memo: string;
  lang: Language;
}): string {
  const isVi = params.lang === 'vi';
  const safeAmount = sanitizeAmountVnd(params.amount);
  const safeMemo = sanitizeTransferMemo(params.memo);
  const lines =
    params.channel === 'vcb'
      ? [
          isVi ? 'Ủng hộ tự nguyện nghiên cứu Thiên Mệnh AI' : 'Voluntary Support - Thiên Mệnh AI',
          `${isVi ? 'Ngân hàng' : 'Bank'}: ${DONATE_INFO.bankName} (${DONATE_INFO.bankShort})`,
          `${isVi ? 'STK' : 'Account'}: ${DONATE_INFO.accountNumber}`,
          `${isVi ? 'Chủ TK' : 'Name'}: ${DONATE_INFO.accountName}`,
          ...(safeAmount > 0 ? [`${isVi ? 'Số tiền' : 'Amount'}: ${formatVnd(safeAmount)}`] : []),
          `${isVi ? 'Nội dung' : 'Memo'}: ${safeMemo}`,
        ]
      : [
          isVi ? 'Ủng hộ tự nguyện nghiên cứu Thiên Mệnh AI' : 'Voluntary Support - Thiên Mệnh AI',
          `ZaloPay: ${DONATE_INFO.zalopayPhone}`,
          `${isVi ? 'Người nhận' : 'Recipient'}: ${DONATE_INFO.zalopayName}`,
          ...(safeAmount > 0 ? [`${isVi ? 'Số tiền' : 'Amount'}: ${formatVnd(safeAmount)}`] : []),
          `${isVi ? 'Lời nhắn' : 'Note'}: ${safeMemo}`,
        ];
  return lines.join('\n');
}

export function isSupportSnoozed(snoozeUntilMs: number | null, nowMs: number = Date.now()): boolean {
  if (snoozeUntilMs === null || !Number.isFinite(snoozeUntilMs)) return false;
  return nowMs < snoozeUntilMs;
}

export function loadSupportSnoozeUntil(key: string): number | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${SUPPORT_SNOOZE_STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSupportSnoozeDays(
  key: string,
  days: number,
  nowMs: number = Date.now()
): number {
  const clampedDays = Math.max(0, Math.min(365, Math.round(days)));
  const untilMs = nowMs + clampedDays * 86_400_000;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (clampedDays === 0) {
        window.localStorage.removeItem(`${SUPPORT_SNOOZE_STORAGE_PREFIX}${key}`);
      } else {
        window.localStorage.setItem(`${SUPPORT_SNOOZE_STORAGE_PREFIX}${key}`, String(untilMs));
      }
    } catch {
      // ignore storage quota errors
    }
  }
  return clampedDays === 0 ? 0 : untilMs;
}
