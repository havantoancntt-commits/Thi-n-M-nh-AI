import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  HeartHandshake,
  Share2,
  Sun,
} from 'lucide-react';
import { CouncilConclaveIcon } from './BrandMarks';
import type { BirthProfile, Language, ScreenId } from '../../lib/types';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  DAILY_MODE_META,
  compute7DayPowerForecast,
  computeDailyPulse,
  computeDailyStreak,
  computeDayEnergyTimeline,
  computeNextSolarTermTransition,
  getGoldenWindowStatuses,
  type DailyCheckInEntry,
  type DailyEnergyMode,
} from '../../lib/calculations/dailyPulse';
import {
  downloadIcsFile,
  formatExecutiveBriefingText,
  generateDailyBriefingICS,
} from '../../lib/notifications/dailyBriefing';
import type { ShareCardVariant } from '../../lib/share/destinyCard';
import { ReadAloudButton } from './ReadAloudButton';
import { buildDailyPulseSpeechText } from '../../lib/accessibility/displayPrefs';
import { MeridianGauge, showVisualToast, triggerGoldenBurstFromEvent } from './LuxuryEffects';

const CHECKIN_STORAGE_KEY = 'tm_daily_checkins_v1';

function readCheckIns(): DailyCheckInEntry[] {
  try {
    const raw = window.localStorage.getItem(CHECKIN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCheckIns(entries: DailyCheckInEntry[]): void {
  try {
    const trimmed = entries.slice(-90);
    window.localStorage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

export function DailyPulseWidget({
  lang,
  birth,
  batTu,
  natal,
  onOpenShareCard,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  natal: NatalChart | null;
  onOpenShareCard: (variant: ShareCardVariant) => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [entries, setEntries] = useState<DailyCheckInEntry[]>(() =>
    typeof window !== 'undefined' ? readCheckIns() : []
  );
  const [selectedBranchIdx, setSelectedBranchIdx] = useState<number | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const now = useMemo(() => new Date(), []);
  const pulse = useMemo(
    () => computeDailyPulse({ date: now, birth, batTu, natal }),
    [now, birth, batTu, natal]
  );
  const streak = useMemo(() => computeDailyStreak(entries, now), [entries, now]);
  const timeline = useMemo(
    () => computeDayEnergyTimeline(pulse, now.getHours()),
    [pulse, now]
  );
  const goldenStatuses = useMemo(
    () => getGoldenWindowStatuses(pulse, now),
    [pulse, now]
  );
  const nextTerm = useMemo(
    () => computeNextSolarTermTransition(now, birth?.timezoneOffsetHours ?? 7),
    [now, birth?.timezoneOffsetHours]
  );
  const weekForecast = useMemo(
    () => compute7DayPowerForecast({ startDate: now, birth, batTu, natal }),
    [now, birth, batTu, natal]
  );

  const modeMeta = DAILY_MODE_META[pulse.mode];
  const todayEntry = entries.find((e) => e.dateIso === pulse.dateIso) ?? null;
  const activeBlock =
    timeline.find((b) => b.branchIdx === selectedBranchIdx) ??
    timeline.find((b) => b.isCurrent) ??
    timeline[4];

  const handleCheckIn = (energy: 1 | 2 | 3 | 4 | 5, e?: React.MouseEvent<HTMLButtonElement>) => {
    const nextEntry: DailyCheckInEntry = {
      dateIso: pulse.dateIso,
      energy,
      intent: pulse.mode as DailyEnergyMode,
      completedAt: new Date().toISOString(),
    };
    const filtered = entries.filter((item) => item.dateIso !== pulse.dateIso);
    const updated = [...filtered, nextEntry];
    setEntries(updated);
    saveCheckIns(updated);
    triggerGoldenBurstFromEvent(e, energy >= 4 ? 'gold' : 'emerald', energy === 5 ? 26 : 18);
  };

  const handleExportIcs = (e?: React.MouseEvent<HTMLButtonElement>) => {
    const ics = generateDailyBriefingICS(pulse, lang, birth?.fullName, 7);
    downloadIcsFile(`thien-menh-nhip-ngay-${pulse.dateIso}.ics`, ics);
    triggerGoldenBurstFromEvent(e, 'gold', 18);
    showVisualToast({
      tone: 'emerald',
      message: isVi
        ? 'Đã tải lịch Giờ Vàng 7 ngày (.ics).'
        : 'Downloaded 7-day Golden Hours (.ics).',
    });
  };

  const handleCopyBrief = async () => {
    const text = formatExecutiveBriefingText(pulse, lang, nextTerm, birth?.fullName);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBrief(true);
      showVisualToast({
        tone: 'gold',
        message: isVi ? 'Đã sao chép bản tin nhịp ngày.' : 'Copied daily rhythm briefing.',
      });
      setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const energyLabels: { val: 1 | 2 | 3 | 4 | 5; vi: string; en: string }[] = [
    { val: 1, vi: 'Mệt', en: 'Low' },
    { val: 2, vi: 'Chậm', en: 'Calm' },
    { val: 3, vi: 'Ổn', en: 'Steady' },
    { val: 4, vi: 'Tốt', en: 'High' },
    { val: 5, vi: 'Đỉnh', en: 'Peak' },
  ];

  return (
    <section
      aria-label={isVi ? 'Trung tâm Điều hành Nhịp Ngày' : 'Daily Executive Command Center'}
      className="panel-luxury border-beam panel-featured-glow relative space-y-6 overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#0E162B] via-[#090F1E] to-[#060913] p-5 sm:p-6"
    >
      {/* Top Row: Synthesis + Streak Card */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex-1 space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#E5C76B]">
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              {isVi ? `${pulse.weekdayVi} · ${pulse.dateIso}` : `${pulse.weekdayEn} · ${pulse.dateIso}`}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{pulse.dayPillarCanChi}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{pulse.lunarDateLabel}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              {pulse.transitSunSign.symbol} {isVi ? pulse.transitSunSign.nameVi : pulse.transitSunSign.nameEn}
            </span>
            {nextTerm && nextTerm.daysAway <= 7 && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-sky-300">
                  {isVi
                    ? `Tiết ${nextTerm.termName} còn ${nextTerm.daysAway} ngày`
                    : `${nextTerm.termName} in ${nextTerm.daysAway}d`}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <MeridianGauge
                score={pulse.compositeScore}
                accentHex={modeMeta.accentColor}
                label={isVi ? 'Chỉ số Nhịp Ngày' : 'Daily Rhythm Score'}
                size={84}
              />
              <div className="space-y-1">
                <h2 className="font-display text-3xl font-semibold leading-tight text-[#F5F2EA] sm:text-4xl">
                  {isVi ? modeMeta.vi : modeMeta.en}
                </h2>
                <p className="text-xs text-slate-300">
                  {pulse.personalDay !== null
                    ? isVi
                      ? `Ngày cá nhân #${pulse.personalDay}`
                      : `Personal Day #${pulse.personalDay}`
                    : isVi
                    ? `Ngày phổ quát #${pulse.universalDay}`
                    : `Universal Day #${pulse.universalDay}`}
                  <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
                  <span className={`font-mono font-semibold tabular-nums ${modeMeta.textClass}`}>
                    {pulse.compositeScore}/100
                  </span>
                </p>
              </div>
            </div>
            <ReadAloudButton
              text={buildDailyPulseSpeechText(pulse, lang, birth?.fullName)}
              lang={lang}
              labelVi="Nghe đọc bản tin"
              labelEn="Listen to briefing"
            />
          </div>

          {/* Transparent Cross-System Weight Breakdown */}
          <div className="grid max-w-xl grid-cols-3 gap-2 sm:gap-3 text-[11px]">
            {[
              {
                short: isVi ? 'Đông · 40%' : 'East · 40%',
                full: isVi ? 'Bát Tự (40%)' : 'BaZi (40%)',
                score: pulse.easternScore,
                bar: 'bg-[#D4AF37]',
              },
              {
                short: isVi ? 'Tây · 35%' : 'West · 35%',
                full: isVi ? 'Chiêm tinh (35%)' : 'Astro (35%)',
                score: pulse.westernScore,
                bar: 'bg-sky-400',
              },
              {
                short: isVi ? 'Số · 25%' : 'Num · 25%',
                full: isVi ? 'Thần số (25%)' : 'Num (25%)',
                score: pulse.numerologyScore,
                bar: 'bg-violet-400',
              },
            ].map((item, idx) => (
              <div key={item.full} className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-1 text-slate-300">
                  <span className="sm:hidden whitespace-nowrap">{item.short}</span>
                  <span className="hidden sm:inline truncate">{item.full}</span>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-[#F5F2EA]">
                    {item.score}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#F5F2EA]/10">
                  <div
                    className={`animate-bar-grow progress-sheen h-full rounded-full ${item.bar}`}
                    style={{ width: `${item.score}%`, animationDelay: `${idx * 110}ms` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
            {isVi ? pulse.headlineVi : pulse.headlineEn}{' '}
            <span className="text-slate-400">
              {isVi ? pulse.easternNoteVi : pulse.easternNoteEn}
            </span>
          </p>

          {/* Decision Matrix: Do vs Avoid */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-3.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isVi ? 'Ưu tiên hôm nay' : 'Prioritize Today'}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-200">
                {(isVi ? pulse.doItemsVi : pulse.doItemsEn).map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400/80" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-rose-400/20 bg-rose-950/15 p-3.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-300">
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                {isVi ? 'Nên trì hoãn' : 'Defer Today'}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-200">
                {(isVi ? pulse.avoidItemsVi : pulse.avoidItemsEn).map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400/80" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="font-display text-lg italic text-[#F8E8B0]/95">
            “{isVi ? pulse.reflectionQuestionVi : pulse.reflectionQuestionEn}”
          </p>
        </div>

        {/* Right: Daily Check-in Streak & Exclusive Quick Actions */}
        <div className="flex w-full shrink-0 flex-col gap-4 rounded-2xl border border-[#D4AF37]/20 bg-[#060913]/80 p-4 lg:w-76">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
              <span className="text-xs font-semibold text-[#F5F2EA]">
                {isVi ? 'Nghi thức Check-in ngày' : 'Daily Check-in'}
              </span>
            </div>
            <span
              data-testid="daily-streak-count"
              className="font-mono text-xs font-semibold tabular-nums text-[#E5C76B]"
            >
              {streak.currentStreak} {isVi ? 'ngày' : 'd'}
            </span>
          </div>

          {/* 14-day rhythm strip */}
          <div className="flex items-center justify-between gap-1" aria-label={isVi ? 'Chuỗi 14 ngày gần nhất' : 'Last 14 days'}>
            {streak.last14Days.map((day) => {
              const filled = day.entry !== null;
              const isToday = day.dateIso === pulse.dateIso;
              return (
                <div
                  key={day.dateIso}
                  title={`${day.dateIso}${day.entry ? ` · ${day.entry.energy}/5` : ''}`}
                  className={`h-5 flex-1 rounded-sm transition ${
                    filled
                      ? 'bg-gradient-to-t from-[#D4AF37] to-[#F8E8B0]'
                      : isToday
                      ? 'border border-dashed border-[#D4AF37]/60 bg-[#D4AF37]/10'
                      : 'bg-[#F5F2EA]/8'
                  }`}
                />
              );
            })}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] text-slate-400">
              {todayEntry
                ? isVi
                  ? `Đã ghi nhận mức năng lượng: ${todayEntry.energy}/5`
                  : `Today’s energy logged: ${todayEntry.energy}/5`
                : isVi
                ? 'Hôm nay năng lượng của bạn thế nào?'
                : 'How is your energy right now?'}
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {energyLabels.map((item) => {
                const active = todayEntry?.energy === item.val;
                return (
                  <button
                    key={item.val}
                    type="button"
                    aria-pressed={active}
                    onClick={(e) => handleCheckIn(item.val, e)}
                    className={`btn-tactile flex min-h-[38px] flex-col items-center justify-center rounded-lg border text-[10px] font-medium cursor-pointer ${
                      active
                        ? 'border-[#E5C76B] bg-gradient-to-b from-[#F8E8B0] to-[#D4AF37] text-[#060913] font-semibold shadow-[0_0_18px_-4px_rgba(229,199,107,0.7)]'
                        : 'border-[#F5F2EA]/10 bg-[#0A1020] text-slate-300 hover:border-[#D4AF37]/40 hover:text-[#F8E8B0]'
                    }`}
                  >
                    <span className="font-mono text-xs leading-none">{item.val}</span>
                    <span className="mt-0.5 leading-none">{isVi ? item.vi : item.en}</span>
                  </button>
                );
              })}
            </div>
            {todayEntry && (
              <p className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                {isVi ? `Giữ nhịp tốt · Kỷ lục ${streak.longestStreak} ngày` : `Logged · Best ${streak.longestStreak}d streak`}
              </p>
            )}
          </div>

          <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-3">
            <button
              type="button"
              onClick={handleExportIcs}
              className="btn-sheen btn-magnetic flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-3 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Thêm Giờ Vàng vào Lịch (.ics)' : 'Add Golden Hours (.ics)'}</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCopyBrief}
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#D4AF37]/30 px-2 text-[11px] font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
              >
                {copiedBrief ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedBrief ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Copy Bản tin' : 'Copy Brief'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenShareCard('daily')}
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#D4AF37]/30 px-2 text-[11px] font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Thẻ Nhịp ngày' : 'Daily Card'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('council')}
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#F5F2EA]/12 px-2 text-[11px] font-medium text-slate-200 transition hover:bg-[#F5F2EA]/5 cursor-pointer whitespace-nowrap"
              >
                <CouncilConclaveIcon className="h-3.5 w-3.5 shrink-0 text-[#E5C76B]" />
                <span>{isVi ? 'Hội đồng 7 AI' : '7-AI Council'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('relationships')}
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#F5F2EA]/12 px-2 text-[11px] font-medium text-slate-200 transition hover:bg-[#F5F2EA]/5 cursor-pointer whitespace-nowrap"
              >
                <HeartHandshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isVi ? 'Tương hợp' : 'Synastry'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive 12-Branch (24h) Energy Meridian Timeline */}
      <div className="rounded-2xl border border-[#F5F2EA]/8 bg-[#060913]/65 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F5F2EA]">
              {isVi ? 'Biểu đồ Nhịp 12 Canh Giờ (24H)' : '24-Hour Meridian Energy Curve'}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-400">
            {goldenStatuses.map((s) => (
              <span key={s.window.branchIdx} className="inline-flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full ${
                    s.state === 'active'
                      ? 'bg-emerald-400 animate-pulse'
                      : s.state === 'upcoming'
                      ? 'bg-[#E5C76B]'
                      : 'bg-slate-600'
                  }`}
                />
                <span className="font-mono tabular-nums text-slate-200">
                  {isVi ? s.window.branchVi : s.window.branchEn} {s.window.timeRange}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {timeline.map((b) => {
            const isSelected = activeBlock.branchIdx === b.branchIdx;
            return (
              <button
                key={b.branchIdx}
                type="button"
                onClick={() => setSelectedBranchIdx(b.branchIdx)}
                onMouseEnter={() => setSelectedBranchIdx(b.branchIdx)}
                aria-label={`${b.branchVi} ${b.timeRange} — ${b.score}/100`}
                className={`group flex flex-col items-center rounded-xl border px-1 py-2 transition cursor-pointer ${
                  isSelected
                    ? 'border-[#E5C76B]/70 bg-[#D4AF37]/12'
                    : b.isCurrent
                    ? 'border-sky-400/50 bg-sky-500/10'
                    : 'border-transparent hover:border-[#F5F2EA]/12 hover:bg-[#F5F2EA]/[0.03]'
                }`}
              >
                <div className="flex h-16 w-full items-end justify-center">
                  <div
                    className={`animate-bar-grow-y w-3/5 max-w-[18px] rounded-t-md transition-all ${
                      b.isGolden
                        ? 'bg-gradient-to-t from-[#B89025] to-[#F8E8B0] shadow-[0_0_12px_rgba(212,175,55,0.45)]'
                        : b.isCurrent
                        ? 'bg-gradient-to-t from-sky-500 to-sky-300'
                        : 'bg-[#F5F2EA]/20 group-hover:bg-[#F5F2EA]/35'
                    }`}
                    style={{ height: `${Math.max(22, b.score)}%`, animationDelay: `${b.branchIdx * 35}ms` }}
                  />
                </div>
                <span
                  className={`mt-1.5 text-[10.5px] font-medium ${
                    b.isGolden ? 'text-[#F8E8B0]' : b.isCurrent ? 'text-sky-300' : 'text-slate-300'
                  }`}
                >
                  {isVi ? b.branchVi : b.branchEn.slice(0, 3)}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-300">
                  {String(b.startHour).padStart(2, '0')}h
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Branch Readout */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F2EA]/8 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#F8E8B0]">
              {isVi ? `Giờ ${activeBlock.branchVi}` : `${activeBlock.branchEn} Hour`} ({activeBlock.timeRange})
            </span>
            {activeBlock.isGolden && (
              <span className="font-semibold text-amber-300">
                • {isVi ? 'Giờ Hoàng Đạo' : 'Golden Window'}
              </span>
            )}
            {activeBlock.isCurrent && (
              <span className="font-semibold text-sky-300">
                • {isVi ? 'Hiện tại' : 'Now'}
              </span>
            )}
            <span className="text-slate-300">
              — {isVi ? activeBlock.activityVi : activeBlock.activityEn}
            </span>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-[#E5C76B]">
            {activeBlock.score}/100
          </span>
        </div>
      </div>

      {/* Exclusive 7-Day Power Forecast Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
            {isVi ? 'Dự báo Nhịp 7 Ngày Tới (Độc quyền)' : '7-Day Power Rhythm Outlook'}
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('timing-radar')}
            className="text-[11px] font-medium text-slate-300 transition hover:text-[#F8E8B0] cursor-pointer"
          >
            {isVi ? 'Xem Radar 12 tháng →' : 'Open 12-Month Radar →'}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {weekForecast.map((d) => {
            const m = DAILY_MODE_META[d.mode];
            return (
              <div
                key={d.dateIso}
                className={`rounded-xl border p-2.5 transition ${
                  d.isToday
                    ? 'border-[#D4AF37]/50 bg-[#D4AF37]/[0.09]'
                    : 'border-[#F5F2EA]/8 bg-[#060913]/55'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className={d.isToday ? 'font-semibold text-[#F8E8B0]' : 'font-medium text-slate-200'}>
                    {isVi ? d.weekdayShortVi : d.weekdayShortEn}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {d.dateIso.slice(8)}/{d.dateIso.slice(5, 7)}
                  </span>
                </div>
                <p className="mt-1 truncate text-[10.5px] text-slate-300">
                  {d.dayPillarCanChi}
                </p>
                <div className="mt-2 flex items-center justify-between text-[10.5px]">
                  <span className={m.textClass}>{isVi ? m.shortVi : m.shortEn}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#F5F2EA]">
                    {d.compositeScore}
                  </span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-[#F5F2EA]/10">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${d.compositeScore}%`, backgroundColor: m.accentColor }}
                  />
                </div>
                <p className="mt-1.5 font-mono text-[10px] tabular-nums text-slate-300">
                  {d.primaryWindowRange}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
