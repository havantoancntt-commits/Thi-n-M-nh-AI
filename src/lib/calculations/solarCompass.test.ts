import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCircadianWindows,
  computeDaySolarSchedule,
  computeGlareAdvice,
  computeLiveTrueSolarClock,
  computeSunArcSamples,
  computeSunPosition,
  normalizeDeg360,
  resolveHeadingInfo,
  signedAngleDiff,
} from './solarCompass.ts';
import { calculateBatTrach } from './numerology.ts';

test('normalizeDeg360 and signedAngleDiff wrap cleanly across 0/360 boundary', () => {
  assert.equal(normalizeDeg360(-30), 330);
  assert.equal(normalizeDeg360(725), 5);
  assert.equal(signedAngleDiff(10, 350), 20);
  assert.equal(signedAngleDiff(350, 10), -20);
  assert.equal(signedAngleDiff(180, 0), 180);
});

test('computeSunPosition yields realistic midday altitude and azimuth for Hanoi', () => {
  // June 21 solstice ~ 05:00 UTC = ~12:00 ICT (UTC+7) in Hanoi (21.03N, 105.85E)
  const noonHanoi = new Date(Date.UTC(2026, 5, 21, 5, 0, 0));
  const pos = computeSunPosition(21.0285, 105.8542, noonHanoi);
  assert.equal(pos.isDaylight, true);
  assert.ok(pos.altitudeDeg > 78 && pos.altitudeDeg <= 90, `Expected near-zenith alt, got ${pos.altitudeDeg}`);
  assert.ok(pos.azimuthDeg >= 0 && pos.azimuthDeg < 360);

  // Midnight ICT (17:00 UTC) should be well below horizon
  const nightHanoi = new Date(Date.UTC(2026, 5, 21, 17, 0, 0));
  const nightPos = computeSunPosition(21.0285, 105.8542, nightHanoi);
  assert.equal(nightPos.isDaylight, false);
  assert.ok(nightPos.altitudeDeg < -30);
  assert.equal(nightPos.phase, 'night');
});

test('computeDaySolarSchedule produces ordered sunrise, solar noon, and sunset', () => {
  const eq = new Date(Date.UTC(2026, 2, 21, 12, 0, 0));
  const s = computeDaySolarSchedule(10.8231, 106.6297, 7, eq); // HCMC
  assert.ok(s.sunriseMin !== null && s.sunsetMin !== null);
  assert.ok(s.sunriseMin! < s.solarNoonMin && s.solarNoonMin < s.sunsetMin!);
  assert.ok(s.dayLengthHours! > 11.5 && s.dayLengthHours! < 12.6);
  // HCMC (106.63E) sits east of UTC+7 meridian (105E) -> +6.5 min lon offset
  assert.ok(s.longitudeOffsetMin > 6 && s.longitudeOffsetMin < 7);
});

test('computeSunArcSamples returns full 24h trajectory and live clock tracks true solar time', () => {
  const ref = new Date(Date.UTC(2026, 8, 22, 4, 30, 0)); // 11:30 ICT
  const arc = computeSunArcSamples(21.0285, 105.8542, 7, ref, 60);
  assert.equal(arc.length, 24);
  assert.equal(arc[0].clock, '00:00');
  assert.equal(arc[12].clock, '12:00');

  const clk = computeLiveTrueSolarClock(21.0285, 105.8542, 7, ref);
  assert.match(clk.standardClock, /^\d{2}:\d{2}:\d{2}$/);
  assert.match(clk.trueSolarClock, /^\d{2}:\d{2}:\d{2}$/);
  assert.equal(clk.earthlyBranchHour, 'Ngọ');
});

test('computeCircadianWindows builds 4 actionable windows with valid status', () => {
  const morning = new Date(Date.UTC(2026, 5, 21, 0, 0, 0)); // 07:00 ICT
  const windows = computeCircadianWindows(21.0285, 105.8542, 7, morning);
  assert.equal(windows.length, 4);
  for (const w of windows) {
    assert.ok(['active', 'upcoming', 'passed'].includes(w.status));
    assert.match(w.rangeClock, /^\d{2}:\d{2}–\d{2}:\d{2}$/);
  }
});

test('resolveHeadingInfo maps classical directions, 24-Sơn, and Bát Trạch stars accurately', () => {
  const bt = calculateBatTrach({
    id: 'test-1990',
    userId: 'u1',
    label: 'Test',
    fullName: 'Test User',
    inputType: 'solar',
    year: 1990,
    month: 6,
    day: 15,
    hour: 9,
    minute: 0,
    isLunarLeapMonth: false,
    timeCertainty: 'exact',
    genderConvention: 'male',
    birthPlace: 'Hà Nội',
    latitude: 21.0285,
    longitude: 105.8542,
    timezoneOffsetHours: 7,
    timezoneIana: 'Asia/Ho_Chi_Minh',
    currentGoals: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  }); // Khảm (Thủy), Đông Tứ Mệnh
  const se = resolveHeadingInfo(135, bt);
  assert.equal(se.labelVi, 'Đông Nam');
  assert.equal(se.trigramVi, 'Tốn');
  assert.equal(se.batTrach.status, 'favorable');
  assert.equal(se.batTrach.starName, 'Sinh Khí');

  const sw = resolveHeadingInfo(225, bt);
  assert.equal(sw.labelVi, 'Tây Nam');
  assert.equal(sw.batTrach.status, 'caution');
  assert.equal(sw.batTrach.starName, 'Tuyệt Mệnh');
});

test('computeGlareAdvice accurately classifies facing, cross-light, behind, and night', () => {
  const daySun = {
    azimuthDeg: 90,
    altitudeDeg: 35,
    declinationDeg: 10,
    equationOfTimeMin: 0,
    hourAngleDeg: -30,
    isDaylight: true,
    phase: 'day' as const,
  };
  assert.equal(computeGlareAdvice(95, daySun).relation, 'facing-sun');
  assert.equal(computeGlareAdvice(0, daySun).relation, 'sun-right');
  assert.equal(computeGlareAdvice(180, daySun).relation, 'sun-left');
  assert.equal(computeGlareAdvice(270, daySun).relation, 'sun-behind');

  const nightSun = { ...daySun, altitudeDeg: -20, isDaylight: false, phase: 'night' as const };
  assert.equal(computeGlareAdvice(90, nightSun).relation, 'night');
});
