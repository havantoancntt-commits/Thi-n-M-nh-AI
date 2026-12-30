import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarClock } from 'lucide-react';
import {
  EVENT_CATEGORY_META,
  buildUpcomingAnnualEvents,
  formatCountdownParts,
} from '../../lib/calculations/annualEvents';
import type { BirthProfile, Language, PredictionRecord, ScreenId } from '../../lib/types';

/** Compact live countdown strip embedded on Dashboard showing the next 3 upcoming major events. */
export function UpcomingEventsStrip({
  lang,
  birth,
  predictions,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile | null;
  predictions: PredictionRecord[];
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const minuteBucket = Math.floor(nowMs / 60000);
  const topEvents = useMemo(
    () =>
      buildUpcomingAnnualEvents({
        nowMs,
        birth,
        predictions,
        horizonDays: 366,
      })
        .filter((ev) => ev.timestampMs > nowMs && ev.importance === 'major')
        .slice(0, 3),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minuteBucket, birth, predictions]
  );

  if (topEvents.length === 0) return null;

  return (
    <section
      aria-label={isVi ? 'Sự kiện sắp tới trong năm' : 'Upcoming Major Events'}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Đếm ngược sự kiện sắp tới' : 'Upcoming Major Countdowns'}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('annual-events')}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#E5C76B] transition hover:translate-x-0.5 cursor-pointer"
        >
          <span>{isVi ? 'Xem toàn bộ lịch năm' : 'Full annual calendar'}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {topEvents.map((ev, idx) => {
          const cd = formatCountdownParts(ev.timestampMs, nowMs);
          const meta = EVENT_CATEGORY_META[ev.category];
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => onNavigate('annual-events')}
              style={{ animationDelay: `${idx * 70}ms` }}
              className="panel-luxury tilt-luxury animate-card-cascade group flex flex-col justify-between gap-3 rounded-2xl border border-[#D4AF37]/20 bg-[#0A1020]/85 p-4 text-left transition hover:border-[#D4AF37]/50 cursor-pointer"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={meta.toneClass}>
                    {isVi ? meta.shortVi : meta.shortEn}
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {ev.solarDateLabel}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold leading-snug text-[#F5F2EA]">
                  {isVi ? ev.titleVi : ev.titleEn}
                </h3>
                <p className="font-mono text-[11px] text-slate-400">{ev.lunarDateLabel}</p>
              </div>
              <div className="flex items-baseline justify-between border-t border-[#F5F2EA]/6 pt-2.5">
                <span className="font-mono text-sm font-semibold tabular-nums text-[#F8E8B0]">
                  {isVi ? cd.compactVi : cd.compactEn}
                </span>
                <span className="text-[11px] text-slate-400 transition group-hover:text-[#E5C76B]">
                  {isVi ? 'Chi tiết →' : 'Details →'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
