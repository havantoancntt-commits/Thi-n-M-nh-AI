/**
 * Pure, deterministic Optical Photoplethysmography (rPPG) Pulse & Relaxation Engine.
 * Zero DOM dependencies — safe for Node unit testing and SSR.
 *
 * Upgraded v2 precision pipeline:
 * - Contiguous post-contact segment isolation (auto-resets cleanly if fingertip lifts)
 * - Auto-exposure settling trim & motion/saturation artifact gating
 * - Adaptive frame-rate (FPS) estimation for consistent filtering on 15/30/60 FPS cameras
 * - Zero-phase bandpass filter (high-pass detrend + 2-pass low-pass smoothing, ~0.7–3.1 Hz)
 * - Parabolic sub-sample systolic peak interpolation for low-jitter RMSSD (ms)
 * - Hann-windowed DFT spectral cross-validation (42–168 BPM) to prevent double/half counting
 * - Perfusion Index (AC/DC %) and actionable fingertip contact diagnostics
 * - Smart Auto-Lock readiness score driven by duration, SNR, beat count & stability
 *
 * Strictly for wellness reflection & breathing guidance — never medical diagnosis.
 */

import type { SanctuaryMode } from '../audio/resonanceSanctuary';
import type { FiveElement } from '../calculations/calendar';

export interface RppgSample {
  tMs: number;
  red: number;
  green: number;
  blue: number;
  /** Optional 0..1 spatial uniformity across the sampled central ROI (1 = full even cover). */
  uniformity?: number;
}

export type PulseSignalState =
  | 'no-finger'
  | 'settling'
  | 'weak'
  | 'good'
  | 'excellent';

export type PulseContactIssue =
  | 'none'
  | 'no-finger'
  | 'too-dark'
  | 'overexposed'
  | 'partial-cover'
  | 'pressing-too-hard'
  | 'motion';

export interface SpectralEstimate {
  bpm: number | null;
  snrRatio: number;
  peakPower: number;
}

export interface PulseAnalysisResult {
  state: PulseSignalState;
  qualityPct: number; // 0..100
  bpm: number | null;
  bpmConfidencePct: number; // 0..100
  bpmUncertainty: number | null; // ±BPM
  ibiBpm: number | null;
  spectralBpm: number | null;
  rmssdMs: number | null;
  calmScore: number | null; // 0..100
  beatCount: number;
  sampleDurationSec: number;
  effectiveDurationSec: number;
  fps: number;
  perfusionIndexPct: number;
  spectralSnr: number;
  contactIssue: PulseContactIssue;
  autoLockReady: boolean;
  autoLockProgressPct: number; // 0..100
  lastBeatAtMs: number | null;
  waveform: number[]; // normalized -1..1 for oscilloscope rendering
  peakIndices: number[];
  peakTimestampsMs: number[];
  recommendedMode: SanctuaryMode;
  recommendedElementHint: FiveElement;
  cadenceLabelVi: string;
  cadenceLabelEn: string;
  guidanceVi: string;
  guidanceEn: string;
}

export interface BioPulseRecord {
  id: string;
  createdAt: string;
  bpm: number;
  rmssdMs: number | null;
  calmScore: number;
  qualityPct: number;
  durationSec: number;
  context: 'baseline' | 'before-sanctuary' | 'after-sanctuary';
  uncertaintyBpm?: number;
  autoLocked?: boolean;
  perfusionIndexPct?: number;
  spectralSnr?: number;
  beatCount?: number;
  ibisMs?: number[];
}

export type PulseZoneId = 'deep-rest' | 'calm-balanced' | 'alert-active' | 'elevated';
export type PulseReliabilityGrade = 'A+' | 'A' | 'B' | 'C';
export type HrvResilienceId = 'high' | 'balanced' | 'low' | 'limited';

export interface PulseResultInsights {
  grade: PulseReliabilityGrade;
  gradeLabelVi: string;
  gradeLabelEn: string;
  zone: PulseZoneId;
  zoneLabelVi: string;
  zoneLabelEn: string;
  zoneSummaryVi: string;
  zoneSummaryEn: string;
  zonePositionPct: number; // 0..100 on 45..115 BPM scale
  hrvResilience: HrvResilienceId;
  hrvLabelVi: string;
  hrvLabelEn: string;
  hrvNoteVi: string;
  hrvNoteEn: string;
  rhythmRegularityPct: number | null; // 0..100
  rhythmLabelVi: string;
  rhythmLabelEn: string;
  ibisMs: number[];
  personalBaselineBpm: number | null;
  personalBaselinePositionPct: number | null;
  deltaFromBaselineBpm: number | null;
  recommendedDurationMin: 5 | 8 | 12;
  targetBpmDrop: number;
  actions: Array<{
    titleVi: string;
    titleEn: string;
    detailVi: string;
    detailEn: string;
  }>;
}

export interface SessionImpactSummary {
  preAvgBpm: number;
  postAvgBpm: number;
  deltaBpm: number;
  preAvgCalm: number;
  postAvgCalm: number;
  deltaCalm: number;
  preCount: number;
  postCount: number;
}

export interface PulseComparison {
  reference: BioPulseRecord;
  deltaBpm: number;
  deltaCalm: number;
  deltaRmssdMs: number | null;
}

const STORAGE_KEY_PREFIX = 'tm_biopulse_logs_v1:';
export const HANDOFF_STORAGE_KEY = 'tm_sanctuary_handoff_v1';

const WINDOW_MAX_MS = 16_000;
const MIN_EFFECTIVE_BPM = 42;
const MAX_EFFECTIVE_BPM = 168;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mad(nums: number[], med: number): number {
  if (nums.length === 0) return 0;
  const deviations = nums.map((x) => Math.abs(x - med));
  return median(deviations);
}

/**
 * Checks whether a camera frame's average RGB represents skin/blood-saturated fingertip coverage.
 * Works both with torch light (bright deep red) and bright ambient room light.
 */
export function isFingertipCovered(red: number, green: number, blue: number): boolean {
  if (!Number.isFinite(red) || !Number.isFinite(green) || !Number.isFinite(blue)) return false;
  if (red < 75) return false;
  // Fingertip transillumination strongly suppresses blue & green relative to red
  return red > green * 1.25 && red > blue * 1.3;
}

/**
 * Detects whether a camera frame is blown out / clipped by glare or excessive flash brightness.
 */
export function isSampleFrameClipped(red: number, green: number, blue: number): boolean {
  if (!Number.isFinite(red) || !Number.isFinite(green) || !Number.isFinite(blue)) return false;
  return red >= 253.5 && green >= 215 && blue >= 180;
}

/**
 * Estimates real camera frame rate (FPS) from median inter-frame timestamps.
 */
export function estimateSampleFps(samples: ReadonlyArray<{ tMs: number }>): number {
  if (samples.length < 3) return 30;
  const dts: number[] = [];
  for (let i = 1; i < samples.length; i += 1) {
    const dt = samples[i].tMs - samples[i - 1].tMs;
    if (dt >= 4 && dt <= 250) dts.push(dt);
  }
  if (dts.length === 0) return 30;
  const medDt = median(dts);
  return clamp(Number((1000 / Math.max(8, medDt)).toFixed(1)), 10, 120);
}

/**
 * Isolates the latest contiguous fingertip-covered segment so lifting and re-placing
 * the finger automatically starts a fresh measurement without stale contamination.
 */
export function extractActiveContactSegment(
  samples: ReadonlyArray<RppgSample>,
  maxWindowMs = WINDOW_MAX_MS
): RppgSample[] {
  if (samples.length === 0) return [];
  const latestT = samples[samples.length - 1].tMs;
  const startCutoffT = latestT - maxWindowMs;

  let consecutiveMisses = 0;
  let firstIdx = samples.length;

  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const s = samples[i];
    if (s.tMs < startCutoffT) break;
    if (isFingertipCovered(s.red, s.green, s.blue)) {
      firstIdx = i;
      consecutiveMisses = 0;
    } else {
      consecutiveMisses += 1;
      if (consecutiveMisses >= 3) break;
    }
  }

  if (firstIdx >= samples.length) return [];
  return samples.slice(firstIdx);
}

/**
 * Removes slow baseline drift (moving average subtraction) and applies gentle smoothing.
 * Kept exported for backward compatibility and unit testing.
 */
export function detrendPulseSignal(values: number[], windowSize = 15): number[] {
  if (values.length === 0) return [];
  const half = Math.max(2, Math.floor(windowSize / 2));
  const out = new Array<number>(values.length);
  for (let i = 0; i < values.length; i += 1) {
    const start = Math.max(0, i - half);
    const end = Math.min(values.length - 1, i + half);
    let sum = 0;
    for (let j = start; j <= end; j += 1) sum += values[j];
    const mean = sum / (end - start + 1);
    out[i] = values[i] - mean;
  }
  // Light 3-point smoothing to remove camera quantization jitter
  const smoothed = new Array<number>(out.length);
  for (let i = 0; i < out.length; i += 1) {
    const prev = out[Math.max(0, i - 1)];
    const cur = out[i];
    const next = out[Math.min(out.length - 1, i + 1)];
    smoothed[i] = prev * 0.25 + cur * 0.5 + next * 0.25;
  }
  return smoothed;
}

/**
 * Zero-phase FPS-adaptive bandpass filter (~0.70 Hz to ~3.1 Hz = 42..186 BPM).
 * High-pass subtracts a ~0.68s moving mean; two-pass box low-pass removes sensor flicker
 * and quantization noise without introducing phase shift in peak timestamps.
 */
export function bandpassFilterPulse(values: number[], fps: number): number[] {
  if (values.length === 0) return [];
  const safeFps = clamp(fps, 10, 120);

  // Step 1: High-pass detrend (~0.68s window)
  const hpHalf = Math.max(3, Math.round(safeFps * 0.34));
  const hp = new Array<number>(values.length);
  for (let i = 0; i < values.length; i += 1) {
    const start = Math.max(0, i - hpHalf);
    const end = Math.min(values.length - 1, i + hpHalf);
    let sum = 0;
    for (let j = start; j <= end; j += 1) sum += values[j];
    hp[i] = values[i] - sum / (end - start + 1);
  }

  // Step 2: Soft outlier clamp (MAD-based) to prevent micro-bump spikes dominating RMS
  const hpMed = median(hp);
  const hpMad = Math.max(1e-5, mad(hp, hpMed));
  const clipLimit = Math.max(hpMad * 5.2, 0.008);
  const clamped = hp.map((v) => clamp(v - hpMed, -clipLimit, clipLimit));

  // Step 3: Two-pass triangular/box low-pass (~0.13s window => smooth above ~3.2 Hz)
  const lpHalf = Math.max(1, Math.round(safeFps * 0.065));
  const smoothOnce = (arr: number[]): number[] => {
    const res = new Array<number>(arr.length);
    for (let i = 0; i < arr.length; i += 1) {
      const start = Math.max(0, i - lpHalf);
      const end = Math.min(arr.length - 1, i + lpHalf);
      let sum = 0;
      for (let j = start; j <= end; j += 1) sum += arr[j];
      res[i] = sum / (end - start + 1);
    }
    return res;
  };

  return smoothOnce(smoothOnce(clamped));
}

function normalizeWaveform(values: number[]): number[] {
  if (values.length === 0) return [];
  let maxAbs = 0;
  for (const v of values) {
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 1e-6) return values.map(() => 0);
  return values.map((v) => clamp(v / maxAbs, -1, 1));
}

/**
 * Legacy-compatible peak detector with minimum refractory gap.
 */
export function detectPulsePeaks(
  samples: { tMs: number; value: number }[],
  minPeakGapMs = 360
): number[] {
  if (samples.length < 5) return [];
  let sumSq = 0;
  for (const s of samples) sumSq += s.value * s.value;
  const rms = Math.sqrt(sumSq / samples.length);
  if (rms < 1e-5) return [];
  const threshold = rms * 0.45;

  const peaks: number[] = [];
  for (let i = 2; i < samples.length - 2; i += 1) {
    const v = samples[i].value;
    if (v <= threshold) continue;
    if (
      v >= samples[i - 1].value &&
      v >= samples[i + 1].value &&
      v > samples[i - 2].value &&
      v >= samples[i + 2].value
    ) {
      if (peaks.length === 0) {
        peaks.push(i);
      } else {
        const lastIdx = peaks[peaks.length - 1];
        const gap = samples[i].tMs - samples[lastIdx].tMs;
        if (gap < minPeakGapMs) {
          if (v > samples[lastIdx].value) {
            peaks[peaks.length - 1] = i;
          }
        } else {
          peaks.push(i);
        }
      }
    }
  }
  return peaks;
}

/**
 * Precision peak detector with parabolic sub-sample timestamp interpolation.
 * Improves RMSSD accuracy significantly on 30 FPS mobile cameras (33ms frame spacing → ~4ms).
 */
export function detectPulsePeaksSubsample(
  samples: { tMs: number; value: number }[],
  minPeakGapMs = 350
): { indices: number[]; timestampsMs: number[] } {
  if (samples.length < 7) return { indices: [], timestampsMs: [] };

  // Trimmed RMS resists single motion spikes
  const absSorted = samples.map((s) => Math.abs(s.value)).sort((a, b) => a - b);
  const trimEnd = Math.max(3, Math.floor(absSorted.length * 0.9));
  let sumSq = 0;
  for (let i = 0; i < trimEnd; i += 1) sumSq += absSorted[i] * absSorted[i];
  const robustRms = Math.sqrt(sumSq / trimEnd);
  if (robustRms < 1e-6) return { indices: [], timestampsMs: [] };
  const threshold = robustRms * 0.5;

  const rawIndices: number[] = [];
  for (let i = 2; i < samples.length - 2; i += 1) {
    const v = samples[i].value;
    if (v <= threshold) continue;
    if (
      v >= samples[i - 1].value &&
      v >= samples[i + 1].value &&
      v > samples[i - 2].value &&
      v >= samples[i + 2].value
    ) {
      if (rawIndices.length === 0) {
        rawIndices.push(i);
      } else {
        const lastIdx = rawIndices[rawIndices.length - 1];
        const gap = samples[i].tMs - samples[lastIdx].tMs;
        if (gap < minPeakGapMs) {
          if (v > samples[lastIdx].value) {
            rawIndices[rawIndices.length - 1] = i;
          }
        } else {
          rawIndices.push(i);
        }
      }
    }
  }

  const timestampsMs = rawIndices.map((idx) => {
    const prev = samples[idx - 1];
    const curr = samples[idx];
    const next = samples[idx + 1];
    const denom = prev.value - 2 * curr.value + next.value;
    if (Math.abs(denom) < 1e-8) return curr.tMs;
    const delta = clamp(0.5 * (prev.value - next.value) / denom, -0.5, 0.5);
    if (delta >= 0) {
      return curr.tMs + delta * (next.tMs - curr.tMs);
    }
    return curr.tMs + delta * (curr.tMs - prev.tMs);
  });

  return { indices: rawIndices, timestampsMs };
}

/**
 * Computes dominant heartbeat frequency via Hann-windowed DFT across 42..168 BPM
 * on a uniformly resampled grid. Provides rock-solid protection against
 * dicrotic-notch double-counting and missed beats.
 */
export function estimateSpectralBpm(
  values: number[],
  tMs: number[]
): SpectralEstimate {
  if (values.length < 24 || tMs.length !== values.length) {
    return { bpm: null, snrRatio: 0, peakPower: 0 };
  }
  const t0 = tMs[0];
  const tEnd = tMs[tMs.length - 1];
  const durationSec = (tEnd - t0) / 1000;
  if (durationSec < 3.0) {
    return { bpm: null, snrRatio: 0, peakPower: 0 };
  }

  // Resample uniformly at 16 Hz for fast, accurate DFT
  const targetHz = 16;
  const n = Math.min(256, Math.max(48, Math.floor(durationSec * targetHz)));
  const dt = (tEnd - t0) / (n - 1);
  const resampled = new Array<number>(n);

  let srcIdx = 0;
  let mean = 0;
  for (let i = 0; i < n; i += 1) {
    const t = t0 + i * dt;
    while (srcIdx < tMs.length - 2 && tMs[srcIdx + 1] < t) srcIdx += 1;
    const tA = tMs[srcIdx];
    const tB = tMs[srcIdx + 1];
    const frac = tB > tA ? clamp((t - tA) / (tB - tA), 0, 1) : 0;
    const val = values[srcIdx] + (values[srcIdx + 1] - values[srcIdx]) * frac;
    resampled[i] = val;
    mean += val;
  }
  mean /= n;

  // Apply Hann window to suppress spectral leakage
  const windowed = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    windowed[i] = (resampled[i] - mean) * w;
  }

  const fs = 1000 / dt;
  const powers: number[] = [];
  let bestBpm = MIN_EFFECTIVE_BPM;
  let bestPower = -1;

  for (let bpm = MIN_EFFECTIVE_BPM; bpm <= MAX_EFFECTIVE_BPM; bpm += 1) {
    const freqHz = bpm / 60;
    const omega = (2 * Math.PI * freqHz) / fs;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i += 1) {
      const angle = omega * i;
      re += windowed[i] * Math.cos(angle);
      im -= windowed[i] * Math.sin(angle);
    }
    const power = (re * re + im * im) / (n * n);
    powers.push(power);
    if (power > bestPower) {
      bestPower = power;
      bestBpm = bpm;
    }
  }

  if (bestPower <= 1e-10) return { bpm: null, snrRatio: 0, peakPower: 0 };
  const medPower = Math.max(1e-10, median(powers));
  const snrRatio = Number((bestPower / medPower).toFixed(2));
  return { bpm: bestBpm, snrRatio, peakPower: bestPower };
}

/**
 * Computes Perfusion Index (AC/DC %) and recent motion spike fraction.
 */
export function computePerfusionMetrics(
  samples: ReadonlyArray<RppgSample>,
  detrendedRed: number[]
): {
  perfusionIndexPct: number;
  motionSpikeRatio: number;
  clippedRatio: number;
  meanRed: number;
  avgUniformity: number;
} {
  if (samples.length === 0) {
    return {
      perfusionIndexPct: 0,
      motionSpikeRatio: 0,
      clippedRatio: 0,
      meanRed: 0,
      avgUniformity: 1,
    };
  }

  let redSum = 0;
  let clippedCount = 0;
  let jumpCount = 0;
  let unifSum = 0;
  let unifCount = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    redSum += s.red;
    if (isSampleFrameClipped(s.red, s.green, s.blue)) clippedCount += 1;
    if (i > 0 && Math.abs(s.red - samples[i - 1].red) > 9.5) jumpCount += 1;
    if (typeof s.uniformity === 'number' && Number.isFinite(s.uniformity)) {
      unifSum += s.uniformity;
      unifCount += 1;
    }
  }

  const meanRed = redSum / samples.length;
  // AC RMS relative to DC meanRed approximates optical Perfusion Index (%)
  let acSqSum = 0;
  for (const v of detrendedRed) acSqSum += v * v;
  const acRms = detrendedRed.length > 0 ? Math.sqrt(acSqSum / detrendedRed.length) : 0;
  const pi = meanRed > 1 ? Number(clamp((acRms * 2.83 / meanRed) * 100, 0, 20).toFixed(2)) : 0;

  return {
    perfusionIndexPct: pi,
    motionSpikeRatio: samples.length > 1 ? jumpCount / (samples.length - 1) : 0,
    clippedRatio: clippedCount / samples.length,
    meanRed,
    avgUniformity: unifCount > 0 ? unifSum / unifCount : 1,
  };
}

function assessContactIssue(
  recentSamples: ReadonlyArray<RppgSample>,
  metrics: ReturnType<typeof computePerfusionMetrics>,
  effectiveDurationSec: number
): PulseContactIssue {
  if (recentSamples.length === 0) return 'no-finger';
  const coveredCount = recentSamples.filter((s) => isFingertipCovered(s.red, s.green, s.blue)).length;
  const meanRedRecent = recentSamples.reduce((a, b) => a + b.red, 0) / recentSamples.length;
  const meanGreenRecent = recentSamples.reduce((a, b) => a + b.green, 0) / recentSamples.length;
  const meanBlueRecent = recentSamples.reduce((a, b) => a + b.blue, 0) / recentSamples.length;

  if (coveredCount < Math.ceil(recentSamples.length * 0.5)) {
    // Distinguish dark fingertip (needs torch/light) from uncovered lens
    if (meanRedRecent < 75 && meanRedRecent > meanGreenRecent * 1.15 && meanRedRecent > meanBlueRecent * 1.2) {
      return 'too-dark';
    }
    if (meanRedRecent < 28 && meanGreenRecent < 22 && meanBlueRecent < 22) {
      return 'too-dark';
    }
    return 'no-finger';
  }
  if (metrics.clippedRatio > 0.35) return 'overexposed';
  if (metrics.avgUniformity < 0.62) return 'partial-cover';
  if (metrics.motionSpikeRatio > 0.14) return 'motion';
  if (effectiveDurationSec >= 4.0 && metrics.perfusionIndexPct < 0.08) return 'pressing-too-hard';
  return 'none';
}

function contactIssueGuidance(issue: PulseContactIssue): { vi: string; en: string } {
  switch (issue) {
    case 'too-dark':
      return {
        vi: 'Ánh sáng hơi yếu — hãy bật đèn flash hoặc hướng tay gần nguồn sáng hơn.',
        en: 'Too dark — enable the flash torch or move toward brighter light.',
      };
    case 'overexposed':
      return {
        vi: 'Ánh sáng quá gắt — che kín ống kính hơn hoặc giảm độ chói đèn.',
        en: 'Slightly overexposed — seal the lens gently to block glare.',
      };
    case 'partial-cover':
      return {
        vi: 'Đặt đầu ngón tay bao phủ đều hơn vào giữa ống kính camera.',
        en: 'Center your fingertip so it evenly covers the camera lens.',
      };
    case 'motion':
      return {
        vi: 'Phát hiện rung lắc nhẹ — tỳ nhẹ cổ tay xuống bàn hoặc đùi và thở chậm.',
        en: 'Motion detected — rest your wrist steadily and breathe calmly.',
      };
    case 'pressing-too-hard':
      return {
        vi: 'Bạn đang ấn hơi mạnh làm cản mạch — thả lỏng, chỉ chạm nhẹ đầu ngón tay.',
        en: 'Pressing too hard — ease off and rest your fingertip lightly.',
      };
    case 'no-finger':
    default:
      return {
        vi: 'Đặt nhẹ đầu ngón trỏ che kín camera sau để cảm biến tự động bắt nhịp.',
        en: 'Rest your index fingertip gently on the rear camera to auto-start.',
      };
  }
}

export function recommendSanctuaryFromPulse(
  bpm: number | null,
  calmScore: number | null
): {
  mode: SanctuaryMode;
  elementHint: FiveElement;
  cadenceLabelVi: string;
  cadenceLabelEn: string;
  guidanceVi: string;
  guidanceEn: string;
} {
  if (bpm === null) {
    return {
      mode: 'reset',
      elementHint: 'Thủy',
      cadenceLabelVi: 'Thở cân bằng 4-4-6-2',
      cadenceLabelEn: 'Balanced breath 4-4-6-2',
      guidanceVi: 'Giữ ngón tay nhẹ lên camera sau và thả lỏng vai để bắt tín hiệu rõ hơn.',
      guidanceEn: 'Rest a fingertip gently over the rear camera and relax your shoulders.',
    };
  }
  if (bpm >= 88 || (calmScore !== null && calmScore < 48)) {
    return {
      mode: 'sleep',
      elementHint: 'Thủy',
      cadenceLabelVi: 'Thở hạ nhịp sâu 4-7-8',
      cadenceLabelEn: 'Deep down-regulation 4-7-8',
      guidanceVi: 'Nhịp tim đang hơi nhanh. Ưu tiên thở ra kéo dài để dịu hệ thần kinh phó giao cảm.',
      guidanceEn: 'Your pulse is slightly elevated. Prioritize long exhales to settle your nervous system.',
    };
  }
  if (bpm >= 74 || (calmScore !== null && calmScore < 70)) {
    return {
      mode: 'reset',
      elementHint: 'Mộc',
      cadenceLabelVi: 'Thở thư giãn 4-4-6-2',
      cadenceLabelEn: 'Restorative breath 4-4-6-2',
      guidanceVi: 'Trạng thái ở mức trung tính năng động. Một phiên 5 phút sẽ đưa nhịp thở về vùng tĩnh tại.',
      guidanceEn: 'Alert baseline detected. A 5-minute restorative session will deepen your calm.',
    };
  }
  return {
    mode: 'focus',
    elementHint: 'Kim',
    cadenceLabelVi: 'Thở hộp tập trung 4-4-4-4',
    cadenceLabelEn: 'Box focus breath 4-4-4-4',
    guidanceVi: 'Nhịp tim đang êm và ổn định — rất lý tưởng cho tập trung sâu hoặc đưa ra quyết định rõ ràng.',
    guidanceEn: 'Calm, steady pulse — ideal for deep focus or high-clarity decision making.',
  };
}

function emptyResult(
  issue: PulseContactIssue,
  fps = 30,
  sampleDurationSec = 0
): PulseAnalysisResult {
  const rec = recommendSanctuaryFromPulse(null, null);
  const guide = contactIssueGuidance(issue);
  return {
    state: 'no-finger',
    qualityPct: 0,
    bpm: null,
    bpmConfidencePct: 0,
    bpmUncertainty: null,
    ibiBpm: null,
    spectralBpm: null,
    rmssdMs: null,
    calmScore: null,
    beatCount: 0,
    sampleDurationSec,
    effectiveDurationSec: 0,
    fps,
    perfusionIndexPct: 0,
    spectralSnr: 0,
    contactIssue: issue,
    autoLockReady: false,
    autoLockProgressPct: 0,
    lastBeatAtMs: null,
    waveform: [],
    peakIndices: [],
    peakTimestampsMs: [],
    recommendedMode: rec.mode,
    recommendedElementHint: rec.elementHint,
    cadenceLabelVi: rec.cadenceLabelVi,
    cadenceLabelEn: rec.cadenceLabelEn,
    guidanceVi: guide.vi,
    guidanceEn: guide.en,
  };
}

/**
 * Computes full precision pulse analytics from rolling RGB fingertip samples.
 */
export function analyzeRppgSamples(samples: ReadonlyArray<RppgSample>): PulseAnalysisResult {
  if (samples.length < 3) {
    return emptyResult('no-finger');
  }

  const fps = estimateSampleFps(samples.slice(-60));
  const recentWindow = samples.slice(-Math.max(8, Math.round(fps * 0.45)));
  const activeSegment = extractActiveContactSegment(samples, WINDOW_MAX_MS);

  if (activeSegment.length < 3) {
    const issue = assessContactIssue(recentWindow, computePerfusionMetrics(recentWindow, []), 0);
    return emptyResult(issue === 'none' ? 'no-finger' : issue, fps);
  }

  // Trim initial 0.6s auto-exposure settling transient once segment is long enough
  const rawContactDurSec = Math.max(0, (activeSegment[activeSegment.length - 1].tMs - activeSegment[0].tMs) / 1000);
  const trimStartMs = rawContactDurSec >= 4.2 ? activeSegment[0].tMs + 600 : activeSegment[0].tMs;
  const settled = activeSegment.filter((s) => s.tMs >= trimStartMs);
  const working = settled.length >= 25 ? settled : activeSegment;

  const durationSec = Math.max(0, (working[working.length - 1].tMs - working[0].tMs) / 1000);

  // Adaptive optical channel selection:
  // When green has real dynamic response (not clipped/zero), subtract 0.16×green to suppress exposure pumping.
  const meanGreen = working.reduce((a, b) => a + b.green, 0) / working.length;
  const greenUsable = meanGreen > 6 && meanGreen < 235;
  const rawSignal = working.map((s) => (greenUsable ? s.red - s.green * 0.16 : s.red));
  const bandpass = bandpassFilterPulse(rawSignal, fps);
  const detrendedRedOnly = bandpassFilterPulse(working.map((s) => s.red), fps);
  const waveform = normalizeWaveform(bandpass);
  const tArray = working.map((s) => s.tMs);

  const metrics = computePerfusionMetrics(working.slice(-Math.max(20, Math.round(fps * 4))), detrendedRedOnly.slice(-Math.max(20, Math.round(fps * 4))));
  const contactIssue = assessContactIssue(recentWindow, metrics, durationSec);

  if (contactIssue === 'no-finger' || contactIssue === 'too-dark') {
    return emptyResult(contactIssue, fps, Number(rawContactDurSec.toFixed(1)));
  }

  // Wait for ~3.2s of clean data before locking peaks
  if (durationSec < 3.2 || working.length < Math.max(28, Math.round(fps * 2.2))) {
    const rec = recommendSanctuaryFromPulse(null, null);
    const guide =
      contactIssue !== 'none'
        ? contactIssueGuidance(contactIssue)
        : {
            vi: 'Đang ổn định ánh sáng & nhịp mạch — giữ yên ngón tay thêm vài giây.',
            en: 'Stabilizing light & pulse waveform — hold your fingertip still.',
          };
    return {
      state: 'settling',
      qualityPct: Math.min(42, Math.round((durationSec / 3.2) * 42)),
      bpm: null,
      bpmConfidencePct: Math.min(25, Math.round((durationSec / 3.2) * 25)),
      bpmUncertainty: null,
      ibiBpm: null,
      spectralBpm: null,
      rmssdMs: null,
      calmScore: null,
      beatCount: 0,
      sampleDurationSec: Number(rawContactDurSec.toFixed(1)),
      effectiveDurationSec: Number(durationSec.toFixed(1)),
      fps,
      perfusionIndexPct: metrics.perfusionIndexPct,
      spectralSnr: 0,
      contactIssue,
      autoLockReady: false,
      autoLockProgressPct: Math.min(22, Math.round((durationSec / 10) * 22)),
      lastBeatAtMs: null,
      waveform,
      peakIndices: [],
      peakTimestampsMs: [],
      recommendedMode: rec.mode,
      recommendedElementHint: rec.elementHint,
      cadenceLabelVi: rec.cadenceLabelVi,
      cadenceLabelEn: rec.cadenceLabelEn,
      guidanceVi: guide.vi,
      guidanceEn: guide.en,
    };
  }

  // Step 1: Frequency-domain spectral estimate (independent check against double/half BPM)
  const spectral = estimateSpectralBpm(bandpass, tArray);

  // Step 2: Time-domain peak detection with parabolic sub-sample timestamps
  const expectedPeriodMs =
    spectral.bpm !== null && spectral.snrRatio >= 3.2 ? 60_000 / spectral.bpm : null;
  const baseMinGapMs =
    expectedPeriodMs !== null ? clamp(expectedPeriodMs * 0.58, 355, 720) : 355;

  const peakObj = working.map((s, idx) => ({ tMs: s.tMs, value: bandpass[idx] }));
  let { indices: peakIndices, timestampsMs: peakTimestampsMs } = detectPulsePeaksSubsample(
    peakObj,
    baseMinGapMs
  );

  // Extract raw IBIs from sub-sample timestamps (355ms..1430ms => 42..168 BPM)
  const extractRawIbis = (ts: number[]): number[] => {
    const out: number[] = [];
    for (let i = 1; i < ts.length; i += 1) {
      const ibi = ts[i] - ts[i - 1];
      if (ibi >= 355 && ibi <= 1430) out.push(ibi);
    }
    return out;
  };

  let rawIbis = extractRawIbis(peakTimestampsMs);

  // Anti-double-counting pass: if time-domain BPM is near 2× spectral BPM, widen refractory window
  if (rawIbis.length >= 3 && spectral.bpm !== null && spectral.snrRatio >= 3.0) {
    const roughIbiBpm = 60_000 / median(rawIbis);
    if (roughIbiBpm > spectral.bpm * 1.72 && roughIbiBpm < spectral.bpm * 2.28) {
      const widenedGap = clamp((60_000 / spectral.bpm) * 0.68, 420, 900);
      const rerun = detectPulsePeaksSubsample(peakObj, widenedGap);
      peakIndices = rerun.indices;
      peakTimestampsMs = rerun.timestampsMs;
      rawIbis = extractRawIbis(peakTimestampsMs);
    }
  }

  const lastBeatAtMs = peakTimestampsMs.length > 0 ? peakTimestampsMs[peakTimestampsMs.length - 1] : null;

  if (rawIbis.length < 3 && (spectral.bpm === null || spectral.snrRatio < 3.8)) {
    const rec = recommendSanctuaryFromPulse(null, null);
    const guide =
      contactIssue !== 'none'
        ? contactIssueGuidance(contactIssue)
        : {
            vi: 'Tín hiệu còn yếu — che kín ống kính nhẹ nhàng, tránh ấn mạnh làm cản mạch máu.',
            en: 'Signal is weak — gently cover the lens without pressing too hard.',
          };
    return {
      state: 'weak',
      qualityPct: 28,
      bpm: null,
      bpmConfidencePct: 20,
      bpmUncertainty: null,
      ibiBpm: null,
      spectralBpm: spectral.bpm,
      rmssdMs: null,
      calmScore: null,
      beatCount: peakIndices.length,
      sampleDurationSec: Number(rawContactDurSec.toFixed(1)),
      effectiveDurationSec: Number(durationSec.toFixed(1)),
      fps,
      perfusionIndexPct: metrics.perfusionIndexPct,
      spectralSnr: spectral.snrRatio,
      contactIssue,
      autoLockReady: false,
      autoLockProgressPct: Math.min(30, Math.round((durationSec / 10) * 30)),
      lastBeatAtMs,
      waveform,
      peakIndices,
      peakTimestampsMs,
      recommendedMode: rec.mode,
      recommendedElementHint: rec.elementHint,
      cadenceLabelVi: rec.cadenceLabelVi,
      cadenceLabelEn: rec.cadenceLabelEn,
      guidanceVi: guide.vi,
      guidanceEn: guide.en,
    };
  }

  // Outlier rejection via median + MAD-aware relative band (±22% or ±2.5×MAD)
  const medIbi = rawIbis.length > 0 ? median(rawIbis) : spectral.bpm ? 60_000 / spectral.bpm : 833;
  const ibiMad = rawIbis.length > 0 ? mad(rawIbis, medIbi) : 0;
  const maxAllowedDev = Math.max(medIbi * 0.18, Math.min(medIbi * 0.25, ibiMad * 2.8 + 45));
  const validIbis = rawIbis.filter((ibi) => Math.abs(ibi - medIbi) <= maxAllowedDev);

  const ibiBpm =
    validIbis.length >= 3
      ? Math.round(
          clamp(
            60_000 / (validIbis.reduce((a, b) => a + b, 0) / validIbis.length),
            MIN_EFFECTIVE_BPM,
            MAX_EFFECTIVE_BPM
          )
        )
      : null;

  // Dual-method BPM fusion
  let fusedBpm: number | null = null;
  let methodAgreementBonus = 0;
  let methodDiff = 0;

  if (ibiBpm !== null && spectral.bpm !== null) {
    methodDiff = Math.abs(ibiBpm - spectral.bpm);
    if (methodDiff <= 5) {
      fusedBpm = Math.round(ibiBpm * 0.68 + spectral.bpm * 0.32);
      methodAgreementBonus = methodDiff <= 2 ? 1.0 : 0.85;
    } else if (ibiBpm < spectral.bpm * 0.62 && spectral.snrRatio >= 3.8) {
      // Missed alternating peaks — trust strong spectral frequency
      fusedBpm = spectral.bpm;
      methodAgreementBonus = 0.55;
    } else if (ibiBpm > spectral.bpm * 1.65 && spectral.snrRatio >= 3.4) {
      // Persistent double counting — trust spectral frequency
      fusedBpm = spectral.bpm;
      methodAgreementBonus = 0.5;
    } else if (spectral.snrRatio >= 4.8) {
      fusedBpm = Math.round(ibiBpm * 0.4 + spectral.bpm * 0.6);
      methodAgreementBonus = 0.6;
    } else {
      fusedBpm = Math.round(ibiBpm * 0.72 + spectral.bpm * 0.28);
      methodAgreementBonus = 0.45;
    }
  } else if (ibiBpm !== null) {
    fusedBpm = ibiBpm;
    methodAgreementBonus = 0.6;
  } else if (spectral.bpm !== null && spectral.snrRatio >= 4.0) {
    fusedBpm = spectral.bpm;
    methodAgreementBonus = 0.55;
  }

  if (fusedBpm === null) {
    const rec = recommendSanctuaryFromPulse(null, null);
    const guide =
      contactIssue !== 'none'
        ? contactIssueGuidance(contactIssue)
        : {
            vi: 'Phát hiện rung lắc nhẹ — giữ cổ tay yên trong vài giây để khóa nhịp chính xác.',
            en: 'Minor motion detected — hold your wrist still for a few seconds to lock.',
          };
    return {
      state: 'weak',
      qualityPct: 35,
      bpm: null,
      bpmConfidencePct: 26,
      bpmUncertainty: null,
      ibiBpm: null,
      spectralBpm: spectral.bpm,
      rmssdMs: null,
      calmScore: null,
      beatCount: peakIndices.length,
      sampleDurationSec: Number(rawContactDurSec.toFixed(1)),
      effectiveDurationSec: Number(durationSec.toFixed(1)),
      fps,
      perfusionIndexPct: metrics.perfusionIndexPct,
      spectralSnr: spectral.snrRatio,
      contactIssue,
      autoLockReady: false,
      autoLockProgressPct: Math.min(35, Math.round((durationSec / 10) * 35)),
      lastBeatAtMs,
      waveform,
      peakIndices,
      peakTimestampsMs,
      recommendedMode: rec.mode,
      recommendedElementHint: rec.elementHint,
      cadenceLabelVi: rec.cadenceLabelVi,
      cadenceLabelEn: rec.cadenceLabelEn,
      guidanceVi: guide.vi,
      guidanceEn: guide.en,
    };
  }

  // Sub-sample RMSSD (ms) from consecutive valid IBIs
  let rmssdMs: number | null = null;
  if (validIbis.length >= 4) {
    let sumDiffSq = 0;
    let count = 0;
    for (let i = 1; i < validIbis.length; i += 1) {
      const diff = validIbis[i] - validIbis[i - 1];
      if (Math.abs(diff) <= 240) {
        sumDiffSq += diff * diff;
        count += 1;
      }
    }
    if (count >= 2) {
      rmssdMs = Math.round(clamp(Math.sqrt(sumDiffSq / count), 8, 160));
    }
  }

  // Estimate ±BPM uncertainty from IBI spread + dual-method discrepancy
  let stdErrBpm = 3;
  if (validIbis.length >= 3) {
    const meanIbi = validIbis.reduce((a, b) => a + b, 0) / validIbis.length;
    const variance =
      validIbis.reduce((acc, v) => acc + (v - meanIbi) * (v - meanIbi), 0) / validIbis.length;
    const stdIbiMs = Math.sqrt(variance);
    const stdErrMs = stdIbiMs / Math.sqrt(validIbis.length);
    stdErrBpm = (60_000 / Math.max(350, meanIbi)) * (stdErrMs / Math.max(350, meanIbi));
  }
  const bpmUncertainty = Math.round(clamp(stdErrBpm + methodDiff * 0.25 + (durationSec < 7 ? 1.8 : 0.6), 1, 8));

  // Confidence / Quality score combining consistency, spectral SNR, duration & method agreement
  const consistencyRatio = rawIbis.length > 0 ? validIbis.length / rawIbis.length : 0.55;
  const snrNorm = clamp((spectral.snrRatio - 1.5) / 5.5, 0, 1);
  const durationFactor = Math.min(1, durationSec / 10);
  const motionPenalty = contactIssue === 'motion' ? 0.2 : contactIssue === 'overexposed' || contactIssue === 'partial-cover' ? 0.14 : 0;

  const confidenceRaw =
    (consistencyRatio * 0.28 + snrNorm * 0.28 + durationFactor * 0.24 + methodAgreementBonus * 0.2 - motionPenalty) *
    100;
  const bpmConfidencePct = Math.round(clamp(confidenceRaw, 25, 99));
  const qualityPct = bpmConfidencePct;

  // Relaxation readiness index (0..100): balanced resting BPM + healthy RMSSD variability
  const bpmComponent = clamp(100 - Math.max(0, fusedBpm - 56) * 2.1, 0, 100);
  const hrvComponent = rmssdMs !== null ? clamp(20 + rmssdMs * 1.15, 15, 100) : bpmComponent;
  const calmScore = Math.round(clamp(bpmComponent * 0.58 + hrvComponent * 0.42, 5, 99));

  const state: PulseSignalState =
    qualityPct >= 82 ? 'excellent' : qualityPct >= 62 ? 'good' : 'weak';

  // Smart Auto-Lock convergence: rewards clean steady signal so strong readings lock fast (~9–11s)
  const beatFactor = Math.min(1, validIbis.length / 8);
  const autoLockProgressPct = Math.round(
    clamp(durationFactor * 42 + (bpmConfidencePct / 100) * 38 + beatFactor * 20, 0, 100)
  );
  const autoLockReady =
    contactIssue === 'none' &&
    durationSec >= 8.2 &&
    ((validIbis.length >= 6 && bpmConfidencePct >= 80 && bpmUncertainty <= 3) ||
      (validIbis.length >= 5 && bpmConfidencePct >= 86 && bpmUncertainty <= 2)) &&
    (methodDiff <= 5 || spectral.snrRatio >= 5.0);

  const rec = recommendSanctuaryFromPulse(fusedBpm, calmScore);
  const issueGuide = contactIssue !== 'none' ? contactIssueGuidance(contactIssue) : null;

  const guidanceVi = issueGuide
    ? issueGuide.vi
    : autoLockReady
      ? `Đã khóa sóng mạch ổn định (${fusedBpm} ± ${bpmUncertainty} BPM · Tin cậy ${bpmConfidencePct}%).`
      : qualityPct >= 75
        ? 'Sóng mạch rất rõ — giữ yên thêm vài giây để tự động khóa kết quả.'
        : rec.guidanceVi;

  const guidanceEn = issueGuide
    ? issueGuide.en
    : autoLockReady
      ? `Stable pulse lock achieved (${fusedBpm} ± ${bpmUncertainty} BPM · ${bpmConfidencePct}% confidence).`
      : qualityPct >= 75
        ? 'Clean pulse wave — hold still briefly for automatic lock.'
        : rec.guidanceEn;

  return {
    state,
    qualityPct,
    bpm: fusedBpm,
    bpmConfidencePct,
    bpmUncertainty,
    ibiBpm,
    spectralBpm: spectral.bpm,
    rmssdMs,
    calmScore,
    beatCount: peakIndices.length,
    sampleDurationSec: Number(rawContactDurSec.toFixed(1)),
    effectiveDurationSec: Number(durationSec.toFixed(1)),
    fps,
    perfusionIndexPct: metrics.perfusionIndexPct,
    spectralSnr: spectral.snrRatio,
    contactIssue,
    autoLockReady,
    autoLockProgressPct,
    lastBeatAtMs,
    waveform,
    peakIndices,
    peakTimestampsMs,
    recommendedMode: rec.mode,
    recommendedElementHint: rec.elementHint,
    cadenceLabelVi: rec.cadenceLabelVi,
    cadenceLabelEn: rec.cadenceLabelEn,
    guidanceVi,
    guidanceEn,
  };
}

/**
 * Compares the latest reading against the most relevant prior reading
 * (prefers matching 'before-sanctuary' when current tag is 'after-sanctuary').
 */
export function computePulseComparison(
  current: { bpm: number; calmScore: number; rmssdMs: number | null; context: BioPulseRecord['context'] },
  history: ReadonlyArray<BioPulseRecord>
): PulseComparison | null {
  if (history.length === 0) return null;
  const reference =
    current.context === 'after-sanctuary'
      ? history.find((item) => item.context === 'before-sanctuary') ?? history[0]
      : history[0];
  if (!reference) return null;
  return {
    reference,
    deltaBpm: current.bpm - reference.bpm,
    deltaCalm: current.calmScore - reference.calmScore,
    deltaRmssdMs:
      current.rmssdMs !== null && reference.rmssdMs !== null
        ? current.rmssdMs - reference.rmssdMs
        : null,
  };
}

/**
 * Extracts valid rounded inter-beat intervals (ms) from sub-sample peak timestamps.
 */
export function extractCleanIbisFromTimestamps(peakTimestampsMs: ReadonlyArray<number>): number[] {
  if (peakTimestampsMs.length < 2) return [];
  const raw: number[] = [];
  for (let i = 1; i < peakTimestampsMs.length; i += 1) {
    const dt = peakTimestampsMs[i] - peakTimestampsMs[i - 1];
    if (dt >= 355 && dt <= 1430) raw.push(dt);
  }
  if (raw.length === 0) return [];
  const med = median(raw);
  return raw
    .filter((v) => Math.abs(v - med) <= med * 0.2)
    .slice(-16)
    .map((v) => Math.round(v));
}

function mapBpmToZoneScale(bpm: number): number {
  return Number(clamp(((bpm - 45) / (115 - 45)) * 100, 0, 100).toFixed(1));
}

/**
 * Builds an executive, honest, non-medical wellness intelligence dossier
 * for a locked or historical pulse reading.
 */
export function buildPulseResultInsights(
  record: Pick<
    BioPulseRecord,
    | 'bpm'
    | 'rmssdMs'
    | 'calmScore'
    | 'qualityPct'
    | 'durationSec'
    | 'context'
    | 'uncertaintyBpm'
    | 'perfusionIndexPct'
    | 'spectralSnr'
    | 'beatCount'
    | 'ibisMs'
  >,
  history: ReadonlyArray<BioPulseRecord> = [],
  favorableElement: FiveElement = 'Thủy'
): PulseResultInsights {
  const unc = record.uncertaintyBpm ?? (record.qualityPct >= 85 ? 2 : record.qualityPct >= 70 ? 3 : 4);
  const snr = record.spectralSnr ?? 0;

  // Reliability grade combining confidence, uncertainty, and spectral clarity
  let grade: PulseReliabilityGrade = 'C';
  let gradeLabelVi = 'Tham khảo sơ bộ';
  let gradeLabelEn = 'Preliminary';
  if (record.qualityPct >= 86 && unc <= 2 && (snr === 0 || snr >= 3.8)) {
    grade = 'A+';
    gradeLabelVi = 'Độ tin cậy rất cao';
    gradeLabelEn = 'Very High Confidence';
  } else if (record.qualityPct >= 76 && unc <= 3) {
    grade = 'A';
    gradeLabelVi = 'Độ tin cậy cao';
    gradeLabelEn = 'High Confidence';
  } else if (record.qualityPct >= 60) {
    grade = 'B';
    gradeLabelVi = 'Độ tin cậy khá';
    gradeLabelEn = 'Moderate Confidence';
  }

  // Heart rate zone classification (strictly wellness context)
  let zone: PulseZoneId;
  let zoneLabelVi: string;
  let zoneLabelEn: string;
  let zoneSummaryVi: string;
  let zoneSummaryEn: string;
  let recommendedDurationMin: 5 | 8 | 12;
  let targetBpmDrop: number;

  if (record.bpm < 60) {
    zone = 'deep-rest';
    zoneLabelVi = 'Nghỉ sâu & Hồi phục';
    zoneLabelEn = 'Deep Rest & Recovery';
    zoneSummaryVi = 'Nhịp tim đang rất thư thái và tiết kiệm năng lượng — phù hợp duy trì sự tĩnh lặng hoặc tập trung bền bỉ.';
    zoneSummaryEn = 'Very calm, energy-conserving pulse — ideal for stillness or sustained deep focus.';
    recommendedDurationMin = 5;
    targetBpmDrop = 2;
  } else if (record.bpm <= 72) {
    zone = 'calm-balanced';
    zoneLabelVi = 'Tĩnh tại Cân bằng';
    zoneLabelEn = 'Calm & Balanced';
    zoneSummaryVi = 'Vùng nhịp nghỉ cân bằng lý tưởng cho sự sáng suốt, đưa ra quyết định rõ ràng và làm việc sâu.';
    zoneSummaryEn = 'Balanced resting zone supporting clarity, steady judgment, and focused flow.';
    recommendedDurationMin = 5;
    targetBpmDrop = 4;
  } else if (record.bpm <= 85) {
    zone = 'alert-active';
    zoneLabelVi = 'Tỉnh táo Năng động';
    zoneLabelEn = 'Alert & Active';
    zoneSummaryVi = 'Hệ thần kinh đang hơi thiên về kích hoạt nhẹ — vài phút thở ra chậm sẽ đưa cơ thể về vùng thư giãn hơn.';
    zoneSummaryEn = 'Mildly activated baseline — a short session of slow exhales will deepen your calm.';
    recommendedDurationMin = 8;
    targetBpmDrop = 7;
  } else {
    zone = 'elevated';
    zoneLabelVi = 'Nhịp cao / Kích hoạt';
    zoneLabelEn = 'Elevated Activation';
    zoneSummaryVi = 'Nhịp đang cao hơn vùng nghỉ thông thường (có thể do mới vận động, cà phê hoặc căng thẳng). Ưu tiên hạ nhịp nhẹ nhàng.';
    zoneSummaryEn = 'Higher than typical resting pace (often movement, caffeine, or stress). Prioritize gentle down-regulation.';
    recommendedDurationMin = 12;
    targetBpmDrop = 10;
  }

  // HRV / parasympathetic resilience interpretation
  let hrvResilience: HrvResilienceId = 'limited';
  let hrvLabelVi = 'Cần thêm nhịp đo';
  let hrvLabelEn = 'Short Window';
  let hrvNoteVi = 'Cần ít nhất 4 khoảng nhịp sạch để ước tính RMSSD ổn định.';
  let hrvNoteEn = 'Needs at least 4 clean beat intervals to estimate short-term RMSSD.';

  if (record.rmssdMs !== null) {
    if (record.rmssdMs >= 50) {
      hrvResilience = 'high';
      hrvLabelVi = 'Độ đàn hồi tốt';
      hrvLabelEn = 'High Resilience';
      hrvNoteVi =
        record.durationSec < 15
          ? `RMSSD ${record.rmssdMs}ms phản ánh biên độ phó giao cảm tích cực (cửa sổ ngắn ${record.durationSec}s).`
          : `RMSSD ${record.rmssdMs}ms cho thấy khả năng phục hồi và thích ứng căng thẳng tốt.`;
      hrvNoteEn =
        record.durationSec < 15
          ? `RMSSD ${record.rmssdMs}ms indicates healthy parasympathetic tone (${record.durationSec}s snapshot).`
          : `RMSSD ${record.rmssdMs}ms reflects strong recovery and adaptability.`;
    } else if (record.rmssdMs >= 30) {
      hrvResilience = 'balanced';
      hrvLabelVi = 'Cân bằng ổn định';
      hrvLabelEn = 'Balanced Tone';
      hrvNoteVi = `RMSSD ${record.rmssdMs}ms ở mức ổn định — duy trì thở đều sâu giúp nâng biên độ tĩnh tại.`;
      hrvNoteEn = `RMSSD ${record.rmssdMs}ms is steady — slow rhythmic breathing helps lift calm tone.`;
    } else {
      hrvResilience = 'low';
      hrvLabelVi = 'Nên thư giãn phục hồi';
      hrvLabelEn = 'Recovery Suggested';
      hrvNoteVi = `RMSSD ${record.rmssdMs}ms hơi thấp trong khoảnh khắc này — thường gặp khi mệt, thiếu ngủ hoặc vừa tập trung căng.`;
      hrvNoteEn = `RMSSD ${record.rmssdMs}ms is temporarily lower — common after fatigue, poor sleep, or strain.`;
    }
  }

  // Beat-to-beat regularity from IBI sequence
  const ibisMs = Array.isArray(record.ibisMs)
    ? record.ibisMs.filter((n) => Number.isFinite(n) && n >= 355 && n <= 1430)
    : [];
  let rhythmRegularityPct: number | null = null;
  let rhythmLabelVi = 'Chưa lưu chuỗi IBI';
  let rhythmLabelEn = 'No IBI series saved';

  if (ibisMs.length >= 3) {
    const mean = ibisMs.reduce((a, b) => a + b, 0) / ibisMs.length;
    const std = Math.sqrt(ibisMs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / ibisMs.length);
    const cvPct = (std / Math.max(1, mean)) * 100;
    rhythmRegularityPct = Math.round(clamp(100 - cvPct * 4.5, 42, 99));
    if (cvPct <= 4.5) {
      rhythmLabelVi = 'Rất đều & ổn định';
      rhythmLabelEn = 'Very Steady Rhythm';
    } else if (cvPct <= 10.5) {
      rhythmLabelVi = 'Dao động hô hấp tự nhiên';
      rhythmLabelEn = 'Natural Respiratory Variation';
    } else {
      rhythmLabelVi = 'Dao động khá mạnh';
      rhythmLabelEn = 'Variable / Moving';
    }
  }

  // Personal baseline comparison across saved logs (excluding very low-quality C readings when possible)
  const trustedLogs = history.filter((item) => item.qualityPct >= 60);
  const pool = trustedLogs.length >= 2 ? trustedLogs : history;
  const personalBaselineBpm =
    pool.length >= 2
      ? Math.round(pool.reduce((acc, item) => acc + item.bpm, 0) / pool.length)
      : null;
  const personalBaselinePositionPct =
    personalBaselineBpm !== null ? mapBpmToZoneScale(personalBaselineBpm) : null;
  const deltaFromBaselineBpm =
    personalBaselineBpm !== null ? record.bpm - personalBaselineBpm : null;

  // 3 tailored wellness action steps
  const rec = recommendSanctuaryFromPulse(record.bpm, record.calmScore);
  const actions: PulseResultInsights['actions'] = [
    {
      titleVi: `Nhịp thở mục tiêu: ${rec.cadenceLabelVi}`,
      titleEn: `Target Breath: ${rec.cadenceLabelEn}`,
      detailVi: `Thực hành ${recommendedDurationMin} phút để hỗ trợ hạ nhẹ ~${targetBpmDrop} BPM và kéo dài pha thở ra.`,
      detailEn: `Practice ${recommendedDurationMin} min to gently ease ~${targetBpmDrop} BPM through longer exhales.`,
    },
    {
      titleVi: `Cộng hưởng hành ${favorableElement}`,
      titleEn: `${favorableElement} Resonance Tuning`,
      detailVi: `Đồng bộ trực tiếp tần số 432Hz thuộc Dụng Thần ${favorableElement} trong Buồng Cộng Hưởng.`,
      detailEn: `Sync directly into the 432Hz ${favorableElement} preset inside the Resonance Sanctuary.`,
    },
    record.context === 'after-sanctuary'
      ? {
          titleVi: 'Ghi nhận hiệu quả phiên thiền',
          titleEn: 'Anchor Your Calm Shift',
          detailVi: 'Giữ tư thế thả lỏng vai 2 phút, tránh xem tin nhanh ngay để kéo dài trạng thái tĩnh tại.',
          detailEn: 'Keep shoulders dropped for 2 minutes before returning to screens to preserve stillness.',
        }
      : record.bpm >= 80
        ? {
            titleVi: 'Tạm nghỉ 90 giây & uống nước',
            titleEn: '90-Second Reset & Hydrate',
            detailVi: 'Uống vài ngụm nước mát, thả lỏng hàm và đo lại ở tư thế ngồi tựa lưng để so sánh.',
            detailEn: 'Sip cool water, unclench your jaw, and re-measure seated with back support.',
          }
        : {
            titleVi: 'Tối ưu khung giờ tập trung sâu',
            titleEn: 'Leverage Deep Focus Window',
            detailVi: 'Trạng thái ổn định rất hợp để xử lý việc quan trọng hoặc ra quyết định cần sự bình tĩnh.',
            detailEn: 'Steady baseline is ideal for demanding work or calm, high-clarity decisions.',
          },
  ];

  return {
    grade,
    gradeLabelVi,
    gradeLabelEn,
    zone,
    zoneLabelVi,
    zoneLabelEn,
    zoneSummaryVi,
    zoneSummaryEn,
    zonePositionPct: mapBpmToZoneScale(record.bpm),
    hrvResilience,
    hrvLabelVi,
    hrvLabelEn,
    hrvNoteVi,
    hrvNoteEn,
    rhythmRegularityPct,
    rhythmLabelVi,
    rhythmLabelEn,
    ibisMs,
    personalBaselineBpm,
    personalBaselinePositionPct,
    deltaFromBaselineBpm,
    recommendedDurationMin,
    targetBpmDrop,
    actions,
  };
}

/**
 * Computes average pre- vs post-Sanctuary physiological shift when both exist.
 */
export function computeSessionImpactSummary(
  history: ReadonlyArray<BioPulseRecord>
): SessionImpactSummary | null {
  const pre = history.filter((item) => item.context === 'before-sanctuary');
  const post = history.filter((item) => item.context === 'after-sanctuary');
  if (pre.length === 0 || post.length === 0) return null;

  const preAvgBpm = Math.round(pre.reduce((a, b) => a + b.bpm, 0) / pre.length);
  const postAvgBpm = Math.round(post.reduce((a, b) => a + b.bpm, 0) / post.length);
  const preAvgCalm = Math.round(pre.reduce((a, b) => a + b.calmScore, 0) / pre.length);
  const postAvgCalm = Math.round(post.reduce((a, b) => a + b.calmScore, 0) / post.length);

  return {
    preAvgBpm,
    postAvgBpm,
    deltaBpm: postAvgBpm - preAvgBpm,
    preAvgCalm,
    postAvgCalm,
    deltaCalm: postAvgCalm - preAvgCalm,
    preCount: pre.length,
    postCount: post.length,
  };
}

/**
 * Formats a clean shareable / journal-ready plain text summary of a reading.
 */
export function formatPulseSummaryText(
  record: BioPulseRecord,
  insights: PulseResultInsights,
  lang: 'vi' | 'en'
): string {
  const isVi = lang === 'vi';
  const dateStr = new Date(record.createdAt).toLocaleString(isVi ? 'vi-VN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const ctx =
    record.context === 'before-sanctuary'
      ? isVi ? 'Trước thiền' : 'Pre-Session'
      : record.context === 'after-sanctuary'
        ? isVi ? 'Sau thiền' : 'Post-Session'
        : isVi ? 'Chuẩn sáng' : 'Baseline';
  const unc = record.uncertaintyBpm ? ` ±${record.uncertaintyBpm}` : '';
  const rmssd = record.rmssdMs !== null ? `${record.rmssdMs} ms` : '—';
  const reg = insights.rhythmRegularityPct !== null ? `${insights.rhythmRegularityPct}%` : '—';
  return isVi
    ? [
        `Báo Cáo Nhịp Tim & Tĩnh Tại (${dateStr})`,
        `• Bối cảnh: ${ctx}`,
        `• Nhịp tim: ${record.bpm}${unc} BPM (${insights.zoneLabelVi})`,
        `• HRV (RMSSD): ${rmssd} · ${insights.hrvLabelVi}`,
        `• Độ đều nhịp: ${reg} · Chỉ số tĩnh tại: ${record.calmScore}/100`,
        `• Độ tin cậy: Hạng ${insights.grade} (${record.qualityPct}%)`,
        `• Gợi ý: ${insights.actions[0].titleVi} — ${insights.actions[0].detailVi}`,
        `Lưu ý: Dữ liệu thư giãn quang học trên thiết bị, không thay thế chẩn đoán y khoa.`,
      ].join('\n')
    : [
        `Optical Pulse & Calm Report (${dateStr})`,
        `• Context: ${ctx}`,
        `• Heart Rate: ${record.bpm}${unc} BPM (${insights.zoneLabelEn})`,
        `• HRV (RMSSD): ${rmssd} · ${insights.hrvLabelEn}`,
        `• Regularity: ${reg} · Calm Index: ${record.calmScore}/100`,
        `• Confidence: Grade ${insights.grade} (${record.qualityPct}%)`,
        `• Suggestion: ${insights.actions[0].titleEn} — ${insights.actions[0].detailEn}`,
        `Note: On-device wellness reflection only, not medical diagnosis.`,
      ].join('\n');
}

export function loadBioPulseLogs(userId?: string | null): BioPulseRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 40);
  } catch {
    return [];
  }
}

export function saveBioPulseLogs(logs: BioPulseRecord[], userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${userId || 'guest'}`,
      JSON.stringify(logs.slice(0, 40))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function saveSanctuaryHandoff(preset: {
  mode: SanctuaryMode;
  element: FiveElement;
  bpm: number;
  calmScore: number | null;
}): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      HANDOFF_STORAGE_KEY,
      JSON.stringify({ ...preset, savedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

export function consumeSanctuaryHandoff(): {
  mode: SanctuaryMode;
  element: FiveElement;
  bpm: number;
  calmScore: number | null;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > 15 * 60 * 1000) {
      return null;
    }
    return {
      mode: parsed.mode,
      element: parsed.element,
      bpm: Number(parsed.bpm),
      calmScore: typeof parsed.calmScore === 'number' ? parsed.calmScore : null,
    };
  } catch {
    return null;
  }
}
