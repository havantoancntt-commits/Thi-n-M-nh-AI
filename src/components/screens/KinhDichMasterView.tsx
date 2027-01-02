import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Coins,
  Compass,
  History,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  HEXAGRAMS_64,
  castIChingRandom,
  castMaiHoaByDateTime,
  getHexagramPalaceInfo,
  interpretIChingLines,
  tossThreeCoinsOnce,
  type IChingCastingResult,
  type LineValue,
} from '../../lib/calculations/iching';
import type { BirthProfile, Language, UserAccount } from '../../lib/types';
import { Panel, SectionHeader } from '../ui/Primitives';
import { ichingAudio, useIChingAudio } from '../../lib/audio/ichingAudio';
import { triggerGoldenBurstFromEvent } from '../ui/LuxuryEffects';
import { DailyHexagramWidget } from '../ui/DailyHexagramWidget';
import { PhysiognomyGratitudeCard } from '../ui/PhysiognomyGratitudeCard';
import { ICHING_HISTORY_STORAGE_KEY, idbMirrorSet } from '../../lib/pwa/appPrefs';

type CastMode = 'quick' | 'ritual-coins' | 'mai-hoa';

interface StoredCastRecord {
  id: string;
  question: string;
  method: string;
  lines: LineValue[];
  hexNumber: number;
  hexNameVi: string;
  castedAt: string;
}

const PALACE_FILTER_LIST = ['Tất cả', 'Càn', 'Khảm', 'Cấn', 'Chấn', 'Tốn', 'Ly', 'Khôn', 'Đoài'] as const;

function loadHistory(): StoredCastRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(ICHING_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 15) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: StoredCastRecord[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = items.slice(0, 15);
  const serialized = JSON.stringify(trimmed);
  try {
    window.localStorage.setItem(ICHING_HISTORY_STORAGE_KEY, serialized);
  } catch {
    // ignore quota errors
  }
  void idbMirrorSet(ICHING_HISTORY_STORAGE_KEY, serialized);
}

/** Minimalist antique bronze square-hole coin SVG */
function AntiqueBronzeCoin({
  face,
  spinning,
  index,
}: {
  face: 2 | 3;
  spinning: boolean;
  index: number;
}) {
  const isYang = face === 3;
  return (
    <div
      style={{
        perspective: '520px',
        animationDelay: `${index * 60}ms`,
      }}
      className="flex flex-col items-center gap-1.5"
    >
      <div
        className={`relative flex h-16 w-16 items-center justify-center rounded-full border-2 transition-transform duration-500 sm:h-20 sm:w-20 ${
          isYang
            ? 'border-[#F8E8B0] bg-[radial-gradient(circle_at_30%_30%,#F5D97D_0%,#B88D22_60%,#5B430C_100%)] shadow-[0_8px_28px_rgba(212,175,55,0.45)]'
            : 'border-[#94A3B8]/80 bg-[radial-gradient(circle_at_30%_30%,#70798A_0%,#3C4454_60%,#1B202A_100%)] shadow-[0_8px_20px_rgba(0,0,0,0.45)]'
        } ${spinning ? 'animate-spin' : ''}`}
      >
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <circle cx="32" cy="32" r="27" fill="none" stroke="rgba(255,244,200,0.38)" strokeWidth="1" />
          <rect
            x="23"
            y="23"
            width="18"
            height="18"
            rx="1.5"
            fill="#060913"
            stroke="rgba(248,232,176,0.75)"
            strokeWidth="1.6"
          />
          {isYang ? (
            <>
              <circle cx="32" cy="13" r="2.2" fill="rgba(255,245,204,0.85)" />
              <circle cx="32" cy="51" r="2.2" fill="rgba(255,245,204,0.85)" />
              <circle cx="13" cy="32" r="2.2" fill="rgba(255,245,204,0.85)" />
              <circle cx="51" cy="32" r="2.2" fill="rgba(255,245,204,0.85)" />
            </>
          ) : (
            <>
              <path d="M24 14 H40" stroke="rgba(226,232,240,0.72)" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M24 50 H40" stroke="rgba(226,232,240,0.72)" strokeWidth="2.2" strokeLinecap="round" />
            </>
          )}
        </svg>
      </div>
      <span className="font-mono text-[10.5px] font-medium text-slate-300">
        {isYang ? 'Ngửa (3)' : 'Úp (2)'}
      </span>
    </div>
  );
}

function HexagramBars({
  bits,
  movingIndices = [],
  compact = false,
}: {
  bits: string;
  movingIndices?: number[];
  compact?: boolean;
}) {
  return (
    <div
      className={`mx-auto flex flex-col ${compact ? 'w-20 gap-1.5 py-1' : 'w-32 gap-2 py-2'}`}
      aria-label={`Quẻ nhị phân ${bits}`}
    >
      {[5, 4, 3, 2, 1, 0].map((idx) => {
        const isYang = bits[idx] === '1';
        const isMoving = movingIndices.includes(idx + 1);
        const col = isMoving
          ? 'bg-gradient-to-r from-[#D4AF37] via-[#FFF0B8] to-[#D4AF37] shadow-[0_0_12px_rgba(229,199,107,0.7)]'
          : 'bg-[#F5F2EA]/88';
        return (
          <div
            key={idx}
            style={{ animationDelay: `${idx * 65}ms` }}
            className="animate-divination-line flex items-center gap-1.5"
          >
            {isYang ? (
              <div className={`${compact ? 'h-1.5' : 'h-2.5'} flex-1 rounded-sm ${col}`} />
            ) : (
              <div className={`flex flex-1 ${compact ? 'gap-1.5' : 'gap-2.5'}`}>
                <div className={`${compact ? 'h-1.5' : 'h-2.5'} flex-1 rounded-sm ${col}`} />
                <div className={`${compact ? 'h-1.5' : 'h-2.5'} flex-1 rounded-sm ${col}`} />
              </div>
            )}
            {!compact && (
              <span className="w-3 text-center font-mono text-[10px] text-[#F8E8B0]">
                {isMoving ? '●' : ''}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function KinhDichMasterView({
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
  const [castMode, setCastMode] = useState<CastMode>('quick');
  const [castKey, setCastKey] = useState(0);
  const [result, setResult] = useState<IChingCastingResult>(() =>
    interpretIChingLines([7, 8, 7, 9, 8, 7], 'Làm thế nào để giữ nhịp độ phát triển bền vững năm nay?')
  );
  const [browseQuery, setBrowseQuery] = useState('');
  const [palaceFilter, setPalaceFilter] = useState<string>('Tất cả');
  const [history, setHistory] = useState<StoredCastRecord[]>(() => loadHistory());

  // 3-Coin Ritual interactive state
  const [ritualLines, setRitualLines] = useState<LineValue[]>([]);
  const [lastFaces, setLastFaces] = useState<[2 | 3, 2 | 3, 2 | 3]>([3, 2, 3]);
  const [coinSpinning, setCoinSpinning] = useState(false);
  const spinTimerRef = useRef<number | null>(null);

  const { enabled: ritualAudioOn, toggle: toggleRitualAudio } = useIChingAudio();

  useEffect(() => {
    const syncVault = () => setHistory(loadHistory());
    window.addEventListener('tm:settings-vault-restored', syncVault);
    return () => {
      window.removeEventListener('tm:settings-vault-restored', syncVault);
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  const recordCast = (cast: IChingCastingResult) => {
    const entry: StoredCastRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: cast.question,
      method: cast.method,
      lines: cast.lines,
      hexNumber: cast.primaryHexagram.number,
      hexNameVi: cast.primaryHexagram.nameVi,
      castedAt: cast.castedAt,
    };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 15);
      saveHistory(next);
      return next;
    });
  };

  const handleQuickCast = (e?: React.MouseEvent<HTMLButtonElement>) => {
    const next = castIChingRandom(question || 'Chiêm nghiệm tình huống hiện tại');
    setResult(next);
    setCastKey((k) => k + 1);
    recordCast(next);
    ichingAudio.playQuickCastSequence({
      lines: next.lines,
      primaryElement: next.primaryHexagram.lowerTrigram.element,
      transformedElement: next.transformedHexagram.upperTrigram.element,
      hexagramNumber: next.primaryHexagram.number,
    });
    triggerGoldenBurstFromEvent(e, 'gold', 28);
  };

  const handleMaiHoaCast = (e?: React.MouseEvent<HTMLButtonElement>) => {
    const next = castMaiHoaByDateTime(new Date(), birth?.timezoneOffsetHours ?? 7, question);
    setResult(next);
    setCastKey((k) => k + 1);
    recordCast(next);
    ichingAudio.playQuickCastSequence({
      lines: next.lines,
      primaryElement: next.primaryHexagram.lowerTrigram.element,
      transformedElement: next.transformedHexagram.upperTrigram.element,
      hexagramNumber: next.primaryHexagram.number,
    });
    triggerGoldenBurstFromEvent(e, 'gold', 24);
  };

  const handleTossOneRitualLine = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (coinSpinning || ritualLines.length >= 6) return;
    const { faces, value } = tossThreeCoinsOnce();
    const lineIndex = ritualLines.length;
    setCoinSpinning(true);
    ichingAudio.playCoinToss(lineIndex);

    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(() => {
      setCoinSpinning(false);
      setLastFaces(faces);
      const updated = [...ritualLines, value];
      setRitualLines(updated);
      ichingAudio.playLineReveal(value, lineIndex, result.primaryHexagram.lowerTrigram.element);

      if (updated.length === 6) {
        const finalCast = interpretIChingLines(
          updated,
          question || 'Chiêm nghiệm theo nghi thức 3 đồng xu cổ',
          'Nghi thức 3 đồng xu (6 lượt gieo thủ công)'
        );
        setResult(finalCast);
        setCastKey((k) => k + 1);
        recordCast(finalCast);
        ichingAudio.playHexagramReveal({
          primaryElement: finalCast.primaryHexagram.lowerTrigram.element,
          transformedElement: finalCast.transformedHexagram.upperTrigram.element,
          hasMovingLines: finalCast.movingLineIndices.length > 0,
          hexagramNumber: finalCast.primaryHexagram.number,
        });
        triggerGoldenBurstFromEvent(e, 'gold', 30);
      }
    }, 460);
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

  const filteredHex = useMemo(() => {
    const q = browseQuery.trim().toLowerCase();
    return HEXAGRAMS_64.filter((h) => {
      if (palaceFilter !== 'Tất cả') {
        const pal = getHexagramPalaceInfo(`${h.lower}${h.upper}`);
        if (pal.palaceName !== palaceFilter) return false;
      }
      if (!q) return true;
      return (
        String(h.number) === q ||
        h.nameVi.toLowerCase().includes(q) ||
        h.nameEn.toLowerCase().includes(q)
      );
    });
  }, [browseQuery, palaceFilter]);

  return (
    <div className="space-y-6 pb-8">
      <SectionHeader
        eyebrow={isVi ? 'Chu Dịch · 64 Quẻ Văn Vương · Bát Cung Nạp Giáp' : 'I Ching · 64 Hexagrams · Eight-Palace Najia'}
        title={isVi ? 'Kinh Dịch' : 'I Ching'}
        subtitle={
          isVi
            ? 'Gieo quẻ bằng 3 đồng xu cổ (nhanh hoặc từng hào 3D), lập quẻ Mai Hoa theo giờ âm lịch thực, hiển thị đầy đủ Bát Cung, Nạp Giáp, Lục Thân, Thế–Ứng và 5 góc quẻ.'
            : 'Cast via CSPRNG quick cast, interactive 3D bronze coins, or real lunar Mai Hoa time method with full Eight-Palace Najia, Six Relations, and 5-hexagram geometry.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <DailyHexagramWidget lang={lang} user={user} birth={birth} />

      {/* Main Sacred Casting Stage */}
      <Panel beam className="space-y-5 p-5 sm:p-6">
        {/* Question + Mode Switcher + Sound Controls */}
        <div className="space-y-3">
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
            <div className="flex items-center gap-2">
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/80 p-1">
              {(
                [
                  { id: 'quick', labelVi: 'Gieo nhanh (1 chạm)', labelEn: 'Instant Cast', icon: RefreshCw },
                  { id: 'ritual-coins', labelVi: '3 Đồng Xu (6 lượt)', labelEn: '3-Coin Ritual', icon: Coins },
                  { id: 'mai-hoa', labelVi: 'Mai Hoa giờ thực', labelEn: 'Lunar Time Cast', icon: Clock },
                ] as Array<{ id: CastMode; labelVi: string; labelEn: string; icon: typeof RefreshCw }>
              ).map((m) => {
                const Icon = m.icon;
                const active = castMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`iching-mode-${m.id}`}
                    aria-pressed={active}
                    onClick={() => setCastMode(m.id)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[#D4AF37]/20 text-[#F8E8B0]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? m.labelVi : m.labelEn}</span>
                  </button>
                );
              })}
            </div>

            {castMode === 'quick' && (
              <button
                type="button"
                onClick={handleQuickCast}
                data-testid="iching-cast-btn"
                className="btn-sheen btn-tactile inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-sm font-semibold text-[#060913] shadow-[0_8px_24px_-8px_rgba(212,175,55,0.5)] whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Gieo quẻ mới' : 'Cast Hexagram'}</span>
              </button>
            )}

            {castMode === 'mai-hoa' && (
              <button
                type="button"
                onClick={handleMaiHoaCast}
                data-testid="iching-maihoa-btn"
                className="btn-sheen btn-tactile inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-sm font-semibold text-[#060913] shadow-[0_8px_24px_-8px_rgba(212,175,55,0.5)] whitespace-nowrap cursor-pointer"
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Lập quẻ theo giờ hiện tại' : 'Cast for Right Now'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive 3-Coin Ritual Deck */}
        {castMode === 'ritual-coins' && (
          <div
            data-testid="iching-ritual-stage"
            className="rounded-2xl border border-[#D4AF37]/30 bg-[radial-gradient(circle_at_center,#141C32_0%,#070B16_100%)] p-5 text-center space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#F8E8B0]">
                {isVi
                  ? ritualLines.length < 6
                    ? `Lượt gieo ${ritualLines.length + 1} / 6 — Hào ${ritualLines.length + 1} (từ dưới lên)`
                    : 'Hoàn tất 6 hào! Đã mở Quẻ Chủ bên dưới.'
                  : ritualLines.length < 6
                  ? `Toss ${ritualLines.length + 1} of 6 — Line ${ritualLines.length + 1}`
                  : 'All 6 lines complete!'}
              </span>
              {ritualLines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRitualLines([])}
                  className="text-[11px] text-slate-400 underline underline-offset-2 hover:text-[#F8E8B0] cursor-pointer"
                >
                  {isVi ? 'Gieo lại từ Hào 1' : 'Reset'}
                </button>
              )}
            </div>

            <div className="flex items-center justify-center gap-6 py-1 sm:gap-10">
              {lastFaces.map((f, idx) => (
                <AntiqueBronzeCoin key={idx} face={f} spinning={coinSpinning} index={idx} />
              ))}
            </div>

            {/* Live progress bar of 6 lines building bottom -> top */}
            <div className="mx-auto flex max-w-xs justify-center gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const v = ritualLines[i];
                const isMoving = v === 6 || v === 9;
                return (
                  <div
                    key={i}
                    className={`flex h-8 flex-1 flex-col items-center justify-center rounded-lg border font-mono text-[10px] ${
                      v === undefined
                        ? 'border-[#F5F2EA]/10 bg-[#060913]/60 text-slate-600'
                        : isMoving
                        ? 'border-[#D4AF37]/70 bg-[#D4AF37]/20 text-[#F8E8B0]'
                        : 'border-emerald-400/35 bg-emerald-950/30 text-emerald-200'
                    }`}
                  >
                    <span>H{i + 1}</span>
                    <span className="font-semibold">{v ?? '·'}</span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="iching-toss-btn"
              disabled={coinSpinning || ritualLines.length >= 6}
              onClick={handleTossOneRitualLine}
              className="btn-sheen inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-sm font-semibold text-[#060913] transition disabled:opacity-50 cursor-pointer"
            >
              <Coins className="h-4 w-4" aria-hidden="true" />
              <span>
                {ritualLines.length >= 6
                  ? isVi
                    ? 'Đã đủ 6 hào'
                    : 'Complete'
                  : coinSpinning
                  ? isVi
                    ? 'Đang tung đồng xu…'
                    : 'Tossing…'
                  : isVi
                  ? `Tung 3 đồng xu — Hào ${ritualLines.length + 1}`
                  : `Toss 3 Coins — Line ${ritualLines.length + 1}`}
              </span>
            </button>
          </div>
        )}

        {/* Eight-Palace Identity Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/22 bg-[#060913]/70 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-[#F8E8B0] font-semibold">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              {isVi
                ? `Cung ${result.eightPalace.palaceName} (${result.eightPalace.palaceElement})`
                : `${result.eightPalace.palaceName} Palace (${result.eightPalace.palaceElement})`}
            </span>
            <span className="text-slate-300">{result.eightPalace.generationLabel}</span>
            <span className="font-mono text-[11px] text-emerald-300">
              Thế: Hào {result.eightPalace.theLine} · Ứng: Hào {result.eightPalace.ungLine}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            {isVi ? `${result.yangCount} Dương / ${result.yinCount} Âm` : `${result.yangCount} Yang / ${result.yinCount} Yin`}
          </span>
        </div>

        {/* Main 3-Hexagram View */}
        <div key={castKey} className="grid gap-4 md:grid-cols-3">
          {[
            { label: isVi ? 'Quẻ Chủ' : 'Primary', hex: result.primaryHexagram, showMoving: true, accent: 'border-[#D4AF37]/40' },
            { label: isVi ? 'Quẻ Hỗ (nội tại)' : 'Nuclear', hex: result.nuclearHexagram, showMoving: false, accent: 'border-[#F5F2EA]/12' },
            { label: isVi ? 'Quẻ Biến (chuyển hóa)' : 'Transformed', hex: result.transformedHexagram, showMoving: false, accent: 'border-emerald-400/28' },
          ].map((block) => (
            <div
              key={block.label}
              className={`flex flex-col justify-between rounded-2xl border ${block.accent} bg-[#060913]/85 p-4 text-center`}
            >
              <div>
                <p className="text-xs font-medium text-[#E5C76B]">
                  {block.label} · #{block.hex.number}
                </p>
                <h3 className="mt-1 font-display text-2xl font-semibold text-[#F5F2EA]">
                  {block.hex.nameVi}
                </h3>
                <p className="text-xs text-slate-400">
                  {block.hex.upperTrigram.symbol} {block.hex.upperTrigram.nameVi} /{' '}
                  {block.hex.lowerTrigram.symbol} {block.hex.lowerTrigram.nameVi}
                </p>
                <div className="my-3">
                  <HexagramBars
                    bits={block.hex.bits}
                    movingIndices={block.showMoving ? result.movingLineIndices : []}
                  />
                </div>
                <p className="text-xs leading-relaxed text-slate-200">{block.hex.theme}</p>
              </div>
              <p className="mt-2.5 border-t border-[#F5F2EA]/8 pt-2.5 text-xs leading-relaxed text-slate-400">
                {block.hex.advice}
              </p>
            </div>
          ))}
        </div>

        {/* Canonical 6-Line Nạp Giáp / Lục Thân / Thế-Ứng Inspector Table */}
        <div className="rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/75 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
              {isVi ? 'Bảng 6 Hào Nạp Giáp · Lục Thân · Thế / Ứng' : '6-Line Najia · Six Relations · Host/Guest'}
            </h3>
            <span className="text-[11px] text-slate-400">
              {isVi ? 'Đọc từ dưới (Sơ hào) lên trên (Thượng hào)' : 'Bottom (Line 1) to Top (Line 6)'}
            </span>
          </div>
          <div className="space-y-1.5">
            {[...result.lineDetails].reverse().map((line) => (
              <div
                key={line.position}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                  line.isMoving
                    ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10'
                    : 'border-[#F5F2EA]/8 bg-[#0A1020]/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-[140px]">
                  <span className="w-16 font-semibold text-[#F8E8B0]">{line.positionSymbol}</span>
                  <span className="font-mono text-[11px] text-slate-300">
                    {line.isYang ? '━━━━━' : '━━ ━━'}
                  </span>
                  {line.isMoving && (
                    <span className="rounded bg-[#D4AF37]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#FFF0B8]">
                      Động ({line.value})
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="text-slate-200">{line.lucThan}</span>
                  <span className="text-slate-400">· {line.canChi} ({line.element})</span>
                  {line.roleBadge && (
                    <span
                      className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                        line.roleBadge === 'Thế'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-sky-500/20 text-sky-200'
                      }`}
                    >
                      {line.roleBadge}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Structural Duo: Quẻ Thác (Opposite) & Quẻ Tống (Inverse) */}
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              label: isVi ? 'Quẻ Thác (đối lập toàn phần Âm–Dương)' : 'Opposite Hexagram',
              hex: result.oppositeHexagram,
            },
            {
              label: isVi ? 'Quẻ Tống (lật ngược góc nhìn từ trên xuống)' : 'Inverse Hexagram',
              hex: result.reverseHexagram,
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                const lines = `${item.hex.lower}${item.hex.upper}`.split('').map((b) => (b === '1' ? 7 : 8) as LineValue);
                const next = interpretIChingLines(lines, `Đối chiếu ${item.label}: ${item.hex.nameVi}`, 'Chiếu góc nhìn cấu trúc quẻ');
                setResult(next);
                setCastKey((k) => k + 1);
                ichingAudio.playLibrarySelect(next.primaryHexagram.lowerTrigram.element, next.primaryHexagram.number);
              }}
              className="flex items-center gap-4 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5 text-left transition hover:border-[#D4AF37]/40 cursor-pointer"
            >
              <HexagramBars bits={item.hex.bits} compact />
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] text-[#E5C76B]">{item.label}</p>
                <p className="truncate font-display text-lg font-semibold text-[#F5F2EA]">
                  #{item.hex.number} · {item.hex.nameVi}
                </p>
                <p className="line-clamp-1 text-xs text-slate-400">{item.hex.theme}</p>
              </div>
            </button>
          ))}
        </div>

        <div className="space-y-1 border-t border-[#F5F2EA]/10 pt-3 text-xs">
          <p className="text-slate-300">
            <strong className="text-[#E5C76B]">{result.elementDynamic.relation}</strong> — {result.elementDynamic.note}
          </p>
          <p className="text-slate-400">
            {result.reflectionNote} — <span className="text-slate-500">{result.method}</span>
          </p>
        </div>
      </Panel>

      {/* Local Reflection History Vault */}
      {history.length > 0 && (
        <Panel className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Lịch sử quẻ đã gieo (lưu riêng trên máy)' : 'Saved Cast History (On-Device)'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                saveHistory([]);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F5F2EA]/12 px-2.5 py-1 text-[11px] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-200 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>{isVi ? 'Xóa lịch sử' : 'Clear'}</span>
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setResult(interpretIChingLines(item.lines, item.question, item.method));
                  setCastKey((k) => k + 1);
                }}
                className="rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/60 p-3 text-left text-xs transition hover:border-[#D4AF37]/40 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F8E8B0]">
                    #{item.hexNumber} · {item.hexNameVi}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(item.castedAt).toLocaleDateString(isVi ? 'vi-VN' : 'en-US')}
                  </span>
                </div>
                <p className="mt-1 truncate text-slate-300">{item.question}</p>
              </button>
            ))}
          </div>
        </Panel>
      )}

      {/* Enhanced 64-Hexagram Library with 8-Palace Filter */}
      <Panel className="space-y-4 p-5">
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

        <div className="flex flex-wrap gap-1.5">
          {PALACE_FILTER_LIST.map((pName) => (
            <button
              key={pName}
              type="button"
              onClick={() => setPalaceFilter(pName)}
              className={`min-h-[30px] rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                palaceFilter === pName
                  ? 'border-[#D4AF37]/55 bg-[#D4AF37]/16 text-[#F8E8B0]'
                  : 'border-[#F5F2EA]/10 bg-[#060913]/65 text-slate-400 hover:text-slate-200'
              }`}
            >
              {pName === 'Tất cả' ? (isVi ? 'Tất cả (64)' : 'All (64)') : isVi ? `Cung ${pName}` : pName}
            </button>
          ))}
        </div>

        <div className="grid max-h-[360px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {filteredHex.map((h) => {
            const pal = getHexagramPalaceInfo(`${h.lower}${h.upper}`);
            return (
              <button
                key={h.number}
                type="button"
                onClick={() => {
                  const lines = `${h.lower}${h.upper}`.split('').map((b) => (b === '1' ? 7 : 8) as LineValue);
                  const next = interpretIChingLines(lines, question || `Tìm hiểu quẻ ${h.nameVi}`, 'Tra cứu thư viện 64 quẻ');
                  setResult(next);
                  setCastKey((k) => k + 1);
                  ichingAudio.playLibrarySelect(next.primaryHexagram.lowerTrigram.element, next.primaryHexagram.number);
                }}
                className="rounded-xl border border-[#F5F2EA]/8 bg-[#060913]/60 p-3 text-left transition hover:border-[#D4AF37]/40 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-[#E5C76B]">#{h.number}</span>
                  <span className="text-slate-500">Cung {pal.palaceName} · {pal.generationLabel}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#F5F2EA]">{h.nameVi}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{h.theme}</p>
              </button>
            );
          })}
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
        bodyVi="Thư viện đủ 64 quẻ, Nghi thức 3 đồng xu cổ và âm thanh chuông xoay luôn miễn phí, không quảng cáo và không khóa tính năng. Đóng góp tự nguyện của bạn giúp duy trì máy chủ và cải tiến thuật toán."
        bodyEn="The 64-hexagram library, 3-coin ritual, and synthesized gong audio remain free and ad-free. Voluntary contributions help cover hosting and ongoing improvements."
        ariaLabelVi="Ủng hộ tự nguyện duy trì mục Kinh Dịch"
        ariaLabelEn="Voluntary support for I Ching module"
      />
    </div>
  );
}
