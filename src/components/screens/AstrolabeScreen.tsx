import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ZODIAC_SIGNS, type NatalChart, type PlanetPosition } from '../../lib/calculations/astrology';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart, TuViPalace } from '../../lib/calculations/tuvi';
import {
  computeAstrolabeSnapshot,
  getBirthIsoDate,
  type AstrolabeAspect,
  type AstrolabeTransitPlanet,
} from '../../lib/calculations/astrolabe';
import type { BirthProfile, Language, ScreenId } from '../../lib/types';
import { Panel, SectionHeader } from '../ui/Primitives';

type InspectorSelection =
  | { kind: 'transit'; item: AstrolabeTransitPlanet }
  | { kind: 'natal'; item: PlanetPosition }
  | { kind: 'aspect'; item: AstrolabeAspect }
  | { kind: 'palace'; item: TuViPalace }
  | null;

const CX = 300;
const CY = 300;
const R_BEZEL = 278;
const R_TUVI_OUTER = 272;
const R_TUVI_INNER = 236;
const R_ZODIAC_INNER = 200;
const R_TRANSIT = 176;
const R_NATAL = 132;
const R_CHORD = 114;

function polar(deg: number, r: number): { x: number; y: number } {
  // 0° Aries placed at 9 o'clock (180° SVG), rotating counter-clockwise as astronomical longitude increases
  const rad = ((180 - deg) * Math.PI) / 180;
  return {
    x: CX + r * Math.cos(rad),
    y: CY + r * Math.sin(rad),
  };
}

function dateToUtcDays(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function utcDaysToDate(days: number): { year: number; month: number; day: number } {
  const dt = new Date(days * 86400000);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

export function AstrolabeScreen({
  lang,
  birth,
  batTu,
  tuVi,
  natal,
  initialYear,
  onNavigate,
  onOpenChronicleAtYear,
}: {
  lang: Language;
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  initialYear?: number | null;
  onNavigate: (s: ScreenId) => void;
  onOpenChronicleAtYear?: (year: number) => void;
}) {
  const isVi = lang === 'vi';
  const birthIso = useMemo(() => getBirthIsoDate(birth), [birth]);
  const [bY, bM, bD] = birthIso.split('-').map(Number);
  const birthDays = useMemo(() => dateToUtcDays(bY, bM, bD), [bY, bM, bD]);

  const now = useMemo(() => new Date(), []);
  const todayDays = useMemo(
    () => dateToUtcDays(now.getFullYear(), now.getMonth() + 1, now.getDate()),
    [now]
  );
  const maxDays = useMemo(
    () => dateToUtcDays(now.getFullYear() + 20, 12, 31),
    [now]
  );

  const [targetDays, setTargetDays] = useState<number>(() => {
    if (initialYear && initialYear >= bY && initialYear <= now.getFullYear() + 20) {
      return dateToUtcDays(initialYear, 6, 15);
    }
    return todayDays;
  });

  useEffect(() => {
    if (initialYear && initialYear >= bY && initialYear <= now.getFullYear() + 20) {
      setTargetDays(dateToUtcDays(initialYear, 6, 15));
    }
  }, [initialYear, bY, now]);

  const [playing, setPlaying] = useState(false);
  const [showTuVi, setShowTuVi] = useState(true);
  const [showNatal, setShowNatal] = useState(true);
  const [showTransits, setShowTransits] = useState(true);
  const [showAspects, setShowAspects] = useState(true);
  const [selection, setSelection] = useState<InspectorSelection>(null);

  const prefersReducedRef = useRef(false);
  useEffect(() => {
    prefersReducedRef.current =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }, []);

  // Gentle orbital advance when playing (+10 days every 180ms)
  useEffect(() => {
    if (!playing || prefersReducedRef.current) return;
    const id = window.setInterval(() => {
      setTargetDays((prev) => (prev + 10 >= maxDays ? birthDays : prev + 10));
    }, 180);
    return () => window.clearInterval(id);
  }, [playing, maxDays, birthDays]);

  const targetDate = useMemo(() => utcDaysToDate(targetDays), [targetDays]);
  const birthUtcHour = birth.hour + birth.minute / 60 - birth.timezoneOffsetHours;
  const isExactBirthDay = targetDays === birthDays;

  const snapshot = useMemo(
    () =>
      computeAstrolabeSnapshot({
        birth,
        batTu,
        tuVi,
        natal,
        targetYear: targetDate.year,
        targetMonth: targetDate.month,
        targetDay: targetDate.day,
        targetUtcHour: isExactBirthDay ? birthUtcHour : 12,
      }),
    [birth, batTu, tuVi, natal, targetDate, isExactBirthDay, birthUtcHour]
  );

  const jumpToYearsOffset = (offsetYears: number) => {
    setPlaying(false);
    const d = utcDaysToDate(todayDays);
    const next = Math.min(maxDays, Math.max(birthDays, dateToUtcDays(d.year + offsetYears, d.month, d.day)));
    setTargetDays(next);
  };

  const aspectColor = (nature: AstrolabeAspect['nature']) =>
    nature === 'harmonic'
      ? '#E5C76B'
      : nature === 'tension'
      ? '#FDA4AF'
      : '#7DD3FC';

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={
          isVi
            ? `Cỗ máy thiên văn tương tác · J2000.0 & Tử Vi Đẩu Số`
            : `Interactive Precision Instrument · J2000.0 & Tu Vi`
        }
        title={isVi ? 'Thiên Cầu Cơ Khí Sống' : 'Precision Celestial Astrolabe'}
        subtitle={
          isVi
            ? 'Hợp nhất 12 Cung Tử Vi, vòng Hoàng Đạo, vị trí hành tinh gốc và chuyển động vận tinh theo thời gian thực. Kéo núm thời gian để ngắm bầu trời xoay qua từng năm đời bạn.'
            : 'Unites 12 Tu Vi palaces, Zodiac degrees, natal planets, and live Keplerian transits. Turn the time dial to watch your sky evolve across decades.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
        action={
          <button
            type="button"
            onClick={() => {
              if (onOpenChronicleAtYear) onOpenChronicleAtYear(snapshot.year);
              else onNavigate('life-chronicle');
            }}
            className="btn-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/18 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isVi ? `Ghim năm ${snapshot.year} vào Ký Ức` : `Pin ${snapshot.year} to Chronicle`}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        }
      />

      {/* Main Horology Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Precision Brass Astrolabe Dial */}
        <Panel className="flex flex-col items-center gap-5 border-[#D4AF37]/25 bg-gradient-to-b from-[#0B1226] via-[#070C1A] to-[#050811] p-4 sm:p-6 lg:col-span-7">
          {/* Layer Controls */}
          <div className="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-[#F5F2EA]/8 pb-3 text-xs">
            {[
              { active: showTuVi, toggle: () => setShowTuVi((v) => !v), vi: '12 Cung Tử Vi', en: 'Tu Vi Palaces' },
              { active: showNatal, toggle: () => setShowNatal((v) => !v), vi: 'Hành tinh gốc', en: 'Natal' },
              { active: showTransits, toggle: () => setShowTransits((v) => !v), vi: 'Vận tinh', en: 'Transits' },
              { active: showAspects, toggle: () => setShowAspects((v) => !v), vi: 'Đường góc chiếu', en: 'Aspects' },
            ].map((btn) => (
              <button
                key={btn.en}
                type="button"
                aria-pressed={btn.active}
                onClick={btn.toggle}
                className={`min-h-[34px] border-b px-1 text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                  btn.active
                    ? 'border-[#D4AF37] text-[#F8E8B0]'
                    : 'border-transparent text-slate-500 hover:text-slate-300'
                }`}
              >
                {isVi ? btn.vi : btn.en}
              </button>
            ))}
          </div>

          <div className="w-full max-w-[540px]">
            <svg
              viewBox="0 0 600 600"
              className="h-auto w-full select-none"
              role="img"
              aria-label={isVi ? 'Thiên cầu cơ khí sống' : 'Interactive precision astrolabe'}
            >
              <defs>
                <radialGradient id="astroPlate" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#121C38" />
                  <stop offset="68%" stopColor="#090F20" />
                  <stop offset="100%" stopColor="#050811" />
                </radialGradient>
                <linearGradient id="brassRim" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F8E8B0" stopOpacity="0.8" />
                  <stop offset="50%" stopColor="#D4AF37" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#8C6D20" stopOpacity="0.7" />
                </linearGradient>
              </defs>

              {/* Outer Engraved Horology Bezel */}
              <circle cx={CX} cy={CY} r={R_BEZEL} fill="url(#astroPlate)" stroke="url(#brassRim)" strokeWidth="2" />
              <circle cx={CX} cy={CY} r={R_TUVI_INNER} fill="none" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
              <circle cx={CX} cy={CY} r={R_ZODIAC_INNER} fill="none" stroke="rgba(212,175,55,0.35)" strokeWidth="1" />
              <circle cx={CX} cy={CY} r={R_NATAL} fill="none" stroke="rgba(245,242,234,0.08)" strokeDasharray="2 4" />
              <circle cx={CX} cy={CY} r={R_CHORD} fill="rgba(6,9,19,0.55)" stroke="rgba(212,175,55,0.22)" strokeWidth="0.8" />

              {/* Precision Degree Ticks every 5° */}
              {Array.from({ length: 72 }).map((_, i) => {
                const deg = i * 5;
                const major = deg % 30 === 0;
                const p1 = polar(deg, R_BEZEL - 1);
                const p2 = polar(deg, major ? R_ZODIAC_INNER : R_BEZEL - 6);
                return (
                  <line
                    key={deg}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={major ? 'rgba(212,175,55,0.28)' : 'rgba(245,242,234,0.12)'}
                    strokeWidth={major ? 1 : 0.6}
                  />
                );
              })}

              {/* 12 Tu Vi Palaces Outer Engraved Ring */}
              {showTuVi &&
                tuVi.palaces.map((pal, idx) => {
                  const midDeg = idx * 30 + 15;
                  const pos = polar(midDeg, (R_TUVI_OUTER + R_TUVI_INNER) / 2);
                  const isMenhThan = pal.isMenh || pal.isThan;
                  const isSel = selection?.kind === 'palace' && selection.item.branchIdx === pal.branchIdx;
                  return (
                    <g
                      key={pal.branchIdx}
                      onClick={() => setSelection({ kind: 'palace', item: pal })}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`${pal.palaceName} (${pal.branchName})`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'palace', item: pal });
                        }
                      }}
                    >
                      <circle cx={pos.x} cy={pos.y} r="17" fill={isSel ? 'rgba(212,175,55,0.22)' : 'transparent'} />
                      <text
                        x={pos.x}
                        y={pos.y - 2}
                        textAnchor="middle"
                        className={`text-[9.5px] font-medium ${
                          isMenhThan || isSel ? 'fill-[#F8E8B0]' : 'fill-slate-400'
                        }`}
                      >
                        {pal.palaceName}
                      </text>
                      <text
                        x={pos.x}
                        y={pos.y + 9}
                        textAnchor="middle"
                        className="fill-slate-500 font-mono text-[8px]"
                      >
                        {pal.branchName}
                      </text>
                    </g>
                  );
                })}

              {/* 12 Zodiac Sign Ring */}
              {ZODIAC_SIGNS.map((z) => {
                const pos = polar(z.index * 30 + 15, (R_TUVI_INNER + R_ZODIAC_INNER) / 2);
                const isSunSign = z.index === natal.sunSign.index;
                return (
                  <g key={z.index}>
                    <text
                      x={pos.x}
                      y={pos.y + 5}
                      textAnchor="middle"
                      className={`text-[15px] ${isSunSign ? 'fill-[#F8E8B0]' : 'fill-slate-300/80'}`}
                    >
                      {z.symbol}
                    </text>
                  </g>
                );
              })}

              {/* Dynamic Transit ↔ Natal Aspect Chords */}
              {showAspects &&
                snapshot.aspects.map((asp) => {
                  const p1 = polar(asp.transitLon, R_CHORD - 2);
                  const p2 = polar(asp.natalLon, R_CHORD - 2);
                  const isSel = selection?.kind === 'aspect' && selection.item.id === asp.id;
                  const stroke = aspectColor(asp.nature);
                  return (
                    <line
                      key={asp.id}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={stroke}
                      strokeWidth={isSel ? 2.4 : Math.max(0.7, 1.8 - asp.orb * 0.2)}
                      strokeOpacity={isSel ? 1 : 0.42}
                      className="cursor-pointer transition-opacity"
                      onClick={() => setSelection({ kind: 'aspect', item: asp })}
                    />
                  );
                })}

              {/* Natal Planets (Brass Inner Markers) */}
              {showNatal &&
                natal.planets.slice(0, 7).map((np) => {
                  const p = polar(np.longitude, R_NATAL);
                  const isSel = selection?.kind === 'natal' && selection.item.id === np.id;
                  return (
                    <g
                      key={`n-${np.id}`}
                      onClick={() => setSelection({ kind: 'natal', item: np })}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`${isVi ? 'Gốc' : 'Natal'} ${isVi ? np.nameVi : np.nameEn} ${np.degreeInSign}°`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'natal', item: np });
                        }
                      }}
                    >
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isSel ? 13 : 10}
                        fill="#0A1020"
                        stroke={isSel ? '#F8E8B0' : 'rgba(212,175,55,0.65)'}
                        strokeWidth={isSel ? 1.8 : 1.1}
                      />
                      <text
                        x={p.x}
                        y={p.y + 4.5}
                        textAnchor="middle"
                        className="fill-[#E5C76B] text-[11px]"
                      >
                        {np.symbol}
                      </text>
                    </g>
                  );
                })}

              {/* Live Transit Planets (Sky-Blue Luminous Outer Markers) */}
              {showTransits &&
                snapshot.transits.map((tp) => {
                  const p = polar(tp.longitude, R_TRANSIT);
                  const isSel = selection?.kind === 'transit' && selection.item.id === tp.id;
                  return (
                    <g
                      key={`t-${tp.id}`}
                      onClick={() => setSelection({ kind: 'transit', item: tp })}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`${isVi ? 'Vận tinh' : 'Transit'} ${isVi ? tp.nameVi : tp.nameEn} ${tp.degreeInSign}°`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'transit', item: tp });
                        }
                      }}
                    >
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isSel ? 15 : 12}
                        fill="#071326"
                        stroke={isSel ? '#FFFFFF' : tp.isRetrograde ? '#FDA4AF' : '#7DD3FC'}
                        strokeWidth={isSel ? 2 : 1.3}
                      />
                      <text
                        x={p.x}
                        y={p.y + 4.5}
                        textAnchor="middle"
                        className={`text-[12px] ${tp.isRetrograde ? 'fill-rose-200' : 'fill-sky-200'}`}
                      >
                        {tp.symbol}
                      </text>
                    </g>
                  );
                })}

              {/* Center Horology Hub */}
              <circle cx={CX} cy={CY} r="54" fill="#060A16" stroke="url(#brassRim)" strokeWidth="1.2" />
              <text
                x={CX}
                y={CY - 14}
                textAnchor="middle"
                className="fill-[#F8E8B0] font-mono text-[18px] font-semibold"
              >
                {snapshot.year}
              </text>
              <text
                x={CX}
                y={CY + 4}
                textAnchor="middle"
                className="fill-slate-200 text-[11px] font-medium"
              >
                {snapshot.eastern.yearCanChi}
              </text>
              <text
                x={CX}
                y={CY + 20}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[9px]"
              >
                {isVi ? `Tuổi ${snapshot.age} · ĐV ${snapshot.eastern.luckPillarCanChi}` : `Age ${snapshot.age} · LP ${snapshot.eastern.luckPillarCanChi}`}
              </text>
            </svg>
          </div>

          {/* Precision Time Dial Scrubber */}
          <div className="w-full space-y-3 border-t border-[#F5F2EA]/8 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor="astrolabe-time-dial" className="font-medium text-slate-300">
                {isVi ? 'Núm xoay thời gian (Time Dial)' : 'Precision Time Dial'}
              </label>
              <span className="font-mono font-semibold tabular-nums text-[#F8E8B0]">
                {snapshot.targetDateIso}
              </span>
            </div>
            <input
              id="astrolabe-time-dial"
              type="range"
              min={birthDays}
              max={maxDays}
              step={1}
              value={targetDays}
              onChange={(e) => {
                setPlaying(false);
                setTargetDays(Number(e.target.value));
              }}
              className="h-2 w-full accent-[#D4AF37] cursor-pointer"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setTargetDays(birthDays);
                  }}
                  className="min-h-[36px] rounded-lg border border-[#F5F2EA]/12 px-3 text-xs text-slate-300 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] whitespace-nowrap cursor-pointer"
                >
                  {isVi ? 'Lúc sinh' : 'Birth'}
                </button>
                <button
                  type="button"
                  onClick={() => jumpToYearsOffset(0)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>{isVi ? 'Hôm nay' : 'Today'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToYearsOffset(1)}
                  className="min-h-[36px] rounded-lg border border-[#F5F2EA]/12 px-3 text-xs text-slate-300 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] whitespace-nowrap cursor-pointer"
                >
                  +1 {isVi ? 'năm' : 'yr'}
                </button>
                <button
                  type="button"
                  onClick={() => jumpToYearsOffset(5)}
                  className="min-h-[36px] rounded-lg border border-[#F5F2EA]/12 px-3 text-xs text-slate-300 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] whitespace-nowrap cursor-pointer"
                >
                  +5 {isVi ? 'năm' : 'yrs'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPlaying((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D4AF37]/18 px-3.5 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/28 whitespace-nowrap cursor-pointer"
              >
                {playing ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? 'Dừng quay' : 'Pause'}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? 'Chạy quỹ đạo' : 'Play Orbit'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Panel>

        {/* Right: Precision Inspector & Active Aspects */}
        <div className="space-y-5 lg:col-span-5">
          <Panel className="space-y-4 p-6">
            <div className="space-y-1 border-b border-[#F5F2EA]/8 pb-3">
              <p className="text-xs text-[#E5C76B]">
                {snapshot.eastern.yearCanChi} · {snapshot.eastern.tenGodVi} ·{' '}
                {isVi ? `Đại Vận ${snapshot.eastern.luckPillarCanChi}` : `LP ${snapshot.eastern.luckPillarCanChi}`}
              </p>
              <p className="text-sm leading-relaxed text-slate-200">
                {isVi ? snapshot.summaryVi : snapshot.summaryEn}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]">
                  {snapshot.counts.harmonic}
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'Hài hòa' : 'Harmonic'}</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-sky-300">
                  {snapshot.counts.focused}
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'Trùng tụ' : 'Conjunction'}</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-rose-300">
                  {snapshot.counts.tension}
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'Ma sát' : 'Tension'}</p>
              </div>
            </div>

            {/* Selected Node Readout */}
            {selection && (
              <div className="space-y-1.5 border-t border-[#D4AF37]/20 pt-4">
                <p className="text-xs font-medium text-[#E5C76B]">
                  {selection.kind === 'transit'
                    ? isVi ? 'Vận tinh đang chọn' : 'Selected Transit'
                    : selection.kind === 'natal'
                    ? isVi ? 'Hành tinh gốc đang chọn' : 'Selected Natal'
                    : selection.kind === 'aspect'
                    ? isVi ? 'Đường góc chiếu đang chọn' : 'Selected Aspect'
                    : isVi ? 'Cung Tử Vi đang chọn' : 'Selected Palace'}
                </p>
                {selection.kind === 'transit' && (
                  <>
                    <p className="font-display text-xl font-semibold text-[#F5F2EA]">
                      {selection.item.symbol} {isVi ? selection.item.nameVi : selection.item.nameEn}{' '}
                      {selection.item.isRetrograde ? '℞' : ''}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-sky-200">
                      {selection.item.sign.symbol} {isVi ? selection.item.sign.nameVi : selection.item.sign.nameEn} · {selection.item.degreeInSign}°
                      {' · '}{selection.item.longitude.toFixed(2)}°
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {isVi ? selection.item.meaningVi : selection.item.meaningEn}
                    </p>
                  </>
                )}
                {selection.kind === 'natal' && (
                  <>
                    <p className="font-display text-xl font-semibold text-[#F5F2EA]">
                      {selection.item.symbol} {isVi ? selection.item.nameVi : selection.item.nameEn}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-[#F8E8B0]">
                      {selection.item.sign.symbol} {isVi ? selection.item.sign.nameVi : selection.item.sign.nameEn} · {selection.item.degreeInSign}° · House {selection.item.house}
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">{selection.item.meaning}</p>
                  </>
                )}
                {selection.kind === 'aspect' && (
                  <>
                    <p className="font-display text-xl font-semibold text-[#F5F2EA]">
                      {selection.item.transitSymbol} {selection.item.typeVi} {selection.item.natalSymbol}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-slate-300">
                      Orb: {selection.item.orb.toFixed(2)}°
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {isVi ? selection.item.noteVi : selection.item.noteEn}
                    </p>
                  </>
                )}
                {selection.kind === 'palace' && (
                  <>
                    <p className="font-display text-xl font-semibold text-[#F5F2EA]">
                      {selection.item.palaceName} · {selection.item.branchName}
                    </p>
                    <p className="text-xs text-[#F8E8B0]">
                      {selection.item.stars
                        .filter((s) => s.group === 'Chính tinh')
                        .map((s) => s.name)
                        .join(' · ') || 'Vô chính diệu'}
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">{selection.item.themeSummary}</p>
                  </>
                )}
              </div>
            )}
          </Panel>

          {/* Active Aspects List */}
          <Panel className="space-y-3 p-5">
            <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Góc chiếu hoạt động sát nhất' : 'Tightest Active Aspects'}
            </h2>
            {snapshot.aspects.length === 0 ? (
              <p className="py-4 text-xs text-slate-400">
                {isVi
                  ? 'Không có góc chiếu chính nào trong biên orb hẹp tại ngày này.'
                  : 'No major tight aspects on this date.'}
              </p>
            ) : (
              <div className="max-h-[300px] divide-y divide-[#F5F2EA]/6 overflow-y-auto">
                {snapshot.aspects.slice(0, 10).map((asp) => (
                  <button
                    key={asp.id}
                    type="button"
                    onClick={() => setSelection({ kind: 'aspect', item: asp })}
                    className="flex min-h-[42px] w-full items-center justify-between gap-2 py-2.5 text-left text-xs transition hover:text-[#F8E8B0] cursor-pointer"
                  >
                    <span className="truncate text-slate-200">
                      {asp.transitSymbol} {isVi ? asp.transitNameVi : asp.transitNameEn} ·{' '}
                      <span
                        className={
                          asp.nature === 'harmonic'
                            ? 'text-[#F8E8B0]'
                            : asp.nature === 'tension'
                            ? 'text-rose-300'
                            : 'text-sky-300'
                        }
                      >
                        {isVi ? asp.typeVi : asp.type}
                      </span>{' '}
                      · {asp.natalSymbol} {isVi ? asp.natalNameVi : asp.natalNameEn}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      {asp.orb.toFixed(1)}°
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
