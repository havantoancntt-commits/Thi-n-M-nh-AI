/**
 * Pure Deterministic Smart Notification Engine for Thiên Mệnh AI.
 * Generates accurate, non-fearful, deduplicated alerts per user based on
 * real locked predictions, astronomical solar-term timing rhythm, and calibration bias.
 * Complies with Decree 147/2024 (strictly SYMBOLIC / PROBABILISTIC framing).
 */

import type { BatTuChart } from '../calculations/battu';
import type { NatalChart } from '../calculations/astrology';
import { TIMING_MODE_META, computeTimingRadar12Months } from '../calculations/timingRadar';
import { computeCalibrationPassport } from '../forecast/calibration';
import {
  DAILY_MODE_META,
  computeDailyPulse,
  computeNextSolarTermTransition,
  getGoldenWindowStatuses,
} from '../calculations/dailyPulse';
import type {
  BirthProfile,
  NotificationItem,
  NotificationPreferences,
  NotificationPriority,
  PredictionRecord,
} from '../types';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: false,
  dailyBriefing: true,
  goldenWindow: true,
  streakSaver: true,
  predictionDue: true,
  solarTerm: true,
  calibrationCheck: true,
  profileNudge: true,
  adminAnnouncements: true,
  quietHoursEnabled: true,
  quietStartHour: 22,
  quietEndHour: 7,
  preferredHour: 7,
  maxDailyAlerts: 4,
  updatedAt: new Date(0).toISOString(),
};

/**
 * Returns true if the given local hour (0..23) falls within configured quiet hours.
 * Correctly handles overnight spans such as 22 -> 7.
 */
export function isWithinQuietHours(hour: number, prefs: NotificationPreferences): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const start = ((Math.floor(prefs.quietStartHour) % 24) + 24) % 24;
  const end = ((Math.floor(prefs.quietEndHour) % 24) + 24) % 24;
  if (start === end) return false;
  if (start < end) {
    return h >= start && h < end;
  }
  return h >= start || h < end;
}

const PRIORITY_RANK: Record<NotificationPriority, number> = {
  high: 3,
  normal: 2,
  low: 1,
};

function dayDiffUtc(fromIso: Date, dueDateStr: string): number | null {
  const parsed = Date.parse(dueDateStr);
  if (Number.isNaN(parsed)) return null;
  const startUtc = Date.UTC(fromIso.getUTCFullYear(), fromIso.getUTCMonth(), fromIso.getUTCDate());
  const due = new Date(parsed);
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  return Math.round((dueUtc - startUtc) / 86_400_000);
}

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface SmartNotificationInput {
  userId: string;
  now?: Date;
  localHour?: number;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  natal: NatalChart | null;
  predictions: PredictionRecord[];
  hasBigFive: boolean;
  includeDailyBriefing?: boolean;
  checkedInToday?: boolean;
  currentStreak?: number;
  decisionMirrorStatus?: 'none' | 'locked_pending_review' | 'reviewed';
  preferences?: Partial<NotificationPreferences>;
  existingDedupeKeys?: Set<string>;
}

/**
 * Computes candidate smart notifications for one user with strict deduplication
 * and daily frequency capping.
 */
export function buildPersonalizedNotifications(
  input: SmartNotificationInput
): Omit<NotificationItem, 'id'>[] {
  const now = input.now ?? new Date();
  const prefs: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(input.preferences ?? {}),
  };
  const existing = input.existingDedupeKeys ?? new Set<string>();
  const nowIso = now.toISOString();
  const dayKey = localDateKey(now);
  const ymKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const candidates: Omit<NotificationItem, 'id'>[] = [];
  const hourNow = typeof input.localHour === 'number' ? input.localHour : now.getHours();

  const pushCandidate = (
    item: Omit<NotificationItem, 'id' | 'userId' | 'createdAt' | 'readAt' | 'dismissedAt' | 'senderRole'>
  ) => {
    if (existing.has(item.dedupeKey)) return;
    candidates.push({
      ...item,
      userId: input.userId,
      createdAt: nowIso,
      readAt: null,
      dismissedAt: null,
      senderRole: 'system',
    });
  };

  // Compute daily pulse once if needed for briefing / golden windows
  const shouldBuildDaily =
    Boolean(input.birth) ||
    Boolean(input.includeDailyBriefing) ||
    (prefs.goldenWindow && typeof input.localHour === 'number');

  const pulse = shouldBuildDaily
    ? computeDailyPulse({
        date: now,
        birth: input.birth,
        batTu: input.batTu,
        natal: input.natal,
      })
    : null;

  // 1. Prediction due / overdue reminders (highest practical value)
  if (prefs.predictionDue) {
    for (const p of input.predictions) {
      if (p.outcome) continue;
      const daysLeft = dayDiffUtc(now, p.targetDueDate);
      if (daysLeft === null) continue;
      const shortEvent = p.targetEvent.length > 72 ? `${p.targetEvent.slice(0, 69)}…` : p.targetEvent;

      if (daysLeft < 0) {
        pushCandidate({
          category: 'prediction_due',
          priority: 'high',
          titleVi: 'Dự báo đã đến hạn xác minh',
          titleEn: 'Forecast ready for verification',
          bodyVi: `"${shortEvent}" đã quá hạn ${Math.abs(daysLeft)} ngày. Hãy xác minh kết quả thật trong Sổ cái để giữ điểm Brier chính xác.`,
          bodyEn: `"${shortEvent}" is ${Math.abs(daysLeft)} day(s) past due. Verify the real outcome in the Ledger.`,
          targetScreen: 'ledger',
          actionLabelVi: 'Xác minh ngay',
          actionLabelEn: 'Verify now',
          dedupeKey: `pred-overdue:${p.predictionId}:${ymKey}`,
        });
      } else if (daysLeft === 0) {
        pushCandidate({
          category: 'prediction_due',
          priority: 'high',
          titleVi: 'Hôm nay đến hạn kiểm chứng dự báo',
          titleEn: 'Forecast due today',
          bodyVi: `Hôm nay là mốc kiểm chứng cho "${shortEvent}" (${Math.round(p.predictionProbability * 100)}%).`,
          bodyEn: `Today is the verification date for "${shortEvent}" (${Math.round(p.predictionProbability * 100)}%).`,
          targetScreen: 'ledger',
          actionLabelVi: 'Mở Sổ cái',
          actionLabelEn: 'Open Ledger',
          dedupeKey: `pred-due-today:${p.predictionId}`,
        });
      } else if (daysLeft <= 7) {
        pushCandidate({
          category: 'prediction_due',
          priority: 'normal',
          titleVi: `Còn ${daysLeft} ngày đến hạn dự báo`,
          titleEn: `Forecast due in ${daysLeft} day(s)`,
          bodyVi: `Chuẩn bị dữ kiện đối chiếu cho "${shortEvent}" (hạn ${p.targetDueDate.slice(0, 10)}).`,
          bodyEn: `Prepare objective evidence for "${shortEvent}" (due ${p.targetDueDate.slice(0, 10)}).`,
          targetScreen: 'ledger',
          actionLabelVi: 'Xem dự báo',
          actionLabelEn: 'View forecast',
          dedupeKey: `pred-due-7d:${p.predictionId}`,
        });
      }
    }
  }

  // 2. Daily Executive Briefing (Morning intelligence digest)
  if (prefs.dailyBriefing && pulse) {
    const modeMeta = DAILY_MODE_META[pulse.mode];
    const dayTag =
      pulse.personalDay !== null
        ? `Ngày cá nhân #${pulse.personalDay}`
        : `Ngày số ${pulse.universalDay}`;
    pushCandidate({
      category: 'daily_briefing',
      priority: input.birth ? 'high' : 'normal',
      titleVi: `Bản tin sáng: ${modeMeta.vi} (${pulse.compositeScore}/100)`,
      titleEn: `Daily Briefing: ${modeMeta.en} (${pulse.compositeScore}/100)`,
      bodyVi: `${pulse.dayPillarCanChi} (${pulse.lunarDateLabel}) · ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameVi} · ${dayTag}. Giờ vàng: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange}. ${pulse.microActionVi}`,
      bodyEn: `${pulse.dayPillarEn} · ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameEn}. Golden windows: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange}. ${pulse.microActionEn}`,
      targetScreen: 'dashboard',
      actionLabelVi: 'Xem Bản tin',
      actionLabelEn: 'Open Briefing',
      dedupeKey: `daily-brief:${dayKey}`,
    });
  }

  // 3. Live Golden Window alert (active right now or starting within 2 hours)
  if (prefs.goldenWindow && pulse && (typeof input.localHour === 'number' || Boolean(input.includeDailyBriefing))) {
    const refDate = new Date(now);
    if (typeof input.localHour === 'number') {
      refDate.setHours(input.localHour, now.getMinutes(), 0, 0);
    }
    const statuses = getGoldenWindowStatuses(pulse, refDate);
    const hit = statuses.find(
      (s) => s.state === 'active' || (s.state === 'upcoming' && s.minutesDelta <= 120)
    );
    if (hit) {
      const w = hit.window;
      const isActive = hit.state === 'active';
      pushCandidate({
        category: 'golden_window',
        priority: isActive ? 'high' : 'normal',
        titleVi: isActive
          ? `Đang vào Giờ Hoàng Đạo: ${w.branchVi} (${w.timeRange})`
          : `Giờ Hoàng Đạo sắp mở: ${w.branchVi} (${w.timeRange})`,
        titleEn: isActive
          ? `Golden Window Active: ${w.branchEn} (${w.timeRange})`
          : `Upcoming Golden Window: ${w.branchEn} (${w.timeRange})`,
        bodyVi: isActive
          ? `Còn ${hit.minutesDelta} phút hiệu quả. Ưu tiên ngay: ${w.focusVi}.`
          : `Còn ${hit.minutesDelta} phút nữa bắt đầu. Chuẩn bị sẵn việc quan trọng nhất cho: ${w.focusVi}.`,
        bodyEn: isActive
          ? `${hit.minutesDelta} min left. Best for: ${w.focusEn}.`
          : `Starts in ${hit.minutesDelta} min. Prepare your top task for: ${w.focusEn}.`,
        targetScreen: 'dashboard',
        actionLabelVi: 'Mở Nhịp ngày',
        actionLabelEn: 'Open Pulse',
        dedupeKey: `golden-win:${dayKey}:${w.branchIdx}`,
      });
    }
  }

  // 4. Solar-term exact 3-day countdown + monthly rhythm shift (SYMBOLIC)
  if (prefs.solarTerm && (input.birth || input.includeDailyBriefing)) {
    const nextTerm = computeNextSolarTermTransition(now, input.birth?.timezoneOffsetHours ?? 7);
    if (nextTerm && nextTerm.daysAway <= 3) {
      pushCandidate({
        category: 'solar_term',
        priority: nextTerm.daysAway === 1 ? 'high' : 'normal',
        titleVi: `Chuyển tiết khí sau ${nextTerm.daysAway} ngày: ${nextTerm.termName}`,
        titleEn: `Solar term shift in ${nextTerm.daysAway}d: ${nextTerm.termName}`,
        bodyVi: `Thiên văn chuyển sang tiết ${nextTerm.termName} vào ${nextTerm.dateIso}. Thời điểm lý tưởng để rà soát mục tiêu tháng mới (lớp biểu tượng).`,
        bodyEn: `Astronomical shift to ${nextTerm.termName} on ${nextTerm.dateIso}. Good moment to refresh monthly priorities (symbolic layer).`,
        targetScreen: 'timing-radar',
        actionLabelVi: 'Xem Nhịp 12 tháng',
        actionLabelEn: 'View Timing Radar',
        dedupeKey: `solar-shift:${nextTerm.dateIso}`,
      });
    }

    if (input.birth && input.batTu && input.natal) {
      const radar = computeTimingRadar12Months({
        birth: input.birth,
        batTu: input.batTu,
        natal: input.natal,
        startYear: now.getUTCFullYear(),
        startMonth: now.getUTCMonth() + 1,
      });
      const cur = radar.months[0];
      if (cur) {
        const modeMeta = TIMING_MODE_META[cur.mode];
        pushCandidate({
          category: 'solar_term',
          priority: 'normal',
          titleVi: `Nhịp tháng ${cur.month}/${cur.year}: ${modeMeta.vi}`,
          titleEn: `Monthly rhythm (${cur.labelEn}): ${modeMeta.en}`,
          bodyVi: `Lưu nguyệt ${cur.monthPillarCanChi} · Tiết ${cur.solarTermVi} · ${cur.transitSymbol} ${cur.transitSignVi} · Tháng cá nhân #${cur.personalMonth} (${cur.compositeScore}/100, lớp biểu tượng).`,
          bodyEn: `${cur.monthPillarCanChi} · ${cur.transitSymbol} ${cur.transitSignEn} · Personal Month #${cur.personalMonth} (${cur.compositeScore}/100, symbolic layer).`,
          targetScreen: 'timing-radar',
          actionLabelVi: 'Mở Radar 12T',
          actionLabelEn: 'Open Radar',
          dedupeKey: `solar-rhythm:${cur.year}-${String(cur.month).padStart(2, '0')}`,
        });
      }
    }
  }

  // 5. Daily Check-in Streak Saver (evening reminder when streak is active)
  if (
    prefs.streakSaver &&
    input.checkedInToday === false &&
    (input.currentStreak ?? 0) >= 1 &&
    hourNow >= 17
  ) {
    pushCandidate({
      category: 'streak_saver',
      priority: 'normal',
      titleVi: `Giữ chuỗi ${input.currentStreak} ngày Check-in hôm nay`,
      titleEn: `Protect your ${input.currentStreak}-day Check-in streak`,
      bodyVi: 'Chỉ mất 5 giây ghi nhận mức năng lượng hôm nay trước khi kết thúc ngày để bảo toàn nhịp rèn luyện.',
      bodyEn: 'Take 5 seconds to log today’s energy level before the day ends to keep your streak alive.',
      targetScreen: 'dashboard',
      actionLabelVi: 'Check-in ngay',
      actionLabelEn: 'Check in now',
      dedupeKey: `streak-saver:${dayKey}`,
    });
  }

  // 5b. 21:00 Decision Mirror Evening Review reminder (calm, respects quiet hours)
  if (
    prefs.streakSaver &&
    input.decisionMirrorStatus === 'locked_pending_review' &&
    hourNow >= 20 &&
    !isWithinQuietHours(hourNow, prefs)
  ) {
    pushCandidate({
      category: 'streak_saver',
      priority: 'normal',
      titleVi: 'Đã đến giờ đóng Khế ước 24h hôm nay',
      titleEn: 'Close your 24h Decision Mirror',
      bodyVi: 'Chỉ mất 20 giây chấm kết quả thật, mức năng lượng và độ tập trung để Gương Hiệu chuẩn học từ chính bạn.',
      bodyEn: 'Take 20 seconds to log today’s real outcome, energy, and focus to keep your Decision Mirror accurate.',
      targetScreen: 'dashboard',
      actionLabelVi: 'Chấm tối ngay',
      actionLabelEn: 'Review now',
      dedupeKey: `mirror-evening:${dayKey}`,
    });
  }

  // 6. Calibration Passport insight check-in
  if (prefs.calibrationCheck && input.predictions.length > 0) {
    const passport = computeCalibrationPassport(input.predictions);
    if (passport.summary.verifiedCount >= 2 && passport.biasStatus === 'overconfident') {
      const gap = Math.abs((passport.bias ?? 0) * 100).toFixed(1);
      pushCandidate({
        category: 'calibration_check',
        priority: 'normal',
        titleVi: 'Phát hiện xu hướng tự tin quá mức',
        titleEn: 'Overconfidence trend detected',
        bodyVi: `Xác suất bạn gán đang cao hơn thực tế khoảng ${gap} điểm %. Mở Hộ chiếu Hiệu chuẩn để xem lĩnh vực cần điều chỉnh.`,
        bodyEn: `Your average forecast exceeds observed outcomes by ~${gap} pts. Review your Calibration Passport.`,
        targetScreen: 'calibration',
        actionLabelVi: 'Mở Hiệu chuẩn',
        actionLabelEn: 'Open Calibration',
        dedupeKey: `cal-overconf:${ymKey}:${passport.summary.verifiedCount}`,
      });
    } else if (passport.summary.verifiedCount >= 2 && passport.biasStatus === 'underconfident') {
      const gap = Math.abs((passport.bias ?? 0) * 100).toFixed(1);
      pushCandidate({
        category: 'calibration_check',
        priority: 'normal',
        titleVi: 'Xu hướng đánh giá thận trọng quá mức',
        titleEn: 'Underconfidence trend detected',
        bodyVi: `Tỷ lệ thành công thực tế đang cao hơn dự báo khoảng ${gap} điểm %. Mở Hộ chiếu Hiệu chuẩn để tinh chỉnh.`,
        bodyEn: `Actual hit rate exceeds your forecasts by ~${gap} pts. Open Calibration Passport to refine.`,
        targetScreen: 'calibration',
        actionLabelVi: 'Mở Hiệu chuẩn',
        actionLabelEn: 'Open Calibration',
        dedupeKey: `cal-underconf:${ymKey}:${passport.summary.verifiedCount}`,
      });
    }
  }

  // 7. Gentle profile completion nudge (low priority, once per month)
  if (prefs.profileNudge) {
    if (!input.birth) {
      pushCandidate({
        category: 'profile_nudge',
        priority: 'low',
        titleVi: 'Hoàn thiện dữ liệu sinh để mở Nhịp 12 tháng',
        titleEn: 'Add birth data to unlock Timing Radar',
        bodyVi: 'Nhập ngày giờ và nơi sinh thật để hệ thống tính chính xác Bát Tự, Tử Vi, Chiêm tinh và nhắc tiết khí cá nhân.',
        bodyEn: 'Enter real birth details to compute accurate charts and monthly solar-term reminders.',
        targetScreen: 'birth-input',
        actionLabelVi: 'Nhập ngay',
        actionLabelEn: 'Add birth data',
        dedupeKey: `nudge-birth:${ymKey}`,
      });
    } else if (!input.hasBigFive) {
      pushCandidate({
        category: 'profile_nudge',
        priority: 'low',
        titleVi: 'Bổ sung khảo sát tâm lý Big Five',
        titleEn: 'Complete Big Five assessment',
        bodyVi: 'Thêm hồ sơ tâm lý giúp tăng chiều sâu đối chiếu giữa tính cách thực tế và các hệ thống biểu tượng.',
        bodyEn: 'Adding Big Five traits deepens cross-system reflection accuracy.',
        targetScreen: 'psychology',
        actionLabelVi: 'Làm khảo sát',
        actionLabelEn: 'Take assessment',
        dedupeKey: `nudge-bigfive:${ymKey}`,
      });
    }
  }

  // Sort by priority (high first) and cap by user maxDailyAlerts
  const cap = Math.max(1, Math.min(8, Math.floor(prefs.maxDailyAlerts || 4)));
  return candidates
    .sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority])
    .slice(0, cap);
}

/**
 * Validates that a push notification payload endpoint is a safe HTTPS push URL
 * (blocks localhost, private IP ranges, metadata hosts, and non-HTTPS schemes).
 */
export function isValidPushEndpointUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  if (host === '::1' || host.startsWith('[') || host.startsWith('fe80:')) return false;
  // Reject raw IPv4 private/loopback/link-local addresses
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return false;
    if (parts[0] === 169 && parts[1] === 254) return false;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
    if (parts[0] === 192 && parts[1] === 168) return false;
  }
  if (parsed.port && parsed.port !== '443') return false;
  return true;
}
