import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyColorElement,
  evaluatePaletteHarmony,
  extractDominantPalette,
  rgbToHex,
  rgbToHsl,
} from './elementColorimetry';

test('rgbToHex and rgbToHsl convert primary and neutral tones accurately', () => {
  assert.equal(rgbToHex({ r: 212, g: 175, b: 55 }), '#D4AF37');
  const red = rgbToHsl({ r: 220, g: 38, b: 38 });
  assert.equal(red.h, 0);
  assert.ok(red.s > 60);
});

test('classifyColorElement maps classic Five-Element palettes cleanly', () => {
  assert.equal(classifyColorElement(rgbToHsl({ r: 240, g: 242, b: 245 })).element, 'Kim');
  assert.equal(classifyColorElement(rgbToHsl({ r: 30, g: 150, b: 95 })).element, 'Mộc');
  assert.equal(classifyColorElement(rgbToHsl({ r: 20, g: 90, b: 190 })).element, 'Thủy');
  assert.equal(classifyColorElement(rgbToHsl({ r: 220, g: 50, b: 40 })).element, 'Hỏa');
  assert.equal(classifyColorElement(rgbToHsl({ r: 212, g: 175, b: 55 })).element, 'Thổ');
  assert.equal(classifyColorElement(rgbToHsl({ r: 16, g: 18, b: 22 })).element, 'Thủy');
});

test('extractDominantPalette recovers 3 distinct dominant colors deterministically', () => {
  const w = 60;
  const h = 60;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if (x < 30) {
        buf[idx] = 20; buf[idx + 1] = 95; buf[idx + 2] = 190; buf[idx + 3] = 255; // Thủy
      } else if (y < 36) {
        buf[idx] = 212; buf[idx + 1] = 175; buf[idx + 2] = 55; buf[idx + 3] = 255; // Thổ
      } else {
        buf[idx] = 238; buf[idx + 1] = 240; buf[idx + 2] = 244; buf[idx + 3] = 255; // Kim
      }
    }
  }
  const palette = extractDominantPalette(buf, w, h, 3);
  assert.equal(palette.length, 3);
  const elements = new Set(palette.map((s) => s.element));
  assert.ok(elements.has('Thủy'));
  assert.ok(elements.has('Thổ'));
  assert.ok(elements.has('Kim'));
  const totalPct = palette.reduce((a, b) => a + b.ratioPct, 0);
  assert.ok(totalPct >= 98 && totalPct <= 102);
});

test('evaluatePaletteHarmony scores aligned palettes higher than clashing ones and proposes a bridge accent', () => {
  const waterSwatches = [
    {
      hex: '#145FBE',
      rgb: { r: 20, g: 95, b: 190 },
      hsl: { h: 214, s: 81, l: 41 },
      ratioPct: 100,
      element: 'Thủy' as const,
      elementEn: 'Water',
      toneLabelVi: 'Xanh dương',
      toneLabelEn: 'Ocean',
    },
  ];
  const aligned = evaluatePaletteHarmony({ swatches: waterSwatches, favorableElements: ['Thủy'] });
  const clashing = evaluatePaletteHarmony({ swatches: waterSwatches, favorableElements: ['Hỏa'] });
  assert.ok(aligned.harmonyScore > clashing.harmonyScore);
  // Thông quan bridge between Thủy and Hỏa is Mộc!
  assert.equal(clashing.accentRecommendation.element, 'Mộc');
});
