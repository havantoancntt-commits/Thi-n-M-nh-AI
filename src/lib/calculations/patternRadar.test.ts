import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PATTERN_MIN_PRELIMINARY,
  buildPatternRadarReport,
  classifyLunarPhase,
} from './patternRadar.ts';
import type { DailyCheckInEntry } from './dailyPulse.ts';
import type { DecisionMirrorEntry } from './decisionMirror.ts';
import type { SanctuarySessionLog } from '../audio/resonanceSanctuary.ts';

test('classifyLunarPhase covers all 30 lunar days cleanly', () => {
  assert.equal(classifyLunarPhase(1), 'new-moon');
  assert.equal(classifyLunarPhase(29), 'new-moon');
  assert.equal(classifyLunarPhase(8), 'waxing');
  assert.equal(classifyLunarPhase(15), 'full-moon');
  assert.equal(classifyLunarPhase(22), 'waning');
});

test('buildPatternRadarReport returns strictly empty/null metrics with zero logs', () => {
  const r = buildPatternRadarReport({
    checkIns: [],
    mirrorEntries: [],
    sanctuaryLogs: [],
  });
  assert.equal(r.confidence, 'empty');
  assert.equal(r.totalObservations, 0);
  assert.equal(r.uniqueDays, 0);
  assert.equal(r.overallAvgScore, null);
  assert.equal(r.peakWeekday, null);
  assert.equal(r.peakLunarPhase, null);
  assert.equal(r.peakElement, null);
  assert.equal(r.insights.length, 0);
});

test('buildPatternRadarReport fuses all 3 real streams and unlocks insights at threshold', () => {
  const checkIns: DailyCheckInEntry[] = [
    { dateIso: '2026-12-01', energy: 5, intent: 'launch', completedAt: '' }, // Tue
    { dateIso: '2026-12-08', energy: 5, intent: 'focus', completedAt: '' }, // Tue
    { dateIso: '2026-12-04', energy: 2, intent: 'restore', completedAt: '' }, // Fri
  ];
  const mirrorEntries: DecisionMirrorEntry[] = [
    {
      id: 'm1',
      dateIso: '2026-12-11', // Fri
      createdAt: '',
      commitment: 'test',
      goldenWindowLabel: 'Mão',
      goldenWindowTimeRange: '05:00-07:00',
      goldenWindowBranchIdx: 3,
      probabilityPct: 70,
      integrityHash: '0'.repeat(64),
      snapshot: {
        dayPillarCanChi: 'Giáp Tý',
        mode: 'focus',
        compositeScore: 68,
        personalDay: 1,
        universalDay: 1,
        transitSignVi: 'Nhân Mã',
        transitSignEn: 'Sagittarius',
      },
      review: { reviewedAt: '', completed: true, energy: 2, focus: 2, note: '' },
    },
  ];
  const sanctuaryLogs: SanctuarySessionLog[] = [
    {
      id: 's1',
      createdAt: '',
      dateIso: '2026-12-15', // Tue
      mode: 'focus',
      element: 'Thủy',
      durationSec: 600,
      calmBefore: 2,
      calmAfter: 5,
      focusAfter: 5,
    },
  ];

  const r = buildPatternRadarReport({ checkIns, mirrorEntries, sanctuaryLogs });
  assert.equal(r.totalObservations, PATTERN_MIN_PRELIMINARY);
  assert.equal(r.confidence, 'preliminary');
  assert.equal(r.uniqueDays, 5);
  assert.equal(r.sourcesCount['daily-pulse'], 3);
  assert.equal(r.sourcesCount['decision-mirror'], 1);
  assert.equal(r.sourcesCount.sanctuary, 1);
  assert.equal(r.peakWeekday?.key, 2); // Tuesday avg = 5.0
  assert.ok(r.insights.some((ins) => ins.dimension === 'weekday' && ins.direction === 'peak'));
  assert.ok(r.insights.some((ins) => ins.dimension === 'weekday' && ins.direction === 'dip'));
  const distinctElements = r.elements.filter((el) => el.count > 0).length;
  assert.ok(distinctElements >= 2, `Expected multiple day stem elements, got ${distinctElements}`);
});
