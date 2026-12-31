import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GLOBAL_CITIES,
  angularLonDiff,
  computeAstrocartographyLines,
  computeInitialBearing,
  computeLocalSolarMetrics,
  evaluateCityAlignment,
  haversineDistanceKm,
  normalizeLon180,
} from './meridianAtlas.ts';
import { calculateBatTrach } from './numerology.ts';
import { calculateNatalChart } from './astrology.ts';
import type { BirthProfile } from '../types.ts';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'bp_test',
  userId: 'u_test',
  label: 'Test',
  fullName: 'Test User',
  day: 14,
  month: 5,
  year: 1995,
  hour: 9,
  minute: 30,
  inputType: 'solar',
  isLunarLeapMonth: false,
  timeCertainty: 'exact',
  birthPlace: 'Hà Nội',
  latitude: 21.0285,
  longitude: 105.8542,
  genderConvention: 'male',
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00Z',
};

test('Longitude normalization and angular distance handle dateline wrap', () => {
  assert.equal(normalizeLon180(190), -170);
  assert.equal(normalizeLon180(-190), 170);
  assert.equal(angularLonDiff(179, -179), 2);
});

test('Haversine distance and bearing match real geography (Hanoi -> Tokyo)', () => {
  const hanoi = GLOBAL_CITIES.find((c) => c.id === 'hanoi')!;
  const tokyo = GLOBAL_CITIES.find((c) => c.id === 'tokyo')!;
  const dist = haversineDistanceKm(hanoi.lat, hanoi.lon, tokyo.lat, tokyo.lon);
  assert.ok(dist > 3500 && dist < 3900, `Unexpected distance ${dist}`);
  const { compass } = computeInitialBearing(hanoi.lat, hanoi.lon, tokyo.lat, tokyo.lon);
  assert.equal(compass.labelVi, 'Đông Bắc');
});

test('computeLocalSolarMetrics produces realistic sunrise/noon/sunset and EoT offset', () => {
  const hanoi = GLOBAL_CITIES.find((c) => c.id === 'hanoi')!;
  const m = computeLocalSolarMetrics(hanoi, new Date('2026-06-21T00:00:00Z'));
  assert.ok(m.sunriseClock && m.sunsetClock);
  assert.ok(m.dayLengthHours && m.dayLengthHours > 12.5 && m.dayLengthHours < 14);
  assert.equal(m.goldenWindowsLocal.length, 2);
});

test('computeAstrocartographyLines and evaluateCityAlignment compute bounded real scores', () => {
  const hanoi = GLOBAL_CITIES.find((c) => c.id === 'hanoi')!;
  const singapore = GLOBAL_CITIES.find((c) => c.id === 'singapore')!;
  const bt = calculateBatTrach(SAMPLE_BIRTH);
  const natal = calculateNatalChart(SAMPLE_BIRTH);
  const lines = computeAstrocartographyLines(SAMPLE_BIRTH, natal);
  assert.equal(lines.length, 7);
  for (const line of lines) {
    assert.ok(line.mcLongitude >= -180 && line.mcLongitude <= 180);
    assert.ok(line.icLongitude >= -180 && line.icLongitude <= 180);
  }
  const ev = evaluateCityAlignment({
    homeCity: hanoi,
    targetCity: singapore,
    batTrach: bt,
    meridianLines: lines,
    refDate: new Date('2026-12-31T00:00:00Z'),
  });
  assert.equal(ev.epistemicClass, 'SYMBOLIC');
  assert.ok(ev.alignmentScore >= 35 && ev.alignmentScore <= 96);
  assert.equal(ev.nearestMeridians.length, 3);
  assert.ok(ev.compass.labelVi === 'Nam');
});
