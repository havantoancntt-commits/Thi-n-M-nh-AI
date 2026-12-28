import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RITUAL_SCHEDULE,
  describeQuietHoursSuppression,
  evaluateDueRitualReminder,
  generateRitualHabitICS,
  isWithinRitualQuietHours,
  normalizeTimeHHMM,
  type DailyRitualSchedule,
} from './dailyRitualReminder';

describe('dailyRitualReminder', () => {
  it('normalizes valid HH:MM times and falls back cleanly on invalid input', () => {
    assert.equal(normalizeTimeHHMM('7:30', '07:30'), '07:30');
    assert.equal(normalizeTimeHHMM('21:05', '21:00'), '21:05');
    assert.equal(normalizeTimeHHMM('25:99', '21:00'), '21:00');
    assert.equal(normalizeTimeHHMM('bad', '07:30'), '07:30');
  });

  it('handles overnight quiet hours (22:00–07:00) accurately', () => {
    assert.equal(isWithinRitualQuietHours(22 * 60, 22, 7), true);
    assert.equal(isWithinRitualQuietHours(2 * 60 + 30, 22, 7), true);
    assert.equal(isWithinRitualQuietHours(6 * 60 + 59, 22, 7), true);
    assert.equal(isWithinRitualQuietHours(7 * 60, 22, 7), false);
    assert.equal(isWithinRitualQuietHours(21 * 60 + 59, 22, 7), false);
  });

  it('fires morning and evening reminders inside their windows and suppresses duplicates', () => {
    const base: DailyRitualSchedule = {
      ...DEFAULT_RITUAL_SCHEDULE,
      enabled: true,
      morningTime: '07:30',
      eveningTime: '21:00',
    };
    const morningNow = new Date(2026, 11, 28, 7, 45, 0);
    assert.equal(
      evaluateDueRitualReminder({ now: morningNow, schedule: base, eveningCompletedToday: false }),
      'morning'
    );
    assert.equal(
      evaluateDueRitualReminder({
        now: morningNow,
        schedule: { ...base, lastMorningSentDate: '2026-12-28' },
        eveningCompletedToday: false,
      }),
      null
    );

    const eveningNow = new Date(2026, 11, 28, 21, 10, 0);
    assert.equal(
      evaluateDueRitualReminder({ now: eveningNow, schedule: base, eveningCompletedToday: false }),
      'evening'
    );
    // Already closed today -> never nags
    assert.equal(
      evaluateDueRitualReminder({ now: eveningNow, schedule: base, eveningCompletedToday: true }),
      null
    );
    // Quiet hours suppression
    const quietNow = new Date(2026, 11, 28, 22, 30, 0);
    assert.equal(
      evaluateDueRitualReminder({ now: quietNow, schedule: base, eveningCompletedToday: false }),
      null
    );
  });

  it('warns when a chosen reminder time overlaps quiet hours', () => {
    const msgVi = describeQuietHoursSuppression(
      { ...DEFAULT_RITUAL_SCHEDULE, enabled: true, eveningTime: '22:30' },
      'vi'
    );
    assert.ok(msgVi?.includes('22:00–07:00'));
    assert.equal(
      describeQuietHoursSuppression({ ...DEFAULT_RITUAL_SCHEDULE, enabled: true }, 'vi'),
      null
    );
  });

  it('exports recurring daily RFC 5545 ICS calendar with morning and evening VALARMs', () => {
    const ics = generateRitualHabitICS(
      { ...DEFAULT_RITUAL_SCHEDULE, enabled: true, morningTime: '07:30', eveningTime: '21:00' },
      'vi',
      new Date(2026, 11, 28, 8, 0, 0)
    );
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('RRULE:FREQ=DAILY'));
    assert.ok(ics.includes('T073000'));
    assert.ok(ics.includes('T210000'));
    assert.ok(ics.includes('BEGIN:VALARM'));
    assert.ok(ics.includes('#evening-reflection'));
  });
});
