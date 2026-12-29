import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Sparkles } from 'lucide-react';
import type { BigFiveScores, Language, ScreenId } from '../../lib/types';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NatalChart } from '../../lib/calculations/astrology';
import type { NumerologyReport } from '../../lib/calculations/numerology';
import { computeCrossSystemConvergence } from '../../lib/calculations/convergence';
import { EpistemicText, Panel } from './Primitives';

export function ConvergencePanel({
  lang,
  batTu,
  tuVi,
  natal,
  numerology,
  bigFive,
  onNavigate,
}: {
  lang: Language;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive?: BigFiveScores | null;
  onNavigate?: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [expandedAxisId, setExpandedAxisId] = useState<string | null>(null);

  const report = useMemo(
    () =>
      computeCrossSystemConvergence({
        batTu,
        tuVi,
        natal,
        numerology,
        bigFive,
      }),
    [batTu, tuVi, natal, numerology, bigFive]
  );

  return (
    <Panel className="space-y-5 border-[#D4AF37]/30 bg-gradient-to-br from-[#0D1426] via-[#080E1B] to-[#060913]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D4AF37]/15 pb-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#E5C76B]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              {isVi
                ? `Hội tụ ${report.activeSystemCount} hệ độc lập · Độc quyền ODF`
                : `${report.activeSystemCount}-System Convergence · Exclusive ODF`}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <EpistemicText kind="SYMBOLIC" lang={lang} />
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
            {isVi ? report.archetypeTitleVi : report.archetypeTitleEn}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            {report.archetypeSubtitleVi}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400">
            {isVi ? 'Chỉ số đồng thuận' : 'Agreement Index'}
          </span>
          <span className="font-mono text-3xl font-semibold tabular-nums text-[#E5C76B]">
            {report.convergenceIndex}%
          </span>
          {!bigFive && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('psychology')}
              className="mt-1 text-[11px] font-medium text-sky-300 hover:underline cursor-pointer"
            >
              {isVi ? '+ Thêm Big Five (hệ thứ 5)' : '+ Add Big Five (5th lens)'}
            </button>
          )}
        </div>
      </div>

      {/* 5 Cross-Validated Axes */}
      <div className="space-y-3">
        {report.axes.map((ax) => {
          const isOpen = expandedAxisId === ax.id;
          return (
            <div
              key={ax.id}
              className="rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/65 px-4 py-3 transition hover:border-[#D4AF37]/30"
            >
              <button
                type="button"
                onClick={() => setExpandedAxisId(isOpen ? null : ax.id)}
                className="flex w-full flex-col gap-2 text-left cursor-pointer"
                aria-expanded={isOpen}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F5F2EA]">
                    {isVi ? ax.labelVi : ax.labelEn}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {ax.agreementCount}/{ax.activeSystems} {isVi ? 'hệ đồng thuận' : 'agree'}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#E5C76B]">
                      {ax.score}/100
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F2EA]/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#C8A12E] via-[#E5C76B] to-[#F8E8B0] transition-all duration-500"
                    style={{ width: `${ax.score}%` }}
                  />
                </div>
              </button>

              {isOpen && (
                <div className="mt-3 grid gap-2 border-t border-[#F5F2EA]/8 pt-3 sm:grid-cols-2 lg:grid-cols-5">
                  {ax.drivers.map((d) => (
                    <div
                      key={d.system}
                      className="rounded-lg border border-[#F5F2EA]/6 bg-[#0A1020] px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-medium text-[#E5C76B]">
                        <span>{d.system}</span>
                        <span className="font-mono tabular-nums text-[#F5F2EA]">{d.value}</span>
                      </div>
                      <p className="mt-0.5 text-slate-400">{d.signal}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Resonance & Key Synthesis */}
      <div className="grid gap-4 border-t border-[#F5F2EA]/8 pt-4 lg:grid-cols-3">
        <div className="space-y-1.5 rounded-xl border border-[#D4AF37]/18 bg-[#060913]/55 p-3.5 text-xs">
          <p className="inline-flex items-center gap-1.5 font-semibold text-[#E5C76B]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {isVi ? 'Cộng hưởng Đông ↔ Tây' : 'East ↔ West Resonance'}
          </p>
          <p className="font-medium text-[#F5F2EA]">
            {report.elementResonance.easternDominant} ↔ {report.elementResonance.westernDominant} · {report.elementResonance.harmonyLabelVi}
          </p>
          <p className="leading-relaxed text-slate-400">{report.elementResonance.noteVi}</p>
        </div>

        <div className="space-y-1.5 rounded-xl border border-emerald-400/18 bg-[#060913]/55 p-3.5 text-xs">
          <p className="font-semibold text-emerald-300">
            {isVi ? '3 Điểm hội tụ mạnh nhất' : 'Top 3 Convergent Strengths'}
          </p>
          <ul className="space-y-1 text-slate-300">
            {report.strengthsVi.map((s) => (
              <li key={s}>• {s}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-1.5 rounded-xl border border-amber-400/18 bg-[#060913]/55 p-3.5 text-xs">
          <p className="font-semibold text-amber-300">
            {isVi ? 'Góc cần cân bằng chủ động' : 'Active Balance Points'}
          </p>
          <ul className="space-y-1 leading-relaxed text-slate-300">
            {report.tensionsVi.map((t) => (
              <li key={t}>• {t}</li>
            ))}
          </ul>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        {report.methodologyNoteVi}
      </p>
    </Panel>
  );
}
