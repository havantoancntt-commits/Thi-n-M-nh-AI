import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANGLE_SPECS,
  analyzeFramePixels,
  computeTamDinhRatios,
  estimateBase64Bytes,
  getNextMissingAngle,
  isAllowedImageMime,
  isSkinTonePixel,
} from './faceGuide';

function createBuffer(width: number, height: number, fill: [number, number, number]): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = fill[0];
    buf[i * 4 + 1] = fill[1];
    buf[i * 4 + 2] = fill[2];
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

test('ANGLE_SPECS covers all 3 guided physiognomy angles', () => {
  assert.deepEqual(
    ANGLE_SPECS.map((s) => s.id),
    ['front', 'left45', 'right45']
  );
  assert.equal(ANGLE_SPECS[0].optional, false);
  assert.equal(ANGLE_SPECS[1].optional, true);
  assert.equal(ANGLE_SPECS[2].optional, true);
});

test('analyzeFramePixels flags dark frames immediately', () => {
  const buf = createBuffer(80, 80, [18, 18, 22]);
  const r = analyzeFramePixels(buf, 80, 80, 'front');
  assert.equal(r.lightStatus, 'dark');
  assert.equal(r.readyForAutoCapture, false);
  assert.ok(r.guidanceVi.includes('Thiếu sáng'));
});

test('analyzeFramePixels flags overexposed frames', () => {
  const buf = createBuffer(80, 80, [245, 245, 245]);
  const r = analyzeFramePixels(buf, 80, 80, 'front');
  assert.equal(r.lightStatus, 'bright');
  assert.equal(r.readyForAutoCapture, false);
  assert.ok(r.guidanceVi.includes('Ánh sáng gắt'));
});

test('analyzeFramePixels detects well-lit centered sharp portrait ready for auto-capture', () => {
  // Neutral dark-grey background with a crisp skin-toned textured oval in center
  const w = 100;
  const h = 100;
  const buf = createBuffer(w, h, [85, 88, 95]);
  for (let y = 20; y < 78; y++) {
    for (let x = 28; x < 72; x++) {
      const idx = (y * w + x) * 4;
      // Add high-contrast facial feature texture (eyes/brows/mouth stripes) so Laplacian sharpness is high
      const featureEdge = (y === 36 || y === 58 || (x >= 38 && x <= 44 && y >= 40 && y <= 43)) ? -95 : 0;
      const checker = ((x + y) % 2 === 0 ? 12 : -12);
      buf[idx] = Math.max(0, Math.min(255, 210 + featureEdge + checker));
      buf[idx + 1] = Math.max(0, Math.min(255, 165 + featureEdge + checker));
      buf[idx + 2] = Math.max(0, Math.min(255, 138 + featureEdge + checker));
    }
  }
  const r = analyzeFramePixels(buf, w, h, 'front', {
    x: 0.5,
    y: 0.48,
    width: 0.44,
    height: 0.56,
    source: 'native',
  });
  assert.equal(r.lightStatus, 'ok');
  assert.equal(r.sharpStatus, 'ok');
  assert.equal(r.framingStatus, 'ok');
  assert.equal(r.readyForAutoCapture, true);
  assert.ok(r.overallScore >= 70);
});

test('isSkinTonePixel distinguishes warm skin tones from cool backgrounds', () => {
  assert.equal(isSkinTonePixel(208, 160, 130), true);
  assert.equal(isSkinTonePixel(20, 40, 180), false);
});

test('getNextMissingAngle cycles cleanly through remaining angles', () => {
  const dummy = { angle: 'front' } as unknown as Parameters<typeof getNextMissingAngle>[0]['front'];
  assert.equal(getNextMissingAngle({ front: dummy }, 'front'), 'left45');
  assert.equal(getNextMissingAngle({ front: dummy, left45: dummy }, 'left45'), 'right45');
  assert.equal(getNextMissingAngle({ front: dummy, left45: dummy, right45: dummy }, 'right45'), null);
});

test('MIME and base64 helpers enforce strict validation', () => {
  assert.equal(isAllowedImageMime('image/jpeg'), true);
  assert.equal(isAllowedImageMime('image/png'), true);
  assert.equal(isAllowedImageMime('image/webp'), true);
  assert.equal(isAllowedImageMime('image/svg+xml'), false);
  assert.equal(isAllowedImageMime('application/pdf'), false);
  assert.equal(estimateBase64Bytes('data:image/jpeg;base64,AAAA'), 3);
  assert.equal(estimateBase64Bytes('data:image/jpeg;base64,AA=='), 1);
});

test('computeTamDinhRatios computes balanced and dominant facial zone percentages', () => {
  const balanced = computeTamDinhRatios(18, 41, 64, 87);
  assert.equal(balanced.upperPct, 33);
  assert.equal(balanced.middlePct, 33);
  assert.equal(balanced.lowerPct, 34);
  assert.equal(balanced.balanceLabelVi, 'Tỷ lệ Tam Đình cân đối');

  const upperDom = computeTamDinhRatios(10, 46, 66, 86);
  assert.ok(upperDom.upperPct > upperDom.middlePct);
  assert.equal(upperDom.upperPct + upperDom.middlePct + upperDom.lowerPct, 100);
  assert.equal(upperDom.balanceLabelVi, 'Thượng Đình chiếm ưu thế');
});
