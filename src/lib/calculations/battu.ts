/**
 * Deterministic Bát Tự (Tứ Trụ / Four Pillars of Destiny) Calculator.
 * School: Tử Bình cổ điển (Solar-term boundaries by sun ecliptic longitude).
 * All outputs are strictly classified as SYMBOLIC cultural/metaphysical interpretations.
 */

import {
  BRANCH_ELEMENT,
  BRANCH_HIDDEN_STEMS,
  EARTHLY_BRANCHES,
  FiveElement,
  HEAVENLY_STEMS,
  SOLAR_TERM_NAMES,
  STEM_ELEMENT,
  STEM_POLARITY,
  convertLunarToSolar,
  getDayStemBranch,
  getHourStemBranch,
  getNapAm,
  getSolarTermIndex,
  getStemBranchLabel,
  getSunLongitudeDeg,
  jdFromDate,
} from './calendar';
import type { BirthProfile } from '../types';

export interface PillarDetail {
  key: 'year' | 'month' | 'day' | 'hour';
  labelVi: string;
  labelEn: string;
  stemIdx: number;
  branchIdx: number;
  stemName: string;
  branchName: string;
  canChi: string;
  stemElement: FiveElement;
  branchElement: FiveElement;
  polarity: 'Dương' | 'Âm';
  napAm: string;
  hiddenStems: string[];
  tenGodVi: string;
}

export interface LuckPillar {
  index: number;
  startAge: number;
  endAge: number;
  startYear: number;
  canChi: string;
  stemElement: FiveElement;
  branchElement: FiveElement;
  tenGodVi: string;
}

export interface BatTuChart {
  school: string;
  epistemicClass: 'SYMBOLIC';
  solarDateLabel: string;
  solarTermAtBirth: string;
  pillars: PillarDetail[];
  dayMaster: {
    stemIdx: number;
    stemName: string;
    element: FiveElement;
    polarity: 'Dương' | 'Âm';
    strengthEstimate: 'Vượng' | 'Cân bằng' | 'Nhược';
    strengthScore: number; // transparent rule index 0..100
    favorableElements: FiveElement[];
    cautionElements: FiveElement[];
  };
  elementDistribution: Record<FiveElement, number>;
  luckPillars: LuckPillar[];
  currentYearPillar: { year: number; canChi: string; tenGodVi: string };
  currentMonthPillar: { month: number; canChi: string; tenGodVi: string };
  notes: string[];
  ruleSource: string;
}

const ELEMENT_ORDER: FiveElement[] = ['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy'];

function elementRelation(dayEl: FiveElement, targetEl: FiveElement): 'same' | 'produces' | 'controls' | 'controlledBy' | 'producedBy' {
  const di = ELEMENT_ORDER.indexOf(dayEl);
  const ti = ELEMENT_ORDER.indexOf(targetEl);
  const diff = (ti - di + 5) % 5;
  if (diff === 0) return 'same';
  if (diff === 1) return 'produces';
  if (diff === 2) return 'controls';
  if (diff === 3) return 'controlledBy';
  return 'producedBy';
}

export function getTenGod(dayStemIdx: number, targetStemIdx: number): string {
  if (dayStemIdx === targetStemIdx) return 'Tỷ Kiên';
  const dayEl = STEM_ELEMENT[dayStemIdx];
  const targetEl = STEM_ELEMENT[targetStemIdx];
  const samePol = STEM_POLARITY[dayStemIdx] === STEM_POLARITY[targetStemIdx];
  const rel = elementRelation(dayEl, targetEl);

  switch (rel) {
    case 'same':
      return samePol ? 'Tỷ Kiên' : 'Kiếp Tài';
    case 'produces':
      return samePol ? 'Thực Thần' : 'Thương Quan';
    case 'controls':
      return samePol ? 'Thiên Tài' : 'Chính Tài';
    case 'controlledBy':
      return samePol ? 'Thất Sát' : 'Chính Quan';
    case 'producedBy':
      return samePol ? 'Thiên Ấn' : 'Chính Ấn';
  }
}

export function getSolarBatTuYear(
  day: number,
  month: number,
  year: number,
  tz: number,
  hour = 12,
  minute = 0
): number {
  // Bát Tự year begins at Lập Xuân (Sun longitude = 315°), typically Feb 3–5.
  const jdExact = jdFromDate(day, month, year) + (hour + minute / 60) / 24;
  const sunLon = getSunLongitudeDeg(jdExact, tz);
  if (month === 1 || (month === 2 && sunLon < 315 && sunLon > 270)) {
    return year - 1;
  }
  return year;
}

export function getSolarMonthBranch(sunLon: number): number {
  // Lập Xuân (315°) -> Dần (2), Kinh Trập (345°) -> Mão (3), Thanh Minh (15°) -> Thìn (4), ...
  const shifted = (sunLon - 315 + 360) % 360;
  const monthOffset = Math.floor(shifted / 30); // 0..11
  return (2 + monthOffset) % 12;
}

export function calculateBatTu(profile: BirthProfile, referenceYear = new Date().getFullYear()): BatTuChart {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar =
    profile.inputType === 'lunar'
      ? convertLunarToSolar(
          profile.day,
          profile.month,
          profile.year,
          Boolean(profile.isLunarLeapMonth),
          tz
        )
      : { day: profile.day, month: profile.month, year: profile.year };

  // Late Zi hour rule (23:00–23:59): next day pillar starts at 23:00,
  // while astronomical solar-term longitude uses exact birth clock time.
  const baseSolarJd = jdFromDate(solar.day, solar.month, solar.year);
  const jdSolarExact = baseSolarJd + (profile.hour + profile.minute / 60) / 24;
  let jd = baseSolarJd;
  const adjustedSolar = { ...solar };
  if (profile.hour >= 23) {
    jd += 1;
  }

  const btYear = getSolarBatTuYear(solar.day, solar.month, solar.year, tz, profile.hour, profile.minute);
  const yearStem = ((btYear + 6) % 10 + 10) % 10;
  const yearBranch = ((btYear + 8) % 12 + 12) % 12;

  const sunLon = getSunLongitudeDeg(jdSolarExact, tz);
  const monthBranch = getSolarMonthBranch(sunLon);
  // Month offset from Dần (0..11)
  const monthOrder = (monthBranch - 2 + 12) % 12;
  const firstMonthStem = ((yearStem % 5) * 2 + 2) % 10;
  const monthStem = (firstMonthStem + monthOrder) % 10;

  const daySB = getDayStemBranch(jd);
  const hourSB = getHourStemBranch(daySB.stem, profile.hour);

  const dayMasterStem = daySB.stem;
  const dayMasterEl = STEM_ELEMENT[dayMasterStem];

  const makePillar = (
    key: PillarDetail['key'],
    labelVi: string,
    labelEn: string,
    stemIdx: number,
    branchIdx: number,
    isDay = false
  ): PillarDetail => ({
    key,
    labelVi,
    labelEn,
    stemIdx,
    branchIdx,
    stemName: HEAVENLY_STEMS[stemIdx],
    branchName: EARTHLY_BRANCHES[branchIdx],
    canChi: getStemBranchLabel(stemIdx, branchIdx),
    stemElement: STEM_ELEMENT[stemIdx],
    branchElement: BRANCH_ELEMENT[branchIdx],
    polarity: STEM_POLARITY[stemIdx],
    napAm: getNapAm(stemIdx, branchIdx),
    hiddenStems: BRANCH_HIDDEN_STEMS[branchIdx].map((s) => HEAVENLY_STEMS[s]),
    tenGodVi: isDay ? 'Nhật Chủ' : getTenGod(dayMasterStem, stemIdx),
  });

  const pillars: PillarDetail[] = [
    makePillar('year', 'Trụ Năm', 'Year Pillar', yearStem, yearBranch),
    makePillar('month', 'Trụ Tháng', 'Month Pillar', monthStem, monthBranch),
    makePillar('day', 'Trụ Ngày', 'Day Pillar', daySB.stem, daySB.branch, true),
    makePillar('hour', 'Trụ Giờ', 'Hour Pillar', hourSB.stem, hourSB.branch),
  ];

  // Weighted Five Elements distribution (stems = 1.0, main branch = 1.0, month branch = 1.5 seasonal weight, hidden = 0.25)
  const dist: Record<FiveElement, number> = {
    Mộc: 0,
    Hỏa: 0,
    Thổ: 0,
    Kim: 0,
    Thủy: 0,
  };
  pillars.forEach((p, idx) => {
    dist[p.stemElement] += 1;
    dist[p.branchElement] += idx === 1 ? 1.5 : 1;
    BRANCH_HIDDEN_STEMS[p.branchIdx].forEach((hs) => {
      dist[STEM_ELEMENT[hs]] += 0.25;
    });
  });
  (Object.keys(dist) as FiveElement[]).forEach((k) => {
    dist[k] = Number(dist[k].toFixed(2));
  });

  const totalEl = Object.values(dist).reduce((a, b) => a + b, 0) || 1;
  const di = ELEMENT_ORDER.indexOf(dayMasterEl);
  const resourceEl = ELEMENT_ORDER[(di + 4) % 5]; // sinh Nhật Chủ
  const selfEl = dayMasterEl;
  const supportRatio = ((dist[selfEl] + dist[resourceEl]) / totalEl) * 100;
  const strengthScore = Math.round(Math.min(100, Math.max(0, supportRatio)));
  const strengthEstimate: BatTuChart['dayMaster']['strengthEstimate'] =
    strengthScore >= 48 ? 'Vượng' : strengthScore >= 34 ? 'Cân bằng' : 'Nhược';

  const outputEl = ELEMENT_ORDER[(di + 1) % 5];
  const wealthEl = ELEMENT_ORDER[(di + 2) % 5];
  const officerEl = ELEMENT_ORDER[(di + 3) % 5];

  const favorableElements: FiveElement[] =
    strengthEstimate === 'Vượng'
      ? [outputEl, wealthEl, officerEl]
      : [resourceEl, selfEl];
  const cautionElements: FiveElement[] =
    strengthEstimate === 'Vượng'
      ? [resourceEl, selfEl]
      : [outputEl, officerEl];

  // Đại Vận direction: Yang Male / Yin Female go forward; Yin Male / Yang Female go backward
  const isYangYear = yearStem % 2 === 0;
  const isForward =
    (profile.genderConvention === 'male' && isYangYear) ||
    (profile.genderConvention === 'female' && !isYangYear);
  const step = isForward ? 1 : -1;

  // Start age based on ecliptic degrees to next/prev Tiết (solar term boundary starts at 315° Lập Xuân, 3° ≈ 1 year)
  const degInTerm = (sunLon - 315 + 360) % 30;
  const distDeg = isForward ? 30 - degInTerm : degInTerm;
  const startAge = Math.max(1, Math.min(10, Math.round(distDeg / 3)));

  const luckPillars: LuckPillar[] = Array.from({ length: 8 }, (_, idx) => {
    const offset = (idx + 1) * step;
    const s = ((monthStem + offset) % 10 + 10) % 10;
    const b = ((monthBranch + offset) % 12 + 12) % 12;
    const age = startAge + idx * 10;
    return {
      index: idx + 1,
      startAge: age,
      endAge: age + 9,
      startYear: btYear + age,
      canChi: getStemBranchLabel(s, b),
      stemElement: STEM_ELEMENT[s],
      branchElement: BRANCH_ELEMENT[b],
      tenGodVi: getTenGod(dayMasterStem, s),
    };
  });

  const now = new Date();
  const tzNow = new Date(now.getTime() + tz * 3600 * 1000);
  const nowDay = tzNow.getUTCDate();
  const nowMonth = tzNow.getUTCMonth() + 1;
  const nowYear = tzNow.getUTCFullYear();
  const nowHour = tzNow.getUTCHours();
  const nowMin = tzNow.getUTCMinutes();
  const todayJdExact = jdFromDate(nowDay, nowMonth, nowYear) + (nowHour + nowMin / 60) / 24;
  const todaySunLon = getSunLongitudeDeg(todayJdExact, tz);
  const curBtYear = getSolarBatTuYear(nowDay, nowMonth, nowYear, tz, nowHour, nowMin);
  const activeRefYear = referenceYear === nowYear ? curBtYear : referenceYear;
  const curYearStem = ((activeRefYear + 6) % 10 + 10) % 10;
  const curYearBranch = ((activeRefYear + 8) % 12 + 12) % 12;
  const curMonthBranch = getSolarMonthBranch(todaySunLon);
  const curMonthOrder = (curMonthBranch - 2 + 12) % 12; // 0 = Dần .. 11 = Sửu
  const curMonth = curMonthOrder + 1;
  const curMonthStem = (((curYearStem % 5) * 2 + 2) + curMonthOrder) % 10;

  const termIdx = getSolarTermIndex(jdSolarExact, tz);
  const notes: string[] = [
    `Trụ tháng xác định theo tiết khí (kinh độ Mặt Trời ${sunLon.toFixed(2)}° — ${SOLAR_TERM_NAMES[termIdx]}).`,
    `Đại vận khởi theo chiều ${isForward ? 'Thuận' : 'Nghịch'} dựa trên năm ${isYangYear ? 'Dương' : 'Âm'} và quy ước giới tính trường phái Tử Bình.`,
    'Phân tích cân bằng Ngũ Hành sử dụng trọng số minh bạch (Can 1.0 · Chi 1.0 · Nguyệt Lệnh 1.5 · Tàng Can 0.25) và chỉ mang tính chiêm nghiệm biểu tượng.',
  ];
  if (profile.timeCertainty !== 'exact') {
    notes.push('Cảnh báo: Giờ sinh chưa chắc chắn chính xác — Trụ Giờ và các luận điểm liên quan có độ bất định cao.');
  }
  if (profile.hour >= 23) {
    notes.push('Áp dụng quy ước chuyển ngày từ 23:00 (giờ Tý muộn / Dạ Tý) cho Trụ Ngày.');
  }

  return {
    school: 'Tử Bình Cổ Điển (Tiết Khí Thiên Văn)',
    epistemicClass: 'SYMBOLIC',
    solarDateLabel: `${String(adjustedSolar.day).padStart(2, '0')}/${String(adjustedSolar.month).padStart(2, '0')}/${adjustedSolar.year} ${String(profile.hour).padStart(2, '0')}:${String(profile.minute).padStart(2, '0')} (UTC${tz >= 0 ? '+' : ''}${tz})`,
    solarTermAtBirth: SOLAR_TERM_NAMES[termIdx],
    pillars,
    dayMaster: {
      stemIdx: dayMasterStem,
      stemName: HEAVENLY_STEMS[dayMasterStem],
      element: dayMasterEl,
      polarity: STEM_POLARITY[dayMasterStem],
      strengthEstimate,
      strengthScore,
      favorableElements,
      cautionElements,
    },
    elementDistribution: dist,
    luckPillars,
    currentYearPillar: {
      year: activeRefYear,
      canChi: getStemBranchLabel(curYearStem, curYearBranch),
      tenGodVi: getTenGod(dayMasterStem, curYearStem),
    },
    currentMonthPillar: {
      month: curMonth,
      canChi: getStemBranchLabel(curMonthStem, curMonthBranch),
      tenGodVi: getTenGod(dayMasterStem, curMonthStem),
    },
    notes,
    ruleSource: 'Quy ước Tử Bình chuẩn · Chuyển đổi Tiết Khí theo Jean Meeus (Astronomical Algorithms)',
  };
}
