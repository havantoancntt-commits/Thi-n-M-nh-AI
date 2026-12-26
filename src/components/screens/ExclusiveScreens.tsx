import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Download,
  Lock,
  Scale,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import { AstrolabeCrestIcon } from '../ui/BrandMarks';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  TIMING_MODE_META,
  computeTimingRadar12Months,
  generateTimingRadarICS,
  type TimingMode,
} from '../../lib/calculations/timingRadar';
import { computeCalibrationPassport } from '../../lib/forecast/calibration';
import { formatNum, formatPct } from '../../lib/i18n';
import type { BirthProfile, Language, PredictionRecord, ScreenId } from '../../lib/types';
import { Panel, SectionHeader } from '../ui/Primitives';

/* =========================================================================
 * 1. PERSONAL TIMING RADAR 12 MONTHS (Feature #2)
 * ========================================================================= */

export function TimingRadarScreen({
  lang,
  birth,
  batTu,
  natal,
}: {
  lang: Language;
  birth: BirthProfile;
  batTu: BatTuChart;
  natal: NatalChart;
}) {
  const isVi = lang === 'vi';
  const currentYear = new Date().getFullYear();
  const [startYear, setStartYear] = useState(currentYear);
  const [modeFilter, setModeFilter] = useState<'all' | TimingMode>('all');
  const [selectedIdx, setSelectedIdx] = useState<number>(
    startYear === currentYear ? new Date().getMonth() : 0
  );
  const [exportedNote, setExportedNote] = useState(false);

  const report = useMemo(
    () =>
      computeTimingRadar12Months({
        birth,
        batTu,
        natal,
        startYear,
        startMonth: 1,
      }),
    [birth, batTu, natal, startYear]
  );

  const selected = report.months[selectedIdx] ?? report.months[0];
  const visibleMonths =
    modeFilter === 'all' ? report.months : report.months.filter((m) => m.mode === modeFilter);

  const handleExportIcs = () => {
    const icsContent = generateTimingRadarICS(report, lang, birth.fullName);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thien-menh-timing-radar-${startYear}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportedNote(true);
    window.setTimeout(() => setExportedNote(false), 3500);
  };

  // Responsive SVG rhythm chart geometry
  const W = 760;
  const H = 220;
  const padL = 36;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xAt = (i: number) => padL + (plotW * i) / 11;
  const yAt = (score: number) => padT + plotH - (score / 100) * plotH;

  const polyline = report.months
    .map((m, i) => `${xAt(i).toFixed(1)},${yAt(m.compositeScore).toFixed(1)}`)
    .join(' ');
  const areaPath =
    `M ${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
    report.months
      .map((m, i) => `L ${xAt(i).toFixed(1)},${yAt(m.compositeScore).toFixed(1)}`)
      .join(' ') +
    ` L ${xAt(11).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Bản đồ Nhịp Sinh Học · Đa Hệ Thống' : 'Multi-System Rhythm Timeline'}
        title={isVi ? 'Bản đồ Nhịp & Thời Điểm 12 Tháng' : 'Personal Timing Radar (12 Months)'}
        subtitle={
          isVi
            ? 'Hợp nhất Lưu nguyệt Bát Tự (theo tiết khí), góc chiếu Mặt Trời phương Tây và Tháng Cá Nhân (Thần số học) thành kế hoạch tự chiêm nghiệm & quản trị năng lượng.'
            : 'Synthesizes solar-term Four Pillars, Western Sun transits, and Numerology Personal Months into a calm planning rhythm.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={isVi ? 'Chọn năm' : 'Select year'}
              value={startYear}
              onChange={(e) => {
                setStartYear(Number(e.target.value));
                setSelectedIdx(0);
              }}
              className="min-h-[42px] rounded-xl border border-[#D4AF37]/30 bg-[#0A1020] px-3 font-mono text-xs font-medium text-[#F5F2EA]"
            >
              {[currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportIcs}
              className="btn-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              {exportedNote ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{isVi ? 'Đã tải .ics' : 'Exported .ics'}</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{isVi ? 'Xuất lịch (.ics)' : 'Export .ics'}</span>
                </>
              )}
            </button>
          </div>
        }
      />

      {/* Executive Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Hồ sơ áp dụng' : 'Profile'}
          </p>
          <p className="truncate font-display text-2xl font-semibold text-[#F5F2EA]">
            {birth.fullName || (isVi ? 'Chưa đặt tên' : 'Unnamed')}
          </p>
          <p className="text-[11px] text-[#E5C76B]">
            {isVi ? `Năm cá nhân ${report.months[0].personalYear}` : `Personal Year ${report.months[0].personalYear}`}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Tháng thuận mở rộng nhất' : 'Peak Expand Month'}
          </p>
          <p className="font-display text-2xl font-semibold text-[#F8E8B0]">
            {isVi ? `Tháng ${report.peakMonth.month}/${report.peakMonth.year}` : report.peakMonth.labelEn}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-slate-300">
            {report.peakMonth.compositeScore}/100 · {TIMING_MODE_META[report.peakMonth.mode][isVi ? 'vi' : 'en']}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Tháng nên giảm nhịp' : 'Reflection Month'}
          </p>
          <p className="font-display text-2xl font-semibold text-sky-200">
            {isVi ? `Tháng ${report.restMonth.month}/${report.restMonth.year}` : report.restMonth.labelEn}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-slate-300">
            {report.restMonth.compositeScore}/100 · {TIMING_MODE_META[report.restMonth.mode][isVi ? 'vi' : 'en']}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Phân bổ 4 chế độ' : 'Mode Split'}
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 font-mono text-[11px] tabular-nums text-slate-200">
            <span>{isVi ? 'Mở' : 'Exp'}: <strong className="text-[#E5C76B]">{report.modeCounts.expand}</strong></span>
            <span>{isVi ? 'Tập' : 'Foc'}: <strong className="text-sky-300">{report.modeCounts.focus}</strong></span>
            <span>{isVi ? 'Củng' : 'Con'}: <strong className="text-violet-300">{report.modeCounts.consolidate}</strong></span>
            <span>{isVi ? 'Nghỉ' : 'Res'}: <strong className="text-slate-300">{report.modeCounts.rest}</strong></span>
          </div>
        </Panel>
      </div>

      {/* Interactive 12-Month Rhythm Chart */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? `Đường nhịp tổng hợp năm ${startYear}` : `${startYear} Composite Rhythm Curve`}
            </h2>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Chạm vào từng điểm tháng để xem đối chiếu chi tiết giữa Bát Tự, Chiêm tinh và Thần số học.'
                : 'Select any month node to inspect the cross-system breakdown.'}
            </p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E5C76B]/90">
            40% Bát Tự · 35% Transits · 25% Thần số
          </span>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="min-w-[560px] w-full select-none"
            role="img"
            aria-label={isVi ? 'Biểu đồ nhịp 12 tháng' : '12-month rhythm chart'}
          >
            <defs>
              <linearGradient id="radarArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="radarStroke" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#D4AF37" />
                <stop offset="50%" stopColor="#F8E8B0" />
                <stop offset="100%" stopColor="#7DD3FC" />
              </linearGradient>
            </defs>

            {/* Reference threshold lines */}
            {[72, 58, 45].map((lvl) => (
              <g key={lvl}>
                <line
                  x1={padL}
                  y1={yAt(lvl)}
                  x2={W - padR}
                  y2={yAt(lvl)}
                  stroke="rgba(245,242,234,0.1)"
                  strokeDasharray="3 5"
                />
                <text
                  x={padL - 8}
                  y={yAt(lvl) + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[9px] font-mono"
                >
                  {lvl}
                </text>
              </g>
            ))}

            <path d={areaPath} fill="url(#radarArea)" pointerEvents="none" />
            <polyline
              fill="none"
              stroke="url(#radarStroke)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polyline}
              pointerEvents="none"
            />

            {report.months.map((m, i) => {
              const cx = xAt(i);
              const cy = yAt(m.compositeScore);
              const isSel = i === selectedIdx;
              const col = TIMING_MODE_META[m.mode].color;
              return (
                <g
                  key={m.index}
                  onClick={() => setSelectedIdx(i)}
                  className="cursor-pointer focus:outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={isVi ? `Tháng ${m.month}, điểm ${m.compositeScore}` : `${m.labelEn}, score ${m.compositeScore}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedIdx(i);
                    }
                  }}
                >
                  <rect
                    x={cx - 24}
                    y={padT - 8}
                    width={48}
                    height={H - padT + 4}
                    fill="transparent"
                  />
                  <circle cx={cx} cy={cy} r={isSel ? 13 : 9} fill={col} fillOpacity={isSel ? 0.25 : 0.08} pointerEvents="none" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSel ? 5.5 : 4}
                    fill={isSel ? '#F8E8B0' : col}
                    stroke="#060913"
                    strokeWidth="1.5"
                  />
                  <text
                    x={cx}
                    y={cy - 11}
                    textAnchor="middle"
                    className={`font-mono text-[9.5px] ${isSel ? 'fill-[#F8E8B0] font-semibold' : 'fill-slate-400'}`}
                  >
                    {m.compositeScore}
                  </text>
                  <text
                    x={cx}
                    y={H - 12}
                    textAnchor="middle"
                    className={`font-sans text-[10px] ${isSel ? 'fill-[#F8E8B0] font-semibold' : 'fill-slate-400'}`}
                  >
                    {isVi ? `T${m.month}` : m.labelEn.slice(0, 3)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </Panel>

      {/* Selected Month Deep-Dive */}
      <Panel className="space-y-5 border-[#D4AF37]/25">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5C76B]">
              {isVi ? `Chi tiết Tháng ${selected.month}/${selected.year} · Tiết ${selected.solarTermVi}` : `${selected.labelEn} Breakdown`}
            </p>
            <h3 className="mt-1 font-display text-3xl font-semibold text-[#F5F2EA]">
              {selected.monthPillarCanChi} · {selected.transitSymbol} {isVi ? selected.transitSignVi : selected.transitSignEn}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${TIMING_MODE_META[selected.mode].badgeClass}`}>
              {TIMING_MODE_META[selected.mode][isVi ? 'vi' : 'en']} · {selected.compositeScore}/100
            </span>
            <span className="rounded-lg border border-[#F5F2EA]/10 bg-[#060913]/60 px-2.5 py-1.5 text-[11px] text-slate-300">
              {isVi ? 'Đồng thuận:' : 'Agreement:'}{' '}
              <strong className="text-[#F5F2EA]">
                {selected.agreement === 'high'
                  ? isVi ? 'Cao' : 'High'
                  : selected.agreement === 'moderate'
                  ? isVi ? 'Trung bình' : 'Moderate'
                  : isVi ? 'Phân hóa' : 'Divergent'}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#E5C76B]">
              {isVi ? 'Bát Tự Lưu Nguyệt (40%)' : 'Four Pillars (40%)'}
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">{selected.easternScore}/100</p>
            <p className="text-xs leading-relaxed text-slate-300">
              {selected.monthPillarCanChi} ({selected.monthStemElement}/{selected.monthBranchElement}) — {isVi ? selected.easternNoteVi : selected.easternNoteEn}.
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-sky-300">
              {isVi ? 'Chiêm tinh Transits (35%)' : 'Sun Transit (35%)'}
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">{selected.westernScore}/100</p>
            <p className="text-xs leading-relaxed text-slate-300">
              {selected.transitSymbol} {isVi ? selected.transitSignVi : selected.transitSignEn} · {isVi ? selected.transitAspectVi : selected.transitAspectEn}.
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-violet-300">
              {isVi ? 'Thần số học (25%)' : 'Numerology (25%)'}
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">{selected.numerologyScore}/100</p>
            <p className="text-xs leading-relaxed text-slate-300">
              {isVi
                ? `Tháng cá nhân ${selected.personalMonth}: ${selected.numerologyThemeVi}.`
                : `Personal Month ${selected.personalMonth}: ${selected.numerologyThemeEn}.`}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-[#D4AF37]/20 bg-[#D4AF37]/[0.06] p-4">
          <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
          <div className="space-y-1 text-xs leading-relaxed text-slate-200">
            <p className="font-semibold text-[#F8E8B0]">
              {isVi ? 'Gợi ý quản trị năng lượng & kế hoạch:' : 'Practical reflection prompt:'}
            </p>
            <p>{isVi ? selected.promptVi : selected.promptEn}</p>
            <p className="text-[11px] text-slate-400">
              {isVi
                ? 'Lưu ý tuân thủ NĐ 147/2024: Toàn bộ chỉ số thuộc lớp biểu tượng (SYMBOLIC) phục vụ tự chiêm nghiệm, không dự báo biến cố hay kết quả chắc chắn.'
                : 'SYMBOLIC layer for personal reflection and planning only.'}
            </p>
          </div>
        </div>
      </Panel>

      {/* Filterable 12-Month Card Matrix */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Danh sách 12 tháng theo bộ lọc' : '12-Month Schedule Filter'}
          </h2>
          <div
            role="tablist"
            aria-label={isVi ? 'Lọc chế độ nhịp' : 'Filter timing mode'}
            className="flex flex-wrap gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#0A1020] p-1"
          >
            {(['all', 'expand', 'focus', 'consolidate', 'rest'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={modeFilter === k}
                onClick={() => setModeFilter(k)}
                className={`seg-tab min-h-[36px] rounded-lg px-3 whitespace-nowrap cursor-pointer ${
                  modeFilter === k
                    ? 'seg-tab-active'
                    : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
                }`}
              >
                {k === 'all' ? (isVi ? 'Tất cả' : 'All') : TIMING_MODE_META[k][isVi ? 'vi' : 'en']}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleMonths.map((m) => {
            const isSel = m.index === selectedIdx;
            return (
              <button
                key={m.index}
                type="button"
                onClick={() => setSelectedIdx(m.index)}
                className={`panel-luxury flex flex-col gap-2 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  isSel
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/10'
                    : 'border-[#F5F2EA]/10 bg-[#0A1020]/80 hover:border-[#D4AF37]/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5F2EA]">
                    <CalendarDays className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                    {isVi ? `Tháng ${m.month}` : m.labelEn}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#F8E8B0]">
                    {m.compositeScore}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {m.monthPillarCanChi} · {m.transitSymbol} {isVi ? m.transitSignVi : m.transitSignEn} · #{m.personalMonth}
                </p>
                <span className={`mt-auto w-fit rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold ${TIMING_MODE_META[m.mode].badgeClass}`}>
                  {TIMING_MODE_META[m.mode][isVi ? 'vi' : 'en']}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * 2. PERSONAL CALIBRATION PASSPORT (Feature #3)
 * ========================================================================= */

export function CalibrationPassportScreen({
  lang,
  predictions,
  onNavigate,
}: {
  lang: Language;
  predictions: PredictionRecord[];
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const passport = useMemo(() => computeCalibrationPassport(predictions), [predictions]);
  const { summary } = passport;

  const handleExportPassport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      platform: 'Thiên Mệnh AI – Omni Destiny Intelligence (Prof.TOAN)',
      epistemicClass: 'PROBABILISTIC',
      passportTier: passport.passportTier,
      summary: {
        totalPredictions: summary.totalPredictions,
        verifiedCount: summary.verifiedCount,
        pendingCount: summary.pendingCount,
        brierScore: summary.brierScore,
        baselineBrierScore: summary.baselineBrierScore,
        brierSkillScore: summary.brierSkillScore,
        expectedCalibrationError: summary.expectedCalibrationError,
        bias: passport.bias,
        biasStatus: passport.biasStatus,
        sharpness: passport.sharpness,
        resolution: passport.resolution,
        validSha256Count: passport.validSha256Count,
      },
      calibrationBins: summary.calibrationBins,
      domains: passport.domains,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thien-menh-calibration-passport-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Reliability Curve SVG geometry
  const S = 340;
  const pL = 44;
  const pR = 20;
  const pT = 18;
  const pB = 42;
  const pw = S - pL - pR;
  const ph = S - pT - pB;
  const cx = (prob: number) => pL + prob * pw;
  const cy = (obs: number) => pT + (1 - obs) * ph;

  const activeBins = summary.calibrationBins.filter((b) => b.count > 0);
  const curvePoints = activeBins
    .map((b) => `${cx(b.meanPredicted).toFixed(1)},${cy(b.observedFrequency).toFixed(1)}`)
    .join(' ');

  const biasText = (() => {
    if (passport.biasStatus === 'insufficient_data') {
      return {
        label: isVi ? 'Chưa đủ mẫu xác minh' : 'Insufficient Verified Data',
        tone: 'text-slate-300',
        desc: isVi
          ? 'Cần ít nhất 2 dự báo đã đến hạn xác minh (Đạt / Chưa đạt) để chẩn đoán xu hướng tự tin quá mức hay thận trọng quá mức.'
          : 'At least 2 verified outcomes are required to diagnose calibration bias.',
      };
    }
    if (passport.biasStatus === 'overconfident') {
      return {
        label: isVi ? 'Xu hướng tự tin quá mức' : 'Overconfidence Tendency',
        tone: 'text-amber-300',
        desc: isVi
          ? `Xác suất dự báo trung bình đang cao hơn tỷ lệ thực tế khoảng ${Math.abs((passport.bias ?? 0) * 100).toFixed(1)} điểm %. Nên hạ mức tự tin khi thiếu bằng chứng cứng.`
          : `Average forecast exceeds actual hit rate by ~${Math.abs((passport.bias ?? 0) * 100).toFixed(1)} pts.`,
      };
    }
    if (passport.biasStatus === 'underconfident') {
      return {
        label: isVi ? 'Xu hướng thận trọng quá mức' : 'Underconfidence Tendency',
        tone: 'text-sky-300',
        desc: isVi
          ? `Tỷ lệ thực tế đang cao hơn mức xác suất bạn tự gán khoảng ${Math.abs((passport.bias ?? 0) * 100).toFixed(1)} điểm %.`
          : `Observed hit rate exceeds your forecasts by ~${Math.abs((passport.bias ?? 0) * 100).toFixed(1)} pts.`,
      };
    }
    return {
      label: isVi ? 'Hiệu chuẩn cân bằng' : 'Well-Calibrated',
      tone: 'text-emerald-300',
      desc: isVi
        ? 'Độ lệch giữa xác suất dự báo và thực tế đang nằm trong biên ±8 điểm %.'
        : 'Forecast probabilities align within ±8 pts of observed outcomes.',
    };
  })();

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Chỉ số Hiệu chuẩn Cá nhân · Khoa học Xác suất' : 'Empirical Calibration Analytics'}
        title={isVi ? 'Hộ chiếu Hiệu chuẩn & Tri thức' : 'Calibration Passport'}
        subtitle={
          isVi
            ? 'Đo lường độ chính xác xác suất thực sự từ các dự báo đã khóa SHA-256 và xác minh thực tế. Không bao giờ bịa điểm số khi chưa có mẫu.'
            : 'Real calibration diagnostics computed strictly from your verified SHA-256 prediction ledger.'
        }
        epistemic="PROBABILISTIC"
        lang={lang}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportPassport}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/35 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Xuất hộ chiếu JSON' : 'Export JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="btn-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              <Target className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Khóa dự báo mới' : 'Lock Forecast'}</span>
            </button>
          </div>
        }
      />

      {/* Passport Hero Card */}
      <Panel className="border-[#D4AF37]/30 bg-gradient-to-br from-[#0A1020] via-[#0B1328] to-[#060913]">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/12">
              <Award className="h-7 w-7 text-[#E5C76B]" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#E5C76B]">
                {isVi ? 'OMNI DESTINY · HỘ CHIẾU TRI THỨC' : 'OMNI DESTINY · KNOWLEDGE PASSPORT'}
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#F5F2EA]">
                {isVi ? passport.tierLabelVi : passport.tierLabelEn}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                {passport.nextTierTarget !== null
                  ? isVi
                    ? `Đã xác minh ${summary.verifiedCount}/${passport.nextTierTarget} dự báo để mở bậc tiếp theo.`
                    : `${summary.verifiedCount}/${passport.nextTierTarget} verified forecasts to reach the next tier.`
                  : isVi
                  ? `Đã đạt bậc cao nhất với ${summary.verifiedCount} dự báo đã xác minh.`
                  : `Top tier reached with ${summary.verifiedCount} verified forecasts.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/70 px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                {isVi ? 'Khóa SHA-256 hợp lệ' : 'Valid SHA-256'}
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-lg font-semibold tabular-nums text-[#F8E8B0]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {passport.validSha256Count}/{summary.totalPredictions}
              </p>
            </div>
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/70 px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                {isVi ? 'Chờ xác minh' : 'Pending'}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-sky-300">
                {summary.pendingCount}
              </p>
            </div>
          </div>
        </div>
      </Panel>

      {/* Core Statistical Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">Brier Score</p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-[#F5F2EA]">
            {formatNum(summary.brierScore, 3)}
          </p>
          <p className="text-[11px] text-slate-400">
            {isVi ? 'Càng gần 0 càng chính xác' : '0 = perfect, 0.25 = coin flip'}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Sai số hiệu chuẩn (ECE)' : 'Calibration Error (ECE)'}
          </p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-[#E5C76B]">
            {formatPct(summary.expectedCalibrationError, 1)}
          </p>
          <p className="text-[11px] text-slate-400">
            {isVi ? 'Trung bình có trọng số |P − Thực tế|' : 'Weighted |Forecast − Observed|'}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Độ lệch tự tin (Bias)' : 'Confidence Bias'}
          </p>
          <p className={`font-mono text-3xl font-semibold tabular-nums ${biasText.tone}`}>
            {passport.bias === null
              ? '—'
              : `${passport.bias >= 0 ? '+' : ''}${(passport.bias * 100).toFixed(1)}%`}
          </p>
          <p className="text-[11px] text-slate-400">{biasText.label}</p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Sharpness / Resolution' : 'Sharpness / Resolution'}
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
            {formatNum(passport.sharpness, 3)} / {formatNum(passport.resolution, 3)}
          </p>
          <p className="text-[11px] text-slate-400">
            {isVi ? 'Độ sắc nét & phân tách xác suất' : 'Decisiveness & Murphy resolution'}
          </p>
        </Panel>
      </div>

      {/* Empty-State Callout when no verified predictions yet */}
      {summary.verifiedCount === 0 && (
        <Panel className="flex flex-col items-center justify-center space-y-4 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10">
            <Scale className="h-5 w-5 text-[#E5C76B]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi
                ? 'Chưa có dự báo nào được xác minh thực tế'
                : 'No verified predictions yet'}
            </h3>
            <p className="mx-auto max-w-lg text-xs leading-relaxed text-slate-300">
              {isVi
                ? 'Thiên Mệnh AI không hiển thị đường cong mẫu giả lập. Hãy khóa một dự báo có tiêu chí rõ ràng, rồi xác minh khi đến hạn trong Sổ cái để Hộ chiếu Hiệu chuẩn tự động vẽ biểu đồ thật của riêng bạn.'
                : 'No synthetic curves are shown. Lock a forecast and verify its outcome in the Ledger to unlock your real reliability curve.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="btn-sheen min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              {isVi ? 'Tạo & khóa dự báo đầu tiên' : 'Create First Forecast'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="min-h-[44px] rounded-xl border border-[#D4AF37]/35 px-5 text-xs font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
            >
              {isVi ? 'Mở Sổ cái kiểm chứng' : 'Open Ledger'}
            </button>
          </div>
        </Panel>
      )}

      {/* Reliability Curve & Diagnosis */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-4">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Biểu đồ Hiệu chuẩn (Reliability Curve)' : 'Reliability Curve'}
            </h3>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Đường chéo nét đứt thể hiện hiệu chuẩn hoàn hảo (dự báo 70% thì thực tế xảy ra 70%).'
                : 'Dashed diagonal marks ideal calibration (forecast = observed frequency).'}
            </p>
          </div>

          <div className="flex justify-center">
            <svg
              viewBox={`0 0 ${S} ${S}`}
              className="w-full max-w-[360px] select-none"
              role="img"
              aria-label={isVi ? 'Biểu đồ đường hiệu chuẩn xác suất' : 'Probability calibration reliability curve'}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <g key={v}>
                  <line x1={pL} y1={cy(v)} x2={S - pR} y2={cy(v)} stroke="rgba(245,242,234,0.08)" />
                  <line x1={cx(v)} y1={pT} x2={cx(v)} y2={S - pB} stroke="rgba(245,242,234,0.08)" />
                  <text x={pL - 8} y={cy(v) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[9px]">
                    {Math.round(v * 100)}%
                  </text>
                  <text x={cx(v)} y={S - pB + 15} textAnchor="middle" className="fill-slate-500 font-mono text-[9px]">
                    {Math.round(v * 100)}%
                  </text>
                </g>
              ))}

              {/* Perfect calibration diagonal */}
              <line
                x1={cx(0)}
                y1={cy(0)}
                x2={cx(1)}
                y2={cy(1)}
                stroke="rgba(229,199,107,0.45)"
                strokeDasharray="4 4"
                strokeWidth="1.5"
              />

              {/* Real observed curve */}
              {activeBins.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#7DD3FC"
                  strokeWidth="2.5"
                  points={curvePoints}
                />
              )}

              {activeBins.map((b) => (
                <g key={b.binLabel}>
                  <circle
                    cx={cx(b.meanPredicted)}
                    cy={cy(b.observedFrequency)}
                    r="5.5"
                    fill="#F8E8B0"
                    stroke="#060913"
                    strokeWidth="1.5"
                  />
                  <text
                    x={cx(b.meanPredicted)}
                    y={cy(b.observedFrequency) - 9}
                    textAnchor="middle"
                    className="fill-[#F8E8B0] font-mono text-[9px]"
                  >
                    n={b.count}
                  </text>
                </g>
              ))}

              <text x={pL + pw / 2} y={S - 8} textAnchor="middle" className="fill-slate-400 text-[10px]">
                {isVi ? 'Xác suất dự báo trung bình' : 'Mean Forecast Probability'}
              </text>
              <text
                x="12"
                y={pT + ph / 2}
                textAnchor="middle"
                transform={`rotate(-90 12 ${pT + ph / 2})`}
                className="fill-slate-400 text-[10px]"
              >
                {isVi ? 'Tỷ lệ thực tế' : 'Observed Rate'}
              </text>
            </svg>
          </div>
        </Panel>

        <Panel className="space-y-4">
          <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Chẩn đoán sai lệch nhận thức' : 'Calibration Diagnosis'}
          </h3>
          <div className="space-y-2 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-4">
            <p className={`text-sm font-semibold ${biasText.tone}`}>{biasText.label}</p>
            <p className="text-xs leading-relaxed text-slate-300">{biasText.desc}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3.5 text-xs">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-200">
                <AstrolabeCrestIcon className="h-3.5 w-3.5" />
                {isVi ? 'Dễ tự tin quá mức nhất' : 'Most Overconfident'}
              </p>
              <p className="mt-1.5 font-semibold text-[#F5F2EA]">
                {passport.mostOverconfidentDomain
                  ? isVi
                    ? passport.mostOverconfidentDomain.labelVi
                    : passport.mostOverconfidentDomain.labelEn
                  : isVi
                  ? 'Chưa ghi nhận'
                  : 'None yet'}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3.5 text-xs">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {isVi ? 'Hiệu chuẩn tốt nhất' : 'Best Calibrated'}
              </p>
              <p className="mt-1.5 font-semibold text-[#F5F2EA]">
                {passport.bestCalibratedDomain
                  ? isVi
                    ? passport.bestCalibratedDomain.labelVi
                    : passport.bestCalibratedDomain.labelEn
                  : isVi
                  ? 'Chưa ghi nhận'
                  : 'None yet'}
              </p>
            </div>
          </div>

          {summary.warnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-[#D4AF37]/20 bg-[#D4AF37]/[0.05] p-3.5 text-[11px] leading-relaxed text-slate-300">
              {summary.warnings.map((w, idx) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Domain Breakdown Table */}
      <Panel className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Phân tích theo từng lĩnh vực' : 'Breakdown by Life Domain'}
          </h3>
          <TrendingUp className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
        </div>
        {passport.domains.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            {isVi
              ? 'Chưa có dữ liệu lĩnh vực nào. Các dự báo bạn khóa sẽ tự động thống kê tại đây.'
              : 'Locked forecasts will be automatically aggregated by domain here.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#D4AF37]/20 text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
                  <th className="py-2.5 pr-3">{isVi ? 'Lĩnh vực' : 'Domain'}</th>
                  <th className="px-3 py-2.5">{isVi ? 'Đã xác minh' : 'Verified'}</th>
                  <th className="px-3 py-2.5">Brier</th>
                  <th className="px-3 py-2.5">{isVi ? 'Dự báo TB' : 'Mean P'}</th>
                  <th className="px-3 py-2.5">{isVi ? 'Thực tế' : 'Actual'}</th>
                  <th className="pl-3 py-2.5">{isVi ? 'Đánh giá' : 'Diagnosis'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5 font-mono tabular-nums">
                {passport.domains.map((d) => (
                  <tr key={d.category}>
                    <td className="py-3 pr-3 font-sans font-medium text-[#F5F2EA]">
                      {isVi ? d.labelVi : d.labelEn}
                    </td>
                    <td className="px-3 py-3 text-slate-300">
                      {d.verified}/{d.total}
                    </td>
                    <td className="px-3 py-3 text-[#E5C76B]">{formatNum(d.brierScore, 3)}</td>
                    <td className="px-3 py-3 text-slate-300">{formatPct(d.meanPredicted, 0)}</td>
                    <td className="px-3 py-3 text-slate-300">{formatPct(d.observedRate, 0)}</td>
                    <td className="pl-3 py-3 font-sans">
                      {d.status === 'overconfident' ? (
                        <span className="text-amber-300">{isVi ? 'Tự tin quá mức' : 'Overconfident'}</span>
                      ) : d.status === 'underconfident' ? (
                        <span className="text-sky-300">{isVi ? 'Thận trọng quá mức' : 'Underconfident'}</span>
                      ) : d.status === 'calibrated' ? (
                        <span className="text-emerald-300">{isVi ? 'Cân bằng' : 'Calibrated'}</span>
                      ) : (
                        <span className="text-slate-400">{isVi ? 'Cần thêm mẫu' : 'Need more data'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
