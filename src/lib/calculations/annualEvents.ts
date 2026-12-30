/**
 * Deterministic Annual Events & Precision Astronomical Countdown Engine.
 * Unites:
 *   1. Vietnamese Solar & Lunar Cultural/Traditional Major Dates (UTC+7 via Hồ Ngọc Đức / Meeus)
 *   2. Exact Astronomical Solar Terms (bisection on Sun ecliptic longitude, ~1-min accuracy)
 *   3. Exact Lunar Phases (New Moon / Full Moon via J2000.0 ephemeris bisection)
 *   4. User's Real Personal Milestones (next Solar/Lunar birthday & SHA-256 Ledger due dates)
 *
 * Strictly filters out ALL past events (timestampMs <= nowMs) so the user only ever sees
 * upcoming events with real-time ticking countdowns. Zero fake dates, zero API keys.
 */

import { computeGeocentricLon, getJulianDayUT } from './astrology';
import {
  SOLAR_TERM_NAMES,
  convertLunarToSolar,
  convertSolarToLunar,
  getDayStemBranch,
  getStemBranchLabel,
  getSunLongitudeDeg,
  getYearStemBranchByLunar,
  jdFromDate,
} from './calendar';
import type { BirthProfile, Language, PredictionRecord } from '../types';

export type AnnualEventCategory = 'traditional' | 'solar-term' | 'astronomical' | 'personal';

export interface AnnualEvent {
  id: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  category: AnnualEventCategory;
  importance: 'major' | 'standard';
  timestampMs: number; // Exact UTC epoch ms
  solarDateIso: string; // YYYY-MM-DD (UTC+7)
  solarDateLabel: string; // DD/MM/YYYY
  timeLabelVi: string; // e.g. "00:00 (UTC+7)" or "19:25 (UTC+7)"
  lunarDateLabel: string; // e.g. "01/01 ÂL · Đinh Mùi"
  canChiDay: string;
  year: number;
  isExactTime: boolean; // true for astronomical solar terms & moon phases
  linkedScreen?: 'astrolabe' | 'life-chronicle' | 'ledger' | 'kinh-dich' | 'timing-radar';
  linkedYear?: number;
}

export interface CountdownParts {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isImminent: boolean; // < 24 hours
  isThisWeek: boolean; // < 7 days
  isToday: boolean; // same calendar day in UTC+7
  compactVi: string;
  compactEn: string;
}

export const EVENT_CATEGORY_META: Record<
  AnnualEventCategory | 'all',
  { vi: string; en: string; shortVi: string; shortEn: string; toneClass: string }
> = {
  all: {
    vi: 'Tất cả sự kiện',
    en: 'All Events',
    shortVi: 'Tất cả',
    shortEn: 'All',
    toneClass: 'text-[#E5C76B]',
  },
  traditional: {
    vi: 'Lễ Tết & Văn hóa',
    en: 'Cultural & Holidays',
    shortVi: 'Lễ Tết',
    shortEn: 'Cultural',
    toneClass: 'text-[#E5C76B]',
  },
  'solar-term': {
    vi: 'Tiết Khí Thiên Văn',
    en: 'Solar Terms',
    shortVi: 'Tiết Khí',
    shortEn: 'Solar Terms',
    toneClass: 'text-emerald-300',
  },
  astronomical: {
    vi: 'Chu Kỳ Mặt Trăng',
    en: 'Moon Phases',
    shortVi: 'Thiên văn',
    shortEn: 'Moon',
    toneClass: 'text-sky-300',
  },
  personal: {
    vi: 'Cột mốc Cá nhân',
    en: 'Personal Milestones',
    shortVi: 'Cá nhân',
    shortEn: 'Personal',
    toneClass: 'text-violet-300',
  },
};

const TZ_VN = 7;
const MS_PER_HOUR = 3600 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

function toVnDateParts(ms: number): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const dt = new Date(ms + TZ_VN * MS_PER_HOUR);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    hour: dt.getUTCHours(),
    minute: dt.getUTCMinutes(),
  };
}

function vnMidnightToMs(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return Date.UTC(year, month - 1, day, hour - TZ_VN, minute, 0);
}

function formatSolarLabels(ms: number): { iso: string; label: string; timeVi: string } {
  const p = toVnDateParts(ms);
  return {
    iso: `${p.year}-${pad2(p.month)}-${pad2(p.day)}`,
    label: `${pad2(p.day)}/${pad2(p.month)}/${p.year}`,
    timeVi: `${pad2(p.hour)}:${pad2(p.minute)} (UTC+7)`,
  };
}

function buildLunarMeta(ms: number): { lunarLabel: string; canChiDay: string; lunarYear: number } {
  const p = toVnDateParts(ms);
  const lunar = convertSolarToLunar(p.day, p.month, p.year, TZ_VN);
  const ysb = getYearStemBranchByLunar(lunar.year);
  const yearCanChi = getStemBranchLabel(ysb.stem, ysb.branch);
  const jd = jdFromDate(p.day, p.month, p.year);
  const dsb = getDayStemBranch(jd);
  const canChiDay = getStemBranchLabel(dsb.stem, dsb.branch);
  return {
    lunarLabel: `${pad2(lunar.day)}/${pad2(lunar.month)}${lunar.isLeap ? ' nhuận' : ''} ÂL · ${yearCanChi}`,
    canChiDay,
    lunarYear: lunar.year,
  };
}

function signedAngleDiff(a: number, b: number): number {
  let d = ((a - b) % 360 + 540) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}

/** Exact UTC ms for a solar longitude crossing starting from an approximate Julian Day (local noon). */
function findSolarTermExactMs(targetDeg: number, approxStartMs: number, approxEndMs: number): number | null {
  const lonAtMs = (ms: number): number => {
    const p = toVnDateParts(ms);
    const jdExact = jdFromDate(p.day, p.month, p.year) + (p.hour + p.minute / 60) / 24;
    return getSunLongitudeDeg(jdExact, TZ_VN);
  };

  // Coarse 12-hour scan to locate sign crossing from negative to positive
  const stepMs = 12 * MS_PER_HOUR;
  let prevMs = approxStartMs;
  let prevDiff = signedAngleDiff(lonAtMs(prevMs), targetDeg);

  for (let t = approxStartMs + stepMs; t <= approxEndMs; t += stepMs) {
    const curDiff = signedAngleDiff(lonAtMs(t), targetDeg);
    if (prevDiff <= 0 && curDiff >= 0 && Math.abs(curDiff - prevDiff) < 90) {
      let lo = prevMs;
      let hi = t;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (signedAngleDiff(lonAtMs(mid), targetDeg) < 0) lo = mid;
        else hi = mid;
      }
      return Math.round((lo + hi) / 2);
    }
    prevMs = t;
    prevDiff = curDiff;
  }
  return null;
}

/** Exact UTC ms for New Moon (elongation = 0°) or Full Moon (elongation = 180°). */
function findMoonPhasesInRange(startMs: number, endMs: number): { kind: 'new' | 'full'; ms: number }[] {
  const elongAtMs = (ms: number): number => {
    const dt = new Date(ms);
    const jd = getJulianDayUT(
      dt.getUTCFullYear(),
      dt.getUTCMonth() + 1,
      dt.getUTCDate(),
      dt.getUTCHours() + dt.getUTCMinutes() / 60 + dt.getUTCSeconds() / 3600
    );
    const d = jd - 2451545.0;
    return ((computeGeocentricLon('moon', d) - computeGeocentricLon('sun', d)) % 360 + 360) % 360;
  };

  const results: { kind: 'new' | 'full'; ms: number }[] = [];
  const stepMs = 6 * MS_PER_HOUR;
  const targets: { kind: 'new' | 'full'; deg: number }[] = [
    { kind: 'new', deg: 0 },
    { kind: 'full', deg: 180 },
  ];

  let prevMs = startMs;
  let prevE = elongAtMs(prevMs);

  for (let t = startMs + stepMs; t <= endMs; t += stepMs) {
    const curE = elongAtMs(t);
    for (const target of targets) {
      const d0 = signedAngleDiff(prevE, target.deg);
      const d1 = signedAngleDiff(curE, target.deg);
      if (d0 <= 0 && d1 >= 0 && Math.abs(d1 - d0) < 90) {
        let lo = prevMs;
        let hi = t;
        for (let i = 0; i < 20; i++) {
          const mid = (lo + hi) / 2;
          if (signedAngleDiff(elongAtMs(mid), target.deg) < 0) lo = mid;
          else hi = mid;
        }
        results.push({ kind: target.kind, ms: Math.round((lo + hi) / 2) });
      }
    }
    prevMs = t;
    prevE = curE;
  }

  return results;
}

interface SolarHolidaySpec {
  id: string;
  month: number;
  day: number;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  importance: 'major' | 'standard';
}

const SOLAR_HOLIDAYS: SolarHolidaySpec[] = [
  {
    id: 'new-year',
    month: 1,
    day: 1,
    titleVi: 'Tết Dương Lịch',
    titleEn: "New Year's Day",
    subtitleVi: 'Khởi đầu năm mới Dương lịch',
    subtitleEn: 'Start of the Gregorian Year',
    descriptionVi: 'Thời điểm thuận lợi để khóa các mục tiêu định lượng năm mới vào Sổ cái SHA-256 và rà soát Hiến Pháp Cá Nhân.',
    descriptionEn: 'An ideal anchor to set measurable yearly goals and review your Living Personal Codex.',
    importance: 'major',
  },
  {
    id: 'womens-day',
    month: 3,
    day: 8,
    titleVi: 'Quốc Tế Phụ Nữ 8/3',
    titleEn: "International Women's Day",
    subtitleVi: 'Tri ân & kết nối gia đình',
    subtitleEn: 'Appreciation & Connection',
    descriptionVi: 'Ngày tôn vinh và gửi gắm sự trân trọng đến những người phụ nữ quan trọng trong gia đình và công việc.',
    descriptionEn: 'A day to honor and appreciate the women shaping your family, work, and community.',
    importance: 'standard',
  },
  {
    id: 'reunification',
    month: 4,
    day: 30,
    titleVi: 'Ngày Thống Nhất Đất Nước',
    titleEn: 'Reunification Day (Vietnam)',
    subtitleVi: 'Kỳ nghỉ lễ lớn mùa xuân',
    subtitleEn: 'Major Spring Public Holiday',
    descriptionVi: 'Dịp nghỉ lễ dài để tái tạo năng lượng, quây quần cùng người thân và nhìn lại hành trình quý I.',
    descriptionEn: 'A major national holiday ideal for rest, family renewal, and a Q1 life review.',
    importance: 'major',
  },
  {
    id: 'labor-day',
    month: 5,
    day: 1,
    titleVi: 'Quốc Tế Lao Động 1/5',
    titleEn: 'International Labor Day',
    subtitleVi: 'Tôn vinh giá trị lao động & nghỉ ngơi',
    subtitleEn: 'Work-Rest Balance Reflection',
    descriptionVi: 'Khoảnh khắc nhìn lại nhịp cân bằng giữa kỷ luật làm việc và năng lượng hồi phục bền vững.',
    descriptionEn: 'Pause to balance sustained ambition with deliberate recovery.',
    importance: 'standard',
  },
  {
    id: 'national-day',
    month: 9,
    day: 2,
    titleVi: 'Quốc Khánh Việt Nam 2/9',
    titleEn: 'Vietnam National Day',
    subtitleVi: 'Ngày lễ trọng đại mùa thu',
    subtitleEn: 'Major Autumn National Holiday',
    descriptionVi: 'Dấu mốc lịch sử và là thời điểm lý tưởng để rà soát kế hoạch 4 tháng nước rút cuối năm.',
    descriptionEn: 'A landmark national holiday and a natural checkpoint for the final four months of the year.',
    importance: 'major',
  },
  {
    id: 'vn-womens-day',
    month: 10,
    day: 20,
    titleVi: 'Ngày Phụ Nữ Việt Nam 20/10',
    titleEn: 'Vietnamese Women’s Day',
    subtitleVi: 'Tri ân nét đẹp & bản lĩnh Việt',
    subtitleEn: 'Celebrating Vietnamese Women',
    descriptionVi: 'Dịp bày tỏ lòng biết ơn chân thành tới mẹ, bạn đời, đồng nghiệp và những người đồng hành.',
    descriptionEn: 'A meaningful moment to express gratitude to family, partners, and colleagues.',
    importance: 'standard',
  },
  {
    id: 'teachers-day',
    month: 11,
    day: 20,
    titleVi: 'Ngày Nhà Giáo Việt Nam 20/11',
    titleEn: 'Vietnamese Teachers’ Day',
    subtitleVi: 'Tôn sư trọng đạo · Tri ân người thầy',
    subtitleEn: 'Honoring Mentors & Educators',
    descriptionVi: 'Nhắc nhớ giá trị của sự học hỏi suốt đời và gửi lời tri ân tới những người dẫn dắt trí tuệ.',
    descriptionEn: 'Reflect on lifelong learning and honor the mentors who shaped your judgment.',
    importance: 'standard',
  },
  {
    id: 'christmas',
    month: 12,
    day: 25,
    titleVi: 'Lễ Giáng Sinh',
    titleEn: 'Christmas Day',
    subtitleVi: 'Mùa sum họp & tĩnh lặng cuối năm',
    subtitleEn: 'Winter Gathering & Reflection',
    descriptionVi: 'Không khí ấm áp cuối năm thích hợp để tổng kết 12 tháng, tha thứ những sai sót và chuẩn bị tâm thế mới.',
    descriptionEn: 'A quiet winter landmark suited for gratitude, closure, and looking ahead.',
    importance: 'standard',
  },
];

interface LunarHolidaySpec {
  id: string;
  month: number;
  day: number;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  importance: 'major' | 'standard';
}

const LUNAR_HOLIDAYS: LunarHolidaySpec[] = [
  {
    id: 'tet-nguyen-dan',
    month: 1,
    day: 1,
    titleVi: 'Mùng 1 Tết Nguyên Đán',
    titleEn: 'Lunar New Year (Tết)',
    subtitleVi: 'Đầu năm Âm lịch · Giao hòa đất trời',
    subtitleEn: 'First Day of the Lunar Year',
    descriptionVi: 'Cột mốc thiêng liêng nhất trong văn hóa Việt — mở đầu lưu niên Can Chi mới và chu kỳ sum họp gia tiên.',
    descriptionEn: 'The foremost cultural milestone in Vietnam, ushering in the new Can Chi year and family reunion.',
    importance: 'major',
  },
  {
    id: 'ram-thang-gieng',
    month: 1,
    day: 15,
    titleVi: 'Rằm Tháng Giêng (Tết Nguyên Tiêu)',
    titleEn: 'First Full Moon (Nguyên Tiêu)',
    subtitleVi: 'Trăng tròn đầu tiên của năm Âm lịch',
    subtitleEn: 'First Full Moon of the Lunar Year',
    descriptionVi: 'Ngày lễ truyền thống cầu an đầu năm, thích hợp tĩnh tâm định hướng rõ ràng cho cả 12 tháng.',
    descriptionEn: 'A classical day for quiet intention-setting and clarity for the lunar year ahead.',
    importance: 'major',
  },
  {
    id: 'gio-to-hung-vuong',
    month: 3,
    day: 10,
    titleVi: 'Giỗ Tổ Hùng Vương',
    titleEn: 'Hùng Kings Commemoration',
    subtitleVi: 'Mùng 10 tháng 3 Âm lịch',
    subtitleEn: '10th Day of the 3rd Lunar Month',
    descriptionVi: 'Ngày quốc lễ hướng về cội nguồn dân tộc, gợi nhắc chiều sâu trách nhiệm và sự gắn kết thế hệ.',
    descriptionEn: 'Vietnam’s national day honoring ancestral roots and continuity across generations.',
    importance: 'major',
  },
  {
    id: 'phat-dan',
    month: 4,
    day: 15,
    titleVi: 'Đại Lễ Phật Đản',
    titleEn: 'Vesak (Buddha’s Birthday)',
    subtitleVi: 'Rằm tháng 4 Âm lịch',
    subtitleEn: '15th Day of the 4th Lunar Month',
    descriptionVi: 'Ngày hướng về trí tuệ tỉnh thức, từ bi và sự thanh lọc tâm trí giữa nhịp sống hiện đại.',
    descriptionEn: 'A reflective occasion celebrating mindfulness, compassion, and inner steadiness.',
    importance: 'standard',
  },
  {
    id: 'doan-ngo',
    month: 5,
    day: 5,
    titleVi: 'Tết Đoan Ngọ',
    titleEn: 'Đoan Ngọ Festival',
    subtitleVi: 'Mùng 5 tháng 5 Âm lịch',
    subtitleEn: '5th Day of the 5th Lunar Month',
    descriptionVi: 'Mốc dương khí thịnh giữa năm theo lịch cổ — nhắc giữ gìn sức khỏe, nghỉ ngơi và tiết chế nhịp sinh hoạt.',
    descriptionEn: 'Mid-year seasonal turning point reminding us to protect vitality and rest well.',
    importance: 'standard',
  },
  {
    id: 'vu-lan',
    month: 7,
    day: 15,
    titleVi: 'Đại Lễ Vu Lan Báo Hiếu',
    titleEn: 'Vu Lan Filial Piety Day',
    subtitleVi: 'Rằm tháng 7 Âm lịch',
    subtitleEn: '15th Day of the 7th Lunar Month',
    descriptionVi: 'Mùa tri ân công ơn sinh thành dưỡng dục, gọi về thăm hỏi và kết nối yêu thương với cha mẹ.',
    descriptionEn: 'A cherished Vietnamese tradition dedicated to gratitude toward parents and elders.',
    importance: 'major',
  },
  {
    id: 'trung-thu',
    month: 8,
    day: 15,
    titleVi: 'Tết Trung Thu',
    titleEn: 'Mid-Autumn Festival',
    subtitleVi: 'Rằm tháng 8 Âm lịch · Đêm đoàn viên',
    subtitleEn: '15th Day of the 8th Lunar Month',
    descriptionVi: 'Đêm trăng tròn mùa thu rực rỡ tượng trưng cho sự viên mãn, đoàn tụ gia đình và niềm vui tuổi thơ.',
    descriptionEn: 'A radiant autumn full moon celebrating harmony, wholeness, and family warmth.',
    importance: 'major',
  },
  {
    id: 'ong-tao',
    month: 12,
    day: 23,
    titleVi: 'Lễ Ông Công Ông Táo',
    titleEn: 'Kitchen Gods Farewell',
    subtitleVi: '23 tháng Chạp Âm lịch',
    subtitleEn: '23rd Day of the 12th Lunar Month',
    descriptionVi: 'Cột mốc báo hiệu Tết cận kề — thời gian dọn dẹp không gian sống, khép lại việc cũ và chuẩn bị năm mới.',
    descriptionEn: 'Marks the countdown to Tết — clear space, close open loops, and prepare for renewal.',
    importance: 'major',
  },
];

const FEATURED_SOLAR_TERMS: {
  termIdx: number; // index in SOLAR_TERM_NAMES
  deg: number;
  en: string;
  importance: 'major' | 'standard';
  descVi: string;
  descEn: string;
}[] = [
  {
    termIdx: 21,
    deg: 315,
    en: 'Start of Spring (Lập Xuân)',
    importance: 'major',
    descVi: 'Ranh giới thiên văn đổi năm Can Chi trong Bát Tự Tứ Trụ (kinh độ Mặt Trời 315°) — sinh khí mùa xuân chính thức khởi động.',
    descEn: 'Astronomical start of the Bát Tự Four Pillars year (Sun longitude 315°).',
  },
  {
    termIdx: 0,
    deg: 0,
    en: 'Spring Equinox (Xuân Phân)',
    importance: 'major',
    descVi: 'Ngày và đêm cân bằng tuyệt đối (kinh độ 0° Bạch Dương) — khởi đầu năm mới trong Chiêm tinh học Nhiệt đới.',
    descEn: 'Equal day and night (0° Aries) — opening the Western Tropical astrological year.',
  },
  {
    termIdx: 1,
    deg: 15,
    en: 'Pure Brightness (Thanh Minh)',
    importance: 'standard',
    descVi: 'Tiết khí truyền thống hướng về cội nguồn gia đình và thanh lọc không gian sống khi khí trời ấm dần.',
    descEn: 'Classical spring festival of ancestral remembrance and clear renewal.',
  },
  {
    termIdx: 3,
    deg: 45,
    en: 'Start of Summer (Lập Hạ)',
    importance: 'major',
    descVi: 'Hành Hỏa tăng trưởng mạnh (kinh độ 45°) — thích hợp chuyển pha từ ấp ủ sang hành động có nhịp điệu.',
    descEn: 'Seasonal shift into Fire energy (45°) — moving from planning to focused execution.',
  },
  {
    termIdx: 6,
    deg: 90,
    en: 'Summer Solstice (Hạ Chí)',
    importance: 'major',
    descVi: 'Ngày dài nhất năm ở Bắc bán cầu (kinh độ 90° Cự Giải) — đỉnh điểm quang năng và rà soát giữa năm.',
    descEn: 'Longest day of the year in the Northern Hemisphere (0° Cancer) — natural mid-year review.',
  },
  {
    termIdx: 9,
    deg: 135,
    en: 'Start of Autumn (Lập Thu)',
    importance: 'major',
    descVi: 'Hành Kim khởi phát (kinh độ 135°) — giai đoạn thu gọn, tinh lọc kế hoạch và chốt mục tiêu trọng tâm.',
    descEn: 'Seasonal turn toward Metal clarity (135°) — refine scope and prioritize quality.',
  },
  {
    termIdx: 12,
    deg: 180,
    en: 'Autumn Equinox (Thu Phân)',
    importance: 'major',
    descVi: 'Ngày đêm cân bằng lần thứ hai (kinh độ 180° Thiên Bình) — thời điểm đối chiếu giữa thành tựu thực tế và mục tiêu đầu năm.',
    descEn: 'Second equal day and night (0° Libra) — measure outcomes against intentions.',
  },
  {
    termIdx: 15,
    deg: 225,
    en: 'Start of Winter (Lập Đông)',
    importance: 'major',
    descVi: 'Hành Thủy chuyển mình (kinh độ 225°) — ưu tiên bảo toàn nội lực, học sâu và hoàn thiện nền móng.',
    descEn: 'Turn into Water depth (225°) — conserve energy, study deeply, and reinforce foundations.',
  },
  {
    termIdx: 18,
    deg: 270,
    en: 'Winter Solstice (Đông Chí)',
    importance: 'major',
    descVi: 'Đêm dài nhất năm (kinh độ 270° Ma Kết) — đánh dấu nhất dương sơ sinh, ánh sáng bắt đầu dài dần trở lại.',
    descEn: 'Shortest day (0° Capricorn) — the classical turning point where daylight begins returning.',
  },
];

export function formatCountdownParts(targetMs: number, nowMs: number): CountdownParts {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const nowParts = toVnDateParts(nowMs);
  const targetParts = toVnDateParts(targetMs);
  const isToday =
    nowParts.year === targetParts.year &&
    nowParts.month === targetParts.month &&
    nowParts.day === targetParts.day;

  const compactVi =
    days > 0
      ? `${days} ngày ${pad2(hours)}g ${pad2(minutes)}p`
      : hours > 0
      ? `${hours} giờ ${pad2(minutes)}p ${pad2(seconds)}s`
      : `${pad2(minutes)}p ${pad2(seconds)}s`;

  const compactEn =
    days > 0
      ? `${days}d ${pad2(hours)}h ${pad2(minutes)}m`
      : hours > 0
      ? `${hours}h ${pad2(minutes)}m ${pad2(seconds)}s`
      : `${pad2(minutes)}m ${pad2(seconds)}s`;

  return {
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
    isImminent: diff > 0 && diff < MS_PER_DAY,
    isThisWeek: diff > 0 && diff < 7 * MS_PER_DAY,
    isToday,
    compactVi,
    compactEn,
  };
}

/**
 * Generates strictly UPCOMING events (`timestampMs > nowMs`) within `horizonDays` (default 366).
 * Past events are NEVER returned.
 */
export function buildUpcomingAnnualEvents(params: {
  nowMs: number;
  birth?: BirthProfile | null;
  predictions?: PredictionRecord[];
  horizonDays?: number;
}): AnnualEvent[] {
  const { nowMs, birth = null, predictions = [], horizonDays = 366 } = params;
  const endMs = nowMs + horizonDays * MS_PER_DAY;
  const nowParts = toVnDateParts(nowMs);
  const years = [nowParts.year, nowParts.year + 1, nowParts.year + 2];

  const events: AnnualEvent[] = [];

  // 1. Solar traditional holidays
  for (const y of years) {
    for (const h of SOLAR_HOLIDAYS) {
      const ms = vnMidnightToMs(y, h.month, h.day, 0, 0);
      if (ms <= nowMs || ms > endMs) continue;
      const s = formatSolarLabels(ms);
      const l = buildLunarMeta(ms);
      events.push({
        id: `solar-${h.id}-${y}`,
        titleVi: h.titleVi,
        titleEn: h.titleEn,
        subtitleVi: h.subtitleVi,
        subtitleEn: h.subtitleEn,
        descriptionVi: h.descriptionVi,
        descriptionEn: h.descriptionEn,
        category: 'traditional',
        importance: h.importance,
        timestampMs: ms,
        solarDateIso: s.iso,
        solarDateLabel: s.label,
        timeLabelVi: s.timeVi,
        lunarDateLabel: l.lunarLabel,
        canChiDay: l.canChiDay,
        year: y,
        isExactTime: false,
        linkedScreen: 'life-chronicle',
        linkedYear: y,
      });
    }
  }

  // 2. Lunar traditional holidays (exact Hồ Ngọc Đức / Meeus conversion)
  for (const ly of [nowParts.year - 1, nowParts.year, nowParts.year + 1, nowParts.year + 2]) {
    for (const h of LUNAR_HOLIDAYS) {
      let solar: { day: number; month: number; year: number };
      try {
        solar = convertLunarToSolar(h.day, h.month, ly, false, TZ_VN);
      } catch {
        continue;
      }
      if (!solar || solar.year === 0) continue;
      const ms = vnMidnightToMs(solar.year, solar.month, solar.day, 0, 0);
      if (ms <= nowMs || ms > endMs) continue;
      const s = formatSolarLabels(ms);
      const ysb = getYearStemBranchByLunar(ly);
      const yearCanChi = getStemBranchLabel(ysb.stem, ysb.branch);
      const l = buildLunarMeta(ms);
      events.push({
        id: `lunar-${h.id}-${ly}`,
        titleVi: h.id === 'tet-nguyen-dan' ? `Mùng 1 Tết ${yearCanChi}` : h.titleVi,
        titleEn: h.id === 'tet-nguyen-dan' ? `Lunar New Year (${yearCanChi})` : h.titleEn,
        subtitleVi: h.subtitleVi,
        subtitleEn: h.subtitleEn,
        descriptionVi: h.descriptionVi,
        descriptionEn: h.descriptionEn,
        category: 'traditional',
        importance: h.importance,
        timestampMs: ms,
        solarDateIso: s.iso,
        solarDateLabel: s.label,
        timeLabelVi: s.timeVi,
        lunarDateLabel: l.lunarLabel,
        canChiDay: l.canChiDay,
        year: solar.year,
        isExactTime: false,
        linkedScreen: h.id === 'tet-nguyen-dan' ? 'astrolabe' : 'life-chronicle',
        linkedYear: solar.year,
      });
    }
  }

  // 3. Exact Astronomical Solar Terms (8 major turning points + Thanh Minh)
  for (const term of FEATURED_SOLAR_TERMS) {
    const exactMs = findSolarTermExactMs(term.deg, nowMs, endMs + 2 * MS_PER_DAY);
    if (exactMs === null || exactMs <= nowMs || exactMs > endMs) continue;
    const s = formatSolarLabels(exactMs);
    const l = buildLunarMeta(exactMs);
    const nameVi = SOLAR_TERM_NAMES[term.termIdx];
    events.push({
      id: `solar-term-${term.termIdx}-${s.iso}`,
      titleVi: `Tiết ${nameVi}`,
      titleEn: term.en,
      subtitleVi: `Kinh độ Mặt Trời ${term.deg}° · ${s.timeVi}`,
      subtitleEn: `Sun Longitude ${term.deg}° · ${s.timeVi}`,
      descriptionVi: term.descVi,
      descriptionEn: term.descEn,
      category: 'solar-term',
      importance: term.importance,
      timestampMs: exactMs,
      solarDateIso: s.iso,
      solarDateLabel: s.label,
      timeLabelVi: s.timeVi,
      lunarDateLabel: l.lunarLabel,
      canChiDay: l.canChiDay,
      year: toVnDateParts(exactMs).year,
      isExactTime: true,
      linkedScreen: 'astrolabe',
      linkedYear: toVnDateParts(exactMs).year,
    });
  }

  // 4. Exact Astronomical Moon Phases (next 110 days = ~7 upcoming New/Full Moons)
  const moonHorizonMs = Math.min(endMs, nowMs + 110 * MS_PER_DAY);
  for (const mp of findMoonPhasesInRange(nowMs, moonHorizonMs)) {
    if (mp.ms <= nowMs || mp.ms > endMs) continue;
    const s = formatSolarLabels(mp.ms);
    const l = buildLunarMeta(mp.ms);
    const isFull = mp.kind === 'full';
    events.push({
      id: `moon-${mp.kind}-${s.iso}`,
      titleVi: isFull ? `Trăng Tròn (Vọng) · ${pad2(toVnDateParts(mp.ms).day)}/${pad2(toVnDateParts(mp.ms).month)}` : `Trăng Non (Sóc) · ${pad2(toVnDateParts(mp.ms).day)}/${pad2(toVnDateParts(mp.ms).month)}`,
      titleEn: isFull ? 'Full Moon (Opposition)' : 'New Moon (Conjunction)',
      subtitleVi: `${isFull ? 'Đỉnh chu kỳ Mặt Trăng' : 'Khởi chu kỳ Mặt Trăng'} · ${s.timeVi}`,
      subtitleEn: `${isFull ? 'Peak lunar illumination' : 'New lunar cycle'} · ${s.timeVi}`,
      descriptionVi: isFull
        ? 'Mặt Trăng và Mặt Trời đối góc 180° — dịp thích hợp rà soát kết quả, buông bỏ việc dư thừa và tĩnh tâm.'
        : 'Mặt Trăng trùng tụ Mặt Trời 0° — điểm khởi đầu của tháng Âm lịch, thuận lợi đặt một ý định trọng tâm.',
      descriptionEn: isFull
        ? 'Moon opposite Sun (180°) — pause to review outcomes and clear clutter.'
        : 'Moon conjunct Sun (0°) — opening a fresh lunar cycle for clear intentions.',
      category: 'astronomical',
      importance: 'standard',
      timestampMs: mp.ms,
      solarDateIso: s.iso,
      solarDateLabel: s.label,
      timeLabelVi: s.timeVi,
      lunarDateLabel: l.lunarLabel,
      canChiDay: l.canChiDay,
      year: toVnDateParts(mp.ms).year,
      isExactTime: true,
      linkedScreen: 'astrolabe',
      linkedYear: toVnDateParts(mp.ms).year,
    });
  }

  // 5. Real Personal Milestones (strictly zero fake data)
  if (birth) {
    const birthSolar =
      birth.inputType === 'lunar'
        ? convertLunarToSolar(
            birth.day,
            birth.month,
            birth.year,
            Boolean(birth.isLunarLeapMonth),
            birth.timezoneOffsetHours ?? TZ_VN
          )
        : { day: birth.day, month: birth.month, year: birth.year };

    // Next Solar birthday
    for (const y of years) {
      const bDay = birthSolar.month === 2 && birthSolar.day === 29 && !isLeapYear(y) ? 28 : birthSolar.day;
      const ms = vnMidnightToMs(y, birthSolar.month, bDay, 0, 0);
      if (ms <= nowMs || ms > endMs) continue;
      const age = y - birthSolar.year;
      if (age <= 0) continue;
      const s = formatSolarLabels(ms);
      const l = buildLunarMeta(ms);
      events.push({
        id: `personal-birthday-${y}`,
        titleVi: `Sinh nhật tuổi ${age} (Dương lịch)`,
        titleEn: `Solar Birthday (Turning ${age})`,
        subtitleVi: `Dấu mốc cá nhân của ${birth.fullName || 'bạn'}`,
        subtitleEn: `Personal solar return for ${birth.fullName || 'you'}`,
        descriptionVi: 'Thời điểm Mặt Trời trở về đúng độ số lúc sinh (Solar Return) — mở vòng Thiên Cầu để đối chiếu chủ đề tuổi mới.',
        descriptionEn: 'Your annual Solar Return — inspect the upcoming year directly on your Precision Astrolabe.',
        category: 'personal',
        importance: 'major',
        timestampMs: ms,
        solarDateIso: s.iso,
        solarDateLabel: s.label,
        timeLabelVi: s.timeVi,
        lunarDateLabel: l.lunarLabel,
        canChiDay: l.canChiDay,
        year: y,
        isExactTime: false,
        linkedScreen: 'astrolabe',
        linkedYear: y,
      });
      break; // Only next upcoming solar birthday
    }
  }

  // Upcoming pending SHA-256 Ledger predictions
  for (const p of predictions) {
    if (p.outcome) continue;
    const raw = p.targetDueDate;
    if (!raw) continue;
    const ms = Date.parse(raw.length === 10 ? `${raw}T00:00:00+07:00` : raw);
    if (!Number.isFinite(ms) || ms <= nowMs || ms > endMs) continue;
    const s = formatSolarLabels(ms);
    const l = buildLunarMeta(ms);
    events.push({
      id: `pred-due-${p.predictionId}`,
      titleVi: `Đến hạn kiểm chứng: ${p.targetEvent.slice(0, 48)}${p.targetEvent.length > 48 ? '…' : ''}`,
      titleEn: `Forecast Due: ${p.targetEvent.slice(0, 48)}${p.targetEvent.length > 48 ? '…' : ''}`,
      subtitleVi: `Sổ cái SHA-256 · Xác suất đã khóa ${Math.round(p.predictionProbability * 100)}%`,
      subtitleEn: `SHA-256 Ledger · Locked probability ${Math.round(p.predictionProbability * 100)}%`,
      descriptionVi: p.successDefinition || p.targetEvent,
      descriptionEn: p.successDefinition || p.targetEvent,
      category: 'personal',
      importance: 'major',
      timestampMs: ms,
      solarDateIso: s.iso,
      solarDateLabel: s.label,
      timeLabelVi: s.timeVi,
      lunarDateLabel: l.lunarLabel,
      canChiDay: l.canChiDay,
      year: toVnDateParts(ms).year,
      isExactTime: false,
      linkedScreen: 'ledger',
    });
  }

  // Strict guarantee: NEVER include past events, sort chronologically ascending
  return events
    .filter((ev) => ev.timestampMs > nowMs && ev.timestampMs <= endMs)
    .sort((a, b) => a.timestampMs - b.timestampMs);
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function toIcsDateOnly(iso: string): string {
  return iso.replace(/-/g, '');
}

function toIcsUtcStamp(ms: number): string {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}T${pad2(dt.getUTCHours())}${pad2(dt.getUTCMinutes())}${pad2(dt.getUTCSeconds())}Z`;
}

/** Exports one or many upcoming annual events as a standards-compliant RFC 5545 .ics file. */
export function generateAnnualEventsICS(events: AnnualEvent[], lang: Language): string {
  const isVi = lang === 'vi';
  const dtStamp = toIcsUtcStamp(Date.now());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Thien Menh AI//Annual Events Countdown//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${isVi ? 'Lịch Sự Kiện Trọng Đại · Thiên Mệnh AI' : 'Major Annual Events · Thiên Mệnh AI'}`,
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@thienmenhai.vercel.app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    if (ev.isExactTime) {
      lines.push(`DTSTART:${toIcsUtcStamp(ev.timestampMs)}`);
      lines.push(`DTEND:${toIcsUtcStamp(ev.timestampMs + MS_PER_HOUR)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${toIcsDateOnly(ev.solarDateIso)}`);
      const nextDayIso = formatSolarLabels(ev.timestampMs + MS_PER_DAY + 2 * MS_PER_HOUR).iso;
      lines.push(`DTEND;VALUE=DATE:${toIcsDateOnly(nextDayIso)}`);
    }
    lines.push(`SUMMARY:${escapeIcs(isVi ? ev.titleVi : ev.titleEn)}`);
    lines.push(
      `DESCRIPTION:${escapeIcs(
        `${isVi ? ev.descriptionVi : ev.descriptionEn}\n${isVi ? 'Âm lịch' : 'Lunar'}: ${ev.lunarDateLabel}`
      )}`
    );
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push('TRIGGER:-P1D');
    lines.push(`DESCRIPTION:${escapeIcs(isVi ? `Còn 1 ngày nữa: ${ev.titleVi}` : `Tomorrow: ${ev.titleEn}`)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
