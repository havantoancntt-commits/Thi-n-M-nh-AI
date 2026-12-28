import test from 'node:test';
import assert from 'node:assert/strict';
import {
  castDailyHexagram,
  coinThrowToLineValue,
  computeDailyHexagramStats,
  formatCountdownHhMmSs,
  formatDailyHexagramShareText,
  getDailyHexagramInsight,
  msUntilLocalMidnight,
} from './dailyHexagram';

test('coinThrowToLineValue matches classic 3-coin probabilities accurately', () => {
  assert.equal(coinThrowToLineValue([false, false, false]), 6); // 2+2+2 Lão Âm
  assert.equal(coinThrowToLineValue([true, false, false]), 7);  // 3+2+2 Thiếu Dương
  assert.equal(coinThrowToLineValue([true, true, false]), 8);   // 3+3+2 Thiếu Âm
  assert.equal(coinThrowToLineValue([true, true, true]), 9);    // 3+3+3 Lão Dương
});

test('castDailyHexagram strictly locks one cast per local calendar date and unlocks next day', () => {
  const day1 = new Date(2026, 11, 28, 7, 30, 0);
  const first = castDailyHexagram({
    date: day1,
    existingRecords: [],
    question: 'Tập trung việc nào hôm nay?',
    rng: () => true, // all heads => all 9 (Thuần Càn moving -> Thuần Khôn)
  });

  assert.equal(first.alreadyLocked, false);
  assert.equal(first.record.dateIso, '2026-12-28');
  assert.equal(first.record.result.primaryHexagram.number, 1);
  assert.equal(first.record.result.transformedHexagram.number, 2);
  assert.equal(first.record.result.movingLineIndices.length, 6);

  // Attempting to cast again on the same day returns the locked record unchanged
  const retry = castDailyHexagram({
    date: new Date(2026, 11, 28, 19, 10, 0),
    existingRecords: first.records,
    question: 'Câu hỏi khác',
    rng: () => false, // would produce all 6 if unlocked
  });
  assert.equal(retry.alreadyLocked, true);
  assert.equal(retry.record.result.primaryHexagram.number, 1);
  assert.equal(retry.record.question, 'Tập trung việc nào hôm nay?');

  // Next calendar day unlocks cleanly
  const day2 = castDailyHexagram({
    date: new Date(2026, 11, 29, 8, 0, 0),
    existingRecords: retry.records,
    rng: () => false, // all tails => all 6 (Thuần Khôn moving -> Thuần Càn)
  });
  assert.equal(day2.alreadyLocked, false);
  assert.equal(day2.record.dateIso, '2026-12-29');
  assert.equal(day2.record.result.primaryHexagram.number, 2);
  assert.equal(day2.record.result.transformedHexagram.number, 1);
  assert.equal(day2.records.length, 2);
});

test('computeDailyHexagramStats tracks current/longest streak and 7-day history accurately', () => {
  const mk = (d: number) =>
    castDailyHexagram({
      date: new Date(2026, 11, d, 8, 0, 0),
      existingRecords: [],
      rng: () => d % 2 === 0,
    }).record;

  const stats = computeDailyHexagramStats([mk(28), mk(27), mk(26), mk(22)], new Date(2026, 11, 28, 12, 0, 0));
  assert.equal(stats.castToday, true);
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.longestStreak, 3);
  assert.equal(stats.totalCasts, 4);
  assert.equal(stats.last7Days.length, 7);
});

test('msUntilLocalMidnight, formatCountdownHhMmSs, insight, and share text are valid', () => {
  const now = new Date(2026, 11, 28, 22, 30, 15);
  const ms = msUntilLocalMidnight(now);
  assert.ok(ms > 0 && ms <= 86_400_000);
  assert.equal(formatCountdownHhMmSs(ms), '01:29:45');

  const cast = castDailyHexagram({
    date: now,
    existingRecords: [],
    rng: (() => {
      const seq = [true, false, false, true, true, false, false, false, false, true, false, false, true, false, false, true, false, false];
      let idx = 0;
      return () => seq[idx++ % seq.length];
    })(),
  }).record;

  const insight = getDailyHexagramInsight(cast.result);
  assert.ok(insight.mottoVi.length > 10);
  assert.ok(insight.movingLineGuidanceVi.length > 10);
  assert.match(formatDailyHexagramShareText(cast, 'vi', 'Minh Anh'), /Thiên Mệnh AI/);
  assert.match(formatDailyHexagramShareText(cast, 'en', 'Minh Anh'), /Daily I Ching Cast/);
});
