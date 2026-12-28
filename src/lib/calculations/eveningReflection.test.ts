import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  REFLECTION_MIN_DAYS_FOR_PATTERNS,
  buildWisdomShareText,
  computeAdaptiveRhythmInsights,
  computeDailyWisdomCard,
  computeGracefulStreak,
  computeReflectionStorageKey,
  type EveningReflectionEntry,
} from './eveningReflection';

function makeEntry(
  dateIso: string,
  moodEnergy: 1 | 2 | 3 | 4 | 5,
  guidanceMatch: 'exact' | 'partial' | 'different',
  elementAtDay: EveningReflectionEntry['elementAtDay'],
  mode: EveningReflectionEntry['mode'] = 'focus'
): EveningReflectionEntry {
  return {
    dateIso,
    moodEnergy,
    guidanceMatch,
    gratitudeOrLesson: `Note ${dateIso}`,
    elementAtDay,
    dayPillarCanChi: 'Bính Tý',
    mode,
    compositeScore: 70,
    savedAt: `${dateIso}T14:00:00.000Z`,
  };
}

describe('Evening Reflection & Graceful Streak Engine', () => {
  it('scopes storage key safely per user id and guest', () => {
    assert.equal(computeReflectionStorageKey(null), 'tm_evening_reflection_v1_guest');
    assert.equal(computeReflectionStorageKey('user-123'), 'tm_evening_reflection_v1_user-123');
    assert.notEqual(
      computeReflectionStorageKey('user-a'),
      computeReflectionStorageKey('user-b')
    );
  });

  it('preserves streak across 1 rest day per 7-day window (Graceful Streak)', () => {
    const now = new Date(2026, 11, 28, 21, 0, 0); // 2026-12-28
    const entries = [
      makeEntry('2026-12-28', 4, 'exact', 'Hỏa'),
      makeEntry('2026-12-27', 4, 'exact', 'Mộc'),
      // 2026-12-26 missed -> should be forgiven as grace day!
      makeEntry('2026-12-25', 3, 'partial', 'Thổ'),
      makeEntry('2026-12-24', 5, 'exact', 'Hỏa'),
    ];
    const stats = computeGracefulStreak(entries, now);
    assert.equal(stats.currentStreak, 4);
    assert.equal(stats.longestStreak, 4);
    assert.equal(stats.graceDaysUsedInWeek, 1);
    assert.equal(stats.graceDayAvailable, false);
    const graceCell = stats.last14Days.find((d) => d.dateIso === '2026-12-26');
    assert.equal(graceCell?.state, 'grace');
  });

  it('does not consume a grace day before a user’s first-ever entry', () => {
    const now = new Date(2026, 11, 28, 21, 0, 0);
    const entries = [makeEntry('2026-12-28', 4, 'exact', 'Hỏa')];
    const stats = computeGracefulStreak(entries, now);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.graceDaysUsedInWeek, 0);
    assert.equal(stats.graceDayAvailable, true);
    const yesterday = stats.last14Days.find((d) => d.dateIso === '2026-12-27');
    assert.equal(yesterday?.state, 'missed');
  });

  it('breaks streak when 2 consecutive days are missed', () => {
    const now = new Date(2026, 11, 28, 21, 0, 0);
    const entries = [
      makeEntry('2026-12-28', 4, 'exact', 'Hỏa'),
      // 2026-12-27 & 2026-12-26 both missed
      makeEntry('2026-12-25', 4, 'exact', 'Mộc'),
    ];
    const stats = computeGracefulStreak(entries, now);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.longestStreak, 1);
  });

  it('keeps adaptive patterns locked until minimum real entries are collected', () => {
    const entries = [
      makeEntry('2026-12-25', 4, 'exact', 'Hỏa'),
      makeEntry('2026-12-26', 3, 'partial', 'Thổ'),
      makeEntry('2026-12-27', 2, 'different', 'Kim'),
    ];
    const insights = computeAdaptiveRhythmInsights(entries);
    assert.equal(insights.readyForPatterns, false);
    assert.equal(insights.bestElement, null);
    assert.equal(insights.matchRatePct, 50); // (1 + 0.5 + 0) / 3 = 50%
    assert.equal(insights.personalizedTipVi, null);
  });

  it('unlocks factual element & mode insights once threshold is reached', () => {
    const entries = [
      makeEntry('2026-12-24', 5, 'exact', 'Hỏa', 'launch'),
      makeEntry('2026-12-25', 5, 'exact', 'Hỏa', 'launch'),
      makeEntry('2026-12-26', 4, 'partial', 'Mộc', 'connect'),
      makeEntry('2026-12-27', 2, 'different', 'Kim', 'focus'),
      makeEntry('2026-12-28', 2, 'partial', 'Kim', 'restore'),
    ];
    assert.equal(entries.length >= REFLECTION_MIN_DAYS_FOR_PATTERNS, true);
    const insights = computeAdaptiveRhythmInsights(entries);
    assert.equal(insights.readyForPatterns, true);
    assert.equal(insights.bestElement?.element, 'Hỏa');
    assert.equal(insights.bestElement?.avgMood, 5);
    assert.equal(insights.lowestElement?.element, 'Kim');
    assert.equal(insights.lowestElement?.avgMood, 2);
    assert.equal(insights.bestMode?.mode, 'launch');
    assert.equal(insights.matchRatePct, 60); // (1+1+0.5+0+0.5)/5 = 60%
    assert.ok(insights.personalizedTipVi?.includes('Hành Hỏa'));
    assert.ok(insights.personalizedTipVi?.includes('Hành Kim'));
  });

  it('generates deterministic wisdom card and bilingual share text', () => {
    const a = computeDailyWisdomCard('2026-12-28', 'Hỏa', 4);
    const b = computeDailyWisdomCard('2026-12-28', 'Hỏa', 4);
    assert.deepEqual(a, b);
    const shareVi = buildWisdomShareText(a, 'Bính Tý', 'vi');
    const shareEn = buildWisdomShareText(a, 'Bính Tý', 'en');
    assert.ok(shareVi.includes('Thiên Mệnh AI'));
    assert.ok(shareVi.includes('Bính Tý'));
    assert.ok(shareEn.includes('Fire Element'));
  });
});
