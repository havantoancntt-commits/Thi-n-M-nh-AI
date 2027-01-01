import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ICHING_ELEMENT_VOICES,
  buildCoinTossTimings,
  resolveElementVoice,
  resolveHexagramLineTone,
  resolveRevealChordHz,
} from './ichingAudioMath.ts';

test('resolveElementVoice covers all Five Elements with warm A=432Hz tuning', () => {
  for (const el of ['Kim', 'Mộc', 'Thủy', 'Hỏa', 'Thổ'] as const) {
    const v = resolveElementVoice(el);
    assert.equal(v.element, el);
    assert.equal(v.scaleRatios.length, 6);
    assert.ok(v.rootHz >= 100 && v.rootHz <= 200);
    assert.ok(v.gongHz >= 65 && v.gongHz <= 120);
  }
  assert.equal(resolveElementVoice('unknown').element, ICHING_ELEMENT_VOICES.Thổ.element);
});

test('resolveHexagramLineTone ascends across 6 lines and adds mystic halo on moving lines (6/9)', () => {
  const l1 = resolveHexagramLineTone(7, 0, 'Thủy');
  const l6 = resolveHexagramLineTone(7, 5, 'Thủy');
  assert.equal(l1.isMoving, false);
  assert.equal(l1.haloFreqHz, null);
  assert.ok(l6.freqHz > l1.freqHz);
  assert.ok(l1.pan < 0 && l6.pan > 0);

  const movingYang = resolveHexagramLineTone(9, 2, 'Kim');
  assert.equal(movingYang.isMoving, true);
  assert.equal(movingYang.isYang, true);
  assert.ok(movingYang.haloFreqHz !== null && movingYang.haloFreqHz > movingYang.freqHz);
  assert.ok(movingYang.durationSec > l1.durationSec);

  const movingYin = resolveHexagramLineTone(6, 4, 'Hỏa');
  assert.equal(movingYin.isMoving, true);
  assert.equal(movingYin.isYang, false);
  assert.ok(movingYin.haloFreqHz !== null);
});

test('buildCoinTossTimings produces 3 stereo-spread bronze coin impacts with softer bounces', () => {
  const ev = buildCoinTossTimings(2);
  assert.equal(ev.length, 6);
  const primaries = ev.filter((e) => !e.isBounce);
  const bounces = ev.filter((e) => e.isBounce);
  assert.equal(primaries.length, 3);
  assert.equal(bounces.length, 3);
  assert.ok(primaries.some((p) => p.pan < -0.2));
  assert.ok(primaries.some((p) => p.pan > 0.2));
  assert.ok(Math.max(...bounces.map((b) => b.gain)) < Math.min(...primaries.map((p) => p.gain)));
  for (let i = 1; i < ev.length; i += 1) {
    assert.ok(ev[i].delayMs >= ev[i - 1].delayMs);
  }
});

test('resolveRevealChordHz creates deep gong and adds transformation bridge harmonic when moving lines exist', () => {
  const calm = resolveRevealChordHz({
    element: 'Thủy',
    hasMovingLines: false,
    hexagramNumber: 29,
  });
  const moving = resolveRevealChordHz({
    element: 'Thủy',
    secondaryElement: 'Hỏa',
    hasMovingLines: true,
    hexagramNumber: 63,
  });
  assert.equal(calm.gongHz, 72);
  assert.equal(calm.bowlFreqsHz.length, 3);
  assert.equal(moving.bowlFreqsHz.length, 4);
  assert.ok(moving.tailSec > calm.tailSec);
  assert.ok(moving.shimmerFreqsHz.every((hz) => hz <= 1420));
});
