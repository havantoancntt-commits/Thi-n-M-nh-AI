import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePredictions, stratifyMetrics, wilsonCI95 } from './metrics';
import type { PredictionRecord } from '../types';

function makePred(
  id: string,
  p: number,
  baseP: number,
  status?: 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA',
  category: PredictionRecord['predictionCategory'] = 'career',
  horizonDays = 60
): PredictionRecord {
  return {
    predictionId: id,
    userId: 'u1',
    predictionCategory: category,
    targetEvent: `Event ${id}`,
    successDefinition: 'Defined',
    predictionProbability: p,
    baselineProbability: baseP,
    forecastHorizonDays: horizonDays,
    targetDueDate: '2026-12-01',
    createdAt: '2026-09-01T00:00:00Z',
    lockedAt: '2026-09-01T00:00:01Z',
    integrityHash: `hash-${id}`,
    modelVersion: 'v1',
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

test('evaluatePredictions excludes pending and INSUFFICIENT_DATA records', () => {
  const res = evaluatePredictions([
    makePred('1', 0.8, 0.5, 'SUCCEEDED'),
    makePred('2', 0.2, 0.5, 'FAILED'),
    makePred('3', 0.9, 0.5, undefined), // pending
    makePred('4', 0.7, 0.5, 'INSUFFICIENT_DATA'),
  ]);
  assert.equal(res.totalPredictions, 4);
  assert.equal(res.pendingCount, 1);
  assert.equal(res.insufficientDataCount, 1);
  assert.equal(res.verifiedCount, 2);
  // Brier: ((0.8-1)^2 + (0.2-0)^2) / 2 = (0.04 + 0.04) / 2 = 0.04
  assert.equal(res.brierScore, 0.04);
  // Baseline Brier: ((0.5-1)^2 + (0.5-0)^2) / 2 = 0.25
  assert.equal(res.baselineBrierScore, 0.25);
  assert.equal(res.brierSkillScore, 0.84);
  assert.equal(res.accuracyAt50, 1);
});

test('evaluatePredictions returns null scores when no verified outcomes exist', () => {
  const res = evaluatePredictions([makePred('1', 0.7, 0.5, undefined)]);
  assert.equal(res.brierScore, null);
  assert.equal(res.logLoss, null);
  assert.equal(res.verifiedCount, 0);
  assert.ok(res.warnings.length > 0);
});

test('evaluatePredictions handles empty list cleanly with null scores', () => {
  const res = evaluatePredictions([]);
  assert.equal(res.totalPredictions, 0);
  assert.equal(res.verifiedCount, 0);
  assert.equal(res.pendingCount, 0);
  assert.equal(res.brierScore, null);
  assert.equal(res.logLoss, null);
  assert.equal(res.accuracyAt50, null);
  assert.equal(res.brierSkillScore, null);
});

test('wilsonCI95 returns bounded probabilities', () => {
  const ci = wilsonCI95(8, 10);
  assert.ok(ci !== null);
  assert.ok(ci[0] > 0.4 && ci[0] < 0.8);
  assert.ok(ci[1] > 0.8 && ci[1] < 1);
});

test('stratifyMetrics separates groups transparently', () => {
  const rows = stratifyMetrics(
    [
      makePred('1', 0.8, 0.5, 'SUCCEEDED', 'career', 30),
      makePred('2', 0.6, 0.5, 'FAILED', 'finance', 120),
    ],
    'category'
  );
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.sampleSize === 1));
});
