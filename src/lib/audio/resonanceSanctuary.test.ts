import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ELEMENT_HARMONICS,
  SANCTUARY_MODES,
  computeBreathPhase,
  computeResonanceStats,
  formatTimerClock,
  resolveResonanceProfile,
  type SanctuarySessionLog,
} from './resonanceSanctuary.ts';
import type { BatTuChart } from '../calculations/battu.ts';
import type { DailyPulseReport } from '../calculations/dailyPulse.ts';

test('All five elements define valid A=432Hz pentatonic tuning ratios', () => {
  for (const el of ['Kim', 'Mộc', 'Thủy', 'Hỏa', 'Thổ'] as const) {
    const spec = ELEMENT_HARMONICS[el];
    assert.equal(spec.element, el);
    assert.ok(spec.baseFreqHz >= 100 && spec.baseFreqHz <= 240);
    assert.equal(spec.octaveFreqHz, spec.baseFreqHz * 2);
    assert.equal(spec.ratios.length, 5);
    assert.equal(spec.ratios[0], 1);
    assert.ok(spec.petalCount >= 6);
  }
});

test('resolveResonanceProfile prioritizes Bat Tu favorable element softened against day stem', () => {
  const mockBatTu = {
    dayMaster: {
      favorableElements: ['Thủy', 'Mộc'],
      cautionElements: ['Hỏa'],
    },
  } as unknown as BatTuChart;

  const mockPulse = {
    dayStemElement: 'Kim',
    dayPillarCanChi: 'Canh Dần',
    dayPillarEn: 'Yang Metal Tiger',
    mode: 'focus',
  } as unknown as DailyPulseReport;

  // Kim generates Thủy -> picked should be Thủy
  const rec = resolveResonanceProfile({
    batTu: mockBatTu,
    dailyPulse: mockPulse,
    localHour: 9,
  });
  assert.equal(rec.source, 'battu-favorable');
  assert.equal(rec.element, 'Thủy');
  assert.equal(rec.mode, 'focus');
  assert.equal(rec.epistemicClass, 'SYMBOLIC');

  // Late night auto-selects sleep wind-down
  const night = resolveResonanceProfile({
    batTu: mockBatTu,
    dailyPulse: mockPulse,
    localHour: 22,
  });
  assert.equal(night.mode, 'sleep');
});

test('resolveResonanceProfile gracefully balances daily pulse when guest has no birth data', () => {
  const mockPulse = {
    dayStemElement: 'Hỏa',
    dayPillarCanChi: 'Bính Ngọ',
    dayPillarEn: 'Yang Fire Horse',
    mode: 'restore',
  } as unknown as DailyPulseReport;

  const rec = resolveResonanceProfile({
    batTu: null,
    dailyPulse: mockPulse,
    localHour: 15,
  });
  assert.equal(rec.source, 'daily-balance');
  assert.equal(rec.element, 'Thổ'); // Fire -> Earth drains excess Fire smoothly
  assert.equal(rec.mode, 'reset');
});

test('computeBreathPhase steps deterministically through box & 4-7-8 breathing cycles', () => {
  const box = SANCTUARY_MODES.focus.cadence;
  const start = computeBreathPhase(0, box);
  assert.equal(start.phase, 'inhale');
  assert.equal(start.radiusFactor, 0.62);

  const holdIn = computeBreathPhase(4.5, box);
  assert.equal(holdIn.phase, 'holdIn');
  assert.equal(holdIn.radiusFactor, 1);

  const exhale = computeBreathPhase(10, box);
  assert.equal(exhale.phase, 'exhale');
  assert.ok(exhale.radiusFactor > 0.62 && exhale.radiusFactor < 1);

  const holdOut = computeBreathPhase(13, box);
  assert.equal(holdOut.phase, 'holdOut');
  assert.equal(holdOut.radiusFactor, 0.62);

  // Full wrap to cycle 1
  const wrapped = computeBreathPhase(16.1, box);
  assert.equal(wrapped.phase, 'inhale');
  assert.equal(wrapped.cycleIndex, 1);

  // 4-7-8 has no holdOut segment
  const sleep = SANCTUARY_MODES.sleep.cadence;
  const sleepWrap = computeBreathPhase(19.2, sleep);
  assert.equal(sleepWrap.phase, 'inhale');
  assert.equal(sleepWrap.cycleIndex, 1);
});

test('computeResonanceStats returns null metrics when empty and exact averages when logged', () => {
  const empty = computeResonanceStats([]);
  assert.equal(empty.totalSessions, 0);
  assert.equal(empty.avgCalmAfter, null);
  assert.equal(empty.bestElement, null);

  const logs: SanctuarySessionLog[] = [
    {
      id: '1',
      createdAt: '2026-12-30T08:00:00Z',
      dateIso: '2026-12-30',
      mode: 'focus',
      element: 'Thủy',
      durationSec: 900,
      calmBefore: 2,
      calmAfter: 5,
      focusAfter: 4,
    },
    {
      id: '2',
      createdAt: '2026-12-30T14:00:00Z',
      dateIso: '2026-12-30',
      mode: 'reset',
      element: 'Mộc',
      durationSec: 180,
      calmBefore: 3,
      calmAfter: 4,
      focusAfter: 3,
    },
  ];
  const stats = computeResonanceStats(logs);
  assert.equal(stats.totalSessions, 2);
  assert.equal(stats.totalMinutes, 18);
  assert.equal(stats.avgCalmAfter, 4.5);
  assert.equal(stats.avgFocusAfter, 3.5);
  assert.equal(stats.avgCalmDelta, 2);
  assert.equal(stats.bestElement?.element, 'Thủy');
  assert.equal(stats.bestMode?.mode, 'focus');
});

test('formatTimerClock formats MM:SS cleanly with bounds', () => {
  assert.equal(formatTimerClock(1500), '25:00');
  assert.equal(formatTimerClock(65.9), '01:05');
  assert.equal(formatTimerClock(-5), '00:00');
});

import {
  AMBIENT_SOUNDS,
  AMBIENT_SOUND_ORDER,
  SOUNDSCAPE_RECIPES,
  computeSanctuaryHabitStats,
  getActiveAmbientIds,
  recommendSoundscapesForContext,
  resolveSolfeggioFreqHz,
} from './resonanceSanctuary.ts';

test('Ambient sound library defines 8 distinct procedural sounds and Solfeggio register folding', () => {
  assert.equal(AMBIENT_SOUND_ORDER.length, 8);
  assert.equal(SOUNDSCAPE_RECIPES.length, 8);
  for (const id of AMBIENT_SOUND_ORDER) {
    const spec = AMBIENT_SOUNDS[id];
    assert.ok(spec.labelVi.length > 0 && spec.labelEn.length > 0);
    assert.ok(spec.defaultLevel > 0.2 && spec.defaultLevel <= 1);
  }
  assert.deepEqual(getActiveAmbientIds({ rain: 0.6, ocean: 0, brown: 0.4 }), ['rain', 'brown']);
  assert.equal(resolveSolfeggioFreqHz('528', 256), 264); // folded warmly below 460Hz
  assert.equal(resolveSolfeggioFreqHz('174', 256), 174);
  assert.equal(resolveSolfeggioFreqHz('none', 256), 256);
});

test('recommendSoundscapesForContext adapts smartly to intent, elevated BPM, time, and user history', () => {
  const sleepRec = recommendSoundscapesForContext({
    intent: 'sleep',
    localHour: 23,
  });
  assert.equal(sleepRec.primary.mode, 'sleep');
  assert.equal(sleepRec.alternatives.length, 3);
  assert.equal(sleepRec.epistemicClass, 'SYMBOLIC');

  const focusRec = recommendSoundscapesForContext({
    intent: 'focus',
    localHour: 9,
  });
  assert.equal(focusRec.primary.mode, 'focus');

  // High BPM nudges calming slow wave recipe
  const bpmRec = recommendSoundscapesForContext({
    lastBpm: 96,
    localHour: 14,
  });
  assert.ok(bpmRec.primary.mode === 'reset' || bpmRec.primary.mode === 'sleep');
  assert.ok(bpmRec.reasonVi.includes('96 BPM'));

  // History boost recognizes user's real best ambient sound
  const logs: SanctuarySessionLog[] = [
    {
      id: 'h1',
      createdAt: '2026-12-30T22:00:00Z',
      dateIso: '2026-12-30',
      mode: 'reset',
      element: 'Hỏa',
      durationSec: 600,
      calmBefore: 2,
      calmAfter: 5,
      focusAfter: 5,
      ambientIds: ['fireplace', 'rain'],
    },
  ];
  const stats = computeResonanceStats(logs);
  assert.ok(stats.bestAmbient !== null);
  const histRec = recommendSoundscapesForContext({
    intent: 'emotional',
    localHour: 20,
    logs,
  });
  assert.equal(histRec.primary.id, 'hearth-rain-comfort');
});

test('computeSanctuaryHabitStats calculates streak, today goal, rituals, and 7-day strip accurately', () => {
  const now = new Date(2027, 0, 1, 19, 30, 0); // 2027-01-01 19:30 local
  const logs: SanctuarySessionLog[] = [
    {
      id: 'd0m',
      createdAt: new Date(2027, 0, 1, 8, 15, 0).toISOString(),
      dateIso: '2027-01-01',
      mode: 'focus',
      element: 'Mộc',
      durationSec: 300,
      calmBefore: 3,
      calmAfter: 4,
      focusAfter: 5,
    },
    {
      id: 'd0e',
      createdAt: new Date(2027, 0, 1, 19, 0, 0).toISOString(),
      dateIso: '2027-01-01',
      mode: 'sleep',
      element: 'Thủy',
      durationSec: 480,
      calmBefore: 2,
      calmAfter: 5,
      focusAfter: 4,
    },
    {
      id: 'd1',
      createdAt: new Date(2026, 11, 31, 21, 0, 0).toISOString(),
      dateIso: '2026-12-31',
      mode: 'sleep',
      element: 'Thủy',
      durationSec: 600,
      calmBefore: 2,
      calmAfter: 4,
      focusAfter: 4,
    },
    {
      id: 'd2',
      createdAt: new Date(2026, 11, 30, 13, 0, 0).toISOString(),
      dateIso: '2026-12-30',
      mode: 'reset',
      element: 'Thổ',
      durationSec: 180,
      calmBefore: 3,
      calmAfter: 4,
      focusAfter: 4,
    },
  ];

  const habit = computeSanctuaryHabitStats(logs, 10, now);
  assert.equal(habit.currentStreakDays, 3);
  assert.equal(habit.longestStreakDays, 3);
  assert.equal(habit.todayMinutes, 13);
  assert.equal(habit.sessionsToday, 2);
  assert.equal(habit.todayGoalMet, true);
  assert.equal(habit.ritualsDoneToday.morning, true);
  assert.equal(habit.ritualsDoneToday.midday, false);
  assert.equal(habit.ritualsDoneToday.evening, true);
  assert.equal(habit.last7Days.length, 7);
  assert.equal(habit.last7Days[6].isToday, true);
});

