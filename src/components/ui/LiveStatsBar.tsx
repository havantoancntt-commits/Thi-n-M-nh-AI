import React from 'react';
import { Eye, Globe } from 'lucide-react';
import { useLiveStats } from '../../hooks/useLiveStats';
import type { Language, ScreenId } from '../../lib/types';

function formatNumber(n: number | undefined, lang: Language): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(Math.max(0, Math.floor(n)));
}

/**
 * Refined, minimalist real-time traffic strip for public footer.
 * Displays strictly verified server counts — never fabricates or pads numbers.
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

  const onlineCount = stats?.onlineNow;
  const isLive = typeof onlineCount === 'number' && onlineCount > 0;

  return (
    <div
      aria-label={isVi ? 'Thống kê truy cập thực tế' : 'Real-time traffic statistics'}
      className="mx-auto mt-6 inline-flex max-w-full flex-wrap items-center justify-center gap-x-3.5 gap-y-2 rounded-2xl border border-[#D4AF37]/20 bg-[#0A1020]/75 px-3.5 py-2 text-[11px] text-slate-300 backdrop-blur-sm sm:gap-x-5 sm:px-4 sm:py-2.5 sm:text-[11.5px]"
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
        <span className="text-slate-400">{isVi ? 'Đang online' : 'Online'}</span>
        <span className="font-mono font-semibold tabular-nums text-[#F8E8B0]">
          {loading && !stats ? '…' : formatNumber(onlineCount, lang)}
        </span>
      </span>

      <span className="h-3 w-px bg-[#D4AF37]/20" aria-hidden="true" />

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Eye className="h-3.5 w-3.5 text-[#D4AF37]/80 shrink-0" aria-hidden="true" />
        <span className="text-slate-400">{isVi ? 'Hôm nay' : 'Today'}</span>
        <span className="font-mono font-semibold tabular-nums text-[#F5F2EA]">
          {loading && !stats ? '…' : formatNumber(stats?.todayVisits, lang)}
        </span>
      </span>

      <span className="hidden h-3 w-px bg-[#D4AF37]/20 sm:inline-block" aria-hidden="true" />

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Globe className="h-3.5 w-3.5 text-[#D4AF37]/80 shrink-0" aria-hidden="true" />
        <span className="text-slate-400">{isVi ? 'Tổng lượt truy cập' : 'Total visits'}</span>
        <span className="font-mono font-semibold tabular-nums text-[#F5F2EA]">
          {loading && !stats ? '…' : formatNumber(stats?.totalVisits, lang)}
        </span>
      </span>
    </div>
  );
}
