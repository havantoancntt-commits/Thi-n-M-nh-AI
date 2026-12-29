import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalPhysiognomyAnalysis,
  classifyNguHinh,
  extractMetricsFromPixels,
  LOCAL_PHYSIOGNOMY_MODEL,
} from './localPhysiognomyEngine';

function createSyntheticPortrait(
  width: number,
  height: number,
  faceWidthFrac: number,
  jawScale = 0.85
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  const cx = width / 2;
  const cy = height * 0.48;
  const ry = height * 0.34;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const ny = (y - cy) / ry;
      const localHalfW = (width * faceWidthFrac) * 0.5 * (ny > 0 ? 1 - (1 - jawScale) * ny : 1);
      const nx = Math.abs(x - cx) / Math.max(1, localHalfW);
      const inside = nx * nx + ny * ny <= 1.0 && ny >= -1.0 && ny <= 1.0;
      if (inside) {
        // Warm skin tone with horizontal feature bands for brow & nose base
        const isBrow = Math.abs(ny - -0.35) < 0.05;
        const isNose = Math.abs(ny - 0.32) < 0.04;
        const shade = isBrow ? -55 : isNose ? -35 : 0;
        data[i] = Math.max(0, 215 + shade);
        data[i + 1] = Math.max(0, 168 + shade);
        data[i + 2] = Math.max(0, 134 + shade);
      } else {
        data[i] = 28;
        data[i + 1] = 38;
        data[i + 2] = 60;
      }
      data[i + 3] = 255;
    }
  }
  return data;
}

test('classifyNguHinh maps real geometric ratios deterministically', () => {
  assert.equal(classifyNguHinh(0.84, 0.92).primaryElement, 'Thổ');
  assert.equal(classifyNguHinh(0.76, 0.72).primaryElement, 'Hỏa');
  assert.equal(classifyNguHinh(0.88, 0.82).primaryElement, 'Thủy');
  assert.equal(classifyNguHinh(0.68, 0.83).primaryElement, 'Mộc');
  assert.equal(classifyNguHinh(0.77, 0.84).primaryElement, 'Kim');
});

test('extractMetricsFromPixels isolates portrait face, computes symmetry, ratios, and overlay lines', () => {
  const buf = createSyntheticPortrait(120, 160, 0.56, 0.82);
  const metrics = extractMetricsFromPixels(buf, 120, 160);
  assert.equal(metrics.faceDetected, true);
  assert.ok(metrics.bilateralSymmetry >= 85, `expected high symmetry, got ${metrics.bilateralSymmetry}`);
  assert.ok(metrics.aspectRatio > 0.58 && metrics.aspectRatio < 0.95);
  assert.ok(metrics.upperPct + metrics.middlePct + metrics.lowerPct === 100);
  assert.ok(
    metrics.overlayLines.hairlineY < metrics.overlayLines.browY &&
      metrics.overlayLines.browY < metrics.overlayLines.noseTipY &&
      metrics.overlayLines.noseTipY < metrics.overlayLines.chinY
  );
});

test('extractMetricsFromPixels reports faceDetected=false on empty dark frame', () => {
  const dark = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < dark.length; i += 4) {
    dark[i] = 15;
    dark[i + 1] = 20;
    dark[i + 2] = 35;
    dark[i + 3] = 255;
  }
  const metrics = extractMetricsFromPixels(dark, 64, 64);
  assert.equal(metrics.faceDetected, false);
});

test('buildLocalPhysiognomyAnalysis flags missing side angles honestly and cross-checks Bát Tự', () => {
  const buf = createSyntheticPortrait(120, 160, 0.56, 0.82);
  const metrics = extractMetricsFromPixels(buf, 120, 160);

  const frontOnly = buildLocalPhysiognomyAnalysis({
    language: 'vi',
    metrics,
    anglesReceived: ['front'],
    birthContext: { dayMasterElement: 'Mộc', weakestElement: 'Kim', tuViMenhStars: 'Thiên Cơ', lifePath: 7 },
    elapsedMs: 195,
  });

  assert.equal(frontOnly.analysis.modelVersion, LOCAL_PHYSIOGNOMY_MODEL);
  assert.equal(frontOnly.analysis.tamDinh.length, 3);
  assert.equal(frontOnly.analysis.nguQuan.length, 5);
  assert.equal(frontOnly.analysis.twelvePalaces.length, 12);
  assert.equal(frontOnly.analysis.nguQuan[0].status, 'UNOBSERVABLE');
  assert.equal(frontOnly.analysis.tuongMenhCrossCheck.hasBirthContext, true);
  assert.ok(frontOnly.analysis.tuongMenhCrossCheck.synthesis.includes('Thiên Cơ'));

  const allThree = buildLocalPhysiognomyAnalysis({
    language: 'vi',
    metrics,
    anglesReceived: ['front', 'left45', 'right45'],
    elapsedMs: 220,
  });
  assert.equal(allThree.analysis.nguQuan[0].status, 'OBSERVED');
  assert.equal(allThree.analysis.twelvePalaces[11].status, 'OBSERVED');
});
