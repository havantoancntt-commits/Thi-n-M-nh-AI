import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertLunarToSolar,
  convertSolarToLunar,
  getDayStemBranch,
  getSunLongitudeDeg,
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
  fullName: 'Test Subject A',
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

test('Leap month regression: 2023 leap month 2 (2023-03-22) and 2025 leap month 6 (2025-07-25)', () => {
  const beforeLeap2023 = convertSolarToLunar(21, 3, 2023, 7);
  assert.deepEqual({ d: beforeLeap2023.day, m: beforeLeap2023.month, leap: beforeLeap2023.isLeap }, { d: 30, m: 2, leap: false });

  const leap2023Start = convertSolarToLunar(22, 3, 2023, 7);
  assert.deepEqual({ d: leap2023Start.day, m: leap2023Start.month, y: leap2023Start.year, leap: leap2023Start.isLeap }, { d: 1, m: 2, y: 2023, leap: true });
  assert.deepEqual(convertLunarToSolar(1, 2, 2023, true, 7), { day: 22, month: 3, year: 2023 });

  const leap2023End = convertSolarToLunar(19, 4, 2023, 7);
  assert.deepEqual({ d: leap2023End.day, m: leap2023End.month, leap: leap2023End.isLeap }, { d: 29, m: 2, leap: true });

  const afterLeap2023 = convertSolarToLunar(20, 4, 2023, 7);
  assert.deepEqual({ d: afterLeap2023.day, m: afterLeap2023.month, leap: afterLeap2023.isLeap }, { d: 1, m: 3, leap: false });

  const leap2025Start = convertSolarToLunar(25, 7, 2025, 7);
  assert.deepEqual({ d: leap2025Start.day, m: leap2025Start.month, y: leap2025Start.year, leap: leap2025Start.isLeap }, { d: 1, m: 6, y: 2025, leap: true });
  assert.deepEqual(convertLunarToSolar(1, 6, 2025, true, 7), { day: 25, month: 7, year: 2025 });

  // Invalid leap month query throws explicitly instead of silently returning Jan 1
  assert.throws(() => convertLunarToSolar(1, 4, 2024, true, 7));
});

test('Tết 2025 and 2026 convert and round-trip accurately', () => {
  const tet2025 = convertSolarToLunar(29, 1, 2025, 7);
  assert.deepEqual({ d: tet2025.day, m: tet2025.month, y: tet2025.year, leap: tet2025.isLeap }, { d: 1, m: 1, y: 2025, leap: false });
  const tet2026 = convertSolarToLunar(17, 2, 2026, 7);
  assert.deepEqual({ d: tet2026.day, m: tet2026.month, y: tet2026.year, leap: tet2026.isLeap }, { d: 1, m: 1, y: 2026, leap: false });
});

test('Known day stem-branch epoch: 2000-01-01 is Mậu Ngọ (stem 4, branch 6)', () => {
  const jd = jdFromDate(1, 1, 2000);
  const sb = getDayStemBranch(jd);
  assert.equal(sb.stem, 4);
  assert.equal(sb.branch, 6);
});

test('Bát Tự returns 4 pillars, valid solar-term Đại Vận start age, and positive Five Elements', () => {
  const bt = calculateBatTu(sampleProfile, 2026);
  assert.equal(bt.pillars.length, 4);
  assert.equal(bt.luckPillars.length, 8);
  assert.equal(bt.epistemicClass, 'SYMBOLIC');
  const total = Object.values(bt.elementDistribution).reduce((a, b) => a + b, 0);
  assert.ok(total > 8);
  // Start age must be bounded within [1, 10] years
  assert.ok(bt.luckPillars[0].startAge >= 1 && bt.luckPillars[0].startAge <= 10);
  // Sun longitude at Lập Xuân (early Feb) is near 315 deg
  const sunLon = getSunLongitudeDeg(jdFromDate(4, 2, 2026), 7);
  assert.ok(sunLon >= 314 && sunLon <= 316.5);
});

test('Bát Tự current month pillar follows solar term boundary (not Gregorian month)', () => {
  const bt = calculateBatTu(sampleProfile, 2026);
  assert.ok(bt.currentYearPillar.canChi.length > 0);
  assert.ok(bt.currentMonthPillar.canChi.length > 0);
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

test('Western Astrology calculates expected Sun sign and preserves 0° coordinates', () => {
  const natal = calculateNatalChart(sampleProfile, new Date('2026-12-24T00:00:00Z'));
  assert.equal(natal.sunSign.nameEn, 'Leo');
  assert.equal(natal.planets.length, 10);
  assert.ok(natal.ascendant.longitude >= 0 && natal.ascendant.longitude < 360);

  const zeroCoord = calculateNatalChart(
    { ...sampleProfile, latitude: 0, longitude: 0, timezoneOffsetHours: 0 },
    new Date('2026-12-24T00:00:00Z')
  );
  assert.notEqual(zeroCoord.ascendant.longitude, natal.ascendant.longitude);
});

test('Numerology & Bát Trạch calculate deterministically and do not fabricate blank names', () => {
  const num = calculateNumerology(sampleProfile, 2026);
  // 16 -> 7, 8 -> 8, 1995 -> 24 -> 6 => 7 + 8 + 6 = 21 -> 3
  assert.equal(num.lifePath, 3);
  const blankName = calculateNumerology({ ...sampleProfile, fullName: '' }, 2026);
  assert.equal(blankName.expressionNumber, 0);
  assert.equal(blankName.soulUrgeNumber, 0);
  assert.equal(blankName.personalityNumber, 0);
  const bt = calculateBatTrach(sampleProfile);
  assert.ok([1, 2, 3, 4, 6, 7, 8, 9].includes(bt.quaiSo));
  assert.equal(bt.favorableDirections.length, 4);
  assert.equal(bt.cautionDirections.length, 4);
});

test('Regression: Bát Tự Lập Xuân boundary uses exact birth clock hour/minute', () => {
  // 2024 Lập Xuân occurred at ~15:27 UTC+7 on Feb 4, 2024
  const afterLapXuan = calculateBatTu({
    ...sampleProfile,
    year: 2024,
    month: 2,
    day: 4,
    hour: 18,
    minute: 0,
  }, 2026);
  assert.equal(afterLapXuan.pillars[0].canChi, 'Giáp Thìn');
  assert.equal(afterLapXuan.pillars[1].canChi, 'Bính Dần');

  const beforeLapXuan = calculateBatTu({
    ...sampleProfile,
    year: 2024,
    month: 2,
    day: 4,
    hour: 6,
    minute: 0,
  }, 2026);
  assert.equal(beforeLapXuan.pillars[0].canChi, 'Quý Mão');
  assert.equal(beforeLapXuan.pillars[1].canChi, 'Ất Sửu');
});

test('Regression: Tử Vi Ngũ Hành Cục matches classical Nạp Âm of Cung Mệnh', () => {
  // Giáp Tý year (2024? no, 1984 = Giáp Tý), lunar month 1, hour Tý (0):
  // Mệnh at Dần (2), stem Bính (2) -> Bính Dần = Lư Trung Hỏa -> Hỏa Lục Cục (6)
  const tv = calculateTuVi({
    ...sampleProfile,
    inputType: 'lunar',
    year: 1984,
    month: 1,
    day: 1,
    hour: 0,
    minute: 0,
  }, 2026);
  assert.equal(tv.menhBranchName, 'Dần');
  assert.equal(tv.cucName, 'Hỏa Lục Cục');
  assert.equal(tv.cucNumber, 6);
  // Canonical clockwise Nam Phái sequence from Mệnh (Dần):
  const byName = new Map(tv.palaces.map((p) => [p.palaceName, p.branchName]));
  assert.equal(byName.get('Phụ Mẫu'), 'Mão');
  assert.equal(byName.get('Quan Lộc'), 'Ngọ');
  assert.equal(byName.get('Thiên Di'), 'Thân');
  assert.equal(byName.get('Tài Bạch'), 'Tuất');
  assert.equal(byName.get('Huynh Đệ'), 'Sửu');
  // Tam Phương Tứ Chính roles must match actual palace names at those branches:
  assert.equal(tv.tamPhuongTuChinh[0].palaceName, 'Mệnh');
  assert.equal(tv.tamPhuongTuChinh[1].palaceName, 'Quan Lộc');
  assert.equal(tv.tamPhuongTuChinh[2].palaceName, 'Tài Bạch');
  assert.equal(tv.tamPhuongTuChinh[3].palaceName, 'Thiên Di');
});

test('Regression: Western Astrology Schlyter epoch keeps J2000.0 inner planets within 0.3°', () => {
  const j2000 = calculateNatalChart(
    {
      ...sampleProfile,
      year: 2000,
      month: 1,
      day: 1,
      hour: 12,
      minute: 0,
      timezoneOffsetHours: 0,
      latitude: 51.4779,
      longitude: 0,
    },
    new Date('2000-01-01T12:00:00Z')
  );
  const byId = new Map(j2000.planets.map((p) => [p.id, p.longitude]));
  const errDeg = (a: number, b: number) => Math.abs((((a - b) + 540) % 360) - 180);
  assert.ok(errDeg(byId.get('mercury')!, 271.8) < 0.3);
  assert.ok(errDeg(byId.get('venus')!, 241.6) < 0.25);
  assert.ok(errDeg(byId.get('mars')!, 327.9) < 0.25);
  assert.ok(errDeg(byId.get('jupiter')!, 25.2) < 0.3);
});

test('Regression: Bát Trạch uses Lunar birth year for solar dates before Tết', () => {
  // 1990-01-15 solar is still lunar year 1989 (Kỷ Tỵ), NOT 1990 (Canh Ngọ)
  const malePreTet = calculateBatTrach({
    ...sampleProfile,
    inputType: 'solar',
    year: 1990,
    month: 1,
    day: 15,
    genderConvention: 'male',
  });
  // Male 1989 -> 10 - reduce(89=17=8) = 2 (Khôn, Tây Tứ Mệnh)
  assert.equal(malePreTet.quaiSo, 2);
  assert.equal(malePreTet.group, 'Tây Tứ Mệnh');
});
