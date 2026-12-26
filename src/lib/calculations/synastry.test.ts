import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSynastry } from './synastry';
import type { BirthProfile } from '../types';

const makeProfile = (fullName: string, year: number, month: number, day: number, hour = 10): BirthProfile => ({
  id: fullName,
  userId: 'u',
  label: fullName,
  fullName,
  inputType: 'solar',
  year,
  month,
  day,
  hour,
  minute: 0,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Hanoi',
  latitude: 21.0285,
  longitude: 105.8542,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
});

test('computeSynastry produces bounded cross-system scores and 3 dimensions', () => {
  const a = makeProfile('An', 1992, 3, 18, 9);
  const b = makeProfile('Binh', 1994, 7, 22, 15);
  const res = computeSynastry(a, b, 'partner');

  assert.equal(res.epistemicClass, 'SYMBOLIC');
  assert.equal(res.dimensions.length, 3);
  assert.ok(res.compositeScore >= 45 && res.compositeScore <= 95);
  assert.ok(res.strengthsVi.length >= 1);
  assert.ok(res.playbookVi.length >= 2);
});

test('computeSynastry is symmetric in composite score for same lens', () => {
  const a = makeProfile('An', 1990, 1, 10, 8);
  const b = makeProfile('Chi', 1996, 11, 5, 20);
  const ab = computeSynastry(a, b, 'cofounder');
  const ba = computeSynastry(b, a, 'cofounder');
  assert.equal(ab.compositeScore, ba.compositeScore);
});

test('computeSynastry adapts playbook for different lenses', () => {
  const a = makeProfile('An', 1992, 3, 18, 9);
  const b = makeProfile('Binh', 1994, 7, 22, 15);
  const partner = computeSynastry(a, b, 'partner');
  const cofounder = computeSynastry(a, b, 'cofounder');
  assert.notEqual(partner.playbookVi[0], cofounder.playbookVi[0]);
});
