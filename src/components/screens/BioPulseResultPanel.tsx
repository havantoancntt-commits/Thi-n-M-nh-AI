import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Check,
  Copy,
  HeartPulse,
  RotateCcw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Waves,
  X,
} from 'lucide-react';
import { Panel } from '../ui/Primitives';
import { showVisualToast } from '../ui/LuxuryEffects';
import type { FiveElement } from '../../lib/calculations/calendar';
import type { Language } from '../../lib/types';
import {
  buildPulseResultInsights,
  formatPulseSummaryText,
  type BioPulseRecord,
  type PulseComparison,
} from '../../lib/sensors/rppgPulse';

export function BioPulseResultPanel({
  record,
  history,
  comparison,
  favorableElement,
  lang,
  onOpenSanctuary,
  onMeasureAgain,
  onCloseInspect,
}: {
  record: BioPulseRecord;
  history: ReadonlyArray<BioPulseRecord>;
  comparison: PulseComparison | null;
  favorableElement: FiveElement;
  lang: Language;
  onOpenSanctuary: () => void;
  onMeasureAgain: () => void;
  onCloseInspect?: () => void;
}) {
  const isVi = lang === 'vi';
  const [copied, setCopied] = useState(false);

  const insights = useMemo(
    () => buildPulseResultInsights(record, history, favorableElement),
    [record, history, favorableElement]
  );

  const handleCopy = async () => {
    const text = formatPulseSummaryText(record, insights, lang);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showVisualToast({
        message: isVi ? 'Đã sao chép báo cáo nhịp tim.' : 'Copied pulse summary report.',
        tone: 'emerald',
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showVisualToast({
        message: isVi ? 'Không thể sao chép tự động trên trình duyệt này.' : 'Clipboard unavailable in this browser.',
        tone: 'gold',
      });
    }
  };

  const contextLabel =
    record.context === 'before-sanctuary'
      ? isVi ? 'Trước thiền' : 'Pre-Session'
      : record.context === 'after-sanctuary'
        ? isVi ? 'Sau thiền' : 'Post-Session'
        : isVi ? 'Chuẩn sáng' : 'Baseline';

  const gradeTone =
    insights.grade === 'A+'
      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
      : insights.grade === 'A'
        ? 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F8E8B0]'
        : insights.grade === 'B'
          ? 'border-sky-400/40 bg-sky-500/10 text-sky-200'
          : 'border-amber-400/40 bg-amber-500/10 text-amber-200';

  const ibiStats = useMemo(() => {
    if (insights.ibisMs.length < 3) return null;
    const min = Math.min(...insights.ibisMs);
    const max = Math.max(...insights.ibisMs);
    const span = Math.max(80, max - min);
    return { min, max, span };
  }, [insights.ibisMs]);

  const uncertaintyWidthPct = Math.min(18, ((record.uncertaintyBpm ?? 2) / 70) * 100 * 2);

  return (
    <Panel className="space-y-5 border-[#D4AF37]/35 bg-gradient-to-br from-[#0C1428] via-[#080E1E] to-[#060913]">
      {/* Executive Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${gradeTone}`}>
              <Award className="h-3 w-3" aria-hidden="true" />
              {isVi ? `Hạng ${insights.grade}` : `Grade ${insights.grade}`}
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5C76B]">
              {isVi ? 'Báo Cáo Kết Quả Chi Tiết' : 'Executive Pulse Dossier'}
            </span>
            <span className="font-mono text-[11px] text-slate-500">· {contextLabel}</span>
          </div>
          <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {record.bpm}
            {record.uncertaintyBpm ? (
              <span className="ml-1.5 font-mono text-sm font-normal text-slate-400">
                ±{record.uncertaintyBpm}
              </span>
            ) : null}{' '}
            <span className="font-mono text-sm font-normal text-slate-400">BPM</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="text-lg text-[#F8E8B0]">
              {isVi ? insights.zoneLabelVi : insights.zoneLabelEn}
            </span>
          </h3>
          <p className="font-mono text-[10.5px] text-slate-400">
            {new Date(record.createdAt).toLocaleString(isVi ? 'vi-VN' : 'en-US', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
            {' · '}
            {isVi ? `Tin cậy ${record.qualityPct}%` : `${record.qualityPct}% confidence`}
            {record.beatCount ? ` · ${record.beatCount} ${isVi ? 'nhịp' : 'beats'}` : ''}
            {record.durationSec ? ` · ${record.durationSec}s` : ''}
            {record.autoLocked ? (isVi ? ' · Tự động khóa' : ' · Auto-locked') : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép báo cáo' : 'Copy Report'}
          </button>
          <button
            type="button"
            onClick={onMeasureAgain}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {isVi ? 'Đo lượt mới' : 'Scan Again'}
          </button>
          {onCloseInspect && (
            <button
              type="button"
              onClick={onCloseInspect}
              aria-label={isVi ? 'Đóng báo cáo' : 'Close dossier'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-slate-400 transition hover:border-white/25 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Calibrated BPM Zone Spectrum */}
      <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#050811]/85 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F2EA]">
            <HeartPulse className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
            {isVi ? 'Thang vùng nhịp tim nghỉ (45–115 BPM)' : 'Resting Heart-Rate Zone Scale (45–115 BPM)'}
          </span>
          {insights.personalBaselineBpm !== null && (
            <span className="font-mono text-[10.5px] text-slate-400">
              {isVi
                ? `Chuẩn riêng TB: ${insights.personalBaselineBpm} BPM`
                : `Personal avg: ${insights.personalBaselineBpm} BPM`}
            </span>
          )}
        </div>

        <div className="relative pt-3 pb-1">
          <div className="h-2.5 w-full rounded-full bg-gradient-to-r from-sky-400/75 via-emerald-400/80 via-55% to-amber-400/85" />
          {/* Uncertainty bracket */}
          <div
            className="absolute top-[11px] h-3 rounded-full border border-[#F8E8B0]/60 bg-[#F8E8B0]/20"
            style={{
              left: `calc(${insights.zonePositionPct}% - ${uncertaintyWidthPct / 2}%)`,
              width: `${Math.max(2.5, uncertaintyWidthPct)}%`,
            }}
            aria-hidden="true"
          />
          {/* Personal baseline tick */}
          {insights.personalBaselinePositionPct !== null && (
            <div
              className="absolute top-1.5 h-5 w-0.5 bg-white/70"
              style={{ left: `${insights.personalBaselinePositionPct}%` }}
              title={isVi ? `Chuẩn riêng ${insights.personalBaselineBpm} BPM` : `Personal baseline ${insights.personalBaselineBpm} BPM`}
              aria-hidden="true"
            />
          )}
          {/* Active BPM marker */}
          <div
            className="absolute top-1 -translate-x-1/2"
            style={{ left: `${insights.zonePositionPct}%` }}
            aria-hidden="true"
          >
            <span className="block h-5 w-5 rounded-full border-2 border-[#050811] bg-[#F8E8B0] shadow-[0_0_12px_rgba(248,232,176,0.75)]" />
          </div>
          <div className="mt-2.5 grid grid-cols-4 font-mono text-[9.5px] text-slate-400 sm:text-[10px]">
            <span>{isVi ? '45 · Nghỉ sâu' : '45 · Deep'}</span>
            <span className="text-center">{isVi ? '60–72 · Cân bằng' : '60–72 · Calm'}</span>
            <span className="text-center">{isVi ? '73–85 · Năng động' : '73–85 · Alert'}</span>
            <span className="text-right">{isVi ? '86+ · Cao' : '86+ · High'}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          {isVi ? insights.zoneSummaryVi : insights.zoneSummaryEn}
        </p>
      </div>

      {/* 3-Column Intelligence Matrix */}
      <div className="grid gap-3 md:grid-cols-3">
        {/* HRV Balance */}
        <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#060913]/80 p-3.5">
          <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Hồi phục & HRV' : 'HRV & Recovery'}
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-sky-300">
            {record.rmssdMs !== null ? `${record.rmssdMs} ms` : '—'}
          </p>
          <p className="text-xs font-medium text-[#F5F2EA]">
            {isVi ? insights.hrvLabelVi : insights.hrvLabelEn}
          </p>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {isVi ? insights.hrvNoteVi : insights.hrvNoteEn}
          </p>
        </div>

        {/* IBI Rhythm Regularity + Mini Bar Chart */}
        <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#060913]/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
              {isVi ? 'Độ đều nhịp (IBI)' : 'Rhythm Regularity'}
            </p>
            <Activity className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-emerald-300">
            {insights.rhythmRegularityPct !== null ? `${insights.rhythmRegularityPct}%` : '—'}
          </p>
          <p className="text-xs font-medium text-[#F5F2EA]">
            {isVi ? insights.rhythmLabelVi : insights.rhythmLabelEn}
          </p>
          {ibiStats ? (
            <div className="flex h-8 items-end gap-1 pt-1" aria-label={isVi ? 'Biểu đồ khoảng cách giữa các nhịp' : 'Beat-to-beat interval bars'}>
              {insights.ibisMs.map((ms, idx) => {
                const hPct = Math.max(22, Math.round(((ms - ibiStats.min + 15) / (ibiStats.span + 25)) * 100));
                return (
                  <div
                    key={`${ms}-${idx}`}
                    title={`${ms} ms`}
                    className="flex-1 rounded-t-sm bg-gradient-to-t from-[#D4AF37]/45 to-emerald-300/80"
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-slate-400">
              {isVi
                ? 'Đo mới để lưu chi tiết chuỗi khoảng nhịp giữa từng đỉnh tâm thu.'
                : 'Take a new scan to record beat-to-beat interval timing bars.'}
            </p>
          )}
        </div>

        {/* Personal Baseline & Pre/Post Delta */}
        <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#060913]/80 p-3.5">
          <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Đối chiếu cá nhân' : 'Personal Context'}
          </p>
          {insights.deltaFromBaselineBpm !== null ? (
            <>
              <p
                className={`inline-flex items-center gap-1 font-mono text-2xl font-semibold tabular-nums ${
                  insights.deltaFromBaselineBpm <= 0 ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {insights.deltaFromBaselineBpm <= 0 ? (
                  <TrendingDown className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <TrendingUp className="h-5 w-5" aria-hidden="true" />
                )}
                {insights.deltaFromBaselineBpm > 0
                  ? `+${insights.deltaFromBaselineBpm}`
                  : insights.deltaFromBaselineBpm}{' '}
                BPM
              </p>
              <p className="text-xs font-medium text-[#F5F2EA]">
                {insights.deltaFromBaselineBpm <= -2
                  ? isVi ? 'Êm hơn chuẩn riêng của bạn' : 'Calmer than your baseline'
                  : insights.deltaFromBaselineBpm >= 2
                    ? isVi ? 'Cao hơn chuẩn riêng hôm nay' : 'Higher than your baseline'
                    : isVi ? 'Đúng quanh chuẩn riêng ổn định' : 'Right on your personal baseline'}
              </p>
            </>
          ) : (
            <>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]">
                {record.calmScore}/100
              </p>
              <p className="text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Điểm tĩnh tại ban đầu' : 'Initial Calm Index'}
              </p>
            </>
          )}
          <p className="text-[11px] leading-relaxed text-slate-400">
            {comparison
              ? isVi
                ? `So với lần trước (${comparison.reference.bpm} BPM): ${comparison.deltaBpm > 0 ? '+' : ''}${comparison.deltaBpm} BPM · Tĩnh tại ${comparison.deltaCalm > 0 ? '+' : ''}${comparison.deltaCalm}`
                : `Vs. prior (${comparison.reference.bpm} BPM): ${comparison.deltaBpm > 0 ? '+' : ''}${comparison.deltaBpm} BPM · Calm ${comparison.deltaCalm > 0 ? '+' : ''}${comparison.deltaCalm}`
              : isVi
                ? 'Lưu thêm 1–2 lượt đo để hệ thống xây chuẩn nền riêng cho bạn.'
                : 'Save 1–2 more scans to unlock your personal resting baseline.'}
          </p>
        </div>
      </div>

      {/* 3 Smart Action Recommendations */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-[#E5C76B]">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <h4 className="font-mono text-xs uppercase tracking-[0.12em]">
            {isVi ? 'Đề xuất cá nhân hóa từ phiên đo này' : 'Personalized Actions from This Reading'}
          </h4>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {insights.actions.map((action, idx) => (
            <div
              key={`${action.titleEn}-${idx}`}
              className="rounded-xl border border-[#D4AF37]/20 bg-[#060913]/75 p-3.5"
            >
              <p className="text-xs font-semibold text-[#F8E8B0]">
                {isVi ? action.titleVi : action.titleEn}
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                {isVi ? action.detailVi : action.detailEn}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Primary Handoff Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.07] px-4 py-3">
        <p className="text-xs text-slate-200">
          {isVi
            ? `Khuyến nghị thực hành ${insights.recommendedDurationMin} phút để hỗ trợ hạ nhẹ ~${insights.targetBpmDrop} BPM với hành ${favorableElement}.`
            : `Suggested ${insights.recommendedDurationMin}-minute session tuned to ${favorableElement} to gently ease ~${insights.targetBpmDrop} BPM.`}
        </p>
        <button
          type="button"
          onClick={onOpenSanctuary}
          className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 py-2 text-xs font-semibold text-[#060913] transition hover:brightness-110"
        >
          <Waves className="h-4 w-4" aria-hidden="true" />
          {isVi ? 'Mở Buồng Cộng Hưởng ngay' : 'Launch Sanctuary Now'}
        </button>
      </div>
    </Panel>
  );
}
