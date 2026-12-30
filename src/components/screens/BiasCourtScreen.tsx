import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Gavel,
  Lock,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { BatTuChart } from '../../lib/calculations/battu';
import {
  BIAS_COURT_CATEGORIES,
  buildLedgerPayloadFromBiasCourt,
  computeBiasCourtStorageKey,
  loadBiasCourtCases,
  runBiasCourtTrial,
  saveBiasCourtCases,
  type BiasCourtCase,
  type ExposureLevel,
} from '../../lib/calculations/biasCourt';
import type {
  BehaviorProfile,
  BigFiveScores,
  Language,
  PredictionCategory,
  PredictionRecord,
  ScreenId,
  UserAccount,
} from '../../lib/types';
import { EpistemicText, Panel, SectionHeader } from '../ui/Primitives';

export function BiasCourtScreen({
  lang,
  user,
  batTu,
  bigFive,
  behavior,
  predictions,
  onCreatePrediction,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  batTu: BatTuChart | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
  onCreatePrediction: (input: {
    predictionCategory: PredictionCategory;
    targetEvent: string;
    successDefinition: string;
    predictionProbability: number;
    baselineProbability: number;
    forecastHorizonDays: number;
    targetDueDate: string;
    evidenceSnapshot: string;
    assumptions: string[];
    uncertaintyFactors: string[];
    verificationMethod: string;
    scenarios: PredictionRecord['scenarios'];
  }) => Promise<void>;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const storageKey = useMemo(
    () => computeBiasCourtStorageKey(user?.id ?? null),
    [user?.id]
  );

  const [cases, setCases] = useState<BiasCourtCase[]>(() =>
    loadBiasCourtCases(storageKey)
  );
  const [activeId, setActiveId] = useState<string | null>(
    () => loadBiasCourtCases(storageKey)[0]?.caseId ?? null
  );

  useEffect(() => {
    const loaded = loadBiasCourtCases(storageKey);
    setCases(loaded);
    setActiveId(loaded[0]?.caseId ?? null);
  }, [storageKey]);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PredictionCategory>('project');
  const [horizonDays, setHorizonDays] = useState(90);
  const [selfConfidencePct, setSelfConfidencePct] = useState(78);
  const [exposure, setExposure] = useState<ExposureLevel>('medium');
  const [thesis, setThesis] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  const activeCase = cases.find((c) => c.caseId === activeId) ?? null;

  const persist = (next: BiasCourtCase[]) => {
    setCases(next);
    saveBiasCourtCases(storageKey, next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLockNotice(null);
    if (title.trim().length < 6) {
      setFormError(
        isVi
          ? 'Vui lòng mô tả quyết định hoặc kế hoạch rõ ràng hơn (tối thiểu 6 ký tự).'
          : 'Please describe your plan clearly (at least 6 characters).'
      );
      return;
    }
    const trial = runBiasCourtTrial({
      input: {
        title: title.trim(),
        category,
        horizonDays: Math.max(7, Math.min(730, Number(horizonDays) || 90)),
        selfConfidencePct,
        exposure,
        thesis: thesis.trim(),
      },
      batTu,
      bigFive,
      behavior,
      predictions,
    });
    const next = [trial, ...cases];
    persist(next);
    setActiveId(trial.caseId);
    setTitle('');
    setThesis('');
  };

  const handleToggleLock = (caseId: string, idx: number) => {
    const next = cases.map((c) => {
      if (c.caseId !== caseId) return c;
      const set = new Set(c.checkedLocks);
      if (set.has(idx)) set.delete(idx);
      else set.add(idx);
      return { ...c, checkedLocks: Array.from(set).sort() };
    });
    persist(next);
  };

  const handleDeleteCase = (caseId: string) => {
    const next = cases.filter((c) => c.caseId !== caseId);
    persist(next);
    if (activeId === caseId) {
      setActiveId(next[0]?.caseId ?? null);
    }
  };

  const handleLockToLedger = async (c: BiasCourtCase) => {
    setLocking(true);
    setLockNotice(null);
    setFormError(null);
    try {
      const payload = buildLedgerPayloadFromBiasCourt(c);
      await onCreatePrediction(payload);
      const next = cases.map((item) =>
        item.caseId === c.caseId
          ? { ...item, lockedPredictionId: 'LOCKED' }
          : item
      );
      persist(next);
      setLockNotice(
        isVi
          ? 'Đã khóa bản phản biện vào Sổ cái kiểm chứng SHA-256.'
          : 'Locked into the SHA-256 Verification Ledger.'
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isVi
          ? 'Không thể khóa vào Sổ cái lúc này.'
          : 'Could not lock into Ledger right now.'
      );
    } finally {
      setLocking(false);
    }
  };

  const verdictTone = (v: BiasCourtCase['verdictLevel']) =>
    v === 'proceed-guarded'
      ? 'text-emerald-300'
      : v === 'stress-test'
      ? 'text-[#F8E8B0]'
      : 'text-rose-300';

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Phản biện không khoan nhượng · Không nịnh' : 'Zero-Flattery Red-Team Council'}
        title={isVi ? 'Tòa Án Thiên Kiến' : 'Bias Court'}
        subtitle={
          isVi
            ? 'Đặt kế hoạch lớn lên bàn phản biện trước khi xuống tiền hoặc cam kết: đối chiếu chéo Kinh Dịch, Bát Tự, Tâm lý Big Five và lịch sử sai lệch thật trong Sổ cái SHA-256 để xuất 1 lý do sụp đổ, 1 ngưỡng Kill-Switch và 3 việc khóa rủi ro trong 48 giờ.'
            : 'Stress-test consequential plans across I Ching, Four Pillars, Big Five traits, and real Ledger calibration bias to surface the #1 failure mode, a hard Kill-Switch, and a 48-hour risk lock.'
        }
        epistemic="HYPOTHESIS"
        lang={lang}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Intake Form */}
        <Panel className="space-y-5 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[#F5F2EA]/8 pb-3">
            <Gavel className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Đưa kế hoạch ra phản biện' : 'Submit a Plan for Trial'}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="bc-title" className="block text-xs font-medium text-slate-300">
                {isVi ? 'Quyết định / Kế hoạch cần kiểm tra' : 'Decision or plan'}
              </label>
              <input
                id="bc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isVi
                    ? 'Ví dụ: Nghỉ việc mở studio riêng hoặc góp vốn với bạn'
                    : 'e.g., Leave role to launch an independent studio'
                }
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3.5 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60 focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="bc-category" className="block text-xs font-medium text-slate-300">
                  {isVi ? 'Lĩnh vực' : 'Domain'}
                </label>
                <select
                  id="bc-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PredictionCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3 text-xs text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
                >
                  {BIAS_COURT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isVi ? c.vi : c.en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="bc-horizon" className="block text-xs font-medium text-slate-300">
                  {isVi ? 'Mốc kiểm chứng (ngày)' : 'Horizon (days)'}
                </label>
                <input
                  id="bc-horizon"
                  type="number"
                  min={7}
                  max={730}
                  value={horizonDays}
                  onChange={(e) => setHorizonDays(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3 font-mono text-xs tabular-nums text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="bc-confidence" className="font-medium text-slate-300">
                  {isVi ? 'Mức độ tự tin ban đầu của bạn' : 'Your initial confidence'}
                </label>
                <span className="font-mono font-semibold tabular-nums text-[#F8E8B0]">
                  {selfConfidencePct}%
                </span>
              </div>
              <input
                id="bc-confidence"
                type="range"
                min={20}
                max={95}
                step={1}
                value={selfConfidencePct}
                onChange={(e) => setSelfConfidencePct(Number(e.target.value))}
                className="h-2 w-full accent-[#D4AF37] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">
                {isVi ? 'Mức độ thiệt hại nếu sai' : 'Downside exposure'}
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#060913]/80 p-1">
                {(['low', 'medium', 'high'] as ExposureLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setExposure(lvl)}
                    className={`min-h-[38px] rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                      exposure === lvl
                        ? 'bg-[#D4AF37]/18 text-[#F8E8B0]'
                        : 'text-slate-400 hover:text-[#F5F2EA]'
                    }`}
                  >
                    {lvl === 'low'
                      ? isVi ? 'Thấp' : 'Low'
                      : lvl === 'medium'
                      ? isVi ? 'Vừa' : 'Medium'
                      : isVi ? 'Cao' : 'High'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bc-thesis" className="block text-xs font-medium text-slate-300">
                {isVi ? 'Lý do chính bạn tin kế hoạch sẽ thành công' : 'Core thesis (why you expect it to work)'}
              </label>
              <textarea
                id="bc-thesis"
                rows={3}
                value={thesis}
                onChange={(e) => setThesis(e.target.value)}
                placeholder={
                  isVi
                    ? 'Nêu bằng chứng thực tế, khách hàng/dữ liệu đã có...'
                    : 'List concrete facts, demand proof, or runway...'
                }
                className="w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/85 px-3.5 py-2.5 text-sm leading-relaxed text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60 focus:outline-none"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-300">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="btn-sheen flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-sm font-semibold text-[#060913] cursor-pointer"
            >
              <Gavel className="h-4 w-4" aria-hidden="true" />
              <span>{isVi ? 'Mở phiên phản biện' : 'Run Cross-Examination'}</span>
            </button>
          </form>

          {cases.length > 0 && (
            <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-4">
              <p className="text-xs font-medium text-slate-400">
                {isVi ? `Hồ sơ gần đây (${cases.length})` : `Recent cases (${cases.length})`}
              </p>
              <div className="max-h-56 divide-y divide-[#F5F2EA]/6 overflow-y-auto">
                {cases.map((c) => (
                  <div key={c.caseId} className="flex items-center justify-between gap-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(c.caseId);
                        setLockNotice(null);
                      }}
                      className={`min-w-0 flex-1 text-left transition cursor-pointer ${
                        activeId === c.caseId
                          ? 'text-[#F8E8B0]'
                          : 'text-slate-300 hover:text-[#F5F2EA]'
                      }`}
                    >
                      <div className="truncate text-xs font-medium">{c.input.title}</div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                        {c.input.selfConfidencePct}% → {c.adjustedProbabilityPct}%
                        {c.lockedPredictionId ? (isVi ? ' · Đã khóa' : ' · Locked') : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={isVi ? `Xóa hồ sơ ${c.input.title}` : `Delete ${c.input.title}`}
                      onClick={() => handleDeleteCase(c.caseId)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>

        {/* Verdict & Cross-Examination Panel */}
        <div className="space-y-5 lg:col-span-7">
          {!activeCase ? (
            <Panel className="flex min-h-[380px] flex-col items-center justify-center space-y-4 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#D4AF37]/8 text-[#E5C76B]">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Chưa có hồ sơ phản biện nào' : 'No active trial yet'}
                </h3>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-400">
                  {isVi
                    ? 'Nhập một quyết định bạn đang cân nhắc ở cột bên trái. Tòa sẽ không nói lời nịnh — chỉ bóc tách rủi ro lớn nhất, ngưỡng rút lui bắt buộc và việc cần làm trong 48 giờ.'
                    : 'Enter a real plan on the left. Expect blunt structural blind spots, a hard Kill-Switch, and three 48-hour risk locks.'}
                </p>
              </div>
            </Panel>
          ) : (
            <>
              <Panel className="space-y-6 border-[#D4AF37]/25 p-6 sm:p-8">
                <div className="flex flex-col gap-4 border-b border-[#F5F2EA]/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={verdictTone(activeCase.verdictLevel)}>
                        {isVi ? activeCase.verdictLabelVi : activeCase.verdictLabelEn}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        {isVi
                          ? `Quẻ ${activeCase.hexagram.primaryHexagram.number} ${activeCase.hexagram.primaryHexagram.nameVi}`
                          : `Hex ${activeCase.hexagram.primaryHexagram.number}`}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl text-balance">
                      {activeCase.input.title}
                    </h3>
                  </div>

                  <div className="shrink-0 text-left sm:text-right">
                    <p className="text-xs text-slate-400">
                      {isVi ? 'Xác suất sau phản biện' : 'Bias-adjusted P'}
                    </p>
                    <div className="mt-0.5 flex items-baseline gap-2 sm:justify-end">
                      <span className="font-mono text-sm tabular-nums text-slate-500 line-through">
                        {activeCase.input.selfConfidencePct}%
                      </span>
                      <span className="font-mono text-3xl font-semibold tabular-nums text-[#F8E8B0]">
                        {activeCase.adjustedProbabilityPct}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Output 1: #1 Failure Mode */}
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-rose-300">
                    {isVi ? '1. Nguyên nhân số 1 khiến kế hoạch sụp đổ' : '1. Primary Failure Mode'}
                  </p>
                  <p className="text-sm leading-relaxed text-[#F5F2EA]">
                    {isVi ? activeCase.primaryFailureModeVi : activeCase.primaryFailureModeEn}
                  </p>
                </div>

                {/* Output 2: Mandatory Kill-Switch */}
                <div className="space-y-1.5 border-t border-[#F5F2EA]/10 pt-5">
                  <p className="text-xs font-medium text-[#E5C76B]">
                    {isVi ? '2. Ngưỡng rút lui bắt buộc (Kill-Switch)' : '2. Mandatory Kill-Switch'}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-200">
                    {isVi ? activeCase.killSwitchVi : activeCase.killSwitchEn}
                  </p>
                </div>

                {/* Output 3: 48-Hour Risk-Lock Checklist */}
                <div className="space-y-3 border-t border-[#F5F2EA]/10 pt-5">
                  <p className="text-xs font-medium text-sky-300">
                    {isVi ? '3. Ba việc khóa rủi ro trong 48 giờ tới' : '3. 48-Hour Risk-Lock Checklist'}
                  </p>
                  <ul className="space-y-2">
                    {(isVi ? activeCase.riskLocks48hVi : activeCase.riskLocks48hEn).map(
                      (step, idx) => {
                        const checked = activeCase.checkedLocks.includes(idx);
                        return (
                          <li key={idx}>
                            <button
                              type="button"
                              onClick={() => handleToggleLock(activeCase.caseId, idx)}
                              className="flex min-h-[42px] w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-sm leading-relaxed transition hover:bg-[#F5F2EA]/[0.03] cursor-pointer"
                            >
                              <CheckCircle2
                                className={`mt-0.5 h-4 w-4 shrink-0 transition ${
                                  checked ? 'text-emerald-300' : 'text-slate-600'
                                }`}
                                aria-hidden="true"
                              />
                              <span className={checked ? 'text-slate-400 line-through' : 'text-slate-200'}>
                                {step}
                              </span>
                            </button>
                          </li>
                        );
                      }
                    )}
                  </ul>
                </div>

                {/* Lock directly into SHA-256 Ledger */}
                <div className="flex flex-col gap-3 border-t border-[#D4AF37]/20 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  {activeCase.lockedPredictionId ? (
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-emerald-300">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        {isVi ? 'Đã khóa vào Sổ cái SHA-256' : 'Locked in Ledger'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('ledger')}
                        className="inline-flex items-center gap-1 font-medium text-[#E5C76B] hover:underline cursor-pointer"
                      >
                        <span>{isVi ? 'Mở Sổ cái kiểm chứng' : 'View Ledger'}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={locking}
                      onClick={() => void handleLockToLedger(activeCase)}
                      className="btn-sheen inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/12 px-5 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {locking
                          ? isVi ? 'Đang khóa…' : 'Locking…'
                          : isVi ? 'Khóa dự báo phản biện vào Sổ cái' : 'Lock into SHA-256 Ledger'}
                      </span>
                    </button>
                  )}
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {isVi
                      ? `Hạn kiểm chứng: ${activeCase.input.horizonDays} ngày`
                      : `Check-in: ${activeCase.input.horizonDays}d`}
                  </span>
                </div>

                {lockNotice && (
                  <p role="status" className="text-xs text-emerald-300">
                    {lockNotice}
                  </p>
                )}
              </Panel>

              {/* Cross-Examination Record */}
              <Panel className="space-y-4 p-6">
                <h4 className="font-display text-xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Biên bản đối chiếu chéo' : 'Cross-Examination Log'}
                </h4>
                <div className="divide-y divide-[#F5F2EA]/8">
                  {activeCase.crossExamNotes.map((n, idx) => (
                    <div key={idx} className="space-y-1 py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-[#F5F2EA]">{n.source}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <EpistemicText kind={n.epistemic} lang={lang} />
                      </div>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {isVi ? n.findingVi : n.findingEn}
                      </p>
                    </div>
                  ))}
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
