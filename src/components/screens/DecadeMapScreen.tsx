import React, { useMemo, useState } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  PHASE_META,
  simulateDecade,
  type StrategicRiskAppetite,
} from '../../lib/calculations/decadeSimulator';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  Language,
  ScreenId,
} from '../../lib/types';
import { Panel, SectionHeader } from '../ui/Primitives';

const APPETITE_OPTIONS: { id: StrategicRiskAppetite; vi: string; en: string }[] = [
  { id: 'conservative', vi: 'Thận trọng', en: 'Conservative' },
  { id: 'balanced', vi: 'Cân bằng', en: 'Balanced' },
  { id: 'growth', vi: 'Tăng trưởng', en: 'Growth' },
];

export function DecadeMapScreen({
  lang,
  birth,
  batTu,
  natal,
  bigFive,
  behavior,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile;
  batTu: BatTuChart;
  natal: NatalChart;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const currentYear = new Date().getFullYear();
  const [startYear, setStartYear] = useState(currentYear);
  const [riskAppetite, setRiskAppetite] = useState<StrategicRiskAppetite>('balanced');
  const [selectedOffset, setSelectedOffset] = useState(0);
  const [showExpand, setShowExpand] = useState(true);
  const [showBaseline, setShowBaseline] = useState(true);
  const [showDefend, setShowDefend] = useState(true);

  const sim = useMemo(
    () =>
      simulateDecade({
        birth,
        batTu,
        natal,
        startYear,
        riskAppetite,
        bigFive,
        behavior,
      }),
    [birth, batTu, natal, startYear, riskAppetite, bigFive, behavior]
  );

  const selected = sim.years[selectedOffset] ?? sim.years[0];

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(sim, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ban-do-the-co-${sim.startYear}-${sim.endYear}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Multi-timeline SVG geometry
  const W = 820;
  const H = 290;
  const padL = 48;
  const padR = 26;
  const padT = 26;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = sim.years.flatMap((y) => [
    showBaseline ? y.baselineTrajectory : 100,
    showExpand ? y.expandTrajectory : 100,
    showDefend ? y.defendTrajectory : 100,
  ]);
  const minV = Math.max(40, Math.floor((Math.min(...allVals, 95) - 10) / 10) * 10);
  const maxV = Math.ceil((Math.max(...allVals, 120) + 12) / 10) * 10;
  const spanV = Math.max(20, maxV - minV);

  const xAt = (i: number) => padL + (plotW * i) / 9;
  const yAt = (val: number) => padT + plotH - ((val - minV) / spanV) * plotH;

  const lineOf = (key: 'baselineTrajectory' | 'expandTrajectory' | 'defendTrajectory') =>
    sim.years.map((y, i) => `${xAt(i).toFixed(1)},${yAt(y[key]).toFixed(1)}`).join(' ');

  const ticks = [minV, Math.round(minV + spanV * 0.33), Math.round(minV + spanV * 0.66), maxV];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={
          isVi
            ? `Mô phỏng 3 kịch bản · ${sim.startYear}–${sim.endYear}`
            : `3-Timeline Scenario Simulator · ${sim.startYear}–${sim.endYear}`
        }
        title={isVi ? 'Bản Đồ Thế Cờ 10 Năm' : '10-Year Strategic Map'}
        subtitle={
          isVi
            ? 'Giao thoa Đại Vận Bát Tự, Lưu Niên Thập Thần, chu kỳ Sao Mộc – Sao Thổ và Năm Cá Nhân thành 3 quỹ đạo chiến lược song song để chủ động định vị thời điểm tăng tốc hay giữ lực.'
            : 'Overlays Four Pillars Luck Pillars, Jupiter/Saturn cycles, and Personal Years into three parallel strategic trajectories.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={isVi ? 'Năm bắt đầu' : 'Start year'}
              value={startYear}
              onChange={(e) => {
                setStartYear(Number(e.target.value));
                setSelectedOffset(0);
              }}
              className="min-h-[42px] rounded-xl border border-[#D4AF37]/30 bg-[#0A1020] px-3 font-mono text-xs tabular-nums text-[#F5F2EA]"
            >
              {[currentYear - 2, currentYear, currentYear + 1, currentYear + 5].map((y) => (
                <option key={y} value={y}>
                  {y}–{y + 9}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#0A1020] px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Tải dữ liệu' : 'Export JSON'}</span>
            </button>
          </div>
        }
      />

      {/* Executive Summary Row — Single-level flat stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">
            {isVi ? 'Năm đỉnh thuận lực' : 'Peak Alignment Year'}
          </p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-[#F8E8B0]">
            {sim.peakYear.year}
          </p>
          <p className="text-xs text-slate-300">
            {sim.peakYear.yearCanChi} · {isVi ? `Tuổi ${sim.peakYear.age}` : `Age ${sim.peakYear.age}`}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">
            {isVi ? 'Vùng cần thủ chặt nhất' : 'Caution Year'}
          </p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-rose-300">
            {sim.turbulenceYear.year}
          </p>
          <p className="text-xs text-slate-300">
            {sim.turbulenceYear.yearCanChi} · {sim.turbulenceYear.tenGodVi}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">
            {isVi ? 'Số năm bản lề' : 'Pivot Years'}
          </p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-sky-300">
            {sim.pivotYears.length}
          </p>
          <p className="truncate text-xs text-slate-300">
            {sim.pivotYears.length > 0
              ? sim.pivotYears.map((p) => p.year).join(' · ')
              : isVi ? 'Nhịp ổn định liền mạch' : 'Steady arc'}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">
            {isVi ? 'Chỉ số cuối thập kỷ (Gốc 100)' : '10-Yr Index (Base 100)'}
          </p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">
            {sim.endExpand.toFixed(0)} / {sim.endBaseline.toFixed(0)} / {sim.endDefend.toFixed(0)}
          </p>
          <p className="text-xs text-slate-400">
            {isVi ? 'Tấn công · Giữ nguyên · Phòng thủ' : 'Expand · Base · Defend'}
          </p>
        </Panel>
      </div>

      {/* Main Interactive Multi-Timeline Chart */}
      <Panel className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Đường cong 3 kịch bản chiến lược' : 'Three Strategic Trajectory Curves'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {sim.hasPsychologySync
                ? isVi
                  ? 'Đã hiệu chỉnh biên độ theo Tâm lý Big Five / Hồ sơ hành vi của bạn.'
                  : 'Amplitude adjusted with your Big Five / Behavior profile.'
                : isVi
                ? 'Hoàn thành Tâm lý Big Five để cá nhân hóa biên độ chịu rủi ro.'
                : 'Complete Big Five to calibrate trajectory risk spread.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={isVi ? 'Khẩu vị rủi ro' : 'Risk appetite'}
            className="flex w-fit items-center gap-1 rounded-xl border border-[#D4AF37]/20 bg-[#060913]/80 p-1"
          >
            {APPETITE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={riskAppetite === opt.id}
                onClick={() => setRiskAppetite(opt.id)}
                className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                  riskAppetite === opt.id
                    ? 'bg-[#D4AF37]/18 text-[#F8E8B0]'
                    : 'text-slate-400 hover:text-[#F5F2EA]'
                }`}
              >
                {isVi ? opt.vi : opt.en}
              </button>
            ))}
          </div>
        </div>

        {/* Trajectory visibility toggles */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <button
            type="button"
            onClick={() => setShowExpand((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-2 transition cursor-pointer ${
              showExpand ? 'text-[#F8E8B0]' : 'text-slate-500 line-through'
            }`}
          >
            <span className="h-[2px] w-5 bg-[#E5C76B]" aria-hidden="true" />
            <span>{isVi ? 'Tấn công / Mở rộng' : 'Expand'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBaseline((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-2 transition cursor-pointer ${
              showBaseline ? 'text-sky-200' : 'text-slate-500 line-through'
            }`}
          >
            <span className="h-[2px] w-5 bg-[#7DD3FC]" aria-hidden="true" />
            <span>{isVi ? 'Giữ nguyên quỹ đạo' : 'Baseline'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowDefend((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-2 transition cursor-pointer ${
              showDefend ? 'text-violet-200' : 'text-slate-500 line-through'
            }`}
          >
            <span className="h-[2px] w-5 bg-[#C4B5FD]" aria-hidden="true" />
            <span>{isVi ? 'Phòng thủ / Tích lũy' : 'Defend'}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="min-w-[600px] w-full select-none"
            role="img"
            aria-label={isVi ? 'Biểu đồ mô phỏng 3 quỹ đạo 10 năm' : '10-year 3-timeline simulation chart'}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={padL}
                  y1={yAt(t)}
                  x2={W - padR}
                  y2={yAt(t)}
                  stroke="rgba(245,242,234,0.08)"
                  strokeDasharray="3 5"
                />
                <text
                  x={padL - 8}
                  y={yAt(t) + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  {t}
                </text>
              </g>
            ))}

            {/* Selected year vertical hairline */}
            <line
              x1={xAt(selectedOffset)}
              y1={padT}
              x2={xAt(selectedOffset)}
              y2={padT + plotH}
              stroke="rgba(212,175,55,0.45)"
              strokeDasharray="4 4"
            />

            {showDefend && (
              <polyline
                fill="none"
                stroke="#C4B5FD"
                strokeWidth="2"
                strokeLinejoin="round"
                points={lineOf('defendTrajectory')}
                pointerEvents="none"
              />
            )}
            {showBaseline && (
              <polyline
                fill="none"
                stroke="#7DD3FC"
                strokeWidth="2.2"
                strokeLinejoin="round"
                points={lineOf('baselineTrajectory')}
                pointerEvents="none"
              />
            )}
            {showExpand && (
              <polyline
                fill="none"
                stroke="#E5C76B"
                strokeWidth="2.6"
                strokeLinejoin="round"
                points={lineOf('expandTrajectory')}
                pointerEvents="none"
              />
            )}

            {sim.years.map((y, i) => {
              const cx = xAt(i);
              const isSel = i === selectedOffset;
              const phaseColor = PHASE_META[y.phase].color;
              return (
                <g
                  key={y.year}
                  onClick={() => setSelectedOffset(i)}
                  role="button"
                  tabIndex={0}
                  aria-label={isVi ? `Năm ${y.year}, tuổi ${y.age}` : `Year ${y.year}, age ${y.age}`}
                  className="cursor-pointer focus:outline-none"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedOffset(i);
                    }
                  }}
                >
                  <rect x={cx - 28} y={padT} width={56} height={H - padT} fill="transparent" />
                  {showExpand && (
                    <circle
                      cx={cx}
                      cy={yAt(y.expandTrajectory)}
                      r={isSel ? 5.5 : 3.5}
                      fill={isSel ? '#F8E8B0' : '#E5C76B'}
                      stroke="#060913"
                      strokeWidth="1.5"
                    />
                  )}
                  {showBaseline && (
                    <circle
                      cx={cx}
                      cy={yAt(y.baselineTrajectory)}
                      r={isSel ? 5 : 3}
                      fill="#7DD3FC"
                      stroke="#060913"
                      strokeWidth="1.2"
                    />
                  )}
                  {showDefend && (
                    <circle
                      cx={cx}
                      cy={yAt(y.defendTrajectory)}
                      r={isSel ? 5 : 3}
                      fill="#C4B5FD"
                      stroke="#060913"
                      strokeWidth="1.2"
                    />
                  )}
                  {/* Phase hairline marker under year */}
                  <rect
                    x={cx - 12}
                    y={padT + plotH + 6}
                    width={24}
                    height={3}
                    fill={phaseColor}
                    opacity={isSel ? 1 : 0.45}
                  />
                  <text
                    x={cx}
                    y={H - 12}
                    textAnchor="middle"
                    className={`font-mono text-[11px] ${
                      isSel ? 'fill-[#F8E8B0] font-semibold' : 'fill-slate-400'
                    }`}
                  >
                    {y.year}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Interactive Year Scrubber */}
        <div className="flex flex-col gap-2 border-t border-[#F5F2EA]/8 pt-4 sm:flex-row sm:items-center sm:gap-4">
          <label
            htmlFor="decade-year-scrubber"
            className="text-xs font-medium text-slate-300 whitespace-nowrap"
          >
            {isVi ? 'Thanh trượt từng năm:' : 'Year scrubber:'}
          </label>
          <input
            id="decade-year-scrubber"
            type="range"
            min={0}
            max={9}
            step={1}
            value={selectedOffset}
            onChange={(e) => setSelectedOffset(Number(e.target.value))}
            className="h-2 w-full accent-[#D4AF37] cursor-pointer"
          />
          <span className="font-mono text-sm font-semibold tabular-nums text-[#F8E8B0] whitespace-nowrap">
            {selected.year} · {isVi ? `Tuổi ${selected.age}` : `Age ${selected.age}`}
          </span>
        </div>
      </Panel>

      {/* Selected Year Strategic Briefing */}
      <Panel className="space-y-6 border-[#D4AF37]/25 p-6 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-[#F5F2EA]/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={PHASE_META[selected.phase].textClass}>
                {PHASE_META[selected.phase][isVi ? 'vi' : 'en']}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-slate-400">
                {selected.compositeIndex}/100
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">
                {isVi ? `Đại Vận ${selected.luckPillarCanChi}` : `Luck Pillar ${selected.luckPillarCanChi}`}
              </span>
            </div>
            <h3 className="mt-1 font-display text-3xl font-semibold text-[#F5F2EA]">
              {selected.year} · {selected.yearCanChi} ({selected.tenGodVi})
            </h3>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300">
              {PHASE_META[selected.phase][isVi ? 'descVi' : 'descEn']}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('forecast')}
            className="btn-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isVi ? `Khóa dự báo năm ${selected.year}` : `Lock ${selected.year} Forecast`}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 3-Discipline Signal Breakdown (unboxed hairline dividers, zero card sandwiches) */}
        <div className="grid gap-6 md:grid-cols-3">
          <div className="space-y-1.5">
            <p className="text-xs text-[#E5C76B]">
              {isVi ? 'Bát Tự & Đại Vận (42%)' : 'Four Pillars (42%)'}
            </p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
              {selected.easternScore}/100
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              {selected.yearCanChi} ({selected.yearStemElement}/{selected.yearBranchElement}) ·{' '}
              {isVi
                ? `Đại Vận ${selected.luckPillarCanChi} (${selected.luckPillarAgeRange} tuổi)`
                : `Luck Pillar ${selected.luckPillarCanChi} (ages ${selected.luckPillarAgeRange})`}
            </p>
          </div>

          <div className="space-y-1.5 border-t border-[#F5F2EA]/8 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <p className="text-xs text-sky-300">
              {isVi ? 'Chu kỳ Mộc – Thổ tinh (36%)' : 'Jupiter–Saturn Cycle (36%)'}
            </p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
              {selected.westernScore}/100
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              {isVi ? selected.jupiterPhaseLabelVi : selected.jupiterPhaseLabelEn} ·{' '}
              {isVi ? selected.saturnPhaseLabelVi : selected.saturnPhaseLabelEn}
            </p>
          </div>

          <div className="space-y-1.5 border-t border-[#F5F2EA]/8 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <p className="text-xs text-violet-300">
              {isVi ? 'Thần số học (22%)' : 'Numerology (22%)'}
            </p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
              {selected.numerologyScore}/100
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              {isVi
                ? `Năm cá nhân ${selected.personalYear}`
                : `Personal Year ${selected.personalYear}`}
            </p>
          </div>
        </div>

        {/* Strategic Playbook Row */}
        <div className="grid gap-6 border-t border-[#F5F2EA]/10 pt-5 md:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#E5C76B]">
              {isVi ? 'Điểm nên dồn lực' : 'Where to press'}
            </p>
            <p className="text-sm leading-relaxed text-slate-200">
              {isVi ? selected.pushFocusVi : selected.pushFocusEn}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-rose-300">
              {isVi ? 'Điểm nên giữ phanh' : 'Where to brake'}
            </p>
            <p className="text-sm leading-relaxed text-slate-200">
              {isVi ? selected.brakeFocusVi : selected.brakeFocusEn}
            </p>
          </div>
        </div>

        <p className="border-t border-[#F5F2EA]/8 pt-4 font-display text-lg text-[#F8E8B0]/90">
          “{isVi ? selected.decisionPromptVi : selected.decisionPromptEn}”
        </p>
      </Panel>

      {/* Compact 10-Year Table */}
      <Panel className="overflow-x-auto p-5 sm:p-6">
        <table className="w-full min-w-[660px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#D4AF37]/20 text-[11px] font-medium text-slate-400">
              <th className="py-2.5 pr-3">{isVi ? 'Năm' : 'Year'}</th>
              <th className="px-3 py-2.5">{isVi ? 'Tuổi' : 'Age'}</th>
              <th className="px-3 py-2.5">{isVi ? 'Lưu Niên / Thập Thần' : 'Year Pillar'}</th>
              <th className="px-3 py-2.5">{isVi ? 'Đại Vận' : 'Luck Pillar'}</th>
              <th className="px-3 py-2.5 text-right">{isVi ? 'Chỉ số' : 'Index'}</th>
              <th className="px-3 py-2.5 text-right">{isVi ? 'Tấn công / Gốc / Thủ' : 'Exp / Base / Def'}</th>
              <th className="pl-3 py-2.5">{isVi ? 'Giai đoạn' : 'Phase'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5F2EA]/6">
            {sim.years.map((y, i) => {
              const isSel = i === selectedOffset;
              return (
                <tr
                  key={y.year}
                  onClick={() => setSelectedOffset(i)}
                  className={`cursor-pointer transition ${
                    isSel ? 'bg-[#D4AF37]/10' : 'hover:bg-[#F5F2EA]/[0.03]'
                  }`}
                >
                  <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-[#F5F2EA]">
                    {y.year}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-slate-300">{y.age}</td>
                  <td className="px-3 py-3 text-slate-200">
                    {y.yearCanChi} · {y.tenGodVi}
                  </td>
                  <td className="px-3 py-3 text-slate-300">{y.luckPillarCanChi}</td>
                  <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#F8E8B0]">
                    {y.compositeIndex}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-300">
                    {y.expandTrajectory.toFixed(0)} / {y.baselineTrajectory.toFixed(0)} / {y.defendTrajectory.toFixed(0)}
                  </td>
                  <td className={`pl-3 py-3 font-medium ${PHASE_META[y.phase].textClass}`}>
                    {PHASE_META[y.phase][isVi ? 'vi' : 'en']}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
