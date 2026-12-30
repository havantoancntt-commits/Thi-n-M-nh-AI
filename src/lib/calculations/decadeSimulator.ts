/**
 * 10-Year Multi-Timeline Strategic Simulator (Bản Đồ Thế Cờ 10 Năm).
 * Projects 10 sequential years anchored to:
 *  - Bát Tự Đại Vận (10-year Luck Pillars) matched to exact user age
 *  - Lưu Niên Can Chi & Thập Thần relation to Day Master
 *  - Deterministic Jupiter (~11.86y) & Saturn (~29.46y) cycle resonances vs natal Sun
 *  - Pythagorean Personal Year (1..9)
 *  - Optional Big Five / Behavior risk capacity adjustment
 *
 * Strictly transparent symbolic planning & scenario spread simulation (not guaranteed prediction).
 */

import {
  BRANCH_ELEMENT,
  STEM_ELEMENT,
  convertLunarToSolar,
  getYearStemBranchByLunar,
  getStemBranchLabel,
  type FiveElement,
} from './calendar';
import { getTenGod, type BatTuChart, type LuckPillar } from './battu';
import type { NatalChart } from './astrology';
import type { BehaviorProfile, BigFiveScores, BirthProfile } from '../types';

export type StrategicRiskAppetite = 'conservative' | 'balanced' | 'growth';

export type YearPhaseKind = 'accelerate' | 'pivot' | 'consolidate' | 'turbulence';

export interface DecadeYearPoint {
  offset: number; // 0..9
  year: number;
  age: number;
  yearCanChi: string;
  yearStemElement: FiveElement;
  yearBranchElement: FiveElement;
  tenGodVi: string;
  luckPillarCanChi: string;
  luckPillarAgeRange: string;
  personalYear: number; // 1..9
  easternScore: number; // 0..100
  westernScore: number; // 0..100
  numerologyScore: number; // 0..100
  compositeIndex: number; // 0..100
  jupiterPhaseLabelVi: string;
  jupiterPhaseLabelEn: string;
  saturnPhaseLabelVi: string;
  saturnPhaseLabelEn: string;
  phase: YearPhaseKind;
  // Relative cumulative strategic index starting at 100
  baselineTrajectory: number;
  expandTrajectory: number;
  defendTrajectory: number;
  pushFocusVi: string;
  pushFocusEn: string;
  brakeFocusVi: string;
  brakeFocusEn: string;
  decisionPromptVi: string;
  decisionPromptEn: string;
}

export interface DecadeSimulationReport {
  epistemicClass: 'SYMBOLIC';
  startYear: number;
  endYear: number;
  riskAppetite: StrategicRiskAppetite;
  hasPsychologySync: boolean;
  years: DecadeYearPoint[];
  peakYear: DecadeYearPoint;
  turbulenceYear: DecadeYearPoint;
  pivotYears: DecadeYearPoint[];
  phaseCounts: Record<YearPhaseKind, number>;
  endBaseline: number;
  endExpand: number;
  endDefend: number;
}

export const PHASE_META: Record<
  YearPhaseKind,
  { vi: string; en: string; color: string; textClass: string; descVi: string; descEn: string }
> = {
  accelerate: {
    vi: 'Cửa sổ tăng tốc',
    en: 'Acceleration Window',
    color: '#E5C76B',
    textClass: 'text-[#F8E8B0]',
    descVi: 'Nhịp biểu tượng đồng thuận cao, phù hợp mở rộng năng lực, thương hiệu và sáng kiến trọng điểm.',
    descEn: 'High symbolic alignment suited for scaling initiatives, visibility, and capability.',
  },
  pivot: {
    vi: 'Bản lề chuyển pha',
    en: 'Pivot Point',
    color: '#7DD3FC',
    textClass: 'text-sky-300',
    descVi: 'Giao thoa Đại Vận hoặc Năm Cá Nhân chuyển nhịp — nên tái định vị ưu tiên thay vì giữ quán tính cũ.',
    descEn: 'Luck-pillar or personal-year transition — reposition priorities instead of running on autopilot.',
  },
  consolidate: {
    vi: 'Tích lũy chiến lược',
    en: 'Strategic Consolidation',
    color: '#C4B5FD',
    textClass: 'text-violet-300',
    descVi: 'Nhịp ổn định lý tưởng để hệ thống hóa quy trình, tích lũy nguồn lực và đào sâu chuyên môn.',
    descEn: 'Steady phase for tightening systems, compounding reserves, and deepening craft.',
  },
  turbulence: {
    vi: 'Vùng nhiễu động',
    en: 'Turbulence Zone',
    color: '#FDA4AF',
    textClass: 'text-rose-300',
    descVi: 'Nhiều yếu tố va chạm biểu tượng — ưu tiên quản trị rủi ro, giữ dự phòng và thử nghiệm nhỏ.',
    descEn: 'Heightened symbolic friction — favor downside caps, buffers, and reversible pilots.',
  },
};

const PERSONAL_YEAR_SCORE: Record<number, number> = {
  1: 82, 2: 58, 3: 76, 4: 60, 5: 72, 6: 68, 7: 50, 8: 84, 9: 54,
};

const PERSONAL_YEAR_FOCUS: Record<
  number,
  { pushVi: string; pushEn: string; brakeVi: string; brakeEn: string; promptVi: string; promptEn: string }
> = {
  1: {
    pushVi: 'Khởi xướng 1 hướng đi mới dài hạn có tiêu chí đo lường rõ.',
    pushEn: 'Launch one long-horizon initiative with measurable milestones.',
    brakeVi: 'Tránh mở quá 2 mặt trận cùng lúc trong nửa đầu năm.',
    brakeEn: 'Avoid opening more than two major fronts in H1.',
    promptVi: 'Viên gạch nền móng nào của chu kỳ 9 năm tới đáng đặt xuống ngay năm nay?',
    promptEn: 'Which cornerstone bet deserves to open your next 9-year cycle?',
  },
  2: {
    pushVi: 'Xây dựng đồng minh chiến lược, lắng nghe phản hồi và tinh chỉnh hợp tác.',
    pushEn: 'Deepen strategic alliances and refine collaboration mechanics.',
    brakeVi: 'Tránh ép tiến độ quyết định lớn khi thông tin hai bên chưa minh bạch.',
    brakeEn: 'Do not force irreversible commitments before mutual clarity.',
    promptVi: 'Mối quan hệ nào sẽ nhân bội đòn bẩy nếu bạn đầu tư sự tin cậy kiên nhẫn?',
    promptEn: 'Which alliance compounds your leverage through patient alignment?',
  },
  3: {
    pushVi: 'Khuếch đại thương hiệu cá nhân, trình bày ý tưởng và mở rộng mạng lưới.',
    pushEn: 'Amplify voice, publish key work, and expand strategic network.',
    brakeVi: 'Kiểm soát chi phí cảm hứng và cam kết xã giao không tạo giá trị lõi.',
    brakeEn: 'Curb scattershot commitments that dilute core execution.',
    promptVi: 'Thông điệp hoặc sản phẩm nào nên được đưa ra ánh sáng năm nay?',
    promptEn: 'Which idea or body of work is ready for broader visibility?',
  },
  4: {
    pushVi: 'Hệ thống hóa quy trình, củng cố nền móng tài chính và kỷ luật vận hành.',
    pushEn: 'Institutionalize processes, strengthen balance sheet, and harden routines.',
    brakeVi: 'Tránh đầu cơ nóng vội hoặc phá bỏ cấu trúc đang hoạt động ổn định.',
    brakeEn: 'Avoid reckless speculation or breaking systems that already hold.',
    promptVi: 'Nút thắt vận hành nào cần khóa chặt để sẵn sàng tăng tốc ở năm sau?',
    promptEn: 'Which operational bottleneck must be sealed before scaling?',
  },
  5: {
    pushVi: 'Thử nghiệm linh hoạt, mở rộng địa bàn mới và nâng cấp kỹ năng thích ứng.',
    pushEn: 'Run reversible experiments, explore new markets, and upgrade adaptability.',
    brakeVi: 'Đặt trần thiệt hại rõ ràng cho mọi bước xoay trục bất ngờ.',
    brakeEn: 'Set strict downside caps before every sudden pivot.',
    promptVi: 'Thay đổi nào giúp bạn thoát khỏi sự trì trệ nhưng vẫn bảo toàn lõi an toàn?',
    promptEn: 'Which controlled change breaks stagnation without risking your base?',
  },
  6: {
    pushVi: 'Nâng cấp chất lượng phục vụ, gắn kết gia đình/đội ngũ nòng cốt.',
    pushEn: 'Elevate craft quality and reinforce core team or family foundations.',
    brakeVi: 'Đừng gồng gánh trách nhiệm thay người khác mà bỏ quên giới hạn bản thân.',
    brakeEn: 'Do not over-absorb others’ obligations past healthy boundaries.',
    promptVi: 'Cam kết trách nhiệm nào thực sự xứng đáng để bạn giữ trọn 3–5 năm?',
    promptEn: 'Which core responsibility genuinely deserves your next 3–5 years?',
  },
  7: {
    pushVi: 'Đào sâu nghiên cứu, kiểm toán tư duy và tinh lọc chiến lược dài hạn.',
    pushEn: 'Deepen research, audit assumptions, and prune noisy obligations.',
    brakeVi: 'Hạn chế mở rộng vốn lớn khi bằng chứng thực nghiệm còn mỏng.',
    brakeEn: 'Avoid heavy capital expansion while evidence remains thin.',
    promptVi: 'Giả định cũ nào bạn đang giữ theo thói quen nhưng đã đến lúc loại bỏ?',
    promptEn: 'Which legacy assumption has expired and should be retired?',
  },
  8: {
    pushVi: 'Thu hoạch thành quả tích lũy, tối ưu hiệu suất vốn và quyết đoán chốt thương vụ.',
    pushEn: 'Harvest compounded equity, optimize capital allocation, and execute decisively.',
    brakeVi: 'Tránh phô trương hoặc bỏ qua biên an toàn khi mọi thứ đang thuận buồm.',
    brakeEn: 'Guard against hubris and thinning margins when tailwinds peak.',
    promptVi: 'Đòn bẩy nào cần khóa lợi nhuận thành tài sản bền vững trong năm nay?',
    promptEn: 'How will you convert peak momentum into durable, durable reserves?',
  },
  9: {
    pushVi: 'Đóng gói chu kỳ cũ, thanh lọc cam kết kém hiệu quả và giải phóng dung lượng.',
    pushEn: 'Close legacy loops, sunset low-yield commitments, and clear bandwidth.',
    brakeVi: 'Tránh bám víu dự án đã hết vòng đời vì tiếc chi phí chìm.',
    brakeEn: 'Do not cling to expired bets out of sunk-cost attachment.',
    promptVi: 'Điều gì cần được khép lại dứt khoát để bạn bước nhẹ sang thập kỷ mới?',
    promptEn: 'What deserves a clean ending so you enter the next cycle lighter?',
  },
};

function reduceTo9(n: number): number {
  let v = Math.abs(Math.floor(n));
  while (v > 9) {
    v = String(v)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return v === 0 ? 9 : v;
}

function normalizeDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function angularDistance(a: number, b: number): number {
  const d = Math.abs(normalizeDeg(a) - normalizeDeg(b));
  return d > 180 ? 360 - d : d;
}

function approxJupiterLon(year: number): number {
  // J2000.0 mean longitude ~34.4°, period 11.862 years
  return normalizeDeg(34.4 + (year - 2000 + 0.5) * (360 / 11.862));
}

function approxSaturnLon(year: number): number {
  // J2000.0 mean longitude ~49.9°, period 29.457 years
  return normalizeDeg(49.9 + (year - 2000 + 0.5) * (360 / 29.457));
}

function evalPlanetResonance(
  transitLon: number,
  natalSunLon: number,
  isJupiter: boolean
): { score: number; vi: string; en: string } {
  const d = angularDistance(transitLon, natalSunLon);
  const scoreAngle = (target: number, bonus: number, orb = 24) => {
    const gap = Math.abs(d - target);
    if (gap <= orb) return bonus * (1 - gap / (orb * 1.4));
    return 0;
  };
  if (isJupiter) {
    if (Math.abs(d - 0) <= 22) return { score: 86, vi: 'Mộc tinh Trùng tụ (Mở vận)', en: 'Jupiter Conjunction (Expand)' };
    if (Math.abs(d - 120) <= 22) return { score: 84, vi: 'Mộc tinh Tam hợp (Thuận lực)', en: 'Jupiter Trine (Tailwind)' };
    if (Math.abs(d - 60) <= 20) return { score: 74, vi: 'Mộc tinh Lục hợp (Gợi cơ hội)', en: 'Jupiter Sextile (Openings)' };
    if (Math.abs(d - 180) <= 20) return { score: 66, vi: 'Mộc tinh Đối xung (Cân sức)', en: 'Jupiter Opposition (Balance)' };
    if (Math.abs(d - 90) <= 20) return { score: 56, vi: 'Mộc tinh Vuông góc (Tiết chế)', en: 'Jupiter Square (Pace Growth)' };
    return {
      score: Math.round(64 + scoreAngle(120, 12, 45) + scoreAngle(0, 10, 45)),
      vi: 'Mộc tinh Ổn định',
      en: 'Jupiter Neutral',
    };
  }
  if (Math.abs(d - 0) <= 18) return { score: 42, vi: 'Thổ tinh Trùng tụ (Tái cấu trúc)', en: 'Saturn Conjunction (Restructure)' };
  if (Math.abs(d - 90) <= 18) return { score: 40, vi: 'Thổ tinh Vuông góc (Thử tải)', en: 'Saturn Square (Stress Test)' };
  if (Math.abs(d - 180) <= 18) return { score: 44, vi: 'Thổ tinh Đối xung (Định biên)', en: 'Saturn Opposition (Boundaries)' };
  if (Math.abs(d - 120) <= 20) return { score: 76, vi: 'Thổ tinh Tam hợp (Bền vững)', en: 'Saturn Trine (Stability)' };
  if (Math.abs(d - 60) <= 18) return { score: 70, vi: 'Thổ tinh Lục hợp (Xây nền)', en: 'Saturn Sextile (Build Base)' };
  return { score: 60, vi: 'Thổ tinh Trung tính', en: 'Saturn Neutral' };
}

function getBirthSolar(birth: BirthProfile) {
  if (birth.inputType === 'lunar') {
    return convertLunarToSolar(
      birth.day,
      birth.month,
      birth.year,
      Boolean(birth.isLunarLeapMonth),
      birth.timezoneOffsetHours
    );
  }
  return { day: birth.day, month: birth.month, year: birth.year };
}

function findLuckPillarForAge(pillars: LuckPillar[], age: number): LuckPillar | null {
  for (const p of pillars) {
    if (age >= p.startAge && age <= p.endAge) return p;
  }
  if (pillars.length === 0) return null;
  if (age < pillars[0].startAge) return pillars[0];
  return pillars[pillars.length - 1];
}

function elementAlignmentScore(el: FiveElement, batTu: BatTuChart): number {
  if (batTu.dayMaster.favorableElements.includes(el)) return 14;
  if (batTu.dayMaster.cautionElements.includes(el)) return -12;
  return 0;
}

export function simulateDecade(params: {
  birth: BirthProfile;
  batTu: BatTuChart;
  natal: NatalChart;
  startYear: number;
  riskAppetite?: StrategicRiskAppetite;
  bigFive?: BigFiveScores | null;
  behavior?: BehaviorProfile | null;
}): DecadeSimulationReport {
  const {
    birth,
    batTu,
    natal,
    startYear,
    riskAppetite = 'balanced',
    bigFive = null,
    behavior = null,
  } = params;

  const solar = getBirthSolar(birth);
  const sunLon = natal.planets.find((p) => p.id === 'sun')?.longitude ?? natal.sunSign.index * 30 + 15;

  // Risk modifier grounded in user preferences & optional psychology
  const appetiteMult = riskAppetite === 'growth' ? 1.25 : riskAppetite === 'conservative' ? 0.78 : 1.0;
  const disciplineBonus = bigFive ? (bigFive.conscientiousness - 50) / 250 : behavior ? (behavior.disciplineScore - 5) / 50 : 0;
  const resilienceBuffer = behavior ? (behavior.resilienceScore - 5) / 60 : bigFive ? (50 - bigFive.neuroticism) / 300 : 0;

  let baseCum = 100;
  let expandCum = 100;
  let defendCum = 100;
  let prevLuckCanChi: string | null = null;

  const years: DecadeYearPoint[] = [];
  const phaseCounts: Record<YearPhaseKind, number> = {
    accelerate: 0,
    pivot: 0,
    consolidate: 0,
    turbulence: 0,
  };

  for (let i = 0; i < 10; i++) {
    const year = startYear + i;
    const age = Math.max(0, year - solar.year);
    const ysb = getYearStemBranchByLunar(year);
    const yStemEl = STEM_ELEMENT[ysb.stem];
    const yBranchEl = BRANCH_ELEMENT[ysb.branch];
    const yearCanChi = getStemBranchLabel(ysb.stem, ysb.branch);
    const tenGodVi = getTenGod(batTu.dayMaster.stemIdx, ysb.stem);

    const luck = findLuckPillarForAge(batTu.luckPillars, age);
    const luckCanChi = luck?.canChi ?? batTu.pillars[1]?.canChi ?? yearCanChi;
    const luckAgeRange = luck ? `${luck.startAge}–${luck.endAge}` : '—';
    const luckShift = prevLuckCanChi !== null && luckCanChi !== prevLuckCanChi;
    prevLuckCanChi = luckCanChi;

    // Eastern composite
    let easternScore =
      60 +
      elementAlignmentScore(yStemEl, batTu) +
      Math.round(elementAlignmentScore(yBranchEl, batTu) * 0.85);
    if (luck) {
      easternScore += Math.round(elementAlignmentScore(luck.stemElement, batTu) * 0.55);
      easternScore += Math.round(elementAlignmentScore(luck.branchElement, batTu) * 0.45);
    }
    easternScore = Math.max(24, Math.min(96, easternScore));

    // Western Jupiter + Saturn cycle resonance
    const jup = evalPlanetResonance(approxJupiterLon(year), sunLon, true);
    const sat = evalPlanetResonance(approxSaturnLon(year), sunLon, false);
    const westernScore = Math.max(25, Math.min(95, Math.round(jup.score * 0.55 + sat.score * 0.45)));

    // Numerology Personal Year
    const personalYear = reduceTo9(solar.day + solar.month + year);
    const numerologyScore = PERSONAL_YEAR_SCORE[personalYear] ?? 65;

    const compositeIndex = Math.max(
      25,
      Math.min(96, Math.round(easternScore * 0.42 + westernScore * 0.36 + numerologyScore * 0.22))
    );

    let phase: YearPhaseKind;
    if (luckShift || personalYear === 1 || personalYear === 9) {
      phase = compositeIndex >= 72 ? 'accelerate' : 'pivot';
    } else if (compositeIndex >= 70) {
      phase = 'accelerate';
    } else if (compositeIndex <= 50) {
      phase = 'turbulence';
    } else {
      phase = 'consolidate';
    }
    phaseCounts[phase] += 1;

    // Compute relative multi-timeline curves around composite delta
    const centered = (compositeIndex - 58) / 100; // roughly -0.33 .. +0.38
    const baseDelta = 0.045 + centered * 0.22 * appetiteMult + disciplineBonus * 0.04;
    const expandDelta =
      0.04 +
      (centered >= 0
        ? centered * 0.44 * appetiteMult + disciplineBonus * 0.06
        : centered * 0.34 * appetiteMult - Math.max(0, -resilienceBuffer) * 0.05);
    const defendDelta =
      0.055 +
      (centered >= 0
        ? centered * 0.14
        : centered * 0.08 + Math.max(0, resilienceBuffer) * 0.03);

    baseCum = Math.round(baseCum * (1 + baseDelta) * 10) / 10;
    expandCum = Math.round(Math.max(40, expandCum * (1 + expandDelta)) * 10) / 10;
    defendCum = Math.round(defendCum * (1 + defendDelta) * 10) / 10;

    const pyMeta = PERSONAL_YEAR_FOCUS[personalYear] ?? PERSONAL_YEAR_FOCUS[4];
    years.push({
      offset: i,
      year,
      age,
      yearCanChi,
      yearStemElement: yStemEl,
      yearBranchElement: yBranchEl,
      tenGodVi,
      luckPillarCanChi: luckCanChi,
      luckPillarAgeRange: luckAgeRange,
      personalYear,
      easternScore,
      westernScore,
      numerologyScore,
      compositeIndex,
      jupiterPhaseLabelVi: jup.vi,
      jupiterPhaseLabelEn: jup.en,
      saturnPhaseLabelVi: sat.vi,
      saturnPhaseLabelEn: sat.en,
      phase,
      baselineTrajectory: baseCum,
      expandTrajectory: expandCum,
      defendTrajectory: defendCum,
      pushFocusVi: luckShift
        ? `Chuyển Đại Vận sang ${luckCanChi}: ${pyMeta.pushVi}`
        : pyMeta.pushVi,
      pushFocusEn: luckShift
        ? `Luck Pillar shift to ${luckCanChi}: ${pyMeta.pushEn}`
        : pyMeta.pushEn,
      brakeFocusVi: pyMeta.brakeVi,
      brakeFocusEn: pyMeta.brakeEn,
      decisionPromptVi: pyMeta.promptVi,
      decisionPromptEn: pyMeta.promptEn,
    });
  }

  const peakYear = [...years].sort((a, b) => b.compositeIndex - a.compositeIndex)[0];
  const turbulenceYear = [...years].sort((a, b) => a.compositeIndex - b.compositeIndex)[0];
  const pivotYears = years.filter((y) => y.phase === 'pivot');
  const last = years[years.length - 1];

  return {
    epistemicClass: 'SYMBOLIC',
    startYear,
    endYear: startYear + 9,
    riskAppetite,
    hasPsychologySync: Boolean(bigFive || behavior),
    years,
    peakYear,
    turbulenceYear,
    pivotYears,
    phaseCounts,
    endBaseline: last.baselineTrajectory,
    endExpand: last.expandTrajectory,
    endDefend: last.defendTrajectory,
  };
}
