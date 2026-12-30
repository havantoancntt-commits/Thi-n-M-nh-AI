/**
 * Living Life-Arc Chronicle (Trục Thời Gian Ký Ức) Engine.
 * Builds a complete birth-year → future-horizon rhythmic wave synced directly
 * with Bát Tự Đại Vận, Lưu Niên Can Chi, Jupiter/Saturn cycles, and Personal Years.
 * Overlays user-pinned real-life milestones AND real SHA-256 Ledger predictions
 * on one unified museum-grade timeline.
 *
 * Strictly zero fabricated milestones or fake resonance stats when empty.
 */

import {
  BRANCH_ELEMENT,
  STEM_ELEMENT,
  convertLunarToSolar,
  getStemBranchLabel,
  getYearStemBranchByLunar,
  type FiveElement,
} from './calendar';
import { getTenGod, type BatTuChart, type LuckPillar } from './battu';
import type { NatalChart } from './astrology';
import type { BirthProfile, Language, PredictionRecord } from '../types';

export type MilestoneCategory =
  | 'career'
  | 'learning'
  | 'relocation'
  | 'relationship'
  | 'achievement'
  | 'turning-point';

export type MilestoneValence = 'peak' | 'shift' | 'challenge';

export interface ChronicleMilestone {
  id: string;
  year: number;
  title: string;
  category: MilestoneCategory;
  valence: MilestoneValence;
  note: string;
  createdAt: string;
  integrityHash?: string;
}

export interface ChronicleYearNode {
  year: number;
  age: number;
  yearCanChi: string;
  stemElement: FiveElement;
  branchElement: FiveElement;
  tenGodVi: string;
  luckPillarCanChi: string;
  isLuckShift: boolean;
  personalYear: number;
  rhythmIndex: number; // 25..96
  isCurrentYear: boolean;
  isBirthYear: boolean;
  milestones: ChronicleMilestone[];
  predictions: PredictionRecord[];
}

export interface ChronicleResonanceStats {
  totalMilestones: number;
  peakCount: number;
  shiftCount: number;
  challengeCount: number;
  peaksOnHighWave: number;
  shiftsNearLuckTransition: number;
  avgPeakRhythm: number | null;
  avgChallengeRhythm: number | null;
}

export interface LifeChronicleReport {
  birthYear: number;
  currentYear: number;
  endYear: number;
  years: ChronicleYearNode[];
  stats: ChronicleResonanceStats;
}

export const MILESTONE_CATEGORIES: {
  id: MilestoneCategory;
  vi: string;
  en: string;
}[] = [
  { id: 'career', vi: 'Sự nghiệp', en: 'Career' },
  { id: 'learning', vi: 'Học vấn / Kỹ năng', en: 'Learning' },
  { id: 'relocation', vi: 'Chuyển nơi ở', en: 'Relocation' },
  { id: 'relationship', vi: 'Quan hệ / Gia đình', en: 'Relationships' },
  { id: 'achievement', vi: 'Thành tựu lớn', en: 'Achievement' },
  { id: 'turning-point', vi: 'Bước ngoặt', en: 'Turning Point' },
];

export const VALENCE_META: Record<
  MilestoneValence,
  { vi: string; en: string; color: string; textClass: string }
> = {
  peak: { vi: 'Đỉnh cao / Thuận lợi', en: 'Peak / Breakthrough', color: '#E5C76B', textClass: 'text-[#F8E8B0]' },
  shift: { vi: 'Chuyển mình', en: 'Transition / Shift', color: '#7DD3FC', textClass: 'text-sky-300' },
  challenge: { vi: 'Thử thách / Bài học', en: 'Challenge / Lesson', color: '#FDA4AF', textClass: 'text-rose-300' },
};

const PERSONAL_YEAR_SCORE: Record<number, number> = {
  1: 82, 2: 58, 3: 76, 4: 60, 5: 72, 6: 68, 7: 50, 8: 84, 9: 54,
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

function norm360(x: number): number {
  const m = x % 360;
  return m < 0 ? m + 360 : m;
}

function angularGap(a: number, b: number): number {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
}

function approxJupiterLon(year: number): number {
  return norm360(34.4 + (year - 2000 + 0.5) * (360 / 11.862));
}

function approxSaturnLon(year: number): number {
  return norm360(49.9 + (year - 2000 + 0.5) * (360 / 29.457));
}

function cycleScore(transitLon: number, natalSunLon: number, isJupiter: boolean): number {
  const d = angularGap(transitLon, natalSunLon);
  if (isJupiter) {
    if (Math.abs(d - 0) <= 22) return 86;
    if (Math.abs(d - 120) <= 22) return 84;
    if (Math.abs(d - 60) <= 20) return 74;
    if (Math.abs(d - 180) <= 20) return 66;
    if (Math.abs(d - 90) <= 20) return 56;
    return 66;
  }
  if (Math.abs(d - 0) <= 18) return 42;
  if (Math.abs(d - 90) <= 18) return 40;
  if (Math.abs(d - 180) <= 18) return 44;
  if (Math.abs(d - 120) <= 20) return 76;
  if (Math.abs(d - 60) <= 18) return 70;
  return 60;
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

function elScore(el: FiveElement, batTu: BatTuChart): number {
  if (batTu.dayMaster.favorableElements.includes(el)) return 14;
  if (batTu.dayMaster.cautionElements.includes(el)) return -12;
  return 0;
}

export function computeChronicleStorageKey(userId: string | null): string {
  return `tm_life_chronicle_v1_${userId || 'guest'}`;
}

export function loadChronicleMilestones(key: string): ChronicleMilestone[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChronicleMilestone[]) : [];
  } catch {
    return [];
  }
}

export function saveChronicleMilestones(key: string, items: ChronicleMilestone[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = [...items].sort((a, b) => a.year - b.year || a.createdAt.localeCompare(b.createdAt));
    window.localStorage.setItem(key, JSON.stringify(sorted.slice(0, 120)));
  } catch {
    // ignore storage errors
  }
}

export function buildLifeChronicle(params: {
  birth: BirthProfile;
  batTu: BatTuChart;
  natal: NatalChart;
  milestones: ChronicleMilestone[];
  predictions: PredictionRecord[];
  currentYear?: number;
  futureYears?: number;
}): LifeChronicleReport {
  const { birth, batTu, natal, milestones, predictions } = params;
  const solar = getBirthSolar(birth);
  const birthYear = solar.year;
  const currentYear = params.currentYear ?? new Date().getFullYear();
  const futureYears = params.futureYears ?? 10;
  const endYear = Math.max(currentYear + futureYears, birthYear + 30);

  const sunLon = natal.planets.find((p) => p.id === 'sun')?.longitude ?? natal.sunSign.index * 30 + 15;

  const years: ChronicleYearNode[] = [];
  let prevLuckCanChi: string | null = null;
  const luckShiftYears: number[] = [];

  for (let year = birthYear; year <= endYear; year++) {
    const age = Math.max(0, year - birthYear);
    const ysb = getYearStemBranchByLunar(year);
    const stemEl = STEM_ELEMENT[ysb.stem];
    const branchEl = BRANCH_ELEMENT[ysb.branch];
    const yearCanChi = getStemBranchLabel(ysb.stem, ysb.branch);
    const tenGodVi = getTenGod(batTu.dayMaster.stemIdx, ysb.stem);

    const luck = findLuckPillarForAge(batTu.luckPillars, age);
    const luckCanChi = luck?.canChi ?? batTu.pillars[1]?.canChi ?? yearCanChi;
    const isLuckShift = prevLuckCanChi !== null && luckCanChi !== prevLuckCanChi;
    prevLuckCanChi = luckCanChi;
    if (isLuckShift) luckShiftYears.push(year);

    let eastern = 60 + elScore(stemEl, batTu) + Math.round(elScore(branchEl, batTu) * 0.85);
    if (luck) {
      eastern += Math.round(elScore(luck.stemElement, batTu) * 0.55);
      eastern += Math.round(elScore(luck.branchElement, batTu) * 0.45);
    }
    eastern = Math.max(24, Math.min(96, eastern));

    const western = Math.round(
      cycleScore(approxJupiterLon(year), sunLon, true) * 0.55 +
        cycleScore(approxSaturnLon(year), sunLon, false) * 0.45
    );
    const py = reduceTo9(solar.day + solar.month + year);
    const numScore = PERSONAL_YEAR_SCORE[py] ?? 65;

    const rhythmIndex = Math.max(25, Math.min(96, Math.round(eastern * 0.42 + western * 0.36 + numScore * 0.22)));

    const yearMilestones = milestones.filter((m) => m.year === year);
    const yearPredictions = predictions.filter((p) => {
      const y = Number(String(p.targetDueDate || p.createdAt).slice(0, 4));
      return y === year;
    });

    years.push({
      year,
      age,
      yearCanChi,
      stemElement: stemEl,
      branchElement: branchEl,
      tenGodVi,
      luckPillarCanChi: luckCanChi,
      isLuckShift,
      personalYear: py,
      rhythmIndex,
      isCurrentYear: year === currentYear,
      isBirthYear: year === birthYear,
      milestones: yearMilestones,
      predictions: yearPredictions,
    });
  }

  // Real historical resonance calculations (honest null/0 when empty)
  const byYear = new Map(years.map((y) => [y.year, y]));
  const peaks = milestones.filter((m) => m.valence === 'peak');
  const shifts = milestones.filter((m) => m.valence === 'shift');
  const challenges = milestones.filter((m) => m.valence === 'challenge');

  const peaksOnHighWave = peaks.filter((m) => (byYear.get(m.year)?.rhythmIndex ?? 0) >= 62).length;
  const shiftsNearLuckTransition = shifts.filter((m) =>
    luckShiftYears.some((sy) => Math.abs(sy - m.year) <= 1)
  ).length;

  const avg = (arr: ChronicleMilestone[]) => {
    const vals = arr
      .map((m) => byYear.get(m.year)?.rhythmIndex)
      .filter((v): v is number => typeof v === 'number');
    if (vals.length === 0) return null;
    return Math.round((vals.reduce((s, x) => s + x, 0) / vals.length) * 10) / 10;
  };

  return {
    birthYear,
    currentYear,
    endYear,
    years,
    stats: {
      totalMilestones: milestones.length,
      peakCount: peaks.length,
      shiftCount: shifts.length,
      challengeCount: challenges.length,
      peaksOnHighWave,
      shiftsNearLuckTransition,
      avgPeakRhythm: avg(peaks),
      avgChallengeRhythm: avg(challenges),
    },
  };
}

export function formatChronicleMarkdown(
  report: LifeChronicleReport,
  ownerName: string,
  lang: Language
): string {
  const isVi = lang === 'vi';
  const lines: string[] = [
    `# ${isVi ? 'TRỤC THỜI GIAN KÝ ỨC' : 'LIVING LIFE-ARC CHRONICLE'} · ${report.birthYear}–${report.endYear}`,
    `**${isVi ? 'Chủ sở hữu' : 'Owner'}:** ${ownerName}`,
    `**${isVi ? 'Tổng cột mốc đã ghim' : 'Pinned milestones'}:** ${report.stats.totalMilestones}`,
    '',
    '---',
    '',
  ];

  const activeYears = report.years.filter((y) => y.milestones.length > 0 || y.predictions.length > 0 || y.isLuckShift);
  for (const y of activeYears) {
    lines.push(
      `## ${y.year} (${isVi ? `Tuổi ${y.age}` : `Age ${y.age}`}) · ${y.yearCanChi} · ${isVi ? 'Chỉ số' : 'Index'} ${y.rhythmIndex}`
    );
    if (y.isLuckShift) {
      lines.push(`- *${isVi ? `Chuyển Đại Vận sang ${y.luckPillarCanChi}` : `Luck Pillar shift to ${y.luckPillarCanChi}`}*`);
    }
    for (const m of y.milestones) {
      lines.push(
        `- **[${VALENCE_META[m.valence][isVi ? 'vi' : 'en']}]** ${m.title}${m.note ? ` — ${m.note}` : ''}`
      );
    }
    for (const p of y.predictions) {
      lines.push(
        `- **[SHA-256 ${isVi ? 'Sổ cái' : 'Ledger'}]** ${p.targetEvent} (${Math.round(p.predictionProbability * 100)}%)`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
