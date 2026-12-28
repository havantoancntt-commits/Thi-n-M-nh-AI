/**
 * Daily Morning (07:30) & Evening (21:00) Ritual Reminder Engine.
 * Respects user local timezone and quiet hours (default 22:00–07:00),
 * never nags once the evening reflection is already completed today,
 * and exports a recurring RFC 5545 .ics calendar file with OS-level VALARM alerts
 * so reminders fire reliably on iOS/Android even when the browser tab is closed.
 */

import type { Language } from '../types';

export interface DailyRitualSchedule {
  enabled: boolean;
  morningTime: string; // HH:MM (24h local time, default "07:30")
  eveningTime: string; // HH:MM (24h local time, default "21:00")
  respectQuietHours: boolean;
  quietStartHour: number; // 0..23 (default 22)
  quietEndHour: number; // 0..23 (default 7)
  lastMorningSentDate: string | null;
  lastEveningSentDate: string | null;
}

export const DEFAULT_RITUAL_SCHEDULE: DailyRitualSchedule = {
  enabled: false,
  morningTime: '07:30',
  eveningTime: '21:00',
  respectQuietHours: true,
  quietStartHour: 22,
  quietEndHour: 7,
  lastMorningSentDate: null,
  lastEveningSentDate: null,
};

const STORAGE_PREFIX = 'tm_ritual_schedule_v1_';
const WINDOW_DURATION_MINUTES = 180; // 3-hour delivery window if app is opened slightly after target time

export function computeRitualScheduleKey(userId: string | null): string {
  const safe = userId && userId.trim() ? userId.trim().slice(0, 64) : 'guest';
  return `${STORAGE_PREFIX}${safe}`;
}

export function normalizeTimeHHMM(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return fallback;
  }
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseTimeToMinutes(raw: string, fallbackMinutes: number): number {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return fallbackMinutes;
  }
  return hh * 60 + mm;
}

export function isWithinRitualQuietHours(
  nowMinutes: number,
  quietStartHour: number,
  quietEndHour: number
): boolean {
  const m = ((Math.floor(nowMinutes) % 1440) + 1440) % 1440;
  const start = (((Math.floor(quietStartHour) % 24) + 24) % 24) * 60;
  const end = (((Math.floor(quietEndHour) % 24) + 24) % 24) * 60;
  if (start === end) return false;
  if (start < end) {
    return m >= start && m < end;
  }
  return m >= start || m < end;
}

export function formatLocalDateIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export type DueRitualType = 'morning' | 'evening' | null;

/**
 * Pure check determining whether a morning or evening ritual reminder should fire right now.
 * Returns null if disabled, inside quiet hours, outside delivery window, or already completed/sent.
 */
export function evaluateDueRitualReminder(params: {
  now: Date;
  schedule: DailyRitualSchedule;
  eveningCompletedToday: boolean;
}): DueRitualType {
  const { now, schedule, eveningCompletedToday } = params;
  if (!schedule.enabled) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (
    schedule.respectQuietHours &&
    isWithinRitualQuietHours(nowMin, schedule.quietStartHour, schedule.quietEndHour)
  ) {
    return null;
  }

  const todayIso = formatLocalDateIso(now);
  const morningMin = parseTimeToMinutes(schedule.morningTime, 7 * 60 + 30);
  const eveningMin = parseTimeToMinutes(schedule.eveningTime, 21 * 60);

  if (
    schedule.lastEveningSentDate !== todayIso &&
    !eveningCompletedToday &&
    nowMin >= eveningMin &&
    nowMin < Math.min(1440, eveningMin + WINDOW_DURATION_MINUTES)
  ) {
    return 'evening';
  }

  if (
    schedule.lastMorningSentDate !== todayIso &&
    nowMin >= morningMin &&
    nowMin < Math.min(1440, morningMin + WINDOW_DURATION_MINUTES)
  ) {
    return 'morning';
  }

  return null;
}

export function loadRitualSchedule(storageKey: string): DailyRitualSchedule {
  if (typeof window === 'undefined') return { ...DEFAULT_RITUAL_SCHEDULE };
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { ...DEFAULT_RITUAL_SCHEDULE };
    const parsed = JSON.parse(raw) as Partial<DailyRitualSchedule>;
    return {
      enabled: Boolean(parsed.enabled),
      morningTime: normalizeTimeHHMM(parsed.morningTime, '07:30'),
      eveningTime: normalizeTimeHHMM(parsed.eveningTime, '21:00'),
      respectQuietHours: parsed.respectQuietHours !== false,
      quietStartHour:
        typeof parsed.quietStartHour === 'number' &&
        parsed.quietStartHour >= 0 &&
        parsed.quietStartHour <= 23
          ? Math.floor(parsed.quietStartHour)
          : 22,
      quietEndHour:
        typeof parsed.quietEndHour === 'number' &&
        parsed.quietEndHour >= 0 &&
        parsed.quietEndHour <= 23
          ? Math.floor(parsed.quietEndHour)
          : 7,
      lastMorningSentDate:
        typeof parsed.lastMorningSentDate === 'string' ? parsed.lastMorningSentDate : null,
      lastEveningSentDate:
        typeof parsed.lastEveningSentDate === 'string' ? parsed.lastEveningSentDate : null,
    };
  } catch {
    return { ...DEFAULT_RITUAL_SCHEDULE };
  }
}

export function saveRitualSchedule(storageKey: string, schedule: DailyRitualSchedule): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(schedule));
  } catch {
    // ignore storage quota errors
  }
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsTime(date: Date, timeHHMM: string, offsetMinutes = 0): string {
  const total = parseTimeToMinutes(timeHHMM, 7 * 60 + 30) + offsetMinutes;
  const clamped = Math.max(0, Math.min(1439, total));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

/**
 * Exports a recurring daily RFC 5545 .ics calendar file containing both Morning (07:30)
 * and Evening (21:00) reminders with OS-level VALARM notifications.
 */
export function generateRitualHabitICS(
  schedule: DailyRitualSchedule,
  lang: Language,
  now: Date = new Date()
): string {
  const isVi = lang === 'vi';
  const morning = normalizeTimeHHMM(schedule.morningTime, '07:30');
  const evening = normalizeTimeHHMM(schedule.eveningTime, '21:00');
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const baseUrl = 'https://thienmenhai.vercel.app';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Thien Menh AI//Daily Ritual Reminders//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(isVi ? 'Thiên Mệnh AI — Nhắc Sáng & Tối' : 'Thiên Mệnh AI — Daily Rituals')}`,
    'BEGIN:VEVENT',
    'UID:tm-morning-ritual@thienmenhai.vercel.app',
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsTime(now, morning, 0)}`,
    `DTEND:${formatIcsTime(now, morning, 15)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeIcs(isVi ? 'Thiên Mệnh AI — Xem Bản tin sáng & Giờ Vàng' : 'Thiên Mệnh AI — Morning Brief & Golden Hours')}`,
    `DESCRIPTION:${escapeIcs(
      isVi
        ? `Mở bản tin năng lượng sáng nay và chọn 1 khung Giờ Vàng: ${baseUrl}/?screen=dashboard`
        : `Open your morning energy brief and pick one Golden Window: ${baseUrl}/?screen=dashboard`
    )}`,
    `URL:${baseUrl}/?screen=dashboard`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(isVi ? 'Chào buổi sáng — Mở Bản tin Thiên Mệnh' : 'Good morning — Open Daily Brief')}`,
    'END:VALARM',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:tm-evening-ritual@thienmenhai.vercel.app',
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsTime(now, evening, 0)}`,
    `DTEND:${formatIcsTime(now, evening, 10)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeIcs(isVi ? 'Thiên Mệnh AI — Khép ngày 30 giây' : 'Thiên Mệnh AI — 30s Evening Reflection')}`,
    `DESCRIPTION:${escapeIcs(
      isVi
        ? `Dành 30 giây lưu tâm trạng & điều biết ơn để giữ Chuỗi Bình An: ${baseUrl}/?screen=dashboard#evening-reflection`
        : `Spend 30 seconds logging mood & gratitude to keep your Graceful Streak: ${baseUrl}/?screen=dashboard#evening-reflection`
    )}`,
    `URL:${baseUrl}/?screen=dashboard#evening-reflection`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(isVi ? 'Tới giờ Khép ngày 30 giây — Giữ Chuỗi Bình An' : 'Time for your 30s evening reflection')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function describeQuietHoursSuppression(
  schedule: DailyRitualSchedule,
  lang: Language
): string | null {
  if (!schedule.respectQuietHours) return null;
  const isVi = lang === 'vi';
  const morningMin = parseTimeToMinutes(schedule.morningTime, 7 * 60 + 30);
  const eveningMin = parseTimeToMinutes(schedule.eveningTime, 21 * 60);
  const mQuiet = isWithinRitualQuietHours(
    morningMin,
    schedule.quietStartHour,
    schedule.quietEndHour
  );
  const eQuiet = isWithinRitualQuietHours(
    eveningMin,
    schedule.quietStartHour,
    schedule.quietEndHour
  );
  if (!mQuiet && !eQuiet) return null;
  const qRange = `${String(schedule.quietStartHour).padStart(2, '0')}:00–${String(
    schedule.quietEndHour
  ).padStart(2, '0')}:00`;
  return isVi
    ? `Lưu ý: Giờ đã chọn đang rơi vào khung yên lặng (${qRange}), nên thông báo sẽ tự tạm tắt.`
    : `Note: Selected time falls inside quiet hours (${qRange}) and will be suppressed.`;
}
