/**
 * Deterministic Statistical Forecast Verification & Calibration Engine.
 * Strictly evaluates only MATURED & VERIFIED predictions (SUCCEEDED or FAILED).
 * Unverified, pending, or INSUFFICIENT_DATA records are explicitly excluded from accuracy math.
 */

import type { PredictionCategory, PredictionRecord } from '../types';

export interface CalibrationBin {
  binLabel: string;
  rangeStart: number;
  rangeEnd: number;
  count: number;
  meanPredicted: number;
  observedFrequency: number;
}

export interface ForecastMetricsSummary {
  totalPredictions: number;
  pendingCount: number;
  insufficientDataCount: number;
  verifiedCount: number;
  succeededCount: number;
  failedCount: number;
  brierScore: number | null; // lower is better (0 = perfect, 0.25 = coin flip at 0.5)
  baselineBrierScore: number | null;
  brierSkillScore: number | null; // 1 - (Brier / BaselineBrier), >0 beats baseline
  logLoss: number | null; // lower is better
  expectedCalibrationError: number | null; // ECE
  precisionAt50: number | null;
  recallAt50: number | null;
  accuracyAt50: number | null;
  accuracyCI95: [number, number] | null; // Wilson 95% CI
  calibrationBins: CalibrationBin[];
  warnings: string[];
}

export interface StratifiedMetricsRow {
  groupKey: string;
  sampleSize: number;
  brierScore: number | null;
  logLoss: number | null;
  observedRate: number | null;
  meanProb: number | null;
}

function clampProb(p: number): number {
  return Math.min(1 - 1e-6, Math.max(1e-6, p));
}

export function wilsonCI95(successes: number, total: number): [number, number] | null {
  if (total <= 0) return null;
  const z = 1.959964;
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return [
    Number(Math.max(0, center - margin).toFixed(4)),
    Number(Math.min(1, center + margin).toFixed(4)),
  ];
}

export function evaluatePredictions(records: PredictionRecord[]): ForecastMetricsSummary {
  const totalPredictions = records.length;
  let pendingCount = 0;
  let insufficientDataCount = 0;
  const verified: { p: number; baseP: number; y: 0 | 1 }[] = [];

  for (const r of records) {
    if (!r.outcome) {
      pendingCount += 1;
      continue;
    }
    if (r.outcome.status === 'INSUFFICIENT_DATA') {
      insufficientDataCount += 1;
      continue;
    }
    if (r.outcome.status === 'SUCCEEDED' || r.outcome.status === 'FAILED') {
      verified.push({
        p: Math.min(1, Math.max(0, r.predictionProbability)),
        baseP: Math.min(1, Math.max(0, r.baselineProbability ?? 0.5)),
        y: r.outcome.status === 'SUCCEEDED' ? 1 : 0,
      });
    }
  }

  const verifiedCount = verified.length;
  const succeededCount = verified.filter((v) => v.y === 1).length;
  const failedCount = verifiedCount - succeededCount;

  const warnings: string[] = [];
  if (verifiedCount === 0) {
    warnings.push('Chưa có dự báo nào đến hạn và được xác minh thực tế để tính điểm chính xác.');
  } else if (verifiedCount < 10) {
    warnings.push(
      `Kích thước mẫu nhỏ (n = ${verifiedCount}). Các chỉ số Brier Score, Log Loss và Calibration chỉ mang tính tham khảo sơ bộ.`
    );
  }

  if (verifiedCount === 0) {
    return {
      totalPredictions,
      pendingCount,
      insufficientDataCount,
      verifiedCount: 0,
      succeededCount: 0,
      failedCount: 0,
      brierScore: null,
      baselineBrierScore: null,
      brierSkillScore: null,
      logLoss: null,
      expectedCalibrationError: null,
      precisionAt50: null,
      recallAt50: null,
      accuracyAt50: null,
      accuracyCI95: null,
      calibrationBins: buildEmptyBins(),
      warnings,
    };
  }

  let brierSum = 0;
  let baselineBrierSum = 0;
  let logLossSum = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const item of verified) {
    brierSum += (item.p - item.y) ** 2;
    baselineBrierSum += (item.baseP - item.y) ** 2;
    const pc = clampProb(item.p);
    logLossSum += -(item.y * Math.log(pc) + (1 - item.y) * Math.log(1 - pc));

    const predPos = item.p >= 0.5 ? 1 : 0;
    if (predPos === 1 && item.y === 1) tp += 1;
    else if (predPos === 1 && item.y === 0) fp += 1;
    else if (predPos === 0 && item.y === 1) fn += 1;
    else tn += 1;
  }

  const brierScore = Number((brierSum / verifiedCount).toFixed(4));
  const baselineBrierScore = Number((baselineBrierSum / verifiedCount).toFixed(4));
  const brierSkillScore =
    baselineBrierScore > 0
      ? Number((1 - brierScore / baselineBrierScore).toFixed(4))
      : null;
  const logLoss = Number((logLossSum / verifiedCount).toFixed(4));
  const precisionAt50 = tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(4)) : null;
  const recallAt50 = tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(4)) : null;
  const accuracyAt50 = Number(((tp + tn) / verifiedCount).toFixed(4));
  const accuracyCI95 = wilsonCI95(tp + tn, verifiedCount);

  const calibrationBins = buildEmptyBins();
  for (const item of verified) {
    const idx = Math.min(4, Math.floor(item.p * 5));
    const bin = calibrationBins[idx];
    bin.count += 1;
    bin.meanPredicted += item.p;
    bin.observedFrequency += item.y;
  }
  let ece = 0;
  for (const bin of calibrationBins) {
    if (bin.count > 0) {
      bin.meanPredicted = Number((bin.meanPredicted / bin.count).toFixed(4));
      bin.observedFrequency = Number((bin.observedFrequency / bin.count).toFixed(4));
      ece += (bin.count / verifiedCount) * Math.abs(bin.meanPredicted - bin.observedFrequency);
    }
  }

  return {
    totalPredictions,
    pendingCount,
    insufficientDataCount,
    verifiedCount,
    succeededCount,
    failedCount,
    brierScore,
    baselineBrierScore,
    brierSkillScore,
    logLoss,
    expectedCalibrationError: Number(ece.toFixed(4)),
    precisionAt50,
    recallAt50,
    accuracyAt50,
    accuracyCI95,
    calibrationBins,
    warnings,
  };
}

function buildEmptyBins(): CalibrationBin[] {
  return [
    { binLabel: '0–20%', rangeStart: 0, rangeEnd: 0.2, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: '20–40%', rangeStart: 0.2, rangeEnd: 0.4, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: '40–60%', rangeStart: 0.4, rangeEnd: 0.6, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: '60–80%', rangeStart: 0.6, rangeEnd: 0.8, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: '80–100%', rangeStart: 0.8, rangeEnd: 1.0, count: 0, meanPredicted: 0, observedFrequency: 0 },
  ];
}

export function stratifyMetrics(
  records: PredictionRecord[],
  groupBy: 'category' | 'horizon' | 'modelVersion'
): StratifiedMetricsRow[] {
  const buckets = new Map<string, PredictionRecord[]>();
  for (const r of records) {
    let key: string;
    if (groupBy === 'category') key = r.predictionCategory;
    else if (groupBy === 'modelVersion') key = r.modelVersion;
    else {
      key =
        r.forecastHorizonDays <= 30
          ? '≤ 30 ngày'
          : r.forecastHorizonDays <= 90
          ? '31–90 ngày'
          : r.forecastHorizonDays <= 180
          ? '91–180 ngày'
          : '> 180 ngày';
    }
    const list = buckets.get(key) ?? [];
    list.push(r);
    buckets.set(key, list);
  }

  const rows: StratifiedMetricsRow[] = [];
  for (const [groupKey, groupRecords] of buckets.entries()) {
    const evalRes = evaluatePredictions(groupRecords);
    const meanProb =
      groupRecords.length > 0
        ? Number(
            (
              groupRecords.reduce((acc, item) => acc + item.predictionProbability, 0) /
              groupRecords.length
            ).toFixed(4)
          )
        : null;
    rows.push({
      groupKey,
      sampleSize: evalRes.verifiedCount,
      brierScore: evalRes.brierScore,
      logLoss: evalRes.logLoss,
      observedRate:
        evalRes.verifiedCount > 0
          ? Number((evalRes.succeededCount / evalRes.verifiedCount).toFixed(4))
          : null,
      meanProb,
    });
  }
  return rows.sort((a, b) => b.sampleSize - a.sampleSize);
}

export const CATEGORY_LABELS_VI: Record<PredictionCategory, string> = {
  career: 'Sự nghiệp',
  finance: 'Tài chính cá nhân',
  learning: 'Học tập & Kỹ năng',
  habit: 'Thói quen & Kỷ luật',
  relationship: 'Mối quan hệ',
  project: 'Dự án mục tiêu',
  other: 'Khác',
};
