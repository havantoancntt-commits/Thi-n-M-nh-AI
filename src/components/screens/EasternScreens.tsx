import React from 'react';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { BatTrachReport, NumerologyReport } from '../../lib/calculations/numerology';
import type { BirthProfile, Language, UserAccount } from '../../lib/types';
import { ElementBalanceChart } from '../charts/CosmicCharts';
import { Panel, SectionHeader } from '../ui/Primitives';
import { TuViMasterView } from './TuViMasterView';
import { KinhDichMasterView } from './KinhDichMasterView';

export function TuViScreen({
  lang,
  chart,
  birth = null,
}: {
  lang: Language;
  chart: TuViChart;
  birth?: BirthProfile | null;
}) {
  return <TuViMasterView lang={lang} chart={chart} birth={birth} />;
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
  return (
    <KinhDichMasterView
      lang={lang}
      user={user}
      birth={birth}
      onOpenSupport={onOpenSupport}
    />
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
