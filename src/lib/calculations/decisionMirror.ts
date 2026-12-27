/**
 * Pure Deterministic Engine for "Khế ước Quyết định 24h & Gương Hiệu chuẩn Cá nhân"
 * (Personal 24h Decision Mirror).
 *
 * Design principles:
 * - Zero fabricated numbers or placeholder correlations.
 * - Immutable SHA-256 integrity seal for each locked morning commitment.
 * - Strict epistemic honesty: statistical insights (Pearson r, calibration bias,
 *   best observed Golden Window) remain locked until at least 7 reviewed days exist.
 */

import type { DailyEnergyMode } from './dailyPulse';
import type { Language } from '../types';

export const MIRROR_MIN_DAYS_FOR_INSIGHTS = 7;
export const MIRROR_STORAGE_PREFIX = 'tm_decision_mirror_v1:';
const MAX_STORED_ENTRIES = 180;

export interface DecisionMirrorSnapshot {
  dayPillarCanChi: string;
  mode: DailyEnergyMode;
  compositeScore: number;
  personalDay: number | null;
  universalDay: number;
  transitSignVi: string;
  transitSignEn: string;
}

export interface DecisionMirrorReview {
  reviewedAt: string;
  completed: boolean;
  energy: 1 | 2 | 3 | 4 | 5;
  focus: 1 | 2 | 3 | 4 | 5;
  note: string;
}

export interface DecisionMirrorEntry {
  id: string;
  dateIso: string; // YYYY-MM-DD (local date key)
  createdAt: string;
  commitment: string;
  goldenWindowLabel: string;
  goldenWindowTimeRange: string;
  goldenWindowBranchIdx: number;
  probabilityPct: number; // integer 10..95
  integrityHash: string; // 64-char SHA-256 lowercase hex
  snapshot: DecisionMirrorSnapshot;
  review?: DecisionMirrorReview;
}

export type DecisionMirrorStatus = 'none' | 'locked_pending_review' | 'reviewed';

export type MirrorCalibrationBias =
  | 'insufficient'
  | 'overconfident'
  | 'underconfident'
  | 'calibrated';

export interface DecisionMirrorBestWindow {
  branchIdx: number;
  label: string;
  timeRange: string;
  count: number;
  avgFocus: number;
  completionRate: number;
}

export interface DecisionMirrorStats {
  totalLocked: number;
  totalReviewed: number;
  minDaysRequired: number;
  readyForInsights: boolean;
  currentStreak: number;
  longestStreak: number;
  completionRate: number | null; // 0..1 when totalReviewed >= 1
  brierScore: number | null; // 0..1 (lower is better) when totalReviewed >= 1
  avgProbabilityPct: number | null; // 0..100 when totalReviewed >= 1
  biasGapPts: number | null; // avgProbPct - completionRate*100 (positive => overconfident)
  calibrationBias: MirrorCalibrationBias;
  scoreFocusCorrelation: number | null; // Pearson r (-1..1) strictly when totalReviewed >= 7
  avgEnergy: number | null; // 1..5
  avgFocus: number | null; // 1..5
  bestWindow: DecisionMirrorBestWindow | null; // strictly when readyForInsights && a window has >= 2 reviews
  weeklyEntries: DecisionMirrorEntry[]; // entries in the last 7 local days (inclusive of today)
  weeklyCompletedCount: number;
  weeklyReviewedCount: number;
}

export type LockableMirrorPayload = Omit<DecisionMirrorEntry, 'id' | 'integrityHash' | 'review'>;

export function toLocalDateIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function clampProbabilityPct(raw: number): number {
  if (!Number.isFinite(raw)) return 70;
  return Math.max(10, Math.min(95, Math.round(raw)));
}

/**
 * Deterministic canonical JSON payload sealed by SHA-256 at morning lock time.
 * Any change to commitment, date, window, probability, or pulse snapshot alters the hash.
 */
export function buildCanonicalMirrorPayload(payload: LockableMirrorPayload): string {
  return JSON.stringify({
    commitment: payload.commitment.trim(),
    createdAt: payload.createdAt,
    dateIso: payload.dateIso,
    goldenWindowBranchIdx: payload.goldenWindowBranchIdx,
    goldenWindowLabel: payload.goldenWindowLabel,
    goldenWindowTimeRange: payload.goldenWindowTimeRange,
    probabilityPct: clampProbabilityPct(payload.probabilityPct),
    snapshot: {
      compositeScore: payload.snapshot.compositeScore,
      dayPillarCanChi: payload.snapshot.dayPillarCanChi,
      mode: payload.snapshot.mode,
      personalDay: payload.snapshot.personalDay,
      transitSignEn: payload.snapshot.transitSignEn,
      transitSignVi: payload.snapshot.transitSignVi,
      universalDay: payload.snapshot.universalDay,
    },
    v: 1,
  });
}

/**
 * Computes lowercase hex SHA-256 digest via Web Crypto API (supported in browsers & Node 20+).
 */
export async function computeSha256Hex(canonicalText: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto SHA-256 is unavailable in this environment.');
  }
  const bytes = new TextEncoder().encode(canonicalText);
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createLockedMirrorEntry(
  payload: LockableMirrorPayload
): Promise<DecisionMirrorEntry> {
  const normalized: LockableMirrorPayload = {
    ...payload,
    commitment: payload.commitment.trim(),
    probabilityPct: clampProbabilityPct(payload.probabilityPct),
  };
  const canonical = buildCanonicalMirrorPayload(normalized);
  const integrityHash = await computeSha256Hex(canonical);
  return {
    ...normalized,
    id: `dm-${normalized.dateIso}-${integrityHash.slice(0, 10)}`,
    integrityHash,
  };
}

export function getDecisionMirrorStatusForDate(
  entries: DecisionMirrorEntry[],
  dateIso: string
): DecisionMirrorStatus {
  const hit = entries.find((e) => e.dateIso === dateIso);
  if (!hit) return 'none';
  return hit.review ? 'reviewed' : 'locked_pending_review';
}

function addDaysIso(dateIso: string, delta: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function computePearsonR(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return null;
  return Number((num / denom).toFixed(2));
}

function computeStreaks(reviewedDateIsos: string[], todayIso: string): {
  currentStreak: number;
  longestStreak: number;
} {
  if (reviewedDateIsos.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }
  const uniqueSorted = Array.from(new Set(reviewedDateIsos)).sort();
  const dateSet = new Set(uniqueSorted);

  // Longest streak
  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    if (addDaysIso(uniqueSorted[i - 1], 1) === uniqueSorted[i]) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  // Current streak (active if today or yesterday is reviewed)
  let anchor = dateSet.has(todayIso)
    ? todayIso
    : dateSet.has(addDaysIso(todayIso, -1))
    ? addDaysIso(todayIso, -1)
    : null;

  let current = 0;
  while (anchor && dateSet.has(anchor)) {
    current += 1;
    anchor = addDaysIso(anchor, -1);
  }

  return { currentStreak: current, longestStreak: longest };
}

export function computeDecisionMirrorStats(
  entries: DecisionMirrorEntry[],
  now: Date = new Date()
): DecisionMirrorStats {
  const todayIso = toLocalDateIso(now);
  const weekStartIso = addDaysIso(todayIso, -6);

  const sortedDesc = [...entries].sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  const reviewed = sortedDesc.filter((e): e is DecisionMirrorEntry & { review: DecisionMirrorReview } =>
    Boolean(e.review)
  );
  const totalLocked = sortedDesc.length;
  const totalReviewed = reviewed.length;
  const readyForInsights = totalReviewed >= MIRROR_MIN_DAYS_FOR_INSIGHTS;

  const { currentStreak, longestStreak } = computeStreaks(
    reviewed.map((e) => e.dateIso),
    todayIso
  );

  const weeklyEntries = sortedDesc.filter(
    (e) => e.dateIso >= weekStartIso && e.dateIso <= todayIso
  );
  const weeklyReviewed = weeklyEntries.filter((e) => Boolean(e.review));
  const weeklyCompletedCount = weeklyReviewed.filter((e) => e.review?.completed).length;

  if (totalReviewed === 0) {
    return {
      totalLocked,
      totalReviewed: 0,
      minDaysRequired: MIRROR_MIN_DAYS_FOR_INSIGHTS,
      readyForInsights: false,
      currentStreak,
      longestStreak,
      completionRate: null,
      brierScore: null,
      avgProbabilityPct: null,
      biasGapPts: null,
      calibrationBias: 'insufficient',
      scoreFocusCorrelation: null,
      avgEnergy: null,
      avgFocus: null,
      bestWindow: null,
      weeklyEntries,
      weeklyCompletedCount,
      weeklyReviewedCount: weeklyReviewed.length,
    };
  }

  let completedSum = 0;
  let probSum = 0;
  let brierSum = 0;
  let energySum = 0;
  let focusSum = 0;
  const scores: number[] = [];
  const focuses: number[] = [];

  for (const e of reviewed) {
    const outcome = e.review.completed ? 1 : 0;
    const p = clampProbabilityPct(e.probabilityPct) / 100;
    completedSum += outcome;
    probSum += p * 100;
    brierSum += (p - outcome) * (p - outcome);
    energySum += e.review.energy;
    focusSum += e.review.focus;
    scores.push(e.snapshot.compositeScore);
    focuses.push(e.review.focus);
  }

  const completionRate = Number((completedSum / totalReviewed).toFixed(3));
  const avgProbabilityPct = Number((probSum / totalReviewed).toFixed(1));
  const brierScore = Number((brierSum / totalReviewed).toFixed(3));
  const biasGapPts = Number((avgProbabilityPct - completionRate * 100).toFixed(1));
  const avgEnergy = Number((energySum / totalReviewed).toFixed(1));
  const avgFocus = Number((focusSum / totalReviewed).toFixed(1));

  let calibrationBias: MirrorCalibrationBias = 'insufficient';
  let scoreFocusCorrelation: number | null = null;
  let bestWindow: DecisionMirrorBestWindow | null = null;

  if (readyForInsights) {
    if (biasGapPts > 10) {
      calibrationBias = 'overconfident';
    } else if (biasGapPts < -10) {
      calibrationBias = 'underconfident';
    } else {
      calibrationBias = 'calibrated';
    }

    scoreFocusCorrelation = computePearsonR(scores, focuses);

    // Aggregate reviewed outcomes by golden window branch; require >= 2 observations
    const buckets = new Map<
      number,
      { label: string; timeRange: string; count: number; focusSum: number; doneSum: number }
    >();
    for (const e of reviewed) {
      const key = e.goldenWindowBranchIdx;
      const cur = buckets.get(key) ?? {
        label: e.goldenWindowLabel,
        timeRange: e.goldenWindowTimeRange,
        count: 0,
        focusSum: 0,
        doneSum: 0,
      };
      cur.count += 1;
      cur.focusSum += e.review.focus;
      cur.doneSum += e.review.completed ? 1 : 0;
      buckets.set(key, cur);
    }

    const eligible = Array.from(buckets.entries())
      .filter(([, b]) => b.count >= 2)
      .map(([branchIdx, b]) => ({
        branchIdx,
        label: b.label,
        timeRange: b.timeRange,
        count: b.count,
        avgFocus: Number((b.focusSum / b.count).toFixed(1)),
        completionRate: Number((b.doneSum / b.count).toFixed(3)),
      }))
      .sort((a, b) => {
        if (b.avgFocus !== a.avgFocus) return b.avgFocus - a.avgFocus;
        if (b.completionRate !== a.completionRate) return b.completionRate - a.completionRate;
        return b.count - a.count;
      });

    bestWindow = eligible[0] ?? null;
  }

  return {
    totalLocked,
    totalReviewed,
    minDaysRequired: MIRROR_MIN_DAYS_FOR_INSIGHTS,
    readyForInsights,
    currentStreak,
    longestStreak,
    completionRate,
    brierScore,
    avgProbabilityPct,
    biasGapPts,
    calibrationBias,
    scoreFocusCorrelation,
    avgEnergy,
    avgFocus,
    bestWindow,
    weeklyEntries,
    weeklyCompletedCount,
    weeklyReviewedCount: weeklyReviewed.length,
  };
}

export function formatWeeklyMirrorShareText(
  stats: DecisionMirrorStats,
  lang: Language,
  userName?: string
): string {
  const isVi = lang === 'vi';
  const owner = userName?.trim() ? ` — ${userName.trim()}` : '';
  const lines: string[] = [];

  lines.push(
    isVi
      ? `🪞 Gương Hiệu chuẩn Cá nhân · Thiên Mệnh AI${owner}`
      : `🪞 Personal Decision Mirror · Thiên Mệnh AI${owner}`
  );
  lines.push(
    isVi
      ? `• Chuỗi đối chiếu hiện tại: ${stats.currentStreak} ngày (kỷ lục ${stats.longestStreak} ngày)`
      : `• Current review streak: ${stats.currentStreak}d (best ${stats.longestStreak}d)`
  );
  lines.push(
    isVi
      ? `• 7 ngày gần nhất: ${stats.weeklyCompletedCount}/${stats.weeklyReviewedCount} cam kết hoàn thành`
      : `• Last 7 days: ${stats.weeklyCompletedCount}/${stats.weeklyReviewedCount} commitments completed`
  );

  if (!stats.readyForInsights) {
    lines.push(
      isVi
        ? `• Trạng thái phân tích: ${stats.totalReviewed}/${stats.minDaysRequired} ngày — chưa đủ dữ liệu để kết luận (không hiển thị số ảo).`
        : `• Analysis status: ${stats.totalReviewed}/${stats.minDaysRequired} days — insufficient data for conclusions (zero simulated metrics).`
    );
  } else {
    if (stats.brierScore !== null) {
      lines.push(
        isVi
          ? `• Điểm Brier thực nghiệm: ${stats.brierScore.toFixed(3)} (thấp hơn là chuẩn hơn)`
          : `• Empirical Brier Score: ${stats.brierScore.toFixed(3)} (lower is better)`
      );
    }
    if (stats.completionRate !== null && stats.avgProbabilityPct !== null) {
      const biasLabel =
        stats.calibrationBias === 'overconfident'
          ? isVi
            ? `tự tin cao (+${stats.biasGapPts}đ%)`
            : `overconfident (+${stats.biasGapPts} pts)`
          : stats.calibrationBias === 'underconfident'
          ? isVi
            ? `thận trọng (${stats.biasGapPts}đ%)`
            : `underconfident (${stats.biasGapPts} pts)`
          : isVi
          ? 'cân bằng'
          : 'well-calibrated';
      lines.push(
        isVi
          ? `• Hiệu chuẩn xác suất: Dự báo ${stats.avgProbabilityPct}% vs Thực tế ${Math.round(
              stats.completionRate * 100
            )}% (${biasLabel})`
          : `• Calibration: Avg ${stats.avgProbabilityPct}% vs Actual ${Math.round(
              stats.completionRate * 100
            )}% (${biasLabel})`
      );
    }
    if (stats.scoreFocusCorrelation !== null) {
      lines.push(
        isVi
          ? `• Tương quan Nhịp ngày ↔ Độ tập trung: r = ${stats.scoreFocusCorrelation.toFixed(2)}`
          : `• Pulse ↔ Focus correlation: r = ${stats.scoreFocusCorrelation.toFixed(2)}`
      );
    }
    if (stats.bestWindow) {
      lines.push(
        isVi
          ? `• Khung giờ thực nghiệm tốt nhất: ${stats.bestWindow.label} (${stats.bestWindow.timeRange}) · TB tập trung ${stats.bestWindow.avgFocus}/5`
          : `• Best observed window: ${stats.bestWindow.label} (${stats.bestWindow.timeRange}) · Avg focus ${stats.bestWindow.avgFocus}/5`
      );
    }
  }

  lines.push(
    isVi
      ? 'https://thienmenhai.vercel.app/ · Tự chiêm nghiệm bằng dữ liệu thật'
      : 'https://thienmenhai.vercel.app/ · Grounded self-reflection'
  );
  return lines.join('\n');
}

export function computeMirrorStorageKey(userId?: string | null): string {
  const safe = (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${MIRROR_STORAGE_PREFIX}${safe || 'guest'}`;
}

function isValidEntry(value: unknown): value is DecisionMirrorEntry {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.dateIso === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(v.dateIso) &&
    typeof v.commitment === 'string' &&
    typeof v.integrityHash === 'string' &&
    typeof v.probabilityPct === 'number' &&
    typeof v.goldenWindowLabel === 'string' &&
    typeof v.goldenWindowTimeRange === 'string' &&
    typeof v.goldenWindowBranchIdx === 'number' &&
    Boolean(v.snapshot && typeof v.snapshot === 'object')
  );
}

export function loadMirrorEntries(storageKey: string): DecisionMirrorEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry).sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  } catch {
    return [];
  }
}

export function saveMirrorEntries(storageKey: string, entries: DecisionMirrorEntry[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const trimmed = [...entries]
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
      .slice(0, MAX_STORED_ENTRIES);
    window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}
