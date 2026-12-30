import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Download,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  EVENT_CATEGORY_META,
  buildUpcomingAnnualEvents,
  formatCountdownParts,
  generateAnnualEventsICS,
  type AnnualEvent,
  type AnnualEventCategory,
} from '../../lib/calculations/annualEvents';
import { downloadIcsFile } from '../../lib/notifications/dailyBriefing';
import type { BirthProfile, Language, PredictionRecord, ScreenId } from '../../lib/types';
import { EpistemicText, Panel, SectionHeader } from '../ui/Primitives';

function foldText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

export function AnnualEventsScreen({
  lang,
  birth,
  predictions,
  onNavigate,
  onOpenAstrolabeAtYear,
  onOpenChronicleAtYear,
}: {
  lang: Language;
  birth: BirthProfile | null;
  predictions: PredictionRecord[];
  onNavigate: (s: ScreenId) => void;
  onOpenAstrolabeAtYear?: (year: number) => void;
  onOpenChronicleAtYear?: (year: number) => void;
}) {
  const isVi = lang === 'vi';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [category, setCategory] = useState<AnnualEventCategory | 'all'>('all');
  const [majorOnly, setMajorOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Live 1-second tick for exact countdown & automatic past-event eviction
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Recompute events once per minute boundary OR whenever an event expires
  const minuteBucket = Math.floor(nowMs / 60000);
  const rawEvents = useMemo(
    () =>
      buildUpcomingAnnualEvents({
        nowMs,
        birth,
        predictions,
        horizonDays: 366,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minuteBucket, birth, predictions]
  );

  // Strict real-time guard: never render any event whose instant already passed
  const upcomingEvents = useMemo(
    () => rawEvents.filter((ev) => ev.timestampMs > nowMs),
    [rawEvents, nowMs]
  );

  const filteredEvents = useMemo(() => {
    const q = foldText(query.trim());
    return upcomingEvents.filter((ev) => {
      if (category !== 'all' && ev.category !== category) return false;
      if (majorOnly && ev.importance !== 'major') return false;
      if (!q) return true;
      const hay = foldText(
        `${ev.titleVi} ${ev.titleEn} ${ev.subtitleVi} ${ev.descriptionVi} ${ev.lunarDateLabel} ${ev.solarDateLabel}`
      );
      return hay.includes(q);
    });
  }, [upcomingEvents, category, majorOnly, query]);

  // Hero spotlight = next imminent major event inside current filter (or overall)
  const heroEvent: AnnualEvent | null =
    filteredEvents.find((ev) => ev.importance === 'major') ??
    filteredEvents[0] ??
    upcomingEvents.find((ev) => ev.importance === 'major') ??
    upcomingEvents[0] ??
    null;

  const heroCountdown = heroEvent ? formatCountdownParts(heroEvent.timestampMs, nowMs) : null;

  // Smart Horizon Stats (100% live from real computed data)
  const next30Count = useMemo(
    () => upcomingEvents.filter((ev) => ev.timestampMs - nowMs <= 30 * 86400000).length,
    [upcomingEvents, nowMs]
  );
  const nextSolarTerm = useMemo(
    () => upcomingEvents.find((ev) => ev.category === 'solar-term') ?? null,
    [upcomingEvents]
  );
  const nextTet = useMemo(
    () => upcomingEvents.find((ev) => ev.id.startsWith('lunar-tet-nguyen-dan-')) ?? null,
    [upcomingEvents]
  );
  const personalCount = useMemo(
    () => upcomingEvents.filter((ev) => ev.category === 'personal').length,
    [upcomingEvents]
  );

  // Group filtered events cleanly by Gregorian month (YYYY-MM)
  const groupedByMonth = useMemo(() => {
    const map = new Map<string, AnnualEvent[]>();
    for (const ev of filteredEvents) {
      const key = ev.solarDateIso.slice(0, 7);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return Array.from(map.entries()).map(([monthKey, items]) => {
      const [y, m] = monthKey.split('-');
      return {
        monthKey,
        label: isVi ? `Tháng ${m}/${y}` : `${m}/${y}`,
        items,
      };
    });
  }, [filteredEvents, isVi]);

  const handleExport = (events: AnnualEvent[], fileName: string) => {
    if (events.length === 0) return;
    const ics = generateAnnualEventsICS(events, lang);
    downloadIcsFile(fileName, ics);
    setExportNotice(
      isVi
        ? `Đã tải ${events.length} sự kiện sắp tới định dạng .ics (có nhắc nhở trước 24 giờ).`
        : `Exported ${events.length} upcoming events as .ics with 24-hour reminders.`
    );
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  const handleEventJump = (ev: AnnualEvent) => {
    if (ev.linkedScreen === 'astrolabe' && ev.linkedYear && onOpenAstrolabeAtYear) {
      onOpenAstrolabeAtYear(ev.linkedYear);
      return;
    }
    if (ev.linkedScreen === 'life-chronicle' && ev.linkedYear && onOpenChronicleAtYear) {
      onOpenChronicleAtYear(ev.linkedYear);
      return;
    }
    if (ev.linkedScreen) {
      onNavigate(ev.linkedScreen);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Lịch Thiên Văn & Văn Hóa Thực Thời' : 'Live Astronomical & Cultural Calendar'}
        title={isVi ? 'Lịch Sự Kiện Trọng Đại & Đếm Ngược' : 'Annual Events & Smart Countdown'}
        subtitle={
          isVi
            ? 'Tự động ẩn toàn bộ sự kiện đã qua, cập nhật đếm ngược từng giây theo giờ Việt Nam (UTC+7) và đồng bộ Tiết Khí, Chu kỳ Trăng cùng mốc cá nhân.'
            : 'Past events are automatically excluded. Live second-by-second countdowns unite Vietnamese holidays, exact Solar Terms, Moon Phases, and personal milestones.'
        }
        epistemic="VERIFIED"
        lang={lang}
        action={
          <button
            type="button"
            onClick={() =>
              handleExport(filteredEvents, `thien-menh-su-kien-${new Date().getFullYear()}.ics`)
            }
            disabled={filteredEvents.length === 0}
            className="btn-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/20 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Xuất lịch (.ics)' : 'Export .ics'}</span>
          </button>
        }
      />

      {exportNotice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/30 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200"
        >
          {exportNotice}
        </p>
      )}

      {/* Hero Live Countdown Spotlight */}
      {heroEvent && heroCountdown && (
        <Panel className="border-[#D4AF37]/30 bg-gradient-to-br from-[#0F172C] via-[#0A1020] to-[#060913] p-6 sm:p-7">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                <span className="font-mono uppercase tracking-[0.14em] text-[#D4AF37]">
                  {isVi ? 'Sự kiện trọng đại kế tiếp' : 'Next Major Milestone'}
                </span>
                <span>·</span>
                <span className={EVENT_CATEGORY_META[heroEvent.category].toneClass}>
                  {isVi
                    ? EVENT_CATEGORY_META[heroEvent.category].vi
                    : EVENT_CATEGORY_META[heroEvent.category].en}
                </span>
                <span>·</span>
                <EpistemicText
                  kind={heroEvent.category === 'solar-term' || heroEvent.category === 'astronomical' ? 'VERIFIED' : 'SYMBOLIC'}
                  lang={lang}
                />
              </div>

              <h2 className="font-display text-3xl font-semibold leading-tight text-[#F5F2EA] sm:text-4xl">
                {isVi ? heroEvent.titleVi : heroEvent.titleEn}
              </h2>

              <p className="font-mono text-xs tabular-nums text-[#E5C76B]">
                {heroEvent.solarDateLabel}
                {heroEvent.isExactTime ? ` · ${heroEvent.timeLabelVi}` : ''}
                {' · '}
                {heroEvent.lunarDateLabel}
              </p>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                {isVi ? heroEvent.descriptionVi : heroEvent.descriptionEn}
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleExport([heroEvent], `${heroEvent.id}.ics`)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer"
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Thêm vào Lịch (.ics)' : 'Add to Calendar'}</span>
                </button>
                {heroEvent.linkedScreen && (
                  <button
                    type="button"
                    onClick={() => handleEventJump(heroEvent)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer"
                  >
                    <span>
                      {heroEvent.linkedScreen === 'astrolabe'
                        ? isVi
                          ? `Xem Thiên Cầu ${heroEvent.linkedYear ?? heroEvent.year}`
                          : `Open Astrolabe ${heroEvent.linkedYear ?? heroEvent.year}`
                        : heroEvent.linkedScreen === 'ledger'
                        ? isVi
                          ? 'Mở Sổ cái SHA-256'
                          : 'Open SHA-256 Ledger'
                        : isVi
                        ? `Ghim năm ${heroEvent.linkedYear ?? heroEvent.year} vào Ký Ức`
                        : `Open Chronicle ${heroEvent.linkedYear ?? heroEvent.year}`}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Monumental Live Ticking Countdown */}
            <div
              className="grid shrink-0 grid-cols-4 gap-2 sm:gap-3"
              aria-live="off"
              data-testid="hero-countdown"
            >
              {[
                { val: String(heroCountdown.days), label: isVi ? 'NGÀY' : 'DAYS' },
                { val: pad2(heroCountdown.hours), label: isVi ? 'GIỜ' : 'HRS' },
                { val: pad2(heroCountdown.minutes), label: isVi ? 'PHÚT' : 'MIN' },
                { val: pad2(heroCountdown.seconds), label: isVi ? 'GIÂY' : 'SEC' },
              ].map((slot) => (
                <div
                  key={slot.label}
                  className="flex min-w-[66px] flex-col items-center justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#060913]/85 px-2.5 py-3.5 sm:min-w-[78px] sm:py-4"
                >
                  <span className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-[#F8E8B0] sm:text-3xl">
                    {slot.val}
                  </span>
                  <span className="mt-1 font-mono text-[10px] tracking-[0.16em] text-slate-400">
                    {slot.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}

      {/* Smart Horizon Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Trong 30 ngày tới' : 'Next 30 Days'}</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
            {next30Count}{' '}
            <span className="font-sans text-xs font-normal text-slate-400">
              {isVi ? 'sự kiện sắp tới' : 'upcoming'}
            </span>
          </p>
        </Panel>

        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Tết Nguyên Đán kế tiếp' : 'Next Tết'}</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#E5C76B]">
            {nextTet ? formatCountdownParts(nextTet.timestampMs, nowMs).compactVi : '—'}
          </p>
          <p className="text-[11px] text-slate-400">
            {nextTet ? `${nextTet.solarDateLabel} · ${nextTet.titleVi}` : '—'}
          </p>
        </Panel>

        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Tiết Khí kế tiếp' : 'Next Solar Term'}</p>
          <p className="truncate font-display text-xl font-semibold text-emerald-300">
            {nextSolarTerm ? (isVi ? nextSolarTerm.titleVi : nextSolarTerm.titleEn) : '—'}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-slate-400">
            {nextSolarTerm
              ? `${nextSolarTerm.solarDateLabel} · ${formatCountdownParts(nextSolarTerm.timestampMs, nowMs)[isVi ? 'compactVi' : 'compactEn']}`
              : '—'}
          </p>
        </Panel>

        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Cột mốc cá nhân' : 'Personal Milestones'}</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-violet-300">
            {personalCount}
          </p>
          <p className="text-[11px] text-slate-400">
            {birth
              ? isVi
                ? 'Sinh nhật & Dự báo SHA-256'
                : 'Birthday & SHA-256 deadlines'
              : isVi
              ? 'Nhập ngày sinh để mở thêm'
              : 'Add birth data to unlock'}
          </p>
        </Panel>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/75 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label={isVi ? 'Lọc nhóm sự kiện' : 'Filter event category'}
          className="flex flex-wrap gap-1.5"
        >
          {(['all', 'traditional', 'solar-term', 'astronomical', 'personal'] as const).map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F8E8B0]'
                    : 'border border-transparent text-slate-400 hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA]'
                }`}
              >
                {isVi ? EVENT_CATEGORY_META[cat].shortVi : EVENT_CATEGORY_META[cat].shortEn}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative flex-1 sm:w-56 sm:flex-initial">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isVi ? 'Tìm sự kiện (vd: tet, trung thu)...' : 'Search events...'}
              className="min-h-[38px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913] pl-9 pr-3 text-xs text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/50 focus:outline-none"
            />
          </label>

          <button
            type="button"
            aria-pressed={majorOnly}
            onClick={() => setMajorOnly((v) => !v)}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition whitespace-nowrap cursor-pointer ${
              majorOnly
                ? 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F8E8B0]'
                : 'border-[#F5F2EA]/12 bg-[#060913] text-slate-400 hover:text-[#F5F2EA]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Chỉ trọng điểm' : 'Major only'}</span>
          </button>
        </div>
      </div>

      {/* Grouped Upcoming Events Timeline */}
      {groupedByMonth.length === 0 ? (
        <Panel className="py-12 text-center">
          <p className="font-display text-xl text-[#F5F2EA]">
            {isVi ? 'Không có sự kiện sắp tới khớp bộ lọc' : 'No upcoming events match your filter'}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            {category === 'personal' && !birth
              ? isVi
                ? 'Nhập ngày sinh để theo dõi sinh nhật tiếp theo hoặc khóa dự báo mới vào Sổ cái SHA-256.'
                : 'Enter your birth date to track your next birthday or lock a forecast into the Ledger.'
              : isVi
              ? 'Thử đổi nhóm lọc hoặc xóa từ khóa tìm kiếm.'
              : 'Try clearing the search query or selecting another category.'}
          </p>
          {category === 'personal' && !birth && (
            <button
              type="button"
              onClick={() => onNavigate('birth-input')}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              <span>{isVi ? 'Nhập dữ liệu sinh' : 'Enter Birth Data'}</span>
            </button>
          )}
        </Panel>
      ) : (
        <div className="space-y-6">
          {groupedByMonth.map((group) => (
            <section key={group.monthKey} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-[#D4AF37]/15 pb-2">
                <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                  {group.label}
                </h3>
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {group.items.length} {isVi ? 'sự kiện' : 'events'}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {group.items.map((ev) => {
                  const cd = formatCountdownParts(ev.timestampMs, nowMs);
                  const meta = EVENT_CATEGORY_META[ev.category];
                  return (
                    <article
                      key={ev.id}
                      data-event-id={ev.id}
                      data-event-ts={ev.timestampMs}
                      className={`panel-luxury flex flex-col justify-between gap-4 rounded-2xl border bg-[#0A1020]/85 p-4 transition ${
                        ev.importance === 'major'
                          ? 'border-[#D4AF37]/25 hover:border-[#D4AF37]/50'
                          : 'border-[#F5F2EA]/10 hover:border-[#D4AF37]/30'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                              <span className={`font-medium ${meta.toneClass}`}>
                                {isVi ? meta.shortVi : meta.shortEn}
                              </span>
                              <span className="text-slate-600">·</span>
                              <span className="font-mono tabular-nums text-slate-300">
                                {ev.solarDateLabel}
                              </span>
                              {ev.isExactTime && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="font-mono tabular-nums text-slate-400">
                                    {ev.timeLabelVi}
                                  </span>
                                </>
                              )}
                            </div>
                            <h4 className="font-display text-lg font-semibold leading-snug text-[#F5F2EA]">
                              {isVi ? ev.titleVi : ev.titleEn}
                            </h4>
                          </div>

                          <div className="shrink-0 text-right">
                            <p
                              className={`font-mono text-sm font-semibold tabular-nums ${
                                cd.isImminent
                                  ? 'text-emerald-300'
                                  : cd.isThisWeek
                                  ? 'text-[#F8E8B0]'
                                  : 'text-slate-200'
                              }`}
                            >
                              {isVi ? cd.compactVi : cd.compactEn}
                            </p>
                            <p className="font-mono text-[10px] tracking-wider uppercase text-slate-500">
                              {cd.isImminent
                                ? isVi
                                  ? 'Sắp diễn ra'
                                  : 'Imminent'
                                : isVi
                                ? 'Còn lại'
                                : 'Remaining'}
                            </p>
                          </div>
                        </div>

                        <p className="font-mono text-[11px] text-slate-400">
                          {ev.lunarDateLabel} · {isVi ? `Ngày ${ev.canChiDay}` : ev.canChiDay}
                        </p>

                        <p className="text-xs leading-relaxed text-slate-300">
                          {isVi ? ev.descriptionVi : ev.descriptionEn}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F2EA]/6 pt-3">
                        <button
                          type="button"
                          onClick={() => handleExport([ev], `${ev.id}.ics`)}
                          className="inline-flex min-h-[32px] items-center gap-1.5 text-xs text-slate-300 transition hover:text-[#E5C76B] cursor-pointer"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isVi ? 'Lưu vào Lịch' : 'Add .ics'}</span>
                        </button>

                        {ev.linkedScreen && (
                          <button
                            type="button"
                            onClick={() => handleEventJump(ev)}
                            className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-[#E5C76B] transition hover:translate-x-0.5 cursor-pointer"
                          >
                            <span>
                              {ev.linkedScreen === 'astrolabe'
                                ? isVi
                                  ? 'Thiên Cầu'
                                  : 'Astrolabe'
                                : ev.linkedScreen === 'ledger'
                                ? isVi
                                  ? 'Sổ cái'
                                  : 'Ledger'
                                : isVi
                                ? 'Ký Ức'
                                : 'Chronicle'}
                            </span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
