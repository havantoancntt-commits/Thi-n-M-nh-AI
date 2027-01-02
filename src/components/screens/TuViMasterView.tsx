import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Printer,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  calculateTuVi,
  getTamPhuongTuChinhForBranch,
  type StarBrightnessCode,
  type TuViChart,
  type TuViPalace,
} from '../../lib/calculations/tuvi';
import type { BirthProfile, Language } from '../../lib/types';
import { Panel, SectionHeader } from '../ui/Primitives';

// Traditional 4x4 grid positions mapping branchIdx (0=Tý..11=Hợi) on desktop only
const TUVI_GRID_POS: Record<number, string> = {
  5: 'lg:row-start-1 lg:col-start-1', // Tỵ
  6: 'lg:row-start-1 lg:col-start-2', // Ngọ
  7: 'lg:row-start-1 lg:col-start-3', // Mùi
  8: 'lg:row-start-1 lg:col-start-4', // Thân
  4: 'lg:row-start-2 lg:col-start-1', // Thìn
  9: 'lg:row-start-2 lg:col-start-4', // Dậu
  3: 'lg:row-start-3 lg:col-start-1', // Mão
  10: 'lg:row-start-3 lg:col-start-4', // Tuất
  2: 'lg:row-start-4 lg:col-start-1', // Dần
  1: 'lg:row-start-4 lg:col-start-2', // Sửu
  0: 'lg:row-start-4 lg:col-start-3', // Tý
  11: 'lg:row-start-4 lg:col-start-4', // Hợi
};

// Anchor point inside the central 2x2 Thiên Bàn SVG (viewBox 0..100) facing each palace border
const PALACE_RAY_ANCHOR: Record<number, [number, number]> = {
  5: [12, 0],   // Tỵ (top-left corner)
  6: [32, 0],   // Ngọ (top-mid-left)
  7: [68, 0],   // Mùi (top-mid-right)
  8: [88, 0],   // Thân (top-right corner)
  9: [100, 26], // Dậu (right-top)
  10: [100, 74], // Tuất (right-bottom)
  11: [88, 100], // Hợi (bottom-right corner)
  0: [68, 100],  // Tý (bottom-mid-right)
  1: [32, 100],  // Sửu (bottom-mid-left)
  2: [12, 100],  // Dần (bottom-left corner)
  3: [0, 74],    // Mão (left-bottom)
  4: [0, 26],    // Thìn (left-top)
};

function brightnessBadgeClass(code?: StarBrightnessCode): string {
  switch (code) {
    case 'M':
      return 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40';
    case 'V':
      return 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40';
    case 'Đ':
      return 'bg-[#D4AF37]/20 text-[#F8E8B0] ring-1 ring-[#D4AF37]/45';
    case 'B':
      return 'bg-slate-500/20 text-slate-300 ring-1 ring-slate-400/30';
    case 'H':
      return 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/35';
    default:
      return '';
  }
}

export function TuViMasterView({
  lang,
  chart: baseChart,
  birth = null,
}: {
  lang: Language;
  chart: TuViChart;
  birth?: BirthProfile | null;
}) {
  const isVi = lang === 'vi';
  const defaultYear = baseChart.referenceYear || new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [density, setDensity] = useState<'full' | 'focused'>('full');
  const [selectedBranchIdx, setSelectedBranchIdx] = useState<number>(
    () => baseChart.palaces.find((p) => p.isMenh)?.branchIdx ?? 0
  );

  // Dynamically recompute when user scrubs reference year (only if birth profile is passed)
  const chart = useMemo(() => {
    if (!birth || selectedYear === baseChart.referenceYear) return baseChart;
    return calculateTuVi(birth, selectedYear);
  }, [birth, baseChart, selectedYear]);

  const tamPhuong = useMemo(
    () => getTamPhuongTuChinhForBranch(chart, selectedBranchIdx),
    [chart, selectedBranchIdx]
  );

  const selected: TuViPalace = tamPhuong.self;
  const tamHopSet = new Set([tamPhuong.tamHopA.branchIdx, tamPhuong.tamHopB.branchIdx]);
  const oppositeIdx = tamPhuong.opposite.branchIdx;

  // Center Thiên Bàn SVG geometry coordinates for active palace Tam Phương Tứ Chính
  const selfPt = PALACE_RAY_ANCHOR[selected.branchIdx] ?? [50, 50];
  const thAPt = PALACE_RAY_ANCHOR[tamPhuong.tamHopA.branchIdx] ?? [50, 50];
  const thBPt = PALACE_RAY_ANCHOR[tamPhuong.tamHopB.branchIdx] ?? [50, 50];
  const oppPt = PALACE_RAY_ANCHOR[oppositeIdx] ?? [50, 50];

  const mainStarsSelected = selected.stars.filter((s) => s.group === 'Chính tinh');
  const tuHoaSelected = selected.stars.filter((s) => s.group === 'Tứ hóa');
  const goodAuxSelected = selected.stars.filter(
    (s) => s.group === 'Phụ tinh' && s.nature === 'Cát'
  );
  const otherAuxSelected = selected.stars.filter(
    (s) => s.group === 'Phụ tinh' && s.nature !== 'Cát'
  );

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <SectionHeader
        eyebrow={chart.school}
        title={isVi ? 'Lá số Tử Vi Đẩu Số' : 'Tu Vi Celestial Chart'}
        subtitle={`${chart.lunarDateLabel} · ${chart.yearCanChi} · ${chart.napAm} · ${chart.cucName}`}
        epistemic="SYMBOLIC"
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              data-testid="tuvi-density-toggle"
              onClick={() => setDensity((d) => (d === 'full' ? 'focused' : 'full'))}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#F5F2EA]/16 bg-[#060913]/80 px-3 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
              <span>
                {density === 'full'
                  ? isVi
                    ? 'Chế độ Đầy đủ'
                    : 'Full Stars'
                  : isVi
                  ? 'Tinh gọn Chính Tinh'
                  : 'Core Stars'}
              </span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'In / Lưu PDF' : 'Print / PDF'}</span>
            </button>
          </div>
        }
      />

      {/* Interactive Year Selector & Quick Snapshot Strip */}
      <Panel className="flex flex-wrap items-center justify-between gap-3 p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <div>
            <span className="text-slate-400">{isVi ? 'Tuổi mụ: ' : 'Lunar age: '}</span>
            <strong className="font-mono text-[#F8E8B0] tabular-nums">{chart.ageVirtual}</strong>
          </div>
          <div>
            <span className="text-slate-400">{isVi ? 'Đại vận hiện tại: ' : 'Major cycle: '}</span>
            <strong className="text-emerald-300">{chart.currentMajorLimitBranch ?? '—'}</strong>
          </div>
          <div>
            <span className="text-slate-400">{isVi ? 'Tiểu hạn: ' : 'Minor limit: '}</span>
            <strong className="text-sky-300">{chart.tieuHanBranch}</strong>
          </div>
          <div>
            <span className="text-slate-400">{isVi ? 'Lưu niên: ' : 'Annual branch: '}</span>
            <strong className="text-[#E5C76B]">{chart.annualLimitBranch}</strong>
          </div>
          <div>
            <span className="text-slate-400">{isVi ? 'Tuần / Triệt: ' : 'Tuần / Triệt: '}</span>
            <strong className="font-mono text-slate-200">
              {chart.tuanBranches.join('–')} · {chart.trietBranches.join('–')}
            </strong>
          </div>
        </div>

        {birth && (
          <div className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-1">
            <button
              type="button"
              aria-label={isVi ? 'Xem năm trước' : 'Previous year'}
              data-testid="tuvi-year-prev"
              onClick={() => setSelectedYear((y) => Math.max(chart.birthYearLunar, y - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-[#D4AF37]/15 hover:text-[#F8E8B0] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span
              data-testid="tuvi-active-year"
              className="min-w-[82px] text-center font-mono text-xs font-semibold tabular-nums text-[#F8E8B0]"
            >
              {isVi ? `Năm ${selectedYear}` : `${selectedYear}`}
            </span>
            <button
              type="button"
              aria-label={isVi ? 'Xem năm sau' : 'Next year'}
              data-testid="tuvi-year-next"
              onClick={() => setSelectedYear((y) => Math.min(2099, y + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-[#D4AF37]/15 hover:text-[#F8E8B0] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {selectedYear !== new Date().getFullYear() && (
              <button
                type="button"
                title={isVi ? 'Quay về năm hiện tại' : 'Reset to current year'}
                onClick={() => setSelectedYear(new Date().getFullYear())}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:text-[#F8E8B0] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </Panel>

      {/* Main Traditional 4x4 Horology Celestial Board with Dynamic Tam Phương Tứ Chính SVG Beams */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {/* Center Thiên Bàn (Desktop 2x2) with live SVG laser rays pointing to Bản Cung, Tam Hợp, Đối Cung */}
        <div className="relative hidden lg:flex lg:col-start-2 lg:col-span-2 lg:row-start-2 lg:row-span-2 flex-col justify-center overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[radial-gradient(circle_at_center,#131D36_0%,#090E1C_65%,#050811_100%)] p-6 text-center shadow-[inset_0_0_60px_rgba(212,175,55,0.08)]">
          {/* Sacred subtle rotating celestial ring */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Subtle concentric astrolabe rings */}
            <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(212,175,55,0.08)" strokeWidth="0.3" strokeDasharray="1.5 1.5" />
            <circle cx="50" cy="50" r="24" fill="none" stroke="rgba(212,175,55,0.06)" strokeWidth="0.25" />

            {/* Tam Hợp Golden Triangle */}
            <polygon
              points={`${selfPt[0]},${selfPt[1]} ${thAPt[0]},${thAPt[1]} ${thBPt[0]},${thBPt[1]}`}
              fill="rgba(212,175,55,0.045)"
              stroke="rgba(229,199,107,0.52)"
              strokeWidth="0.55"
              strokeLinejoin="round"
            />
            {/* Đối Chiếu Opposite Emerald Dashed Laser */}
            <line
              x1={selfPt[0]}
              y1={selfPt[1]}
              x2={oppPt[0]}
              y2={oppPt[1]}
              stroke="rgba(52,211,153,0.65)"
              strokeWidth="0.55"
              strokeDasharray="2 1.4"
            />
            {/* Glowing anchor nodes */}
            <circle cx={selfPt[0]} cy={selfPt[1]} r="1.4" fill="#F8E8B0" />
            <circle cx={thAPt[0]} cy={thAPt[1]} r="1.1" fill="#E5C76B" />
            <circle cx={thBPt[0]} cy={thBPt[1]} r="1.1" fill="#E5C76B" />
            <circle cx={oppPt[0]} cy={oppPt[1]} r="1.2" fill="#6EE7B7" />
          </svg>

          <div className="relative z-10 space-y-2 rounded-xl bg-[#070B16]/72 px-4 py-4 backdrop-blur-[2px] border border-[#D4AF37]/15">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#E5C76B]">
              {isVi ? 'Thiên Bàn · ' : 'Celestial Core · '}
              {chart.amDuongLabel}
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#F5F2EA]">
              {chart.cucName}
            </h2>
            <p className="text-xs text-slate-300">
              {chart.lunarDateLabel} · <strong className="text-[#F8E8B0]">{chart.yearCanChi}</strong> · {chart.napAm}
            </p>
            <p className="text-[11px] text-slate-400">
              Mệnh: <span className="text-slate-200">{chart.menhBranchName}</span> · Thân:{' '}
              <span className="text-slate-200">{chart.thanBranchName}</span> · Tử Vi:{' '}
              <span className="text-[#E5C76B]">{chart.tuViStarBranchName}</span>
            </p>
            <p className="text-[11px] text-slate-300">
              Chủ Mệnh: <span className="text-[#E5C76B]">{chart.chuMenhStar}</span> · Chủ Thân:{' '}
              <span className="text-[#E5C76B]">{chart.chuThanStar}</span>
            </p>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#F5F2EA]/10 pt-2.5 text-[11px] text-slate-300">
              {chart.tuHoa.map((h) => (
                <div key={h.label} className="truncate">
                  <span className={h.label === 'Hóa Kỵ' ? 'text-rose-300' : 'text-[#E5C76B]'}>
                    {h.label}:
                  </span>{' '}
                  {h.star}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-[#F5F2EA]/10 pt-2 text-[10.5px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[#E5C76B]" aria-hidden="true" />
                {isVi ? 'Tam hợp' : 'Trine'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-emerald-400" aria-hidden="true" />
                {isVi ? 'Đối chiếu' : 'Opposite'}
              </span>
              <span className="inline-flex items-center gap-1 text-[#F8E8B0]">
                <Compass className="h-3 w-3" aria-hidden="true" />
                {isVi ? `Đang xem: ${selected.palaceName}` : `Viewing: ${selected.palaceName}`}
              </span>
            </div>
          </div>
        </div>

        {/* 12 Palace Cells */}
        {chart.palaces.map((p) => {
          const isActive = selected.branchIdx === p.branchIdx;
          const isTamHop = tamHopSet.has(p.branchIdx);
          const isOpposite = oppositeIdx === p.branchIdx;
          const mainStars = p.stars.filter((s) => s.group === 'Chính tinh');
          const tuHoaStars = p.stars.filter((s) => s.group === 'Tứ hóa');
          const auxStars = p.stars.filter((s) => s.group === 'Phụ tinh');
          const displayedAux = density === 'full' ? auxStars.slice(0, 5) : [];

          return (
            <button
              key={p.branchIdx}
              type="button"
              data-testid={`tuvi-palace-${p.branchIdx}`}
              onClick={() => setSelectedBranchIdx(p.branchIdx)}
              className={`${TUVI_GRID_POS[p.branchIdx]} relative flex min-h-[146px] flex-col justify-between rounded-xl border p-3 text-left transition cursor-pointer ${
                isActive
                  ? 'border-[#D4AF37] bg-[#15203C] shadow-[0_0_24px_rgba(212,175,55,0.2)]'
                  : isTamHop
                  ? 'border-[#E5C76B]/45 bg-[#10182D]'
                  : isOpposite
                  ? 'border-emerald-400/45 bg-[#0B1B24]'
                  : p.isCurrentMajorLimit
                  ? 'border-sky-400/35 bg-[#0B1326] hover:border-[#D4AF37]/50'
                  : 'border-[#F5F2EA]/10 bg-[#0A1020]/90 hover:border-[#D4AF37]/40'
              }`}
            >
              {/* Palace Header */}
              <div className="space-y-0.5">
                <div className="flex items-start justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-[#E5C76B]">
                    {p.palaceName}
                    {p.isMenh ? ' ★' : p.isThan ? ' · Thân' : ''}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {p.palaceCanChi}
                  </span>
                </div>
                {/* Role / Year Status Micro-Tags */}
                <div className="flex flex-wrap gap-1">
                  {p.hasTuan && (
                    <span className="rounded bg-slate-800 px-1 py-px font-mono text-[9px] font-semibold text-amber-200 ring-1 ring-amber-400/30">
                      TUẦN
                    </span>
                  )}
                  {p.hasTriet && (
                    <span className="rounded bg-slate-800 px-1 py-px font-mono text-[9px] font-semibold text-rose-200 ring-1 ring-rose-400/30">
                      TRIỆT
                    </span>
                  )}
                  {p.isCurrentMajorLimit && (
                    <span className="rounded bg-sky-500/20 px-1 py-px font-mono text-[9px] font-semibold text-sky-200">
                      ĐV
                    </span>
                  )}
                  {p.isTieuHan && (
                    <span className="rounded bg-teal-500/20 px-1 py-px font-mono text-[9px] font-semibold text-teal-200">
                      TH
                    </span>
                  )}
                  {p.isAnnualLimit && (
                    <span className="rounded bg-[#D4AF37]/20 px-1 py-px font-mono text-[9px] font-semibold text-[#F8E8B0]">
                      LN
                    </span>
                  )}
                  {isTamHop && (
                    <span className="rounded bg-[#D4AF37]/15 px-1 py-px text-[9px] text-[#E5C76B]">
                      Tam hợp
                    </span>
                  )}
                  {isOpposite && (
                    <span className="rounded bg-emerald-500/15 px-1 py-px text-[9px] text-emerald-300">
                      Đối
                    </span>
                  )}
                </div>
              </div>

              {/* Stars Body */}
              <div className="my-2 space-y-1 text-[11px] leading-snug">
                {mainStars.length === 0 ? (
                  <div className="text-[11px] italic text-slate-500">Vô chính diệu</div>
                ) : (
                  mainStars.map((s) => (
                    <div key={s.name} className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[#F5F2EA]">{s.name}</span>
                      {s.brightness && (
                        <span
                          className={`rounded px-1 font-mono text-[9.5px] font-semibold ${brightnessBadgeClass(s.brightness)}`}
                          title={s.brightnessLabel}
                        >
                          {s.brightness}
                        </span>
                      )}
                    </div>
                  ))
                )}

                {tuHoaStars.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {tuHoaStars.map((h) => (
                      <span
                        key={h.name}
                        className={`rounded px-1 py-px text-[9.5px] font-medium ${
                          h.name === 'Hóa Kỵ'
                            ? 'bg-rose-500/15 text-rose-200'
                            : 'bg-sky-500/15 text-sky-200'
                        }`}
                      >
                        {h.name}
                      </span>
                    ))}
                  </div>
                )}

                {displayedAux.length > 0 && (
                  <div className="flex flex-wrap gap-x-1.5 gap-y-0.5 pt-0.5 text-[10px]">
                    {displayedAux.map((s, idx) => (
                      <span
                        key={`${s.name}-${idx}`}
                        className={
                          s.nature === 'Cát'
                            ? 'text-emerald-200/85'
                            : s.nature === 'Cần lưu ý'
                            ? 'text-rose-200/80'
                            : 'text-slate-400'
                        }
                      >
                        {s.name}
                      </span>
                    ))}
                    {auxStars.length > displayedAux.length && (
                      <span className="text-slate-500">+{auxStars.length - displayedAux.length}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Palace Footer */}
              <div className="flex items-center justify-between border-t border-[#F5F2EA]/6 pt-1.5 font-mono text-[9.5px] tabular-nums text-slate-400">
                <span>
                  ĐV {p.majorLimitStartAge}–{p.majorLimitStartAge + 9}
                </span>
                <span className="text-slate-300">{p.trangSinhStage}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Concise Legend Strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 px-4 py-2.5 text-[11px] text-slate-400">
        <span className="font-medium text-slate-200">{isVi ? 'Chú giải nhanh:' : 'Legend:'}</span>
        <span>
          <strong className="text-emerald-300">M</strong> Miếu ·{' '}
          <strong className="text-sky-300">V</strong> Vượng ·{' '}
          <strong className="text-[#F8E8B0]">Đ</strong> Đắc ·{' '}
          <strong className="text-slate-300">B</strong> Bình ·{' '}
          <strong className="text-rose-300">H</strong> Hãm
        </span>
        <span>
          <strong className="text-sky-200">ĐV</strong> Đại Vận ·{' '}
          <strong className="text-teal-200">TH</strong> Tiểu Hạn ·{' '}
          <strong className="text-[#F8E8B0]">LN</strong> Lưu Niên
        </span>
        <span>
          <strong className="text-amber-200">TUẦN / TRIỆT</strong> Không Vong
        </span>
      </div>

      {/* Classical Patterns (Cách cục) Detected */}
      {chart.classicalPatterns.length > 0 && (
        <Panel className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Cách cục cổ điển nhận diện tự động' : 'Detected Classical Patterns'}
            </h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {chart.classicalPatterns.map((pat) => (
              <div
                key={pat.name}
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  pat.category === 'Cát cách'
                    ? 'border-emerald-400/30 bg-emerald-950/20'
                    : pat.category === 'Cần lưu ý'
                    ? 'border-amber-400/30 bg-amber-950/15'
                    : 'border-[#D4AF37]/25 bg-[#060913]/65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F5F2EA]">{pat.name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      pat.category === 'Cát cách'
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : pat.category === 'Cần lưu ý'
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-[#D4AF37]/15 text-[#F8E8B0]'
                    }`}
                  >
                    {pat.category}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">{pat.summary}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Selected Palace Deep Inspector */}
      <Panel data-testid="tuvi-selected-inspector" className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F5F2EA]/10 pb-3">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              Cung {selected.palaceName} ({selected.palaceCanChi} · {selected.element})
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">{selected.themeSummary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
            <span className="rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-1 text-[#F8E8B0]">
              ĐV {selected.majorLimitStartAge}–{selected.majorLimitStartAge + 9} tuổi
            </span>
            <span className="rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-2.5 py-1 text-slate-300">
              {selected.trangSinhStage}
            </span>
          </div>
        </div>

        {/* Dynamic Tam Phương Tứ Chính pills for the SELECTED palace */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {tamPhuong.roles.map((tp) => (
            <button
              key={`${tp.role}-${tp.branchIdx}`}
              type="button"
              onClick={() => setSelectedBranchIdx(tp.branchIdx)}
              className={`rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                tp.branchIdx === selected.branchIdx
                  ? 'border-[#D4AF37]/60 bg-[#141E36]'
                  : tp.role === 'Đối cung'
                  ? 'border-emerald-400/30 bg-emerald-950/15 hover:border-emerald-400/60'
                  : 'border-[#F5F2EA]/12 bg-[#060913]/60 hover:border-[#D4AF37]/40'
              }`}
            >
              <p className="text-[10.5px] text-[#E5C76B]">
                {tp.role} · {tp.palaceName} ({tp.branchName})
              </p>
              <p className="mt-0.5 truncate font-medium text-[#F5F2EA]">
                {tp.mainStars.length ? tp.mainStars.join(', ') : 'Vô chính diệu'}
              </p>
            </button>
          ))}
        </div>

        {/* Grouped Star Cards */}
        <div className="space-y-3 pt-1">
          {mainStarsSelected.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Chính Tinh tọa thủ' : 'Primary Stars'}</span>
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {mainStarsSelected.map((s) => (
                  <div
                    key={s.name}
                    className="rounded-xl border border-[#D4AF37]/25 bg-[#060913]/75 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#F5F2EA]">{s.name}</span>
                      {s.brightness && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${brightnessBadgeClass(s.brightness)}`}
                        >
                          {s.brightness} · {s.brightnessLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-300">{s.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tuHoaSelected.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {tuHoaSelected.map((s) => (
                <div
                  key={s.name}
                  className="rounded-xl border border-sky-400/25 bg-sky-950/15 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sky-200">{s.name}</span>
                    <span className="text-[10.5px] text-slate-400">Tứ Hóa năm sinh</span>
                  </div>
                  <p className="mt-1 text-slate-300">{s.note}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-3 pt-1 md:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
                {isVi ? 'Phụ tinh hỗ trợ / cát' : 'Supportive Auxiliary Stars'} ({goodAuxSelected.length})
              </p>
              {goodAuxSelected.length === 0 ? (
                <p className="text-xs text-slate-500">—</p>
              ) : (
                <div className="divide-y divide-[#F5F2EA]/6 text-xs">
                  {goodAuxSelected.map((s, idx) => (
                    <div key={`${s.name}-${idx}`} className="py-1.5">
                      <span className="font-medium text-emerald-200">{s.name}</span>
                      <span className="text-slate-400"> — {s.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                {isVi ? 'Phụ tinh lưu ý / trung tính' : 'Neutral & Caution Stars'} ({otherAuxSelected.length})
              </p>
              {otherAuxSelected.length === 0 ? (
                <p className="text-xs text-slate-500">—</p>
              ) : (
                <div className="divide-y divide-[#F5F2EA]/6 text-xs">
                  {otherAuxSelected.map((s, idx) => (
                    <div key={`${s.name}-${idx}`} className="py-1.5">
                      <span
                        className={`font-medium ${
                          s.nature === 'Cần lưu ý' ? 'text-rose-200' : 'text-slate-200'
                        }`}
                      >
                        {s.name}
                      </span>
                      <span className="text-slate-400"> — {s.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <p className="border-t border-[#F5F2EA]/10 pt-3 text-[11px] leading-relaxed text-slate-400">
          {chart.ruleSource} · {chart.notes.join(' ')}
        </p>
      </Panel>
    </div>
  );
}
