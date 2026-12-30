import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBatTu } from './battu';
import { calculateTuVi } from './tuvi';
import { calculateNatalChart } from './astrology';
import { computeAstrolabeSnapshot } from './astrolabe';
import type { BirthProfile } from '../types';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'b-a1',
  userId: 'u-a1',
  label: 'Chính',
  fullName: 'Nguyễn Minh Quân',
  inputType: 'solar',
  year: 1992,
  month: 7,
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

test('Astrolabe matches natal planetary longitudes exactly at birth moment', () => {
  const batTu = calculateBatTu(SAMPLE_BIRTH);
  const tuVi = calculateTuVi(SAMPLE_BIRTH);
  const natal = calculateNatalChart(SAMPLE_BIRTH);
  const birthUtcHour = SAMPLE_BIRTH.hour + SAMPLE_BIRTH.minute / 60 - SAMPLE_BIRTH.timezoneOffsetHours;

  const snap = computeAstrolabeSnapshot({
    birth: SAMPLE_BIRTH,
    batTu,
    tuVi,
    natal,
    targetYear: SAMPLE_BIRTH.year,
    targetMonth: SAMPLE_BIRTH.month,
    targetDay: SAMPLE_BIRTH.day,
    targetUtcHour: birthUtcHour,
  });

  assert.equal(snap.isBirthMoment, true);
  assert.equal(snap.age, 0);
  assert.equal(snap.transits.length, 7);

  for (const tp of snap.transits) {
    const np = natal.planets.find((p) => p.id === tp.id);
    assert.ok(np, `Missing natal planet ${tp.id}`);
    const diff = Math.abs(tp.longitude - np.longitude);
    const wrapped = diff > 180 ? 360 - diff : diff;
    assert.ok(wrapped < 0.25, `${tp.id} drifted by ${wrapped.toFixed(3)}°`);
  }
});

test('Astrolabe updates transits, age, and year Can Chi cleanly across future dates', () => {
  const batTu = calculateBatTu(SAMPLE_BIRTH);
  const tuVi = calculateTuVi(SAMPLE_BIRTH);
  const natal = calculateNatalChart(SAMPLE_BIRTH);

  const s2026 = computeAstrolabeSnapshot({
    birth: SAMPLE_BIRTH,
    batTu,
    tuVi,
    natal,
    targetYear: 2026,
    targetMonth: 12,
    targetDay: 30,
  });
  const s2031 = computeAstrolabeSnapshot({
    birth: SAMPLE_BIRTH,
    batTu,
    tuVi,
    natal,
    targetYear: 2031,
    targetMonth: 12,
    targetDay: 30,
  });

  assert.equal(s2026.age, 34);
  assert.equal(s2031.age, 39);
  assert.notEqual(s2026.eastern.yearCanChi, s2031.eastern.yearCanChi);
  const sun26 = s2026.transits.find((t) => t.id === 'sun')!;
  const jup26 = s2026.transits.find((t) => t.id === 'jupiter')!;
  const jup31 = s2031.transits.find((t) => t.id === 'jupiter')!;
  assert.ok(Math.abs(jup26.longitude - jup31.longitude) > 30);
  assert.ok(sun26.longitude >= 270 && sun26.longitude <= 285); // late Dec Capricorn
  assert.equal(s2026.counts.harmonic + s2026.counts.tension + s2026.counts.focused, s2026.aspects.length);
});
