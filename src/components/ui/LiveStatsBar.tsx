import React, { useEffect, useId, useRef, useState } from 'react';
import { Eye, Globe, Info, Users, X } from 'lucide-react';
import { useLiveStats } from '../../hooks/useLiveStats';
import type { Language, ScreenId } from '../../lib/types';

function formatNumber(n: number | undefined, lang: Language): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(Math.max(0, Math.floor(n)));
}

/**
 * Official minimalist real-time traffic strip for public footer.
 * Displays strictly verified, bot-filtered server counts (30-min session rule, UTC+7).
 * Never fabricates or pads numbers.
 */
export function LiveStatsBar({
  lang,
  screen = 'landing',
  token = null,
}: {
  lang: Language;
  screen?: ScreenId;
  token?: string | null;
}) {
  const isVi = lang === 'vi';
  const { stats, loading } = useLiveStats({ screen, lang, token, pollStats: true });
  const [detailsOpen, setDetailsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!detailsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setDetailsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [detailsOpen]);

  const onlineCount = stats?.onlineNow;
  const isLive = typeof onlineCount === 'number' && onlineCount > 0;

  const scopeLabel =
    stats?.storageScope === 'GLOBAL_PERSISTENT_KV'
      ? isVi
        ? 'Kho toàn cầu bền vững (đa vùng)'
        : 'Global persistent KV (multi-region)'
      : stats?.storageScope === 'PERSISTENT_STORE'
        ? isVi
          ? 'Máy chủ lưu trữ bền vững'
          : 'Persistent server store'
        : stats?.storageScope === 'SERVERLESS_EPHEMERAL'
          ? isVi
            ? 'Phiên tạm Serverless (/tmp)'
            : 'Ephemeral serverless scope'
          : isVi
            ? 'Đang đồng bộ'
            : 'Syncing';

  const returningRatio =
    stats && stats.uniqueSessionsToday > 0 && typeof stats.returningSessionsToday === 'number'
      ? Math.round((stats.returningSessionsToday / stats.uniqueSessionsToday) * 100)
      : null;

  return (
    <div ref={rootRef} className="relative mx-auto mt-6 inline-flex max-w-full flex-col items-center">
      <div
        aria-label={isVi ? 'Thống kê truy cập chính thức' : 'Official real-time traffic statistics'}
        className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020]/80 px-3.5 py-2 text-[11px] text-slate-300 backdrop-blur-md sm:gap-x-4 sm:px-4 sm:py-2.5 sm:text-[11.5px]"
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            {isLive && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isLive ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
          </span>
          <span className="text-slate-400">{isVi ? 'Trực tuyến' : 'Online'}</span>
          <span className="font-mono font-semibold tabular-nums text-[#F8E8B0]">
            {loading && !stats ? '…' : formatNumber(onlineCount, lang)}
          </span>
        </span>

        <span className="h-3 w-px bg-[#D4AF37]/20" aria-hidden="true" />

        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Eye className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]/85" aria-hidden="true" />
          <span className="text-slate-400">{isVi ? 'Hôm nay' : 'Today'}</span>
          <span className="font-mono font-semibold tabular-nums text-[#F5F2EA]">
            {loading && !stats ? '…' : formatNumber(stats?.todayVisits, lang)}
          </span>
        </span>

        <span className="hidden h-3 w-px bg-[#D4AF37]/20 sm:inline-block" aria-hidden="true" />

        <span className="hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex">
          <Users className="h-3.5 w-3.5 shrink-0 text-sky-300/85" aria-hidden="true" />
          <span className="text-slate-400">{isVi ? 'Khách duy nhất' : 'Unique'}</span>
          <span className="font-mono font-semibold tabular-nums text-[#F5F2EA]">
            {loading && !stats ? '…' : formatNumber(stats?.uniqueSessionsToday, lang)}
          </span>
        </span>

        <span className="hidden h-3 w-px bg-[#D4AF37]/20 sm:inline-block" aria-hidden="true" />

        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]/85" aria-hidden="true" />
          <span className="text-slate-400">{isVi ? 'Tổng tích lũy' : 'Total'}</span>
          <span className="font-mono font-semibold tabular-nums text-[#F8E8B0]">
            {loading && !stats ? '…' : formatNumber(stats?.totalVisits, lang)}
          </span>
        </span>

        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          aria-expanded={detailsOpen}
          aria-controls={popoverId}
          aria-label={isVi ? 'Xem chi tiết & phương pháp thống kê' : 'View traffic details and methodology'}
          className="ml-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/25 text-[#D4AF37]/85 transition-colors hover:border-[#D4AF37]/60 hover:bg-[#D4AF37]/10 hover:text-[#F8E8B0]"
        >
          <Info className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {detailsOpen && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={isVi ? 'Chi tiết thống kê truy cập' : 'Traffic statistics details'}
          className="absolute bottom-full left-1/2 z-40 mb-2.5 w-[min(92vw,340px)] -translate-x-1/2 rounded-2xl border border-[#D4AF37]/30 bg-[#080D1A]/95 p-4 text-left shadow-2xl shadow-black/70 backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E5C76B]">
                {isVi ? 'Thống kê chính thức' : 'Official Telemetry'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-slate-400">
                {scopeLabel}
                {stats?.dateKey ? ` · ${stats.dateKey}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDetailsOpen(false)}
              aria-label={isVi ? 'Đóng' : 'Close'}
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/5 hover:text-[#F5F2EA]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl border border-white/10 bg-[#060913]/80 px-2.5 py-2">
              <p className="text-[10px] text-slate-400">{isVi ? 'Khách duy nhất hôm nay' : 'Unique Today'}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-sky-300">
                {formatNumber(stats?.uniqueSessionsToday, lang)}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#060913]/80 px-2.5 py-2">
              <p className="text-[10px] text-slate-400">{isVi ? 'Đỉnh trực tuyến hôm nay' : 'Peak Online Today'}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-emerald-300">
                {formatNumber(stats?.peakOnlineToday, lang)}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#060913]/80 px-2.5 py-2">
              <p className="text-[10px] text-slate-400">{isVi ? 'Lượt xem màn hình' : 'Screen Views Today'}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#F5F2EA]">
                {formatNumber(stats?.screenViewsToday, lang)}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#060913]/80 px-2.5 py-2">
              <p className="text-[10px] text-slate-400">{isVi ? 'Khách quay lại' : 'Returning Today'}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#F8E8B0]">
                {returningRatio !== null
                  ? `${formatNumber(stats?.returningSessionsToday, lang)} (${returningRatio}%)`
                  : formatNumber(stats?.returningSessionsToday, lang)}
              </p>
            </div>
          </div>

          <p className="mt-3 border-t border-[#D4AF37]/15 pt-2.5 text-[10.5px] leading-relaxed text-slate-400">
            {isVi
              ? 'Chuẩn đo: 1 lượt truy cập = 1 phiên cách nhau tối thiểu 30 phút. Tự lọc bot, trình quét & tải lại liên tiếp. Không lưu địa chỉ IP hay cookie theo dõi (mã băm SHA-256), mốc ngày theo giờ Việt Nam (UTC+7).'
              : 'Standard: 1 visit = 1 session separated by at least 30 minutes. Filters bots, crawlers, and rapid reloads. Zero raw IPs or tracking cookies (SHA-256 hashed), daily cutoff in Vietnam time (UTC+7).'}
          </p>
        </div>
      )}
    </div>
  );
}
