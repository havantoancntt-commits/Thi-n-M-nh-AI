import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WARM_BOWL_PARTIALS,
  computeReverbDecayEnvelope,
  makeSeamlessLoop,
  resolveWarmBowlFrequency,
  softClipSample,
} from './sanctuaryDsp.ts';

test('resolveWarmBowlFrequency keeps every scale degree in deep warm chest register', () => {
  assert.ok(resolveWarmBowlFrequency(256, 1) >= 108 && resolveWarmBowlFrequency(256, 1) <= 360);
  assert.ok(resolveWarmBowlFrequency(384, 1.875) <= 360); // Fire high interval folded down warmly
  assert.ok(resolveWarmBowlFrequency(108, 1) >= 108);
  assert.equal(resolveWarmBowlFrequency(NaN), 216);
});

test('WARM_BOWL_PARTIALS includes sub-octave body and excludes shrill high overtones', () => {
  assert.equal(WARM_BOWL_PARTIALS[0].ratio, 0.5);
  assert.ok(WARM_BOWL_PARTIALS.every((p) => p.ratio <= 3.0));
  assert.ok(WARM_BOWL_PARTIALS[1].decaySec >= 8);
});

test('makeSeamlessLoop guarantees smooth loop seam and bounded peak headroom', () => {
  const raw = new Float32Array(1000);
  for (let i = 0; i < raw.length; i += 1) {
    raw[i] = Math.sin(i * 0.05) * 0.95;
  }
  const looped = makeSeamlessLoop(raw, 128);
  const seamJump = Math.abs(looped[looped.length - 1] - looped[0]);
  assert.ok(seamJump < 0.05, `Seam jump too large: ${seamJump}`);
  let peak = 0;
  for (const v of looped) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak <= 0.85, `Expected safe peak headroom <=0.85, got ${peak}`);
});

test('computeReverbDecayEnvelope starts smoothly and decays strictly to zero', () => {
  const start = computeReverbDecayEnvelope(0, 48000);
  const peak = computeReverbDecayEnvelope(1200, 48000);
  const end = computeReverbDecayEnvelope(47999, 48000);
  assert.equal(start, 0);
  assert.ok(peak > 0.7);
  assert.equal(end, 0);
});

test('softClipSample prevents digital clipping above ±1', () => {
  assert.ok(Math.abs(softClipSample(5)) < 1);
  assert.ok(Math.abs(softClipSample(-5)) < 1);
  assert.equal(softClipSample(0), 0);
});

import {
  computeAmbientEventIntervalMs,
  computeGentleEndFade,
  computeWaveLfoLevel,
} from './sanctuaryDsp.ts';

test('computeWaveLfoLevel and computeAmbientEventIntervalMs stay bounded and smooth', () => {
  assert.equal(computeWaveLfoLevel(0, 0.2, 1.0), 0.2);
  assert.equal(computeWaveLfoLevel(Math.PI, 0.2, 1.0), 1.0);
  const dense = computeAmbientEventIntervalMs(0.95, 250, 2000);
  const sparse = computeAmbientEventIntervalMs(0.15, 250, 2000);
  assert.ok(dense < sparse);
  assert.ok(dense >= 250 && sparse <= 2000);
});

test('computeGentleEndFade smoothly tapers audio during the final seconds', () => {
  assert.equal(computeGentleEndFade(12, 6), 1);
  const mid = computeGentleEndFade(3, 6);
  assert.ok(mid > 0.4 && mid < 0.6);
  assert.equal(computeGentleEndFade(0, 6), 0);
  assert.equal(computeGentleEndFade(-2, 6), 0);
});

