import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertLunarToSolar,
  convertSolarToLunar,
  getDayStemBranch,
  jdFromDate,
  jdToDate,
} from './calendar';
import { calculateBatTu } from './battu';
import { calculateTuVi } from './tuvi';
import {
  HEXAGRAMS_64,
  castIChingDeterministic,
  interpretIChingLines,
} from './iching';
import { calculateNatalChart } from './astrology';
import { calculateBatTrach, calculateNumerology } from './numerology';
import type { BirthProfile } from '../types';

const sampleProfile: BirthProfile = {
  id: 't1',
  userId: 'u1',
  label: 'Test',
  fullName: 'Nguyễn Minh An',
  inputType: 'solar',
  year: 1995,
  month: 8,
  day: 16,
  hour: 9,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'TP.HCM',
  latitude: 10.7769,
  longitude: 106.7009,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-12-01T00:00:00.000Z',
};

test('Julian Day round-trips Gregorian date accurately', () => {
  const jd = jdFromDate(16, 8, 1995);
  const back = jdToDate(jd);
  assert.deepEqual(back, { day: 16, month: 8, year: 1995 });
});

test('Known solar-to-lunar conversion: 2024-02-10 is Tết 1/1/2024 Giáp Thìn', () => {
  const lunar = convertSolarToLunar(10, 2, 2024, 7);
  assert.equal(lunar.day, 1);
  assert.equal(lunar.month, 1);
  assert.equal(lunar.year, 2024);
  assert.equal(lunar.isLeap, false);
  const back = convertLunarToSolar(lunar.day, lunar.month, lunar.year, lunar.isLeap, 7);
  assert.deepEqual(back, { day: 10, month: 2, year: 2024 });
});

test('Known day stem-branch epoch: 2000-01-01 is Mậu Ngọ (stem 4, branch 6)', () => {
  const jd = jdFromDate(1, 1, 2000);
  const sb = getDayStemBranch(jd);
  assert.equal(sb.stem, 4);
  assert.equal(sb.branch, 6);
});

test('Bát Tự returns 4 pillars and balanced positive Five Elements', () => {
  const bt = calculateBatTu(sampleProfile, 2026);
  assert.equal(bt.pillars.length, 4);
  assert.equal(bt.luckPillars.length, 8);
  assert.equal(bt.epistemicClass, 'SYMBOLIC');
  const total = Object.values(bt.elementDistribution).reduce((a, b) => a + b, 0);
  assert.ok(total > 8);
});

test('Tử Vi produces 12 distinct palaces with 14 main stars placed', () => {
  const tv = calculateTuVi(sampleProfile, 2026);
  assert.equal(tv.palaces.length, 12);
  const palaceNames = new Set(tv.palaces.map((p) => p.palaceName));
  assert.equal(palaceNames.size, 12);
  const mainStars = tv.palaces.flatMap((p) =>
    p.stars.filter((s) => s.group === 'Chính tinh')
  );
  assert.equal(mainStars.length, 14);
  assert.ok(tv.palaces.some((p) => p.isMenh));
  assert.ok(tv.palaces.some((p) => p.isThan));
});

test('Kinh Dịch has 64 unique King Wen hexagrams and computes transformed hexagram', () => {
  assert.equal(HEXAGRAMS_64.length, 64);
  const uniquePairs = new Set(HEXAGRAMS_64.map((h) => `${h.lower}:${h.upper}`));
  assert.equal(uniquePairs.size, 64);

  const res = interpretIChingLines([9, 7, 7, 7, 7, 7], 'Test moving bottom yang');
  assert.equal(res.primaryHexagram.number, 1); // Thuần Càn
  assert.equal(res.transformedHexagram.number, 44); // Thiên Phong Cấu
  assert.deepEqual(res.movingLineIndices, [1]);

  const det1 = castIChingDeterministic('seed-abc', 'Question');
  const det2 = castIChingDeterministic('seed-abc', 'Question');
  assert.deepEqual(det1.lines, det2.lines);
});

test('Western Astrology calculates expected Sun sign for Aug 16 (Leo)', () => {
  const natal = calculateNatalChart(sampleProfile, new Date('2026-12-24T00:00:00Z'));
  assert.equal(natal.sunSign.nameEn, 'Leo');
  assert.equal(natal.planets.length, 10);
  assert.ok(natal.ascendant.longitude >= 0 && natal.ascendant.longitude < 360);
});

test('Numerology & Bát Trạch calculate deterministically', () => {
  const num = calculateNumerology(sampleProfile, 2026);
  // 16 -> 7, 8 -> 8, 1995 -> 24 -> 6 => 7 + 8 + 6 = 21 -> 3
  assert.equal(num.lifePath, 3);
  const bt = calculateBatTrach(sampleProfile);
  assert.ok([1, 2, 3, 4, 6, 7, 8, 9].includes(bt.quaiSo));
  assert.equal(bt.favorableDirections.length, 4);
  assert.equal(bt.cautionDirections.length, 4);
});
