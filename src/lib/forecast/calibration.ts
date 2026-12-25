/**
 * Personal Calibration Passport Engine.
 * Evaluates strictly real, verified SHA-256 locked predictions to diagnose
 * calibration error (ECE), overconfidence/underconfidence bias, sharpness,
 * and per-domain Brier Skill Score. Zero fabricated scores when data is empty.
 */

import {
  CATEGORY_LABELS_VI,
  evaluatePredictions,
  type ForecastMetricsSummary,
} from './metrics';
import type { PredictionCategory, PredictionRecord } from '../types';

export type CalibrationBiasStatus =
  | 'overconfident'
  | 'underconfident'
  | 'calibrated'
  | 'insufficient_data';

export type PassportTier = 'init' | 'observer' | 'calibrator' | 'master';

export interface DomainCalibrationRow {
  category: PredictionCategory;
  labelVi: string;
  labelEn: string;
  total: number;
  verified: number;
  pending: number;
  brierScore: number | null;
  baselineBrierScore: number | null;
  brierSkillScore: number | null;
  meanPredicted: number | null;
  observedRate: number | null;
  bias: number | null; // meanPredicted - observedRate (+ = overconfident)
  status: CalibrationBiasStatus;
}

export interface CalibrationPassportReport {
  summary: ForecastMetricsSummary;
  meanPredictedVerified: number | null;
  observedBaseRate: number | null;
  bias: number | null;
  biasStatus: CalibrationBiasStatus;
  sharpness: number | null;
  resolution: number | null;
  passportTier: PassportTier;
  tierLabelVi: string;
  tierLabelEn: string;
  nextTierTarget: number | null;
  validSha256Count: number;
  domains: DomainCalibrationRow[];
  mostOverconfidentDomain: DomainCalibrationRow | null;
  bestCalibratedDomain: DomainCalibrationRow | null;
}

export const CATEGORY_LABELS_EN: Record<PredictionCategory, string> = {
  career: 'Career',
  finance: 'Personal Finance',
  learning: 'Learning & Skills',
  habit: 'Habits & Discipline',
  relationship: 'Relationships',
  project: 'Project Goals',
  other: 'Other',
};

function classifyBias(
  verifiedCount: number,
  bias: number | null
): CalibrationBiasStatus {
  if (verifiedCount < 2 || bias === null) return 'insufficient_data';
  if (bias > 0.08) return 'overconfident';
  if (bias < -0.08) return 'underconfident';
  return 'calibrated';
}

function getTier(verifiedCount: number): {
  tier: PassportTier;
  vi: string;
  en: string;
  next: number | null;
} {
  if (verifiedCount >= 20) {
    return {
      tier: 'master',
      vi: 'Nhà dự báo kỷ luật',
      en: 'Disciplined Forecaster',
      next: null,
    };
  }
  if (verifiedCount >= 5) {
    return {
      tier: 'calibrator',
      vi: 'Người hiệu chuẩn',
      en: 'Active Calibrator',
      next: 20,
    };
  }
  if (verifiedCount >= 1) {
    return {
      tier: 'observer',
      vi: 'Người quan sát',
      en: 'Observer',
      next: 5,
    };
  }
  return {
    tier: 'init',
    vi: 'Khởi tạo',
    en: 'Initializing',
    next: 1,
  };
}

export function computeCalibrationPassport(
  records: PredictionRecord[]
): CalibrationPassportReport {
  const summary = evaluatePredictions(records);
  const validSha256Count = records.filter((r) => /^[a-f0-9]{64}$/i.test(r.integrityHash || '')).length;
  const tierInfo = getTier(summary.verifiedCount);

  const verifiedItems = records
    .filter((r) => r.outcome && (r.outcome.status === 'SUCCEEDED' || r.outcome.status === 'FAILED'))
    .map((r) => ({
      p: Math.min(1, Math.max(0, r.predictionProbability)),
      y: r.outcome!.status === 'SUCCEEDED' ? 1 : 0,
    }));

  let meanPredictedVerified: number | null = null;
  let observedBaseRate: number | null = null;
  let bias: number | null = null;
  let sharpness: number | null = null;
  let resolution: number | null = null;

  if (verifiedItems.length > 0) {
    const n = verifiedItems.length;
    const sumP = verifiedItems.reduce((a, x) => a + x.p, 0);
    const sumY = verifiedItems.reduce((a, x) => a + x.y, 0);
    meanPredictedVerified = Number((sumP / n).toFixed(4));
    observedBaseRate = Number((sumY / n).toFixed(4));
    bias = Number((meanPredictedVerified - observedBaseRate).toFixed(4));

    const sharpSum = verifiedItems.reduce(
      (a, x) => a + (x.p - observedBaseRate!) ** 2,
      0
    );
    sharpness = Number((sharpSum / n).toFixed(4));

    // Murphy resolution term across the 5 calibration bins
    let resSum = 0;
    for (const bin of summary.calibrationBins) {
      if (bin.count > 0) {
        resSum += (bin.count / n) * (bin.observedFrequency - observedBaseRate!) ** 2;
      }
    }
    resolution = Number(resSum.toFixed(4));
  }

  const byCat = new Map<PredictionCategory, PredictionRecord[]>();
  for (const r of records) {
    const list = byCat.get(r.predictionCategory) ?? [];
    list.push(r);
    byCat.set(r.predictionCategory, list);
  }

  const domains: DomainCalibrationRow[] = [];
  for (const [category, list] of byCat.entries()) {
    const evalCat = evaluatePredictions(list);
    const vItems = list.filter(
      (r) => r.outcome && (r.outcome.status === 'SUCCEEDED' || r.outcome.status === 'FAILED')
    );
    const catMeanP =
      vItems.length > 0
        ? Number(
            (vItems.reduce((a, r) => a + r.predictionProbability, 0) / vItems.length).toFixed(4)
          )
        : null;
    const catObs =
      evalCat.verifiedCount > 0
        ? Number((evalCat.succeededCount / evalCat.verifiedCount).toFixed(4))
        : null;
    const catBias =
      catMeanP !== null && catObs !== null
        ? Number((catMeanP - catObs).toFixed(4))
        : null;

    domains.push({
      category,
      labelVi: CATEGORY_LABELS_VI[category] ?? category,
      labelEn: CATEGORY_LABELS_EN[category] ?? category,
      total: list.length,
      verified: evalCat.verifiedCount,
      pending: evalCat.pendingCount,
      brierScore: evalCat.brierScore,
      baselineBrierScore: evalCat.baselineBrierScore,
      brierSkillScore: evalCat.brierSkillScore,
      meanPredicted: catMeanP,
      observedRate: catObs,
      bias: catBias,
      status: classifyBias(evalCat.verifiedCount, catBias),
    });
  }
  domains.sort((a, b) => b.verified - a.verified || b.total - a.total);

  const eligibleDomains = domains.filter((d) => d.verified >= 2 && d.bias !== null);
  const mostOverconfidentDomain =
    eligibleDomains
      .filter((d) => (d.bias ?? 0) > 0.08)
      .sort((a, b) => (b.bias ?? 0) - (a.bias ?? 0))[0] ?? null;

  const bestCalibratedDomain =
    eligibleDomains
      .filter((d) => d.brierScore !== null)
      .sort((a, b) => (a.brierScore ?? 1) - (b.brierScore ?? 1))[0] ?? null;

  return {
    summary,
    meanPredictedVerified,
    observedBaseRate,
    bias,
    biasStatus: classifyBias(summary.verifiedCount, bias),
    sharpness,
    resolution,
    passportTier: tierInfo.tier,
    tierLabelVi: tierInfo.vi,
    tierLabelEn: tierInfo.en,
    nextTierTarget: tierInfo.next,
    validSha256Count,
    domains,
    mostOverconfidentDomain,
    bestCalibratedDomain,
  };
}
