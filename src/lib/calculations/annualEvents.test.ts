import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpcomingAnnualEvents,
  formatCountdownParts,
  generateAnnualEventsICS,
} from './annualEvents';
import type { BirthProfile, PredictionRecord } from '../types';

const sampleBirth: BirthProfile = {
  id: 'b1',
  userId: 'u1',
  label: 'Main',
  fullName: 'Nguyen Minh Anh',
  inputType: 'solar',
  year: 1992,
  month: 7,
  day: 14,
  hour: 9,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Ho Chi Minh City',
  latitude: 10.7769,
  longitude: 106.7009,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00Z',
};

test('buildUpcomingAnnualEvents NEVER returns past events and sorts strictly ascending', () => {
  const nowMs = Date.parse('2026-12-30T10:23:00Z');
  const events = buildUpcomingAnnualEvents({ nowMs });
  assert.ok(events.length > 20, `expected >20 upcoming events, got ${events.length}`);

  for (let i = 0; i < events.length; i++) {
    assert.ok(events[i].timestampMs > nowMs, `event ${events[i].id} must be strictly in the future`);
    if (i > 0) {
      assert.ok(
        events[i].timestampMs >= events[i - 1].timestampMs,
        `events must be sorted ascending: ${events[i - 1].id} vs ${events[i].id}`
      );
    }
  }

  // Christmas 2026 MUST be excluded on Dec 30, 2026
  assert.equal(events.some((e) => e.id === 'solar-christmas-2026'), false);
  // New Year 2027 MUST be included
  assert.equal(events.some((e) => e.id === 'solar-new-year-2027'), true);
});

test('computes exact Tết Đinh Mùi 2027 (2027-02-06) and Lập Xuân / Xuân Phân 2027', () => {
  const nowMs = Date.parse('2026-12-30T10:23:00Z');
  const events = buildUpcomingAnnualEvents({ nowMs });

  const tet2027 = events.find((e) => e.id === 'lunar-tet-nguyen-dan-2027');
  assert.ok(tet2027, 'missing Tết 2027');
  assert.equal(tet2027.solarDateIso, '2027-02-06');

  const lapXuan2027 = events.find((e) => e.titleVi === 'Tiết Lập Xuân');
  assert.ok(lapXuan2027, 'missing Lập Xuân 2027');
  assert.ok(
    lapXuan2027.solarDateIso === '2027-02-04' || lapXuan2027.solarDateIso === '2027-02-03',
    `unexpected Lập Xuân date: ${lapXuan2027.solarDateIso}`
  );

  const xuanPhan2027 = events.find((e) => e.titleVi === 'Tiết Xuân Phân');
  assert.ok(xuanPhan2027, 'missing Xuân Phân 2027');
  assert.ok(
    xuanPhan2027.solarDateIso === '2027-03-20' || xuanPhan2027.solarDateIso === '2027-03-21',
    `unexpected Xuân Phân date: ${xuanPhan2027.solarDateIso}`
  );
});

test('includes personal birthday & pending prediction only when provided, skipping past/verified ones', () => {
  const nowMs = Date.parse('2026-12-30T10:23:00Z');
  const emptyEvents = buildUpcomingAnnualEvents({ nowMs });
  assert.equal(emptyEvents.filter((e) => e.category === 'personal').length, 0);

  const preds: PredictionRecord[] = [
    {
      predictionId: 'p-future',
      userId: 'u1',
      predictionCategory: 'career',
      targetEvent: 'Ra mắt dự án nghiên cứu',
      successDefinition: 'Hoàn tất phiên bản 1.0',
      predictionProbability: 0.72,
      baselineProbability: 0.5,
      forecastHorizonDays: 90,
      targetDueDate: '2027-03-15',
      evidenceSnapshot: '',
      assumptions: [],
      uncertaintyFactors: [],
      verificationMethod: 'link',
      scenarios: [
        { label: 'OPTIMISTIC', title: 'Tốt', description: '', probabilityShare: 30, triggers: [] },
        { label: 'BASELINE', title: 'Cơ sở', description: '', probabilityShare: 50, triggers: [] },
        { label: 'ADVERSE', title: 'Thận trọng', description: '', probabilityShare: 20, triggers: [] },
      ],
      modelVersion: '1.0',
      integrityHash: 'abc',
      epistemicClass: 'PROBABILISTIC',
      createdAt: '2026-12-29T00:00:00Z',
      lockedAt: '2026-12-29T00:00:00Z',
    },
    {
      predictionId: 'p-past',
      userId: 'u1',
      predictionCategory: 'career',
      targetEvent: 'Quá hạn cũ',
      successDefinition: '',
      predictionProbability: 0.5,
      baselineProbability: 0.5,
      forecastHorizonDays: 30,
      targetDueDate: '2026-10-01',
      evidenceSnapshot: '',
      assumptions: [],
      uncertaintyFactors: [],
      verificationMethod: 'link',
      scenarios: [
        { label: 'OPTIMISTIC', title: 'Tốt', description: '', probabilityShare: 30, triggers: [] },
        { label: 'BASELINE', title: 'Cơ sở', description: '', probabilityShare: 50, triggers: [] },
        { label: 'ADVERSE', title: 'Thận trọng', description: '', probabilityShare: 20, triggers: [] },
      ],
      modelVersion: '1.0',
      integrityHash: 'def',
      epistemicClass: 'PROBABILISTIC',
      createdAt: '2026-09-01T00:00:00Z',
      lockedAt: '2026-09-01T00:00:00Z',
    },
  ];

  const withPersonal = buildUpcomingAnnualEvents({ nowMs, birth: sampleBirth, predictions: preds });
  const bday = withPersonal.find((e) => e.id === 'personal-birthday-2027');
  assert.ok(bday, 'missing 2027 birthday');
  assert.equal(bday.solarDateIso, '2027-07-14');
  assert.equal(withPersonal.some((e) => e.id === 'pred-due-p-future'), true);
  assert.equal(withPersonal.some((e) => e.id === 'pred-due-p-past'), false);
});

test('formatCountdownParts never returns negative values and formats RFC 5545 ICS cleanly', () => {
  const past = formatCountdownParts(1000, 5000);
  assert.equal(past.totalMs, 0);
  assert.equal(past.days, 0);
  assert.equal(past.seconds, 0);

  const twoDays = formatCountdownParts(1000 + (2 * 86400 + 3 * 3600 + 15 * 60 + 42) * 1000, 1000);
  assert.equal(twoDays.days, 2);
  assert.equal(twoDays.hours, 3);
  assert.equal(twoDays.minutes, 15);
  assert.equal(twoDays.seconds, 42);
  assert.equal(twoDays.isThisWeek, true);

  const nowMs = Date.parse('2026-12-30T10:23:00Z');
  const sample = buildUpcomingAnnualEvents({ nowMs }).slice(0, 2);
  const ics = generateAnnualEventsICS(sample, 'vi');
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
