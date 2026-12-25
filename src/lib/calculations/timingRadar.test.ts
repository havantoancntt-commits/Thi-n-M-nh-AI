import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBatTu } from './battu';
import { calculateNatalChart } from './astrology';
import { computeTimingRadar12Months, generateTimingRadarICS } from './timingRadar';
import type { BirthProfile } from '../types';

const sampleBirth: BirthProfile = {
  id: 'tr-1',
  userId: 'u-1',
  label: 'Test',
  fullName: 'Test Subject B',
  inputType: 'solar',
  year: 1992,
  month: 5,
  day: 14,
  hour: 10,
  minute: 0,
  timeCertainty: 'exact',
  genderConvention: 'female',
  birthPlace: 'Hà Nội',
  latitude: 21.0285,
  longitude: 105.8542,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-12-01T00:00:00.000Z',
};

test('computeTimingRadar12Months produces 12 bounded sequential months with valid modes', () => {
  const batTu = calculateBatTu(sampleBirth, 2026);
  const natal = calculateNatalChart(sampleBirth, new Date('2026-06-15T00:00:00Z'));
  const report = computeTimingRadar12Months({
    birth: sampleBirth,
    batTu,
    natal,
    startYear: 2026,
    startMonth: 1,
  });

  assert.equal(report.epistemicClass, 'SYMBOLIC');
  assert.equal(report.months.length, 12);
  assert.equal(report.months[0].month, 1);
  assert.equal(report.months[11].month, 12);

  for (const m of report.months) {
    assert.ok(m.easternScore >= 0 && m.easternScore <= 100);
    assert.ok(m.westernScore >= 0 && m.westernScore <= 100);
    assert.ok(m.numerologyScore >= 0 && m.numerologyScore <= 100);
    assert.ok(m.compositeScore >= 0 && m.compositeScore <= 100);
    assert.ok(m.personalMonth >= 1 && m.personalMonth <= 9);
    assert.ok(m.personalYear >= 1 && m.personalYear <= 9);
    assert.ok(['expand', 'focus', 'consolidate', 'rest'].includes(m.mode));
    assert.ok(['high', 'moderate', 'divergent'].includes(m.agreement));
  }

  const modeSum = Object.values(report.modeCounts).reduce((a, b) => a + b, 0);
  assert.equal(modeSum, 12);
  assert.ok(report.peakMonth.compositeScore >= report.restMonth.compositeScore);
});

test('computeTimingRadar12Months wraps across year boundary properly', () => {
  const batTu = calculateBatTu(sampleBirth, 2026);
  const natal = calculateNatalChart(sampleBirth, new Date('2026-06-15T00:00:00Z'));
  const report = computeTimingRadar12Months({
    birth: sampleBirth,
    batTu,
    natal,
    startYear: 2026,
    startMonth: 10,
  });

  assert.deepEqual(
    report.months.slice(0, 5).map((m) => `${m.year}-${m.month}`),
    ['2026-10', '2026-11', '2026-12', '2027-1', '2027-2']
  );
});

test('generateTimingRadarICS outputs valid RFC 5545 calendar with 12 VEVENT entries', () => {
  const batTu = calculateBatTu(sampleBirth, 2026);
  const natal = calculateNatalChart(sampleBirth, new Date('2026-06-15T00:00:00Z'));
  const report = computeTimingRadar12Months({
    birth: sampleBirth,
    batTu,
    natal,
    startYear: 2026,
    startMonth: 1,
  });
  const ics = generateTimingRadarICS(report, 'vi', 'Test Subject B');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
  const eventCount = (ics.match(/BEGIN:VEVENT/g) || []).length;
  assert.equal(eventCount, 12);
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20260101'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20260102'));
  assert.ok(ics.includes('UID:odf-timing-202601@thienmenh.ai'));
});
