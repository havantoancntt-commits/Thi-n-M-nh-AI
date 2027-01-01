import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateNatalChart } from './astrology';
import {
  buildArHorizonTapeTicks,
  computeCameraElevationDeg,
  computeGmstDeg,
  computeSkyDomeSnapshot,
  computeTargetGuidance,
  dateToJulianDayUT,
  eclipticToEquatorial,
  equatorialToHorizontal,
  formatAltitudeBandLabel,
  formatCompassDirectionLabel,
  projectAltAzToArViewport,
  projectAltAzToDome,
} from './skyDome';
import type { BirthProfile } from '../types';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'p1',
  userId: 'u1',
  label: 'Test',
  fullName: 'Nguyen Van A',
  inputType: 'solar',
  year: 1995,
  month: 5,
  day: 14,
  hour: 9,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Hà Nội',
  latitude: 21.0285,
  longitude: 105.8542,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('dateToJulianDayUT matches J2000.0 epoch exactly', () => {
  const j2000 = new Date('2000-01-01T12:00:00.000Z');
  assert.equal(dateToJulianDayUT(j2000), 2_451_545.0);
  const gmst = computeGmstDeg(2_451_545.0);
  assert.ok(Math.abs(gmst - 280.46) < 0.05);
});

test('eclipticToEquatorial places vernal equinox at RA=0, Dec=0 and summer solstice at RA=90, Dec=+23.44', () => {
  const eq0 = eclipticToEquatorial(0, 0);
  assert.ok(Math.abs(eq0.raDeg) < 0.01);
  assert.ok(Math.abs(eq0.decDeg) < 0.01);

  const eq90 = eclipticToEquatorial(90, 0);
  assert.ok(Math.abs(eq90.raDeg - 90) < 0.05);
  assert.ok(Math.abs(eq90.decDeg - 23.44) < 0.05);
});

test('equatorialToHorizontal puts star at exact zenith when LST=RA and latitude=Dec', () => {
  const hz = equatorialToHorizontal({
    raDeg: 120,
    decDeg: 21,
    lstDeg: 120,
    latitudeDeg: 21,
  });
  assert.ok(Math.abs(hz.altitudeDeg - 90) < 0.01);
});

test('computeSkyDomeSnapshot returns 7 classical planets, 12 zodiac markers, and active Sun elevation at Hanoi solar noon', () => {
  // 2026-06-22T05:00:00Z = 12:00 local Hanoi (just after 2026 summer solstice)
  const date = new Date('2026-06-22T05:00:00.000Z');
  const natal = calculateNatalChart(SAMPLE_BIRTH);
  const snap = computeSkyDomeSnapshot({
    date,
    latitude: 21.0285,
    longitude: 105.8542,
    natal,
  });
  assert.equal(snap.planets.length, 7);
  assert.equal(snap.zodiacPoints.length, 12);
  const sun = snap.planets.find((p) => p.id === 'sun')!;
  assert.ok(sun.altitudeDeg > 70, `expected high solstice noon Sun at Hanoi, got ${sun.altitudeDeg}`);
  assert.equal(sun.isVisible, true);
  assert.equal(sun.sign.nameEn, 'Cancer');
});

test('projectAltAzToArViewport centers target when looking directly at it and handles 359/0 wrap', () => {
  const centered = projectAltAzToArViewport({
    targetAzDeg: 359,
    targetAltDeg: 40,
    viewAzDeg: 1,
    viewAltDeg: 40,
  });
  assert.equal(centered.inView, true);
  assert.ok(centered.xPct < 50 && centered.xPct > 40);
  assert.ok(Math.abs(centered.yPct - 50) < 0.1);
});

test('projectAltAzToDome maps zenith to center (0,0) and horizon to outer radius', () => {
  const zenith = projectAltAzToDome({ altitudeDeg: 90, azimuthDeg: 0, radius: 100 });
  assert.ok(Math.abs(zenith.x) < 0.01 && Math.abs(zenith.y) < 0.01);
  const horizonN = projectAltAzToDome({ altitudeDeg: 0, azimuthDeg: 0, radius: 100 });
  assert.ok(Math.abs(horizonN.x) < 0.1 && Math.abs(horizonN.y + 100) < 0.1);
});

test('computeCameraElevationDeg maps upright phone to 0° horizon and upward tilt accurately', () => {
  assert.equal(computeCameraElevationDeg(90, 0), 0);
  assert.equal(computeCameraElevationDeg(135, 0), 45);
  assert.equal(computeCameraElevationDeg(180, 0), 89);
  assert.equal(computeCameraElevationDeg(null, 0), null);
});

test('formatCompassDirectionLabel, formatAltitudeBandLabel, and buildArHorizonTapeTicks produce clear labels', () => {
  assert.equal(formatCompassDirectionLabel(321, true).full, 'Tây Bắc');
  assert.equal(formatCompassDirectionLabel(321, true).short, 'TB');
  assert.equal(formatCompassDirectionLabel(90, false).full, 'East');
  assert.equal(formatAltitudeBandLabel(88, true), 'Đỉnh trời');
  assert.equal(formatAltitudeBandLabel(2, true), 'Gần chân trời');
  assert.equal(formatAltitudeBandLabel(-10, false), 'Below horizon');

  const ticks = buildArHorizonTapeTicks(358, 72, false);
  const north = ticks.find((t) => t.markDeg === 0);
  assert.ok(north);
  assert.equal(north.label, 'N');
  assert.ok(north.leftPct > 50 && north.leftPct < 55);
});

test('computeTargetGuidance gives shortest-turn instruction and detects center lock', () => {
  const locked = computeTargetGuidance({
    targetAzDeg: 180,
    targetAltDeg: 40,
    viewAzDeg: 182,
    viewAltDeg: 38,
    isVi: true,
  });
  assert.equal(locked.inCenter, true);

  const guide = computeTargetGuidance({
    targetAzDeg: 350,
    targetAltDeg: 20,
    viewAzDeg: 20,
    viewAltDeg: 40,
    isVi: true,
  });
  assert.equal(guide.inCenter, false);
  assert.ok(guide.dAzDeg < 0); // turn left across North wrap
  assert.ok(guide.dAltDeg < 0); // tilt down
  assert.match(guide.hintText, /Xoay trái 30°/);
  assert.match(guide.hintText, /hạ xuống 20°/);
});
