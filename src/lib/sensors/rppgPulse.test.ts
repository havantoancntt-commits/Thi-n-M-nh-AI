import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeRppgSamples,
  bandpassFilterPulse,
  buildPulseResultInsights,
  computePulseComparison,
  computeSessionImpactSummary,
  detectPulsePeaks,
  detectPulsePeaksSubsample,
  detrendPulseSignal,
  estimateSampleFps,
  estimateSpectralBpm,
  extractActiveContactSegment,
  extractCleanIbisFromTimestamps,
  formatPulseSummaryText,
  isFingertipCovered,
  isSampleFrameClipped,
  recommendSanctuaryFromPulse,
  type BioPulseRecord,
  type RppgSample,
} from './rppgPulse';

function synthesizePulseWave(opts: {
  bpm: number;
  fps: number;
  durationSec: number;
  amplitude?: number;
  dicroticRatio?: number;
  wander?: number;
  noise?: number;
  baseRed?: number;
  baseGreen?: number;
  baseBlue?: number;
  uniformity?: number;
  startMs?: number;
}): RppgSample[] {
  const {
    bpm,
    fps,
    durationSec,
    amplitude = 4.2,
    dicroticRatio = 0,
    wander = 1.1,
    noise = 0,
    baseRed = 192,
    baseGreen = 58,
    baseBlue = 44,
    uniformity = 0.94,
    startMs = 0,
  } = opts;
  const freq = bpm / 60;
  const total = Math.round(fps * durationSec);
  const samples: RppgSample[] = [];
  for (let i = 0; i < total; i += 1) {
    const tMs = startMs + (i * 1000) / fps;
    const tSec = (i / fps);
    const phase = 2 * Math.PI * (freq * tSec + 0.015 * Math.sin(2 * Math.PI * 0.2 * tSec));
    const systolic = Math.pow(Math.max(0, Math.sin(phase)), 3);
    const dicrotic = dicroticRatio > 0 ? Math.pow(Math.max(0, Math.sin(phase - 1.55)), 4) * dicroticRatio : 0;
    const deterministicNoise = noise > 0 ? Math.sin(i * 12.9898) * noise : 0;
    const pulse = (systolic + dicrotic) * amplitude;
    const drift = Math.sin(tSec * 0.25) * wander;
    samples.push({
      tMs,
      red: baseRed + pulse + drift + deterministicNoise,
      green: baseGreen + pulse * 0.14 + drift * 0.3,
      blue: baseBlue + drift * 0.15,
      uniformity,
    });
  }
  return samples;
}

test('isFingertipCovered detects warm blood-saturated frames and rejects dark or neutral scenes', () => {
  assert.equal(isFingertipCovered(195, 62, 48), true);
  assert.equal(isFingertipCovered(140, 80, 70), true);
  assert.equal(isFingertipCovered(40, 10, 10), false);
  assert.equal(isFingertipCovered(160, 160, 160), false);
  assert.equal(isFingertipCovered(90, 130, 150), false);
});

test('isSampleFrameClipped flags glare/blown-out frames accurately', () => {
  assert.equal(isSampleFrameClipped(254, 230, 200), true);
  assert.equal(isSampleFrameClipped(220, 68, 45), false);
});

test('estimateSampleFps identifies 15, 30, and 60 FPS streams accurately', () => {
  const s15 = Array.from({ length: 30 }, (_, i) => ({ tMs: i * (1000 / 15) }));
  const s30 = Array.from({ length: 30 }, (_, i) => ({ tMs: i * (1000 / 30) }));
  const s60 = Array.from({ length: 30 }, (_, i) => ({ tMs: i * (1000 / 60) }));
  assert.ok(Math.abs(estimateSampleFps(s15) - 15) < 0.8);
  assert.ok(Math.abs(estimateSampleFps(s30) - 30) < 0.8);
  assert.ok(Math.abs(estimateSampleFps(s60) - 60) < 0.8);
});

test('extractActiveContactSegment isolates fresh segment after fingertip lift and re-place', () => {
  const old = synthesizePulseWave({ bpm: 90, fps: 30, durationSec: 5, startMs: 0 });
  const gap: RppgSample[] = Array.from({ length: 8 }, (_, i) => ({
    tMs: 5000 + i * 33,
    red: 120,
    green: 125,
    blue: 130,
  }));
  const fresh = synthesizePulseWave({ bpm: 66, fps: 30, durationSec: 6, startMs: 5300 });
  const seg = extractActiveContactSegment([...old, ...gap, ...fresh]);
  assert.ok(seg[0].tMs >= 5200, `expected fresh segment after gap, got start ${seg[0].tMs}`);
  assert.equal(seg.length, fresh.length);
});

test('detrendPulseSignal removes linear DC drift while preserving oscillations', () => {
  const signal = Array.from({ length: 60 }, (_, i) => 180 + i * 0.6 + Math.sin(i * 0.45) * 3);
  const out = detrendPulseSignal(signal, 15);
  assert.equal(out.length, signal.length);
  const mean = out.slice(10, 50).reduce((a, b) => a + b, 0) / 40;
  assert.ok(Math.abs(mean) < 0.8);
});

test('bandpassFilterPulse removes slow drift and high-frequency flicker at 60 FPS', () => {
  const fps = 60;
  const values = Array.from({ length: 360 }, (_, i) => {
    const t = i / fps;
    return 190 + t * 1.4 + Math.sin(2 * Math.PI * 1.2 * t) * 3.0 + Math.sin(2 * Math.PI * 18 * t) * 1.2;
  });
  const filtered = bandpassFilterPulse(values, fps);
  const mid = filtered.slice(60, 300);
  const mean = mid.reduce((a, b) => a + b, 0) / mid.length;
  assert.ok(Math.abs(mean) < 0.4, `expected near-zero mean, got ${mean}`);
  // Peak-to-peak amplitude of 1.2Hz sine wave should stay clear while 18Hz jitter is suppressed
  const std = Math.sqrt(mid.reduce((a, b) => a + b * b, 0) / mid.length);
  assert.ok(std > 1.2 && std < 2.6, `expected clean pulse std, got ${std}`);
});

test('detectPulsePeaksSubsample interpolates peak timestamps between discrete 30 FPS frames', () => {
  // True peak at t = 1016.5ms (halfway between frame 1000ms and 1033ms)
  const trueCenter = 1016.5;
  const samples = Array.from({ length: 60 }, (_, i) => {
    const tMs = i * (1000 / 30);
    return { tMs, value: Math.exp(-Math.pow((tMs - trueCenter) / 80, 2)) * 2 };
  });
  const { timestampsMs } = detectPulsePeaksSubsample(samples, 350);
  assert.equal(timestampsMs.length, 1);
  assert.ok(
    Math.abs(timestampsMs[0] - trueCenter) < 6,
    `expected sub-sample peak near ${trueCenter}ms, got ${timestampsMs[0]}ms`
  );
});

test('estimateSpectralBpm finds exact dominant heartbeat frequency under noise', () => {
  const wave = synthesizePulseWave({ bpm: 78, fps: 30, durationSec: 12, noise: 0.7 });
  const values = bandpassFilterPulse(wave.map((s) => s.red - s.green * 0.16), 30);
  const est = estimateSpectralBpm(values, wave.map((s) => s.tMs));
  assert.ok(est.bpm !== null && Math.abs(est.bpm - 78) <= 2, `expected ~78 BPM, got ${est.bpm}`);
  assert.ok(est.snrRatio >= 3.5, `expected strong spectral SNR, got ${est.snrRatio}`);
});

test('analyzeRppgSamples recovers ~72 BPM and triggers autoLockReady on clean 30 FPS & 60 FPS signals', () => {
  for (const fps of [30, 60]) {
    const samples = synthesizePulseWave({ bpm: 72, fps, durationSec: 12.5, amplitude: 4.5 });
    const res = analyzeRppgSamples(samples);
    assert.equal(res.state, 'excellent', `fps=${fps} state=${res.state}`);
    assert.ok(res.bpm !== null && Math.abs(res.bpm - 72) <= 2, `fps=${fps} expected ~72 BPM, got ${res.bpm}`);
    assert.equal(res.autoLockReady, true, `fps=${fps} expected autoLockReady=true (conf=${res.bpmConfidencePct}, unc=${res.bpmUncertainty}, dur=${res.effectiveDurationSec})`);
    assert.equal(res.contactIssue, 'none');
    assert.ok(res.bpmUncertainty !== null && res.bpmUncertainty <= 3);
    assert.ok(res.autoLockProgressPct >= 90);
    assert.ok(res.perfusionIndexPct > 0.5);
  }
});

test('analyzeRppgSamples resists dicrotic-notch double counting (68 BPM with secondary peak)', () => {
  const samples = synthesizePulseWave({
    bpm: 68,
    fps: 30,
    durationSec: 13,
    amplitude: 4.5,
    dicroticRatio: 0.58,
  });
  const res = analyzeRppgSamples(samples);
  assert.ok(res.bpm !== null && res.bpm >= 63 && res.bpm <= 73, `expected ~68 BPM without double-counting, got ${res.bpm}`);
});

test('analyzeRppgSamples reports actionable contact issues honestly', () => {
  // Uncovered neutral scene
  const neutral: RppgSample[] = Array.from({ length: 120 }, (_, i) => ({
    tMs: i * 33,
    red: 120,
    green: 125,
    blue: 130,
  }));
  assert.equal(analyzeRppgSamples(neutral).contactIssue, 'no-finger');

  // Too dark fingertip
  const dark: RppgSample[] = Array.from({ length: 120 }, (_, i) => ({
    tMs: i * 33,
    red: 42,
    green: 16,
    blue: 14,
  }));
  assert.equal(analyzeRppgSamples(dark).contactIssue, 'too-dark');

  // Overexposed glare
  const bright: RppgSample[] = Array.from({ length: 160 }, (_, i) => ({
    tMs: i * 33,
    red: 255,
    green: 225,
    blue: 190,
  }));
  const brightRes = analyzeRppgSamples(bright);
  assert.equal(brightRes.autoLockReady, false);

  // Partial cover (low spatial uniformity)
  const partial = synthesizePulseWave({ bpm: 72, fps: 30, durationSec: 8, uniformity: 0.35 });
  assert.equal(analyzeRppgSamples(partial).contactIssue, 'partial-cover');

  // Pressing too hard (flat bloodless signal)
  const flat = synthesizePulseWave({ bpm: 72, fps: 30, durationSec: 8, amplitude: 0.02, wander: 0.01 });
  assert.equal(analyzeRppgSamples(flat).contactIssue, 'pressing-too-hard');
});

test('computePulseComparison matches post-session against latest pre-session reading', () => {
  const history: BioPulseRecord[] = [
    {
      id: 'b1',
      createdAt: '2026-12-31T03:00:00Z',
      bpm: 80,
      rmssdMs: 32,
      calmScore: 55,
      qualityPct: 90,
      durationSec: 11,
      context: 'before-sanctuary',
    },
    {
      id: 'b0',
      createdAt: '2026-12-30T03:00:00Z',
      bpm: 74,
      rmssdMs: 40,
      calmScore: 68,
      qualityPct: 88,
      durationSec: 11,
      context: 'baseline',
    },
  ];
  const cmp = computePulseComparison(
    { bpm: 71, calmScore: 72, rmssdMs: 44, context: 'after-sanctuary' },
    history
  );
  assert.ok(cmp !== null);
  assert.equal(cmp.deltaBpm, -9);
  assert.equal(cmp.deltaCalm, 17);
  assert.equal(cmp.deltaRmssdMs, 12);
});

test('recommendSanctuaryFromPulse maps elevated BPM to 4-7-8 sleep/down-regulation and calm BPM to focus', () => {
  const fast = recommendSanctuaryFromPulse(94, 38);
  assert.equal(fast.mode, 'sleep');
  assert.equal(fast.elementHint, 'Thủy');

  const calm = recommendSanctuaryFromPulse(62, 85);
  assert.equal(calm.mode, 'focus');
  assert.equal(calm.elementHint, 'Kim');
});

test('detectPulsePeaks enforces minimum inter-beat refractory gap', () => {
  const samples = Array.from({ length: 40 }, (_, i) => ({
    tMs: i * 50,
    value: i === 5 || i === 8 || i === 20 || i === 32 ? 2 : 0,
  }));
  const peaks = detectPulsePeaks(samples, 360);
  assert.ok(peaks.length <= 3);
});

test('extractCleanIbisFromTimestamps rejects artifact intervals and keeps clean rounded IBIs', () => {
  const ts = [0, 820, 1650, 1850, 2480, 3310, 4130];
  const ibis = extractCleanIbisFromTimestamps(ts);
  assert.ok(ibis.length >= 4);
  assert.ok(ibis.every((v) => v >= 780 && v <= 860), `unexpected IBIs: ${ibis.join(',')}`);
});

test('buildPulseResultInsights computes grade, zone, HRV balance, baseline delta, and 3 actions', () => {
  const history: BioPulseRecord[] = [
    { id: 'h1', createdAt: '2026-12-30T08:00:00Z', bpm: 78, rmssdMs: 34, calmScore: 60, qualityPct: 88, durationSec: 12, context: 'before-sanctuary' },
    { id: 'h2', createdAt: '2026-12-30T09:00:00Z', bpm: 74, rmssdMs: 42, calmScore: 68, qualityPct: 90, durationSec: 12, context: 'after-sanctuary' },
  ];
  const insights = buildPulseResultInsights(
    {
      bpm: 66,
      rmssdMs: 56,
      calmScore: 84,
      qualityPct: 92,
      durationSec: 11,
      context: 'after-sanctuary',
      uncertaintyBpm: 2,
      spectralSnr: 5.4,
      ibisMs: [905, 912, 898, 920, 902, 910],
    },
    history,
    'Mộc'
  );
  assert.equal(insights.grade, 'A+');
  assert.equal(insights.zone, 'calm-balanced');
  assert.equal(insights.hrvResilience, 'high');
  assert.equal(insights.personalBaselineBpm, 76);
  assert.equal(insights.deltaFromBaselineBpm, -10);
  assert.ok(insights.rhythmRegularityPct !== null && insights.rhythmRegularityPct >= 88);
  assert.equal(insights.actions.length, 3);
  assert.ok(insights.actions[1].titleVi.includes('Mộc'));
});

test('computeSessionImpactSummary averages pre vs post Sanctuary shifts honestly', () => {
  const history: BioPulseRecord[] = [
    { id: '1', createdAt: '2026-12-31T01:00:00Z', bpm: 84, rmssdMs: 28, calmScore: 48, qualityPct: 88, durationSec: 11, context: 'before-sanctuary' },
    { id: '2', createdAt: '2026-12-31T01:20:00Z', bpm: 72, rmssdMs: 44, calmScore: 72, qualityPct: 90, durationSec: 11, context: 'after-sanctuary' },
    { id: '3', createdAt: '2026-12-31T02:00:00Z', bpm: 80, rmssdMs: 32, calmScore: 54, qualityPct: 85, durationSec: 11, context: 'before-sanctuary' },
    { id: '4', createdAt: '2026-12-31T02:20:00Z', bpm: 70, rmssdMs: 48, calmScore: 76, qualityPct: 92, durationSec: 11, context: 'after-sanctuary' },
  ];
  const summary = computeSessionImpactSummary(history);
  assert.ok(summary !== null);
  assert.equal(summary.preAvgBpm, 82);
  assert.equal(summary.postAvgBpm, 71);
  assert.equal(summary.deltaBpm, -11);
  assert.equal(summary.deltaCalm, 23);
  assert.equal(summary.preCount, 2);
  assert.equal(summary.postCount, 2);
});

test('formatPulseSummaryText emits clean bilingual wellness report with disclaimer', () => {
  const rec: BioPulseRecord = {
    id: 'r1',
    createdAt: '2026-12-31T04:00:00Z',
    bpm: 68,
    rmssdMs: 46,
    calmScore: 78,
    qualityPct: 91,
    durationSec: 12,
    context: 'baseline',
    uncertaintyBpm: 2,
    ibisMs: [880, 885, 875, 890],
  };
  const insights = buildPulseResultInsights(rec, [], 'Thủy');
  const vi = formatPulseSummaryText(rec, insights, 'vi');
  const en = formatPulseSummaryText(rec, insights, 'en');
  assert.ok(vi.includes('68 ±2 BPM') && vi.includes('không thay thế chẩn đoán y khoa'));
  assert.ok(en.includes('68 ±2 BPM') && en.includes('not medical diagnosis'));
});

