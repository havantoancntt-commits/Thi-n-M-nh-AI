import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Clock,
  Sun,
  X,
} from 'lucide-react';
import { MeridianPulseIcon } from './BrandMarks';
import { showVisualToast, triggerGoldenBurstFromEvent } from './LuxuryEffects';
import {
  DAILY_MODE_META,
  type DailyPulseReport,
  getGoldenWindowStatuses,
} from '../../lib/calculations/dailyPulse';
import { downloadIcsFile, generateDailyBriefingICS } from '../../lib/notifications/dailyBriefing';
import { isWithinQuietHours } from '../../lib/notifications/smartEngine';
import type {
  Language,
  NotificationItem,
  NotificationPreferences,
  ScreenId,
} from '../../lib/types';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function DailyBriefingBanner({
  lang,
  pulse,
  notifications,
  preferences,
  ownerName,
  onOpenNotifications,
  onNavigate,
}: {
  lang: Language;
  pulse: DailyPulseReport;
  notifications: NotificationItem[];
  preferences: NotificationPreferences;
  ownerName?: string;
  onOpenNotifications: () => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const dismissStorageKey = `tm_daily_banner_dismissed_${todayKey()}`;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(dismissStorageKey) === '1';
    } catch {
      return false;
    }
  });

  const bannerInfo = useMemo(() => {
    const now = new Date();
    const quiet = isWithinQuietHours(now.getHours(), preferences);
    const highUnreadPred = notifications.find(
      (n) => !n.readAt && n.category === 'prediction_due' && n.priority === 'high'
    );
    const statuses = getGoldenWindowStatuses(pulse, now);
    const activeWin = statuses.find((s) => s.state === 'active') ?? null;
    const soonWin =
      statuses.find((s) => s.state === 'upcoming' && s.minutesDelta <= 90) ?? null;

    if (highUnreadPred) {
      return {
        kind: 'urgent' as const,
        icon: 'alert' as const,
        eyebrow: isVi ? 'Nhắc nhở ưu tiên' : 'Priority Alert',
        title: isVi ? highUnreadPred.titleVi : highUnreadPred.titleEn,
        detail: isVi ? highUnreadPred.bodyVi : highUnreadPred.bodyEn,
        cta: isVi ? 'Xác minh ngay' : 'Verify now',
        target: highUnreadPred.targetScreen,
      };
    }
    if (quiet) return null;

    if (activeWin) {
      const w = activeWin.window;
      return {
        kind: 'golden' as const,
        icon: 'clock' as const,
        eyebrow: isVi ? 'Đang vào Giờ Hoàng Đạo' : 'Golden Window Active',
        title: isVi
          ? `${w.branchVi} (${w.timeRange}) · còn ${activeWin.minutesDelta} phút`
          : `${w.branchEn} (${w.timeRange}) · ${activeWin.minutesDelta}m left`,
        detail: isVi ? `Ưu tiên ngay: ${w.focusVi}` : `Best right now: ${w.focusEn}`,
        cta: isVi ? 'Mở Bản tin' : 'Open Briefing',
        target: 'dashboard' as ScreenId,
      };
    }

    if (soonWin) {
      const w = soonWin.window;
      return {
        kind: 'golden' as const,
        icon: 'clock' as const,
        eyebrow: isVi ? 'Giờ Hoàng Đạo sắp mở' : 'Golden Window Soon',
        title: isVi
          ? `${w.branchVi} (${w.timeRange}) · còn ${soonWin.minutesDelta} phút nữa`
          : `${w.branchEn} (${w.timeRange}) · starts in ${soonWin.minutesDelta}m`,
        detail: isVi ? `Chuẩn bị việc quan trọng nhất: ${w.focusVi}` : `Prepare your top priority: ${w.focusEn}`,
        cta: isVi ? 'Xem lịch ngày' : 'View Briefing',
        target: 'dashboard' as ScreenId,
      };
    }

    const modeMeta = DAILY_MODE_META[pulse.mode];
    return {
      kind: 'brief' as const,
      icon: 'sun' as const,
      eyebrow: isVi ? 'Bản tin Điều hành Sáng' : 'Daily Executive Briefing',
      title: isVi
        ? `${modeMeta.vi} · ${pulse.compositeScore}/100 · ${pulse.dayPillarCanChi}`
        : `${modeMeta.en} · ${pulse.compositeScore}/100 · ${pulse.dayPillarEn}`,
      detail: isVi
        ? `Giờ vàng: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange} — ${pulse.microActionVi}`
        : `Golden hours: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange} — ${pulse.microActionEn}`,
      cta: isVi ? 'Chi tiết' : 'Details',
      target: 'dashboard' as ScreenId,
    };
  }, [isVi, notifications, preferences, pulse]);

  if (dismissed || !bannerInfo) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(dismissStorageKey, '1');
    } catch {
      // ignore storage quota errors
    }
  };

  const handleDownloadIcs = (e: React.MouseEvent<HTMLButtonElement>) => {
    const ics = generateDailyBriefingICS(pulse, lang, ownerName, preferences.preferredHour);
    downloadIcsFile(`thien-menh-nhip-ngay-${pulse.dateIso}.ics`, ics);
    triggerGoldenBurstFromEvent(e, 'gold', 14);
    showVisualToast({
      tone: 'emerald',
      message: isVi
        ? 'Đã tải lịch Giờ Hoàng Đạo hôm nay (.ics) kèm nhắc nhở.'
        : "Exported today's Golden Windows calendar (.ics) with reminders.",
    });
  };

  const toneClass =
    bannerInfo.kind === 'urgent'
      ? 'border-amber-400/40 bg-gradient-to-r from-amber-950/50 via-[#111524] to-[#0A1020]'
      : bannerInfo.kind === 'golden'
      ? 'border-[#D4AF37]/45 bg-gradient-to-r from-[#D4AF37]/[0.14] via-[#101627] to-[#0A1020]'
      : 'border-[#D4AF37]/25 bg-gradient-to-r from-[#0F1830] via-[#0B1222] to-[#090E1A]';

  return (
    <div
      data-testid="daily-briefing-banner"
      role="region"
      aria-label={isVi ? 'Thông báo điều hành hôm nay' : 'Today executive alert'}
      className={`mb-5 flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${toneClass}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            bannerInfo.kind === 'urgent'
              ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
              : 'border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C76B]'
          }`}
        >
          {bannerInfo.icon === 'alert' ? (
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          ) : bannerInfo.icon === 'clock' ? (
            <Clock className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
            <MeridianPulseIcon className="h-3.5 w-3.5" />
            <span>{bannerInfo.eyebrow}</span>
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-[#F5F2EA]">
            {bannerInfo.title}
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs text-slate-300">
            {bannerInfo.detail}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        <button
          type="button"
          onClick={handleDownloadIcs}
          title={isVi ? 'Thêm Giờ Hoàng Đạo vào Lịch' : 'Add Golden Windows to Calendar'}
          className="btn-ripple inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/60 px-2.5 text-[11px] font-medium text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer whitespace-nowrap"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
          <span className="hidden sm:inline">{isVi ? 'Lịch .ics' : '.ics'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (bannerInfo.kind === 'urgent') {
              onNavigate(bannerInfo.target);
            } else {
              onOpenNotifications();
            }
          }}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#D4AF37]/90 px-3 text-[11px] font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap"
        >
          <span>{bannerInfo.cta}</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={isVi ? 'Ẩn bản tin hôm nay' : 'Dismiss today banner'}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
