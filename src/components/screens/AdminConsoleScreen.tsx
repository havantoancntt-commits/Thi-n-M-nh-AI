import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BellRing,
  CheckCircle2,
  Download,
  Globe,
  Lock,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Unlock,
  Users,
} from 'lucide-react';
import type {
  AdminOverviewStats,
  AdminSecuritySnapshot,
  AdminUserRow,
  Language,
  NotificationPriority,
  ScreenId,
  UserAccount,
} from '../../lib/types';
import { NAV_LABELS } from '../../lib/i18n';
import { Panel, SectionHeader } from '../ui/Primitives';

export function AdminConsoleScreen({
  lang,
  user,
  token,
  onRefreshSession,
}: {
  lang: Language;
  user: UserAccount | null;
  token: string | null;
  onRefreshSession?: () => Promise<string | null>;
}) {
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<'overview' | 'users' | 'push' | 'audit'>('overview');
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [security, setSecurity] = useState<AdminSecuritySnapshot | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // User filter state
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState('all');

  // Broadcast push composer state
  const [audience, setAudience] = useState<'all' | 'pending_predictions' | 'missing_birth' | 'push_only' | 'single'>('all');
  const [targetUserId, setTargetUserId] = useState('');
  const [titleVi, setTitleVi] = useState('');
  const [bodyVi, setBodyVi] = useState('');
  const [targetScreen, setTargetScreen] = useState<ScreenId>('dashboard');
  const [priority, setPriority] = useState<NotificationPriority>('normal');
  const [sending, setSending] = useState(false);
  const [submittingIndexNow, setSubmittingIndexNow] = useState(false);

  const isAuthorizedAdmin = Boolean(
    user && user.role === 'admin' && user.email.toLowerCase() === 'prof.toan@gmail.com' && token
  );

  const authedFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const makeHeaders = (bearer: string): HeadersInit => ({
        ...(init.headers || {}),
        Authorization: `Bearer ${bearer}`,
      });
      if (!token) {
        return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const res = await fetch(url, { ...init, headers: makeHeaders(token) });
      if (res.status === 401 && onRefreshSession) {
        const freshToken = await onRefreshSession();
        if (freshToken && freshToken !== token) {
          return fetch(url, { ...init, headers: makeHeaders(freshToken) });
        }
      }
      return res;
    },
    [token, onRefreshSession]
  );

  const loadData = useCallback(async () => {
    if (!token || !isAuthorizedAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, uRes, secRes] = await Promise.all([
        authedFetch('/api/admin/overview'),
        authedFetch(`/api/admin/users?q=${encodeURIComponent(search)}&filter=${encodeURIComponent(userFilter)}`),
        authedFetch('/api/admin/security'),
      ]);
      if (!ovRes.ok) {
        const d = await ovRes.json().catch(() => ({}));
        setErrorMsg(d.message || (isVi ? 'Không có quyền truy cập Quản trị.' : 'Admin access denied.'));
        return;
      }
      const ovData = (await ovRes.json()) as AdminOverviewStats;
      const uData = (await uRes.json()) as { users: AdminUserRow[] };
      setOverview(ovData);
      setUsers(uData.users || []);
      if (secRes.ok) {
        setSecurity((await secRes.json()) as AdminSecuritySnapshot);
      }
    } catch {
      setErrorMsg(isVi ? 'Không thể tải dữ liệu quản trị từ máy chủ.' : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [token, isAuthorizedAdmin, authedFetch, search, userFilter, isVi]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-refresh live presence & stats every 15s while Admin overview tab is visible
  useEffect(() => {
    if (!isAuthorizedAdmin || tab !== 'overview') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadData();
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [isAuthorizedAdmin, tab, loadData]);

  const handleToggleUserStatus = async (row: AdminUserRow) => {
    if (!token) return;
    setFeedback(null);
    const nextStatus = row.status === 'suspended' ? 'active' : 'suspended';
    const res = await authedFetch(`/api/admin/users/${encodeURIComponent(row.id)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(data.message || 'Không thể cập nhật trạng thái.');
      return;
    }
    setFeedback(
      nextStatus === 'suspended'
        ? `Đã tạm khóa ${row.email}.`
        : `Đã mở khóa ${row.email}.`
    );
    await loadData();
  };

  const handleExportCsv = async () => {
    if (!token) return;
    const res = await authedFetch('/api/admin/export-csv');
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thien-menh-users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSubmitIndexNow = async () => {
    if (!token || submittingIndexNow) return;
    setSubmittingIndexNow(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await authedFetch('/api/seo/indexnow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.message ||
            (isVi
              ? 'Không thể gửi thông báo lập chỉ mục IndexNow.'
              : 'Failed to submit IndexNow ping.')
        );
        return;
      }
      setFeedback(
        data.message ||
          (isVi
            ? `Đã gửi thành công ${data.submittedCount ?? 0} URL tới IndexNow.`
            : `Submitted ${data.submittedCount ?? 0} URLs to IndexNow.`)
      );
    } catch {
      setErrorMsg(
        isVi
          ? 'Lỗi kết nối khi gửi thông báo IndexNow.'
          : 'Network error while submitting IndexNow.'
      );
    } finally {
      setSubmittingIndexNow(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !titleVi.trim() || !bodyVi.trim()) return;
    setSending(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await authedFetch('/api/admin/notifications/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audience,
          targetUserId: audience === 'single' ? targetUserId : undefined,
          titleVi: titleVi.trim(),
          bodyVi: bodyVi.trim(),
          targetScreen,
          priority,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Không thể gửi thông báo.');
        return;
      }
      setFeedback(
        isVi
          ? `Đã gửi thành công tới ${data.inAppSent} hộp thư (Web Push: ${data.pushDelivered}/${data.pushTargets} thiết bị).`
          : `Sent to ${data.inAppSent} inboxes (${data.pushDelivered}/${data.pushTargets} pushes delivered).`
      );
      setTitleVi('');
      setBodyVi('');
      await loadData();
    } finally {
      setSending(false);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <Panel className="mx-auto max-w-xl space-y-3 py-12 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
        <h2 className="font-display text-3xl font-semibold text-[#F5F2EA]">
          {isVi ? 'Khu vực chỉ dành cho Quản trị viên' : 'Admin Access Only'}
        </h2>
        <p className="text-xs leading-relaxed text-slate-300">
          {isVi
            ? 'Trung tâm Quản trị hệ thống chỉ mở cho tài khoản Google (Gmail) đã xác thực là prof.toan@gmail.com. Mọi truy cập trái phép đều bị chặn phía máy chủ.'
            : 'This console is strictly restricted to the verified system administrator Google account.'}
        </p>
      </Panel>
    );
  }

  // 14-day SVG Traffic Chart Geometry
  const daily = overview?.dailyVisits14d ?? [];
  const maxV = Math.max(4, ...daily.map((d) => d.visits));
  const chartW = 720;
  const chartH = 190;
  const pL = 32;
  const pR = 16;
  const pT = 16;
  const pB = 30;
  const plotW = chartW - pL - pR;
  const plotH = chartH - pT - pB;
  const barStep = daily.length > 0 ? plotW / daily.length : plotW;
  const barW = Math.max(8, barStep * 0.56);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="System Control Center · prof.toan@gmail.com"
        title={isVi ? 'Quản trị hệ thống Thiên Mệnh AI' : 'System Admin Console'}
        subtitle={
          isVi
            ? 'Thống kê truy cập ẩn danh tuân thủ Nghị định 13/2023, quản trị người dùng, phát thông báo đẩy Web Push theo phân nhóm và theo dõi nhật ký bảo mật.'
            : 'Privacy-safe access analytics, user governance, targeted Web Push broadcasts, and audit logs.'
        }
        epistemic="VERIFIED"
        lang={lang}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 px-3.5 text-xs font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={handleSubmitIndexNow}
              disabled={submittingIndexNow}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 px-3.5 text-xs font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 disabled:opacity-60 cursor-pointer"
            >
              <Globe className={`h-3.5 w-3.5 ${submittingIndexNow ? 'animate-pulse' : ''}`} aria-hidden="true" />
              <span>{submittingIndexNow ? (isVi ? 'Đang gửi…' : 'Submitting…') : (isVi ? 'Gửi IndexNow' : 'Ping IndexNow')}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-sheen inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Xuất CSV' : 'Export CSV'}</span>
            </button>
          </div>
        }
      />

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-200">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={loadData}
            className="shrink-0 font-semibold text-[#E5C76B] underline underline-offset-4 hover:text-[#F5F2EA] cursor-pointer"
          >
            {isVi ? 'Thử tải lại' : 'Retry'}
          </button>
        </div>
      )}
      {feedback && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Segmented Navigation Tabs (2x2 symmetrical grid on mobile, inline row on desktop) */}
      <div
        role="tablist"
        aria-label={isVi ? 'Danh mục quản trị' : 'Admin tabs'}
        className="grid grid-cols-2 gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#0A1020] p-1 sm:flex sm:flex-wrap"
      >
        {([
          ['overview', isVi ? 'Tổng quan' : 'Analytics', Activity],
          ['users', isVi ? `Người dùng (${users.length})` : `Users (${users.length})`, Users],
          ['push', isVi ? 'Thông báo đẩy' : 'Push Broadcast', BellRing],
          ['audit', isVi ? 'Nhật ký hệ thống' : 'Audit Logs', Shield],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`seg-tab inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] sm:justify-start sm:gap-2 sm:px-4 whitespace-nowrap cursor-pointer ${
              tab === key ? 'seg-tab-active' : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ANALYTICS OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          {overview.livePresence && (
            <Panel className="space-y-4 border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] via-[#080D1A] to-[#060913]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                    {overview.livePresence.onlineNow > 0 && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/75" />
                    )}
                    <span
                      className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                        overview.livePresence.onlineNow > 0 ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                    />
                  </span>
                  <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                    {isVi ? 'Giám sát trực tuyến thời gian thực' : 'Real-Time Presence Monitor'}
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] text-slate-400">
                  {overview.livePresence.storageScope === 'GLOBAL_PERSISTENT_KV'
                    ? isVi
                      ? 'Nguồn: Kho KV toàn cầu (cộng dồn vĩnh viễn) · Tự làm mới 15s'
                      : 'Store: Global Persistent KV (lifetime cumulative) · 15s refresh'
                    : overview.livePresence.storageScope === 'PERSISTENT_STORE'
                      ? isVi
                        ? 'Nguồn: Ổ đĩa máy chủ (bền vững) · Tự làm mới 15s'
                        : 'Store: Persistent server disk · 15s refresh'
                      : isVi
                        ? 'Nguồn: Bộ nhớ tạm Serverless (/tmp) · Theo từng phiên máy chủ'
                        : 'Store: Ephemeral Serverless (/tmp) · Instance-scoped'}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-emerald-400/20 bg-[#060913]/70 p-3.5">
                  <p className="text-[10.5px] uppercase tracking-[0.1em] text-emerald-300/90">
                    {isVi ? 'Đang online ngay lúc này' : 'Online Right Now'}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#F8E8B0]">
                    {overview.livePresence.onlineNow}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {isVi
                      ? `${overview.livePresence.onlineAuthenticated} đã đăng nhập · ${Math.max(0, overview.livePresence.onlineNow - overview.livePresence.onlineAuthenticated)} khách`
                      : `${overview.livePresence.onlineAuthenticated} signed in · ${Math.max(0, overview.livePresence.onlineNow - overview.livePresence.onlineAuthenticated)} guests`}
                  </p>
                </div>

                <div className="rounded-xl border border-[#D4AF37]/20 bg-[#060913]/70 p-3.5">
                  <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                    {isVi ? 'Đỉnh online hôm nay' : 'Peak Online Today'}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#F5F2EA]">
                    {overview.livePresence.peakOnlineToday}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {isVi ? 'Ghi nhận thực tế (UTC+7)' : 'Observed real peak (UTC+7)'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-3.5">
                  <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                    {isVi ? 'Khách duy nhất hôm nay' : 'Unique Visitors Today'}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-sky-300">
                    {overview.livePresence.uniqueSessionsToday}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {typeof overview.livePresence.returningSessionsToday === 'number'
                      ? isVi
                        ? `${overview.livePresence.returningSessionsToday} quay lại · Mã băm SHA-256`
                        : `${overview.livePresence.returningSessionsToday} returning · SHA-256`
                      : isVi
                        ? 'Mã băm SHA-256, không lưu IP'
                        : 'SHA-256 hashed, zero IPs'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-3.5">
                  <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                    {isVi ? 'Thiết bị đang online' : 'Active Devices Now'}
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500">Mob</p>
                      <p className="font-semibold text-[#F8E8B0]">{overview.livePresence.onlineDevices.mobile}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Desk</p>
                      <p className="font-semibold text-sky-300">{overview.livePresence.onlineDevices.desktop}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Tab</p>
                      <p className="font-semibold text-violet-300">{overview.livePresence.onlineDevices.tablet}</p>
                    </div>
                  </div>
                </div>
              </div>

              {overview.livePresence.onlineScreens.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#D4AF37]/15 pt-3 text-[11px]">
                  <span className="text-slate-400">
                    {isVi ? 'Đang xem trực tiếp:' : 'Active screens:'}
                  </span>
                  {overview.livePresence.onlineScreens.map((s) => (
                    <span
                      key={s.screen}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#060913]/80 px-2.5 py-1 text-slate-200"
                    >
                      <span>{NAV_LABELS[s.screen as ScreenId]?.[lang] ?? s.screen}</span>
                      <span className="font-mono font-semibold text-[#E5C76B]">{s.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </Panel>
          )}

          {security && (
            <Panel className="space-y-4 border-emerald-400/25 bg-gradient-to-br from-[#07131A] via-[#080D1A] to-[#060913]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Shield className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                  <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                    {isVi ? 'Lá chắn Bảo mật & Chống DDoS' : 'Security & Anti-DDoS Shield'}
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] text-emerald-300/90">
                  {security.distributedRateLimit
                    ? isVi
                      ? 'Đang bật · Giới hạn phân tán KV + CSP + HMAC'
                      : 'Active · Distributed KV + CSP + HMAC'
                    : isVi
                      ? 'Đang bật · Giới hạn cục bộ + CSP + HMAC'
                      : 'Active · Local Window + CSP + HMAC'}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  { label: isVi ? 'Chặn dò quét' : 'Blocked Probes', value: security.blockedProbes },
                  { label: isVi ? 'Chặn vượt tần suất' : 'Rate Limited', value: security.rateLimitedCount },
                  { label: isVi ? 'Khóa dò mật khẩu' : 'Brute-Force Locks', value: security.bruteForceLockouts },
                  { label: isVi ? 'Chặn dữ liệu độc' : 'Bad Payloads', value: security.payloadRejections + security.queryBlocks },
                  { label: isVi ? 'IP đang tạm khóa' : 'Temp-Blocked IPs', value: security.activeJailedClients },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-3">
                    <p className="text-[10.5px] uppercase tracking-[0.08em] text-slate-400">{item.label}</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]">{item.value}</p>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {[
              { label: isVi ? 'Tổng người dùng' : 'Total Users', value: overview.totals.users, sub: `${overview.totals.verifiedGoogleUsers} Google verified` },
              { label: isVi ? 'Hoạt động 24h' : 'Active 24h', value: overview.totals.activeUsers24h, sub: `${overview.totals.activeUsers7d} / 7 ngày` },
              {
                label: isVi ? 'Lượt truy cập thực (hôm nay)' : 'Real Visits Today',
                value: overview.totals.todayVisits,
                sub: isVi ? `Tổng tích lũy: ${overview.totals.totalVisits}` : `Lifetime: ${overview.totals.totalVisits}`,
              },
              {
                label: isVi ? 'Lượt xem màn hình' : 'Screen Views',
                value: overview.totals.totalScreenViews ?? overview.totals.totalVisits,
                sub: isVi
                  ? `${overview.totals.screenViewsToday ?? 0} hôm nay · ${overview.totals.avgViewsPerVisit ?? 0}/lượt`
                  : `${overview.totals.screenViewsToday ?? 0} today · ${overview.totals.avgViewsPerVisit ?? 0}/visit`,
              },
              {
                label: isVi ? 'Khách duy nhất (7d)' : 'Unique Visitors (7d)',
                value: overview.totals.uniqueSessions7d,
                sub: isVi ? 'Lọc bot · Chuẩn 30 phút' : 'Bot-filtered · 30m rule',
              },
              { label: isVi ? 'Thiết bị bật Push' : 'Push Opt-in', value: overview.totals.pushSubscribers, sub: `${overview.totals.notificationsRead}/${overview.totals.notificationsSent} đã đọc` },
            ].map((stat) => (
              <Panel key={stat.label} className="space-y-1">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">{stat.label}</p>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]">{stat.value}</p>
                <p className="text-[11px] text-slate-400">{stat.sub}</p>
              </Panel>
            ))}
          </div>

          <Panel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Lưu lượng truy cập 14 ngày gần nhất' : '14-Day Traffic'}
              </h2>
              <span className="font-mono text-[10.5px] text-slate-400">
                VAPID: {overview.vapidMode === 'env' ? 'ENV (Persistent)' : 'In-memory Preview'} · Gemini: {overview.geminiConfigured ? 'Ready' : 'Not set'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="min-w-[560px] w-full select-none" role="img" aria-label={isVi ? 'Biểu đồ truy cập 14 ngày' : '14-day visits chart'}>
                <defs>
                  <linearGradient id="adminBarGold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F8E8B0" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.35" />
                  </linearGradient>
                </defs>
                {[0, 0.5, 1].map((t) => {
                  const y = pT + (1 - t) * plotH;
                  return (
                    <g key={t}>
                      <line x1={pL} y1={y} x2={chartW - pR} y2={y} stroke="rgba(245,242,234,0.08)" />
                      <text x={pL - 6} y={y + 3} textAnchor="end" className="fill-slate-500 font-mono text-[9px]">
                        {Math.round(maxV * t)}
                      </text>
                    </g>
                  );
                })}
                {daily.map((d, i) => {
                  const h = (d.visits / maxV) * plotH;
                  const x = pL + i * barStep + (barStep - barW) / 2;
                  const y = pT + plotH - h;
                  return (
                    <g key={d.date}>
                      <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="4" fill="url(#adminBarGold)" />
                      <text x={x + barW / 2} y={chartH - 10} textAnchor="middle" className="fill-slate-400 font-mono text-[9px]">
                        {d.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel className="space-y-3">
              <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Màn hình được truy cập nhiều nhất' : 'Top Screens'}
              </h3>
              {overview.topScreens.length === 0 ? (
                <p className="text-xs text-slate-400">{isVi ? 'Chưa có lượt truy cập nào.' : 'No visits recorded yet.'}</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {overview.topScreens.map((s) => {
                    const topCount = overview.topScreens[0].count || 1;
                    const label = NAV_LABELS[s.screen as ScreenId]?.[lang] ?? s.screen;
                    return (
                      <li key={s.screen} className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-200">{label}</span>
                          <span className="font-mono tabular-nums text-[#E5C76B]">{s.count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#F5F2EA]/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0]"
                            style={{ width: `${Math.max(6, (s.count / topCount) * 100)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel className="space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Thiết bị & Ngôn ngữ' : 'Devices & Languages'}
              </h3>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
                  <p className="text-[10.5px] text-slate-400">Mobile</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#F8E8B0]">{overview.deviceSplit.mobile}</p>
                </div>
                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
                  <p className="text-[10.5px] text-slate-400">Desktop</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-sky-300">{overview.deviceSplit.desktop}</p>
                </div>
                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
                  <p className="text-[10.5px] text-slate-400">Tablet</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-violet-300">{overview.deviceSplit.tablet}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
                  <p className="text-[10.5px] text-slate-400">Tiếng Việt</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-emerald-300">{overview.languageSplit.vi}</p>
                </div>
                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
                  <p className="text-[10.5px] text-slate-400">English</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-slate-200">{overview.languageSplit.en}</p>
                </div>
              </div>
              {overview.vapidMode === 'ephemeral' && (
                <p className="rounded-xl border border-amber-400/25 bg-amber-950/20 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                  {isVi
                    ? 'Lưu ý: VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY đang chạy chế độ tạm trong bộ nhớ. Để giữ đăng ký thông báo đẩy vĩnh viễn khi triển khai thực tế, hãy thêm hai khóa này vào Settings → Secrets.'
                    : 'Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Settings → Secrets to persist push subscriptions across restarts.'}
                </p>
              )}
            </Panel>
          </div>
        </div>
      )}

      {/* TAB 2: USERS GOVERNANCE */}
      {tab === 'users' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? 'Tìm theo email hoặc họ tên…' : 'Search email or name…'}
                className="min-h-[40px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] pl-9 pr-3 text-xs text-[#F5F2EA]"
              />
            </div>
            <select
              aria-label={isVi ? 'Lọc người dùng' : 'Filter users'}
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-xs text-[#F5F2EA]"
            >
              <option value="all">{isVi ? 'Tất cả' : 'All'}</option>
              <option value="google">Google Verified</option>
              <option value="password">{isVi ? 'Mật khẩu' : 'Password'}</option>
              <option value="has-birth">{isVi ? 'Đã nhập lá số' : 'Has Birth Data'}</option>
              <option value="push">{isVi ? 'Đã bật Push' : 'Push Enabled'}</option>
              <option value="suspended">{isVi ? 'Đang tạm khóa' : 'Suspended'}</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#D4AF37]/20 text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                  <th className="py-2.5 pr-3">{isVi ? 'Tài khoản' : 'Account'}</th>
                  <th className="px-3 py-2.5">{isVi ? 'Xác thực' : 'Auth'}</th>
                  <th className="px-3 py-2.5">{isVi ? 'Hồ sơ' : 'Data'}</th>
                  <th className="px-3 py-2.5">{isVi ? 'Dự báo / AI' : 'Activity'}</th>
                  <th className="px-3 py-2.5">Push</th>
                  <th className="px-3 py-2.5">{isVi ? 'Hoạt động gần nhất' : 'Last Active'}</th>
                  <th className="pl-3 py-2.5 text-right">{isVi ? 'Thao tác' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      {isVi ? 'Không tìm thấy tài khoản phù hợp.' : 'No matching users.'}
                    </td>
                  </tr>
                ) : (
                  users.map((row) => {
                    const isSelfAdmin = row.email.toLowerCase() === 'prof.toan@gmail.com';
                    return (
                      <tr key={row.id}>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-[#F5F2EA]">
                            {row.fullName}{' '}
                            {isSelfAdmin && <span className="text-[10px] font-semibold text-[#E5C76B]">· ADMIN</span>}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">{row.email}</div>
                        </td>
                        <td className="px-3 py-3 text-slate-300">
                          {row.authProvider === 'google' ? (row.emailVerified ? 'Google ✓' : 'Google') : 'Email'}
                        </td>
                        <td className="px-3 py-3 text-slate-300">
                          {row.hasBirthProfile ? 'Lá số ✓' : '—'} · {row.hasBigFive ? 'Big5 ✓' : '—'}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums text-slate-300">
                          {row.predictionCount} ({row.verifiedCount} ✓) · AI {row.councilCount}
                        </td>
                        <td className="px-3 py-3">
                          <span className={row.pushSubscribed ? 'text-emerald-300' : 'text-slate-500'}>
                            {row.pushSubscribed ? 'Bật' : 'Tắt'}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-400">
                          {row.lastActiveAt ? new Date(row.lastActiveAt).toLocaleString(isVi ? 'vi-VN' : 'en-US') : '—'}
                        </td>
                        <td className="pl-3 py-3 text-right">
                          {isSelfAdmin ? (
                            <span className="text-[11px] text-[#E5C76B]">Protected</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(row)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                                row.status === 'suspended'
                                  ? 'border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/10'
                                  : 'border-rose-400/35 text-rose-300 hover:bg-rose-500/10'
                              }`}
                            >
                              {row.status === 'suspended' ? (
                                <>
                                  <Unlock className="h-3 w-3" aria-hidden="true" />
                                  <span>{isVi ? 'Mở khóa' : 'Unlock'}</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" aria-hidden="true" />
                                  <span>{isVi ? 'Tạm khóa' : 'Suspend'}</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* TAB 3: TARGETED SMART PUSH BROADCAST */}
      {tab === 'push' && (
        <Panel className="max-w-3xl space-y-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Phát thông báo đẩy thông minh theo phân nhóm' : 'Targeted Smart Push Composer'}
            </h2>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Chỉ gửi tới người dùng đã bật nhận thông báo (trừ tin cá nhân trực tiếp). Tự động truyền đồng thời vào hộp thư trong ứng dụng và thiết bị Web Push.'
                : 'Delivers simultaneously to in-app inbox and subscribed Web Push devices.'}
            </p>
          </div>
          <form onSubmit={handleSendBroadcast} className="space-y-4 text-xs">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-slate-300">
                <span>{isVi ? 'Đối tượng nhận' : 'Audience'}</span>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as typeof audience)}
                  className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-[#F5F2EA]"
                >
                  <option value="all">{isVi ? 'Tất cả người dùng đồng ý nhận' : 'All opted-in users'}</option>
                  <option value="pending_predictions">{isVi ? 'Người đang có dự báo chờ xác minh' : 'Users with pending forecasts'}</option>
                  <option value="missing_birth">{isVi ? 'Người chưa nhập dữ liệu sinh' : 'Users missing birth data'}</option>
                  <option value="push_only">{isVi ? 'Chỉ người đã bật Web Push' : 'Web Push subscribers only'}</option>
                  <option value="single">{isVi ? 'Gửi đích danh 1 tài khoản' : 'Single user'}</option>
                </select>
              </label>

              {audience === 'single' ? (
                <label className="space-y-1.5 text-slate-300">
                  <span>{isVi ? 'Chọn tài khoản' : 'Select user'}</span>
                  <select
                    required
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-[#F5F2EA]"
                  >
                    <option value="">{isVi ? '-- Chọn người dùng --' : '-- Choose --'}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="space-y-1.5 text-slate-300">
                  <span>{isVi ? 'Mức độ ưu tiên' : 'Priority'}</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as NotificationPriority)}
                    className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-[#F5F2EA]"
                  >
                    <option value="normal">{isVi ? 'Bình thường' : 'Normal'}</option>
                    <option value="high">{isVi ? 'Ưu tiên cao' : 'High'}</option>
                    <option value="low">{isVi ? 'Nhẹ nhàng' : 'Low'}</option>
                  </select>
                </label>
              )}
            </div>

            <label className="block space-y-1.5 text-slate-300">
              <span>{isVi ? 'Màn hình mở ra khi chạm vào thông báo' : 'Deep-link Screen'}</span>
              <select
                value={targetScreen}
                onChange={(e) => setTargetScreen(e.target.value as ScreenId)}
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-[#F5F2EA]"
              >
                {(['dashboard', 'timing-radar', 'calibration', 'ledger', 'forecast', 'council', 'birth-input', 'settings'] as ScreenId[]).map((id) => (
                  <option key={id} value={id}>
                    {NAV_LABELS[id][lang]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-slate-300">
              <span>{isVi ? 'Tiêu đề thông báo' : 'Title'}</span>
              <input
                required
                minLength={3}
                maxLength={120}
                value={titleVi}
                onChange={(e) => setTitleVi(e.target.value)}
                placeholder={isVi ? 'Ví dụ: Cập nhật tiết khí mới & gợi ý kế hoạch tháng' : 'Title…'}
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-[#F5F2EA]"
              />
            </label>

            <label className="block space-y-1.5 text-slate-300">
              <span>{isVi ? 'Nội dung chi tiết' : 'Message Body'}</span>
              <textarea
                required
                minLength={5}
                maxLength={500}
                rows={4}
                value={bodyVi}
                onChange={(e) => setBodyVi(e.target.value)}
                placeholder={isVi ? 'Nhập thông điệp ngắn gọn, rõ ràng, không tạo nỗi sợ hãi…' : 'Clear, calm message…'}
                className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] p-3.5 text-[#F5F2EA]"
              />
            </label>

            <button
              type="submit"
              disabled={sending}
              className="btn-sheen inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-xs font-semibold text-[#060913] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{sending ? (isVi ? 'Đang phát…' : 'Sending…') : (isVi ? 'Phát thông báo ngay' : 'Send Broadcast')}</span>
            </button>
          </form>
        </Panel>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {tab === 'audit' && overview && (
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Nhật ký hoạt động & bảo mật gần nhất' : 'Recent Audit Trail'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#D4AF37]/20 text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                  <th className="py-2 pr-3">{isVi ? 'Thời gian' : 'Time'}</th>
                  <th className="px-3 py-2">{isVi ? 'Hành động' : 'Action'}</th>
                  <th className="pl-3 py-2">{isVi ? 'Chi tiết' : 'Summary'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5">
                {overview.recentAudit.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-400">
                      {isVi ? 'Chưa có nhật ký nào.' : 'No logs yet.'}
                    </td>
                  </tr>
                ) : (
                  overview.recentAudit.map((log) => (
                    <tr key={log.id}>
                      <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-slate-400">
                        {new Date(log.timestamp).toLocaleString(isVi ? 'vi-VN' : 'en-US')}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#E5C76B]">{log.action}</td>
                      <td className="pl-3 py-2.5 text-slate-200">{log.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
