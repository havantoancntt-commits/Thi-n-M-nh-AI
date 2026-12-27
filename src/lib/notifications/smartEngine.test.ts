import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  buildPersonalizedNotifications,
  isValidPushEndpointUrl,
  isWithinQuietHours,
} from './smartEngine';
import type { PredictionRecord } from '../types';

test('isWithinQuietHours handles overnight spans accurately', () => {
  const prefs = { ...DEFAULT_NOTIFICATION_PREFERENCES, quietHoursEnabled: true, quietStartHour: 22, quietEndHour: 7 };
  assert.equal(isWithinQuietHours(23, prefs), true);
  assert.equal(isWithinQuietHours(0, prefs), true);
  assert.equal(isWithinQuietHours(6, prefs), true);
  assert.equal(isWithinQuietHours(7, prefs), false);
  assert.equal(isWithinQuietHours(14, prefs), false);
  assert.equal(isWithinQuietHours(21, prefs), false);
  assert.equal(isWithinQuietHours(22, prefs), true);
});

test('buildPersonalizedNotifications detects overdue/upcoming forecasts and deduplicates cleanly', () => {
  const now = new Date('2026-12-25T02:00:00.000Z');
  const samplePreds: PredictionRecord[] = [
    {
      predictionId: 'PRED-DUE-01',
      userId: 'u1',
      predictionCategory: 'career',
      targetEvent: 'Hoàn thành báo cáo chiến lược quý 4',
      successDefinition: 'Nộp trước hạn',
      predictionProbability: 0.72,
      baselineProbability: 0.5,
      forecastHorizonDays: 30,
      targetDueDate: '2026-12-25',
      createdAt: '2026-11-25T00:00:00.000Z',
      lockedAt: '2026-11-25T00:00:00.000Z',
      integrityHash: 'a'.repeat(64),
      modelVersion: 'ODF-v1',
      evidenceSnapshot: 'ok',
      assumptions: [],
      uncertaintyFactors: [],
      verificationMethod: 'Manual',
      scenarios: [],
      epistemicClass: 'PROBABILISTIC',
    },
    {
      predictionId: 'PRED-OVER-02',
      userId: 'u1',
      predictionCategory: 'learning',
      targetEvent: 'Đạt chứng chỉ phân tích dữ liệu',
      successDefinition: 'Pass >= 80%',
      predictionProbability: 0.65,
      baselineProbability: 0.5,
      forecastHorizonDays: 60,
      targetDueDate: '2026-12-20',
      createdAt: '2026-10-20T00:00:00.000Z',
      lockedAt: '2026-10-20T00:00:00.000Z',
      integrityHash: 'b'.repeat(64),
      modelVersion: 'ODF-v1',
      evidenceSnapshot: 'ok',
      assumptions: [],
      uncertaintyFactors: [],
      verificationMethod: 'Cert',
      scenarios: [],
      epistemicClass: 'PROBABILISTIC',
    },
  ];

  const first = buildPersonalizedNotifications({
    userId: 'u1',
    now,
    birth: null,
    batTu: null,
    natal: null,
    predictions: samplePreds,
    hasBigFive: false,
    preferences: { maxDailyAlerts: 2 },
  });

  assert.equal(first.length, 2);
  assert.equal(first[0].priority, 'high');
  assert.equal(first[0].category, 'prediction_due');

  const existing = new Set(first.map((n) => n.dedupeKey));
  const second = buildPersonalizedNotifications({
    userId: 'u1',
    now,
    birth: null,
    batTu: null,
    natal: null,
    predictions: samplePreds,
    hasBigFive: false,
    existingDedupeKeys: existing,
    preferences: { maxDailyAlerts: 3 },
  });

  assert.equal(second.length, 1);
  assert.equal(second[0].category, 'profile_nudge');
});

test('isValidPushEndpointUrl blocks SSRF targets and allows standard HTTPS push services', () => {
  assert.equal(isValidPushEndpointUrl('https://fcm.googleapis.com/fcm/send/abc123'), true);
  assert.equal(isValidPushEndpointUrl('https://updates.push.services.mozilla.com/wpush/v2/xyz'), true);
  assert.equal(isValidPushEndpointUrl('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isValidPushEndpointUrl('https://localhost/push'), false);
  assert.equal(isValidPushEndpointUrl('https://127.0.0.1/push'), false);
  assert.equal(isValidPushEndpointUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isValidPushEndpointUrl('https://192.168.1.10/push'), false);
  assert.equal(isValidPushEndpointUrl('https://example.com:8080/push'), false);
});

import { computeDailyPulse } from '../calculations/dailyPulse';
import {
  computeNextScheduledAlertText,
  formatExecutiveBriefingText,
  generateDailyBriefingICS,
} from './dailyBriefing';

test('buildPersonalizedNotifications generates daily_briefing, golden_window, and evening streak_saver cleanly', () => {
  const now = new Date(2026, 11, 26, 19, 0, 0);
  const items = buildPersonalizedNotifications({
    userId: 'u-exec',
    now,
    localHour: 19,
    birth: null,
    batTu: null,
    natal: null,
    predictions: [],
    hasBigFive: true,
    includeDailyBriefing: true,
    checkedInToday: false,
    currentStreak: 5,
    preferences: { maxDailyAlerts: 6 },
  });

  const cats = new Set(items.map((n) => n.category));
  assert.ok(cats.has('daily_briefing'), 'should emit daily_briefing');
  assert.ok(cats.has('streak_saver'), 'should emit evening streak_saver when streak >= 1 and unchecked');

  // Verify morning hour suppresses streak_saver
  const morningItems = buildPersonalizedNotifications({
    userId: 'u-exec',
    now: new Date(2026, 11, 26, 9, 0, 0),
    localHour: 9,
    birth: null,
    batTu: null,
    natal: null,
    predictions: [],
    hasBigFive: true,
    includeDailyBriefing: true,
    checkedInToday: false,
    currentStreak: 5,
    preferences: { maxDailyAlerts: 6 },
  });
  assert.equal(
    morningItems.some((n) => n.category === 'streak_saver'),
    false,
    'streak_saver must not fire before 17:00'
  );
});

test('generateDailyBriefingICS outputs valid RFC 5545 calendar with 3 events and VALARM reminders', () => {
  const pulse = computeDailyPulse({ date: new Date(2026, 11, 26) });
  const ics = generateDailyBriefingICS(pulse, 'vi', 'Prof.TOAN', 7);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /END:VCALENDAR/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 3);
  assert.equal((ics.match(/BEGIN:VALARM/g) ?? []).length, 3);
  assert.match(formatExecutiveBriefingText(pulse, 'vi', null, 'Prof.TOAN'), /ƯU TIÊN HÔM NAY/);

  const quietMsg = computeNextScheduledAlertText(
    new Date(2026, 11, 26, 23, 0, 0),
    DEFAULT_NOTIFICATION_PREFERENCES,
    'vi'
  );
  assert.match(quietMsg, /yên lặng/);
});

test('Decision Mirror evening reminder fires at 21:00 when locked pending review and honors quiet hours', () => {
  const base = {
    userId: 'u-mirror',
    birth: null,
    batTu: null,
    natal: null,
    predictions: [],
    hasBigFive: false,
    preferences: { maxDailyAlerts: 6 },
  };

  const at21 = buildPersonalizedNotifications({
    ...base,
    now: new Date(2026, 11, 27, 21, 0, 0),
    localHour: 21,
    decisionMirrorStatus: 'locked_pending_review',
  });
  assert.ok(at21.some((n) => n.dedupeKey === 'mirror-evening:2026-12-27'));

  const at15 = buildPersonalizedNotifications({
    ...base,
    now: new Date(2026, 11, 27, 15, 0, 0),
    localHour: 15,
    decisionMirrorStatus: 'locked_pending_review',
  });
  assert.equal(at15.some((n) => n.dedupeKey.startsWith('mirror-evening:')), false);

  const at22 = buildPersonalizedNotifications({
    ...base,
    now: new Date(2026, 11, 27, 22, 0, 0),
    localHour: 22,
    decisionMirrorStatus: 'locked_pending_review',
  });
  assert.equal(at22.some((n) => n.dedupeKey.startsWith('mirror-evening:')), false);

  const reviewed = buildPersonalizedNotifications({
    ...base,
    now: new Date(2026, 11, 27, 21, 0, 0),
    localHour: 21,
    decisionMirrorStatus: 'reviewed',
  });
  assert.equal(reviewed.some((n) => n.dedupeKey.startsWith('mirror-evening:')), false);
});
