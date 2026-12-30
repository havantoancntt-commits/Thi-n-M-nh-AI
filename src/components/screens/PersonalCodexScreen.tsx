import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Printer,
  ScrollText,
} from 'lucide-react';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NatalChart } from '../../lib/calculations/astrology';
import type { NumerologyReport } from '../../lib/calculations/numerology';
import {
  buildPersonalCodex,
  formatCodexMarkdown,
} from '../../lib/calculations/personalCodex';
import { formatNum } from '../../lib/i18n';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  Language,
  PredictionRecord,
  ScreenId,
} from '../../lib/types';
import { EpistemicText, Panel, SectionHeader } from '../ui/Primitives';

type CodexViewTab = 'charter' | 'evolution';

export function PersonalCodexScreen({
  lang,
  birth,
  batTu,
  tuVi,
  natal,
  numerology,
  bigFive,
  behavior,
  predictions,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<CodexViewTab>('charter');
  const [copied, setCopied] = useState(false);

  const codex = useMemo(
    () =>
      buildPersonalCodex({
        birth,
        batTu,
        tuVi,
        natal,
        numerology,
        bigFive,
        behavior,
        predictions,
      }),
    [birth, batTu, tuVi, natal, numerology, bigFive, behavior, predictions]
  );

  const handleCopyMarkdown = async () => {
    const md = formatCodexMarkdown(codex, lang);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Fallback: ignore if clipboard blocked
    }
  };

  const handleDownloadMarkdown = () => {
    const md = formatCodexMarkdown(codex, lang);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hien-phap-ca-nhan-${codex.version}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={
          isVi
            ? `Văn kiện chiến lược cá nhân · Ấn bản ${codex.version}`
            : `Personal Strategic Charter · Edition ${codex.version}`
        }
        title={isVi ? 'Hiến Pháp Cá Nhân Sống' : 'Living Personal Codex'}
        subtitle={
          isVi
            ? 'Chưng cất từ toàn bộ lá số Đông – Tây, tâm lý học Big Five, hành vi và kết quả xác minh thực tế trong Sổ cái thành 5 điều luật bất biến để dẫn dắt quyết định.'
            : 'Synthesizes East–West charts, Big Five psychology, behavior profile, and verified ledger outcomes into five living strategic laws.'
        }
        epistemic={codex.verifiedCount > 0 ? 'PROBABILISTIC' : 'SYMBOLIC'}
        lang={lang}
        action={
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#0A1020] px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{isVi ? 'Đã sao chép' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>{isVi ? 'Sao chép' : 'Copy'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#0A1020] px-4 text-xs font-medium text-[#F5F2EA] transition hover:border-[#D4AF37]/55 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Tải .md' : 'Export .md'}</span>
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

      {/* Sovereign Dossier Header */}
      <Panel className="border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] via-[#0B1225] to-[#060913]">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E5C76B]">
              <ScrollText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isVi ? codex.editionVi : codex.editionEn}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-slate-300">{codex.version}</span>
            </div>
            <h2 className="font-display text-3xl font-semibold text-[#F5F2EA] sm:text-4xl text-balance">
              {codex.ownerName}
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-slate-400">
              {isVi
                ? `Đồng bộ ${codex.completedLayers}/${codex.totalLayers} tầng dữ liệu thật · ${codex.verifiedCount} dự báo đã xác minh · Brier Score: ${formatNum(codex.brierScore, 3)}`
                : `${codex.completedLayers}/${codex.totalLayers} live data layers synced · ${codex.verifiedCount} verified forecasts · Brier Score: ${formatNum(codex.brierScore, 3)}`}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={isVi ? 'Chế độ xem Hiến Pháp' : 'Codex view mode'}
            className="no-print flex w-fit items-center gap-1 rounded-xl border border-[#D4AF37]/20 bg-[#060913]/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'charter'}
              onClick={() => setTab('charter')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'charter'
                  ? 'bg-[#D4AF37]/18 text-[#F8E8B0]'
                  : 'text-slate-400 hover:text-[#F5F2EA]'
              }`}
            >
              {isVi ? '5 Điều luật' : 'Five Laws'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'evolution'}
              onClick={() => setTab('evolution')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'evolution'
                  ? 'bg-[#D4AF37]/18 text-[#F8E8B0]'
                  : 'text-slate-400 hover:text-[#F5F2EA]'
              }`}
            >
              {isVi ? 'Lộ trình nâng cấp' : 'Version History'}
            </button>
          </div>
        </div>

        {codex.missingLinks.length > 0 && (
          <div className="no-print mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#F5F2EA]/10 pt-4 text-xs">
            <span className="text-slate-400">
              {isVi ? 'Mở khóa độ sâu tiếp theo:' : 'Deepen this Codex:'}
            </span>
            {codex.missingLinks.map((m, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onNavigate(m.screen)}
                className="inline-flex min-h-[34px] items-center gap-1 font-medium text-[#E5C76B] transition hover:text-[#F8E8B0] hover:underline whitespace-nowrap cursor-pointer"
              >
                <span>{isVi ? m.labelVi : m.labelEn}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </Panel>

      {tab === 'charter' ? (
        <div className="space-y-5">
          {codex.laws.map((law) => (
            <Panel key={law.roman} className="space-y-5 p-6 sm:p-8">
              <div className="flex flex-col gap-3 border-b border-[#F5F2EA]/8 pb-4 sm:flex-row sm:items-baseline sm:justify-between">
                <div className="flex items-baseline gap-4">
                  <span className="font-display text-3xl font-semibold tabular-nums text-[#D4AF37]/90 sm:text-4xl">
                    {law.roman}.
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{isVi ? law.eyebrowVi : law.eyebrowEn}</span>
                      <span aria-hidden="true">·</span>
                      <EpistemicText kind={law.epistemic} lang={lang} />
                    </div>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-[#F5F2EA]">
                      {isVi ? law.titleVi : law.titleEn}
                    </h3>
                  </div>
                </div>
              </div>

              <p className="max-w-3xl font-display text-lg leading-relaxed text-[#F8E8B0]/95 sm:text-xl">
                “{isVi ? law.principleVi : law.principleEn}”
              </p>

              <div className="grid gap-6 pt-1 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-7">
                  <p className="text-xs font-medium text-slate-400">
                    {isVi ? 'Căn cứ đối chiếu' : 'Cross-system basis'}
                  </p>
                  <ul className="space-y-2 text-sm leading-relaxed text-slate-200">
                    {(isVi ? law.evidenceVi : law.evidenceEn).map((line, i) => (
                      <li key={i} className="flex items-baseline gap-2.5">
                        <span aria-hidden="true" className="text-[#D4AF37]">—</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 border-t border-[#F5F2EA]/10 pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                  <p className="text-xs font-medium text-[#E5C76B]">
                    {isVi ? 'Chỉ dẫn thực thi' : 'Execution directive'}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-200">
                    {isVi ? law.directiveVi : law.directiveEn}
                  </p>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel className="divide-y divide-[#F5F2EA]/8 p-2 sm:p-4">
          {codex.milestones.map((ms) => (
            <div
              key={ms.id}
              className="flex flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3.5">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    ms.unlocked
                      ? 'bg-[#D4AF37]/15 text-[#E5C76B]'
                      : 'bg-[#F5F2EA]/5 text-slate-500'
                  }`}
                >
                  {ms.unlocked ? (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[#E5C76B]">
                      {ms.versionLabel}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className={ms.unlocked ? 'text-emerald-300' : 'text-slate-500'}>
                      {ms.unlocked
                        ? isVi ? 'Đã mở khóa' : 'Unlocked'
                        : isVi ? 'Chưa đạt' : 'Locked'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F5F2EA]">
                    {isVi ? ms.titleVi : ms.titleEn}
                  </h3>
                  <p className="max-w-xl text-xs leading-relaxed text-slate-400">
                    {isVi ? ms.descVi : ms.descEn}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(ms.targetScreen)}
                className="min-h-[40px] w-fit rounded-xl border border-[#D4AF37]/30 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isVi ? ms.actionLabelVi : ms.actionLabelEn}
              </button>
            </div>
          ))}
        </Panel>
      )}

      {/* Strategic Action Footer */}
      <div className="no-print flex flex-col gap-3 border-t border-[#D4AF37]/15 pt-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl leading-relaxed">
          {isVi
            ? 'Văn kiện tuân thủ Nghị định 13/2023 & 147/2024: toàn bộ nội dung phục vụ tự quán chiếu chiến lược và văn hóa, không khẳng định chắc chắn tương lai.'
            : 'Cultural & strategic self-reflection charter; does not claim deterministic future certainty.'}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('decade-map')}
            className="inline-flex min-h-[38px] items-center gap-1.5 font-medium text-[#E5C76B] hover:underline whitespace-nowrap cursor-pointer"
          >
            <span>{isVi ? 'Bản đồ 10 năm' : '10-Year Map'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bias-court')}
            className="inline-flex min-h-[38px] items-center gap-1.5 font-medium text-[#E5C76B] hover:underline whitespace-nowrap cursor-pointer"
          >
            <span>{isVi ? 'Tòa án Thiên kiến' : 'Bias Court'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
