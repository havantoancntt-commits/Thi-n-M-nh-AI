import React, { useState } from 'react';
import { Bell, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import type { TuViChart, TuViPalace } from '../../lib/calculations/tuvi';
import type { BatTuChart } from '../../lib/calculations/battu';
import {
  HEXAGRAMS_64,
  castIChingRandom,
  interpretIChingLines,
  type IChingCastingResult,
  type LineValue,
} from '../../lib/calculations/iching';
import type { BatTrachReport, NumerologyReport } from '../../lib/calculations/numerology';
import type { BirthProfile, Language, UserAccount } from '../../lib/types';
import { ElementBalanceChart } from '../charts/CosmicCharts';
import { Panel, SectionHeader } from '../ui/Primitives';
import { ichingAudio, useIChingAudio } from '../../lib/audio/ichingAudio';
import { triggerGoldenBurstFromEvent } from '../ui/LuxuryEffects';
import { DailyHexagramWidget } from '../ui/DailyHexagramWidget';
import { PhysiognomyGratitudeCard } from '../ui/PhysiognomyGratitudeCard';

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

export function TuViScreen({ lang, chart }: { lang: Language; chart: TuViChart }) {
  const isVi = lang === 'vi';
  const [selected, setSelected] = useState<TuViPalace>(
    chart.palaces.find((p) => p.isMenh) ?? chart.palaces[0]
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={chart.school}
        title={isVi ? 'Lá số Tử Vi Đẩu Số' : 'Tu Vi Astrology Chart'}
        subtitle={`${chart.lunarDateLabel} · ${chart.yearCanChi} · ${chart.napAm} · ${chart.cucName}`}
        epistemic="SYMBOLIC"
        lang={lang}
      />

      {/* Desktop traditional 4x4 lá số grid; clean stacked grid on mobile */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {/* Center Thiên Bàn summary (desktop only inside 4x4 ring) */}
        <div className="hidden lg:flex lg:col-start-2 lg:col-span-2 lg:row-start-2 lg:row-span-2 flex-col justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020] p-6 text-center">
          <p className="text-xs tracking-wider text-[#E5C76B]">Thiên Bàn · {chart.amDuongLabel}</p>
          <h2 className="mt-2 font-display text-3xl font-semibold text-[#F5F2EA]">
            {chart.cucName}
          </h2>
          <p className="mt-1 text-sm text-slate-300">{chart.lunarDateLabel} · {chart.yearCanChi}</p>
          <p className="mt-1 text-xs text-slate-400">
            Mệnh: {chart.menhBranchName} · Thân: {chart.thanBranchName} · Tử Vi: {chart.tuViStarBranchName}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Chủ Mệnh: <span className="text-[#E5C76B]">{chart.chuMenhStar}</span> · Chủ Thân: <span className="text-[#E5C76B]">{chart.chuThanStar}</span>
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#F5F2EA]/10 pt-3 text-xs text-slate-300">
            {chart.tuHoa.map((h) => (
              <div key={h.label}>
                <span className="text-[#E5C76B]">{h.label}:</span> {h.star}
              </div>
            ))}
          </div>
        </div>

        {chart.palaces.map((p) => {
          const isActive = selected.branchIdx === p.branchIdx;
          return (
            <button
              key={p.branchIdx}
              type="button"
              onClick={() => setSelected(p)}
              className={`${TUVI_GRID_POS[p.branchIdx]} flex min-h-[126px] flex-col justify-between rounded-xl border p-3 text-left transition cursor-pointer ${
                isActive
                  ? 'border-[#D4AF37] bg-[#141D35]'
                  : 'border-[#F5F2EA]/10 bg-[#0A1020]/90 hover:border-[#D4AF37]/40'
              }`}
            >
              <div className="flex items-start justify-between gap-1 text-xs">
                <span className="font-semibold text-[#E5C76B]">
                  {p.palaceName}
                  {p.isMenh ? ' ★' : p.isThan ? ' · Thân' : ''}
                </span>
                <span className="font-mono text-[10px] text-slate-400">{p.branchName}</span>
              </div>
              <div className="my-2 space-y-0.5 text-[11px] leading-snug">
                {p.stars.length === 0 ? (
                  <span className="text-slate-500">Vô chính diệu</span>
                ) : (
                  p.stars.slice(0, 5).map((s, idx) => (
                    <div
                      key={`${s.name}-${idx}`}
                      className={
                        s.group === 'Chính tinh'
                          ? 'font-medium text-[#F5F2EA]'
                          : s.group === 'Tứ hóa'
                          ? 'text-sky-300'
                          : 'text-slate-400'
                      }
                    >
                      {s.name}
                    </div>
                  ))
                )}
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-500">
                <span>ĐV {p.majorLimitStartAge}–{p.majorLimitStartAge + 9}</span>
                <span className="text-slate-400">{p.trangSinhStage}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Palace Explanation */}
      <Panel className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            Cung {selected.palaceName} ({selected.branchName})
          </h3>
          <span className="font-mono text-xs tabular-nums text-[#E5C76B]">
            Đại vận: {selected.majorLimitStartAge}–{selected.majorLimitStartAge + 9} tuổi
          </span>
        </div>
        <p className="text-sm text-slate-300">{selected.themeSummary}</p>
        <div className="grid gap-2.5 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {selected.stars.map((s, idx) => (
            <div key={`${s.name}-${idx}`} className="border-t border-[#F5F2EA]/10 pt-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#F5F2EA]">{s.name}</span>
                <span className="text-slate-400">{s.group}</span>
              </div>
              <p className="mt-1 text-slate-400">{s.note}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F2EA]/10 pt-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            {chart.tamPhuongTuChinh.map((tp) => (
              <span key={tp.role}>
                <span className="text-[#E5C76B]">{tp.role}:</span> {tp.branchName} ({tp.mainStars.length ? tp.mainStars.join(', ') : 'Vô chính diệu'})
              </span>
            ))}
          </div>
        </div>
        <p className="border-t border-[#F5F2EA]/10 pt-3 text-[11px] text-slate-500">
          {chart.ruleSource} · {chart.notes.join(' ')}
        </p>
      </Panel>
    </div>
  );
}

export function BatTuScreen({ lang, chart }: { lang: Language; chart: BatTuChart }) {
  const isVi = lang === 'vi';
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={chart.school}
        title={isVi ? 'Bát Tự – Tứ Trụ' : 'Four Pillars (BaZi)'}
        subtitle={`${chart.solarDateLabel} · ${chart.solarTermAtBirth} · Lưu niên ${chart.currentYearPillar.year}: ${chart.currentYearPillar.canChi}`}
        epistemic="SYMBOLIC"
        lang={lang}
      />

      {/* Four Pillars */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {chart.pillars.map((p) => (
          <Panel key={p.key} className="space-y-2 text-center">
            <p className="text-xs text-slate-400">{isVi ? p.labelVi : p.labelEn}</p>
            <p className="text-xs font-medium text-[#E5C76B]">{p.tenGodVi}</p>
            <p className="font-display text-3xl font-semibold text-[#F5F2EA]">{p.canChi}</p>
            <p className="text-xs text-slate-300">
              {p.stemElement} / {p.branchElement} · {p.polarity}
            </p>
            <p className="text-[11px] text-slate-400">Nạp âm: {p.napAm}</p>
            <p className="border-t border-[#F5F2EA]/10 pt-2 text-[11px] text-slate-400">
              Tàng can: {p.hiddenStems.join(' · ')}
            </p>
          </Panel>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Cân bằng Ngũ Hành' : 'Element Balance'}
          </h2>
          <ElementBalanceChart distribution={chart.elementDistribution} />
          <div className="space-y-1 border-t border-[#F5F2EA]/10 pt-3 text-xs text-slate-300">
            <p>Nhật chủ: <strong className="text-[#F5F2EA]">{chart.dayMaster.stemName} ({chart.dayMaster.element})</strong> · Mức {chart.dayMaster.strengthEstimate} ({chart.dayMaster.strengthScore}/100)</p>
            <p>Hành bổ trợ theo quy ước: {chart.dayMaster.favorableElements.join(', ')}</p>
            <p>Hành cần tiết chế: {chart.dayMaster.cautionElements.join(', ')}</p>
          </div>
        </Panel>

        <Panel className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? '8 chặng Đại Vận (10 năm)' : '8 Luck Pillars (10-Year Cycles)'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#D4AF37]/20 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Tuổi</th>
                  <th className="py-2 pr-3">Năm khởi</th>
                  <th className="py-2 pr-3">Can Chi</th>
                  <th className="py-2 pr-3">Ngũ hành</th>
                  <th className="py-2">Thập thần</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5 text-slate-200">
                {chart.luckPillars.map((lp) => (
                  <tr key={lp.index}>
                    <td className="py-2.5 pr-3 font-mono">{lp.startAge}–{lp.endAge}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">{lp.startYear}</td>
                    <td className="py-2.5 pr-3 font-medium text-[#F5F2EA]">{lp.canChi}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{lp.stemElement} / {lp.branchElement}</td>
                    <td className="py-2.5 text-[#E5C76B]">{lp.tenGodVi}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Interactions, Không Vong & Classical Thần Sát */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Hợp – Xung – Hại & Không Vong' : 'Pillar Interactions & Emptiness'}
          </h2>
          <p className="text-xs text-slate-300">
            {isVi ? 'Tuần Không (theo Nhật Trụ):' : 'Emptiness (Day Pillar):'}{' '}
            <strong className="font-mono text-[#E5C76B]">{chart.khongVongBranches.join(' · ')}</strong>
          </p>
          {chart.interactions.length === 0 ? (
            <p className="text-xs text-slate-400">
              {isVi ? 'Bốn trụ ở trạng thái trung hòa, chưa tạo cặp Ngũ Hợp / Lục Xung nổi bật.' : 'Balanced pillars with no strong combine/clash pairs.'}
            </p>
          ) : (
            <div className="divide-y divide-[#F5F2EA]/6 text-xs">
              {chart.interactions.map((item, idx) => (
                <div key={idx} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#F5F2EA]">{item.kind}: {item.pair}</span>
                    <span className={item.nature === 'Hài hòa' ? 'text-emerald-300' : item.nature === 'Chuyển hóa' ? 'text-[#E5C76B]' : 'text-amber-300'}>
                      {item.nature}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-400">{item.note}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Thần Sát cổ điển hiện diện' : 'Classical Auxiliary Stars'}
          </h2>
          {chart.thanSat.length === 0 ? (
            <p className="text-xs text-slate-400">
              {isVi ? 'Chưa gặp Thiên Ất Quý Nhân, Văn Xương, Dịch Mã hay Đào Hoa ngay trong 4 chi nguyên cục.' : 'No highlighted classical auxiliary stars inside the 4 natal branches.'}
            </p>
          ) : (
            <div className="divide-y divide-[#F5F2EA]/6 text-xs">
              {chart.thanSat.map((ts) => (
                <div key={ts.name} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#E5C76B]">{ts.name}</span>
                    <span className="font-mono text-[11px] text-slate-300">{ts.pillarLabels.join(', ')} ({ts.branches.join('/')})</span>
                  </div>
                  <p className="mt-0.5 text-slate-400">{ts.note}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel className="text-xs leading-relaxed text-slate-400">
        {chart.notes.join(' ')} — Nguồn: {chart.ruleSource}.
      </Panel>
    </div>
  );
}

function HexagramBars({ bits, movingIndices = [] }: { bits: string; movingIndices?: number[] }) {
  // Display top line (index 5) down to bottom line (index 0)
  return (
    <div className="mx-auto flex w-28 flex-col gap-2 py-2" aria-label={`Quẻ nhị phân ${bits}`}>
      {[5, 4, 3, 2, 1, 0].map((idx) => {
        const isYang = bits[idx] === '1';
        const isMoving = movingIndices.includes(idx + 1);
        const col = isMoving
          ? 'bg-gradient-to-r from-[#D4AF37] via-[#F8E8B0] to-[#D4AF37] shadow-[0_0_10px_rgba(229,199,107,0.45)]'
          : 'bg-[#F5F2EA]/85';
        return (
          <div
            key={idx}
            style={{ animationDelay: `${idx * 75}ms` }}
            className="animate-divination-line flex items-center gap-2"
          >
            {isYang ? (
              <div className={`h-2 flex-1 rounded-sm ${col}`} />
            ) : (
              <div className="flex flex-1 gap-2">
                <div className={`h-2 flex-1 rounded-sm ${col}`} />
                <div className={`h-2 flex-1 rounded-sm ${col}`} />
              </div>
            )}
            <span className="w-3 text-center font-mono text-[9px] text-[#E5C76B]">
              {isMoving ? '●' : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function KinhDichScreen({
  lang,
  user = null,
  birth = null,
  onOpenSupport,
}: {
  lang: Language;
  user?: UserAccount | null;
  birth?: BirthProfile | null;
  onOpenSupport?: () => void;
}) {
  const isVi = lang === 'vi';
  const [question, setQuestion] = useState('');
  const [castKey, setCastKey] = useState(0);
  const [result, setResult] = useState<IChingCastingResult>(() =>
    interpretIChingLines([7, 8, 7, 9, 8, 7], 'Làm thế nào để giữ nhịp độ phát triển bền vững năm nay?')
  );
  const [browseQuery, setBrowseQuery] = useState('');
  const { enabled: ritualAudioOn, toggle: toggleRitualAudio } = useIChingAudio();

  const handleCast = (e?: React.MouseEvent<HTMLButtonElement>) => {
    const next = castIChingRandom(question || 'Chiêm nghiệm tình huống hiện tại');
    setResult(next);
    setCastKey((k) => k + 1);
    ichingAudio.playQuickCastSequence({
      lines: next.lines,
      primaryElement: next.primaryHexagram.lowerTrigram.element,
      transformedElement: next.transformedHexagram.upperTrigram.element,
      hexagramNumber: next.primaryHexagram.number,
    });
    triggerGoldenBurstFromEvent(e, 'gold', 24);
  };

  const handleReplayGong = () => {
    if (!ritualAudioOn) {
      ichingAudio.setEnabled(true);
    }
    ichingAudio.playHexagramReveal({
      primaryElement: result.primaryHexagram.lowerTrigram.element,
      transformedElement: result.transformedHexagram.upperTrigram.element,
      hasMovingLines: result.movingLineIndices.length > 0,
      hexagramNumber: result.primaryHexagram.number,
    });
  };

  const filteredHex = HEXAGRAMS_64.filter((h) => {
    const q = browseQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(h.number) === q ||
      h.nameVi.toLowerCase().includes(q) ||
      h.nameEn.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Chu Dịch · 64 Quẻ Văn Vương & 384 Hào' : 'I Ching · 64 Canonical Hexagrams'}
        title={isVi ? 'Kinh Dịch' : 'I Ching'}
        subtitle={
          isVi
            ? 'Gieo quẻ bằng 3 đồng xu (CSPRNG) phân tích Quẻ Chủ, Quẻ Hỗ, Quẻ Biến và Hào Động.'
            : 'Cast hexagrams to reflect on Primary, Nuclear, and Transformed patterns.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <DailyHexagramWidget lang={lang} user={user} birth={birth} />

      <Panel className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="iching-q" className="sr-only">Câu hỏi chiêm nghiệm</label>
            <input
              id="iching-q"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={isVi ? 'Nhập câu hỏi hoặc chủ đề bạn muốn chiêm nghiệm…' : 'Enter a question for reflection…'}
              className="min-h-[46px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-4 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCast}
              data-testid="iching-cast-btn"
              className="btn-sheen btn-tactile inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-sm font-semibold text-[#060913] shadow-[0_8px_24px_-8px_rgba(212,175,55,0.5)] whitespace-nowrap cursor-pointer sm:flex-initial"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Gieo quẻ mới' : 'Cast Hexagram'}</span>
            </button>
            <button
              type="button"
              onClick={handleReplayGong}
              data-testid="iching-replay-sound"
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/18 whitespace-nowrap cursor-pointer"
              title={isVi ? 'Nghe đại hồng chung & chuông xoay của quẻ này' : 'Hear the temple gong for this hexagram'}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Chuông quẻ' : 'Gong'}</span>
            </button>
            <button
              type="button"
              onClick={toggleRitualAudio}
              data-testid="iching-sound-toggle"
              aria-pressed={ritualAudioOn}
              aria-label={ritualAudioOn ? (isVi ? 'Tắt âm thanh nghi thức' : 'Mute ritual sound') : isVi ? 'Bật âm thanh nghi thức' : 'Enable ritual sound'}
              className={`inline-flex min-h-[46px] w-[46px] items-center justify-center rounded-xl border transition cursor-pointer ${
                ritualAudioOn
                  ? 'border-[#D4AF37]/45 bg-[#D4AF37]/14 text-[#F8E8B0]'
                  : 'border-[#F5F2EA]/12 bg-[#060913]/75 text-slate-400 hover:text-slate-200'
              }`}
            >
              {ritualAudioOn ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div key={castKey} className="grid gap-5 pt-2 md:grid-cols-3">
          {[
            { label: isVi ? 'Quẻ Chủ' : 'Primary', hex: result.primaryHexagram, showMoving: true },
            { label: isVi ? 'Quẻ Hỗ (nội tại)' : 'Nuclear', hex: result.nuclearHexagram, showMoving: false },
            { label: isVi ? 'Quẻ Biến (chuyển hóa)' : 'Transformed', hex: result.transformedHexagram, showMoving: false },
          ].map((block) => (
            <div key={block.label} className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/80 p-4 text-center">
              <p className="text-xs text-[#E5C76B]">{block.label} · #{block.hex.number}</p>
              <h3 className="mt-1 font-display text-2xl font-semibold text-[#F5F2EA]">
                {block.hex.nameVi}
              </h3>
              <p className="text-xs text-slate-400">
                {block.hex.upperTrigram.symbol} {block.hex.upperTrigram.nameVi} / {block.hex.lowerTrigram.symbol} {block.hex.lowerTrigram.nameVi}
              </p>
              <div className="my-3">
                <HexagramBars
                  bits={block.hex.bits}
                  movingIndices={block.showMoving ? result.movingLineIndices : []}
                />
              </div>
              <p className="text-xs text-slate-300">{block.hex.theme}</p>
              <p className="mt-2 text-xs text-slate-400">{block.hex.advice}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 border-t border-[#F5F2EA]/10 pt-3 text-xs">
          <p className="text-slate-300">
            <strong className="text-[#E5C76B]">{result.elementDynamic.relation}</strong> — {result.elementDynamic.note}
          </p>
          <p className="text-slate-400">
            {isVi ? `Cân bằng 6 hào: ${result.yangCount} Dương / ${result.yinCount} Âm · ` : `Balance: ${result.yangCount} Yang / ${result.yinCount} Yin · `}
            {result.reflectionNote} — <span className="text-slate-500">{result.method}</span>
          </p>
        </div>
      </Panel>

      <Panel className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Thư viện đủ 64 quẻ Kinh Dịch' : '64 Hexagrams Library'}
          </h2>
          <input
            type="search"
            value={browseQuery}
            onChange={(e) => setBrowseQuery(e.target.value)}
            placeholder={isVi ? 'Tìm theo số hoặc tên quẻ…' : 'Search number or name…'}
            aria-label="Tìm quẻ Kinh Dịch"
            className="min-h-[40px] rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-xs text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
        <div className="grid max-h-[340px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {filteredHex.map((h) => (
            <button
              key={h.number}
              type="button"
              onClick={() => {
                const lines = `${h.lower}${h.upper}`.split('').map((b) => (b === '1' ? 7 : 8) as LineValue);
                const next = interpretIChingLines(lines, question || `Tìm hiểu quẻ ${h.nameVi}`, 'Tra cứu thư viện 64 quẻ');
                setResult(next);
                ichingAudio.playLibrarySelect(next.primaryHexagram.lowerTrigram.element, next.primaryHexagram.number);
              }}
              className="rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/60 p-3 text-left transition hover:border-[#D4AF37]/40 cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[#E5C76B]">#{h.number}</span>
                <span className="text-slate-500">{h.nameEn}</span>
              </div>
              <p className="mt-1 text-sm font-medium text-[#F5F2EA]">{h.nameVi}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{h.theme}</p>
            </button>
          ))}
        </div>
      </Panel>

      <p className="text-[11px] leading-relaxed text-slate-400">
        {isVi
          ? 'Lưu ý tuân thủ pháp luật Việt Nam: Kinh Dịch và âm thanh chuông xoay chỉ phục vụ tham khảo văn hóa truyền thống, tự chiêm nghiệm và thư giãn cá nhân — không mang ý nghĩa linh ứng, không dự báo chắc chắn tương lai và không thay thế tư vấn chuyên môn.'
          : 'Notice: I Ching reflections and chime audio are strictly for cultural reference, self-reflection, and calm focus — not fortune-telling or professional advice.'}
      </p>

      <PhysiognomyGratitudeCard
        id="iching-gratitude-card"
        lang={lang}
        onOpenFullModal={onOpenSupport}
        memo="UNG HO KINH DICH AI"
        headingVi="Đồng hành duy trì kho tri thức 64 quẻ Kinh Dịch mở"
        headingEn="Help keep the 64-Hexagram Library open & ad-free"
        bodyVi="Thư viện đủ 64 quẻ và hệ thống âm thanh chuông xoay luôn miễn phí, không quảng cáo và không khóa tính năng. Đóng góp tự nguyện của bạn giúp duy trì máy chủ và cải tiến thuật toán."
        bodyEn="The 64-hexagram library and synthesized gong audio remain free and ad-free. Voluntary contributions help cover hosting and ongoing improvements."
        ariaLabelVi="Ủng hộ tự nguyện duy trì mục Kinh Dịch"
        ariaLabelEn="Voluntary support for I Ching module"
      />
    </div>
  );
}

export function NumerologyScreen({
  lang,
  numerology,
  batTrach,
}: {
  lang: Language;
  numerology: NumerologyReport;
  batTrach: BatTrachReport;
}) {
  const isVi = lang === 'vi';
  // Classic 3x3 Pythagorean birth chart layout: 3-6-9 / 2-5-8 / 1-4-7
  const gridRows = [
    [3, 6, 9],
    [2, 5, 8],
    [1, 4, 7],
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={`${numerology.school} · ${batTrach.school}`}
        title={isVi ? 'Thần số học & Phong thủy Bát Trạch' : 'Numerology & Feng Shui'}
        subtitle={
          isVi
            ? 'Mọi con số đều kèm công thức tính minh bạch và định hướng tổ chức không gian sống tích cực.'
            : 'Transparent numerology formulas paired with Bát Trạch spatial orientation.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {[
          { label: isVi ? 'Số chủ đạo' : 'Life Path', value: numerology.lifePath, note: numerology.meanings.lifePath.title },
          { label: isVi ? 'Ngày sinh' : 'Birthday', value: numerology.birthdayNumber, note: isVi ? 'Năng lực bẩm sinh' : 'Innate style' },
          { label: isVi ? 'Biểu đạt (Tên)' : 'Expression', value: numerology.expressionNumber, note: numerology.meanings.expression.title },
          { label: isVi ? 'Linh hồn' : 'Soul Urge', value: numerology.soulUrgeNumber, note: numerology.meanings.soulUrge.title },
          { label: isVi ? 'Trưởng thành' : 'Maturity', value: numerology.maturityNumber, note: numerology.meanings.maturity?.title ?? (isVi ? 'Đích hội tụ' : 'Synthesis') },
          { label: isVi ? 'Năm cá nhân' : 'Personal Year', value: numerology.personalYear, note: `${isVi ? 'Tháng' : 'M'} ${numerology.personalMonth} · ${isVi ? 'Ngày' : 'D'} ${numerology.personalDay}` },
        ].map((item) => (
          <Panel key={item.label} className="space-y-1 text-center">
            <p className="text-xs text-slate-400">{item.label}</p>
            <p className="font-display text-4xl font-semibold tabular-nums text-[#E5C76B]">{item.value}</p>
            <p className="text-[11px] text-slate-300">{item.note}</p>
          </Panel>
        ))}
      </div>

      {/* 4 Classical Pinnacles & Challenges + Karmic Debt */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? '4 Đỉnh Cao Cuộc Đời & Thách Thức' : '4 Life Pinnacles & Challenges'}
          </h2>
          <span className="font-mono text-xs text-slate-400">
            {isVi ? `Cân bằng: ${numerology.balanceNumber || '—'}` : `Balance: ${numerology.balanceNumber || '—'}`}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {numerology.pinnacles.map((pin) => (
            <div key={pin.index} className="rounded-xl border border-[#D4AF37]/18 bg-[#060913]/65 p-3.5 text-center">
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                {isVi ? `Chặng ${pin.index}` : `Stage ${pin.index}`} · {pin.ageRange}
              </p>
              <p className="mt-1 font-display text-3xl font-semibold text-[#E5C76B]">{pin.number}</p>
              <p className="text-xs text-slate-300">
                {isVi ? `Bài học thử thách: ${pin.challenge}` : `Challenge: ${pin.challenge}`}
              </p>
            </div>
          ))}
        </div>
        {numerology.karmicDebts.length > 0 && (
          <div className="border-t border-[#F5F2EA]/8 pt-3 text-xs text-amber-200/90">
            <strong>{isVi ? 'Chỉ số Nợ Nghiệp (tổng chưa rút gọn): ' : 'Karmic Debt indicators: '}</strong>
            {numerology.karmicDebts.join(' · ')}
          </div>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Biểu đồ ngày sinh 3×3' : '3×3 Birth Chart Grid'}
          </h2>
          <div className="mx-auto grid max-w-xs grid-cols-3 gap-2">
            {gridRows.flat().map((digit) => {
              const count = numerology.birthChartCounts[digit];
              return (
                <div
                  key={digit}
                  className={`flex aspect-square flex-col items-center justify-center rounded-xl border font-mono ${
                    count > 0
                      ? 'border-[#D4AF37]/45 bg-[#141D35] text-[#F5F2EA]'
                      : 'border-[#F5F2EA]/10 bg-[#060913]/60 text-slate-600'
                  }`}
                >
                  <span className="text-lg font-semibold">
                    {count > 0 ? String(digit).repeat(count) : '—'}
                  </span>
                  <span className="text-[10px] text-slate-500">Ô {digit}</span>
                </div>
              );
            })}
          </div>
          <div className="space-y-1 text-xs text-slate-300">
            <p>Trục hiện diện: {numerology.presentArrows.length ? numerology.presentArrows.join(', ') : 'Chưa tạo thành trục trọn vẹn 3 số.'}</p>
            <p>Số khuyết: {numerology.missingDigits.join(', ') || 'Đủ 9 chữ số'}</p>
            <div className="pt-2 text-[11px] text-slate-500">
              {numerology.formulaNotes.map((n, i) => <div key={i}>{n}</div>)}
            </div>
          </div>
        </Panel>

        <Panel className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? `Phong thủy Bát Trạch · Quái số ${batTrach.quaiSo}` : `Feng Shui · Kua ${batTrach.quaiSo}`}
          </h2>
          <p className="text-sm text-[#E5C76B]">{batTrach.quaiName} · {batTrach.group}</p>
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="space-y-2">
              <p className="font-semibold text-emerald-300">{isVi ? '4 Hướng ưu tiên (Cát)' : 'Favorable'}</p>
              {batTrach.favorableDirections.map((d) => (
                <div key={d.direction} className="border-b border-[#F5F2EA]/5 pb-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium text-[#F5F2EA]">{d.direction}</span>
                    <span className="text-[#E5C76B]">{d.star}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">{d.note}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-amber-300">{isVi ? '4 Hướng lưu ý sắp xếp' : 'Caution'}</p>
              {batTrach.cautionDirections.map((d) => (
                <div key={d.direction} className="border-b border-[#F5F2EA]/5 pb-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-200">{d.direction}</span>
                    <span className="text-slate-400">{d.star}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">{d.note}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="border-t border-[#F5F2EA]/10 pt-3 text-xs text-slate-400">
            {batTrach.spatialPrinciples.join(' ')}
          </p>
        </Panel>
      </div>
    </div>
  );
}
