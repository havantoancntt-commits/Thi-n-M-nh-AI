import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCalibrationPassport } from './calibration';
import type { PredictionRecord } from '../types';

function makeRecord(
  id: string,
  category: PredictionRecord['predictionCategory'],
  p: number,
  status?: 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA',
  hash = 'a'.repeat(64)
): PredictionRecord {
  return {
    predictionId: id,
    userId: 'u1',
    predictionCategory: category,
    targetEvent: `Event ${id}`,
    successDefinition: 'Defined',
    predictionProbability: p,
    baselineProbability: 0.5,
    forecastHorizonDays: 60,
    targetDueDate: '2026-12-01',
    createdAt: '2026-09-01T00:00:00Z',
    lockedAt: '2026-09-01T00:00:01Z',
    integrityHash: hash,
    modelVersion: 'ODF-Forecast-v1.0',
    evidenceSnapshot: 'snap',
    assumptions: [],
    uncertaintyFactors: [],
    verificationMethod: 'manual',
    scenarios: [],
    epistemicClass: 'PROBABILISTIC',
    outcome: status
      ? {
          outcomeId: `o-${id}`,
          predictionId: id,
          status,
          observedResult: status,
          outcomeVerifiedAt: '2026-12-02T00:00:00Z',
          verificationMethod: 'manual',
          verifierNote: '',
        }
      : undefined,
  };
}

test('computeCalibrationPassport returns honest empty state with zero verified records', () => {
  const passport = computeCalibrationPassport([]);
  assert.equal(passport.summary.verifiedCount, 0);
  assert.equal(passport.bias, null);
  assert.equal(passport.biasStatus, 'insufficient_data');
  assert.equal(passport.sharpness, null);
  assert.equal(passport.resolution, null);
  assert.equal(passport.passportTier, 'init');
  assert.equal(passport.mostOverconfidentDomain, null);
  assert.equal(passport.bestCalibratedDomain, null);
});

test('computeCalibrationPassport detects overconfident domain honestly', () => {
  const records = [
    makeRecord('1', 'career', 0.9, 'FAILED'),
    makeRecord('2', 'career', 0.85, 'FAILED'),
    makeRecord('3', 'career', 0.9, 'SUCCEEDED'),
    makeRecord('4', 'learning', 0.8, 'SUCCEEDED'),
    makeRecord('5', 'learning', 0.75, 'SUCCEEDED'),
    makeRecord('6', 'learning', 0.5, undefined), // pending excluded
  ];
  const passport = computeCalibrationPassport(records);
  assert.equal(passport.summary.verifiedCount, 5);
  assert.equal(passport.passportTier, 'calibrator');
  assert.equal(passport.validSha256Count, 6);
  assert.equal(passport.mostOverconfidentDomain?.category, 'career');
  assert.ok((passport.mostOverconfidentDomain?.bias ?? 0) > 0.4);
  assert.equal(passport.bestCalibratedDomain?.category, 'learning');
});

test('computeCalibrationPassport handles valid vs invalid SHA-256 hashes cleanly', () => {
  const records = [
    makeRecord('1', 'finance', 0.6, 'SUCCEEDED', 'b'.repeat(64)),
    makeRecord('2', 'finance', 0.6, 'FAILED', 'not-a-hash'),
  ];
  const passport = computeCalibrationPassport(records);
  assert.equal(passport.validSha256Count, 1);
  assert.equal(passport.passportTier, 'observer');
  assert.equal(passport.bias, 0.1);
  assert.equal(passport.biasStatus, 'overconfident');
});
