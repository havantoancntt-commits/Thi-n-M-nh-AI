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
