import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  BIG_FIVE_ITEMS,
  BIG_FIVE_TRAIT_META,
  getTraitInsight,
  getUnansweredIndices,
  isFlatUniformBigFive,
  scoreBigFiveAnswers,
} from '../../lib/calculations/bigFive';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  Language,
  ScreenId,
  UserAccount,
  UserConsent,
} from '../../lib/types';
import { NatalWheelSVG } from '../charts/CosmicCharts';
import { Panel, SectionHeader } from '../ui/Primitives';
import { SynastryStudioPanel } from '../ui/SynastryStudioPanel';

export function AstrologyScreen({ lang, chart }: { lang: Language; chart: NatalChart }) {
  const isVi = lang === 'vi';
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={`${chart.zodiacSystem} · ${chart.houseSystem}`}
        title={isVi ? 'Chiêm tinh học phương Tây' : 'Western Astrology'}
        subtitle={`Sun ${chart.sunSign.nameVi} · Moon ${chart.moonSign.nameVi} · ASC ${chart.ascendant.sign.nameVi} (${chart.ascendant.degreeInSign}°) · MC ${chart.midheaven.sign.nameVi}`}
        epistemic="SYMBOLIC"
        lang={lang}
      />

      {/* Precision Highlight Strip: Chart Ruler, Lunar Phase, Nodes, Modality */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#E5C76B]">
            {isVi ? 'Hành tinh Chủ Mệnh' : 'Chart Ruler'}
          </p>
          <p className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {chart.chartRuler.symbol} {isVi ? chart.chartRuler.nameVi : chart.chartRuler.nameEn}
            {chart.chartRuler.isRetrograde ? ' Rx' : ''}
          </p>
          <p className="text-xs text-slate-400">
            {chart.chartRuler.sign.symbol} {isVi ? chart.chartRuler.sign.nameVi : chart.chartRuler.sign.nameEn} · H{chart.chartRuler.house}
          </p>
        </Panel>

        <Panel className="space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#E5C76B]">
            {isVi ? 'Pha Trăng lúc sinh' : 'Birth Lunar Phase'}
          </p>
          <p className="font-display text-xl font-semibold text-[#F5F2EA]">
            {isVi ? chart.lunarPhase.phaseVi : chart.lunarPhase.phaseEn}
          </p>
          <p className="text-xs text-slate-400">
            {chart.lunarPhase.illuminationPct}% · {chart.lunarPhase.archetypeVi}
          </p>
        </Panel>

        <Panel className="space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#E5C76B]">
            {isVi ? 'Bắc / Nam Giao (Nodes)' : 'Lunar Nodes'}
          </p>
          <p className="text-sm font-medium text-[#F5F2EA]">
            ☊ {chart.northNode.sign.nameVi} ({chart.northNode.degreeInSign}° · H{chart.northNode.house})
          </p>
          <p className="text-xs text-slate-400">
            ☋ {chart.southNode.sign.nameVi} ({chart.southNode.degreeInSign}° · H{chart.southNode.house})
          </p>
        </Panel>

        <Panel className="space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#E5C76B]">
            {isVi ? 'Phẩm chất (Modalities)' : 'Modalities'}
          </p>
          <div className="flex items-center justify-between pt-1 font-mono text-xs tabular-nums text-slate-200">
            <span>{isVi ? 'Tiên phong' : 'Cardinal'}: <strong>{chart.modalityBalance.Cardinal}</strong></span>
            <span>{isVi ? 'Kiên định' : 'Fixed'}: <strong>{chart.modalityBalance.Fixed}</strong></span>
            <span>{isVi ? 'Linh hoạt' : 'Mutable'}: <strong>{chart.modalityBalance.Mutable}</strong></span>
          </div>
          <p className="text-[11px] text-slate-400">
            {isVi ? 'Lửa' : 'Fire'} {chart.elementBalance.Fire} · {isVi ? 'Đất' : 'Earth'} {chart.elementBalance.Earth} · {isVi ? 'Khí' : 'Air'} {chart.elementBalance.Air} · {isVi ? 'Nước' : 'Water'} {chart.elementBalance.Water}
          </p>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-5">
          <NatalWheelSVG chart={natalOrChart(chart)} />
          <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
            {chart.ephemerisNote}
          </p>
        </Panel>

        <Panel className="xl:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Vị trí 10 thiên thể & trạng thái nghịch hành (Rx)' : 'Planetary Positions & Retrogrades'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#D4AF37]/20 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Thiên thể</th>
                  <th className="py-2 pr-3">Cung hoàng đạo</th>
                  <th className="py-2 pr-3">Độ</th>
                  <th className="py-2 pr-3">Nhà</th>
                  <th className="py-2">Chủ đề biểu tượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5 text-slate-200">
                {chart.planets.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#F5F2EA] whitespace-nowrap">
                      {p.symbol} {isVi ? p.nameVi : p.nameEn}
                      {p.isRetrograde && (
                        <span className="ml-1.5 font-mono text-[10px] font-semibold text-amber-300">Rx</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-[#E5C76B] whitespace-nowrap">
                      {p.sign.symbol} {isVi ? p.sign.nameVi : p.sign.nameEn}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{p.degreeInSign}°</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">H{p.house}</td>
                    <td className="py-2.5 text-slate-400">{p.meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Các góc chiếu chính (Aspects)' : 'Major Aspects'}
          </h2>
          <div className="divide-y divide-[#F5F2EA]/5 text-xs">
            {chart.aspects.map((a, idx) => (
              <div key={idx} className="flex items-center justify-between py-2">
                <span className="text-[#F5F2EA]">{a.planetA} — {a.planetB}</span>
                <span className="font-mono text-slate-400">
                  {a.typeVi} ({a.actualAngle}°, sai lệch {a.orb}°)
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Quá cảnh hiện tại (Transits)' : 'Current Transits'}
          </h2>
          <div className="divide-y divide-[#F5F2EA]/5 text-xs">
            {chart.transitsNow.map((t) => (
              <div key={t.planet} className="py-2">
                <span className="font-medium text-[#E5C76B]">
                  {t.planet}
                  {t.isRetrograde ? ' (Rx)' : ''}
                </span>
                <span className="text-slate-400"> · {t.note}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-[#F5F2EA]/10 pt-3 text-xs leading-relaxed text-slate-400">
            <strong className="text-slate-200">{isVi ? 'Module 07 — Nhân tướng học (Quy chuẩn đạo đức): ' : 'Physiognomy Policy: '}</strong>
            {isVi
              ? 'Chỉ xem là nội dung văn hóa và tự chiêm nghiệm về biểu cảm/giao tiếp quan sát được. Nền tảng không suy diễn đạo đức, tài vận, sức khỏe hay số phận từ đường nét khuôn mặt.'
              : 'Restricted strictly to cultural reflection on observable expressions; never infers morality, health, wealth, or fate from facial features.'}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function natalOrChart(c: NatalChart): NatalChart {
  return c;
}

const BF_DRAFT_KEY = 'tm_bigfive_draft_v1';

function readBigFiveDraft(): (number | null)[] {
  try {
    const raw = window.localStorage.getItem(BF_DRAFT_KEY);
    if (!raw) return BIG_FIVE_ITEMS.map(() => null);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== BIG_FIVE_ITEMS.length) {
      return BIG_FIVE_ITEMS.map(() => null);
    }
    return parsed.map((v) =>
      typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null
    );
  } catch {
    return BIG_FIVE_ITEMS.map(() => null);
  }
}

function saveBigFiveDraft(answers: (number | null)[]): void {
  try {
    window.localStorage.setItem(BF_DRAFT_KEY, JSON.stringify(answers));
  } catch {
    // ignore quota errors
  }
}

export function PsychologyScreen({
  lang,
  user,
  bigFive,
  behavior,
  onSaveBigFive,
  onSaveBehavior,
  onConsentUpdate,
  onNavigate,
}: {
  lang: Language;
  user?: UserAccount | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  onSaveBigFive: (s: BigFiveScores) => Promise<void>;
  onSaveBehavior: (b: BehaviorProfile) => Promise<void>;
  onConsentUpdate?: (consent: Omit<UserConsent, 'updatedAt'>) => Promise<void>;
  onNavigate?: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const resultRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    typeof window !== 'undefined' ? readBigFiveDraft() : BIG_FIVE_ITEMS.map(() => null)
  );
  const [missingSet, setMissingSet] = useState<Set<number>>(new Set());
  const [savingBF, setSavingBF] = useState(false);
  const [bfFeedback, setBfFeedback] = useState<{
    tone: 'success' | 'error' | 'warning';
    message: string;
    needsConsent?: boolean;
  } | null>(null);
  const [consentingAndSaving, setConsentingAndSaving] = useState(false);

  const [behForm, setBehForm] = useState<BehaviorProfile>(
    behavior ?? {
      decisionStyle: 'balanced',
      financialHabit: 'balanced',
      disciplineScore: 7,
      resilienceScore: 7,
      primarySkills: ['Phân tích', 'Giao tiếp'],
      socialBoundaryStyle: 'selective',
      updatedAt: new Date().toISOString(),
    }
  );
  const [skillsText, setSkillsText] = useState(behForm.primarySkills.join(', '));
  const [savingBeh, setSavingBeh] = useState(false);
  const [behFeedback, setBehFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    saveBigFiveDraft(answers);
  }, [answers]);

  useEffect(() => {
    if (behavior) {
      setBehForm(behavior);
      setSkillsText(behavior.primarySkills.join(', '));
    }
  }, [behavior]);

  const answeredCount = useMemo(
    () => answers.filter((v) => typeof v === 'number' && v >= 1 && v <= 5).length,
    [answers]
  );
  const progressPct = Math.round((answeredCount / BIG_FIVE_ITEMS.length) * 100);
  const needsAssessmentConsent = Boolean(user && !user.consent.storeAssessmentData);

  const executeSaveBigFive = async () => {
    const missing = getUnansweredIndices(answers);
    if (missing.length > 0) {
      setMissingSet(new Set(missing));
      setBfFeedback({
        tone: 'error',
        message: isVi
          ? `Bạn còn ${missing.length} câu chưa trả lời (đã đánh dấu viền đỏ). Vui lòng chọn mức 1–5 cho tất cả 15 câu.`
          : `${missing.length} items remaining (highlighted). Please answer all 15 statements.`,
      });
      const firstEl = itemRefs.current[missing[0]];
      if (firstEl) {
        firstEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setMissingSet(new Set());
    const { scores, isStraightLined } = scoreBigFiveAnswers(answers);
    await onSaveBigFive(scores);
    try {
      window.localStorage.removeItem(BF_DRAFT_KEY);
    } catch {
      // ignore storage errors
    }

    setBfFeedback({
      tone: isStraightLined ? 'warning' : 'success',
      message: isStraightLined
        ? isVi
          ? 'Đã lưu kết quả. Lưu ý: bạn chọn cùng một mức điểm cho cả 15 câu nên biểu đồ phẳng — hãy trả lời sát thực tế hơn để insight chính xác.'
          : 'Saved. Note: identical answers across all 15 items yield flat scores — vary responses for sharper insights.'
        : isVi
        ? 'Đã tính & lưu hồ sơ Big Five thành công. Kết quả đã được đồng bộ vào Hội đồng 7 AI & Bản mệnh 12 mục.'
        : 'Big Five profile scored & saved. Synced with your 7-Agent Council & Synthesis.',
    });
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  const handleSubmitBF = async () => {
    setSavingBF(true);
    setBfFeedback(null);
    try {
      await executeSaveBigFive();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isConsentErr = /CONSENT_REQUIRED|Nghị định 13|consent|đồng ý xử lý/i.test(msg);
      setBfFeedback({
        tone: 'error',
        needsConsent: isConsentErr,
        message:
          msg ||
          (isVi
            ? 'Không thể lưu điểm Big Five. Vui lòng kiểm tra kết nối mạng và thử lại.'
            : 'Could not save Big Five scores. Please check your connection and try again.'),
      });
    } finally {
      setSavingBF(false);
    }
  };

  const handleEnableConsentAndSave = async () => {
    if (!user || !onConsentUpdate) return;
    setConsentingAndSaving(true);
    setBfFeedback(null);
    try {
      await onConsentUpdate({
        storeBirthData: user.consent.storeBirthData,
        storeAssessmentData: true,
        personalIntelligenceMemory: user.consent.personalIntelligenceMemory,
        aiCouncilProcessing: user.consent.aiCouncilProcessing,
      });
      await executeSaveBigFive();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setBfFeedback({
        tone: 'error',
        needsConsent: true,
        message:
          msg ||
          (isVi
            ? 'Chưa thể cập nhật đồng ý dữ liệu. Vui lòng thử trong Cài đặt & Riêng tư.'
            : 'Could not update consent. Please try inside Settings & Privacy.'),
      });
    } finally {
      setConsentingAndSaving(false);
    }
  };

  const handleResetBF = () => {
    setAnswers(BIG_FIVE_ITEMS.map(() => null));
    setMissingSet(new Set());
    setBfFeedback(null);
    try {
      window.localStorage.removeItem(BF_DRAFT_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleSubmitBehavior = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBeh(true);
    setBehFeedback(null);
    try {
      const clampedDiscipline = Math.max(1, Math.min(10, Math.round(behForm.disciplineScore || 5)));
      const clampedResilience = Math.max(1, Math.min(10, Math.round(behForm.resilienceScore || 5)));
      await onSaveBehavior({
        ...behForm,
        disciplineScore: clampedDiscipline,
        resilienceScore: clampedResilience,
        primarySkills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        updatedAt: new Date().toISOString(),
      });
      setBehFeedback({
        tone: 'success',
        message: isVi ? 'Đã lưu hồ sơ hành vi & năng lực thành công.' : 'Saved behavior & capability profile.',
      });
    } catch (err) {
      setBehFeedback({
        tone: 'error',
        message:
          err instanceof Error && err.message
            ? err.message
            : isVi
            ? 'Không thể lưu hồ sơ hành vi. Vui lòng kiểm tra quyền riêng tư hoặc kết nối mạng.'
            : 'Could not save behavior profile.',
      });
    } finally {
      setSavingBeh(false);
    }
  };

  const flatWarning = bigFive ? isFlatUniformBigFive(bigFive) : false;

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Modules 08 · 09 · 10 · 11"
        title={isVi ? 'Phân tích tâm lý, hành vi & năng lực' : 'Psychology, Behavior & Capabilities'}
        subtitle={
          isVi
            ? 'Bảng sàng lọc Big Five (mini-15 tự báo cáo) chỉ phục vụ tự nhận thức, không thay thế đánh giá tâm lý lâm sàng.'
            : 'Self-reported mini-15 Big Five screening for self-awareness; not a clinical assessment.'
        }
        epistemic="HYPOTHESIS"
        lang={lang}
      />

      {bigFive && (
        <div ref={resultRef}>
          <Panel className="space-y-4 border-[#D4AF37]/30 bg-gradient-to-br from-[#0E162B] via-[#0A1020] to-[#060913]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Hồ sơ Big Five hiện tại' : 'Current Big Five Profile'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {isVi ? `Cập nhật lúc ${new Date(bigFive.completedAt).toLocaleString('vi-VN')} · ${bigFive.itemCount} câu hỏi` : `Updated ${new Date(bigFive.completedAt).toLocaleString('en-US')} · ${bigFive.itemCount} items`}
                </p>
              </div>
              {flatWarning && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-200">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {isVi ? 'Điểm đang phẳng — nên làm lại sát thực tế' : 'Flat scores — consider retaking honestly'}
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {BIG_FIVE_TRAIT_META.map((meta) => {
                const value = bigFive[meta.key];
                const insight = getTraitInsight(meta.key, value);
                return (
                  <div
                    key={meta.key}
                    className="space-y-2 rounded-2xl border border-[#F5F2EA]/8 bg-[#060913]/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-200">
                        {isVi ? `${meta.labelVi} (${meta.code})` : `${meta.labelEn} (${meta.code})`}
                      </span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#E5C76B]">
                        {value}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800/90">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${value}%`, backgroundColor: meta.barColor }}
                      />
                    </div>
                    <p className="text-[11px] font-medium text-slate-300">
                      {isVi ? insight.levelVi : insight.levelEn}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      {isVi ? insight.noteVi : insight.noteEn}
                    </p>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Khảo sát sàng lọc 15 câu' : '15-Item Big Five Screening'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {isVi
                  ? '1 = Hoàn toàn không đúng · 3 = Trung lập · 5 = Rất đúng với tôi'
                  : '1 = Strongly Disagree · 3 = Neutral · 5 = Strongly Agree'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                data-testid="bigfive-progress"
                className="font-mono text-xs font-semibold tabular-nums text-[#E5C76B]"
              >
                {answeredCount}/{BIG_FIVE_ITEMS.length}
              </span>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetBF}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F5F2EA]/12 px-2.5 text-[11px] text-slate-300 transition hover:bg-[#F5F2EA]/5 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>{isVi ? 'Làm lại' : 'Reset'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F5F2EA]/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Questions */}
          <div className="max-h-[460px] space-y-3 overflow-y-auto pr-2">
            {BIG_FIVE_ITEMS.map((item, idx) => {
              const isMissing = missingSet.has(idx);
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  className={`rounded-xl border p-3 transition ${
                    isMissing
                      ? 'border-rose-400/60 bg-rose-950/20'
                      : 'border-[#F5F2EA]/6 bg-[#060913]/45'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs leading-relaxed text-slate-200">
                      <span className="font-mono text-[#E5C76B]">{idx + 1}.</span>{' '}
                      {isVi ? item.textVi : item.textEn}
                    </p>
                    {isMissing && (
                      <span className="shrink-0 text-[10px] font-medium text-rose-300">
                        {isVi ? 'Chưa chọn' : 'Required'}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    {[1, 2, 3, 4, 5].map((score) => {
                      const active = answers[idx] === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          aria-pressed={active}
                          aria-label={`${isVi ? 'Câu' : 'Item'} ${idx + 1} - ${score}/5`}
                          onClick={() => {
                            const copy = [...answers];
                            copy[idx] = score;
                            setAnswers(copy);
                            if (missingSet.has(idx)) {
                              const nextMiss = new Set(missingSet);
                              nextMiss.delete(idx);
                              setMissingSet(nextMiss);
                            }
                          }}
                          className={`min-h-[40px] flex-1 rounded-lg border text-xs font-mono transition cursor-pointer ${
                            active
                              ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913] font-semibold'
                              : 'border-[#F5F2EA]/12 bg-[#060913] text-slate-300 hover:border-[#D4AF37]/45 hover:text-[#F8E8B0]'
                          }`}
                        >
                          {score}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Consent reminder when signed in with storeAssessmentData disabled */}
          {needsAssessmentConsent && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] p-3.5 text-xs text-slate-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                <p className="leading-relaxed">
                  {isVi
                    ? 'Tài khoản của bạn chưa bật quyền lưu khảo sát tâm lý (Nghị định 13/2023/NĐ-CP).'
                    : 'Assessment storage consent is currently off (privacy opt-in required).'}
                </p>
              </div>
              {onConsentUpdate && (
                <button
                  type="button"
                  disabled={consentingAndSaving}
                  onClick={handleEnableConsentAndSave}
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 text-[11px] font-semibold text-[#060913] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {consentingAndSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isVi ? 'Bật đồng ý & Lưu' : 'Allow & Save'}</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Save Action + Inline Feedback right next to the button */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={savingBF || consentingAndSaving}
                onClick={handleSubmitBF}
                className="btn-sheen inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-xs font-semibold text-[#060913] transition hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                {savingBF ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {savingBF
                    ? isVi
                      ? 'Đang tính & lưu…'
                      : 'Scoring & saving…'
                    : isVi
                    ? `Tính & Lưu điểm Big Five (${answeredCount}/${BIG_FIVE_ITEMS.length})`
                    : `Score & Save Big Five (${answeredCount}/${BIG_FIVE_ITEMS.length})`}
                </span>
              </button>

              {onNavigate && bfFeedback?.needsConsent && (
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 px-4 text-xs font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Mở Cài đặt & Riêng tư' : 'Open Settings'}</span>
                </button>
              )}
            </div>

            {bfFeedback && (
              <div
                role={bfFeedback.tone === 'error' ? 'alert' : 'status'}
                data-testid="bigfive-feedback"
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                  bfFeedback.tone === 'success'
                    ? 'border-emerald-500/35 bg-emerald-950/35 text-emerald-200'
                    : bfFeedback.tone === 'warning'
                    ? 'border-amber-400/40 bg-amber-950/30 text-amber-200'
                    : 'border-rose-400/40 bg-rose-950/35 text-rose-200'
                }`}
              >
                {bfFeedback.tone === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{bfFeedback.message}</span>
              </div>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <form onSubmit={handleSubmitBehavior} className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Hành vi & Năng lực' : 'Behavior & Capability'}
            </h2>
            <div>
              <label htmlFor="bh-dec" className="mb-1 block text-xs text-slate-300">
                {isVi ? 'Phong cách ra quyết định' : 'Decision style'}
              </label>
              <select
                id="bh-dec"
                value={behForm.decisionStyle}
                onChange={(e) =>
                  setBehForm({ ...behForm, decisionStyle: e.target.value as BehaviorProfile['decisionStyle'] })
                }
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              >
                <option value="analytical">Phân tích dữ liệu</option>
                <option value="intuitive">Trực giác & kinh nghiệm</option>
                <option value="balanced">Cân bằng</option>
                <option value="cautious">Thận trọng / tránh rủi ro</option>
              </select>
            </div>
            <div>
              <label htmlFor="bh-fin" className="mb-1 block text-xs text-slate-300">
                {isVi ? 'Thói quen tài chính' : 'Financial habit'}
              </label>
              <select
                id="bh-fin"
                value={behForm.financialHabit}
                onChange={(e) =>
                  setBehForm({ ...behForm, financialHabit: e.target.value as BehaviorProfile['financialHabit'] })
                }
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              >
                <option value="conservative">Ưu tiên an toàn</option>
                <option value="balanced">Cân bằng tiết kiệm & tăng trưởng</option>
                <option value="growth">Ưu tiên tăng trưởng</option>
                <option value="opportunistic">Linh hoạt theo cơ hội</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bh-disc" className="mb-1 block text-xs text-slate-300">
                  {isVi ? 'Kỷ luật (1–10)' : 'Discipline (1–10)'}
                </label>
                <input
                  id="bh-disc"
                  type="number"
                  min={1}
                  max={10}
                  value={behForm.disciplineScore}
                  onChange={(e) => setBehForm({ ...behForm, disciplineScore: Number(e.target.value) })}
                  className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA]"
                />
              </div>
              <div>
                <label htmlFor="bh-res" className="mb-1 block text-xs text-slate-300">
                  {isVi ? 'Phục hồi (1–10)' : 'Resilience (1–10)'}
                </label>
                <input
                  id="bh-res"
                  type="number"
                  min={1}
                  max={10}
                  value={behForm.resilienceScore}
                  onChange={(e) => setBehForm({ ...behForm, resilienceScore: Number(e.target.value) })}
                  className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bh-skills" className="mb-1 block text-xs text-slate-300">
                {isVi ? 'Kỹ năng nổi bật (phân cách bằng dấu phẩy)' : 'Key skills'}
              </label>
              <input
                id="bh-skills"
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              />
            </div>
            <button
              type="submit"
              disabled={savingBeh}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-semibold text-[#E5C76B] transition hover:bg-[#D4AF37]/20 disabled:opacity-60 cursor-pointer"
            >
              {savingBeh && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{savingBeh ? (isVi ? 'Đang lưu…' : 'Saving…') : isVi ? 'Lưu hồ sơ hành vi' : 'Save Behavior Profile'}</span>
            </button>
            {behFeedback && (
              <div
                role={behFeedback.tone === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  behFeedback.tone === 'success'
                    ? 'border-emerald-500/35 bg-emerald-950/35 text-emerald-200'
                    : 'border-rose-400/40 bg-rose-950/35 text-rose-200'
                }`}
              >
                {behFeedback.tone === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{behFeedback.message}</span>
              </div>
            )}
          </form>
        </Panel>
      </div>
    </div>
  );
}

export function CareerWealthScreen({
  lang,
  birth,
  behavior,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile;
  behavior: BehaviorProfile | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Phân tích thực tế (tách biệt khỏi huyền học)' : 'Empirical Focus'}
        title={isVi ? 'Tài vận & Sự nghiệp' : 'Career & Wealth'}
        subtitle={
          isVi
            ? 'Không dùng ngày sinh để dự đoán lợi nhuận hay khuyên vay nợ. Tập trung vào kỹ năng, kỷ luật tích lũy và quản trị rủi ro.'
            : 'Focuses strictly on verifiable skills, savings habits, and risk management.'
        }
        epistemic="HYPOTHESIS"
        lang={lang}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Biến số thực tế hiện có' : 'Active Empirical Variables'}</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• {isVi ? 'Kỹ năng lõi: ' : 'Skills: '}{behavior?.primarySkills.join(', ') || 'Chưa cập nhật'}</li>
            <li>• {isVi ? 'Thói quen tài chính: ' : 'Financial habit: '}{behavior?.financialHabit ?? 'Chưa cập nhật'}</li>
            <li>• {isVi ? 'Mức kỷ luật cá nhân: ' : 'Discipline: '}{behavior ? `${behavior.disciplineScore}/10` : 'Chưa cập nhật'}</li>
            <li>• {isVi ? 'Mục tiêu khai báo: ' : 'Goals: '}{birth.currentGoals.length}</li>
          </ul>
          <button type="button" onClick={() => onNavigate('forecast')} className="mt-2 min-h-[42px] rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] cursor-pointer">
            {isVi ? 'Lập kịch bản dự báo sự nghiệp' : 'Create Career Forecast'}
          </button>
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Nguyên tắc phòng ngừa rủi ro' : 'Risk Guardrails'}</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• Duy trì quỹ dự phòng khẩn cấp 6 tháng chi phí sinh hoạt.</li>
            <li>• Không đưa ra quyết định đầu tư đòn bẩy hoặc vay nợ dựa trên lá số.</li>
            <li>• Chuyển hóa mọi mục tiêu quý tới thành dự báo cụ thể trong Prediction Ledger.</li>
            <li>• Đối với quyết định pháp lý hoặc thuế, tham khảo chuyên gia có chứng chỉ.</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

export function RelationshipsScreen({
  lang,
  birth,
  behavior,
  natal,
}: {
  lang: Language;
  birth: BirthProfile;
  behavior: BehaviorProfile | null;
  natal: NatalChart;
}) {
  const isVi = lang === 'vi';
  const venus = natal.planets.find((p) => p.id === 'venus');
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Module 12 · Social & Synastry Intelligence"
        title={isVi ? 'Tình duyên, Đồng sáng lập & Tương hợp' : 'Relationships & Dual-Chart Synastry'}
        subtitle={
          isVi
            ? 'Không gán nhãn người khác hay dự đoán phản bội từ ngày sinh. Tập trung vào đối chiếu biểu tượng minh bạch, giao tiếp và ranh giới lành mạnh.'
            : 'Focuses on transparent cross-system synergy, healthy communication, and observable boundaries.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <SynastryStudioPanel lang={lang} birthA={birth} />

      <div className="grid gap-6 md:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Phong cách kết nối & Ranh giới' : 'Connection & Boundary Style'}</h2>
          <p className="text-sm text-slate-300">
            {isVi ? 'Ranh giới xã hội tự khai: ' : 'Self-reported boundary style: '}
            <strong className="text-[#E5C76B]">{behavior?.socialBoundaryStyle ?? 'chưa cập nhật'}</strong>
          </p>
          <p className="text-sm text-slate-300">
            {isVi ? 'Biểu tượng Sao Kim (Venus): ' : 'Venus (symbolic): '}
            {venus ? `${venus.sign.nameVi} (Nhà ${venus.house})` : '—'}
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            {isVi
              ? 'Độ tương thích bền vững đến từ sự minh bạch giá trị, tôn trọng ranh giới, giữ lời hứa và cách xử lý bất đồng — những yếu tố có thể quan sát trực tiếp theo thời gian.'
              : 'Lasting compatibility comes from shared values, mutual respect for boundaries, reliability, and conflict resolution.'}
          </p>
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Checklist đánh giá quan hệ dựa trên hành vi' : 'Observable Relationship Checklist'}</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• Nhất quán giữa lời nói và hành động khi có áp lực?</li>
            <li>• Tôn trọng quyền từ chối và ranh giới thời gian cá nhân?</li>
            <li>• Minh bạch rõ ràng khi liên quan đến tiền bạc hoặc cam kết chung?</li>
            <li>• Sẵn sàng lắng nghe phản hồi mà không quy chụp cá nhân?</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
