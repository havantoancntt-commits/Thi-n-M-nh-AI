import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Flame,
  RefreshCw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { AstrolabeCrestIcon, MeridianPulseIcon } from './BrandMarks';
import type {
  Language,
  NotificationCategory,
  NotificationItem,
  NotificationPreferences,
  ScreenId,
  UserAccount,
} from '../../lib/types';
import {
  DAILY_MODE_META,
  computeNextSolarTermTransition,
  getGoldenWindowStatuses,
  type DailyPulseReport,
} from '../../lib/calculations/dailyPulse';
import {
  computeNextScheduledAlertText,
  downloadIcsFile,
  formatExecutiveBriefingText,
  generateDailyBriefingICS,
} from '../../lib/notifications/dailyBriefing';
import {
  getNotificationPermission,
  isPushSupported,
  showLocalNotificationPreview,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../../lib/notifications/pushClient';
import type { ShareCardVariant } from '../../lib/share/destinyCard';

const CATEGORY_META: Record<
  NotificationCategory,
  { vi: string; en: string; dotClass: string; stripeClass: string }
> = {
  daily_briefing: {
    vi: 'Bản tin ngày',
    en: 'Daily Brief',
    dotClass: 'bg-[#E5C76B]',
    stripeClass: 'border-l-[#E5C76B]',
  },
  golden_window: {
    vi: 'Giờ Hoàng Đạo',
    en: 'Golden Window',
    dotClass: 'bg-amber-300',
    stripeClass: 'border-l-amber-300',
  },
  prediction_due: {
    vi: 'Hạn dự báo',
    en: 'Forecast Due',
    dotClass: 'bg-rose-300',
    stripeClass: 'border-l-rose-300',
  },
  solar_term: {
    vi: 'Tiết khí & Nhịp',
    en: 'Solar Rhythm',
    dotClass: 'bg-sky-300',
    stripeClass: 'border-l-sky-300',
  },
  streak_saver: {
    vi: 'Giữ nhịp',
    en: 'Streak',
    dotClass: 'bg-orange-300',
    stripeClass: 'border-l-orange-300',
  },
  calibration_check: {
    vi: 'Hiệu chuẩn',
    en: 'Calibration',
    dotClass: 'bg-cyan-300',
    stripeClass: 'border-l-cyan-300',
  },
  profile_nudge: {
    vi: 'Hồ sơ',
    en: 'Profile',
    dotClass: 'bg-violet-300',
    stripeClass: 'border-l-violet-300',
  },
  admin_message: {
    vi: 'Chính thức',
    en: 'Official',
    dotClass: 'bg-emerald-300',
    stripeClass: 'border-l-emerald-300',
  },
};

type InboxFilter = 'all' | 'priority' | 'daily' | 'forecast' | 'rhythm';

function LuxuryToggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-[#F5F2EA]/[0.03] cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#F5F2EA]">{label}</p>
        {hint && <p className="mt-0.5 text-[10.5px] leading-snug text-slate-400">{hint}</p>}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition ${
          checked
            ? 'border-[#E5C76B] bg-[#D4AF37]'
            : 'border-[#F5F2EA]/15 bg-[#060913]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
            checked ? 'translate-x-[18px] bg-[#060913]' : 'translate-x-0.5 bg-slate-400'
          }`}
        />
      </span>
    </button>
  );
}

export function NotificationCenterDrawer({
  open,
  lang,
  user,
  token,
  pulse,
  ownerName,
  notifications,
  preferences,
  pushSubscribed,
  syncing,
  onClose,
  onSync,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onSavePreferences,
  onPushStatusChange,
  onNavigate,
  onOpenAuth,
  onOpenShareCard,
}: {
  open: boolean;
  lang: Language;
  user: UserAccount | null;
  token: string | null;
  pulse?: DailyPulseReport | null;
  ownerName?: string;
  notifications: NotificationItem[];
  preferences: NotificationPreferences;
  pushSubscribed: boolean;
  syncing: boolean;
  onClose: () => void;
  onSync: () => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
  onSavePreferences: (prefs: Omit<NotificationPreferences, 'updatedAt'>) => Promise<void>;
  onPushStatusChange: (subscribed: boolean) => void;
  onNavigate: (s: ScreenId) => void;
  onOpenAuth: () => void;
  onOpenShareCard?: (variant: ShareCardVariant) => void;
}) {
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<'inbox' | 'prefs'>('inbox');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [draft, setDraft] = useState<Omit<NotificationPreferences, 'updatedAt'>>({
    pushEnabled: preferences.pushEnabled,
    dailyBriefing: preferences.dailyBriefing ?? true,
    goldenWindow: preferences.goldenWindow ?? true,
    streakSaver: preferences.streakSaver ?? true,
    predictionDue: preferences.predictionDue,
    solarTerm: preferences.solarTerm,
    calibrationCheck: preferences.calibrationCheck,
    profileNudge: preferences.profileNudge,
    adminAnnouncements: preferences.adminAnnouncements,
    quietHoursEnabled: preferences.quietHoursEnabled,
    quietStartHour: preferences.quietStartHour,
    quietEndHour: preferences.quietEndHour,
    preferredHour: preferences.preferredHour,
    maxDailyAlerts: preferences.maxDailyAlerts,
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyPush, setBusyPush] = useState(false);

  const debounceSaveRef = React.useRef<number | null>(null);
  const pendingDraftRef = React.useRef<Omit<NotificationPreferences, 'updatedAt'> | null>(null);
  const draftRef = React.useRef<Omit<NotificationPreferences, 'updatedAt'>>(draft);
  draftRef.current = draft;

  React.useEffect(() => {
    return () => {
      if (debounceSaveRef.current !== null) {
        window.clearTimeout(debounceSaveRef.current);
        debounceSaveRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (pendingDraftRef.current) return;
    setDraft({
      pushEnabled: preferences.pushEnabled,
      dailyBriefing: preferences.dailyBriefing ?? true,
      goldenWindow: preferences.goldenWindow ?? true,
      streakSaver: preferences.streakSaver ?? true,
      predictionDue: preferences.predictionDue,
      solarTerm: preferences.solarTerm,
      calibrationCheck: preferences.calibrationCheck,
      profileNudge: preferences.profileNudge,
      adminAnnouncements: preferences.adminAnnouncements,
      quietHoursEnabled: preferences.quietHoursEnabled,
      quietStartHour: preferences.quietStartHour,
      quietEndHour: preferences.quietEndHour,
      preferredHour: preferences.preferredHour,
      maxDailyAlerts: preferences.maxDailyAlerts,
    });
  }, [preferences]);

  const applyDraftPatch = (
    patch: Partial<Omit<NotificationPreferences, 'updatedAt'>>,
    immediate = true
  ) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    pendingDraftRef.current = next;
    setDraft(next);
    if (debounceSaveRef.current !== null) {
      window.clearTimeout(debounceSaveRef.current);
      debounceSaveRef.current = null;
    }
    if (immediate) {
      void onSavePreferences(next).finally(() => {
        if (pendingDraftRef.current === next) pendingDraftRef.current = null;
      });
    } else {
      debounceSaveRef.current = window.setTimeout(() => {
        debounceSaveRef.current = null;
        void onSavePreferences(next).finally(() => {
          if (pendingDraftRef.current === next) pendingDraftRef.current = null;
        });
      }, 450);
    }
  };

  const filteredNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'priority') return notifications.filter((n) => n.priority === 'high');
    if (filter === 'daily') {
      return notifications.filter(
        (n) =>
          n.category === 'daily_briefing' ||
          n.category === 'golden_window' ||
          n.category === 'streak_saver'
      );
    }
    if (filter === 'forecast') {
      return notifications.filter(
        (n) => n.category === 'prediction_due' || n.category === 'calibration_check'
      );
    }
    return notifications.filter((n) => n.category === 'solar_term');
  }, [filter, notifications]);

  const goldenStatuses = useMemo(
    () => (pulse ? getGoldenWindowStatuses(pulse, new Date()) : []),
    [pulse]
  );

  const nextTerm = useMemo(() => computeNextSolarTermTransition(new Date()), []);

  const schedulePreview = useMemo(
    () => computeNextScheduledAlertText(new Date(), { ...draft, updatedAt: '' }, lang),
    [draft, lang]
  );

  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const highCount = notifications.filter((n) => n.priority === 'high').length;
  const permission = getNotificationPermission();
  const pushSupported = isPushSupported();

  const handleCopyBrief = async () => {
    if (!pulse) return;
    const text = formatExecutiveBriefingText(pulse, lang, nextTerm, ownerName);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBrief(true);
      setStatusMsg(
        isVi
          ? 'Đã sao chép Bản tin Điều hành hôm nay vào khay nhớ tạm.'
          : 'Copied today’s Executive Briefing to clipboard.'
      );
      setTimeout(() => setCopiedBrief(false), 2200);
    } catch {
      setStatusMsg(
        isVi ? 'Không thể sao chép tự động trên trình duyệt này.' : 'Clipboard copy unavailable.'
      );
    }
  };

  const handleDownloadIcs = () => {
    if (!pulse) return;
    const ics = generateDailyBriefingICS(pulse, lang, ownerName, draft.preferredHour);
    downloadIcsFile(`thien-menh-nhip-ngay-${pulse.dateIso}.ics`, ics);
    setStatusMsg(
      isVi
        ? 'Đã xuất file lịch .ics gồm Bản tin sáng & 2 Giờ Hoàng Đạo có chuông nhắc.'
        : 'Downloaded .ics calendar with Morning Briefing & Golden Windows.'
    );
  };

  const applyPreset = (preset: 'minimal' | 'balanced' | 'executive') => {
    if (preset === 'minimal') {
      setDraft((d) => ({
        ...d,
        dailyBriefing: true,
        goldenWindow: false,
        streakSaver: false,
        predictionDue: true,
        solarTerm: false,
        calibrationCheck: false,
        profileNudge: false,
        maxDailyAlerts: 2,
      }));
    } else if (preset === 'balanced') {
      setDraft((d) => ({
        ...d,
        dailyBriefing: true,
        goldenWindow: true,
        streakSaver: true,
        predictionDue: true,
        solarTerm: true,
        calibrationCheck: true,
        profileNudge: true,
        maxDailyAlerts: 4,
      }));
    } else {
      setDraft((d) => ({
        ...d,
        dailyBriefing: true,
        goldenWindow: true,
        streakSaver: true,
        predictionDue: true,
        solarTerm: true,
        calibrationCheck: true,
        profileNudge: true,
        adminAnnouncements: true,
        maxDailyAlerts: 6,
      }));
    }
  };

  const handleEnablePush = async () => {
    setBusyPush(true);
    setStatusMsg(null);
    try {
      if (token && user) {
        const res = await subscribeBrowserPush(token);
        if (res.ok) {
          onPushStatusChange(true);
          setDraft((d) => ({ ...d, pushEnabled: true }));
          setStatusMsg(
            isVi
              ? 'Đã bật thông báo đẩy Web Push thật cho thiết bị này.'
              : 'Web Push notifications enabled on this device.'
          );
        } else if (res.error === 'PERMISSION_DENIED') {
          setStatusMsg(
            isVi
              ? 'Trình duyệt đã chặn quyền thông báo. Vui lòng cho phép trong cài đặt trang web.'
              : 'Browser blocked notification permission. Allow it in site settings.'
          );
        } else if (res.error === 'UNSUPPORTED') {
          setStatusMsg(
            isVi
              ? 'Trình duyệt chưa hỗ trợ Web Push nền — hãy dùng nút Xuất lịch .ics để nhận nhắc nhở native.'
              : 'Background Web Push unsupported — use .ics Calendar export for native reminders.'
          );
        } else {
          setStatusMsg(
            isVi
              ? 'Không thể đăng ký thông báo đẩy lúc này. Hãy thử lại.'
              : 'Could not register push subscription right now.'
          );
        }
      } else {
        const ok = await showLocalNotificationPreview(
          'Thiên Mệnh AI · Bản tin sáng',
          pulse
            ? isVi
              ? `${DAILY_MODE_META[pulse.mode].vi} (${pulse.compositeScore}/100) · Giờ vàng ${pulse.goldenWindows[0].timeRange}`
              : `${DAILY_MODE_META[pulse.mode].en} (${pulse.compositeScore}/100) · Golden ${pulse.goldenWindows[0].timeRange}`
            : isVi
            ? 'Bạn đã bật thông báo nhắc nhở cục bộ. Đăng nhập Gmail để đồng bộ đa thiết bị.'
            : 'Local preview enabled. Sign in to sync push across devices.',
          'dashboard'
        );
        setStatusMsg(
          ok
            ? isVi
              ? 'Đã hiển thị thông báo thử trên thiết bị.'
              : 'Preview notification shown.'
            : isVi
            ? 'Chưa được cấp quyền thông báo từ trình duyệt.'
            : 'Notification permission not granted.'
        );
      }
    } finally {
      setBusyPush(false);
    }
  };

  const handleDisablePush = async () => {
    setBusyPush(true);
    setStatusMsg(null);
    try {
      if (token && user) {
        await unsubscribeBrowserPush(token);
      }
      onPushStatusChange(false);
      setDraft((d) => ({ ...d, pushEnabled: false }));
      setStatusMsg(
        isVi ? 'Đã tắt thông báo đẩy trên thiết bị này.' : 'Push disabled on this device.'
      );
    } finally {
      setBusyPush(false);
    }
  };

  const handleTestPush = async () => {
    setBusyPush(true);
    setStatusMsg(null);
    try {
      if (token && user && pushSubscribed) {
        const res = await fetch('/api/push/test', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as { delivered?: number; lastError?: string };
        if (res.ok && (data.delivered ?? 0) > 0) {
          setStatusMsg(
            isVi ? 'Đã gửi thông báo đẩy thử thành công.' : 'Test push delivered.'
          );
          return;
        }
      }
      const shown = await showLocalNotificationPreview(
        'Thiên Mệnh AI · Bản tin Điều hành',
        pulse
          ? isVi
            ? `${pulse.dayPillarCanChi}: ${DAILY_MODE_META[pulse.mode].vi} (${pulse.compositeScore}/100) · Giờ vàng ${pulse.goldenWindows[0].timeRange}`
            : `${pulse.dayPillarEn}: ${DAILY_MODE_META[pulse.mode].en} (${pulse.compositeScore}/100)`
          : isVi
          ? 'Hệ thống nhắc hạn dự báo, tiết khí và bản tin sáng đã sẵn sàng.'
          : 'Smart prediction, solar-term, and daily briefing alerts are ready.',
        'dashboard'
      );
      setStatusMsg(
        shown
          ? isVi
            ? 'Đã phát thông báo thử cục bộ trên thiết bị.'
            : 'Local test notification displayed.'
          : isVi
          ? 'Vui lòng cấp quyền thông báo cho trình duyệt để nhận nhắc nhở.'
          : 'Please grant browser notification permission first.'
      );
    } finally {
      setBusyPush(false);
    }
  };

  const handleSavePrefs = async () => {
    if (debounceSaveRef.current !== null) {
      window.clearTimeout(debounceSaveRef.current);
      debounceSaveRef.current = null;
    }
    pendingDraftRef.current = null;
    await onSavePreferences(draft);
    setStatusMsg(
      isVi
        ? 'Đã lưu bền vững cấu hình thông báo thông minh & lịch yên lặng.'
        : 'Smart notification preferences saved durably.'
    );
  };

  const filterChips: { id: InboxFilter; vi: string; en: string; count: number }[] = [
    { id: 'all', vi: 'Tất cả', en: 'All', count: notifications.length },
    { id: 'priority', vi: 'Ưu tiên', en: 'Priority', count: highCount },
    {
      id: 'daily',
      vi: 'Ngày',
      en: 'Daily',
      count: notifications.filter(
        (n) =>
          n.category === 'daily_briefing' ||
          n.category === 'golden_window' ||
          n.category === 'streak_saver'
      ).length,
    },
    {
      id: 'forecast',
      vi: 'Dự báo',
      en: 'Ledger',
      count: notifications.filter(
        (n) => n.category === 'prediction_due' || n.category === 'calibration_check'
      ).length,
    },
    {
      id: 'rhythm',
      vi: 'Tiết khí',
      en: 'Solar',
      count: notifications.filter((n) => n.category === 'solar_term').length,
    },
  ];

  const activeWindow = goldenStatuses.find((s) => s.state === 'active') ?? null;
  const nextWindow = goldenStatuses.find((s) => s.state === 'upcoming') ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Trung tâm thông báo điều hành' : 'Executive Notification Center'}
    >
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#D4AF37]/25 bg-[#080E1C] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D4AF37]/15 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#D4AF37]/20 to-transparent">
              <BellRing className="h-4.5 w-4.5 text-[#E5C76B]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA]">
                {isVi ? 'Trung tâm Điều hành' : 'Alert Center'}
              </h2>
              <p className="mt-1 text-[11px] text-slate-400">
                {unreadCount > 0
                  ? isVi
                    ? `${unreadCount} chưa đọc · Cá nhân hóa theo lá số`
                    : `${unreadCount} unread · Chart-personalized`
                  : isVi
                  ? 'Đồng bộ sạch · Không làm phiền'
                  : 'All caught up · Calm mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng thông báo' : 'Close notifications'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="border-b border-[#F5F2EA]/10 px-5 py-3">
          <div
            role="tablist"
            aria-label={isVi ? 'Chế độ xem thông báo' : 'Notification tabs'}
            className="grid grid-cols-2 gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#060913] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inbox'}
              onClick={() => setTab('inbox')}
              className={`seg-tab inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg cursor-pointer ${
                tab === 'inbox' ? 'seg-tab-active' : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? `Bản tin (${notifications.length})` : `Inbox (${notifications.length})`}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'prefs'}
              onClick={() => setTab('prefs')}
              className={`seg-tab inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg cursor-pointer ${
                tab === 'prefs' ? 'seg-tab-active' : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Lịch & Đẩy' : 'Schedule'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {statusMsg && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#F8E8B0]">
              <MeridianPulseIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {tab === 'inbox' ? (
            <div className="space-y-4">
              {/* Pinned Daily Executive Briefing Hero Card */}
              {pulse && (
                <div className="rounded-2xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#121B33] via-[#0B1222] to-[#060913] p-4 shadow-lg">
                  <div className="flex items-center justify-between gap-2 text-[10.5px] uppercase tracking-[0.14em] text-[#E5C76B]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                      {isVi ? 'Bản tin Điều hành Hôm nay' : 'Today’s Executive Brief'}
                    </span>
                    <span className="font-mono tabular-nums text-[#F8E8B0]">
                      {pulse.compositeScore}/100
                    </span>
                  </div>
                  <p className="mt-1.5 font-display text-xl font-semibold text-[#F5F2EA]">
                    {isVi ? DAILY_MODE_META[pulse.mode].vi : DAILY_MODE_META[pulse.mode].en}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-slate-300">
                    {pulse.dayPillarCanChi} · {pulse.lunarDateLabel} · {pulse.transitSunSign.symbol}{' '}
                    {isVi ? pulse.transitSunSign.nameVi : pulse.transitSunSign.nameEn}
                  </p>

                  {/* Live Golden Window Indicator */}
                  <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/65 px-3 py-2 text-[11px]">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        activeWindow ? 'bg-emerald-400 animate-pulse' : nextWindow ? 'bg-[#E5C76B]' : 'bg-slate-500'
                      }`}
                    />
                    <span className="truncate text-slate-200">
                      {activeWindow
                        ? isVi
                          ? `Đang trong ${activeWindow.window.branchVi} (${activeWindow.window.timeRange}) · còn ${activeWindow.minutesDelta}p`
                          : `Active: ${activeWindow.window.branchEn} (${activeWindow.window.timeRange}) · ${activeWindow.minutesDelta}m left`
                        : nextWindow
                        ? isVi
                          ? `Giờ vàng kế: ${nextWindow.window.branchVi} (${nextWindow.window.timeRange})`
                          : `Next Golden: ${nextWindow.window.branchEn} (${nextWindow.window.timeRange})`
                        : isVi
                        ? `Hoàn tất 2 khung giờ vàng hôm nay`
                        : `Today’s golden windows completed`}
                    </span>
                  </div>

                  {nextTerm && nextTerm.daysAway <= 5 && (
                    <p className="mt-2 text-[11px] text-sky-300">
                      {isVi
                        ? `• Sắp chuyển tiết ${nextTerm.termName} sau ${nextTerm.daysAway} ngày (${nextTerm.dateIso})`
                        : `• Next solar term ${nextTerm.termName} in ${nextTerm.daysAway}d (${nextTerm.dateIso})`}
                    </p>
                  )}

                  {/* Quick Exclusive Actions */}
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadIcs}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-[#D4AF37] px-2 text-[10.5px] font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap"
                    >
                      <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                      <span>{isVi ? 'Lịch .ics' : '.ics'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyBrief}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#D4AF37]/30 px-2 text-[10.5px] font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
                    >
                      {copiedBrief ? (
                        <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{copiedBrief ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
                    </button>
                    {onOpenShareCard && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenShareCard('daily');
                        }}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#F5F2EA]/12 px-2 text-[10.5px] font-medium text-slate-200 transition hover:bg-[#F5F2EA]/5 cursor-pointer whitespace-nowrap"
                      >
                        <Share2 className="h-3 w-3" aria-hidden="true" />
                        <span>{isVi ? 'Thẻ PNG' : 'Card'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Actions Bar */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onSync}
                  disabled={syncing}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 px-3 text-[11px] font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{isVi ? 'Quét thông minh' : 'Smart Scan'}</span>
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex min-h-[34px] items-center gap-1 text-[11px] text-slate-300 hover:text-[#F8E8B0] cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? 'Đọc tất cả' : 'Read all'}</span>
                  </button>
                )}
              </div>

              {/* Clean Category Filter Strip */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {filterChips.map((chip) => {
                  const active = filter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setFilter(chip.id)}
                      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F8E8B0]'
                          : 'border-[#F5F2EA]/10 bg-[#0A1020] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {isVi ? chip.vi : chip.en}
                      {chip.count > 0 && (
                        <span className="ml-1 font-mono text-[10px] opacity-80">
                          {chip.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {filteredNotifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D4AF37]/25 bg-[#060913]/60 px-5 py-10 text-center">
                  <AstrolabeCrestIcon className="mx-auto h-7 w-7 text-[#D4AF37]/75" />
                  <p className="mt-3 text-sm font-medium text-[#F5F2EA]">
                    {isVi ? 'Không có thông báo trong mục này' : 'No alerts in this filter'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {isVi
                      ? 'Mọi cảnh báo đều được chọn lọc kỹ để tránh nhiễu. Bạn có thể chuyển sang tab Tất cả hoặc bấm Quét thông minh.'
                      : 'Alerts are strictly filtered to stay calm and useful.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {filteredNotifications.map((item) => {
                    const meta = CATEGORY_META[item.category] ?? CATEGORY_META.profile_nudge;
                    const isUnread = !item.readAt;
                    return (
                      <li
                        key={item.id}
                        className={`rounded-2xl border border-l-[3px] p-3.5 transition ${meta.stripeClass} ${
                          isUnread
                            ? 'border-[#D4AF37]/35 bg-[#D4AF37]/[0.06]'
                            : 'border-[#F5F2EA]/10 bg-[#0A1020]/75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] text-slate-300">
                            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                            <span>{isVi ? meta.vi : meta.en}</span>
                            {item.priority === 'high' && (
                              <span className="font-semibold text-amber-300">
                                • {isVi ? 'Quan trọng' : 'High'}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDismiss(item.id)}
                            aria-label={isVi ? 'Ẩn thông báo' : 'Dismiss'}
                            className="text-slate-500 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <p className="mt-1.5 text-sm font-semibold text-[#F5F2EA]">
                          {isVi ? item.titleVi : item.titleEn}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {isVi ? item.bodyVi : item.bodyEn}
                        </p>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              if (isUnread) await onMarkRead(item.id);
                              onNavigate(item.targetScreen);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#E5C76B] hover:underline cursor-pointer"
                          >
                            <span>
                              {isVi
                                ? item.actionLabelVi || 'Mở mục liên quan'
                                : item.actionLabelEn || 'Open'}
                            </span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="font-mono text-[10px] text-slate-500">
                            {new Date(item.createdAt).toLocaleDateString(isVi ? 'vi-VN' : 'en-US')}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Schedule Status Preview */}
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#0F172A] to-[#080E1C] p-4">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#F8E8B0]">
                      {isVi ? 'Lịch trình thông báo tiếp theo' : 'Next Alert Schedule'}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                      {schedulePreview}
                    </p>
                  </div>
                </div>
              </div>

              {/* 1-Click Profiles */}
              <div className="space-y-2 rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/70 p-4">
                <p className="text-xs font-semibold text-[#F8E8B0]">
                  {isVi ? 'Chế độ thông báo nhanh' : 'Quick Cadence Presets'}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['minimal', isVi ? 'Tối giản' : 'Calm', '2/d'],
                      ['balanced', isVi ? 'Tiêu chuẩn' : 'Balanced', '4/d'],
                      ['executive', isVi ? 'Điều hành' : 'Executive', '6/d'],
                    ] as const
                  ).map(([id, label, cap]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyPreset(id)}
                      className="flex flex-col items-center justify-center rounded-xl border border-[#D4AF37]/20 bg-[#060913] px-2 py-2 text-[11px] font-medium text-slate-200 transition hover:border-[#D4AF37]/50 hover:text-[#F8E8B0] cursor-pointer"
                    >
                      <span>{label}</span>
                      <span className="font-mono text-[10px] text-[#E5C76B]">{cap}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Web Push Activation Card */}
              <div className="space-y-3 rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020]/90 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F2EA]">
                      {isVi ? 'Thông báo đẩy trên thiết bị (Web Push)' : 'Device Web Push'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {!pushSupported
                        ? isVi
                          ? 'Trình duyệt không hỗ trợ Push nền — hãy xuất lịch .ics để nhận chuông báo native.'
                          : 'Web Push unavailable — export .ics calendar for native alarms.'
                        : pushSubscribed
                        ? isVi
                          ? 'Đang bật — nhận nhắc nhở ngay cả khi đóng ứng dụng.'
                          : 'Active — receives background alerts.'
                        : permission === 'denied'
                        ? isVi
                          ? 'Đã bị trình duyệt chặn quyền thông báo.'
                          : 'Permission denied in browser.'
                        : isVi
                        ? 'Tự động gửi bản tin sáng, Giờ vàng & hạn dự báo.'
                        : 'Get morning briefs, golden windows & due forecasts.'}
                    </p>
                  </div>
                  <ShieldCheck
                    className={`h-5 w-5 shrink-0 ${pushSubscribed ? 'text-emerald-300' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                </div>

                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#E5C76B] cursor-pointer"
                  >
                    {isVi
                      ? 'Đăng nhập Gmail để đồng bộ Push đa thiết bị'
                      : 'Sign in for multi-device push'}
                  </button>
                )}

                <div className="flex flex-wrap gap-2">
                  {pushSubscribed ? (
                    <button
                      type="button"
                      disabled={busyPush}
                      onClick={handleDisablePush}
                      className="min-h-[38px] rounded-xl border border-rose-400/35 px-3.5 text-xs font-medium text-rose-200 hover:bg-rose-500/10 cursor-pointer"
                    >
                      {isVi ? 'Tắt thông báo đẩy' : 'Disable Push'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyPush}
                      onClick={handleEnablePush}
                      className="btn-sheen min-h-[38px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
                    >
                      {isVi ? 'Bật thông báo đẩy' : 'Enable Push'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyPush}
                    onClick={handleTestPush}
                    className="min-h-[38px] rounded-xl border border-[#F5F2EA]/15 px-3.5 text-xs text-slate-200 hover:border-[#D4AF37]/40 cursor-pointer"
                  >
                    {isVi ? 'Gửi thử nghiệm' : 'Send Test'}
                  </button>
                  {pulse && (
                    <button
                      type="button"
                      onClick={handleDownloadIcs}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 px-3 text-xs text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVi ? 'Lịch .ics' : '.ics'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Granular Luxury Toggle Switches */}
              <div className="space-y-1 rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/70 p-3">
                <p className="inline-flex items-center gap-1.5 px-2 pb-1 pt-1 text-xs font-semibold text-[#F8E8B0]">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  {isVi ? 'Danh mục thông báo thông minh' : 'Smart Alert Categories'}
                </p>
                <LuxuryToggle
                  checked={draft.dailyBriefing}
                  onChange={(v) => applyDraftPatch({ dailyBriefing: v })}
                  label={isVi ? 'Bản tin Điều hành Sáng' : 'Morning Executive Briefing'}
                  hint={
                    isVi
                      ? 'Can-Chi, Âm lịch, Sun transit & 1 hành động 25 phút'
                      : 'Daily synthesis & top 25-min focus action'
                  }
                />
                <LuxuryToggle
                  checked={draft.goldenWindow}
                  onChange={(v) => applyDraftPatch({ goldenWindow: v })}
                  label={isVi ? 'Cảnh báo Giờ Hoàng Đạo' : 'Golden Window Alerts'}
                  hint={
                    isVi
                      ? 'Báo trước hoặc ngay khi vào khung giờ năng lượng đỉnh'
                      : 'Alerts right before & during daily peak hours'
                  }
                />
                <LuxuryToggle
                  checked={draft.predictionDue}
                  onChange={(v) => applyDraftPatch({ predictionDue: v })}
                  label={isVi ? 'Nhắc hạn xác minh dự báo (Sổ cái)' : 'Forecast verification due'}
                />
                <LuxuryToggle
                  checked={draft.solarTerm}
                  onChange={(v) => applyDraftPatch({ solarTerm: v })}
                  label={isVi ? 'Đếm ngược Tiết khí & Nhịp 12 tháng' : 'Solar-term shift countdown'}
                />
                <LuxuryToggle
                  checked={draft.streakSaver}
                  onChange={(v) => applyDraftPatch({ streakSaver: v })}
                  label={isVi ? 'Nhắc giữ chuỗi Check-in buổi tối' : 'Evening streak saver'}
                />
                <LuxuryToggle
                  checked={draft.calibrationCheck}
                  onChange={(v) => applyDraftPatch({ calibrationCheck: v })}
                  label={isVi ? 'Cảnh báo lệch tự tin (Hiệu chuẩn)' : 'Calibration bias insights'}
                />
                <LuxuryToggle
                  checked={draft.profileNudge}
                  onChange={(v) => applyDraftPatch({ profileNudge: v })}
                  label={isVi ? 'Gợi ý hoàn thiện hồ sơ sinh / tâm lý' : 'Profile completion nudges'}
                />
                <LuxuryToggle
                  checked={draft.adminAnnouncements}
                  onChange={(v) => applyDraftPatch({ adminAnnouncements: v })}
                  label={isVi ? 'Thông báo chính thức từ Prof.TOAN' : 'Official system updates'}
                />
              </div>

              {/* Quiet Hours & Frequency Cap */}
              <div className="space-y-3 rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/70 p-4 text-xs">
                <LuxuryToggle
                  checked={draft.quietHoursEnabled}
                  onChange={(v) => applyDraftPatch({ quietHoursEnabled: v })}
                  label={isVi ? 'Khung giờ yên lặng' : 'Quiet Hours'}
                  hint={
                    isVi
                      ? 'Tự động chặn thông báo đẩy trong giờ nghỉ ngơi'
                      : 'Suppress push alerts during rest hours'
                  }
                />
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Từ giờ' : 'Start'}</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={draft.quietStartHour}
                      onChange={(e) =>
                        applyDraftPatch({ quietStartHour: Number(e.target.value) }, false)
                      }
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Đến giờ' : 'End'}</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={draft.quietEndHour}
                      onChange={(e) =>
                        applyDraftPatch({ quietEndHour: Number(e.target.value) }, false)
                      }
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Giờ ưu tiên bản tin' : 'Morning brief hour'}</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={draft.preferredHour}
                      onChange={(e) =>
                        applyDraftPatch({ preferredHour: Number(e.target.value) }, false)
                      }
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Tối đa / ngày (1–8)' : 'Max / day (1–8)'}</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={draft.maxDailyAlerts}
                      onChange={(e) =>
                        applyDraftPatch({ maxDailyAlerts: Number(e.target.value) }, false)
                      }
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {isVi
                    ? 'Mọi tùy chọn được tự động lưu bền vững ngay khi bạn bật/tắt.'
                    : 'Every switch auto-saves durably as soon as you toggle it.'}
                </p>
                <button
                  type="button"
                  onClick={handleSavePrefs}
                  className="btn-sheen min-h-[42px] w-full rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] hover:brightness-105 cursor-pointer"
                >
                  {isVi ? 'Lưu cấu hình thông minh' : 'Save Smart Settings'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
