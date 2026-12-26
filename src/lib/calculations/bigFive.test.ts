import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIG_FIVE_ITEMS,
  getTraitInsight,
  getUnansweredIndices,
  isFlatUniformBigFive,
  scoreBigFiveAnswers,
} from './bigFive';

test('getUnansweredIndices reports every missing or out-of-range answer', () => {
  const arr: (number | null)[] = BIG_FIVE_ITEMS.map(() => 4);
  arr[0] = null;
  arr[14] = 6;
  assert.deepEqual(getUnansweredIndices(arr), [0, 14]);
});

test('scoreBigFiveAnswers throws cleanly when items are missing', () => {
  const arr: (number | null)[] = BIG_FIVE_ITEMS.map(() => null);
  assert.throws(() => scoreBigFiveAnswers(arr), /UNANSWERED_ITEMS/);
});

test('scoreBigFiveAnswers computes accurate 0..100 trait scores', () => {
  const arr = [
    5, 5, 5, // O -> 100
    4, 4, 4, // C -> 75
    3, 3, 3, // E -> 50
    2, 2, 2, // A -> 25
    1, 1, 1, // N -> 0
  ];
  const res = scoreBigFiveAnswers(arr, '2026-12-26T00:00:00.000Z');
  assert.equal(res.scores.openness, 100);
  assert.equal(res.scores.conscientiousness, 75);
  assert.equal(res.scores.extraversion, 50);
  assert.equal(res.scores.agreeableness, 25);
  assert.equal(res.scores.neuroticism, 0);
  assert.equal(res.isStraightLined, false);
  assert.equal(res.dominantKey, 'openness');
});

test('scoreBigFiveAnswers flags straight-lined uniform answers honestly', () => {
  const arr = BIG_FIVE_ITEMS.map(() => 3);
  const res = scoreBigFiveAnswers(arr);
  assert.equal(res.isStraightLined, true);
  assert.equal(isFlatUniformBigFive(res.scores), true);
  assert.equal(getTraitInsight('openness', 50).level, 'balanced');
  assert.equal(getTraitInsight('conscientiousness', 82).level, 'high');
  assert.equal(getTraitInsight('neuroticism', 18).level, 'low');
});
