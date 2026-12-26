/**
 * Exclusive Daily Executive Briefing utilities for Thiên Mệnh AI.
 * Provides RFC 5545 Calendar (.ics) export for daily Golden Windows & Briefing,
 * copyable Executive Brief formatting, and live Quiet-Hours schedule previews.
 */

import {
  DAILY_MODE_META,
  type DailyPulseReport,
  type SolarTermTransitionInfo,
} from '../calculations/dailyPulse';
import type { Language, NotificationPreferences } from '../types';
import { isWithinQuietHours } from './smartEngine';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIcsLocalDateTime(dateIso: string, hour: number, minute: number = 0): string {
  const clean = dateIso.replace(/-/g, '');
  return `${clean}T${pad2(hour)}${pad2(minute)}00`;
}

function parseRangeHours(timeRange: string): { startH: number; endH: number } {
  const match = timeRange.match(/(\d{2}):\d{2}\D+(\d{2}):\d{2}/);
  if (!match) return { startH: 9, endH: 11 };
  return { startH: Number(match[1]), endH: Number(match[2]) };
}

/**
 * Generates an RFC 5545 .ics calendar file containing today's Morning Executive
 * Briefing and both Golden Windows (Giờ Hoàng Đạo) with built-in OS VALARM reminders.
 */
export function generateDailyBriefingICS(
  pulse: DailyPulseReport,
  lang: Language,
  ownerName?: string,
  preferredHour: number = 7
): string {
  const isVi = lang === 'vi';
  const modeLabel = DAILY_MODE_META[pulse.mode][isVi ? 'vi' : 'en'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const briefHour = Math.max(5, Math.min(11, Math.floor(preferredHour)));
  const owner = ownerName ? ` (${ownerName})` : '';

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Thien Menh AI//Daily Executive Briefing//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(isVi ? 'Thiên Mệnh AI — Lịch Nhịp Ngày' : 'Thiên Mệnh AI — Daily Rhythm')}`,
  ];

  // Event 1: Morning Executive Briefing
  lines.push(
    'BEGIN:VEVENT',
    `UID:tm-brief-${pulse.dateIso}@thienmenhai.vercel.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsLocalDateTime(pulse.dateIso, briefHour, 0)}`,
    `DTEND:${formatIcsLocalDateTime(pulse.dateIso, briefHour, 20)}`,
    `SUMMARY:${escapeIcsText(
      isVi
        ? `Bản tin Thiên Mệnh: ${modeLabel} (${pulse.compositeScore}/100)`
        : `Daily Briefing: ${modeLabel} (${pulse.compositeScore}/100)`
    )}`,
    `DESCRIPTION:${escapeIcsText(
      isVi
        ? `${pulse.dayPillarCanChi} (${pulse.lunarDateLabel}) · ${pulse.transitSunSign.nameVi}${owner}\n${pulse.headlineVi}\nHành động 25 phút: ${pulse.microActionVi}\nCâu hỏi phản tư: "${pulse.reflectionQuestionVi}"`
        : `${pulse.dayPillarEn} · ${pulse.transitSunSign.nameEn}${owner}\n${pulse.headlineEn}\n25-min focus: ${pulse.microActionEn}\nReflection: "${pulse.reflectionQuestionEn}"`
    )}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(isVi ? 'Mở Bản tin Thiên Mệnh sáng nay' : 'Open today’s Daily Briefing')}`,
    'END:VALARM',
    'END:VEVENT'
  );

  // Events 2 & 3: Both Golden Windows
  pulse.goldenWindows.forEach((win, idx) => {
    const { startH, endH } = parseRangeHours(win.timeRange);
    const safeEnd = endH <= startH ? Math.min(23, startH + 2) : endH;
    lines.push(
      'BEGIN:VEVENT',
      `UID:tm-golden-${idx + 1}-${pulse.dateIso}@thienmenhai.vercel.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${formatIcsLocalDateTime(pulse.dateIso, startH, 0)}`,
      `DTEND:${formatIcsLocalDateTime(pulse.dateIso, safeEnd, 0)}`,
      `SUMMARY:${escapeIcsText(
        isVi
          ? `Giờ Hoàng Đạo #${idx + 1} (${win.branchVi}) — ${win.focusVi}`
          : `Golden Window #${idx + 1} (${win.branchEn}) — ${win.focusEn}`
      )}`,
      `DESCRIPTION:${escapeIcsText(
        isVi
          ? `Khung giờ ưu tiên cho ngày ${pulse.dayPillarCanChi} (${modeLabel}). Gợi ý: ${win.focusVi}.`
          : `Priority focus window for ${pulse.dayPillarEn} (${modeLabel}). Focus: ${win.focusEn}.`
      )}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(
        isVi
          ? `${win.branchVi} (${win.timeRange}) sắp bắt đầu trong 15 phút`
          : `${win.branchEn} (${win.timeRange}) starts in 15 minutes`
      )}`,
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(filename: string, content: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatExecutiveBriefingText(
  pulse: DailyPulseReport,
  lang: Language,
  nextTerm?: SolarTermTransitionInfo | null,
  ownerName?: string
): string {
  const isVi = lang === 'vi';
  const modeLabel = DAILY_MODE_META[pulse.mode][isVi ? 'vi' : 'en'];
  const dayNum = pulse.personalDay ?? pulse.universalDay;
  const who = ownerName ? ` — ${ownerName}` : '';

  if (isVi) {
    const termLine =
      nextTerm && nextTerm.daysAway <= 7
        ? `\nTiết khí sắp tới: ${nextTerm.termName} (còn ${nextTerm.daysAway} ngày · ${nextTerm.dateIso})`
        : '';
    return [
      `THIÊN MỆNH AI · BẢN TIN ĐIỀU HÀNH NGÀY ${pulse.dateIso}${who}`,
      `${pulse.weekdayVi} | ${pulse.dayPillarCanChi} (${pulse.lunarDateLabel}) | ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameVi} | Ngày số ${dayNum}`,
      `Chế độ năng lượng: ${modeLabel} (${pulse.compositeScore}/100 — Đông ${pulse.easternScore} · Tây ${pulse.westernScore} · Số ${pulse.numerologyScore})`,
      `Giờ Hoàng Đạo: ${pulse.goldenWindows[0].timeRange} (${pulse.goldenWindows[0].branchVi}) & ${pulse.goldenWindows[1].timeRange} (${pulse.goldenWindows[1].branchVi})${termLine}`,
      '',
      `ƯU TIÊN HÔM NAY:`,
      ...pulse.doItemsVi.map((d) => `• ${d}`),
      '',
      `NÊN TRÌ HOÃN:`,
      ...pulse.avoidItemsVi.map((a) => `• ${a}`),
      '',
      `Hành động 25 phút: ${pulse.microActionVi}`,
      `Câu hỏi phản tư: "${pulse.reflectionQuestionVi}"`,
      `Lưu ý: Lớp thông tin biểu tượng phục vụ tự nhận thức (thienmenhai.vercel.app).`,
    ].join('\n');
  }

  const termLine =
    nextTerm && nextTerm.daysAway <= 7
      ? `\nUpcoming Solar Term: ${nextTerm.termName} (in ${nextTerm.daysAway}d · ${nextTerm.dateIso})`
      : '';
  return [
    `THIÊN MỆNH AI · DAILY EXECUTIVE BRIEFING ${pulse.dateIso}${who}`,
    `${pulse.weekdayEn} | ${pulse.dayPillarEn} | ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameEn} | Day #${dayNum}`,
    `Energy Mode: ${modeLabel} (${pulse.compositeScore}/100 — East ${pulse.easternScore} · West ${pulse.westernScore} · Num ${pulse.numerologyScore})`,
    `Golden Windows: ${pulse.goldenWindows[0].timeRange} (${pulse.goldenWindows[0].branchEn}) & ${pulse.goldenWindows[1].timeRange} (${pulse.goldenWindows[1].branchEn})${termLine}`,
    '',
    `PRIORITY TODAY:`,
    ...pulse.doItemsEn.map((d) => `• ${d}`),
    '',
    `DEFER TODAY:`,
    ...pulse.avoidItemsEn.map((a) => `• ${a}`),
    '',
    `25-min Focus: ${pulse.microActionEn}`,
    `Reflection: "${pulse.reflectionQuestionEn}"`,
    `Note: Symbolic self-reflection layer (thienmenhai.vercel.app).`,
  ].join('\n');
}

export function computeNextScheduledAlertText(
  now: Date,
  prefs: NotificationPreferences,
  lang: Language
): string {
  const isVi = lang === 'vi';
  const h = now.getHours();
  const inQuiet = isWithinQuietHours(h, prefs);
  const prefH = pad2(Math.max(0, Math.min(23, Math.floor(prefs.preferredHour))));
  const qStart = pad2(Math.max(0, Math.min(23, Math.floor(prefs.quietStartHour))));
  const qEnd = pad2(Math.max(0, Math.min(23, Math.floor(prefs.quietEndHour))));

  if (inQuiet) {
    return isVi
      ? `Đang trong giờ yên lặng (${qStart}:00–${qEnd}:00). Bản tin kế tiếp dự kiến lúc ${prefH}:00.`
      : `Quiet hours active (${qStart}:00–${qEnd}:00). Next briefing scheduled at ${prefH}:00.`;
  }

  if (h < prefs.preferredHour) {
    return isVi
      ? `Sẵn sàng nhận nhắc nhở. Bản tin sáng hôm nay ưu tiên lúc ${prefH}:00.`
      : `Alerts active. Today’s morning briefing prioritized for ${prefH}:00.`;
  }

  return isVi
    ? `Đang mở nhận nhắc nhở (tối đa ${prefs.maxDailyAlerts} tin/ngày). Bản tin kế tiếp: ${prefH}:00 ngày mai.`
    : `Alerts active (cap ${prefs.maxDailyAlerts}/day). Next morning briefing: ${prefH}:00 tomorrow.`;
}
