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
import type {
  BirthProfile,
  NotificationItem,
  NotificationPreferences,
  NotificationPriority,
  PredictionRecord,
} from '../types';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: false,
  predictionDue: true,
  solarTerm: true,
  calibrationCheck: true,
  profileNudge: true,
  adminAnnouncements: true,
  quietHoursEnabled: true,
  quietStartHour: 22,
  quietEndHour: 7,
  preferredHour: 8,
  maxDailyAlerts: 3,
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

export interface SmartNotificationInput {
  userId: string;
  now?: Date;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  natal: NatalChart | null;
  predictions: PredictionRecord[];
  hasBigFive: boolean;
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
  const ymKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const candidates: Omit<NotificationItem, 'id'>[] = [];

  const pushCandidate = (item: Omit<NotificationItem, 'id' | 'userId' | 'createdAt' | 'readAt' | 'dismissedAt' | 'senderRole'>) => {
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
          dedupeKey: `pred-due-7d:${p.predictionId}`,
        });
      }
    }
  }

  // 2. Solar-term monthly rhythm shift (SYMBOLIC — calm planning framing)
  if (prefs.solarTerm && input.birth && input.batTu && input.natal) {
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
        dedupeKey: `solar-rhythm:${cur.year}-${String(cur.month).padStart(2, '0')}`,
      });
    }
  }

  // 3. Calibration Passport insight check-in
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
        dedupeKey: `cal-underconf:${ymKey}:${passport.summary.verifiedCount}`,
      });
    }
  }

  // 4. Gentle profile completion nudge (low priority, once per month)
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
        dedupeKey: `nudge-bigfive:${ymKey}`,
      });
    }
  }

  // Sort by priority (high first) and cap by user maxDailyAlerts
  const cap = Math.max(1, Math.min(5, Math.floor(prefs.maxDailyAlerts || 3)));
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
