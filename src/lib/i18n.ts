import type { EpistemicClass, Language, ScreenId } from './types';

export const EPISTEMIC_META: Record<
  EpistemicClass,
  { vi: string; en: string; descVi: string; descEn: string; textClass: string; borderClass: string }
> = {
  VERIFIED: {
    vi: 'Đã xác minh',
    en: 'Verified',
    descVi: 'Có bằng chứng thực tế, công thức thiên văn chuẩn hoặc dữ liệu đã kiểm chứng.',
    descEn: 'Backed by empirical evidence, astronomical math, or verified outcomes.',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/35',
  },
  PROBABILISTIC: {
    vi: 'Xác suất',
    en: 'Probabilistic',
    descVi: 'Dự báo định lượng có điều kiện P(Y | X, C, M) kèm sai số và mốc kiểm chứng.',
    descEn: 'Conditional probability forecast P(Y | X, C, M) with uncertainty bounds.',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-500/35',
  },
  SYMBOLIC: {
    vi: 'Biểu tượng',
    en: 'Symbolic',
    descVi: 'Luận giải theo quy tắc hệ thống huyền học Đông/Tây, phục vụ tự chiêm nghiệm.',
    descEn: 'Derived from classical Eastern/Western symbolic traditions for reflection.',
    textClass: 'text-[#E5C76B]',
    borderClass: 'border-[#D4AF37]/35',
  },
  HYPOTHESIS: {
    vi: 'Giả thuyết',
    en: 'Hypothesis',
    descVi: 'Nhận định tạm thời từ dữ liệu tự báo cáo hoặc suy luận cần kiểm chứng thêm.',
    descEn: 'Working hypothesis from self-reported traits requiring further testing.',
    textClass: 'text-violet-300',
    borderClass: 'border-violet-400/35',
  },
  UNKNOWN: {
    vi: 'Chưa đủ cơ sở',
    en: 'Insufficient Data',
    descVi: 'Thiếu dữ liệu đầu vào hoặc nguồn bằng chứng đáng tin cậy để kết luận.',
    descEn: 'Insufficient inputs or evidence to form a reliable conclusion.',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/35',
  },
};

export const NAV_LABELS: Record<ScreenId, { vi: string; en: string }> = {
  landing: { vi: 'Trang chủ', en: 'Home' },
  auth: { vi: 'Tài khoản', en: 'Account' },
  dashboard: { vi: 'Tổng quan', en: 'Dashboard' },
  profile: { vi: 'Hồ sơ', en: 'Profile' },
  'birth-input': { vi: 'Dữ liệu sinh', en: 'Birth Data' },
  'birth-chart': { vi: 'Biểu đồ & Graph', en: 'Chart & Graph' },
  synthesis: { vi: 'Bản mệnh 12 mục', en: 'ODF Synthesis' },
  'tu-vi': { vi: 'Tử Vi Đẩu Số', en: 'Tu Vi Chart' },
  'bat-tu': { vi: 'Bát Tự Tứ Trụ', en: 'Four Pillars' },
  'kinh-dich': { vi: 'Kinh Dịch 64 quẻ', en: 'I Ching' },
  physiognomy: { vi: 'Nhân tướng học AI', en: 'AI Physiognomy' },
  palmistry: { vi: 'Chỉ tay học AI', en: 'AI Palmistry' },
  numerology: { vi: 'Thần số & Phong thủy', en: 'Numerology' },
  astrology: { vi: 'Chiêm tinh Tây', en: 'Astrology' },
  psychology: { vi: 'Tâm lý & Hành vi', en: 'Psychology' },
  'career-wealth': { vi: 'Tài vận & Sự nghiệp', en: 'Career & Wealth' },
  relationships: { vi: 'Quan hệ & Tình duyên', en: 'Relationships' },
  council: { vi: 'Hội đồng AI', en: 'AI Council' },
  'timing-radar': { vi: 'Nhịp 12 tháng', en: 'Timing Radar' },
  forecast: { vi: 'Dự báo tương lai', en: 'Forecasts' },
  ledger: { vi: 'Sổ cái kiểm chứng', en: 'Ledger & Accuracy' },
  calibration: { vi: 'Hộ chiếu Hiệu chuẩn', en: 'Calibration Passport' },
  'personal-codex': { vi: 'Hiến Pháp Cá Nhân', en: 'Personal Codex' },
  'decade-map': { vi: 'Bản Đồ 10 Năm', en: '10-Year Map' },
  'bias-court': { vi: 'Tòa Án Thiên Kiến', en: 'Bias Court' },
  astrolabe: { vi: 'Thiên Cầu Cơ Khí', en: 'Precision Astrolabe' },
  'life-chronicle': { vi: 'Trục Thời Gian Ký Ức', en: 'Life Chronicle' },
  'annual-events': { vi: 'Lịch Sự Kiện & Đếm Ngược', en: 'Events & Countdown' },
  sanctuary: { vi: 'Buồng Cộng Hưởng', en: 'Resonance Sanctuary' },
  'pattern-radar': { vi: 'Radar Quy Luật', en: 'Pattern Radar' },
  'meridian-atlas': { vi: 'Bản Đồ Địa – Khí', en: 'Meridian Atlas' },
  'solar-compass': { vi: 'La Bàn AR & Nắng Thực', en: 'AR Compass & Solar Time' },
  'bio-pulse': { vi: 'Cảm Biến Nhịp Tim rPPG', en: 'Optical Pulse Sensor' },
  'sky-dome': { vi: 'Vòm Sao Thực Tại AR', en: 'AR Sky Dome' },
  'element-lens': { vi: 'Thấu Kính Ngũ Hành', en: 'Five-Element Lens' },
  report: { vi: 'Báo cáo tổng hợp', en: 'Master Report' },
  settings: { vi: 'Cài đặt & Riêng tư', en: 'Settings' },
  admin: { vi: 'Quản trị hệ thống', en: 'Admin Console' },
};

export const TEXT = {
  vi: {
    brand: 'Thiên Mệnh AI',
    intl: 'Omni Destiny Intelligence',
    slogan: 'Thấu hiểu bản thân · Nhìn nhận quy luật · Chủ động kiến tạo tương lai.',
    guestBadge: 'Phiên tạm chưa lưu máy chủ',
    liveBadge: 'Kết nối AI Gateway trực tiếp',
    noApiTitle: 'Đang chạy ODF Expert Engine nội bộ (0 API Key)',
    noApiBody:
      'Toàn bộ 35 chuyên mục thiên văn, Bát Tự, Tử Vi, Kinh Dịch, Chỉ tay, Nhân tướng, Lịch Sự Kiện, Thiên Cầu, Trục Ký Ức, Buồng Cộng Hưởng, Radar Quy Luật, Bản Đồ Địa – Khí, La Bàn AR, Cảm Biến Nhịp Tim, Vòm Sao AR, Thấu Kính Ngũ Hành và Hội đồng 7 AI Agent vận hành độc lập 100% không cần khóa API. Có thể tùy chọn gắn AI Gateway khi muốn mở rộng suy luận LLM.',
  },
  en: {
    brand: 'Thiên Mệnh AI',
    intl: 'Omni Destiny Intelligence',
    slogan: 'Understand yourself · Observe patterns · Shape your future proactively.',
    guestBadge: 'Temporary local session',
    liveBadge: 'Live AI Gateway Connected',
    noApiTitle: 'Running Zero-Key Local ODF Expert Engine',
    noApiBody:
      'All 35 deterministic modules (Tu Vi, Four Pillars, I Ching, Palmistry, Physiognomy, Events Countdown, Astrolabe, Life Chronicle, Sanctuary, Pattern Radar, Meridian Atlas, AR Compass, Optical Pulse, AR Sky Dome, Five-Element Lens, and the 7-Agent Council) run seamlessly without any API key. Optional AI Gateway keys can be connected anytime.',
  },
} as const;

export function formatPct(v: number | null, digits = 1): string {
  if (v === null || Number.isNaN(v)) return '—';
  return `${(v * 100).toFixed(digits)}%`;
}

export function formatNum(v: number | null, digits = 3): string {
  if (v === null || Number.isNaN(v)) return '—';
  return v.toFixed(digits);
}

export function formatDateShort(iso: string, lang: Language = 'vi'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
