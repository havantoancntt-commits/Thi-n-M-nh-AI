import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Lock,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  MILESTONE_CATEGORIES,
  VALENCE_META,
  buildLifeChronicle,
  computeChronicleStorageKey,
  formatChronicleMarkdown,
  loadChronicleMilestones,
  saveChronicleMilestones,
  type ChronicleMilestone,
  type MilestoneCategory,
  type MilestoneValence,
} from '../../lib/calculations/lifeChronicle';
import type {
  BirthProfile,
  Language,
  PredictionRecord,
  ScreenId,
  UserAccount,
} from '../../lib/types';
import { Panel, SectionHeader } from '../ui/Primitives';

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function LifeChronicleScreen({
  lang,
  user,
  birth,
  batTu,
  natal,
  predictions,
  initialYear,
  onNavigate,
  onOpenAstrolabeAtYear,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile;
  batTu: BatTuChart;
  natal: NatalChart;
  predictions: PredictionRecord[];
  initialYear?: number | null;
  onNavigate: (s: ScreenId) => void;
  onOpenAstrolabeAtYear?: (year: number) => void;
}) {
  const isVi = lang === 'vi';
  const currentYear = new Date().getFullYear();
  const storageKey = useMemo(
    () => computeChronicleStorageKey(user?.id ?? null),
    [user?.id]
  );

  const [milestones, setMilestones] = useState<ChronicleMilestone[]>(() =>
    loadChronicleMilestones(storageKey)
  );

  useEffect(() => {
    setMilestones(loadChronicleMilestones(storageKey));
  }, [storageKey]);

  const report = useMemo(
    () =>
      buildLifeChronicle({
        birth,
        batTu,
        natal,
        milestones,
        predictions,
        currentYear,
        futureYears: 10,
      }),
    [birth, batTu, natal, milestones, predictions, currentYear]
  );

  const [selectedYear, setSelectedYear] = useState<number>(() => {
    if (initialYear && initialYear >= report.birthYear && initialYear <= report.endYear) {
      return initialYear;
    }
    return currentYear;
  });

  // Form state for pinning a new milestone
  const [title, setTitle] = useState('');
  const [yearInput, setYearInput] = useState<number>(initialYear ?? currentYear);
  const [category, setCategory] = useState<MilestoneCategory>('career');
  const [valence, setValence] = useState<MilestoneValence>('peak');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (initialYear && initialYear >= report.birthYear && initialYear <= report.endYear) {
      setSelectedYear(initialYear);
      setYearInput(initialYear);
    }
  }, [initialYear, report.birthYear, report.endYear]);

  const selectedNode =
    report.years.find((y) => y.year === selectedYear) ??
    report.years.find((y) => y.isCurrentYear) ??
    report.years[0];

  const persist = (next: ChronicleMilestone[]) => {
    setMilestones(next);
    saveChronicleMilestones(storageKey, next);
  };

  const handlePinMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const y = Math.round(Number(yearInput));
    if (title.trim().length < 3) {
      setFormError(
        isVi ? 'Vui lòng nhập tên cột mốc (tối thiểu 3 ký tự).' : 'Enter a milestone title (min 3 chars).'
      );
      return;
    }
    if (Number.isNaN(y) || y < report.birthYear || y > report.endYear) {
      setFormError(
        isVi
          ? `Năm phải nằm trong khoảng ${report.birthYear}–${report.endYear}.`
          : `Year must be between ${report.birthYear} and ${report.endYear}.`
      );
      return;
    }
    const createdAt = new Date().toISOString();
    const hash = await sha256Hex(`${y}|${title.trim()}|${category}|${valence}|${createdAt}`).catch(
      () => ''
    );
    const item: ChronicleMilestone = {
      id: `MC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      year: y,
      title: title.trim(),
      category,
      valence,
      note: note.trim(),
      createdAt,
      integrityHash: hash || undefined,
    };
    const next = [...milestones, item];
    persist(next);
    setSelectedYear(y);
    setTitle('');
    setNote('');
  };

  const handleDelete = (id: string) => {
    persist(milestones.filter((m) => m.id !== id));
  };

  const handleExportMarkdown = () => {
    const md = formatChronicleMarkdown(report, birth.fullName || 'Ẩn danh', lang);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `truc-ky-uc-${report.birthYear}-${report.endYear}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Horizontal SVG timeline geometry (32px per year so labels breathe cleanly)
  const stepX = 36;
  const padL = 40;
  const padR = 40;
  const padT = 38;
  const plotH = 160;
  const H = 260;
  const W = padL + padR + Math.max(1, report.years.length - 1) * stepX;

  const xAt = (idx: number) => padL + idx * stepX;
  const yAt = (score: number) => padT + plotH - ((score - 20) / 80) * plotH;

  const linePath = report.years
    .map((y, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)},${yAt(y.rhythmIndex).toFixed(1)}`)
    .join(' ');
  const areaPath =
    `${linePath} L ${xAt(report.years.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
    `L ${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={
          isVi
            ? `Biên niên sử sống · ${report.birthYear}–${report.endYear}`
            : `Living Visual Archive · ${report.birthYear}–${report.endYear}`
        }
        title={isVi ? 'Trục Thời Gian Ký Ức' : 'Living Life-Arc Chronicle'}
        subtitle={
          isVi
            ? 'Ghim các cột mốc thật trong cuộc đời bạn trực tiếp lên đường sóng Đại Vận, Lưu Niên và chu kỳ Mộc – Thổ tinh, đồng bộ tự động với các dự báo SHA-256 trong Sổ cái.'
            : 'Pin real life milestones directly across your Luck Pillars, outer planetary wave, and SHA-256 Ledger predictions.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
        action={
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#0A1020] px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Xuất .md' : 'Export .md'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'In ấn bản' : 'Print'}</span>
            </button>
          </div>
        }
      />

      {/* Real Resonance Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Cột mốc đã ghim' : 'Pinned Milestones'}</p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-[#F5F2EA]">
            {report.stats.totalMilestones}
          </p>
          <p className="text-xs text-slate-400">
            {isVi
              ? `${report.stats.peakCount} đỉnh · ${report.stats.shiftCount} chuyển · ${report.stats.challengeCount} thử`
              : `${report.stats.peakCount} peak · ${report.stats.shiftCount} shift · ${report.stats.challengeCount} test`}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Đỉnh cao trên sóng thuận' : 'Peaks on High Wave'}</p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-[#F8E8B0]">
            {report.stats.peakCount > 0
              ? `${report.stats.peaksOnHighWave}/${report.stats.peakCount}`
              : '—'}
          </p>
          <p className="text-xs text-slate-400">{isVi ? 'Ngưỡng chỉ số ≥ 62' : 'Wave index ≥ 62'}</p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Chuyển mình gần Đại Vận' : 'Shifts near Luck Pillar'}</p>
          <p className="font-mono text-3xl font-semibold tabular-nums text-sky-300">
            {report.stats.shiftCount > 0
              ? `${report.stats.shiftsNearLuckTransition}/${report.stats.shiftCount}`
              : '—'}
          </p>
          <p className="text-xs text-slate-400">{isVi ? 'Trong biên ±1 năm' : 'Within ±1 year'}</p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">{isVi ? 'Chỉ số TB (Đỉnh / Thử)' : 'Mean Index (Peak / Test)'}</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
            {report.stats.avgPeakRhythm ?? '—'} / {report.stats.avgChallengeRhythm ?? '—'}
          </p>
          <p className="text-xs text-slate-400">{isVi ? 'Tính từ mốc thật của bạn' : 'Real pinned data only'}</p>
        </Panel>
      </div>

      {/* Horizontal Museum Timeline */}
      <Panel className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#E5C76B]" aria-hidden="true" />
              {isVi ? 'Đỉnh cao' : 'Peak'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7DD3FC]" aria-hidden="true" />
              {isVi ? 'Chuyển mình' : 'Shift'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FDA4AF]" aria-hidden="true" />
              {isVi ? 'Thử thách' : 'Challenge'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rotate-45 border border-[#E5C76B]" aria-hidden="true" />
              {isVi ? 'Dự báo SHA-256' : 'Ledger forecast'}
            </span>
          </div>
          <span className="text-slate-400">
            {isVi ? 'Cuộn ngang để xem toàn bộ cuộc đời →' : 'Scroll horizontally across your timeline →'}
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            className="select-none"
            role="img"
            aria-label={isVi ? 'Biểu đồ trục thời gian ký ức' : 'Horizontal life-arc chronicle timeline'}
          >
            <defs>
              <linearGradient id="chronArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal baseline */}
            <line x1={padL} y1={yAt(60)} x2={W - padR} y2={yAt(60)} stroke="rgba(245,242,234,0.1)" strokeDasharray="3 5" />

            {/* Luck Pillar shift vertical markers */}
            {report.years.map((y, i) =>
              y.isLuckShift ? (
                <g key={`lp-${y.year}`}>
                  <line
                    x1={xAt(i)}
                    y1={padT - 12}
                    x2={xAt(i)}
                    y2={padT + plotH}
                    stroke="rgba(125,211,252,0.28)"
                    strokeDasharray="2 4"
                  />
                  <text
                    x={xAt(i) + 3}
                    y={padT - 16}
                    className="fill-sky-300/80 font-mono text-[9px]"
                  >
                    ĐV {y.luckPillarCanChi}
                  </text>
                </g>
              ) : null
            )}

            {/* Current year meridian */}
            {report.years.map((y, i) =>
              y.isCurrentYear ? (
                <g key={`now-${y.year}`}>
                  <line
                    x1={xAt(i)}
                    y1={padT - 18}
                    x2={xAt(i)}
                    y2={padT + plotH + 6}
                    stroke="rgba(248,232,176,0.75)"
                    strokeWidth="1.4"
                  />
                  <text
                    x={xAt(i)}
                    y={14}
                    textAnchor="middle"
                    className="fill-[#F8E8B0] font-mono text-[9.5px] font-semibold"
                  >
                    {isVi ? 'HÔM NAY' : 'TODAY'}
                  </text>
                </g>
              ) : null
            )}

            <path d={areaPath} fill="url(#chronArea)" pointerEvents="none" />
            <path d={linePath} fill="none" stroke="#E5C76B" strokeWidth="2" pointerEvents="none" />

            {report.years.map((y, i) => {
              const cx = xAt(i);
              const cy = yAt(y.rhythmIndex);
              const isSel = y.year === selectedYear;
              const topMilestone = y.milestones[0];
              const hasPred = y.predictions.length > 0;
              const showLabel = y.year % 5 === 0 || y.isCurrentYear || y.isBirthYear || isSel || Boolean(topMilestone);

              return (
                <g
                  key={y.year}
                  onClick={() => {
                    setSelectedYear(y.year);
                    setYearInput(y.year);
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${y.year} (${y.yearCanChi})`}
                  className="cursor-pointer focus:outline-none"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedYear(y.year);
                      setYearInput(y.year);
                    }
                  }}
                >
                  <rect x={cx - stepX / 2} y={padT - 10} width={stepX} height={plotH + 54} fill="transparent" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSel ? 7 : topMilestone ? 5.5 : 3}
                    fill={
                      topMilestone
                        ? VALENCE_META[topMilestone.valence].color
                        : isSel
                        ? '#F8E8B0'
                        : '#0A1020'
                    }
                    stroke={topMilestone ? '#060913' : isSel ? '#F8E8B0' : 'rgba(229,199,107,0.65)'}
                    strokeWidth={isSel ? 2 : 1.3}
                  />
                  {hasPred && (
                    <rect
                      x={cx - 4}
                      y={cy - 18}
                      width={8}
                      height={8}
                      transform={`rotate(45 ${cx} ${cy - 14})`}
                      fill="#060913"
                      stroke="#E5C76B"
                      strokeWidth="1.4"
                    />
                  )}
                  {showLabel && (
                    <text
                      x={cx}
                      y={padT + plotH + 22}
                      textAnchor="middle"
                      className={`font-mono text-[10px] ${
                        isSel || y.isCurrentYear ? 'fill-[#F8E8B0] font-semibold' : 'fill-slate-400'
                      }`}
                    >
                      {y.year}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </Panel>

      {/* Bottom Split: Selected Year Detail & Pin Milestone Form */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="space-y-5 p-6 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-[#F5F2EA]/8 pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs text-[#E5C76B]">
                {selectedNode.yearCanChi} · {selectedNode.tenGodVi} ·{' '}
                {isVi ? `Đại Vận ${selectedNode.luckPillarCanChi}` : `LP ${selectedNode.luckPillarCanChi}`}
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#F5F2EA]">
                {selectedNode.year}{' '}
                <span className="text-lg font-normal text-slate-400">
                  ({isVi ? `Tuổi ${selectedNode.age}` : `Age ${selectedNode.age}`})
                </span>
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onOpenAstrolabeAtYear) onOpenAstrolabeAtYear(selectedNode.year);
                else onNavigate('astrolabe');
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 px-4 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/12 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isVi ? `Xem Thiên Cầu ${selectedNode.year}` : `View Astrolabe ${selectedNode.year}`}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-300">
            <span>
              {isVi ? 'Chỉ số nhịp:' : 'Rhythm index:'}{' '}
              <strong className="font-mono tabular-nums text-[#F8E8B0]">{selectedNode.rhythmIndex}/100</strong>
            </span>
            <span>
              {isVi ? 'Năm cá nhân:' : 'Personal Year:'}{' '}
              <strong className="font-mono tabular-nums text-sky-300">#{selectedNode.personalYear}</strong>
            </span>
            {selectedNode.isLuckShift && (
              <span className="text-sky-300">
                {isVi ? 'Năm chuyển Đại Vận mới' : 'Luck Pillar transition year'}
              </span>
            )}
          </div>

          {/* Milestones on this year */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-medium text-slate-400">
              {isVi ? 'Cột mốc ký ức trong năm này' : 'Milestones pinned in this year'}
            </h3>
            {selectedNode.milestones.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isVi
                  ? 'Chưa có cột mốc nào được ghim vào năm này. Dùng khung bên phải để ghi lại biến cố hoặc thành tựu thật của bạn.'
                  : 'No milestones pinned for this year yet. Use the form on the right to record a real memory.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F5F2EA]/8">
                {selectedNode.milestones.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={VALENCE_META[m.valence].textClass}>
                          {VALENCE_META[m.valence][isVi ? 'vi' : 'en']}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-slate-400">
                          {MILESTONE_CATEGORIES.find((c) => c.id === m.category)?.[isVi ? 'vi' : 'en']}
                        </span>
                        {m.integrityHash && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            {m.integrityHash.slice(0, 8)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#F5F2EA]">{m.title}</p>
                      {m.note && <p className="text-xs leading-relaxed text-slate-300">{m.note}</p>}
                    </div>
                    <button
                      type="button"
                      aria-label={isVi ? `Xóa cột mốc ${m.title}` : `Delete ${m.title}`}
                      onClick={() => handleDelete(m.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Synced SHA-256 Ledger Predictions */}
          {selectedNode.predictions.length > 0 && (
            <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-4">
              <h3 className="text-xs font-medium text-[#E5C76B]">
                {isVi ? 'Dự báo Sổ cái SHA-256 đến hạn năm này' : 'SHA-256 Ledger forecasts due this year'}
              </h3>
              <ul className="space-y-2 text-xs">
                {selectedNode.predictions.map((p) => (
                  <li key={p.predictionId} className="flex items-center justify-between gap-2 text-slate-200">
                    <span className="truncate">{p.targetEvent}</span>
                    <span className="font-mono tabular-nums text-[#F8E8B0] shrink-0">
                      {Math.round(p.predictionProbability * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        {/* Pin New Milestone Form */}
        <Panel className="no-print space-y-4 p-6 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[#F5F2EA]/8 pb-3">
            <Plus className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Ghim cột mốc ký ức' : 'Pin a Life Milestone'}
            </h2>
          </div>

          <form onSubmit={(e) => void handlePinMilestone(e)} className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="mc-title" className="block text-xs font-medium text-slate-300">
                {isVi ? 'Tên cột mốc thật' : 'Milestone title'}
              </label>
              <input
                id="mc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isVi ? 'Ví dụ: Thành lập công ty đầu tiên' : 'e.g., Moved to a new city'}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3.5 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="mc-year" className="block text-xs font-medium text-slate-300">
                  {isVi ? 'Năm' : 'Year'}
                </label>
                <input
                  id="mc-year"
                  type="number"
                  min={report.birthYear}
                  max={report.endYear}
                  value={yearInput}
                  onChange={(e) => setYearInput(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3 font-mono text-xs tabular-nums text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="mc-cat" className="block text-xs font-medium text-slate-300">
                  {isVi ? 'Chủ đề' : 'Category'}
                </label>
                <select
                  id="mc-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MilestoneCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3 text-xs text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
                >
                  {MILESTONE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isVi ? c.vi : c.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">
                {isVi ? 'Sắc thái trải nghiệm' : 'Impact'}
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#060913]/80 p-1">
                {(['peak', 'shift', 'challenge'] as MilestoneValence[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setValence(v)}
                    className={`min-h-[38px] rounded-lg px-2 text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                      valence === v
                        ? 'bg-[#D4AF37]/18 text-[#F8E8B0]'
                        : 'text-slate-400 hover:text-[#F5F2EA]'
                    }`}
                  >
                    {v === 'peak'
                      ? isVi ? 'Đỉnh cao' : 'Peak'
                      : v === 'shift'
                      ? isVi ? 'Chuyển' : 'Shift'
                      : isVi ? 'Thử thách' : 'Test'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mc-note" className="block text-xs font-medium text-slate-300">
                {isVi ? 'Ghi chú ngắn (tùy chọn)' : 'Short note (optional)'}
              </label>
              <textarea
                id="mc-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={isVi ? 'Bài học hoặc cảm nhận đọng lại...' : 'Key lesson or memory...'}
                className="w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3.5 py-2 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60 focus:outline-none"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-300">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="btn-sheen flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Ghim & niêm phong trên trục thời gian' : 'Pin & Seal Milestone'}</span>
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
