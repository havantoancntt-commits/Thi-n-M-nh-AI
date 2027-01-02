import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Heart, Lock, LogOut, Printer, Scale, Send, ShieldAlert, Trash2 } from 'lucide-react';
import type {
  AppConfigStatus,
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilSession,
  Language,
  LifeCategoryReport,
  PredictionCategory,
  PredictionRecord,
  ScreenId,
  UserAccount,
  UserConsent,
} from '../../lib/types';
import { CATEGORY_LABELS_VI, evaluatePredictions, stratifyMetrics } from '../../lib/forecast/metrics';
import { formatDateShort, formatNum, formatPct } from '../../lib/i18n';
import { CalibrationChartSVG } from '../charts/CosmicCharts';
import { EpistemicText, Panel, SectionHeader } from '../ui/Primitives';
import { PWASettingsCard } from '../ui/PWAExperience';
import { DisplayPreferencesPanel } from '../ui/AccessibilityControl';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { SocialChannels } from '../ui/SocialChannels';
import { SupportPanel } from '../ui/SupportDonate';
import {
  DEFAULT_CONSENT_FLAGS,
  SETTINGS_VAULT_RESTORED_EVENT,
  computeAccountScopeKey,
  loadConsentDraftForScope,
  loadConsentRecord,
  loadSettingsUiPrefs,
  reconcileConsentState,
  saveConsentRecord,
  saveSettingsUiPrefs,
  type SettingsSectionId,
} from '../../lib/pwa/appPrefs';
import { runLocalExpertCouncil } from '../../lib/council/localExpertEngine';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NatalChart } from '../../lib/calculations/astrology';

export function CouncilScreen({
  lang,
  user,
  token,
  configStatus,
  birth,
  batTu,
  tuVi,
  natal,
  bigFive,
  behavior,
  predictions = [],
  sessions,
  onSessionAdded,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  token: string | null;
  configStatus: AppConfigStatus | null;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  tuVi: TuViChart | null;
  natal: NatalChart | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions?: PredictionRecord[];
  sessions: CouncilSession[];
  onSessionAdded: (s: CouncilSession) => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [question, setQuestion] = useState('');
  const [domain, setDomain] = useState('Sự nghiệp & Tài chính');
  const [enginePreference, setEnginePreference] = useState<'auto' | 'local'>('auto');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState<CouncilSession | null>(sessions[0] ?? null);

  React.useEffect(() => {
    if (!active && sessions.length > 0) {
      setActive(sessions[0]);
    }
  }, [active, sessions]);

  const hasConsent = Boolean(user?.consent?.aiCouncilProcessing);
  const externalProviderReady = Boolean(
    configStatus?.aiProviderMode === 'GEMINI' ||
      configStatus?.aiProviderMode === 'OPENAI_COMPAT' ||
      configStatus?.geminiConfigured
  );
  const willUseExternal = Boolean(
    externalProviderReady && token && user && hasConsent && enginePreference === 'auto'
  );

  const providerLabel =
    configStatus?.aiProviderLabel ||
    (configStatus?.geminiConfigured ? 'Google Gemini' : 'ODF Expert Engine');

  const formatModeBadge = (mode: CouncilSession['mode']) => {
    if (mode === 'LIVE_GEMINI') return isVi ? 'Gemini API trực tiếp' : 'Live Gemini API';
    if (mode === 'LIVE_OPENAI_COMPAT') return isVi ? 'LLM Đa nhà cung cấp' : 'Live OpenAI-Compatible';
    return isVi ? 'ODF Expert Engine (0 API Key)' : 'Local ODF Expert Engine (0 API Key)';
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (question.trim().length < 8) return;
    setLoading(true);
    setError('');
    setNotice('');

    try {
      // Guest / offline path: run deterministic ODF Expert Engine right in browser (zero API key, zero network dependency)
      if (!token || !user) {
        const localSession = runLocalExpertCouncil({
          userId: 'guest',
          question: question.trim(),
          domain,
          language: lang,
          birth,
          batTu,
          tuVi,
          natal,
          bigFive,
          behavior,
          predictions,
        });
        onSessionAdded(localSession);
        setActive(localSession);
        setQuestion('');
        setNotice(
          isVi
            ? 'Đã chạy bằng ODF Expert Engine nội bộ (không cần API Key, không gửi dữ liệu ra ngoài).'
            : 'Analyzed locally via ODF Expert Engine (zero API key, no data left your device).'
        );
        return;
      }

      const res = await fetch('/api/council/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: question.trim(),
          domain,
          language: lang,
          enginePreference,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || (isVi ? 'Không thể khởi tạo phiên phân tích.' : 'Unable to start session.'));
        return;
      }
      onSessionAdded(data.session);
      setActive(data.session);
      setQuestion('');
      if (data.fallbackUsed) {
        setNotice(
          isVi
            ? 'Nhà cung cấp LLM tạm gián đoạn — hệ thống đã tự chuyển dự phòng sang ODF Expert Engine nội bộ để không làm gián đoạn trải nghiệm.'
            : 'Primary LLM was unavailable — seamlessly fell back to local ODF Expert Engine.'
        );
      } else if (data.fallbackReason === 'NO_EXTERNAL_AI_CONSENT') {
        setNotice(
          isVi
            ? 'Đã chạy nội bộ (không gửi dữ liệu ra ngoài) vì bạn chưa bật đồng ý xử lý LLM bên ngoài trong Cài đặt.'
            : 'Executed locally (zero external data transfer) because external AI consent is disabled.'
        );
      }
    } catch {
      // If network fails on PWA offline mode, seamlessly run local engine!
      const offlineSession = runLocalExpertCouncil({
        userId: user?.id ?? 'guest',
        question: question.trim(),
        domain,
        language: lang,
        birth,
        batTu,
        tuVi,
        natal,
        bigFive,
        behavior,
        predictions,
      });
      onSessionAdded(offlineSession);
      setActive(offlineSession);
      setQuestion('');
      setNotice(
        isVi
          ? 'Không có kết nối máy chủ — đã phân tích tức thì bằng ODF Expert Engine nội bộ (offline).'
          : 'Server unreachable — analyzed immediately via offline ODF Expert Engine.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Multi-Agent Destiny Council · 7 Specialists · Zero Lock-In"
        title={isVi ? 'Hội đồng 7 AI Agent' : '7-Agent AI Council'}
        subtitle={
          isVi
            ? 'Tự động vận hành bởi ODF Expert Engine nội bộ (0 API Key) hoặc nâng cấp qua AI Gateway đa nhà cung cấp (OpenAI-compatible / Gemini).'
            : 'Always available via local ODF Expert Engine (zero API key) or optional multi-provider LLM gateway.'
        }
        lang={lang}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020]/80 px-4 py-3 text-xs">
        <div className="space-y-0.5">
          <p className="font-semibold text-[#F8E8B0]">
            {willUseExternal
              ? isVi ? `Động cơ đang bật: ${providerLabel} (kèm dự phòng nội bộ)` : `Active engine: ${providerLabel} (local failover)`
              : isVi ? 'Động cơ đang bật: ODF Expert Engine nội bộ (0 API Key)' : 'Active engine: Local ODF Expert Engine (Zero API Key)'}
          </p>
          <p className="text-[11px] text-slate-400">
            {willUseExternal
              ? isVi ? 'Phân tích ngôn ngữ tự do từ dữ liệu bạn đã đồng ý chia sẻ.' : 'Free-form LLM debate using consented context.'
              : isVi ? 'Phân tích 7 lớp hoàn toàn từ thuật toán Bát Tự, Tử Vi, Chiêm tinh, Big Five và Sổ cái thật — chạy tức thì cả khi offline.' : 'Deterministic 7-layer audit from your real charts, traits, and ledger — works offline.'}
          </p>
        </div>

        {externalProviderReady && user && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#D4AF37]/20 bg-[#060913] p-1">
            <button
              type="button"
              onClick={() => setEnginePreference('auto')}
              className={`min-h-[34px] rounded-lg px-3 text-[11px] font-medium cursor-pointer ${
                enginePreference === 'auto' ? 'bg-[#D4AF37] text-[#060913]' : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              {isVi ? 'LLM Tự động' : 'Auto LLM'}
            </button>
            <button
              type="button"
              onClick={() => setEnginePreference('local')}
              className={`min-h-[34px] rounded-lg px-3 text-[11px] font-medium cursor-pointer ${
                enginePreference === 'local' ? 'bg-[#D4AF37] text-[#060913]' : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              {isVi ? 'Nội bộ (0 Key)' : 'Local (0 Key)'}
            </button>
          </div>
        )}
      </div>

      <Panel className="space-y-4">
        <form onSubmit={handleRun} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="council-q" className="mb-1 block text-xs text-slate-300">
                {isVi ? 'Câu hỏi hoặc quyết định cần Hội đồng phản biện' : 'Question or decision for the Council'}
              </label>
              <input
                id="council-q"
                type="text"
                minLength={8}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={isVi ? 'Ví dụ: Tôi nên ưu tiên học chuyên môn sâu hay chuyển sang quản lý năm nay?' : 'Ask a structured decision question…'}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="council-dom" className="mb-1 block text-xs text-slate-300">{isVi ? 'Lĩnh vực' : 'Domain'}</label>
              <select
                id="council-dom"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              >
                <option>Sự nghiệp & Tài chính</option>
                <option>Phát triển bản thân</option>
                <option>Quan hệ & Giao tiếp</option>
                <option>Quản trị rủi ro</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading || question.trim().length < 8}
              className="btn-sheen inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {loading
                  ? isVi ? 'Đang điều phối 7 Agent…' : 'Orchestrating 7 Agents…'
                  : willUseExternal
                  ? isVi ? `Chạy Hội đồng (${providerLabel})` : `Run Council (${providerLabel})`
                  : isVi ? 'Chạy Hội đồng ODF nội bộ' : 'Run Local ODF Council'}
              </span>
            </button>
            {user && externalProviderReady && !hasConsent && (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-950/30 px-4 text-xs font-medium text-amber-200 transition hover:bg-amber-950/50 cursor-pointer"
              >
                {isVi ? 'Bật đồng ý gửi dữ liệu tới LLM (NĐ 13/2023)' : 'Enable external AI consent'}
              </button>
            )}
          </div>
          {notice && <p role="status" className="text-xs text-[#E5C76B]">{notice}</p>}
          {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
        </form>
      </Panel>

      {!active && (
        <Panel className="py-10 text-center text-xs text-slate-400">
          {isVi
            ? 'Chưa có phiên phản biện nào. Nhập câu hỏi thực tế của bạn (≥ 8 ký tự) để chạy Hội đồng 7 lớp ngay — không cần API Key.'
            : 'No council sessions yet. Enter your question (≥ 8 characters) to run the 7-specialist council immediately.'}
        </Panel>
      )}

      {active && (
        <div className="space-y-5">
          <Panel className="space-y-3 border-[#D4AF37]/30">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-[#E5C76B]">{formatModeBadge(active.mode)}</span>
              <span>·</span>
              <span className="font-mono">{active.modelVersion}</span>
              <span>·</span>
              <span>{active.overallStatus}</span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {active.question}
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">{active.synthesis.coreInsight}</p>
            <p className="text-xs text-slate-400">{active.dataQualityNote}</p>
          </Panel>

          <div className="grid gap-4 md:grid-cols-2">
            {active.agents.map((ag) => (
              <Panel key={ag.agentId} className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F2EA]">{ag.agentName}</p>
                    <p className="text-slate-400">{ag.roleTitle}</p>
                  </div>
                  <EpistemicText kind={ag.epistemicClass} lang={lang} />
                </div>
                <p className="text-sm leading-relaxed text-slate-200">{ag.summary}</p>
                {ag.arguments.length > 0 && (
                  <ul className="space-y-1 text-slate-300">
                    {ag.arguments.map((a, i) => <li key={i}>• {a}</li>)}
                  </ul>
                )}
                {ag.contradictionsFound.length > 0 && (
                  <p className="text-amber-200">
                    {isVi ? 'Mâu thuẫn phát hiện: ' : 'Contradictions: '}{ag.contradictionsFound.join(' ')}
                  </p>
                )}
                <p className="border-t border-[#F5F2EA]/5 pt-2 text-[11px] text-slate-500">
                  {isVi ? 'Nguồn: ' : 'Sources: '}{ag.evidenceSources.join(', ')} · {isVi ? 'Giới hạn: ' : 'Limit: '}{ag.limitations.join('; ')}
                </p>
              </Panel>
            ))}
          </div>

          <Panel className="space-y-2 text-xs text-slate-300">
            <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Phân tách tri thức ODF' : 'ODF Epistemic Split'}
            </h3>
            <p><strong className="text-emerald-300">VERIFIED:</strong> {active.synthesis.verifiedFacts.join('; ') || '—'}</p>
            <p><strong className="text-[#E5C76B]">SYMBOLIC:</strong> {active.synthesis.symbolicThemes.join('; ') || '—'}</p>
            <p><strong className="text-violet-300">HYPOTHESIS:</strong> {active.synthesis.hypotheses.join('; ') || '—'}</p>
            <p><strong className="text-slate-400">UNKNOWN:</strong> {active.synthesis.unknowns.join('; ') || '—'}</p>
            <p className="pt-2 text-slate-400">{active.synthesis.ethicsReminder}</p>
          </Panel>
        </div>
      )}
    </div>
  );
}

export function ForecastScreen({
  lang,
  onCreatePrediction,
}: {
  lang: Language;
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
}) {
  const isVi = lang === 'vi';
  const defaultDue = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const [category, setCategory] = useState<PredictionCategory>('career');
  const [targetEvent, setTargetEvent] = useState('');
  const [successDef, setSuccessDef] = useState('');
  const [probPct, setProbPct] = useState(65);
  const [basePct, setBasePct] = useState(45);
  const [horizonDays, setHorizonDays] = useState(90);
  const [dueDate, setDueDate] = useState(defaultDue);
  const [evidence, setEvidence] = useState('');
  const [assumptionsText, setAssumptionsText] = useState('');
  const [uncertaintyText, setUncertaintyText] = useState('');
  const [method, setMethod] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const advShare = 100 - probPct;
      const optShare = Math.round(probPct * 0.35);
      const baseShare = probPct - optShare;
      await onCreatePrediction({
        predictionCategory: category,
        targetEvent: targetEvent.trim(),
        successDefinition: successDef.trim(),
        predictionProbability: probPct / 100,
        baselineProbability: basePct / 100,
        forecastHorizonDays: horizonDays,
        targetDueDate: dueDate,
        evidenceSnapshot: evidence.trim(),
        assumptions: assumptionsText.split('\n').map((x) => x.trim()).filter(Boolean),
        uncertaintyFactors: uncertaintyText.split('\n').map((x) => x.trim()).filter(Boolean),
        verificationMethod: method.trim(),
        scenarios: [
          {
            label: 'OPTIMISTIC',
            title: isVi ? 'Kịch bản thuận lợi' : 'Optimistic',
            description: isVi ? 'Vượt mốc mục tiêu sớm hơn thời hạn đã đặt.' : 'Exceeds target ahead of schedule.',
            probabilityShare: optShare,
            triggers: [isVi ? 'Duy trì tiến độ đều đặn & điều kiện hỗ trợ thuận lợi' : 'Consistent momentum'],
          },
          {
            label: 'BASELINE',
            title: isVi ? 'Kịch bản cơ sở' : 'Baseline',
            description: isVi ? 'Đạt đúng định nghĩa thành công trong thời hạn.' : 'Meets success criteria on schedule.',
            probabilityShare: baseShare,
            triggers: [isVi ? 'Thực hiện đúng giả định đã ghi nhận' : 'Core assumptions hold'],
          },
          {
            label: 'ADVERSE',
            title: isVi ? 'Kịch bản bất lợi' : 'Adverse',
            description: isVi ? 'Không đạt mục tiêu do gián đoạn hoặc biến số ngoài dự kiến.' : 'Misses criteria due to setbacks.',
            probabilityShare: advShare,
            triggers: [isVi ? 'Xuất hiện các yếu tố bất định đã liệt kê' : 'Uncertainty factors materialize'],
          },
        ],
      });
      setTargetEvent('');
      setSuccessDef('');
      setEvidence('');
      setAssumptionsText('');
      setUncertaintyText('');
      setMethod('');
      setNotice(isVi ? 'Đã khóa dự báo bất biến vào Sổ cái kiểm chứng (Prediction Ledger).' : 'Prediction locked immutably into the Ledger.');
    } catch (err) {
      setError((err as Error).message || 'Không thể lưu dự báo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Module 14 · P(Y | X, C, M)"
        title={isVi ? 'Dự báo tương lai (Probability Forecast Engine)' : 'Probability Forecast Engine'}
        subtitle={
          isVi
            ? 'Chỉ sử dụng biến số thực tế hợp lý. Sau khi khóa vào Sổ cái, dự báo gốc không thể chỉnh sửa hoặc xóa.'
            : 'Uses grounded variables only. Once locked, original predictions cannot be modified or deleted.'
        }
        epistemic="PROBABILISTIC"
        lang={lang}
      />

      <Panel>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fc-cat" className="mb-1 block text-xs text-slate-300">{isVi ? 'Danh mục sự kiện' : 'Category'}</label>
              <select
                id="fc-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as PredictionCategory)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              >
                {Object.entries(CATEGORY_LABELS_VI).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fc-due" className="mb-1 block text-xs text-slate-300">{isVi ? 'Ngày đến hạn kiểm chứng' : 'Due date'}</label>
              <input id="fc-due" type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA]" />
            </div>
          </div>

          <div>
            <label htmlFor="fc-event" className="mb-1 block text-xs text-slate-300">{isVi ? 'Sự kiện cụ thể cần dự báo (Y)' : 'Target event (Y)'}</label>
            <input
              id="fc-event"
              type="text"
              required
              minLength={8}
              value={targetEvent}
              onChange={(e) => setTargetEvent(e.target.value)}
              placeholder={isVi ? 'Ví dụ: Hoàn thành chứng chỉ phân tích dữ liệu trong 90 ngày tới' : 'e.g., Complete statistics certification within 90 days'}
              className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA]"
            />
          </div>

          <div>
            <label htmlFor="fc-def" className="mb-1 block text-xs text-slate-300">{isVi ? 'Định nghĩa thành công / thất bại rõ ràng' : 'Clear success definition'}</label>
            <input
              id="fc-def"
              type="text"
              required
              minLength={5}
              value={successDef}
              onChange={(e) => setSuccessDef(e.target.value)}
              placeholder={isVi ? 'Ví dụ: Có chứng chỉ PDF hợp lệ ghi ngày cấp trước ngày đến hạn' : 'Objective criteria to evaluate outcome'}
              className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="fc-prob" className="mb-1 block text-xs text-slate-300">
                {isVi ? `Xác suất dự báo: ${probPct}%` : `Forecast prob: ${probPct}%`}
              </label>
              <input id="fc-prob" type="range" min={5} max={95} value={probPct} onChange={(e) => setProbPct(Number(e.target.value))} className="w-full accent-[#D4AF37]" />
            </div>
            <div>
              <label htmlFor="fc-base" className="mb-1 block text-xs text-slate-300">
                {isVi ? `Tỷ lệ cơ sở (Baseline): ${basePct}%` : `Baseline rate: ${basePct}%`}
              </label>
              <input id="fc-base" type="range" min={5} max={95} value={basePct} onChange={(e) => setBasePct(Number(e.target.value))} className="w-full accent-[#7DD3FC]" />
            </div>
            <div>
              <label htmlFor="fc-hor" className="mb-1 block text-xs text-slate-300">{isVi ? 'Chân trời (ngày)' : 'Horizon (days)'}</label>
              <input id="fc-hor" type="number" min={1} max={1825} value={horizonDays} onChange={(e) => setHorizonDays(Number(e.target.value))} className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA]" />
            </div>
          </div>

          <div>
            <label htmlFor="fc-ev" className="mb-1 block text-xs text-slate-300">{isVi ? 'Bằng chứng & dữ liệu đầu vào (X, C)' : 'Evidence snapshot (X, C)'}</label>
            <textarea id="fc-ev" required rows={2} value={evidence} onChange={(e) => setEvidence(e.target.value)} className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] p-3 text-sm text-[#F5F2EA]" placeholder={isVi ? 'Ví dụ: Lịch học trống 6 giờ/tuần, đã hoàn thành 30% giáo trình' : 'Measurable current evidence'} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fc-as" className="mb-1 block text-xs text-slate-300">{isVi ? 'Giả định (mỗi dòng 1 ý)' : 'Assumptions'}</label>
              <textarea id="fc-as" rows={2} value={assumptionsText} onChange={(e) => setAssumptionsText(e.target.value)} className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] p-3 text-xs text-[#F5F2EA]" />
            </div>
            <div>
              <label htmlFor="fc-un" className="mb-1 block text-xs text-slate-300">{isVi ? 'Yếu tố bất định / rủi ro' : 'Uncertainty factors'}</label>
              <textarea id="fc-un" rows={2} value={uncertaintyText} onChange={(e) => setUncertaintyText(e.target.value)} className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] p-3 text-xs text-[#F5F2EA]" />
            </div>
          </div>

          <div>
            <label htmlFor="fc-meth" className="mb-1 block text-xs text-slate-300">{isVi ? 'Phương pháp xác minh kết quả' : 'Verification method'}</label>
            <input id="fc-meth" required type="text" value={method} onChange={(e) => setMethod(e.target.value)} placeholder={isVi ? 'Đối chiếu sao kê / email xác nhận / chứng chỉ' : 'Receipts, logs, certificate'} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA]" />
          </div>

          {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
          {notice && <p className="text-xs text-emerald-300">{notice}</p>}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D4AF37] px-6 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-60 cursor-pointer"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? (isVi ? 'Đang khóa…' : 'Locking…') : (isVi ? 'Khóa dự báo vào Sổ cái kiểm chứng' : 'Lock Prediction into Ledger')}</span>
          </button>
        </form>
      </Panel>
    </div>
  );
}

export function LedgerScreen({
  lang,
  predictions,
  onVerify,
  onNavigate,
}: {
  lang: Language;
  predictions: PredictionRecord[];
  onVerify: (id: string, status: 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA', note: string, method: string) => Promise<void>;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const stats = evaluatePredictions(predictions);
  const byCategory = stratifyMetrics(predictions, 'category');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [vStatus, setVStatus] = useState<'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA'>('SUCCEEDED');
  const [vNote, setVNote] = useState('');
  const [vMethod, setVMethod] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'verified'>('all');

  const filtered = predictions.filter((p) => {
    if (filter === 'pending') return !p.outcome;
    if (filter === 'verified') return Boolean(p.outcome);
    return true;
  });

  const submitVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingId) return;
    await onVerify(verifyingId, vStatus, vNote, vMethod || 'Xác minh thủ công');
    setVerifyingId(null);
    setVNote('');
    setVMethod('');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Module 15 · Immutable Prediction Ledger"
        title={isVi ? 'Sổ cái kiểm chứng & Accuracy Dashboard' : 'Prediction Ledger & Accuracy'}
        subtitle={
          isVi
            ? 'Không chỉnh sửa dự báo đã khóa. Không xóa dự báo sai. Không gộp dự báo chưa đến hạn vào điểm chính xác.'
            : 'Locked forecasts cannot be edited or deleted. Pending records are excluded from scoring.'
        }
        epistemic="VERIFIED"
        lang={lang}
        action={
          <button
            type="button"
            onClick={() => onNavigate('calibration')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/8 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/15 whitespace-nowrap cursor-pointer"
          >
            <span>{isVi ? 'Hộ chiếu Hiệu chuẩn' : 'Calibration Passport'}</span>
          </button>
        }
      />

      {stats.warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-950/20 p-4 text-xs text-amber-200">
          {stats.warnings.join(' ')}
        </div>
      )}

      {/* Metrics Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">Brier Score (thấp hơn = tốt hơn)</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#7DD3FC]">{formatNum(stats.brierScore, 4)}</p>
          <p className="font-mono text-[11px] text-slate-500">Baseline: {formatNum(stats.baselineBrierScore, 4)} · BSS: {formatPct(stats.brierSkillScore)}</p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">Log Loss / ECE Calibration</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">{formatNum(stats.logLoss, 4)}</p>
          <p className="font-mono text-[11px] text-slate-500">ECE: {formatNum(stats.expectedCalibrationError, 4)}</p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">Precision / Recall (≥ 50%)</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#E5C76B]">
            {formatPct(stats.precisionAt50)} / {formatPct(stats.recallAt50)}
          </p>
          <p className="font-mono text-[11px] text-slate-500">
            CI95%: {stats.accuracyCI95 ? `[${formatPct(stats.accuracyCI95[0])}, ${formatPct(stats.accuracyCI95[1])}]` : '—'}
          </p>
        </Panel>
        <Panel className="space-y-1">
          <p className="text-xs text-slate-400">Mẫu đã xác minh</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-emerald-300">{stats.verifiedCount} / {stats.totalPredictions}</p>
          <p className="font-mono text-[11px] text-slate-500">Đúng: {stats.succeededCount} · Sai: {stats.failedCount} · Chờ: {stats.pendingCount}</p>
        </Panel>
      </div>

      {/* Calibration + Stratified Table */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-5">
          <h2 className="mb-3 font-display text-2xl font-semibold text-[#F5F2EA]">Calibration Reliability</h2>
          <CalibrationChartSVG bins={stats.calibrationBins} />
        </Panel>
        <Panel className="lg:col-span-7 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Báo cáo phân tầng theo loại dự báo' : 'Stratified Report by Category'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#D4AF37]/20 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Danh mục</th>
                  <th className="py-2 pr-3 text-right">Mẫu (n)</th>
                  <th className="py-2 pr-3 text-right">Brier</th>
                  <th className="py-2 pr-3 text-right">Log Loss</th>
                  <th className="py-2 text-right">Tỷ lệ thực tế</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5 text-slate-200">
                {byCategory.map((r) => (
                  <tr key={r.groupKey}>
                    <td className="py-2.5 pr-3">{CATEGORY_LABELS_VI[r.groupKey as PredictionCategory] ?? r.groupKey}</td>
                    <td className="py-2.5 pr-3 text-right font-mono">{r.sampleSize}</td>
                    <td className="py-2.5 pr-3 text-right font-mono">{formatNum(r.brierScore, 3)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono">{formatNum(r.logLoss, 3)}</td>
                    <td className="py-2.5 text-right font-mono">{formatPct(r.observedRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Filter bar + Immutable Ledger Records */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">Prediction Ledger</h2>
          <div
            role="tablist"
            aria-label={isVi ? 'Bộ lọc sổ cái' : 'Ledger filter'}
            className="flex gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#0A1020] p-1"
          >
            {(['all', 'pending', 'verified'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                onClick={() => setFilter(k)}
                className={`seg-tab min-h-[38px] rounded-lg px-3.5 whitespace-nowrap cursor-pointer ${
                  filter === k
                    ? 'seg-tab-active'
                    : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
                }`}
              >
                {k === 'all'
                  ? isVi ? 'Tất cả' : 'All'
                  : k === 'pending'
                  ? isVi ? 'Chờ xác minh' : 'Pending'
                  : isVi ? 'Đã xác minh' : 'Verified'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filtered.length === 0 && (
            <Panel className="space-y-3 py-10 text-center">
              <p className="text-sm font-medium text-[#F5F2EA]">
                {isVi
                  ? 'Chưa có dự báo nào trong sổ cái'
                  : 'No predictions locked yet'}
              </p>
              <p className="mx-auto max-w-md text-xs text-slate-400">
                {isVi
                  ? 'Thiên Mệnh AI không chèn dự báo giả. Hãy tạo mục tiêu đầu tiên của bạn để khóa mã băm SHA-256 và đo Brier Score khi đến hạn.'
                  : 'No fabricated records are seeded. Create your first forecast to lock its SHA-256 hash.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('forecast')}
                className="min-h-[42px] rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
              >
                {isVi ? 'Tạo dự báo xác suất đầu tiên' : 'Create First Forecast'}
              </button>
            </Panel>
          )}
          {filtered.map((p) => (
            <Panel key={p.predictionId} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono text-[#E5C76B]">{p.predictionId}</span>
                    <span>·</span>
                    <span>{CATEGORY_LABELS_VI[p.predictionCategory]}</span>
                    <span>·</span>
                    <span>Hạn: {p.targetDueDate}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[#F5F2EA]">{p.targetEvent}</p>
                  <p className="mt-1 text-xs text-slate-400">{p.successDefinition}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#7DD3FC]">
                    {Math.round(p.predictionProbability * 100)}%
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    SHA-256: {p.integrityHash.slice(0, 12)}…
                  </p>
                </div>
              </div>

              {p.outcome ? (
                <div className="border-t border-[#F5F2EA]/10 pt-3 text-xs">
                  <span
                    className={
                      p.outcome.status === 'SUCCEEDED'
                        ? 'font-semibold text-emerald-300'
                        : p.outcome.status === 'FAILED'
                        ? 'font-semibold text-rose-300'
                        : 'font-semibold text-slate-300'
                    }
                  >
                    {p.outcome.status}
                  </span>
                  <span className="mx-2 text-slate-500">·</span>
                  <span className="text-slate-300">{p.outcome.observedResult}</span>
                  <span className="ml-2 text-slate-500">({formatDateShort(p.outcome.outcomeVerifiedAt, lang)})</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F2EA]/10 pt-3">
                  <span className="text-xs text-slate-400">Đã khóa bất biến lúc {formatDateShort(p.lockedAt, lang)}</span>
                  <button
                    type="button"
                    onClick={() => setVerifyingId(p.predictionId)}
                    className="min-h-[38px] rounded-xl border border-[#D4AF37]/40 px-3.5 text-xs font-medium text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
                  >
                    {isVi ? 'Xác minh kết quả thực tế' : 'Verify Outcome'}
                  </button>
                </div>
              )}

              {verifyingId === p.predictionId && (
                <form onSubmit={submitVerify} className="space-y-3 rounded-xl border border-[#D4AF37]/25 bg-[#060913] p-4 text-xs">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select value={vStatus} onChange={(e) => setVStatus(e.target.value as 'SUCCEEDED' | 'FAILED' | 'INSUFFICIENT_DATA')} className="min-h-[40px] rounded-lg border border-[#F5F2EA]/15 bg-[#0A1020] px-3 text-slate-200">
                      <option value="SUCCEEDED">SUCCEEDED — Đã đạt mục tiêu</option>
                      <option value="FAILED">FAILED — Không đạt</option>
                      <option value="INSUFFICIENT_DATA">INSUFFICIENT_DATA — Chưa đủ cơ sở</option>
                    </select>
                    <input type="text" required value={vMethod} onChange={(e) => setVMethod(e.target.value)} placeholder="Bằng chứng đối chiếu (email, sao kê...)" className="min-h-[40px] rounded-lg border border-[#F5F2EA]/15 bg-[#0A1020] px-3 text-slate-200" />
                  </div>
                  <input type="text" required value={vNote} onChange={(e) => setVNote(e.target.value)} placeholder="Ghi nhận kết quả quan sát thực tế" className="min-h-[40px] w-full rounded-lg border border-[#F5F2EA]/15 bg-[#0A1020] px-3 text-slate-200" />
                  <div className="flex gap-2">
                    <button type="submit" className="min-h-[38px] rounded-lg bg-[#D4AF37] px-4 font-semibold text-[#060913] cursor-pointer">Ghi nhận xác minh</button>
                    <button type="button" onClick={() => setVerifyingId(null)} className="min-h-[38px] rounded-lg border border-[#F5F2EA]/15 px-4 text-slate-300 cursor-pointer">Hủy</button>
                  </div>
                </form>
              )}
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MasterReportScreen({
  lang,
  birth,
  categories,
  predictions,
}: {
  lang: Language;
  birth: BirthProfile;
  categories: LifeCategoryReport[];
  predictions: PredictionRecord[];
}) {
  const isVi = lang === 'vi';
  const stats = evaluatePredictions(predictions);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Omni Destiny Master Report · v1.0 · Giáo Sư – Prof.TOAN"
        title={isVi ? 'Báo cáo tổng hợp cao cấp' : 'Omni Destiny Master Report'}
        subtitle={
          isVi
            ? `Hồ sơ: ${birth.fullName} · Ngày tạo: ${new Date().toLocaleDateString('vi-VN')} · Kiến trúc bởi Giáo Sư - Prof.TOAN · Hỗ trợ xuất PDF qua hộp thoại in.`
            : `Profile: ${birth.fullName} · Architected by Prof.TOAN · Generated ${new Date().toLocaleDateString('en-US')}`
        }
        lang={lang}
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Xuất PDF / In báo cáo' : 'Export PDF / Print'}</span>
          </button>
        }
      />

      <Panel className="space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">1. Tổng quan & Kiểm chứng</h2>
        <p className="text-sm text-slate-300">
          Báo cáo này tách biệt minh bạch dữ liệu thiên văn xác định (VERIFIED), luận giải biểu tượng (SYMBOLIC), đánh giá tâm lý tự khai (HYPOTHESIS) và dự báo xác suất có kiểm chứng (PROBABILISTIC). Hiện có {predictions.length} dự báo trong sổ cái ({stats.verifiedCount} mẫu đã xác minh, Brier Score = {formatNum(stats.brierScore, 4)}).
        </p>
      </Panel>

      <div className="space-y-4">
        {categories.map((cat) => (
          <Panel key={cat.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {cat.index + 1}. {isVi ? cat.titleVi : cat.titleEn}
              </h3>
              <EpistemicText kind={cat.epistemicClass} lang={lang} />
            </div>
            <p className="text-sm font-medium text-[#E5C76B]/90">{cat.overview}</p>
            <p className="text-xs leading-relaxed text-slate-300">{cat.detailedAnalysis}</p>
            <p className="text-xs text-slate-400">
              Hành động gợi ý: {cat.actionRecommendations.join(' ')}
            </p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

export function SettingsScreen({
  lang,
  user,
  token,
  configStatus,
  onToggleLang,
  onSelectLang,
  onConsentUpdate,
  onDeleteAccount,
  onLogout,
  onOpenAuth,
  onOpenLegal,
}: {
  lang: Language;
  user: UserAccount | null;
  token: string | null;
  configStatus: AppConfigStatus | null;
  onToggleLang: () => void;
  onSelectLang?: (next: Language) => void;
  onConsentUpdate: (c: Omit<UserConsent, 'updatedAt'>, clientUpdatedAt?: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onLogout: () => void;
  onOpenAuth: () => void;
  onOpenLegal: (tab?: 'terms' | 'privacy' | 'donation') => void;
}) {
  const isVi = lang === 'vi';
  const accountKey = user?.email ? computeAccountScopeKey(user.email) : undefined;
  const handleSelectLang = (next: Language) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(
    () => loadSettingsUiPrefs().activeSection
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(() => {
    const rec = loadConsentRecord();
    if (user?.id) {
      const reconciled = reconcileConsentState({
        local: rec,
        server: user.consent ?? null,
        userId: user.id,
        accountKey,
      });
      return Date.parse(reconciled.updatedAt) > 0 ? reconciled.updatedAt : null;
    }
    if (rec && rec.scope === 'guest' && rec.updatedAt && Date.parse(rec.updatedAt) > 0) {
      return rec.updatedAt;
    }
    return null;
  });
  const [consent, setConsent] = useState<Omit<UserConsent, 'updatedAt'>>(() => {
    if (user?.id) {
      return reconcileConsentState({
        local: loadConsentRecord(),
        server: user.consent ?? null,
        userId: user.id,
        accountKey,
      }).effective;
    }
    return loadConsentDraftForScope('guest') ?? { ...DEFAULT_CONSENT_FLAGS };
  });
  const consentRef = useRef<Omit<UserConsent, 'updatedAt'>>(consent);
  consentRef.current = consent;
  const saveSeqRef = useRef(0);
  const [syncState, setSyncState] = useState<
    'idle' | 'saving' | 'synced' | 'offline-pending' | 'guest-saved'
  >(() => (user ? 'synced' : 'guest-saved'));
  const [notice, setNotice] = useState('');
  const pendingConsentRef = useRef<Omit<UserConsent, 'updatedAt'> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const latestUserRef = useRef<UserAccount | null>(user);
  const latestTokenRef = useRef<string | null>(token);
  const mountedRef = useRef(true);

  useEffect(() => {
    latestUserRef.current = user;
    latestTokenRef.current = token;
  }, [user, token]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const pushConsentToServer = useCallback(
    async (
      nextConsent: Omit<UserConsent, 'updatedAt'>,
      opts?: { showSuccessNotice?: boolean; updatedAt?: string; seq?: number }
    ) => {
      const currentUser = latestUserRef.current;
      const currentToken = latestTokenRef.current;
      const seq = opts?.seq ?? saveSeqRef.current;
      if (!currentUser || !currentToken) {
        if (mountedRef.current) setSyncState('guest-saved');
        return;
      }
      if (mountedRef.current) setSyncState('saving');
      try {
        await onConsentUpdate(nextConsent, opts?.updatedAt);
        if (saveSeqRef.current === seq) {
          pendingConsentRef.current = null;
          if (mountedRef.current) {
            setSyncState('synced');
            if (opts?.showSuccessNotice) {
              setNotice(
                isVi
                  ? 'Đã lưu bền vững trên thiết bị & đồng bộ tài khoản (Luật BVDLCN 91/2025 & NĐ 13/2023).'
                  : 'Privacy preferences saved on this device & synced to your account.'
              );
            }
          }
        }
      } catch {
        // Keep timestamped local copy marked dirty so reopening retries sync automatically
        if (saveSeqRef.current === seq) {
          saveConsentRecord(nextConsent, {
            scope: currentUser.id,
            accountKey: computeAccountScopeKey(currentUser.email),
            updatedAt: opts?.updatedAt ?? new Date().toISOString(),
            dirty: true,
          });
          pendingConsentRef.current = nextConsent;
          if (mountedRef.current) {
            setSyncState('offline-pending');
          }
        }
      }
    },
    [isVi, onConsentUpdate]
  );

  const scheduleAutoSync = useCallback(
    (nextConsent: Omit<UserConsent, 'updatedAt'>, updatedAt: string, seq: number) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (!latestUserRef.current || !latestTokenRef.current) {
        pendingConsentRef.current = null;
        setSyncState('guest-saved');
        return;
      }
      pendingConsentRef.current = nextConsent;
      setSyncState('saving');
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void pushConsentToServer(nextConsent, { updatedAt, seq });
      }, 550);
    },
    [pushConsentToServer]
  );

  // Flush any pending authenticated consent sync immediately if user closes or backgrounds the PWA
  useEffect(() => {
    const flushKeepalive = () => {
      const pending = pendingConsentRef.current;
      const currentUser = latestUserRef.current;
      const currentToken = latestTokenRef.current;
      if (!pending || !currentUser || !currentToken) return;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      try {
        void fetch('/api/user/consent', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentToken}`,
          },
          body: JSON.stringify({
            storeBirthData: Boolean(pending.storeBirthData),
            storeAssessmentData: Boolean(pending.storeAssessmentData),
            personalIntelligenceMemory: Boolean(pending.personalIntelligenceMemory),
            aiCouncilProcessing: Boolean(pending.aiCouncilProcessing),
          }),
          keepalive: true,
        });
      } catch {
        // Local record remains marked dirty and will reconcile on next launch
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushKeepalive();
    };
    window.addEventListener('pagehide', flushKeepalive);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushKeepalive);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Reconcile cleanly when account restores asynchronously or switches account.
  // Never overwrites newer/dirty local toggles with a stale or untouched epoch server default.
  useEffect(() => {
    if (!user?.id) {
      const guestRec = loadConsentRecord();
      const guestDraft = guestRec && guestRec.scope === 'guest' ? loadConsentDraftForScope('guest') : null;
      const next = guestDraft ?? { ...DEFAULT_CONSENT_FLAGS };
      consentRef.current = next;
      setConsent(next);
      setLastSavedAt(
        guestRec && guestRec.scope === 'guest' && Date.parse(guestRec.updatedAt) > 0
          ? guestRec.updatedAt
          : null
      );
      pendingConsentRef.current = null;
      setSyncState('guest-saved');
      return;
    }

    const userAccountKey = computeAccountScopeKey(user.email);
    const result = reconcileConsentState({
      local: loadConsentRecord(),
      server: user.consent ?? null,
      userId: user.id,
      accountKey: userAccountKey,
    });
    consentRef.current = result.effective;
    setConsent(result.effective);
    setLastSavedAt(Date.parse(result.updatedAt) > 0 ? result.updatedAt : null);

    if (result.shouldSyncToServer && token) {
      const seq = ++saveSeqRef.current;
      saveConsentRecord(result.effective, {
        scope: user.id,
        accountKey: userAccountKey,
        updatedAt: result.updatedAt,
        dirty: true,
      });
      pendingConsentRef.current = result.effective;
      void pushConsentToServer(result.effective, { updatedAt: result.updatedAt, seq });
    } else if (result.source === 'server') {
      // Only mirror confirmed non-default server consent so an untouched 1970-01-01 default
      // never erases an existing local vault record.
      if (Date.parse(result.updatedAt) > 0) {
        saveConsentRecord(result.effective, {
          scope: user.id,
          accountKey: userAccountKey,
          updatedAt: result.updatedAt,
          dirty: false,
        });
      }
      pendingConsentRef.current = null;
      setSyncState('synced');
    } else if (result.source === 'local') {
      setSyncState('offline-pending');
    } else {
      setSyncState('synced');
    }
  }, [
    user?.id,
    user?.email,
    user?.consent?.storeBirthData,
    user?.consent?.storeAssessmentData,
    user?.consent?.personalIntelligenceMemory,
    user?.consent?.aiCouncilProcessing,
    user?.consent?.updatedAt,
    token,
    pushConsentToServer,
  ]);

  // Refresh checkboxes immediately if IndexedDB restored consent after localStorage eviction
  useEffect(() => {
    const onVaultRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<{ consentRestored?: boolean }>).detail;
      if (!detail?.consentRestored) return;
      const currentUser = latestUserRef.current;
      if (currentUser?.id) {
        const userAccountKey = computeAccountScopeKey(currentUser.email);
        const result = reconcileConsentState({
          local: loadConsentRecord(),
          server: currentUser.consent ?? null,
          userId: currentUser.id,
          accountKey: userAccountKey,
        });
        consentRef.current = result.effective;
        setConsent(result.effective);
        if (Date.parse(result.updatedAt) > 0) setLastSavedAt(result.updatedAt);
        if (result.shouldSyncToServer && latestTokenRef.current) {
          const seq = ++saveSeqRef.current;
          void pushConsentToServer(result.effective, { updatedAt: result.updatedAt, seq });
        }
      } else {
        const guestRec = loadConsentRecord();
        const guestDraft = guestRec && guestRec.scope === 'guest' ? loadConsentDraftForScope('guest') : null;
        if (guestDraft) {
          consentRef.current = guestDraft;
          setConsent(guestDraft);
          if (guestRec && Date.parse(guestRec.updatedAt) > 0) setLastSavedAt(guestRec.updatedAt);
        }
      }
    };
    window.addEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    return () => window.removeEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
  }, [pushConsentToServer]);

  const settingsUiReadyRef = useRef<boolean>((() => {
    try {
      return Boolean(window.localStorage.getItem('tm_settings_ui_v1'));
    } catch {
      return false;
    }
  })());

  // Restore Settings scroll position & active section after closing/reopening the app
  useEffect(() => {
    const savedUi = loadSettingsUiPrefs();
    if (savedUi.activeSection === 'all' && savedUi.scrollY > 40) {
      const t = window.setTimeout(() => {
        window.scrollTo({ top: savedUi.scrollY, behavior: 'auto' });
      }, 120);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, []);

  useEffect(() => {
    let scrollTimer: number | null = null;
    const persistScroll = () => {
      if (scrollTimer !== null) {
        window.clearTimeout(scrollTimer);
        scrollTimer = null;
      }
      if (!settingsUiReadyRef.current) return;
      saveSettingsUiPrefs({ scrollY: Math.max(0, Math.round(window.scrollY || 0)) });
    };
    const onScroll = () => {
      if (!settingsUiReadyRef.current) return;
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        if (!settingsUiReadyRef.current) return;
        saveSettingsUiPrefs({ scrollY: Math.max(0, Math.round(window.scrollY || 0)) });
      }, 280);
    };
    const onVaultRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<{ restoredKeys?: string[] }>).detail;
      settingsUiReadyRef.current = true;
      if (detail?.restoredKeys?.includes('tm_settings_ui_v1')) {
        setActiveSection(loadSettingsUiPrefs().activeSection);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', persistScroll);
    window.addEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', persistScroll);
      window.removeEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    };
  }, []);

  const handleSelectSection = (sec: SettingsSectionId) => {
    settingsUiReadyRef.current = true;
    setActiveSection(sec);
    saveSettingsUiPrefs({ activeSection: sec, scrollY: 0 });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConsentToggle = (key: keyof Omit<UserConsent, 'updatedAt'>, checked: boolean) => {
    const nowIso = new Date().toISOString();
    const seq = ++saveSeqRef.current;
    const next: Omit<UserConsent, 'updatedAt'> = { ...consentRef.current, [key]: checked };
    consentRef.current = next;
    setConsent(next);
    setLastSavedAt(nowIso);
    saveConsentRecord(next, {
      scope: user?.id ?? 'guest',
      accountKey,
      updatedAt: nowIso,
      dirty: Boolean(user),
    });
    scheduleAutoSync(next, nowIso, seq);
    setNotice('');
  };

  const handleSetAllConsent = (value: boolean) => {
    const nowIso = new Date().toISOString();
    const seq = ++saveSeqRef.current;
    const next: Omit<UserConsent, 'updatedAt'> = {
      storeBirthData: value,
      storeAssessmentData: value,
      personalIntelligenceMemory: value,
      aiCouncilProcessing: value,
    };
    consentRef.current = next;
    setConsent(next);
    setLastSavedAt(nowIso);
    saveConsentRecord(next, {
      scope: user?.id ?? 'guest',
      accountKey,
      updatedAt: nowIso,
      dirty: Boolean(user),
    });
    scheduleAutoSync(next, nowIso, seq);
    setNotice(
      value
        ? isVi
          ? 'Đã bật và tự động lưu toàn bộ tùy chọn đồng ý.'
          : 'Enabled and auto-saved all consent options.'
        : isVi
          ? 'Đã tắt và tự động lưu toàn bộ tùy chọn đồng ý.'
          : 'Disabled and auto-saved all consent options.'
    );
  };

  const handleSaveConsent = async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const nowIso = new Date().toISOString();
    const seq = ++saveSeqRef.current;
    const current = consentRef.current;
    setLastSavedAt(nowIso);
    saveConsentRecord(current, {
      scope: user?.id ?? 'guest',
      accountKey,
      updatedAt: nowIso,
      dirty: Boolean(user),
    });
    if (!user) {
      setSyncState('guest-saved');
      setNotice(
        isVi
          ? 'Đã khóa lưu tùy chọn quyền riêng tư ngay trên thiết bị này.'
          : 'Privacy preferences saved on this device.'
      );
      return;
    }
    await pushConsentToServer(current, { showSuccessNotice: true, updatedAt: nowIso, seq });
  };

  const handleExport = async () => {
    if (!token || !user) {
      setNotice(isVi ? 'Đăng nhập để xuất dữ liệu tài khoản được lưu trên máy chủ.' : 'Sign in to export saved account data.');
      return;
    }
    const res = await fetch('/api/user/export', { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thien-menh-ai-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isSystemAdminUser = Boolean(
    user && user.role === 'admin' && user.email.toLowerCase() === 'prof.toan@gmail.com' && token
  );

  const handleDownloadSchema = async () => {
    if (!token || !isSystemAdminUser) return;
    const res = await fetch('/api/schema/supabase', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setNotice(isVi ? 'Không thể tải schema SQL.' : 'Could not download SQL schema.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'supabase_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const showDisplay = activeSection === 'all' || activeSection === 'display';
  const showApp = activeSection === 'all' || activeSection === 'app';
  const showPrivacy = activeSection === 'all' || activeSection === 'privacy';
  const showSupport = activeSection === 'all' || activeSection === 'support';
  const formattedLastSaved =
    lastSavedAt && Date.parse(lastSavedAt) > 0
      ? new Date(lastSavedAt).toLocaleString(isVi ? 'vi-VN' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
        })
      : null;

  const sectionTabs: ReadonlyArray<{ id: SettingsSectionId; vi: string; en: string }> = [
    { id: 'all', vi: 'Tất cả', en: 'All' },
    { id: 'display', vi: 'Hiển thị', en: 'Display' },
    { id: 'app', vi: 'Ứng dụng', en: 'App & PWA' },
    { id: 'privacy', vi: 'Riêng tư', en: 'Privacy' },
    { id: 'support', vi: 'Ủng hộ', en: 'Support' },
  ];

  const consentItems: ReadonlyArray<{
    key: keyof Omit<UserConsent, 'updatedAt'>;
    titleVi: string;
    titleEn: string;
    descVi: string;
    descEn: string;
  }> = [
    {
      key: 'storeBirthData',
      titleVi: 'Lưu dữ liệu ngày/giờ/nơi sinh',
      titleEn: 'Store birth date, time & place',
      descVi: 'Tự tính nhanh Tử Vi, Bát Tự & Chiêm Tinh khi mở lại',
      descEn: 'Reload your charts instantly across sessions',
    },
    {
      key: 'storeAssessmentData',
      titleVi: 'Lưu kết quả khảo sát Big Five & hành vi',
      titleEn: 'Store Big Five & behavioral results',
      descVi: 'Theo dõi xu hướng tính cách và tiến bộ theo thời gian',
      descEn: 'Track personality and behavioral insights over time',
    },
    {
      key: 'personalIntelligenceMemory',
      titleVi: 'Bật bộ nhớ so sánh thay đổi cá nhân',
      titleEn: 'Enable personal change memory',
      descVi: 'Đối chiếu dữ liệu cũ & mới để gợi ý phù hợp hơn',
      descEn: 'Compare past and current reflections accurately',
    },
    {
      key: 'aiCouncilProcessing',
      titleVi: 'Cho phép gửi tóm tắt tới Hội đồng AI khi bấm chạy',
      titleEn: 'Allow AI Council summary processing on request',
      descVi: 'Chỉ kích hoạt khi bạn chủ động bấm nút phân tích',
      descEn: 'Triggered strictly when you press Run Council',
    },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow={isVi ? 'Quản trị hệ thống & Quyền riêng tư' : 'Settings & Privacy'}
        title={isVi ? 'Cài đặt, Ngôn ngữ & Dữ liệu cá nhân' : 'Settings, Language & Privacy'}
        subtitle={
          isVi
            ? 'Mọi tùy chọn được tự động lưu bền vững trên thiết bị — đóng app không bao giờ bị đặt lại.'
            : 'Every preference is auto-saved durably on your device — closing the app never resets it.'
        }
        lang={lang}
      />

      {/* Persistent Section Filter Bar (remembers active tab & scroll position across closes) */}
      <nav
        aria-label={isVi ? 'Chuyển nhanh mục cài đặt' : 'Settings sections'}
        data-testid="settings-section-tabs"
        className="sticky top-[60px] z-20 -mx-1 flex gap-1.5 overflow-x-auto rounded-2xl border border-[#D4AF37]/20 bg-[#060913]/92 p-1.5 backdrop-blur-md sm:static sm:mx-0 sm:flex-wrap"
      >
        {sectionTabs.map((t) => {
          const active = activeSection === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`settings-tab-${t.id}`}
              onClick={() => handleSelectSection(t.id)}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-[#D4AF37] text-[#060913] font-semibold shadow-[0_6px_18px_-8px_rgba(212,175,55,0.65)]'
                  : 'text-slate-300 hover:bg-[#F5F2EA]/8 hover:text-[#F8E8B0]'
              }`}
            >
              {isVi ? t.vi : t.en}
            </button>
          );
        })}
      </nav>

      {showDisplay && <DisplayPreferencesPanel lang={lang} />}

      {(showApp || showPrivacy) && (
        <div className={`grid gap-6 ${showApp && showPrivacy ? 'lg:grid-cols-2' : ''}`}>
          {showApp && (
            <Panel className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Trạng thái môi trường' : 'Environment Status'}
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2 border-b border-[#F5F2EA]/5 pb-2">
                  <dt className="text-slate-400">{isVi ? 'Động cơ Hội đồng AI' : 'AI Council Engine'}</dt>
                  <dd className="text-right text-emerald-300">
                    {configStatus?.aiProviderMode === 'OPENAI_COMPAT'
                      ? `${configStatus.aiProviderLabel || 'OpenAI-Compatible'} (+ dự phòng nội bộ)`
                      : configStatus?.aiProviderMode === 'GEMINI' || configStatus?.geminiConfigured
                      ? 'Google Gemini (+ dự phòng nội bộ)'
                      : isVi
                        ? 'ODF Expert Engine (0 API Key)'
                        : 'Local ODF Expert Engine (0 Key)'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-[#F5F2EA]/5 pb-2">
                  <dt className="text-slate-400">Google Sign-In (Gmail)</dt>
                  <dd className={configStatus?.googleAuthEnabled ? 'text-emerald-300' : 'text-amber-300'}>
                    {configStatus?.googleAuthEnabled
                      ? isVi
                        ? 'Đã kích hoạt (Email & Hồ sơ)'
                        : 'Enabled (Email & Profile)'
                      : isVi
                        ? 'Chưa cấu hình'
                        : 'Not configured'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-[#F5F2EA]/5 pb-2">
                  <dt className="text-slate-400">Web Push (PWA)</dt>
                  <dd className={configStatus?.webPushConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                    {configStatus?.webPushConfigured
                      ? isVi
                        ? 'Sẵn sàng (Chuông thông báo)'
                        : 'Ready (Notification bell)'
                      : isVi
                        ? 'Chưa kích hoạt'
                        : 'Not enabled'}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 border-b border-[#F5F2EA]/5 pb-2">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">{isVi ? 'Bảo vệ cài đặt' : 'Settings storage'}</dt>
                    <dd className="text-right text-emerald-300">
                      {isVi ? 'Lưu kép (localStorage + IndexedDB)' : 'Dual-layer vault active'}
                    </dd>
                  </div>
                  {isSystemAdminUser && configStatus?.storageMode === 'SERVERLESS_TMP_STORE' && (
                    <p className="text-[11px] leading-relaxed text-amber-300/90">
                      {isVi
                        ? 'Admin · SERVERLESS_TMP_STORE (/tmp): Tùy chọn đã được thiết bị tự bảo vệ chống reset. Để lưu trữ đa thiết bị dài hạn, hãy kết nối PostgreSQL/Supabase bằng Schema SQL 19 bảng bên dưới.'
                        : 'Admin · SERVERLESS_TMP_STORE (/tmp): Client vault guards settings against resets. Connect PostgreSQL/Supabase using the 19-table SQL schema below for multi-device durability.'}
                    </p>
                  )}
                </div>
                <div className="space-y-2.5 pt-1">
                  <dt className="text-slate-400">{isVi ? 'Ngôn ngữ giao diện' : 'Display language'}</dt>
                  <dd>
                    <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} variant="panel" />
                  </dd>
                </div>
              </dl>
              <div className="space-y-3 pt-2">
                <PWASettingsCard
                  lang={lang}
                  consentDraft={consent}
                  onRestoreLang={handleSelectLang}
                  onRestoreConsent={(restored) => {
                    const nowIso = new Date().toISOString();
                    const seq = ++saveSeqRef.current;
                    consentRef.current = restored;
                    setConsent(restored);
                    setLastSavedAt(nowIso);
                    saveConsentRecord(restored, {
                      scope: user?.id ?? 'guest',
                      accountKey,
                      updatedAt: nowIso,
                      dirty: Boolean(user),
                    });
                    scheduleAutoSync(restored, nowIso, seq);
                  }}
                />
                {isSystemAdminUser && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadSchema()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F5F2EA]/15 px-4 text-xs font-medium text-[#F5F2EA] hover:border-[#D4AF37]/40 cursor-pointer"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Tải Supabase SQL Schema (19 bảng · Admin)</span>
                  </button>
                )}
              </div>
            </Panel>
          )}

          {showPrivacy && (
            <Panel className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Đồng ý xử lý dữ liệu' : 'Data Consent'}
                </h2>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleSetAllConsent(true)}
                    className="font-medium text-[#E5C76B] hover:underline cursor-pointer"
                  >
                    {isVi ? 'Bật tất cả' : 'Enable all'}
                  </button>
                  <span className="text-slate-600">·</span>
                  <button
                    type="button"
                    onClick={() => handleSetAllConsent(false)}
                    className="font-medium text-slate-400 hover:text-slate-200 hover:underline cursor-pointer"
                  >
                    {isVi ? 'Tắt tất cả' : 'Disable all'}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {consentItems.map((item) => {
                  const checked = consent[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex min-h-[58px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-2.5 transition ${
                        checked
                          ? 'border-[#D4AF37]/45 bg-[#D4AF37]/8'
                          : 'border-[#F5F2EA]/10 bg-[#060913]/65 hover:border-[#D4AF37]/30'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="block text-xs font-semibold text-[#F5F2EA]">
                          {isVi ? item.titleVi : item.titleEn}
                        </span>
                        <span className="block text-[11px] leading-relaxed text-slate-400">
                          {isVi ? item.descVi : item.descEn}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        data-testid={`consent-toggle-${item.key}`}
                        onChange={(e) => handleConsentToggle(item.key, e.target.checked)}
                        className="h-5 w-5 shrink-0 accent-[#D4AF37] cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>

              <div className="space-y-0.5 text-[11px] leading-relaxed">
                <p
                  className={
                    syncState === 'offline-pending' ? 'text-amber-300/90' : 'text-emerald-300/90'
                  }
                >
                  {user
                    ? syncState === 'saving'
                      ? isVi
                        ? 'Đã lưu ngay trên thiết bị · Đang tự đồng bộ lên tài khoản…'
                        : 'Saved on device · Auto-syncing to your account…'
                      : syncState === 'offline-pending'
                        ? isVi
                          ? 'Đã lưu bền vững trên thiết bị (đóng app không bị mất). Sẽ tự đồng bộ khi có mạng.'
                          : 'Saved durably on this device. Will auto-sync when back online.'
                        : isVi
                          ? 'Tự động lưu kép trên thiết bị & đã đồng bộ với tài khoản.'
                          : 'Auto-saved on this device & synced with your account.'
                    : isVi
                      ? 'Mọi tùy chọn được tự động lưu bền vững ngay trên thiết bị này (kể cả khi đóng ứng dụng).'
                      : 'All choices are auto-saved durably on this device even after closing the app.'}
                </p>
                {formattedLastSaved && (
                  <p className="font-mono text-[10px] text-slate-400">
                    {isVi
                      ? `Lần lưu gần nhất: ${formattedLastSaved}`
                      : `Last saved: ${formattedLastSaved}`}
                  </p>
                )}
              </div>

              {notice && <p className="text-xs text-emerald-300">{notice}</p>}

              <div className="flex flex-wrap gap-2 pt-1">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleSaveConsent}
                      className="min-h-[42px] rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
                    >
                      {isVi ? 'Lưu tùy chọn' : 'Save Preferences'}
                    </button>
                    <button
                      type="button"
                      onClick={handleExport}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5F2EA]/15 px-4 text-xs text-[#F5F2EA] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {isVi ? 'Xuất dữ liệu JSON' : 'Export JSON'}
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5F2EA]/15 px-4 text-xs font-medium text-slate-200 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isVi ? (user.authProvider === 'google' ? 'Đăng xuất Gmail' : 'Đăng xuất') : 'Sign out'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={onDeleteAccount}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-4 text-xs text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {isVi ? 'Xóa tài khoản & dữ liệu' : 'Delete Account'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="min-h-[42px] rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
                  >
                    {isVi ? 'Đăng nhập để quản lý dữ liệu máy chủ' : 'Sign in to manage server data'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 border-t border-[#F5F2EA]/10 pt-3 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="inline-flex items-center gap-1.5 text-[#E5C76B] hover:underline cursor-pointer"
                >
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Điều khoản & NĐ 147/2024' : 'Terms & Disclaimer'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="text-[#E5C76B] hover:underline cursor-pointer"
                >
                  {isVi ? 'Chính sách dữ liệu (Luật 91/2025 & NĐ 13)' : 'Privacy Policy'}
                </button>
              </div>
            </Panel>
          )}
        </div>
      )}

      {showSupport && (
        <>
          <SocialChannels lang={lang} variant="settings" />
          {/* Voluntary Support / Donate Section */}
          <Panel id="support-donate" className="border-[#D4AF37]/25">
            <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#E5C76B]">
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Vietcombank · ZaloPay</span>
            </div>
            <SupportPanel lang={lang} onOpenLegal={onOpenLegal} />
          </Panel>
        </>
      )}
    </div>
  );
}
