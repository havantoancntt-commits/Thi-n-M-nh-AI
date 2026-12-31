/**
 * Pure, deterministic Personal Pattern Radar Engine (Mục 1).
 *
 * Cross-references ALL real, user-recorded log streams (Daily Pulse check-ins,
 * Decision Mirror reviews, and Resonance Sanctuary sessions) against deterministic
 * astronomical cycles: weekday, Vietnamese lunar phase, Five-Element day stem,
 * and solar season.
 *
 * STRICT EPISTEMIC HONESTY:
 * - Zero fabricated metrics or synthetic sample data.
 * - Insights only surface from real observations with explicit sample counts (n).
 */

import {
  type FiveElement,
  STEM_ELEMENT,
  convertSolarToLunar,
  getDayStemBranch,
  jdFromDate,
} from './calendar';
import type { DailyCheckInEntry } from './dailyPulse';
import type { DecisionMirrorEntry } from './decisionMirror';
import type { SanctuarySessionLog } from '../audio/resonanceSanctuary';

export type ObservationSource = 'daily-pulse' | 'decision-mirror' | 'sanctuary';

export type LunarPhaseBucket = 'new-moon' | 'waxing' | 'full-moon' | 'waning';

export type PatternConfidence = 'empty' | 'gathering' | 'preliminary' | 'reliable';

export interface UnifiedObservation {
  id: string;
  dateIso: string; // YYYY-MM-DD
  source: ObservationSource;
  energy: number | null; // 1..5
  focus: number | null; // 1..5
  calm: number | null; // 1..5
  score: number; // Composite 1..5 from available dimensions
  weekday: number; // 0=Sun .. 6=Sat
  dayStemElement: FiveElement;
  lunarDay: number;
  lunarPhase: LunarPhaseBucket;
}

export interface BucketAggregate<K extends string | number> {
  key: K;
  labelVi: string;
  labelEn: string;
  count: number;
  avgScore: number | null; // 1..5
  avgEnergy: number | null;
  avgFocus: number | null;
  avgCalm: number | null;
  deltaFromBaseline: number | null; // avgScore - overallAvg
}

export interface PatternInsight {
  id: string;
  dimension: 'weekday' | 'lunar-phase' | 'element';
  direction: 'peak' | 'dip';
  labelVi: string;
  labelEn: string;
  summaryVi: string;
  summaryEn: string;
  sampleCount: number;
  avgScore: number;
  deltaPct: number; // relative % vs user baseline
}

export interface PatternRadarReport {
  epistemicClass: 'PROBABILISTIC';
  confidence: PatternConfidence;
  totalObservations: number;
  uniqueDays: number;
  minForPreliminary: number;
  minForReliable: number;
  overallAvgScore: number | null;
  overallAvgEnergy: number | null;
  overallAvgFocus: number | null;
  overallAvgCalm: number | null;
  sourcesCount: Record<ObservationSource, number>;
  weekdays: BucketAggregate<number>[]; // Ordered Mon (1) .. Sun (0)
  lunarPhases: BucketAggregate<LunarPhaseBucket>[];
  elements: BucketAggregate<FiveElement>[];
  peakWeekday: BucketAggregate<number> | null;
  peakLunarPhase: BucketAggregate<LunarPhaseBucket> | null;
  peakElement: BucketAggregate<FiveElement> | null;
  insights: PatternInsight[];
  recentObservations: UnifiedObservation[];
}

export const PATTERN_MIN_PRELIMINARY = 5;
export const PATTERN_MIN_RELIABLE = 14;

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const WEEKDAY_LABELS: Record<number, { vi: string; en: string }> = {
  0: { vi: 'CN', en: 'Sun' },
  1: { vi: 'Thứ 2', en: 'Mon' },
  2: { vi: 'Thứ 3', en: 'Tue' },
  3: { vi: 'Thứ 4', en: 'Wed' },
  4: { vi: 'Thứ 5', en: 'Thu' },
  5: { vi: 'Thứ 6', en: 'Fri' },
  6: { vi: 'Thứ 7', en: 'Sat' },
};

const LUNAR_PHASE_META: Record<LunarPhaseBucket, { vi: string; en: string }> = {
  'new-moon': { vi: 'Trăng non (28–3)', en: 'New Moon (28–3)' },
  waxing: { vi: 'Trăng lên (4–12)', en: 'Waxing (4–12)' },
  'full-moon': { vi: 'Trăng tròn (13–17)', en: 'Full Moon (13–17)' },
  waning: { vi: 'Trăng khuyết (18–27)', en: 'Waning (18–27)' },
};

const LUNAR_ORDER: readonly LunarPhaseBucket[] = [
  'new-moon',
  'waxing',
  'full-moon',
  'waning',
];

const ELEMENT_META: Record<FiveElement, { vi: string; en: string }> = {
  Kim: { vi: 'Kim', en: 'Metal' },
  Mộc: { vi: 'Mộc', en: 'Wood' },
  Thủy: { vi: 'Thủy', en: 'Water' },
  Hỏa: { vi: 'Hỏa', en: 'Fire' },
  Thổ: { vi: 'Thổ', en: 'Earth' },
};

const ELEMENT_ORDER: readonly FiveElement[] = ['Kim', 'Mộc', 'Thủy', 'Hỏa', 'Thổ'];

export function classifyLunarPhase(lunarDay: number): LunarPhaseBucket {
  if (lunarDay >= 28 || lunarDay <= 3) return 'new-moon';
  if (lunarDay <= 12) return 'waxing';
  if (lunarDay <= 17) return 'full-moon';
  return 'waning';
}

function parseIsoDate(dateIso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function enrichDateContext(
  dateIso: string,
  tzOffset = 7
): { weekday: number; dayStemElement: FiveElement; lunarDay: number; lunarPhase: LunarPhaseBucket } | null {
  const parts = parseIsoDate(dateIso);
  if (!parts) return null;
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  const weekday = d.getUTCDay();
  const jd = jdFromDate(parts.day, parts.month, parts.year);
  const { stem } = getDayStemBranch(jd);
  const dayStemElement = STEM_ELEMENT[stem] ?? 'Thổ';
  const lunar = convertSolarToLunar(parts.day, parts.month, parts.year, tzOffset);
  const lunarDay = lunar.day;
  return {
    weekday,
    dayStemElement,
    lunarDay,
    lunarPhase: classifyLunarPhase(lunarDay),
  };
}

function avgNullable(nums: Array<number | null>): number | null {
  const valid = nums.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, b) => a + b, 0);
  return Number((sum / valid.length).toFixed(2));
}

function buildBucket<K extends string | number>(
  key: K,
  labelVi: string,
  labelEn: string,
  items: UnifiedObservation[],
  baseline: number | null
): BucketAggregate<K> {
  if (items.length === 0) {
    return {
      key,
      labelVi,
      labelEn,
      count: 0,
      avgScore: null,
      avgEnergy: null,
      avgFocus: null,
      avgCalm: null,
      deltaFromBaseline: null,
    };
  }
  const avgScore = avgNullable(items.map((i) => i.score));
  return {
    key,
    labelVi,
    labelEn,
    count: items.length,
    avgScore,
    avgEnergy: avgNullable(items.map((i) => i.energy)),
    avgFocus: avgNullable(items.map((i) => i.focus)),
    avgCalm: avgNullable(items.map((i) => i.calm)),
    deltaFromBaseline:
      avgScore !== null && baseline !== null
        ? Number((avgScore - baseline).toFixed(2))
        : null,
  };
}

function pickBestBucket<K extends string | number>(
  buckets: BucketAggregate<K>[],
  minCount = 2
): BucketAggregate<K> | null {
  const eligible = buckets.filter((b) => b.count >= minCount && b.avgScore !== null);
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => {
    const diff = (b.avgScore ?? 0) - (a.avgScore ?? 0);
    if (diff !== 0) return diff;
    return b.count - a.count;
  });
  return eligible[0];
}

function pickLowestBucket<K extends string | number>(
  buckets: BucketAggregate<K>[],
  minCount = 2
): BucketAggregate<K> | null {
  const eligible = buckets.filter((b) => b.count >= minCount && b.avgScore !== null);
  if (eligible.length < 2) return null;
  eligible.sort((a, b) => {
    const diff = (a.avgScore ?? 0) - (b.avgScore ?? 0);
    if (diff !== 0) return diff;
    return b.count - a.count;
  });
  return eligible[0];
}

export function buildPatternRadarReport(params: {
  checkIns?: DailyCheckInEntry[];
  mirrorEntries?: DecisionMirrorEntry[];
  sanctuaryLogs?: SanctuarySessionLog[];
  tzOffsetHours?: number;
}): PatternRadarReport {
  const tz = params.tzOffsetHours ?? 7;
  const unified: UnifiedObservation[] = [];

  for (const c of params.checkIns ?? []) {
    const ctx = enrichDateContext(c.dateIso, tz);
    if (!ctx) continue;
    unified.push({
      id: `dp_${c.dateIso}`,
      dateIso: c.dateIso,
      source: 'daily-pulse',
      energy: c.energy,
      focus: null,
      calm: null,
      score: c.energy,
      ...ctx,
    });
  }

  for (const m of params.mirrorEntries ?? []) {
    if (!m.review) continue;
    const ctx = enrichDateContext(m.dateIso, tz);
    if (!ctx) continue;
    const score = Number(((m.review.energy + m.review.focus) / 2).toFixed(2));
    unified.push({
      id: `dm_${m.id}`,
      dateIso: m.dateIso,
      source: 'decision-mirror',
      energy: m.review.energy,
      focus: m.review.focus,
      calm: null,
      score,
      ...ctx,
    });
  }

  for (const s of params.sanctuaryLogs ?? []) {
    const ctx = enrichDateContext(s.dateIso, tz);
    if (!ctx) continue;
    const score = Number(((s.calmAfter + s.focusAfter) / 2).toFixed(2));
    unified.push({
      id: `sc_${s.id}`,
      dateIso: s.dateIso,
      source: 'sanctuary',
      energy: null,
      focus: s.focusAfter,
      calm: s.calmAfter,
      score,
      ...ctx,
    });
  }

  unified.sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  const sourcesCount: Record<ObservationSource, number> = {
    'daily-pulse': 0,
    'decision-mirror': 0,
    sanctuary: 0,
  };
  const uniqueDates = new Set<string>();
  for (const obs of unified) {
    sourcesCount[obs.source] += 1;
    uniqueDates.add(obs.dateIso);
  }

  const totalObservations = unified.length;
  const confidence: PatternConfidence =
    totalObservations === 0
      ? 'empty'
      : totalObservations < PATTERN_MIN_PRELIMINARY
      ? 'gathering'
      : totalObservations < PATTERN_MIN_RELIABLE
      ? 'preliminary'
      : 'reliable';

  const overallAvgScore = avgNullable(unified.map((u) => u.score));
  const overallAvgEnergy = avgNullable(unified.map((u) => u.energy));
  const overallAvgFocus = avgNullable(unified.map((u) => u.focus));
  const overallAvgCalm = avgNullable(unified.map((u) => u.calm));

  const weekdays = WEEKDAY_ORDER.map((day) =>
    buildBucket(
      day,
      WEEKDAY_LABELS[day].vi,
      WEEKDAY_LABELS[day].en,
      unified.filter((u) => u.weekday === day),
      overallAvgScore
    )
  );

  const lunarPhases = LUNAR_ORDER.map((phase) =>
    buildBucket(
      phase,
      LUNAR_PHASE_META[phase].vi,
      LUNAR_PHASE_META[phase].en,
      unified.filter((u) => u.lunarPhase === phase),
      overallAvgScore
    )
  );

  const elements = ELEMENT_ORDER.map((el) =>
    buildBucket(
      el,
      ELEMENT_META[el].vi,
      ELEMENT_META[el].en,
      unified.filter((u) => u.dayStemElement === el),
      overallAvgScore
    )
  );

  const peakWeekday = pickBestBucket(weekdays, 2);
  const peakLunarPhase = pickBestBucket(lunarPhases, 2);
  const peakElement = pickBestBucket(elements, 2);
  const lowWeekday = pickLowestBucket(weekdays, 2);

  const insights: PatternInsight[] = [];
  if (totalObservations >= PATTERN_MIN_PRELIMINARY && overallAvgScore && overallAvgScore > 0) {
    const pushInsight = (
      dimension: PatternInsight['dimension'],
      direction: PatternInsight['direction'],
      bucket: BucketAggregate<string | number>
    ) => {
      if (bucket.avgScore === null) return;
      const pct = Math.round(((bucket.avgScore - overallAvgScore) / overallAvgScore) * 100);
      if (Math.abs(pct) < 3) return;
      const sign = pct > 0 ? `+${pct}%` : `${pct}%`;
      insights.push({
        id: `${dimension}_${direction}_${String(bucket.key)}`,
        dimension,
        direction,
        labelVi: bucket.labelVi,
        labelEn: bucket.labelEn,
        summaryVi:
          direction === 'peak'
            ? `Chỉ số tổng hợp cao hơn ${sign} (${bucket.avgScore}/5, n=${bucket.count}) so với nền trung bình của chính bạn.`
            : `Chỉ số tổng hợp thấp hơn ${sign} (${bucket.avgScore}/5, n=${bucket.count}) — nên ưu tiên nhịp làm việc nhẹ nhàng hơn.`,
        summaryEn:
          direction === 'peak'
            ? `Composite rhythm runs ${sign} higher (${bucket.avgScore}/5, n=${bucket.count}) than your personal baseline.`
            : `Composite rhythm dips ${sign} (${bucket.avgScore}/5, n=${bucket.count}) — consider lighter pacing here.`,
        sampleCount: bucket.count,
        avgScore: bucket.avgScore,
        deltaPct: pct,
      });
    };

    if (peakWeekday) pushInsight('weekday', 'peak', peakWeekday);
    if (peakLunarPhase) pushInsight('lunar-phase', 'peak', peakLunarPhase);
    if (peakElement) pushInsight('element', 'peak', peakElement);
    if (lowWeekday && (!peakWeekday || lowWeekday.key !== peakWeekday.key)) {
      pushInsight('weekday', 'dip', lowWeekday);
    }
  }

  return {
    epistemicClass: 'PROBABILISTIC',
    confidence,
    totalObservations,
    uniqueDays: uniqueDates.size,
    minForPreliminary: PATTERN_MIN_PRELIMINARY,
    minForReliable: PATTERN_MIN_RELIABLE,
    overallAvgScore,
    overallAvgEnergy,
    overallAvgFocus,
    overallAvgCalm,
    sourcesCount,
    weekdays,
    lunarPhases,
    elements,
    peakWeekday,
    peakLunarPhase,
    peakElement,
    insights,
    recentObservations: unified.slice(0, 16),
  };
}
