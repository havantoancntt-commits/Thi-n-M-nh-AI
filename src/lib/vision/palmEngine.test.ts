import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePalmFramePixels,
  buildLocalPalmistryAnalysis,
  classifyHandShape,
  computeFrameMotionDelta,
  extractLuminanceBuffer,
  extractPalmMetricsFromPixels,
  LOCAL_PALM_MODEL,
  PALM_HAND_SPECS,
} from './palmEngine';

function createSyntheticPalmBuffer(width: number, height: number, widthFrac = 0.56, withCreases = true): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inPalm =
        x >= width * (0.5 - widthFrac / 2) &&
        x <= width * (0.5 + widthFrac / 2) &&
        y >= height * 0.14 &&
        y <= height * 0.88;
      if (inPalm) {
        let shade = 0;
        if (withCreases) {
          const isHeart = Math.abs(y - height * 0.42) <= 2;
          const isHead = Math.abs(y - height * 0.54) <= 2;
          const isFate = Math.abs(x - width * 0.5) <= 2 && y >= height * 0.45;
          if (isHeart || isHead || isFate) shade = -60;
        }
        data[i] = Math.max(0, 212 + shade);
        data[i + 1] = Math.max(0, 166 + shade);
        data[i + 2] = Math.max(0, 132 + shade);
      } else {
        data[i] = 20;
        data[i + 1] = 28;
        data[i + 2] = 48;
      }
      data[i + 3] = 255;
    }
  }
  return data;
}

test('PALM_HAND_SPECS covers both right and left hands', () => {
  assert.equal(PALM_HAND_SPECS.length, 2);
  assert.deepEqual(
    PALM_HAND_SPECS.map((h) => h.id),
    ['right', 'left']
  );
});

test('classifyHandShape maps palm ratios deterministically across Ngũ Hành', () => {
  assert.equal(classifyHandShape(0.90, 40).element, 'Thổ');
  assert.equal(classifyHandShape(0.64, 65).element, 'Thủy');
  assert.equal(classifyHandShape(0.64, 30).element, 'Mộc');
  assert.equal(classifyHandShape(0.72, 50).element, 'Hỏa');
  assert.equal(classifyHandShape(0.81, 45).element, 'Kim');
});

test('analyzePalmFramePixels flags empty dark frame and accepts well-lit creased palm', () => {
  const dark = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < dark.length; i += 4) {
    dark[i] = 12;
    dark[i + 1] = 16;
    dark[i + 2] = 28;
    dark[i + 3] = 255;
  }
  const qDark = analyzePalmFramePixels(dark, 64, 64);
  assert.equal(qDark.readyForAutoCapture, false);
  assert.equal(qDark.framingStatus, 'missing');

  const palm = createSyntheticPalmBuffer(120, 160, 0.56, true);
  const qPalm = analyzePalmFramePixels(palm, 120, 160);
  assert.equal(qPalm.framingStatus, 'ok');
  assert.ok(qPalm.creaseDensity > 10);
});

test('buildLocalPalmistryAnalysis generates honest 4 lines, 8 mounts, overlay paths, and cross-checks', () => {
  const palm = createSyntheticPalmBuffer(120, 160, 0.56, true);
  const metrics = extractPalmMetricsFromPixels(palm, 120, 160, 'right');
  assert.equal(metrics.handDetected, true);

  const report = buildLocalPalmistryAnalysis({
    language: 'vi',
    metrics,
    dominantHand: 'right',
    handsReceived: ['right'],
    birthContext: { dayMasterElement: 'Mộc', weakestElement: 'Kim', tuViMenhStars: 'Vũ Khúc', lifePath: 8 },
    elapsedMs: 180,
  });

  assert.equal(report.modelVersion, LOCAL_PALM_MODEL);
  assert.equal(report.majorLines.length, 4);
  assert.equal(report.mounts.length, 8);
  assert.equal(report.dualHandSynthesis.hasBothHands, false);
  assert.equal(report.palmDestinyCrossCheck.hasBirthContext, true);
  assert.ok(report.overlayPaths?.life.startsWith('M '));
  assert.ok(report.ethicsNote.includes('147/2024'));
});

test('computeFrameMotionDelta and analyzePalmFramePixels gate unsteady frames and flag glare/off-center', () => {
  const palm = createSyntheticPalmBuffer(120, 160, 0.56, true);
  const lum1 = extractLuminanceBuffer(palm, 120, 160);
  assert.equal(computeFrameMotionDelta(lum1, lum1), 0);

  const shifted = new Uint8ClampedArray(lum1.length);
  for (let i = 0; i < lum1.length; i++) shifted[i] = Math.min(255, lum1[i] + 40);
  const lum2 = Float32Array.from(shifted);
  const delta = computeFrameMotionDelta(lum1, lum2);
  assert.ok(delta > 0.1);

  const movingReport = analyzePalmFramePixels(palm, 120, 160, delta);
  assert.equal(movingReport.steadyStatus, 'moving');
  assert.equal(movingReport.readyForAutoCapture, false);
  assert.ok(movingReport.palmBox !== null);

  // Off-center palm shifted hard to left edge
  const offCenter = new Uint8ClampedArray(120 * 160 * 4);
  for (let y = 0; y < 160; y++) {
    for (let x = 0; x < 120; x++) {
      const i = (y * 120 + x) * 4;
      if (x >= 2 && x <= 44 && y >= 24 && y <= 136) {
        offCenter[i] = 212;
        offCenter[i + 1] = 166;
        offCenter[i + 2] = 132;
      } else {
        offCenter[i] = 20;
        offCenter[i + 1] = 28;
        offCenter[i + 2] = 48;
      }
      offCenter[i + 3] = 255;
    }
  }
  const qOff = analyzePalmFramePixels(offCenter, 120, 160, 0);
  assert.equal(qOff.framingStatus, 'off_center');
  assert.equal(qOff.readyForAutoCapture, false);
});

