/**
 * Deterministic Gregorian <-> Vietnamese Lunar Calendar & Sexagenary (Can Chi) Engine.
 * Based on the standard astronomical New Moon / Sun Longitude formulas (Jean Meeus,
 * Astronomical Algorithms, Ch. 25 & 49; Vietnamese adaptation by Hồ Ngọc Đức, UTC+7 default).
 */

export const HEAVENLY_STEMS = [
  'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý',
] as const;

export const HEAVENLY_STEMS_EN = [
  'Jia (Yang Wood)', 'Yi (Yin Wood)', 'Bing (Yang Fire)', 'Ding (Yin Fire)',
  'Wu (Yang Earth)', 'Ji (Yin Earth)', 'Geng (Yang Metal)', 'Xin (Yin Metal)',
  'Ren (Yang Water)', 'Gui (Yin Water)',
] as const;

export const EARTHLY_BRANCHES = [
  'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi',
] as const;

export const EARTHLY_BRANCHES_EN = [
  'Rat (Zi)', 'Ox (Chou)', 'Tiger (Yin)', 'Rabbit (Mao)', 'Dragon (Chen)',
  'Snake (Si)', 'Horse (Wu)', 'Goat (Wei)', 'Monkey (Shen)', 'Rooster (You)',
  'Dog (Xu)', 'Pig (Hai)',
] as const;

export type FiveElement = 'Mộc' | 'Hỏa' | 'Thổ' | 'Kim' | 'Thủy';

export const STEM_ELEMENT: Record<number, FiveElement> = {
  0: 'Mộc', 1: 'Mộc',
  2: 'Hỏa', 3: 'Hỏa',
  4: 'Thổ', 5: 'Thổ',
  6: 'Kim', 7: 'Kim',
  8: 'Thủy', 9: 'Thủy',
};

export const STEM_POLARITY: Record<number, 'Dương' | 'Âm'> = {
  0: 'Dương', 1: 'Âm',
  2: 'Dương', 3: 'Âm',
  4: 'Dương', 5: 'Âm',
  6: 'Dương', 7: 'Âm',
  8: 'Dương', 9: 'Âm',
};

export const BRANCH_ELEMENT: Record<number, FiveElement> = {
  0: 'Thủy', 1: 'Thổ', 2: 'Mộc', 3: 'Mộc',
  4: 'Thổ', 5: 'Hỏa', 6: 'Hỏa', 7: 'Thổ',
  8: 'Kim', 9: 'Kim', 10: 'Thổ', 11: 'Thủy',
};

// Hidden stems (Tàng Can) for each Earthly Branch (primary, secondary, residual)
export const BRANCH_HIDDEN_STEMS: Record<number, number[]> = {
  0: [9],           // Tý: Quý
  1: [5, 9, 7],     // Sửu: Kỷ, Quý, Tân
  2: [0, 2, 4],     // Dần: Giáp, Bính, Mậu
  3: [1],           // Mão: Ất
  4: [4, 1, 9],     // Thìn: Mậu, Ất, Quý
  5: [2, 6, 4],     // Tỵ: Bính, Canh, Mậu
  6: [3, 5],        // Ngọ: Đinh, Kỷ
  7: [5, 3, 1],     // Mùi: Kỷ, Đinh, Ất
  8: [6, 8, 4],     // Thân: Canh, Nhâm, Mậu
  9: [7],           // Dậu: Tân
  10: [4, 7, 3],    // Tuất: Mậu, Tân, Đinh
  11: [8, 0],       // Hợi: Nhâm, Giáp
};

export const NAP_AM_60: string[] = [
  'Hải Trung Kim', 'Lư Trung Hỏa', 'Đại Lâm Mộc', 'Lộ Bàng Thổ', 'Kiếm Phong Kim',
  'Sơn Đầu Hỏa', 'Giản Hạ Thủy', 'Thành Đầu Thổ', 'Bạch Lạp Kim', 'Dương Liễu Mộc',
  'Tuyền Trung Thủy', 'Ốc Thượng Thổ', 'Tích Lịch Hỏa', 'Tùng Bách Mộc', 'Trường Lưu Thủy',
  'Sa Trung Kim', 'Sơn Hạ Hỏa', 'Bình Địa Mộc', 'Bích Thượng Thổ', 'Kim Bạch Kim',
  'Phú Đăng Hỏa', 'Thiên Hà Thủy', 'Đại Trạch Thổ', 'Thoa Xuyến Kim', 'Tang Đố Mộc',
  'Đại Khê Thủy', 'Sa Trung Thổ', 'Thiên Thượng Hỏa', 'Thạch Lựu Mộc', 'Đại Hải Thủy',
];

const PI = Math.PI;

export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  if (jd < 2299161) {
    jd =
      dd +
      Math.floor((153 * m + 2) / 5) +
      365 * y +
      Math.floor(y / 4) -
      32083;
  }
  return jd;
}

export function jdToDate(jd: number): { day: number; month: number; year: number } {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = b * 100 + d - 4800 + Math.floor(m / 10);
  return { day, month, year };
}

function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}

/**
 * Returns Sun ecliptic longitude in degrees [0, 360) for a given Julian Day.
 */
export function getSunLongitudeDeg(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) % 360;
  if (L < 0) L += 360;
  return L;
}

function getSunLongitudeSector(dayNumber: number, timeZone: number): number {
  return Math.floor((getSunLongitudeDeg(dayNumber, timeZone) / 360) * 12);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitudeSector(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i += 1;
    arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  isLeap: boolean;
  jd: number;
}

export function convertSolarToLunar(
  dd: number,
  mm: number,
  yy: number,
  timeZone = 7
): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    isLeap: lunarLeap,
    jd: dayNumber,
  };
}

export function convertLunarToSolar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap: boolean,
  timeZone = 7
): { day: number; month: number; year: number } {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth <= 0) leapMonth += 12;
    if (lunarLeap && lunarMonth !== leapMonth) {
      throw new Error(`Tháng ${lunarMonth} năm ${lunarYear} không phải tháng nhuận.`);
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  } else if (lunarLeap) {
    throw new Error(`Năm ${lunarYear} không có tháng nhuận.`);
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}

export function getStemBranchLabel(stemIdx: number, branchIdx: number): string {
  const s = ((stemIdx % 10) + 10) % 10;
  const b = ((branchIdx % 12) + 12) % 12;
  return `${HEAVENLY_STEMS[s]} ${EARTHLY_BRANCHES[b]}`;
}

export function getNapAm(stemIdx: number, branchIdx: number): string {
  const s = ((stemIdx % 10) + 10) % 10;
  const b = ((branchIdx % 12) + 12) % 12;
  for (let i = 0; i < 60; i++) {
    if (i % 10 === s && i % 12 === b) {
      return NAP_AM_60[Math.floor(i / 2)];
    }
  }
  return NAP_AM_60[0];
}

export function getHourBranchIndex(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return Math.floor((h + 1) / 2) % 12;
}

export function getSolarTermIndex(jd: number, timeZone = 7): number {
  // 24 solar terms; 0 = Xuân Phân (0°), 21 = Đông Chí (270°), 22 = Tiểu Hàn, 23 = Đại Hàn, 315° = Lập Xuân
  const deg = getSunLongitudeDeg(jd, timeZone);
  return Math.floor(deg / 15) % 24;
}

export const SOLAR_TERM_NAMES = [
  'Xuân Phân', 'Thanh Minh', 'Cốc Vũ', 'Lập Hạ', 'Tiểu Mãn', 'Mang Chủng',
  'Hạ Chí', 'Tiểu Thử', 'Đại Thử', 'Lập Thu', 'Xử Thử', 'Bạch Lộ',
  'Thu Phân', 'Hàn Lộ', 'Sương Giáng', 'Lập Đông', 'Tiểu Tuyết', 'Đại Tuyết',
  'Đông Chí', 'Tiểu Hàn', 'Đại Hàn', 'Lập Xuân', 'Vũ Thủy', 'Kinh Trập',
] as const;

export function getDayStemBranch(jd: number): { stem: number; branch: number } {
  // Verified epoch: JD 2451545 (2000-01-01) is Mậu Ngọ (stem 4, branch 6)
  // Check: (2451545 + 9) % 10 = 4 (Mậu); (2451545 + 1) % 12 = 6 (Ngọ)
  const stem = ((jd + 9) % 10 + 10) % 10;
  const branch = ((jd + 1) % 12 + 12) % 12;
  return { stem, branch };
}

export function getYearStemBranchByLunar(lunarYear: number): { stem: number; branch: number } {
  const stem = ((lunarYear + 6) % 10 + 10) % 10;
  const branch = ((lunarYear + 8) % 12 + 12) % 12;
  return { stem, branch };
}

export function getMonthStemBranchFromLunar(
  yearStem: number,
  lunarMonth: number
): { stem: number; branch: number } {
  // Dần is lunarMonth 1 -> branchIdx 2
  const branch = (lunarMonth + 1) % 12;
  // Five Tigers Seeking Month rule: Giáp/Kỷ -> Bính Dần (2), Ất/Canh -> Mậu Dần (4), etc.
  const firstMonthStem = ((yearStem % 5) * 2 + 2) % 10;
  const stem = (firstMonthStem + (lunarMonth - 1)) % 10;
  return { stem, branch };
}

export function getHourStemBranch(
  dayStem: number,
  hour: number
): { stem: number; branch: number } {
  const branch = getHourBranchIndex(hour);
  // Five Rats Seeking Hour rule: Giáp/Kỷ -> Giáp Tý (0), Ất/Canh -> Bính Tý (2), etc.
  const firstHourStem = ((dayStem % 5) * 2) % 10;
  const stem = (firstHourStem + branch) % 10;
  return { stem, branch };
}
