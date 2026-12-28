import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { BirthProfile, Language, UserAccount } from '../../lib/types';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { NatalChart } from '../../lib/calculations/astrology';
import { DAILY_MODE_META, computeDailyPulse } from '../../lib/calculations/dailyPulse';
import {
  MIRROR_MIN_DAYS_FOR_INSIGHTS,
  computeDecisionMirrorStats,
  computeMirrorStorageKey,
  createLockedMirrorEntry,
  formatWeeklyMirrorShareText,
  loadMirrorEntries,
  saveMirrorEntries,
  toLocalDateIso,
  type DecisionMirrorEntry,
  type DecisionMirrorReview,
} from '../../lib/calculations/decisionMirror';

type MirrorTab = 'today' | 'mirror';

const RATING_LEVELS: { val: 1 | 2 | 3 | 4 | 5; vi: string; en: string }[] = [
  { val: 1, vi: 'Rất thấp', en: 'Low' },
  { val: 2, vi: 'Thấp', en: 'Soft' },
  { val: 3, vi: 'Vừa', en: 'Steady' },
  { val: 4, vi: 'Tốt', en: 'High' },
  { val: 5, vi: 'Đỉnh', en: 'Peak' },
];

export function DecisionMirrorWidget({
  lang,
  user,
  birth,
  batTu,
  natal,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  natal: NatalChart | null;
}) {
  const isVi = lang === 'vi';
  const storageKey = useMemo(() => computeMirrorStorageKey(user?.id ?? null), [user?.id]);

  const [entries, setEntries] = useState<DecisionMirrorEntry[]>(() =>
    typeof window !== 'undefined' ? loadMirrorEntries(storageKey) : []
  );
  const [tab, setTab] = useState<MirrorTab>('today');
  const [editingReview, setEditingReview] = useState(false);

  // Morning Lock state
  const [commitment, setCommitment] = useState('');
  const [selectedWindowIdx, setSelectedWindowIdx] = useState<number>(0);
  const [probabilityPct, setProbabilityPct] = useState<number>(70);
  const [lockError, setLockError] = useState<string | null>(null);
  const [isLocking, setIsLocking] = useState(false);

  // Evening Review state
  const [completed, setCompleted] = useState<boolean | null>(null);
  const [energy, setEnergy] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [focus, setFocus] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [note, setNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Copy feedback
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedWeekly, setCopiedWeekly] = useState(false);

  // Reload if signed-in scope changes
  useEffect(() => {
    setEntries(loadMirrorEntries(storageKey));
    setEditingReview(false);
    setLockError(null);
    setReviewError(null);
  }, [storageKey]);

  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toLocalDateIso(now), [now]);
  const pulse = useMemo(
    () => computeDailyPulse({ date: now, birth, batTu, natal }),
    [now, birth, batTu, natal]
  );
  const modeMeta = DAILY_MODE_META[pulse.mode];

  const todayEntry = useMemo(
    () => entries.find((e) => e.dateIso === todayIso) ?? null,
    [entries, todayIso]
  );

  const stats = useMemo(() => computeDecisionMirrorStats(entries, now), [entries, now]);

  // Hydrate evening review form when opening edit mode on an already-reviewed entry
  const startEditingReview = () => {
    if (!todayEntry?.review) return;
    setCompleted(todayEntry.review.completed);
    setEnergy(todayEntry.review.energy);
    setFocus(todayEntry.review.focus);
    setNote(todayEntry.review.note);
    setReviewError(null);
    setEditingReview(true);
  };

  const handleLockCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = commitment.trim();
    if (cleaned.length < 4) {
      setLockError(
        isVi
          ? 'Hãy nhập cam kết hoặc quyết định cụ thể (ít nhất 4 ký tự).'
          : 'Please enter a concrete commitment or decision (at least 4 characters).'
      );
      return;
    }

    const chosenWindow = pulse.goldenWindows[selectedWindowIdx] ?? pulse.goldenWindows[0];
    setLockError(null);
    setIsLocking(true);
    try {
      const locked = await createLockedMirrorEntry({
        dateIso: todayIso,
        createdAt: new Date().toISOString(),
        commitment: cleaned,
        goldenWindowLabel: isVi ? chosenWindow.branchVi : chosenWindow.branchEn,
        goldenWindowTimeRange: chosenWindow.timeRange,
        goldenWindowBranchIdx: chosenWindow.branchIdx,
        probabilityPct,
        snapshot: {
          dayPillarCanChi: pulse.dayPillarCanChi,
          mode: pulse.mode,
          compositeScore: pulse.compositeScore,
          personalDay: pulse.personalDay,
          universalDay: pulse.universalDay,
          transitSignVi: pulse.transitSunSign.nameVi,
          transitSignEn: pulse.transitSunSign.nameEn,
        },
      });
      const updated = [locked, ...entries.filter((item) => item.dateIso !== todayIso)];
      setEntries(updated);
      saveMirrorEntries(storageKey, updated);
      setCommitment('');
      setCompleted(null);
      setEnergy(null);
      setFocus(null);
      setNote('');
      setEditingReview(false);
      void import('./LuxuryEffects').then((m) => m.triggerGoldenBurst({ tint: 'gold', count: 22 }));
    } catch {
      setLockError(
        isVi
          ? 'Trình duyệt không hỗ trợ tạo mã băm SHA-256.'
          : 'Your browser does not support SHA-256 sealing.'
      );
    } finally {
      setIsLocking(false);
    }
  };

  const handleSaveReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!todayEntry) return;
    if (completed === null || energy === null || focus === null) {
      setReviewError(
        isVi
          ? 'Vui lòng chọn trạng thái hoàn thành, mức năng lượng và độ tập trung.'
          : 'Please select completion status, energy level, and focus level.'
      );
      return;
    }

    const review: DecisionMirrorReview = {
      reviewedAt: new Date().toISOString(),
      completed,
      energy,
      focus,
      note: note.trim().slice(0, 160),
    };

    const updated = entries.map((item) =>
      item.dateIso === todayIso ? { ...item, review } : item
    );
    setEntries(updated);
    saveMirrorEntries(storageKey, updated);
    setReviewError(null);
    setEditingReview(false);
    void import('./LuxuryEffects').then((m) => m.triggerGoldenBurst({ tint: 'emerald', count: 22 }));
  };

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyWeekly = async () => {
    const text = formatWeeklyMirrorShareText(
      stats,
      lang,
      birth?.fullName || user?.fullName || undefined
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWeekly(true);
      setTimeout(() => setCopiedWeekly(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const progressPct = Math.min(
    100,
    Math.round((stats.totalReviewed / MIRROR_MIN_DAYS_FOR_INSIGHTS) * 100)
  );
  const suggestionText = isVi ? pulse.microActionVi : pulse.microActionEn;

  const isMorningPhase = !todayEntry;
  const isEveningReviewPhase = Boolean(todayEntry && (!todayEntry.review || editingReview));

  return (
    <section
      data-testid="decision-mirror-widget"
      aria-label={isVi ? 'Khế ước Quyết định 24h' : '24h Decision Mirror'}
      className="panel-luxury relative space-y-5 overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#0B1224] via-[#080D1B] to-[#060913] p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
            <Target className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isVi ? 'Tính năng độc quyền · Vòng lặp 24h' : 'Proprietary 24h Loop'}</span>
            {stats.currentStreak > 0 && (
              <span className="font-mono text-emerald-300">
                · {stats.currentStreak} {isVi ? 'ngày liên tiếp' : 'day streak'}
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-[28px]">
            {isVi ? 'Khế ước Quyết định 24h & Gương Hiệu chuẩn' : '24h Decision Mirror'}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-400">
            {isVi
              ? 'Khóa 1 quyết định quan trọng buổi sáng bằng dấu niêm SHA-256, đối chiếu kết quả thật buổi tối để kiểm chứng độ chính xác của chính bạn.'
              : 'Seal one key morning commitment with a SHA-256 digest, then review real outcomes tonight to calibrate your own judgment.'}
          </p>
        </div>

        {/* Clean 2-tab switch */}
        <div
          role="tablist"
          aria-label={isVi ? 'Chế độ Gương Quyết định' : 'Decision Mirror views'}
          className="inline-flex shrink-0 self-start rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'today'}
            data-testid="mirror-tab-today"
            onClick={() => setTab('today')}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
              tab === 'today'
                ? 'bg-[#D4AF37] text-[#060913] font-semibold'
                : 'text-slate-300 hover:text-[#F8E8B0]'
            }`}
          >
            {isVi ? 'Hôm nay' : 'Today'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mirror'}
            data-testid="mirror-tab-insights"
            onClick={() => setTab('mirror')}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
              tab === 'mirror'
                ? 'bg-[#D4AF37] text-[#060913] font-semibold'
                : 'text-slate-300 hover:text-[#F8E8B0]'
            }`}
          >
            {isVi
              ? `Gương (${stats.totalReviewed}/${MIRROR_MIN_DAYS_FOR_INSIGHTS})`
              : `Mirror (${stats.totalReviewed}/${MIRROR_MIN_DAYS_FOR_INSIGHTS})`}
          </button>
        </div>
      </div>

      {/* TAB 1: TODAY (Morning Lock / Evening Review / Reviewed Summary) */}
      {tab === 'today' && isMorningPhase && (
        <form onSubmit={handleLockCommitment} className="space-y-4">
          {/* Today's Real Cosmic Snapshot strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/65 px-3.5 py-2.5 text-[11.5px] text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#F8E8B0]">
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              {isVi ? 'Bản chụp lúc khóa:' : 'Snapshot at lock:'}
            </span>
            <span>{pulse.dayPillarCanChi}</span>
            <span aria-hidden="true" className="hidden text-slate-600 sm:inline">·</span>
            <span className={modeMeta.textClass}>{isVi ? modeMeta.shortVi : modeMeta.shortEn}</span>
            <span aria-hidden="true" className="hidden text-slate-600 sm:inline">·</span>
            <span className="font-mono font-semibold tabular-nums text-[#F5F2EA]">
              {pulse.compositeScore}/100
            </span>
            <span aria-hidden="true" className="hidden text-slate-600 sm:inline">·</span>
            <span>
              {pulse.personalDay !== null
                ? isVi
                  ? `Ngày cá nhân #${pulse.personalDay}`
                  : `Personal Day #${pulse.personalDay}`
                : isVi
                ? `Ngày phổ quát #${pulse.universalDay}`
                : `Universal Day #${pulse.universalDay}`}
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left column: Commitment + Window */}
            <div className="space-y-3.5 lg:col-span-7">
              <div className="space-y-1.5">
                <label
                  htmlFor="mirror-commitment-input"
                  className="block text-xs font-medium text-[#F5F2EA]"
                >
                  {isVi
                    ? '1. Cam kết hoặc quyết định quan trọng nhất hôm nay (30 giây)'
                    : '1. Your single most important commitment today (30s)'}
                </label>
                <input
                  id="mirror-commitment-input"
                  data-testid="mirror-commitment-input"
                  type="text"
                  maxLength={140}
                  value={commitment}
                  onChange={(e) => {
                    setCommitment(e.target.value);
                    if (lockError) setLockError(null);
                  }}
                  placeholder={
                    isVi
                      ? 'Ví dụ: Hoàn tất gửi bản đề xuất trước 11h00...'
                      : 'e.g., Ship final proposal before 11:00...'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#D4AF37]/25 bg-[#060913]/90 px-3.5 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#E5C76B] focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setCommitment(suggestionText.slice(0, 140))}
                    className="text-left text-[11px] text-[#E5C76B]/90 underline-offset-2 transition hover:text-[#F8E8B0] hover:underline cursor-pointer"
                  >
                    {isVi ? 'Dùng gợi ý hôm nay: ' : 'Use today’s prompt: '}
                    <span className="text-slate-300">
                      {suggestionText.length > 58 ? `${suggestionText.slice(0, 58)}…` : suggestionText}
                    </span>
                  </button>
                  <span className="font-mono text-[10.5px] text-slate-500">
                    {commitment.length}/140
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#F5F2EA]">
                  {isVi ? '2. Gắn vào Khung Giờ Hoàng Đạo' : '2. Anchor to a Golden Window'}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {pulse.goldenWindows.map((w, idx) => {
                    const active = selectedWindowIdx === idx;
                    return (
                      <button
                        key={w.branchIdx}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedWindowIdx(idx)}
                        className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#E5C76B] bg-[#D4AF37]/14 text-[#F8E8B0]'
                            : 'border-[#F5F2EA]/10 bg-[#060913]/65 text-slate-300 hover:border-[#D4AF37]/40'
                        }`}
                      >
                        <span className="flex w-full items-center justify-between gap-2 text-xs font-semibold">
                          <span>
                            {isVi
                              ? /^giờ\s/i.test(w.branchVi)
                                ? w.branchVi
                                : `Giờ ${w.branchVi}`
                              : `${w.branchEn} Window`}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {w.timeRange}
                          </span>
                        </span>
                        <span className="mt-1 line-clamp-1 text-[11px] text-slate-400">
                          {isVi ? w.focusVi : w.focusEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right column: Confidence Slider + Lock CTA */}
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#D4AF37]/20 bg-[#060913]/75 p-4 lg:col-span-5">
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="mirror-probability-slider"
                    className="text-xs font-medium text-[#F5F2EA]"
                  >
                    {isVi ? '3. Tự tin hoàn thành đúng hẹn' : '3. Confidence in completion'}
                  </label>
                  <span
                    data-testid="mirror-probability-value"
                    className="font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]"
                  >
                    {probabilityPct}%
                  </span>
                </div>
                <input
                  id="mirror-probability-slider"
                  data-testid="mirror-probability-slider"
                  type="range"
                  min={10}
                  max={95}
                  step={5}
                  value={probabilityPct}
                  onChange={(e) => setProbabilityPct(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#F5F2EA]/15 accent-[#D4AF37]"
                />
                <div className="relative h-4 font-mono text-[10px] text-slate-500">
                  <span className="absolute left-0">10%</span>
                  <span className="absolute -translate-x-1/2" style={{ left: '47.1%' }}>50%</span>
                  <span className="absolute -translate-x-1/2" style={{ left: '76.5%' }}>75%</span>
                  <span className="absolute right-0">95%</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {probabilityPct >= 85
                    ? isVi
                      ? 'Mức tự tin cao — chỉ gán ≥ 85% khi rủi ro cản trở gần như bằng 0.'
                      : 'High confidence — reserve ≥ 85% for near-certain commitments.'
                    : probabilityPct <= 40
                    ? isVi
                      ? 'Mức thận trọng — phù hợp cho việc mới hoặc phụ thuộc nhiều người.'
                      : 'Cautious estimate — realistic for exploratory or dependent tasks.'
                    : isVi
                    ? 'Sau ≥ 7 ngày đối chiếu, Gương sẽ đo độ lệch tự tin thật của bạn.'
                    : 'After ≥ 7 reviewed days, the Mirror measures your true calibration gap.'}
                </p>
              </div>

              <div className="space-y-2">
                {lockError && (
                  <p className="inline-flex items-start gap-1.5 text-[11.5px] text-rose-300">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{lockError}</span>
                  </p>
                )}
                <button
                  type="submit"
                  data-testid="mirror-lock-btn"
                  disabled={isLocking}
                  className="btn-sheen flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer disabled:opacity-60"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isLocking
                      ? isVi
                        ? 'Đang niêm phong…'
                        : 'Sealing…'
                      : isVi
                      ? 'Khóa Khế ước SHA-256'
                      : 'Lock Commitment (SHA-256)'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {tab === 'today' && todayEntry && isEveningReviewPhase && (
        <form onSubmit={handleSaveReview} className="space-y-4">
          {/* Sealed Commitment Display */}
          <div className="rounded-xl border border-[#D4AF37]/30 bg-[#060913]/80 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#E5C76B]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-semibold">
                    {isVi ? 'Đã khóa niêm phong buổi sáng' : 'Locked this morning'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono text-slate-300">
                    {todayEntry.goldenWindowLabel} ({todayEntry.goldenWindowTimeRange})
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono font-semibold text-[#F8E8B0]">
                    {todayEntry.probabilityPct}%
                  </span>
                </div>
                <p
                  data-testid="mirror-locked-commitment"
                  className="text-base font-medium text-[#F5F2EA]"
                >
                  “{todayEntry.commitment}”
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleCopyHash(todayEntry.integrityHash)}
                title={todayEntry.integrityHash}
                data-testid="mirror-hash-badge"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#F5F2EA]/12 bg-[#0A1020] px-2.5 font-mono text-[10.5px] text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
              >
                {copiedHash ? (
                  <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  #{todayEntry.integrityHash.slice(0, 8)}…{todayEntry.integrityHash.slice(-4)}
                </span>
              </button>
            </div>
          </div>

          {/* 20s Evening Review Controls */}
          <div className="grid gap-4 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-4 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F2EA]">
                <Moon className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                {isVi ? 'Kết quả thực tế (Chấm tối 20s)' : 'Actual outcome (20s review)'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mirror-done-yes"
                  aria-pressed={completed === true}
                  onClick={() => setCompleted(true)}
                  className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    completed === true
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 font-semibold'
                      : 'border-[#F5F2EA]/12 bg-[#0A1020] text-slate-300 hover:border-emerald-400/50'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{isVi ? 'Hoàn thành' : 'Completed'}</span>
                </button>
                <button
                  type="button"
                  data-testid="mirror-done-no"
                  aria-pressed={completed === false}
                  onClick={() => setCompleted(false)}
                  className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    completed === false
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200 font-semibold'
                      : 'border-[#F5F2EA]/12 bg-[#0A1020] text-slate-300 hover:border-rose-400/50'
                  }`}
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{isVi ? 'Chưa xong' : 'Not yet'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2 lg:col-span-4">
              <p className="text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Năng lượng thực tế (1–5)' : 'Actual energy (1–5)'}
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {RATING_LEVELS.map((r) => (
                  <button
                    key={r.val}
                    type="button"
                    data-testid={`mirror-energy-${r.val}`}
                    aria-pressed={energy === r.val}
                    onClick={() => setEnergy(r.val)}
                    className={`flex min-h-[42px] flex-col items-center justify-center rounded-lg border text-[10px] transition cursor-pointer ${
                      energy === r.val
                        ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913] font-semibold'
                        : 'border-[#F5F2EA]/10 bg-[#0A1020] text-slate-300 hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <span className="font-mono text-xs leading-none">{r.val}</span>
                    <span className="mt-0.5 leading-none">{isVi ? r.vi : r.en}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 lg:col-span-4">
              <p className="text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Độ tập trung thực tế (1–5)' : 'Actual focus (1–5)'}
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {RATING_LEVELS.map((r) => (
                  <button
                    key={r.val}
                    type="button"
                    data-testid={`mirror-focus-${r.val}`}
                    aria-pressed={focus === r.val}
                    onClick={() => setFocus(r.val)}
                    className={`flex min-h-[42px] flex-col items-center justify-center rounded-lg border text-[10px] transition cursor-pointer ${
                      focus === r.val
                        ? 'border-sky-300 bg-sky-400 text-[#060913] font-semibold'
                        : 'border-[#F5F2EA]/10 bg-[#0A1020] text-slate-300 hover:border-sky-300/40'
                    }`}
                  >
                    <span className="font-mono text-xs leading-none">{r.val}</span>
                    <span className="mt-0.5 leading-none">{isVi ? r.vi : r.en}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end lg:col-span-12">
              <div className="flex-1 space-y-1">
                <label htmlFor="mirror-note-input" className="block text-[11px] text-slate-400">
                  {isVi ? 'Ghi chú 1 dòng (tùy chọn)' : 'One-line note (optional)'}
                </label>
                <input
                  id="mirror-note-input"
                  type="text"
                  maxLength={160}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    isVi
                      ? 'Điều gì giúp bạn hoàn thành hoặc làm gián đoạn?'
                      : 'What helped or interrupted your focus?'
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#0A1020] px-3.5 text-xs text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60 focus:outline-none"
                />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {editingReview && (
                  <button
                    type="button"
                    onClick={() => setEditingReview(false)}
                    className="min-h-[42px] rounded-xl border border-[#F5F2EA]/15 px-3.5 text-xs text-slate-300 hover:text-[#F5F2EA] cursor-pointer"
                  >
                    {isVi ? 'Hủy' : 'Cancel'}
                  </button>
                )}
                <button
                  type="submit"
                  data-testid="mirror-review-submit"
                  className="btn-sheen min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-xs font-semibold text-[#060913] cursor-pointer whitespace-nowrap"
                >
                  {isVi ? 'Lưu đối chiếu' : 'Save Review'}
                </button>
              </div>
            </div>

            {reviewError && (
              <p className="inline-flex items-start gap-1.5 text-[11.5px] text-rose-300 lg:col-span-12">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{reviewError}</span>
              </p>
            )}
          </div>
        </form>
      )}

      {tab === 'today' && todayEntry && todayEntry.review && !editingReview && (
        <div
          data-testid="mirror-reviewed-summary"
          className="space-y-4 rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {todayEntry.review.completed ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {isVi ? 'Đã hoàn thành & đối chiếu' : 'Completed & reviewed'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    {isVi ? 'Đã đối chiếu (chưa hoàn thành)' : 'Reviewed (not completed)'}
                  </span>
                )}
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono text-[11px] text-slate-300">
                  #{todayEntry.integrityHash.slice(0, 8)}
                </span>
              </div>
              <p className="text-sm font-medium text-[#F5F2EA]">“{todayEntry.commitment}”</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-300">
                <span>
                  {isVi ? 'Dự báo:' : 'Confidence:'}{' '}
                  <strong className="font-mono text-[#F8E8B0]">{todayEntry.probabilityPct}%</strong>
                </span>
                <span>
                  {isVi ? 'Năng lượng:' : 'Energy:'}{' '}
                  <strong className="font-mono text-[#F5F2EA]">{todayEntry.review.energy}/5</strong>
                </span>
                <span>
                  {isVi ? 'Tập trung:' : 'Focus:'}{' '}
                  <strong className="font-mono text-[#F5F2EA]">{todayEntry.review.focus}/5</strong>
                </span>
                <span>
                  {todayEntry.goldenWindowLabel} ({todayEntry.goldenWindowTimeRange})
                </span>
              </div>
              {todayEntry.review.note && (
                <p className="text-xs italic text-slate-300">“{todayEntry.review.note}”</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startEditingReview}
                className="min-h-[36px] rounded-lg border border-[#F5F2EA]/15 px-3 text-xs text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
              >
                {isVi ? 'Sửa chấm tối' : 'Edit review'}
              </button>
              <button
                type="button"
                onClick={() => setTab('mirror')}
                className="min-h-[36px] rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] hover:bg-[#D4AF37]/20 cursor-pointer"
              >
                {isVi ? 'Xem Gương →' : 'Open Mirror →'}
              </button>
            </div>
          </div>

          {/* Honest progress meter */}
          <div className="space-y-1.5 border-t border-[#F5F2EA]/8 pt-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300">
                {stats.readyForInsights
                  ? isVi
                    ? 'Đủ dữ liệu thực nghiệm để xem tương quan & độ lệch tự tin.'
                    : 'Sufficient empirical data unlocked in Mirror view.'
                  : isVi
                  ? `Tiến độ mở khóa Gương thực nghiệm: ${stats.totalReviewed}/${MIRROR_MIN_DAYS_FOR_INSIGHTS} ngày`
                  : `Empirical Mirror progress: ${stats.totalReviewed}/${MIRROR_MIN_DAYS_FOR_INSIGHTS} days`}
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#E5C76B]">
                {progressPct}%
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#F5F2EA]/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-emerald-400 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMPIRICAL MIRROR & WEEKLY SUMMARY */}
      {tab === 'mirror' && (
        <div className="space-y-4">
          {!stats.readyForInsights ? (
            <div
              data-testid="mirror-insufficient-state"
              className="rounded-xl border border-[#D4AF37]/20 bg-[#060913]/75 p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2 text-sm font-semibold text-[#F8E8B0]">
                  <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                  <span>
                    {isVi
                      ? `Chưa đủ dữ liệu để kết luận (cần ≥ ${MIRROR_MIN_DAYS_FOR_INSIGHTS} ngày)`
                      : `Insufficient data for conclusions (need ≥ ${MIRROR_MIN_DAYS_FOR_INSIGHTS} days)`}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#E5C76B]">
                  {stats.totalReviewed} / {MIRROR_MIN_DAYS_FOR_INSIGHTS} {isVi ? 'ngày' : 'days'}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#F5F2EA]/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                {isVi
                  ? 'Hệ thống từ chối hiển thị chỉ số tương quan hoặc kết luận giờ tốt nhất khi mẫu nhỏ hơn 7 ngày đã đối chiếu — đảm bảo mọi con số bạn thấy đều là sự thật.'
                  : 'To keep every insight strictly honest, correlations, calibration bias, and best-window claims stay locked until you complete at least 7 reviewed days.'}
              </p>

              {/* Strictly factual tallies only */}
              <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
                {[
                  {
                    label: isVi ? 'Đã khóa sáng' : 'Morning locked',
                    val: String(stats.totalLocked),
                  },
                  {
                    label: isVi ? 'Đã chấm tối' : 'Reviewed days',
                    val: String(stats.totalReviewed),
                  },
                  {
                    label: isVi ? 'Chuỗi hiện tại' : 'Current streak',
                    val: `${stats.currentStreak} ${isVi ? 'ngày' : 'd'}`,
                  },
                  {
                    label: isVi ? '7 ngày qua' : 'Last 7 days',
                    val: `${stats.weeklyCompletedCount}/${stats.weeklyReviewedCount}`,
                  },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="rounded-lg border border-[#F5F2EA]/8 bg-[#0A1020]/70 px-3 py-2"
                  >
                    <p className="text-[10.5px] text-slate-400">{c.label}</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F5F2EA]">
                      {c.val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                  {isVi ? 'Điểm Brier (Thực nghiệm)' : 'Empirical Brier Score'}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]">
                  {stats.brierScore !== null ? stats.brierScore.toFixed(3) : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {isVi ? 'Gần 0 là dự báo chuẩn xác' : 'Closer to 0 means better accuracy'}
                </p>
              </div>

              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                  {isVi ? 'Hiệu chuẩn tự tin' : 'Confidence Calibration'}
                </p>
                <p className="mt-1 font-display text-xl font-semibold text-[#F5F2EA]">
                  {stats.calibrationBias === 'overconfident'
                    ? isVi
                      ? 'Tự tin cao'
                      : 'Overconfident'
                    : stats.calibrationBias === 'underconfident'
                    ? isVi
                      ? 'Thận trọng'
                      : 'Underconfident'
                    : isVi
                    ? 'Cân bằng'
                    : 'Balanced'}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                  {stats.avgProbabilityPct}% {isVi ? 'vs thực tế' : 'vs actual'}{' '}
                  {stats.completionRate !== null ? Math.round(stats.completionRate * 100) : 0}%
                </p>
              </div>

              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                  {isVi ? 'Tương quan Nhịp ↔ Tập trung' : 'Pulse ↔ Focus (r)'}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-300">
                  {stats.scoreFocusCorrelation !== null
                    ? `r = ${stats.scoreFocusCorrelation.toFixed(2)}`
                    : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {stats.scoreFocusCorrelation === null
                    ? isVi
                      ? 'Cần thêm biến thiên điểm ngày'
                      : 'Needs more daily score variance'
                    : stats.scoreFocusCorrelation >= 0.3
                    ? isVi
                      ? 'Đồng biến với năng lượng thực'
                      : 'Tracks real focus positively'
                    : isVi
                    ? 'Chưa thấy tương quan mạnh'
                    : 'Weak linear alignment so far'}
                </p>
              </div>

              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-slate-400">
                  {isVi ? 'Khung giờ hiệu quả nhất' : 'Best Observed Window'}
                </p>
                <p className="mt-1 font-display text-xl font-semibold text-emerald-300">
                  {stats.bestWindow ? stats.bestWindow.label : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {stats.bestWindow
                    ? `${stats.bestWindow.timeRange} · ${stats.bestWindow.avgFocus}/5 (${stats.bestWindow.count} ${
                        isVi ? 'lần' : 'x'
                      })`
                    : isVi
                    ? 'Cần ≥ 2 lần cùng khung giờ'
                    : 'Needs ≥ 2 logs in same window'}
                </p>
              </div>
            </div>
          )}

          {/* Recent 7-day Log + Weekly Share Action */}
          <div className="space-y-3 rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/65 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E5C76B]">
                {isVi ? 'Tuần qua của bạn (7 ngày gần nhất)' : 'Your Past 7 Days'}
              </h3>
              <button
                type="button"
                onClick={handleCopyWeekly}
                data-testid="mirror-copy-weekly-btn"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-[11px] font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
              >
                {copiedWeekly ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {copiedWeekly
                    ? isVi
                      ? 'Đã sao chép bản tin tuần'
                      : 'Weekly summary copied'
                    : isVi
                    ? 'Sao chép bản tin tuần'
                    : 'Copy weekly summary'}
                </span>
              </button>
            </div>

            {stats.weeklyEntries.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isVi
                  ? 'Chưa có khế ước nào trong 7 ngày gần nhất. Hãy khóa cam kết đầu tiên ở tab Hôm nay.'
                  : 'No commitments logged in the past 7 days yet. Seal your first one on the Today tab.'}
              </p>
            ) : (
              <ul className="divide-y divide-[#F5F2EA]/8">
                {stats.weeklyEntries.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-400">{item.dateIso}</span>
                        <span className="truncate font-medium text-[#F5F2EA]">
                          {item.commitment}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {item.goldenWindowLabel} ({item.goldenWindowTimeRange}) ·{' '}
                        <span className="font-mono">{item.probabilityPct}%</span> ·{' '}
                        <span className="font-mono">#{item.integrityHash.slice(0, 6)}</span>
                      </p>
                    </div>
                    <div className="shrink-0">
                      {item.review ? (
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                            item.review.completed ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {item.review.completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {item.review.completed ? (isVi ? 'Đạt' : 'Done') : isVi ? 'Chưa' : 'Miss'}{' '}
                            · E{item.review.energy}/F{item.review.focus}
                          </span>
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-sky-300">
                          {isVi ? 'Chờ chấm tối' : 'Pending review'}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
