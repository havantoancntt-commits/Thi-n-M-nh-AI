import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIRROR_MIN_DAYS_FOR_INSIGHTS,
  buildCanonicalMirrorPayload,
  computeDecisionMirrorStats,
  createLockedMirrorEntry,
  formatWeeklyMirrorShareText,
  getDecisionMirrorStatusForDate,
  type DecisionMirrorEntry,
  type LockableMirrorPayload,
} from './decisionMirror';

function makeBasePayload(overrides: Partial<LockableMirrorPayload> = {}): LockableMirrorPayload {
  return {
    dateIso: '2026-12-27',
    createdAt: '2026-12-27T01:30:00.000Z',
    commitment: 'Hoàn tất bản đề xuất chiến lược quý 1',
    goldenWindowLabel: 'Tỵ',
    goldenWindowTimeRange: '09:00–11:00',
    goldenWindowBranchIdx: 5,
    probabilityPct: 75,
    snapshot: {
      dayPillarCanChi: 'Giáp Tý',
      mode: 'focus',
      compositeScore: 78,
      personalDay: 4,
      universalDay: 1,
      transitSignVi: 'Ma Kết',
      transitSignEn: 'Capricorn',
    },
    ...overrides,
  };
}

function makeReviewedEntry(
  dayOffset: number,
  opts: {
    completed: boolean;
    probabilityPct: number;
    compositeScore: number;
    focus: 1 | 2 | 3 | 4 | 5;
    energy: 1 | 2 | 3 | 4 | 5;
    branchIdx?: number;
    branchLabel?: string;
    timeRange?: string;
  }
): DecisionMirrorEntry {
  const dt = new Date(Date.UTC(2026, 11, 27 + dayOffset));
  const dateIso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
  return {
    id: `dm-${dateIso}`,
    dateIso,
    createdAt: `${dateIso}T01:00:00.000Z`,
    commitment: `Task ${dateIso}`,
    goldenWindowLabel: opts.branchLabel ?? 'Tỵ',
    goldenWindowTimeRange: opts.timeRange ?? '09:00–11:00',
    goldenWindowBranchIdx: opts.branchIdx ?? 5,
    probabilityPct: opts.probabilityPct,
    integrityHash: 'a'.repeat(64),
    snapshot: {
      dayPillarCanChi: 'Giáp Tý',
      mode: 'focus',
      compositeScore: opts.compositeScore,
      personalDay: 4,
      universalDay: 1,
      transitSignVi: 'Ma Kết',
      transitSignEn: 'Capricorn',
    },
    review: {
      reviewedAt: `${dateIso}T14:00:00.000Z`,
      completed: opts.completed,
      energy: opts.energy,
      focus: opts.focus,
      note: '',
    },
  };
}

test('createLockedMirrorEntry produces deterministic 64-char SHA-256 hash and detects tampering', async () => {
  const p1 = makeBasePayload();
  const p2 = makeBasePayload({ commitment: 'Hoàn tất bản đề xuất chiến lược quý 2' });
  const p3 = makeBasePayload({ probabilityPct: 76 });

  assert.equal(buildCanonicalMirrorPayload(p1), buildCanonicalMirrorPayload(makeBasePayload()));
  const e1a = await createLockedMirrorEntry(p1);
  const e1b = await createLockedMirrorEntry(p1);
  const e2 = await createLockedMirrorEntry(p2);
  const e3 = await createLockedMirrorEntry(p3);

  assert.match(e1a.integrityHash, /^[a-f0-9]{64}$/);
  assert.equal(e1a.integrityHash, e1b.integrityHash);
  assert.notEqual(e1a.integrityHash, e2.integrityHash);
  assert.notEqual(e1a.integrityHash, e3.integrityHash);
});

test('computeDecisionMirrorStats stays strictly honest when n < 7', () => {
  const emptyStats = computeDecisionMirrorStats([], new Date(2026, 11, 27, 10, 0));
  assert.equal(emptyStats.totalReviewed, 0);
  assert.equal(emptyStats.readyForInsights, false);
  assert.equal(emptyStats.calibrationBias, 'insufficient');
  assert.equal(emptyStats.scoreFocusCorrelation, null);
  assert.equal(emptyStats.bestWindow, null);
  assert.equal(emptyStats.completionRate, null);

  const sixEntries = Array.from({ length: 6 }, (_, i) =>
    makeReviewedEntry(-i, {
      completed: i % 2 === 0,
      probabilityPct: 80,
      compositeScore: 60 + i * 5,
      focus: (i % 5 + 1) as 1 | 2 | 3 | 4 | 5,
      energy: 3,
    })
  );
  const sixStats = computeDecisionMirrorStats(sixEntries, new Date(2026, 11, 27, 21, 0));
  assert.equal(sixStats.totalReviewed, 6);
  assert.equal(sixStats.readyForInsights, false);
  assert.equal(sixStats.minDaysRequired, MIRROR_MIN_DAYS_FOR_INSIGHTS);
  assert.equal(sixStats.calibrationBias, 'insufficient');
  assert.equal(sixStats.scoreFocusCorrelation, null);
  assert.equal(sixStats.bestWindow, null);
  assert.equal(sixStats.currentStreak, 6);
  assert.equal(sixStats.completionRate, 0.5);
});

test('computeDecisionMirrorStats unlocks Brier, bias, Pearson r, and best window at n >= 7', () => {
  // Perfectly correlated score -> focus, strongly overconfident (90% forecast, 2/7 = 28.6% done)
  const entries = [
    makeReviewedEntry(0, { completed: true, probabilityPct: 90, compositeScore: 90, focus: 5, energy: 5, branchIdx: 5, branchLabel: 'Tỵ', timeRange: '09:00–11:00' }),
    makeReviewedEntry(-1, { completed: true, probabilityPct: 90, compositeScore: 80, focus: 4, energy: 4, branchIdx: 5, branchLabel: 'Tỵ', timeRange: '09:00–11:00' }),
    makeReviewedEntry(-2, { completed: false, probabilityPct: 90, compositeScore: 70, focus: 3, energy: 3, branchIdx: 5, branchLabel: 'Tỵ', timeRange: '09:00–11:00' }),
    makeReviewedEntry(-3, { completed: false, probabilityPct: 90, compositeScore: 60, focus: 2, energy: 2, branchIdx: 7, branchLabel: 'Mùi', timeRange: '13:00–15:00' }),
    makeReviewedEntry(-4, { completed: false, probabilityPct: 90, compositeScore: 50, focus: 1, energy: 2, branchIdx: 7, branchLabel: 'Mùi', timeRange: '13:00–15:00' }),
    makeReviewedEntry(-5, { completed: false, probabilityPct: 90, compositeScore: 60, focus: 2, energy: 2, branchIdx: 7, branchLabel: 'Mùi', timeRange: '13:00–15:00' }),
    makeReviewedEntry(-6, { completed: false, probabilityPct: 90, compositeScore: 70, focus: 3, energy: 3, branchIdx: 2, branchLabel: 'Dần', timeRange: '03:00–05:00' }),
  ];

  const stats = computeDecisionMirrorStats(entries, new Date(2026, 11, 27, 21, 0));
  assert.equal(stats.readyForInsights, true);
  assert.equal(stats.currentStreak, 7);
  assert.equal(stats.longestStreak, 7);
  assert.equal(stats.calibrationBias, 'overconfident');
  assert.ok((stats.biasGapPts ?? 0) > 50);
  // Brier = (2 * 0.1^2 + 5 * 0.9^2) / 7 = (0.02 + 4.05) / 7 = 0.581
  assert.equal(stats.brierScore, 0.581);
  assert.equal(stats.scoreFocusCorrelation, 1);
  assert.equal(stats.bestWindow?.label, 'Tỵ');
  assert.equal(stats.bestWindow?.count, 3);
  assert.equal(stats.bestWindow?.avgFocus, 4);
});

test('computeDecisionMirrorStats detects underconfidence, calibrated bias, and broken streaks', () => {
  const underEntries = Array.from({ length: 7 }, (_, i) =>
    makeReviewedEntry(-i - (i >= 2 ? 2 : 0), {
      completed: true,
      probabilityPct: 50,
      compositeScore: 70, // constant -> Pearson r must be null (no division by zero)
      focus: 4,
      energy: 4,
    })
  );
  const underStats = computeDecisionMirrorStats(underEntries, new Date(2026, 11, 27, 21, 0));
  assert.equal(underStats.calibrationBias, 'underconfident');
  assert.equal(underStats.scoreFocusCorrelation, null);
  assert.equal(underStats.currentStreak, 2);
  assert.equal(underStats.longestStreak, 5);

  const calibratedEntries = [
    makeReviewedEntry(0, { completed: true, probabilityPct: 70, compositeScore: 80, focus: 4, energy: 4 }),
    makeReviewedEntry(-1, { completed: true, probabilityPct: 70, compositeScore: 78, focus: 4, energy: 4 }),
    makeReviewedEntry(-2, { completed: true, probabilityPct: 70, compositeScore: 75, focus: 4, energy: 3 }),
    makeReviewedEntry(-3, { completed: true, probabilityPct: 70, compositeScore: 72, focus: 3, energy: 3 }),
    makeReviewedEntry(-4, { completed: true, probabilityPct: 70, compositeScore: 70, focus: 3, energy: 3 }),
    makeReviewedEntry(-5, { completed: false, probabilityPct: 70, compositeScore: 60, focus: 2, energy: 2 }),
    makeReviewedEntry(-6, { completed: false, probabilityPct: 70, compositeScore: 55, focus: 2, energy: 2 }),
  ];
  const calStats = computeDecisionMirrorStats(calibratedEntries, new Date(2026, 11, 27, 21, 0));
  assert.equal(calStats.calibrationBias, 'calibrated');
});

test('getDecisionMirrorStatusForDate and formatWeeklyMirrorShareText behave accurately', async () => {
  const locked = await createLockedMirrorEntry(makeBasePayload({ dateIso: '2026-12-27' }));
  assert.equal(getDecisionMirrorStatusForDate([], '2026-12-27'), 'none');
  assert.equal(getDecisionMirrorStatusForDate([locked], '2026-12-27'), 'locked_pending_review');

  const reviewed: DecisionMirrorEntry = {
    ...locked,
    review: {
      reviewedAt: '2026-12-27T14:00:00.000Z',
      completed: true,
      energy: 4,
      focus: 5,
      note: 'Tập trung tốt',
    },
  };
  assert.equal(getDecisionMirrorStatusForDate([reviewed], '2026-12-27'), 'reviewed');

  const insufficientTextVi = formatWeeklyMirrorShareText(
    computeDecisionMirrorStats([reviewed], new Date(2026, 11, 27, 21, 0)),
    'vi',
    'Prof.TOAN'
  );
  assert.match(insufficientTextVi, /1\/7 ngày/);
  assert.match(insufficientTextVi, /không hiển thị số ảo/);
  assert.doesNotMatch(insufficientTextVi, /r = /);

  const insufficientTextEn = formatWeeklyMirrorShareText(
    computeDecisionMirrorStats([reviewed], new Date(2026, 11, 27, 21, 0)),
    'en'
  );
  assert.match(insufficientTextEn, /1\/7 days/);
  assert.match(insufficientTextEn, /zero simulated metrics/);
});
