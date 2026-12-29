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

export interface PillarInteraction {
  kind: 'Thiên Can Ngũ Hợp' | 'Địa Chi Lục Hợp' | 'Địa Chi Tam Hợp' | 'Địa Chi Lục Xung' | 'Địa Chi Lục Hại';
  pair: string;
  nature: 'Hài hòa' | 'Chuyển hóa' | 'Cần lưu ý';
  note: string;
}

export interface ThanSatItem {
  name: string;
  pillarLabels: string[];
  branches: string[];
  note: string;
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
  interactions: PillarInteraction[];
  khongVongBranches: string[];
  thanSat: ThanSatItem[];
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

  // Weighted Five Elements distribution (stems = 1.0, main branch = 1.0, month branch = 1.6 seasonal weight,
  // hidden stems weighted classically: Bản khí 0.6 · Trung khí 0.25 · Dư khí 0.15)
  const HIDDEN_WEIGHTS: Record<number, number[]> = {
    1: [0.65],
    2: [0.5, 0.2],
    3: [0.45, 0.2, 0.1],
  };
  const dist: Record<FiveElement, number> = {
    Mộc: 0,
    Hỏa: 0,
    Thổ: 0,
    Kim: 0,
    Thủy: 0,
  };
  pillars.forEach((p, idx) => {
    dist[p.stemElement] += 1;
    dist[p.branchElement] += idx === 1 ? 1.6 : 1;
    const hsList = BRANCH_HIDDEN_STEMS[p.branchIdx];
    const ws = HIDDEN_WEIGHTS[hsList.length] ?? [0.25];
    hsList.forEach((hs, hi) => {
      dist[STEM_ELEMENT[hs]] += ws[hi] ?? 0.15;
    });
  });
  (Object.keys(dist) as FiveElement[]).forEach((k) => {
    dist[k] = Number(dist[k].toFixed(2));
  });

  // Classical Can-Chi Interactions across the 4 pillars
  const interactions: PillarInteraction[] = [];
  const STEM_COMBINE: [number, number, string][] = [
    [0, 5, 'hợp hóa Thổ'],
    [1, 6, 'hợp hóa Kim'],
    [2, 7, 'hợp hóa Thủy'],
    [3, 8, 'hợp hóa Mộc'],
    [4, 9, 'hợp hóa Hỏa'],
  ];
  for (let i = 0; i < pillars.length; i++) {
    for (let j = i + 1; j < pillars.length; j++) {
      const a = pillars[i];
      const b = pillars[j];
      for (const [s1, s2, res] of STEM_COMBINE) {
        if ((a.stemIdx === s1 && b.stemIdx === s2) || (a.stemIdx === s2 && b.stemIdx === s1)) {
          interactions.push({
            kind: 'Thiên Can Ngũ Hợp',
            pair: `${a.stemName} (${a.labelVi}) – ${b.stemName} (${b.labelVi})`,
            nature: 'Hài hòa',
            note: `${a.stemName}–${b.stemName} ${res}, gợi ý sự phối hợp bổ trợ giữa hai trụ.`,
          });
        }
      }
      // Địa Chi Lục Hợp
      const LUC_HOP: [number, number, string][] = [
        [0, 1, 'Thổ'], [2, 11, 'Mộc'], [3, 10, 'Hỏa'],
        [4, 9, 'Kim'], [5, 8, 'Thủy'], [6, 7, 'Thổ/Hỏa'],
      ];
      for (const [b1, b2, el] of LUC_HOP) {
        if ((a.branchIdx === b1 && b.branchIdx === b2) || (a.branchIdx === b2 && b.branchIdx === b1)) {
          interactions.push({
            kind: 'Địa Chi Lục Hợp',
            pair: `${a.branchName} (${a.labelVi}) – ${b.branchName} (${b.labelVi})`,
            nature: 'Hài hòa',
            note: `Tương hợp địa chi xu hướng ${el}, hỗ trợ kết nối và ổn định.`,
          });
        }
      }
      // Địa Chi Lục Xung (distance 6)
      if (Math.abs(a.branchIdx - b.branchIdx) === 6) {
        interactions.push({
          kind: 'Địa Chi Lục Xung',
          pair: `${a.branchName} (${a.labelVi}) ⚔ ${b.branchName} (${b.labelVi})`,
          nature: 'Cần lưu ý',
          note: 'Trục đối xung biểu thị động lực chuyển dịch, thay đổi và cần điều tiết nhịp độ.',
        });
      }
      // Địa Chi Lục Hại
      const LUC_HAI: [number, number][] = [
        [0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10],
      ];
      for (const [b1, b2] of LUC_HAI) {
        if ((a.branchIdx === b1 && b.branchIdx === b2) || (a.branchIdx === b2 && b.branchIdx === b1)) {
          interactions.push({
            kind: 'Địa Chi Lục Hại',
            pair: `${a.branchName} (${a.labelVi}) – ${b.branchName} (${b.labelVi})`,
            nature: 'Cần lưu ý',
            note: 'Lưu ý sự lệch nhịp kỳ vọng hoặc hiểu nhầm nhỏ giữa hai bối cảnh.',
          });
        }
      }
    }
  }
  // Địa Chi Tam Hợp
  const branchSet = new Set(pillars.map((p) => p.branchIdx));
  const TAM_HOP: { members: [number, number, number]; name: string }[] = [
    { members: [8, 0, 4], name: 'Thân–Tý–Thìn (Thủy cục)' },
    { members: [11, 3, 7], name: 'Hợi–Mão–Mùi (Mộc cục)' },
    { members: [2, 6, 10], name: 'Dần–Ngọ–Tuất (Hỏa cục)' },
    { members: [5, 9, 1], name: 'Tỵ–Dậu–Sửu (Kim cục)' },
  ];
  for (const th of TAM_HOP) {
    if (th.members.every((m) => branchSet.has(m))) {
      interactions.push({
        kind: 'Địa Chi Tam Hợp',
        pair: th.name,
        nature: 'Chuyển hóa',
        note: 'Hội đủ Tam Hợp cục — nội lực hội tụ mạnh theo hành tương ứng.',
      });
    }
  }

  // Không Vong (Tuần Không) computed from Day Pillar (Nhật Trụ)
  const decadeStartBranch = ((daySB.branch - daySB.stem) % 12 + 12) % 12;
  const kv1 = (decadeStartBranch + 10) % 12;
  const kv2 = (decadeStartBranch + 11) % 12;
  const khongVongBranches = [EARTHLY_BRANCHES[kv1], EARTHLY_BRANCHES[kv2]];

  // Classical Thần Sát derived strictly from Day Stem & Year/Day Branch
  const thanSat: ThanSatItem[] = [];
  const QUY_NHAN_MAP: Record<number, number[]> = {
    0: [1, 7], 4: [1, 7], 6: [1, 7], // Giáp, Mậu, Canh -> Sửu, Mùi
    1: [0, 8], 5: [0, 8],           // Ất, Kỷ -> Tý, Thân
    2: [11, 9], 3: [11, 9],         // Bính, Đinh -> Hợi, Dậu
    7: [2, 6],                      // Tân -> Dần, Ngọ
    8: [3, 5], 9: [3, 5],           // Nhâm, Quý -> Mão, Tỵ
  };
  const VAN_XUONG_MAP: Record<number, number> = {
    0: 5, 1: 6, 2: 8, 3: 9, 4: 8, 5: 9, 6: 11, 7: 0, 8: 2, 9: 3,
  };
  const dichMaForBranch = (b: number): number => {
    if ([2, 6, 10].includes(b)) return 8; // Thân
    if ([8, 0, 4].includes(b)) return 2;  // Dần
    if ([5, 9, 1].includes(b)) return 11; // Hợi
    return 5;                             // Tỵ
  };
  const daoHoaForBranch = (b: number): number => {
    if ([2, 6, 10].includes(b)) return 3; // Mão
    if ([8, 0, 4].includes(b)) return 9;  // Dậu
    if ([5, 9, 1].includes(b)) return 6;  // Ngọ
    return 0;                             // Tý
  };

  const matchPillars = (targets: number[]) =>
    pillars.filter((p) => targets.includes(p.branchIdx)).map((p) => p.labelVi);

  const qnTargets = QUY_NHAN_MAP[dayMasterStem] ?? [];
  const qnHits = matchPillars(qnTargets);
  if (qnHits.length) {
    thanSat.push({
      name: 'Thiên Ất Quý Nhân',
      pillarLabels: qnHits,
      branches: qnTargets.map((b) => EARTHLY_BRANCHES[b]),
      note: 'Tượng trưng cho sự hỗ trợ kịp thời, cố vấn và năng lực hóa giải tình huống khó.',
    });
  }
  const vxTarget = VAN_XUONG_MAP[dayMasterStem];
  const vxHits = matchPillars([vxTarget]);
  if (vxHits.length) {
    thanSat.push({
      name: 'Văn Xương Quý Nhân',
      pillarLabels: vxHits,
      branches: [EARTHLY_BRANCHES[vxTarget]],
      note: 'Tượng trưng cho tư duy học thuật, diễn đạt mạch lạc và khả năng tự học sâu.',
    });
  }
  const dmTargets = Array.from(new Set([dichMaForBranch(yearBranch), dichMaForBranch(daySB.branch)]));
  const dmHits = matchPillars(dmTargets);
  if (dmHits.length) {
    thanSat.push({
      name: 'Dịch Mã',
      pillarLabels: dmHits,
      branches: dmTargets.map((b) => EARTHLY_BRANCHES[b]),
      note: 'Gợi ý cơ hội đến từ sự dịch chuyển, đổi mới môi trường hoặc hợp tác đa địa phương.',
    });
  }
  const dhTargets = Array.from(new Set([daoHoaForBranch(yearBranch), daoHoaForBranch(daySB.branch)]));
  const dhHits = matchPillars(dhTargets);
  if (dhHits.length) {
    thanSat.push({
      name: 'Đào Hoa (Hàm Trì)',
      pillarLabels: dhHits,
      branches: dhTargets.map((b) => EARTHLY_BRANCHES[b]),
      note: 'Tượng trưng cho sức hút giao tiếp, thẩm mỹ và duyên tương tác xã hội.',
    });
  }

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
    'Phân tích cân bằng Ngũ Hành áp dụng trọng số cổ điển (Can 1.0 · Chi 1.0 · Nguyệt Lệnh 1.6 · Tàng Can Bản/Trung/Dư khí) và chỉ mang tính chiêm nghiệm biểu tượng.',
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
    interactions,
    khongVongBranches,
    thanSat,
    notes,
    ruleSource: 'Quy ước Tử Bình chuẩn (Tam Mệnh Thông Hội / Trích Thiên Tủy) · Tiết Khí Jean Meeus',
  };
}
