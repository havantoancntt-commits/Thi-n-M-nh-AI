import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Flame,
  History,
  Lock,
  Share2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BirthProfile, Language, ScreenId, UserAccount } from '../../lib/types';
import {
  castDailyHexagram,
  coinThrowToLineValue,
  computeDailyHexagramStats,
  computeDailyHexagramStorageKey,
  formatCountdownHhMmSs,
  formatDailyHexagramShareText,
  getDayCalendarContext,
  getDailyHexagramInsight,
  loadDailyHexagramRecords,
  msUntilLocalMidnight,
  saveDailyHexagramRecords,
  toLocalDateIso,
  type CoinThrow,
  type DailyHexagramRecord,
} from '../../lib/calculations/dailyHexagram';
import { renderDailyHexagramCardToCanvas } from '../../lib/share/dailyHexagramCard';
import { EpistemicText } from './Primitives';
import { ReadAloudButton } from './ReadAloudButton';
import { ichingAudio, useIChingAudio } from '../../lib/audio/ichingAudio';
import { triggerGoldenBurst } from './LuxuryEffects';

function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.getAttribute('data-reduce-motion') === 'true') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Authentic antique bronze coin with square center hole (Tiền xu cổ lỗ vuông). */
function AntiqueCoin({
  isYang,
  casting,
  delayMs = 0,
  lang,
}: {
  isYang: boolean;
  casting: boolean;
  delayMs?: number;
  lang: Language;
}) {
  const animClass = casting
    ? isYang
      ? 'animate-coin-yang'
      : 'animate-coin-yin'
    : isYang
    ? 'coin-show-yang'
    : 'coin-show-yin';

  return (
    <div className="coin-stage flex flex-col items-center gap-1.5">
      <div
        className={`coin-3d ${animClass}`}
        style={casting ? { animationDelay: `${delayMs}ms` } : undefined}
        aria-label={
          lang === 'vi'
            ? isYang
              ? 'Mặt Dương (3 điểm)'
              : 'Mặt Âm (2 điểm)'
            : isYang
            ? 'Yang face (3)'
            : 'Yin face (2)'
        }
      >
        {/* Front Face: Dương (3) — Brushed champagne-gold engraved coin */}
        <div
          className="coin-face flex items-center justify-center border-2 border-[#F8E8B0]/80 shadow-[0_10px_28px_-8px_rgba(212,175,55,0.65),inset_0_2px_6px_rgba(255,248,220,0.45)]"
          style={{
            background:
              'radial-gradient(circle at 32% 28%, #F8E8B0 0%, #D4AF37 48%, #8F6F1B 100%)',
          }}
        >
          <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
            <circle cx="40" cy="40" r="33" fill="none" stroke="#3D2B07" strokeOpacity="0.45" strokeWidth="1.2" />
            <circle cx="40" cy="40" r="29" fill="none" stroke="#FFF8DC" strokeOpacity="0.55" strokeWidth="0.8" strokeDasharray="2 3" />
            <rect x="29" y="29" width="22" height="22" rx="2" fill="#060913" stroke="#5A3E0A" strokeWidth="2.4" />
            <text x="40" y="21" textAnchor="middle" fill="#2A1D04" fontSize="11" fontWeight="700" fontFamily="serif">
              乾
            </text>
            <text x="40" y="67" textAnchor="middle" fill="#2A1D04" fontSize="11" fontWeight="700" fontFamily="serif">
              陽
            </text>
            <text x="16" y="44" textAnchor="middle" fill="#2A1D04" fontSize="9.5" fontWeight="700" fontFamily="monospace">
              III
            </text>
            <text x="64" y="44" textAnchor="middle" fill="#2A1D04" fontSize="9.5" fontWeight="700" fontFamily="monospace">
              III
            </text>
          </svg>
        </div>

        {/* Back Face: Âm (2) — Patina antique dark bronze coin */}
        <div
          className="coin-face coin-face-back flex items-center justify-center border-2 border-[#D4AF37]/65 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.8),inset_0_2px_6px_rgba(229,199,107,0.22)]"
          style={{
            background:
              'radial-gradient(circle at 35% 30%, #7C6635 0%, #3F3319 52%, #1C160B 100%)',
          }}
        >
          <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
            <circle cx="40" cy="40" r="33" fill="none" stroke="#E5C76B" strokeOpacity="0.4" strokeWidth="1.2" />
            <rect x="29" y="29" width="22" height="22" rx="2" fill="#060913" stroke="#D4AF37" strokeOpacity="0.65" strokeWidth="2.2" />
            <path d="M18 40 C22 24, 30 18, 40 18" fill="none" stroke="#E5C76B" strokeOpacity="0.55" strokeWidth="1.4" />
            <path d="M62 40 C58 56, 50 62, 40 62" fill="none" stroke="#E5C76B" strokeOpacity="0.55" strokeWidth="1.4" />
            <text x="40" y="68" textAnchor="middle" fill="#F8E8B0" fontSize="10.5" fontWeight="600" fontFamily="serif">
              陰
            </text>
            <text x="40" y="19" textAnchor="middle" fill="#F8E8B0" fontSize="10" fontWeight="600" fontFamily="monospace">
              II
            </text>
          </svg>
        </div>
      </div>
      <span className="font-mono text-[10.5px] tabular-nums text-slate-300">
        {casting
          ? '…'
          : isYang
          ? lang === 'vi'
            ? 'Dương · 3'
            : 'Yang · 3'
          : lang === 'vi'
          ? 'Âm · 2'
          : 'Yin · 2'}
      </span>
    </div>
  );
}

/** Crisp illuminated 6-line hexagram display (bottom Hào 1 -> top Hào 6). */
function IlluminatedHexagram({
  bits,
  movingIndices = [],
  visibleCount = 6,
  compact = false,
}: {
  bits: string;
  movingIndices?: number[];
  visibleCount?: number;
  compact?: boolean;
}) {
  const rows = [5, 4, 3, 2, 1, 0]; // render top (Hào 6) down to bottom (Hào 1)
  const moving = new Set(movingIndices);
  const hClass = compact ? 'h-1.5' : 'h-2.5';
  const wClass = compact ? 'w-14' : 'w-28';

  return (
    <div className="inline-flex flex-col items-center gap-1.5" role="img" aria-label={`Hexagram ${bits}`}>
      {rows.map((idx) => {
        const lineNum = idx + 1;
        const shown = lineNum <= visibleCount;
        const isYang = bits[idx] === '1';
        const isMoving = moving.has(lineNum);
        return (
          <div
            key={idx}
            className={`relative flex ${wClass} items-center justify-between gap-2 transition-opacity duration-300 ${
              shown ? 'animate-divination-line opacity-100' : 'opacity-15'
            }`}
          >
            {isYang ? (
              <span
                className={`${hClass} w-full rounded-[3px] ${
                  isMoving
                    ? 'bg-gradient-to-r from-[#D4AF37] via-[#FFF8DC] to-[#D4AF37] shadow-[0_0_14px_rgba(248,232,176,0.75)]'
                    : 'bg-gradient-to-r from-[#C8A12E] via-[#E5C76B] to-[#C8A12E]'
                }`}
              />
            ) : (
              <>
                <span
                  className={`${hClass} flex-1 rounded-[3px] ${
                    isMoving
                      ? 'bg-[#F8E8B0] shadow-[0_0_12px_rgba(248,232,176,0.65)]'
                      : 'bg-[#D4AF37]/85'
                  }`}
                />
                <span
                  className={`${hClass} flex-1 rounded-[3px] ${
                    isMoving
                      ? 'bg-[#F8E8B0] shadow-[0_0_12px_rgba(248,232,176,0.65)]'
                      : 'bg-[#D4AF37]/85'
                  }`}
                />
              </>
            )}
            {isMoving && !compact && (
              <span
                aria-hidden="true"
                className="absolute -right-4 h-2 w-2 rounded-full bg-[#F8E8B0] shadow-[0_0_10px_#F8E8B0]"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Shareable 1080x1350 PNG Hexagram Card Modal. */
function HexagramShareModal({
  open,
  record,
  lang,
  ownerName,
  onClose,
}: {
  open: boolean;
  record: DailyHexagramRecord;
  lang: Language;
  ownerName?: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sharedOk, setSharedOk] = useState(false);
  const isVi = lang === 'vi';

  useEffect(() => {
    if (!open) return;
    if (canvasRef.current) {
      renderDailyHexagramCardToCanvas(canvasRef.current, record, lang, ownerName);
    }
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, record, lang, ownerName, onClose]);

  if (!open) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `thien-menh-que-${record.dateIso}-no${record.result.primaryHexagram.number}.png`;
    a.click();
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (blob && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File(
          [blob],
          `que-ngay-${record.dateIso}.png`,
          { type: 'image/png' }
        );
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: isVi
              ? `Quẻ #${record.result.primaryHexagram.number} ${record.result.primaryHexagram.nameVi}`
              : `Daily Hexagram #${record.result.primaryHexagram.number}`,
            text: formatDailyHexagramShareText(record, lang, ownerName),
            files: [file],
          });
          setSharedOk(true);
          setTimeout(() => setSharedOk(false), 2000);
          return;
        }
      }
      handleDownload();
    } catch {
      handleDownload();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#03050B]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Thẻ Quẻ Kinh Dịch chia sẻ' : 'Shareable Daily Hexagram Card'}
      onClick={onClose}
    >
      <div
        className="animate-modal-pop flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-[#0A1020] shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D4AF37]/15 px-5 py-3.5">
          <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Thẻ Quẻ Hôm Nay (1080×1350)' : 'Daily Hexagram Card'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#F5F2EA]/10 hover:text-[#F5F2EA] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto bg-[#050810] p-4">
          <canvas
            ref={canvasRef}
            className="mx-auto aspect-[4/5] w-full max-w-[340px] rounded-2xl border border-[#D4AF37]/25 shadow-2xl"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[#D4AF37]/15 p-4">
          <button
            type="button"
            onClick={handleDownload}
            className="btn-sheen btn-tactile flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Tải ảnh PNG' : 'Download PNG'}</span>
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/35 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/12 cursor-pointer"
          >
            {sharedOk ? (
              <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            ) : (
              <Share2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{sharedOk ? (isVi ? 'Đã gửi' : 'Shared') : isVi ? 'Chia sẻ' : 'Share'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function DailyHexagramWidget({
  lang,
  user,
  birth,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  onNavigate?: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const storageKey = useMemo(
    () => computeDailyHexagramStorageKey(user?.id ?? null),
    [user?.id]
  );

  const [records, setRecords] = useState<DailyHexagramRecord[]>(() =>
    loadDailyHexagramRecords(storageKey)
  );
  const [now, setNow] = useState<Date>(() => new Date());
  const [question, setQuestion] = useState('');
  const [isCasting, setIsCasting] = useState(false);
  const [activeCoins, setActiveCoins] = useState<CoinThrow>([true, true, false]);
  const [revealedLines, setRevealedLines] = useState<number>(6);
  const [castRound, setCastRound] = useState(0);
  const [castingPreviewBits, setCastingPreviewBits] = useState<string>('111111');
  const [copiedText, setCopiedText] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const timersRef = useRef<number[]>([]);
  const { enabled: ritualAudioOn, toggle: toggleRitualAudio } = useIChingAudio();

  // Sync records if user switches account
  useEffect(() => {
    setRecords(loadDailyHexagramRecords(storageKey));
  }, [storageKey]);

  // Clear pending timers on unmount
  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  const todayCtx = useMemo(
    () => getDayCalendarContext(now, birth?.timezoneOffsetHours ?? 7),
    [now, birth?.timezoneOffsetHours]
  );
  const todayIso = toLocalDateIso(now);
  const todayRecord = useMemo(
    () => records.find((r) => r.dateIso === todayIso) ?? null,
    [records, todayIso]
  );
  const stats = useMemo(
    () => computeDailyHexagramStats(records, now),
    [records, now]
  );

  // Live countdown to midnight only while today's cast is locked
  useEffect(() => {
    if (!todayRecord) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [todayRecord]);

  const countdownLabel = useMemo(
    () => formatCountdownHhMmSs(msUntilLocalMidnight(now)),
    [now]
  );

  const handleDailyCast = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isCasting || todayRecord) return;

    const currentDate = new Date();
    const { record, records: updated, alreadyLocked } = castDailyHexagram({
      date: currentDate,
      existingRecords: records,
      question,
      tzOffsetHours: birth?.timezoneOffsetHours ?? 7,
    });

    if (alreadyLocked) {
      setRecords(updated);
      return;
    }

    // Immediate commit if user prefers reduced motion
    if (isReducedMotion()) {
      setRecords(updated);
      saveDailyHexagramRecords(storageKey, updated);
      setActiveCoins(record.coinThrows[5]);
      setRevealedLines(6);
      setQuestion('');
      ichingAudio.playHexagramReveal({
        primaryElement: record.result.primaryHexagram.lowerTrigram.element,
        transformedElement: record.result.transformedHexagram.upperTrigram.element,
        hasMovingLines: record.result.movingLineIndices.length > 0,
        hexagramNumber: record.result.primaryHexagram.number,
      });
      return;
    }

    // Clear old timers and run authentic 3D coin flip + bottom-to-top line illumination
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    ichingAudio.cancelSequence();

    const btnRect = e.currentTarget.getBoundingClientRect();
    const burstX = btnRect.left + btnRect.width / 2;
    const burstY = btnRect.top + btnRect.height / 2;
    setIsCasting(true);
    setRevealedLines(0);
    setCastingPreviewBits(record.result.primaryHexagram.bits);

    const primaryEl = record.result.primaryHexagram.lowerTrigram.element;
    const transformedEl = record.result.transformedHexagram.upperTrigram.element;

    // Animate 6 sequential throws building the hexagram from bottom (Hào 1) to top (Hào 6)
    const phases: { at: number; throwIdx: number; linesShown: number }[] = [
      { at: 0, throwIdx: 0, linesShown: 1 },
      { at: 360, throwIdx: 1, linesShown: 2 },
      { at: 720, throwIdx: 2, linesShown: 3 },
      { at: 1080, throwIdx: 3, linesShown: 4 },
      { at: 1420, throwIdx: 4, linesShown: 5 },
      { at: 1760, throwIdx: 5, linesShown: 6 },
    ];

    phases.forEach((p, idx) => {
      const tId = window.setTimeout(() => {
        const lineVal = record.result.lines[p.throwIdx];
        setActiveCoins(record.coinThrows[p.throwIdx]);
        setCastRound((r) => r + 1);
        setRevealedLines(p.linesShown);
        ichingAudio.playCoinToss(p.throwIdx);
        const chimeId = window.setTimeout(() => {
          ichingAudio.playLineReveal(lineVal, p.throwIdx, primaryEl);
        }, 125);
        timersRef.current.push(chimeId);

        if (idx === phases.length - 1) {
          const finishId = window.setTimeout(() => {
            setRecords(updated);
            saveDailyHexagramRecords(storageKey, updated);
            setIsCasting(false);
            setNow(new Date());
            setQuestion('');
            ichingAudio.playHexagramReveal({
              primaryElement: primaryEl,
              transformedElement: transformedEl,
              hasMovingLines: record.result.movingLineIndices.length > 0,
              hexagramNumber: record.result.primaryHexagram.number,
            });
            triggerGoldenBurst({ x: burstX, y: burstY, tint: 'gold', count: 26 });
          }, 480);
          timersRef.current.push(finishId);
        }
      }, p.at);
      timersRef.current.push(tId);
    });
  };

  const handleCopyShare = async () => {
    if (!todayRecord) return;
    const text = formatDailyHexagramShareText(
      todayRecord,
      lang,
      birth?.fullName || user?.fullName
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const insight = todayRecord ? getDailyHexagramInsight(todayRecord.result) : null;
  const primary = todayRecord?.result.primaryHexagram ?? null;
  const nuclear = todayRecord?.result.nuclearHexagram ?? null;
  const transformed = todayRecord?.result.transformedHexagram ?? null;
  const hasMoving = Boolean(todayRecord && todayRecord.result.movingLineIndices.length > 0);
  const currentLineSum = coinThrowToLineValue(activeCoins);
  const pastRecords = records.filter((r) => r.dateIso !== todayIso).slice(0, 7);

  return (
    <section
      aria-label={isVi ? 'Một Quẻ Kinh Dịch & Lời Răn Trong Ngày' : 'Daily One-Cast I Ching Ritual'}
      data-testid="daily-hexagram-widget"
      className="panel-luxury relative space-y-5 overflow-hidden rounded-2xl border border-[#D4AF37]/28 bg-gradient-to-br from-[#0D1426] via-[#080E1B] to-[#060913] p-5 sm:p-6"
    >
      {/* Top Unboxed Header Metadata */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D4AF37]/15 pb-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
            <span className="font-medium text-[#E5C76B]">
              {isVi ? 'Nghi thức 1 quẻ / ngày' : 'Daily One-Cast Ritual'}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{todayCtx.lunarDateLabel}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{todayCtx.dayPillarCanChi}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <EpistemicText kind="SYMBOLIC" lang={lang} />
          </div>
          <h2 className="font-display text-2xl font-semibold leading-tight text-[#F5F2EA] sm:text-3xl">
            {isVi
              ? 'Một Quẻ Kinh Dịch & Lời Răn Hôm Nay'
              : 'Your One Daily I Ching Cast'}
          </h2>
        </div>

        {/* Sacred Audio Toggle + Streak Counter + 7-Day Ritual Dots */}
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleRitualAudio}
              data-testid="daily-hexagram-audio-toggle"
              aria-pressed={ritualAudioOn}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                ritualAudioOn
                  ? 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#F8E8B0]'
                  : 'border-[#F5F2EA]/12 bg-[#060913]/65 text-slate-400 hover:text-slate-200'
              }`}
              title={
                isVi
                  ? 'Bật/tắt âm thanh nghi thức đồng xu & đại hồng chung'
                  : 'Toggle sacred bronze coin & temple gong ritual sound'
              }
            >
              {ritualAudioOn ? (
                <Volume2 className="h-3 w-3" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{ritualAudioOn ? (isVi ? 'Âm thiêng' : 'Sound On') : isVi ? 'Tắt âm' : 'Muted'}</span>
            </button>
            <span
              data-testid="daily-hexagram-streak"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-[#E5C76B]"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {stats.currentStreak} {isVi ? 'ngày liên tiếp' : 'd streak'}
            </span>
          </div>
          <div className="flex items-center gap-1" aria-label={isVi ? 'Lịch 7 ngày gieo quẻ' : 'Last 7 days'}>
            {stats.last7Days.map((d) => (
              <span
                key={d.dateIso}
                title={
                  d.record
                    ? `${d.dateIso} · #${d.record.result.primaryHexagram.number} ${d.record.result.primaryHexagram.nameVi}`
                    : d.dateIso
                }
                className={`h-2.5 w-4 rounded-[3px] transition ${
                  d.record
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0]'
                    : d.isToday
                    ? 'border border-dashed border-[#D4AF37]/60 bg-[#D4AF37]/10'
                    : 'bg-[#F5F2EA]/10'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* State A: Ready to Cast OR Live 3D Coin Ritual */}
      {!todayRecord ? (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <p className="text-sm leading-relaxed text-slate-300">
              {isVi
                ? 'Mỗi sáng chỉ gieo đúng một quẻ duy nhất theo 3 đồng xu cổ (CSPRNG) và 64 quẻ Văn Vương. Sau khi gieo, quẻ sẽ khóa đến 00:00 để giữ trọn sự tĩnh tâm chiêm nghiệm.'
                : 'Cast exactly one canonical I Ching hexagram each morning using three antique coins (CSPRNG). Once cast, it locks until midnight to preserve quiet focus.'}
            </p>
            <div className="space-y-2">
              <label
                htmlFor="daily-hex-question"
                className="block text-xs font-medium text-slate-300"
              >
                {isVi
                  ? 'Ý niệm hoặc câu hỏi trọng tâm hôm nay (tùy chọn)'
                  : 'Your focus question for today (optional)'}
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="daily-hex-question"
                  type="text"
                  maxLength={140}
                  disabled={isCasting}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    isVi
                      ? 'VD: Nên ưu tiên điều gì để giữ nhịp tốt hôm nay?'
                      : 'e.g. What deserves my calmest focus today?'
                  }
                  className="min-h-[46px] flex-1 rounded-xl border border-[#F5F2EA]/15 bg-[#060913]/90 px-4 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  disabled={isCasting}
                  onClick={handleDailyCast}
                  data-testid="daily-hexagram-cast-btn"
                  className="btn-sheen btn-tactile inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-sm font-semibold text-[#060913] shadow-[0_10px_28px_-10px_rgba(212,175,55,0.6)] disabled:opacity-75 whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {isCasting
                      ? isVi
                        ? 'Đang gieo 3 đồng xu…'
                        : 'Casting coins…'
                      : isVi
                      ? 'Gieo 1 quẻ hôm nay'
                      : 'Cast Today’s Hexagram'}
                  </span>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              {isVi
                ? 'Xác suất chuẩn cổ pháp: Lão Âm (6) 1/8 · Thiếu Dương (7) 3/8 · Thiếu Âm (8) 3/8 · Lão Dương (9) 1/8.'
                : 'Authentic 3-coin odds: Old Yin (6) 1/8 · Young Yang (7) 3/8 · Young Yin (8) 3/8 · Old Yang (9) 1/8.'}
            </p>
          </div>

          {/* Interactive 3D Antique Coin Stage */}
          <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#D4AF37]/18 bg-[#060913]/70 px-4 py-6 lg:col-span-5">
            <div className="flex items-center justify-center gap-4 sm:gap-5">
              {activeCoins.map((isYang, idx) => (
                <AntiqueCoin
                  key={`${castRound}-${idx}`}
                  isYang={isYang}
                  casting={isCasting}
                  delayMs={idx * 90}
                  lang={lang}
                />
              ))}
            </div>
            <div className="flex items-center gap-4 border-t border-[#F5F2EA]/8 pt-3.5">
              {isCasting ? (
                <>
                  <IlluminatedHexagram
                    bits={castingPreviewBits}
                    visibleCount={revealedLines}
                    compact
                  />
                  <div className="text-xs text-slate-300">
                    <p className="font-mono font-semibold text-[#F8E8B0]">
                      {isVi ? `Đang lập hào ${revealedLines}/6` : `Line ${revealedLines}/6`}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {isVi
                        ? `Tổng lần gieo: ${currentLineSum} điểm`
                        : `Current sum: ${currentLineSum}`}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-center text-xs text-slate-400">
                  {isVi
                    ? 'Chạm “Gieo 1 quẻ hôm nay” để tung 3 đồng xu cổ 3D'
                    : 'Press Cast to toss the three antique bronze coins'}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* State B: Revealed & Locked for Today */
        primary &&
        nuclear &&
        transformed &&
        insight && (
          <div className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
              {/* Primary Hexagram Centerpiece */}
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4AF37]/25 bg-[#060913]/80 px-5 py-6 text-center lg:col-span-4">
                <p className="font-mono text-[11px] tracking-[0.14em] text-[#E5C76B]">
                  {isVi ? 'QUẺ CHỦ' : 'PRIMARY'} · #{String(primary.number).padStart(2, '0')}
                </p>
                <div className="py-1 pr-3">
                  <IlluminatedHexagram
                    bits={primary.bits}
                    movingIndices={todayRecord.result.movingLineIndices}
                  />
                </div>
                <div>
                  <h3
                    data-testid="daily-hexagram-name"
                    className="font-display text-3xl font-semibold text-[#F5F2EA]"
                  >
                    {isVi ? primary.nameVi : primary.nameEn}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {primary.upperTrigram.symbol}{' '}
                    {isVi ? primary.upperTrigram.nameVi : primary.upperTrigram.nameEn} /{' '}
                    {primary.lowerTrigram.symbol}{' '}
                    {isVi ? primary.lowerTrigram.nameVi : primary.lowerTrigram.nameEn}
                    <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                    {isVi ? insight.elementPairVi : insight.elementPairEn}
                  </p>
                </div>
              </div>

              {/* Motto, Guidance & Secondary Hexagrams */}
              <div className="space-y-4 lg:col-span-8">
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
                    {isVi ? 'Lời răn hôm nay' : 'Daily Guidance'}
                  </p>
                  <blockquote className="font-display text-2xl italic leading-[1.38] text-[#F8E8B0] sm:text-[26px]">
                    “{isVi ? insight.mottoVi : insight.mottoEn}”
                  </blockquote>
                  <p className="text-sm leading-relaxed text-slate-300">
                    {primary.theme}{' '}
                    <span className="text-slate-400">
                      {isVi
                        ? insight.movingLineGuidanceVi
                        : insight.movingLineGuidanceEn}
                    </span>
                  </p>
                </div>

                {/* Compact Quẻ Hỗ & Quẻ Biến Reference Row */}
                <div className="grid gap-3 border-t border-[#F5F2EA]/8 pt-4 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/55 px-3.5 py-2.5">
                    <IlluminatedHexagram bits={nuclear.bits} compact />
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] tracking-wider text-slate-400">
                        {isVi ? 'QUẺ HỖ (NỘI TẠI)' : 'NUCLEAR'} · #{nuclear.number}
                      </p>
                      <p className="truncate font-display text-lg font-semibold text-[#F5F2EA]">
                        {isVi ? nuclear.nameVi : nuclear.nameEn}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/55 px-3.5 py-2.5">
                    <IlluminatedHexagram bits={transformed.bits} compact />
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] tracking-wider text-[#E5C76B]/90">
                        {hasMoving
                          ? isVi
                            ? 'QUẺ BIẾN (CHUYỂN HÓA)'
                            : 'TRANSFORMED'
                          : isVi
                          ? 'QUẺ TĨNH (BỀN VỮNG)'
                          : 'STILL HEXAGRAM'}{' '}
                        · #{transformed.number}
                      </p>
                      <p className="truncate font-display text-lg font-semibold text-[#F5F2EA]">
                        {isVi ? transformed.nameVi : transformed.nameEn}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    <strong className="font-medium text-slate-200">
                      {isVi ? 'Tự vấn:' : 'Reflect:'}
                    </strong>{' '}
                    {isVi ? insight.microReflectionVi : insight.microReflectionEn}
                  </span>
                </div>

                {/* Actions Row */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="btn-sheen btn-tactile inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] whitespace-nowrap cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? 'Tạo Thẻ Quẻ (PNG)' : 'Share Card (PNG)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyShare}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 px-3.5 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 whitespace-nowrap cursor-pointer"
                  >
                    {copiedText ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedText
                        ? isVi
                          ? 'Đã chép'
                          : 'Copied'
                        : isVi
                        ? 'Sao chép lời răn'
                        : 'Copy'}
                    </span>
                  </button>
                  <ReadAloudButton
                    text={formatDailyHexagramShareText(
                      todayRecord,
                      lang,
                      birth?.fullName || user?.fullName
                    )}
                    lang={lang}
                    labelVi="Nghe đọc quẻ"
                    labelEn="Listen"
                  />
                  <button
                    type="button"
                    data-testid="daily-hexagram-replay-gong"
                    onClick={() => {
                      if (!ritualAudioOn) toggleRitualAudio();
                      ichingAudio.playHexagramReveal({
                        primaryElement: todayRecord.result.primaryHexagram.lowerTrigram.element,
                        transformedElement: todayRecord.result.transformedHexagram.upperTrigram.element,
                        hasMovingLines: todayRecord.result.movingLineIndices.length > 0,
                        hexagramNumber: todayRecord.result.primaryHexagram.number,
                      });
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5F2EA]/14 px-3.5 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                    <span>{isVi ? 'Nghe chuông quẻ' : 'Hear Gong'}</span>
                  </button>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('kinh-dich')}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#F5F2EA]/12 px-3 text-xs font-medium text-slate-300 transition hover:border-[#D4AF37]/35 hover:text-[#F8E8B0] whitespace-nowrap cursor-pointer"
                    >
                      <span>{isVi ? 'Thư viện 64 quẻ' : '64 Hexagrams'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Lock & Midnight Countdown */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F2EA]/8 pt-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                <span>
                  {isVi
                    ? `Đã khóa quẻ ngày ${todayRecord.dateIso} · Câu hỏi: “${todayRecord.question}”`
                    : `Locked for ${todayRecord.dateIso} · “${todayRecord.question}”`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#E5C76B]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {isVi
                  ? `Quẻ mới mở sau ${countdownLabel}`
                  : `Next cast in ${countdownLabel}`}
              </span>
            </div>
          </div>
        )
      )}

      {/* Collapsible 7-Day Cast History */}
      {pastRecords.length > 0 && (
        <div className="border-t border-[#F5F2EA]/8 pt-3">
          <button
            type="button"
            onClick={() => setHistoryOpen((o) => !o)}
            className="flex w-full items-center justify-between text-xs font-medium text-slate-300 transition hover:text-[#F8E8B0] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              {isVi
                ? `Nhật ký quẻ gần đây (${pastRecords.length} ngày)`
                : `Recent casts (${pastRecords.length} days)`}
            </span>
            {historyOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {historyOpen && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {pastRecords.map((item) => (
                <div
                  key={item.dateIso}
                  className="flex items-center gap-3 rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/55 px-3 py-2.5"
                >
                  <IlluminatedHexagram bits={item.result.primaryHexagram.bits} compact />
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] tabular-nums text-slate-400">
                      {item.dateIso} · #{item.result.primaryHexagram.number}
                    </p>
                    <p className="truncate font-display text-base font-semibold text-[#F5F2EA]">
                      {isVi
                        ? item.result.primaryHexagram.nameVi
                        : item.result.primaryHexagram.nameEn}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {todayRecord && (
        <HexagramShareModal
          open={shareOpen}
          record={todayRecord}
          lang={lang}
          ownerName={birth?.fullName || user?.fullName}
          onClose={() => setShareOpen(false)}
        />
      )}
    </section>
  );
}
