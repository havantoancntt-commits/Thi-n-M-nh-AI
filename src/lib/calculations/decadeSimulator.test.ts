import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBatTu } from './battu';
import { calculateNatalChart } from './astrology';
import { simulateDecade } from './decadeSimulator';
import type { BirthProfile } from '../types';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'b-2',
  userId: 'u-2',
  label: 'Chính',
  fullName: 'Trần Gia Huy',
  inputType: 'solar',
  year: 1990,
  month: 3,
  day: 21,
  hour: 15,
  minute: 0,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'TP. Hồ Chí Minh',
  latitude: 10.7769,
  longitude: 106.7009,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('Decade simulator produces 10 sequential years synced to Luck Pillars and valid trajectory indices', () => {
  const batTu = calculateBatTu(SAMPLE_BIRTH);
  const natal = calculateNatalChart(SAMPLE_BIRTH);
  const sim = simulateDecade({ birth: SAMPLE_BIRTH, batTu, natal, startYear: 2026, riskAppetite: 'balanced' });

  assert.equal(sim.years.length, 10);
  assert.equal(sim.startYear, 2026);
  assert.equal(sim.endYear, 2035);
  assert.equal(sim.years[0].age, 36);
  assert.equal(sim.years[9].age, 45);
  assert.ok(sim.peakYear.compositeIndex >= sim.turbulenceYear.compositeIndex);
  assert.equal(
    sim.phaseCounts.accelerate + sim.phaseCounts.pivot + sim.phaseCounts.consolidate + sim.phaseCounts.turbulence,
    10
  );
  assert.ok(sim.years.every((y) => y.compositeIndex >= 25 && y.compositeIndex <= 96));
  assert.ok(sim.years.every((y) => y.expandTrajectory > 0 && y.baselineTrajectory > 0 && y.defendTrajectory > 0));
});

test('Risk appetite shifts trajectory spread meaningfully between conservative and growth', () => {
  const batTu = calculateBatTu(SAMPLE_BIRTH);
  const natal = calculateNatalChart(SAMPLE_BIRTH);
  const cons = simulateDecade({ birth: SAMPLE_BIRTH, batTu, natal, startYear: 2026, riskAppetite: 'conservative' });
  const growth = simulateDecade({ birth: SAMPLE_BIRTH, batTu, natal, startYear: 2026, riskAppetite: 'growth' });
  assert.notEqual(cons.endExpand, growth.endExpand);
  assert.notEqual(cons.endBaseline, growth.endBaseline);
});
