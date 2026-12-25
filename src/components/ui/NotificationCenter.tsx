import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Language,
  NotificationItem,
  NotificationPreferences,
  ScreenId,
  UserAccount,
} from '../../lib/types';
import {
  getNotificationPermission,
  isPushSupported,
  showLocalNotificationPreview,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../../lib/notifications/pushClient';

const CATEGORY_META: Record<
  NotificationItem['category'],
  { vi: string; en: string; dotClass: string }
> = {
  prediction_due: { vi: 'Hạn dự báo', en: 'Forecast Due', dotClass: 'bg-amber-300' },
  solar_term: { vi: 'Tiết khí & Nhịp', en: 'Solar Rhythm', dotClass: 'bg-[#E5C76B]' },
  calibration_check: { vi: 'Hiệu chuẩn', en: 'Calibration', dotClass: 'bg-sky-300' },
  profile_nudge: { vi: 'Hồ sơ', en: 'Profile', dotClass: 'bg-violet-300' },
  admin_message: { vi: 'Quản trị', en: 'Official', dotClass: 'bg-emerald-300' },
};

export function NotificationCenterDrawer({
  open,
  lang,
  user,
  token,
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
}: {
  open: boolean;
  lang: Language;
  user: UserAccount | null;
  token: string | null;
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
}) {
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<'inbox' | 'prefs'>('inbox');
  const [draft, setDraft] = useState<Omit<NotificationPreferences, 'updatedAt'>>({
    pushEnabled: preferences.pushEnabled,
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

  React.useEffect(() => {
    setDraft({
      pushEnabled: preferences.pushEnabled,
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

  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const permission = getNotificationPermission();
  const pushSupported = isPushSupported();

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
              ? 'Trình duyệt hiện tại chưa hỗ trợ Web Push nền.'
              : 'Background Web Push is not supported in this browser.'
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
          'Thiên Mệnh AI',
          isVi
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
      setStatusMsg(isVi ? 'Đã tắt thông báo đẩy trên thiết bị này.' : 'Push disabled on this device.');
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
          setStatusMsg(isVi ? 'Đã gửi thông báo đẩy thử thành công.' : 'Test push delivered.');
          return;
        }
      }
      const shown = await showLocalNotificationPreview(
        'Thiên Mệnh AI · Thông báo thông minh',
        isVi
          ? 'Hệ thống nhắc hạn dự báo, tiết khí và hiệu chuẩn đã sẵn sàng phục vụ bạn.'
          : 'Smart prediction, solar-term, and calibration alerts are ready.',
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
    await onSavePreferences(draft);
    setStatusMsg(
      isVi
        ? 'Đã lưu cài đặt thông báo đẩy & giờ yên lặng cá nhân.'
        : 'Notification preferences saved.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={isVi ? 'Trung tâm thông báo thông minh' : 'Smart Notification Center'}>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#D4AF37]/25 bg-[#080E1C] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D4AF37]/15 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10">
              <BellRing className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold leading-none text-[#F5F2EA]">
                {isVi ? 'Thông báo thông minh' : 'Smart Alerts'}
              </h2>
              <p className="mt-1 text-[11px] text-slate-400">
                {unreadCount > 0
                  ? isVi
                    ? `${unreadCount} chưa đọc · Cá nhân hóa theo hồ sơ`
                    : `${unreadCount} unread · Personalized`
                  : isVi
                  ? 'Không gian yên tĩnh · Không làm phiền'
                  : 'All caught up'}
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
              <span>{isVi ? `Hộp thư (${notifications.length})` : `Inbox (${notifications.length})`}</span>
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
              <span>{isVi ? 'Cài đặt đẩy' : 'Push Settings'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {statusMsg && (
            <div className="mb-3 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#F8E8B0]">
              {statusMsg}
            </div>
          )}

          {tab === 'inbox' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onSync}
                  disabled={syncing}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 px-3 text-[11px] font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{isVi ? 'Quét nhắc nhở mới' : 'Scan Smart Alerts'}</span>
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex min-h-[34px] items-center gap-1 text-[11px] text-slate-300 hover:text-[#F8E8B0] cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? 'Đánh dấu đã đọc' : 'Mark all read'}</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D4AF37]/25 bg-[#060913]/60 px-5 py-10 text-center">
                  <Sparkles className="mx-auto h-7 w-7 text-[#D4AF37]/70" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-[#F5F2EA]">
                    {isVi ? 'Chưa có thông báo mới' : 'No alerts yet'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {isVi
                      ? 'Khi bạn nhập dữ liệu sinh hoặc khóa dự báo có ngày đến hạn, hệ thống sẽ tự động tạo nhắc nhở đúng thời điểm tại đây.'
                      : 'Add birth data or lock predictions to receive personalized alerts here.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {notifications.map((item) => {
                    const meta = CATEGORY_META[item.category];
                    const isUnread = !item.readAt;
                    return (
                      <li
                        key={item.id}
                        className={`rounded-2xl border p-3.5 transition ${
                          isUnread
                            ? 'border-[#D4AF37]/40 bg-[#D4AF37]/[0.07]'
                            : 'border-[#F5F2EA]/10 bg-[#0A1020]/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 text-[10.5px] uppercase tracking-[0.12em] text-slate-300">
                            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                            <span>{isVi ? meta.vi : meta.en}</span>
                            {item.priority === 'high' && (
                              <span className="font-semibold text-amber-300">• {isVi ? 'Ưu tiên' : 'Priority'}</span>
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
                            <span>{isVi ? 'Mở mục liên quan' : 'Open'}</span>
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
                          ? 'Trình duyệt hiện tại không hỗ trợ Web Push nền.'
                          : 'Browser does not support Web Push.'
                        : pushSubscribed
                        ? isVi
                          ? 'Đang bật — nhận nhắc nhở ngay cả khi đóng ứng dụng.'
                          : 'Active — receives background alerts.'
                        : permission === 'denied'
                        ? isVi
                          ? 'Đã bị trình duyệt chặn quyền thông báo.'
                          : 'Permission denied in browser.'
                        : isVi
                        ? 'Tự động gửi đúng hạn dự báo & tiết khí mới.'
                        : 'Get timely forecast & solar-term reminders.'}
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
                    {isVi ? 'Đăng nhập Gmail để đồng bộ Push đa thiết bị' : 'Sign in for multi-device push'}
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
                </div>
              </div>

              {/* Granular Topics */}
              <div className="space-y-2.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/70 p-4 text-xs">
                <p className="font-semibold text-[#F8E8B0]">
                  {isVi ? 'Chủ đề thông minh cá nhân hóa' : 'Personalized Alert Topics'}
                </p>
                {([
                  ['predictionDue', isVi ? 'Nhắc hạn xác minh dự báo (Sổ cái)' : 'Forecast verification due reminders'],
                  ['solarTerm', isVi ? 'Chuyển tiết khí & Nhịp 12 tháng' : 'Solar terms & monthly rhythm shifts'],
                  ['calibrationCheck', isVi ? 'Cảnh báo lệch tự tin (Hiệu chuẩn)' : 'Calibration bias insights'],
                  ['profileNudge', isVi ? 'Gợi ý hoàn thiện hồ sơ sinh / tâm lý' : 'Profile completion nudges'],
                  ['adminAnnouncements', isVi ? 'Thông báo chính thức từ Prof.TOAN' : 'Official system updates'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between gap-3 py-1 text-slate-200">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={draft[key]}
                      onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                      className="h-4 w-4 accent-[#D4AF37]"
                    />
                  </label>
                ))}
              </div>

              {/* Quiet Hours & Frequency Cap */}
              <div className="space-y-3 rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/70 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#F8E8B0]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {isVi ? 'Khung giờ yên lặng' : 'Quiet Hours'}
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.quietHoursEnabled}
                    onChange={(e) => setDraft({ ...draft, quietHoursEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#D4AF37]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Từ giờ' : 'Start'}</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={draft.quietStartHour}
                      onChange={(e) => setDraft({ ...draft, quietStartHour: Number(e.target.value) })}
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
                      onChange={(e) => setDraft({ ...draft, quietEndHour: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Giờ ưu tiên nhận' : 'Preferred hour'}</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={draft.preferredHour}
                      onChange={(e) => setDraft({ ...draft, preferredHour: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                  <label className="space-y-1 text-slate-400">
                    <span>{isVi ? 'Tối đa / ngày' : 'Max per day'}</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={draft.maxDailyAlerts}
                      onChange={(e) => setDraft({ ...draft, maxDailyAlerts: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-2.5 py-2 font-mono text-[#F5F2EA]"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={handleSavePrefs}
                  className="min-h-[40px] w-full rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] hover:bg-[#E5C76B] cursor-pointer"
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
