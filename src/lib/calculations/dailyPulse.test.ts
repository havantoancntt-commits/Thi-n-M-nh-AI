import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDailyPulse, computeDailyStreak, formatDailyShareText } from './dailyPulse';
import { calculateBatTu } from './battu';
import { calculateNatalChart } from './astrology';
import type { BirthProfile } from '../types';

const SAMPLE_PROFILE: BirthProfile = {
  id: 'p1',
  userId: 'u1',
  label: 'Test',
  fullName: 'Nguyen Van A',
  inputType: 'solar',
  year: 1995,
  month: 5,
  day: 14,
  hour: 8,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Ho Chi Minh City',
  latitude: 10.7769,
  longitude: 106.7009,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('computeDailyPulse returns universal sky pulse without birth data', () => {
  const pulse = computeDailyPulse({ date: new Date(2026, 11, 26) });
  assert.equal(pulse.epistemicClass, 'SYMBOLIC');
  assert.equal(pulse.dateIso, '2026-12-26');
  assert.equal(pulse.personalDay, null);
  assert.ok(pulse.universalDay >= 1 && pulse.universalDay <= 9);
  assert.ok(pulse.compositeScore >= 35 && pulse.compositeScore <= 96);
  assert.equal(pulse.goldenWindows.length, 2);
});

test('computeDailyPulse personalizes Ten-God and Personal Day with real birth profile', () => {
  const batTu = calculateBatTu(SAMPLE_PROFILE, 2026);
  const natal = calculateNatalChart(SAMPLE_PROFILE);
  const pulse = computeDailyPulse({
    date: new Date(2026, 11, 26),
    birth: SAMPLE_PROFILE,
    batTu,
    natal,
  });
  assert.ok(pulse.tenGodWithUser && pulse.tenGodWithUser.length > 0);
  assert.ok(pulse.personalDay !== null && pulse.personalDay >= 1 && pulse.personalDay <= 9);
  assert.match(formatDailyShareText(pulse, 'vi', 'Nguyen Van A'), /Thiên Mệnh AI/);
  assert.match(formatDailyShareText(pulse, 'en', 'Nguyen Van A'), /Daily Pulse/);
});

test('computeDailyStreak calculates current streak, longest streak, and 14-day window', () => {
  const today = new Date(2026, 11, 26);
  const streak = computeDailyStreak(
    [
      { dateIso: '2026-12-20', energy: 4, intent: 'focus', completedAt: '' },
      { dateIso: '2026-12-21', energy: 5, intent: 'launch', completedAt: '' },
      { dateIso: '2026-12-24', energy: 3, intent: 'connect', completedAt: '' },
      { dateIso: '2026-12-25', energy: 4, intent: 'focus', completedAt: '' },
      { dateIso: '2026-12-26', energy: 5, intent: 'launch', completedAt: '' },
    ],
    today
  );
  assert.equal(streak.checkedInToday, true);
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 3);
  assert.equal(streak.totalCheckIns, 5);
  assert.equal(streak.last14Days.length, 14);
});

import {
  compute7DayPowerForecast,
  computeDayEnergyTimeline,
  computeNextSolarTermTransition,
  getGoldenWindowStatuses,
} from './dailyPulse';

test('computeDayEnergyTimeline returns 12 distinct branches with 2 golden windows and 1 current marker', () => {
  const pulse = computeDailyPulse({ date: new Date(2026, 11, 26) });
  const timeline = computeDayEnergyTimeline(pulse, 10);
  assert.equal(timeline.length, 12);
  assert.equal(timeline.filter((b) => b.isGolden).length, 2);
  assert.equal(timeline.filter((b) => b.isCurrent).length, 1);
  assert.equal(timeline.find((b) => b.isCurrent)?.branchIdx, 5); // 10:00 -> Giờ Tỵ
  assert.ok(timeline.every((b) => b.score >= 28 && b.score <= 98));
  assert.equal(pulse.doItemsVi.length, 3);
  assert.equal(pulse.avoidItemsVi.length, 2);
});

test('getGoldenWindowStatuses, next solar term, and 7-day forecast are deterministic and valid', () => {
  const date = new Date(2026, 11, 26, 8, 30, 0);
  const pulse = computeDailyPulse({ date });
  const statuses = getGoldenWindowStatuses(pulse, date);
  assert.equal(statuses.length, 2);
  assert.ok(statuses.every((s) => ['active', 'upcoming', 'passed'].includes(s.state)));

  const nextTerm = computeNextSolarTermTransition(date, 7);
  assert.ok(nextTerm !== null && nextTerm.daysAway >= 1 && nextTerm.daysAway <= 20);

  const forecast = compute7DayPowerForecast({ startDate: date });
  assert.equal(forecast.length, 7);
  assert.equal(forecast[0].isToday, true);
  assert.ok(forecast.every((d) => d.compositeScore >= 35 && d.compositeScore <= 96));
});

