import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Moon,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Waves,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { showVisualToast } from '../ui/LuxuryEffects';
import type { DailyCheckInEntry } from '../../lib/calculations/dailyPulse';
import {
  computeMirrorStorageKey,
  loadMirrorEntries,
  type DecisionMirrorEntry,
} from '../../lib/calculations/decisionMirror';
import { loadSanctuaryLogs } from '../../lib/audio/resonanceSanctuary';
import {
  PATTERN_MIN_PRELIMINARY,
  PATTERN_MIN_RELIABLE,
  buildPatternRadarReport,
  type BucketAggregate,
} from '../../lib/calculations/patternRadar';
import type { BirthProfile, Language, ScreenId, UserAccount } from '../../lib/types';

function readDailyCheckIns(): DailyCheckInEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('tm_daily_checkins_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function RadarSvg({
  items,
  lang,
}: {
  items: BucketAggregate<string | number>[];
  lang: Language;
}) {
  const isVi = lang === 'vi';
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 96;
  const n = items.length;

  const pointAt = (idx: number, ratio: number) => {
    const angle = (idx / n) * Math.PI * 2 - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const hasAny = items.some((i) => i.avgScore !== null);
  const polyPoints = items
    .map((item, idx) => {
      const ratio = item.avgScore !== null ? Math.max(0.12, item.avgScore / 5) : 0.08;
      const p = pointAt(idx, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto h-full w-full max-w-[290px]"
      role="img"
      aria-label={isVi ? 'Biểu đồ radar chu kỳ năng lượng cá nhân' : 'Personal rhythm radar chart'}
    >
      {/* Concentric scale rings */}
      {[0.25, 0.5, 0.75, 1].map((r) => (
        <polygon
          key={r}
          points={items
            .map((_, idx) => {
              const p = pointAt(idx, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="rgba(212,175,55,0.18)"
          strokeWidth={r === 1 ? 1.1 : 0.75}
        />
      ))}

      {/* Axis spokes & labels */}
      {items.map((item, idx) => {
        const edge = pointAt(idx, 1);
        const labelPos = pointAt(idx, 1.24);
        return (
          <g key={String(item.key)}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke="rgba(245,242,234,0.1)"
              strokeWidth={0.75}
            />
            <text
              x={labelPos.x}
              y={labelPos.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-slate-300 text-[10.5px] font-medium"
            >
              {isVi ? item.labelVi : item.labelEn}
            </text>
          </g>
        );
      })}

      {/* Data polygon */}
      {hasAny && (
        <>
          <polygon
            points={polyPoints}
            fill="rgba(212,175,55,0.22)"
            stroke="#E5C76B"
            strokeWidth={1.8}
          />
          {items.map((item, idx) => {
            if (item.avgScore === null) return null;
            const p = pointAt(idx, Math.max(0.12, item.avgScore / 5));
            return (
              <circle
                key={`pt_${String(item.key)}`}
                cx={p.x}
                cy={p.y}
                r={3.5}
                fill="#F8E8B0"
                stroke="#060913"
                strokeWidth={1.2}
              />
            );
          })}
        </>
      )}
    </svg>
  );
}

const CONFIDENCE_META = {
  empty: {
    vi: 'Chưa có dữ liệu',
    en: 'No logs yet',
    cls: 'border-slate-500/35 bg-slate-800/40 text-slate-300',
  },
  gathering: {
    vi: 'Đang thu thập mẫu',
    en: 'Gathering baseline',
    cls: 'border-amber-400/35 bg-amber-950/35 text-amber-200',
  },
  preliminary: {
    vi: 'Tín hiệu sơ bộ',
    en: 'Preliminary signal',
    cls: 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#F8E8B0]',
  },
  reliable: {
    vi: 'Đáng tin cậy',
    en: 'Statistically grounded',
    cls: 'border-emerald-400/45 bg-emerald-950/40 text-emerald-200',
  },
} as const;

const ELEMENT_COLORS: Record<string, string> = {
  Kim: '#E5E7EB',
  Mộc: '#6EE7B7',
  Thủy: '#7DD3FC',
  Hỏa: '#F59E6B',
  Thổ: '#D4AF37',
};

export function PatternRadarScreen({
  lang,
  user,
  birth,
  checkInsProp,
  mirrorProp,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  checkInsProp?: DailyCheckInEntry[];
  mirrorProp?: DecisionMirrorEntry[];
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [refreshTick, setRefreshTick] = useState(0);
  const [radarAxis, setRadarAxis] = useState<'weekday' | 'element'>('weekday');

  const report = useMemo(() => {
    void refreshTick;
    const checkIns = readDailyCheckIns();
    const resolvedCheckIns = checkIns.length > 0 ? checkIns : (checkInsProp ?? []);
    const mirrorEntries = loadMirrorEntries(computeMirrorStorageKey(user?.id ?? null));
    const resolvedMirror = mirrorEntries.length > 0 ? mirrorEntries : (mirrorProp ?? []);
    const sanctuaryLogs = loadSanctuaryLogs(user?.id ?? null);
    return buildPatternRadarReport({
      checkIns: resolvedCheckIns,
      mirrorEntries: resolvedMirror,
      sanctuaryLogs,
      tzOffsetHours: birth?.timezoneOffsetHours ?? 7,
    });
  }, [refreshTick, user?.id, birth?.timezoneOffsetHours, checkInsProp, mirrorProp]);

  const conf = CONFIDENCE_META[report.confidence];
  const progressPct = Math.min(100, Math.round((report.totalObservations / PATTERN_MIN_RELIABLE) * 100));

  const radarItems =
    radarAxis === 'weekday' ? report.weekdays : report.elements;

  const sourceLabel = (src: 'daily-pulse' | 'decision-mirror' | 'sanctuary') => {
    if (src === 'daily-pulse') return isVi ? 'Nhịp Ngày' : 'Daily Pulse';
    if (src === 'decision-mirror') return isVi ? 'Gương Quyết Định' : 'Decision Mirror';
    return isVi ? 'Buồng Cộng Hưởng' : 'Sanctuary';
  };

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        eyebrow={isVi ? 'RADAR QUY LUẬT · PHÂN TÍCH DỮ LIỆU THẬT' : 'PERSONAL PATTERN RADAR · REAL LOG SYNTHESIS'}
        epistemic="PROBABILISTIC"
        lang={lang}
        title={isVi ? 'Radar Quy Luật Cá Nhân' : 'Personal Pattern Radar'}
        subtitle={
          isVi
            ? 'Tự động đối chiếu dữ liệu bạn đã ghi từ Nhịp Ngày, Gương Quyết Định và Buồng Cộng Hưởng với thứ trong tuần, tuần trăng và Can Ngày — tuyệt đối không bịa đặt số liệu.'
            : 'Cross-references your real logs from Daily Pulse, Decision Mirror, and Resonance Sanctuary against weekdays, lunar phases, and day stems — zero fabricated metrics.'
        }
        action={
          <button
            type="button"
            onClick={() => {
              setRefreshTick((t) => t + 1);
              showVisualToast({
                tone: 'info',
                message: isVi
                  ? 'Đã đồng bộ lại toàn bộ dữ liệu thật từ trình duyệt.'
                  : 'Re-synced all real local observation streams.',
              });
            }}
            className="btn-ripple inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#0A1020]/80 px-3.5 text-xs font-medium text-[#F8E8B0] transition hover:border-[#D4AF37]/60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Đồng bộ lại' : 'Refresh Data'}</span>
          </button>
        }
      />

      {/* Hero Radar Panel */}
      <Panel beam className="p-5 sm:p-7">
        <div className="grid items-center gap-7 lg:grid-cols-[minmax(0,320px)_1fr]">
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                data-testid="radar-axis-weekday"
                onClick={() => setRadarAxis('weekday')}
                className={`rounded-lg border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  radarAxis === 'weekday'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/40'
                }`}
              >
                {isVi ? '7 ngày tuần' : 'Weekdays'}
              </button>
              <button
                type="button"
                data-testid="radar-axis-element"
                onClick={() => setRadarAxis('element')}
                className={`rounded-lg border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  radarAxis === 'element'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/40'
                }`}
              >
                {isVi ? '5 Hành ngày' : '5 Elements'}
              </button>
            </div>
            <div className="relative flex aspect-square items-center justify-center rounded-2xl border border-[#D4AF37]/15 bg-[#060913]/60 p-3">
              <RadarSvg items={radarItems} lang={lang} />
              {report.totalObservations === 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                  <Activity className="h-6 w-6 text-[#D4AF37]/60" aria-hidden="true" />
                  <p className="mt-2 text-xs text-slate-400">
                    {isVi
                      ? 'Biểu đồ sẽ hiện ngay khi có dữ liệu ghi nhận thật'
                      : 'Chart activates on your first logged entry'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                data-testid="pattern-confidence-badge"
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${conf.cls}`}
              >
                {isVi ? conf.vi : conf.en}
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                n = {report.totalObservations} · {report.uniqueDays}{' '}
                {isVi ? 'ngày duy nhất' : report.uniqueDays === 1 ? 'unique day' : 'unique days'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                <p className="text-[11px] text-slate-400">{isVi ? 'Nền trung bình' : 'Baseline Avg'}</p>
                <p
                  data-testid="pattern-baseline-avg"
                  className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F8E8B0]"
                >
                  {report.overallAvgScore !== null ? `${report.overallAvgScore}/5` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                <p className="text-[11px] text-slate-400">{isVi ? 'Ngày đỉnh' : 'Peak Weekday'}</p>
                <p className="mt-1 font-display text-xl font-semibold text-[#F5F2EA]">
                  {report.peakWeekday
                    ? isVi
                      ? report.peakWeekday.labelVi
                      : report.peakWeekday.labelEn
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                <p className="text-[11px] text-slate-400">{isVi ? 'Pha trăng hợp' : 'Best Moon Phase'}</p>
                <p className="mt-1 text-sm font-semibold leading-tight text-sky-200">
                  {report.peakLunarPhase
                    ? (isVi ? report.peakLunarPhase.labelVi : report.peakLunarPhase.labelEn).split(' (')[0]
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                <p className="text-[11px] text-slate-400">{isVi ? 'Hành ngày hợp' : 'Best Day Element'}</p>
                <p
                  className="mt-1 font-display text-xl font-semibold"
                  style={{
                    color: report.peakElement
                      ? ELEMENT_COLORS[report.peakElement.key]
                      : '#F5F2EA',
                  }}
                >
                  {report.peakElement
                    ? isVi
                      ? report.peakElement.labelVi
                      : report.peakElement.labelEn
                    : '—'}
                </p>
              </div>
            </div>

            {/* Calibration Sample Progress */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  {isVi
                    ? `Tiến độ độ tin cậy (${PATTERN_MIN_PRELIMINARY} mẫu sơ bộ · ${PATTERN_MIN_RELIABLE} mẫu ổn định)`
                    : `Confidence progress (${PATTERN_MIN_PRELIMINARY} preliminary · ${PATTERN_MIN_RELIABLE} grounded)`}
                </span>
                <span className="font-mono tabular-nums text-[#E5C76B]">{progressPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#182136]">
                <div
                  className="progress-sheen h-full rounded-full bg-gradient-to-r from-[#B89228] via-[#D4AF37] to-[#F8E8B0] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Source breakdown + quick log actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="btn-ripple inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/18 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isVi ? 'Nhịp Ngày' : 'Daily Pulse'} ({report.sourcesCount['daily-pulse']})
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sanctuary')}
                className="btn-ripple inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/18 cursor-pointer"
              >
                <Waves className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isVi ? 'Buồng Cộng Hưởng' : 'Sanctuary'} ({report.sourcesCount.sanctuary})
                </span>
              </button>
              <span className="inline-flex min-h-[36px] items-center rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 px-3 text-xs text-slate-300">
                {isVi ? 'Gương Quyết Định' : 'Decision Mirror'} ({report.sourcesCount['decision-mirror']})
              </span>
            </div>
          </div>
        </div>
      </Panel>

      {/* Insights Section */}
      {report.insights.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {report.insights.map((ins) => (
            <Panel key={ins.id} tilt className="flex items-start gap-3 p-5">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  ins.direction === 'peak'
                    ? 'border-emerald-400/35 bg-emerald-950/40 text-emerald-300'
                    : 'border-amber-400/35 bg-amber-950/40 text-amber-300'
                }`}
              >
                {ins.direction === 'peak' ? (
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-base font-semibold text-[#F5F2EA]">
                    {isVi ? ins.labelVi : ins.labelEn}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#E5C76B]">
                    {ins.deltaPct > 0 ? `+${ins.deltaPct}%` : `${ins.deltaPct}%`}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {isVi ? ins.summaryVi : ins.summaryEn}
                </p>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel className="flex flex-col items-start justify-between gap-4 border-dashed border-[#D4AF37]/30 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi
                ? `Cần tối thiểu ${PATTERN_MIN_PRELIMINARY} ghi nhận thật để mở khóa nhận định chu kỳ`
                : `At least ${PATTERN_MIN_PRELIMINARY} real entries unlock pattern insights`}
            </h3>
            <p className="text-xs text-slate-400">
              {isVi
                ? `Bạn hiện có ${report.totalObservations}/${PATTERN_MIN_PRELIMINARY} mẫu. Chúng tôi giữ nguyên trạng thái chờ thay vì sinh phần trăm giả.`
                : `You currently have ${report.totalObservations}/${PATTERN_MIN_PRELIMINARY} entries. We keep insights locked rather than inventing fake percentages.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sanctuary')}
            className="btn-ripple inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap"
          >
            <span>{isVi ? 'Ghi phiên đầu tiên' : 'Log First Session'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </Panel>
      )}

      {/* Breakdown Grids: Lunar Phase & Weekday */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="space-y-4 p-5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Nhịp năng lượng theo thứ' : 'Weekday Energy Rhythm'}
            </h3>
          </div>
          <div className="space-y-2.5">
            {report.weekdays.map((row) => {
              const pct = row.avgScore !== null ? Math.round((row.avgScore / 5) * 100) : 0;
              const isPeak = report.peakWeekday?.key === row.key;
              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {isVi ? row.labelVi : row.labelEn}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {row.avgScore !== null ? `${row.avgScore}/5 (n=${row.count})` : '—'}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#182136]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isPeak
                          ? 'progress-sheen bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0]'
                          : 'bg-[#D4AF37]/55'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-sky-300" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Chu kỳ theo Pha Trăng âm lịch' : 'Lunar Phase Rhythm'}
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {report.lunarPhases.map((phase) => (
              <div
                key={phase.key}
                className={`rounded-xl border p-3.5 ${
                  report.peakLunarPhase?.key === phase.key
                    ? 'border-sky-400/45 bg-sky-950/25'
                    : 'border-[#F5F2EA]/10 bg-[#060913]/60'
                }`}
              >
                <p className="text-xs font-medium text-slate-200">
                  {isVi ? phase.labelVi : phase.labelEn}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F8E8B0]">
                  {phase.avgScore !== null ? `${phase.avgScore}/5` : '—'}
                </p>
                <p className="font-mono text-[11px] tabular-nums text-slate-400">
                  n = {phase.count}
                </p>
              </div>
            ))}
          </div>

          {/* Five-Element Day Stem mini strip */}
          <div className="pt-2">
            <p className="mb-2 text-xs font-medium text-slate-300">
              {isVi ? 'Cộng hưởng theo Can Ngày (Ngũ Hành)' : 'Five-Element Day Stem Resonance'}
            </p>
            <div className="grid grid-cols-5 gap-2">
              {report.elements.map((el) => (
                <div
                  key={el.key}
                  className="rounded-lg border border-[#F5F2EA]/10 bg-[#060913]/60 p-2 text-center"
                >
                  <p
                    className="text-xs font-semibold"
                    style={{ color: ELEMENT_COLORS[el.key] }}
                  >
                    {isVi ? el.labelVi : el.labelEn}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-200">
                    {el.avgScore !== null ? el.avgScore : '—'}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">n={el.count}</p>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {/* Recent real observations */}
      {report.recentObservations.length > 0 && (
        <Panel className="space-y-3 p-5">
          <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
            {isVi ? 'Dòng ghi nhận thật gần nhất' : 'Recent Real Observations'}
          </h3>
          <div className="divide-y divide-[#F5F2EA]/8 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/45">
            {report.recentObservations.slice(0, 8).map((obs) => (
              <div
                key={obs.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums text-slate-300">{obs.dateIso}</span>
                  <span className="text-slate-500">·</span>
                  <span className="font-medium text-[#E5C76B]">{sourceLabel(obs.source)}</span>
                  <span
                    className="font-medium"
                    style={{ color: ELEMENT_COLORS[obs.dayStemElement] }}
                  >
                    {obs.dayStemElement}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-slate-300">
                  <span>
                    {isVi ? 'Âm lịch ngày' : 'Lunar'} {obs.lunarDay}
                  </span>
                  <span className="font-semibold text-[#F8E8B0]">{obs.score}/5</span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
