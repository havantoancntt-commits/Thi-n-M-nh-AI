import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookmarkCheck,
  Clock,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import {
  OdometerNumber,
  showVisualToast,
  triggerGoldenBurstFromEvent,
} from '../ui/LuxuryEffects';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { DailyPulseReport } from '../../lib/calculations/dailyPulse';
import type { BirthProfile, Language, ScreenId, UserAccount } from '../../lib/types';
import {
  ELEMENT_HARMONICS,
  FIVE_ELEMENTS_ORDER,
  SANCTUARY_MODES,
  computeBreathPhase,
  computeResonanceStats,
  formatTimerClock,
  getElementLabel,
  loadSanctuaryLogs,
  resolveResonanceProfile,
  saveSanctuaryLogs,
  type BreathPhaseSnapshot,
  type SanctuaryMix,
  type SanctuaryMode,
  type SanctuarySessionLog,
} from '../../lib/audio/resonanceSanctuary';
import { sanctuarySynth } from '../../lib/audio/sanctuarySynth';
import { consumeSanctuaryHandoff } from '../../lib/sensors/rppgPulse';
import type { FiveElement } from '../../lib/calculations/calendar';

function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.getAttribute('data-reduce-motion') === 'true') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function todayLocalIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function SanctuaryScreen({
  lang,
  user,
  birth,
  batTu,
  dailyPulse,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  dailyPulse: DailyPulseReport | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const localHour = useMemo(() => new Date().getHours(), []);

  const recommendation = useMemo(
    () => resolveResonanceProfile({ batTu, dailyPulse, localHour }),
    [batTu, dailyPulse, localHour]
  );

  const [mode, setMode] = useState<SanctuaryMode>(recommendation.mode);
  const [element, setElement] = useState<FiveElement>(recommendation.element);
  const [durationMin, setDurationMin] = useState<number>(
    SANCTUARY_MODES[recommendation.mode].defaultDurationMin
  );
  const [mix, setMix] = useState<SanctuaryMix>(SANCTUARY_MODES[recommendation.mode].defaultMix);

  useEffect(() => {
    const handoff = consumeSanctuaryHandoff();
    if (!handoff) return;
    setMode(handoff.mode);
    setElement(handoff.element);
    setDurationMin(SANCTUARY_MODES[handoff.mode].defaultDurationMin);
    setMix(SANCTUARY_MODES[handoff.mode].defaultMix);
    showVisualToast({
      message: isVi
        ? `Đã đồng bộ từ Cảm Biến Nhịp Tim (${handoff.bpm} BPM) → chế độ ${SANCTUARY_MODES[handoff.mode].labelVi}`
        : `Synced from Optical Pulse (${handoff.bpm} BPM) → ${SANCTUARY_MODES[handoff.mode].labelEn}`,
      tone: 'gold',
    });
  }, [isVi]);
  const [masterVolume, setMasterVolume] = useState<number>(0.85);
  const [reverbLevel, setReverbLevel] = useState<number>(0.42);
  const [breathBell, setBreathBell] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [completedBanner, setCompletedBanner] = useState<boolean>(false);

  // Real user calibration state (per-account localStorage)
  const [logs, setLogs] = useState<SanctuarySessionLog[]>(() => loadSanctuaryLogs(user?.id));
  const [calmBefore, setCalmBefore] = useState<number | null>(null);
  const [showLogForm, setShowLogForm] = useState<boolean>(false);
  const [calmAfter, setCalmAfter] = useState<number>(4);
  const [focusAfter, setFocusAfter] = useState<number>(4);
  const [note, setNote] = useState<string>('');

  const modeSpec = SANCTUARY_MODES[mode];
  const elSpec = ELEMENT_HARMONICS[element];
  const totalDurationSec = durationMin * 60;
  const remainingSec = Math.max(0, totalDurationSec - elapsedSec);

  const stats = useMemo(() => computeResonanceStats(logs), [logs]);

  const [breath, setBreath] = useState<BreathPhaseSnapshot>(() =>
    computeBreathPhase(0, modeSpec.cadence)
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const elapsedRef = useRef(elapsedSec);
  const modeRef = useRef(mode);
  const elementRef = useRef(element);
  const breathBellRef = useRef(breathBell);
  const lastCycleRef = useRef<number>(0);
  const runStartWallRef = useRef<number>(0);
  const baseElapsedRef = useRef<number>(0);
  const activeElementInitRef = useRef(false);

  isPlayingRef.current = isPlaying;
  elapsedRef.current = elapsedSec;
  modeRef.current = mode;
  elementRef.current = element;
  breathBellRef.current = breathBell;

  // Reload logs when switching signed-in user
  useEffect(() => {
    setLogs(loadSanctuaryLogs(user?.id));
  }, [user?.id]);

  // Sync default recommended element once when Bat Tu loads asynchronously
  useEffect(() => {
    if (!activeElementInitRef.current && batTu?.dayMaster?.favorableElements?.length) {
      activeElementInitRef.current = true;
      setElement(recommendation.element);
    }
  }, [batTu, recommendation.element]);

  // Stop WebAudio cleanly when leaving screen
  useEffect(() => {
    return () => {
      sanctuarySynth.stop();
    };
  }, []);

  // Push live mixer / volume / reverb / element / mode updates to synth
  useEffect(() => {
    if (!isPlaying) return;
    sanctuarySynth.updateConfig({
      element,
      mode,
      masterVolume: muted ? 0 : masterVolume,
      reverbLevel,
      mix,
    });
  }, [isPlaying, element, mode, masterVolume, reverbLevel, muted, mix]);

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      sanctuarySynth.stop();
      setIsPlaying(false);
      return;
    }
    if (elapsedRef.current >= durationMin * 60) {
      setElapsedSec(0);
      baseElapsedRef.current = 0;
    } else {
      baseElapsedRef.current = elapsedRef.current;
    }
    lastCycleRef.current = computeBreathPhase(
      baseElapsedRef.current,
      SANCTUARY_MODES[modeRef.current].cadence
    ).cycleIndex;
    setCompletedBanner(false);
    runStartWallRef.current = performance.now();
    sanctuarySynth.start({
      element: elementRef.current,
      mode: modeRef.current,
      masterVolume: muted ? 0 : masterVolume,
      reverbLevel,
      mix,
    });
    setIsPlaying(true);
  }, [durationMin, masterVolume, reverbLevel, muted, mix]);

  const handleReset = useCallback(() => {
    sanctuarySynth.stop();
    setIsPlaying(false);
    setElapsedSec(0);
    baseElapsedRef.current = 0;
    lastCycleRef.current = 0;
    setCompletedBanner(false);
    setBreath(computeBreathPhase(0, SANCTUARY_MODES[modeRef.current].cadence));
  }, []);

  const handleSelectMode = (nextMode: SanctuaryMode) => {
    if (nextMode === mode) return;
    const spec = SANCTUARY_MODES[nextMode];
    setMode(nextMode);
    setDurationMin(spec.defaultDurationMin);
    setMix(spec.defaultMix);
    setElapsedSec(0);
    baseElapsedRef.current = 0;
    lastCycleRef.current = 0;
    setCompletedBanner(false);
    setBreath(computeBreathPhase(0, spec.cadence));
  };

  const handleSelectElement = (nextEl: FiveElement) => {
    if (nextEl === element) return;
    setElement(nextEl);
    if (!isPlaying) {
      sanctuarySynth.playBowl(ELEMENT_HARMONICS[nextEl].octaveFreqHz, 0.78);
    }
  };

  // Spacebar shortcut for effortless Play / Pause when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  // Smooth session timer & breathing phase ticker
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const nextElapsed =
        baseElapsedRef.current + (performance.now() - runStartWallRef.current) / 1000;
      const target = durationMin * 60;
      if (nextElapsed >= target) {
        setElapsedSec(target);
        setBreath(computeBreathPhase(target, SANCTUARY_MODES[modeRef.current].cadence));
        sanctuarySynth.playBowl(ELEMENT_HARMONICS[elementRef.current].octaveFreqHz, 0.9);
        sanctuarySynth.stop();
        setIsPlaying(false);
        setCompletedBanner(true);
        setShowLogForm(true);
        showVisualToast({
          tone: 'emerald',
          message: isVi
            ? `Hoàn thành phiên ${durationMin} phút (${element}). Hãy ghi lại cảm nhận để hiệu chuẩn.`
            : `Completed ${durationMin}-minute ${getElementLabel(element, lang)} session. Log how you feel.`,
        });
        return;
      }
      setElapsedSec(nextElapsed);
      const snap = computeBreathPhase(nextElapsed, SANCTUARY_MODES[modeRef.current].cadence);
      if (breathBellRef.current && snap.cycleIndex > lastCycleRef.current) {
        lastCycleRef.current = snap.cycleIndex;
        sanctuarySynth.playBowl(ELEMENT_HARMONICS[elementRef.current].octaveFreqHz, 0.58);
      }
      setBreath(snap);
    }, 200);
    return () => window.clearInterval(interval);
  }, [isPlaying, durationMin, element, isVi, lang]);

  // High-DPI Sacred Geometry Breathing & Audio-Reactive Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let angle = 0;
    let lastTs = performance.now();

    const draw = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const size = Math.max(220, Math.floor(rect.width));
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const maxR = size * 0.44;
      const spec = ELEMENT_HARMONICS[elementRef.current];
      const cadence = SANCTUARY_MODES[modeRef.current].cadence;

      const playing = isPlayingRef.current;
      const reduced = isReducedMotion();
      const liveElapsed = playing
        ? baseElapsedRef.current + (ts - runStartWallRef.current) / 1000
        : elapsedRef.current;
      const phaseSnap = computeBreathPhase(liveElapsed, cadence);
      const energy = playing ? sanctuarySynth.getEnergyLevel() : 0;

      if (!reduced) {
        angle += dt * (playing ? 0.16 + energy * 0.25 : 0.045);
      }

      const breatheScale = reduced ? 0.82 : phaseSnap.radiusFactor;
      const coreR = maxR * (0.42 + breatheScale * 0.36 + energy * 0.06);

      // Ambient radial aura
      const aura = ctx.createRadialGradient(cx, cy, coreR * 0.15, cx, cy, maxR * 1.05);
      aura.addColorStop(0, spec.glowRgba);
      aura.addColorStop(0.55, 'rgba(212, 175, 55, 0.07)');
      aura.addColorStop(1, 'rgba(3, 6, 15, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // Outer horology bezel ring with 60 precision ticks
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, maxR, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 60; i += 1) {
        const theta = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const isMajor = i % 5 === 0;
        const inner = maxR - (isMajor ? 8 : 4);
        ctx.strokeStyle = isMajor ? 'rgba(229, 199, 107, 0.55)' : 'rgba(212, 175, 55, 0.2)';
        ctx.beginPath();
        ctx.moveTo(Math.cos(theta) * inner, Math.sin(theta) * inner);
        ctx.lineTo(Math.cos(theta) * maxR, Math.sin(theta) * maxR);
        ctx.stroke();
      }

      // Harmonic petal mandala rotating gently with Five-Element petal count
      ctx.rotate(angle);
      const petals = spec.petalCount;
      for (let p = 0; p < petals; p += 1) {
        const theta = (p / petals) * Math.PI * 2;
        ctx.save();
        ctx.rotate(theta);
        ctx.strokeStyle = p % 2 === 0 ? 'rgba(212, 175, 55, 0.42)' : spec.glowRgba;
        ctx.lineWidth = playing ? 1.2 : 0.9;
        ctx.beginPath();
        const px = coreR * 0.62;
        const py = coreR * 0.24;
        ctx.ellipse(px * 0.55, 0, px * 0.68, py, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Counter-rotating inner sacred triangle/polygon ring
      ctx.rotate(-angle * 1.6);
      ctx.strokeStyle = spec.accentHex;
      ctx.globalAlpha = playing ? 0.52 + energy * 0.3 : 0.32;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      const verts = petals;
      for (let v = 0; v <= verts; v += 1) {
        const a = (v / verts) * Math.PI * 2;
        const r = coreR * 0.78;
        if (v === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();

      // Luminous inner breathing orb
      const orbGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreR * 0.62);
      orbGrad.addColorStop(0, 'rgba(248, 232, 176, 0.16)');
      orbGrad.addColorStop(0.65, 'rgba(12, 20, 38, 0.76)');
      orbGrad.addColorStop(1, 'rgba(6, 9, 19, 0.92)');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = spec.accentHex;
      ctx.globalAlpha = 0.55 + energy * 0.35;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Subtle session progress arc on outer bezel
      const total = Math.max(1, durationMin * 60);
      const frac = Math.min(1, liveElapsed / total);
      if (frac > 0.002) {
        ctx.strokeStyle = '#E5C76B';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, maxR + 5, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      if (!reduced || playing) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [durationMin, element, mode, isPlaying]);

  const handleSaveSession = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const recordedSec = Math.max(30, Math.round(elapsedSec > 0 ? elapsedSec : durationMin * 60));
    const entry: SanctuarySessionLog = {
      id: `sc_${Date.now()}`,
      createdAt: new Date().toISOString(),
      dateIso: todayLocalIso(),
      mode,
      element,
      durationSec: recordedSec,
      calmBefore,
      calmAfter,
      focusAfter,
      note: note.trim().slice(0, 180) || undefined,
    };
    const next = [entry, ...logs].slice(0, 120);
    setLogs(next);
    saveSanctuaryLogs(next, user?.id);
    setShowLogForm(false);
    setNote('');
    setCompletedBanner(false);
    triggerGoldenBurstFromEvent(
      undefined,
      element === 'Mộc' ? 'emerald' : element === 'Thủy' ? 'sky' : 'gold',
      20
    );
    showVisualToast({
      tone: 'emerald',
      message: isVi
        ? `Đã lưu phiên ${getElementLabel(element, lang)} (${Math.max(1, Math.round(recordedSec / 60))} phút) vào thống kê hiệu chuẩn cá nhân.`
        : `Saved ${getElementLabel(element, lang)} session (${Math.max(1, Math.round(recordedSec / 60))} min) to your personal calibration log.`,
    });
  };

  const handleDeleteLog = (id: string) => {
    const next = logs.filter((item) => item.id !== id);
    setLogs(next);
    saveSanctuaryLogs(next, user?.id);
  };

  const updateMix = (key: keyof SanctuaryMix, value: number) => {
    setMix((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        eyebrow={isVi ? 'BUỒNG CỘNG HƯỞNG · NGŨ ÂM 432HZ' : 'LIVING SOUND & GEOMETRY SANCTUARY'}
        epistemic="SYMBOLIC"
        lang={lang}
        title={
          isVi
            ? 'Buồng Cộng Hưởng Ngũ Hành'
            : 'Five-Element Resonance Sanctuary'
        }
        subtitle={
          isVi
            ? 'Không gian âm thanh – hình học thiêng sinh tạo thời gian thực, tinh chỉnh từ Dụng Thần Bát Tự, Tiết Khí và Nhịp Ngày của bạn.'
            : 'Real-time procedural soundscape and sacred breathing geometry tuned from your balancing element, Solar Term, and daily rhythm.'
        }
        action={
          !birth ? (
            <button
              type="button"
              onClick={() => onNavigate('birth-input')}
              className="btn-ripple inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Đồng bộ Dụng Thần' : 'Sync Birth Element'}</span>
            </button>
          ) : undefined
        }
      />

      {/* Hero Chamber */}
      <Panel beam className="p-5 sm:p-7">
        <div className="grid items-center gap-7 lg:grid-cols-[minmax(0,400px)_1fr]">
          {/* Sacred Geometry Breathing Canvas */}
          <div className="relative mx-auto flex w-full max-w-[360px] flex-col items-center">
            <div className="relative aspect-square w-full">
              <canvas
                ref={canvasRef}
                data-testid="sanctuary-canvas"
                data-element={element}
                data-playing={isPlaying ? 'true' : 'false'}
                className="h-full w-full"
                aria-label={
                  isVi
                    ? `Hình học thiêng hành ${element} đang đồng bộ nhịp thở`
                    : `${getElementLabel(element, lang)} breathing sacred geometry canvas`
                }
              />
              {/* Center Breathing Cue Overlay */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E5C76B]">
                  {isPlaying
                    ? isVi
                      ? breath.labelVi
                      : breath.labelEn
                    : isVi
                    ? elSpec.noteVi.split('·')[0].trim()
                    : elSpec.noteEn.split('·')[0].trim()}
                </span>
                <div
                  data-testid="sanctuary-timer"
                  className="mt-1 font-display text-4xl font-semibold tracking-tight text-[#F5F2EA] sm:text-[42px]"
                >
                  <OdometerNumber value={formatTimerClock(remainingSec)} />
                </div>
                <span className="mt-1 font-mono text-[11px] tabular-nums text-slate-300">
                  {isPlaying
                    ? `${breath.phaseRemainingSec}s · ${modeSpec.binauralHz}Hz`
                    : `${elSpec.octaveFreqHz}Hz · ${modeSpec.cadence.inhale}-${modeSpec.cadence.holdIn}-${modeSpec.cadence.exhale}${modeSpec.cadence.holdOut ? `-${modeSpec.cadence.holdOut}` : ''}`}
                </span>
              </div>
            </div>
          </div>

          {/* Smart Context & Transport Controls */}
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold"
                  style={{
                    borderColor: `${elSpec.accentHex}55`,
                    color: elSpec.accentHex,
                    backgroundColor: 'rgba(10, 16, 32, 0.72)',
                  }}
                >
                  <Waves className="h-3.5 w-3.5" aria-hidden="true" />
                  <span data-testid="sanctuary-active-element">
                    {getElementLabel(element, lang)} · {elSpec.octaveFreqHz}Hz
                  </span>
                </span>
                {dailyPulse && (
                  <span className="rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-2.5 py-1 text-slate-300">
                    {isVi
                      ? `${dailyPulse.dayPillarCanChi} · ${dailyPulse.solarTermVi}`
                      : `${dailyPulse.dayPillarEn} · ${dailyPulse.solarTermVi}`}
                  </span>
                )}
              </div>

              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
                {isVi ? elSpec.qualityVi : elSpec.qualityEn}
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                {isVi ? recommendation.reasonVi : recommendation.reasonEn}
              </p>
            </div>

            {/* Pre-session Calm Rating */}
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/55 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {isVi
                    ? 'Độ bình tĩnh trước phiên (tùy chọn để đo mức cải thiện thật)'
                    : 'Calm before session (optional to track your real delta)'}
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCalmBefore((prev) => (prev === n ? null : n))}
                      aria-label={`${isVi ? 'Mức bình tĩnh' : 'Calm level'} ${n}`}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-mono transition cursor-pointer ${
                        calmBefore === n
                          ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F8E8B0]'
                          : 'border-[#F5F2EA]/12 bg-[#0A1020]/70 text-slate-400 hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Primary Transport Row */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="sanctuary-play-btn"
                onClick={handleTogglePlay}
                className="btn-magnetic btn-ripple inline-flex min-h-[46px] items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#E5C76B] via-[#D4AF37] to-[#B89228] px-6 text-sm font-semibold text-[#060913] shadow-[0_12px_32px_rgba(212,175,55,0.28)] transition hover:brightness-105 cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    <span>{isVi ? 'Tạm dừng' : 'Pause'}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {elapsedSec > 0 && elapsedSec < totalDurationSec
                        ? isVi
                          ? 'Tiếp tục'
                          : 'Resume'
                        : isVi
                        ? 'Bắt đầu cộng hưởng'
                        : 'Start Resonance'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="sanctuary-reset-btn"
                onClick={handleReset}
                className="btn-ripple inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020]/75 px-4 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Đặt lại' : 'Reset'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sanctuarySynth.playBowl(elSpec.octaveFreqHz, 0.88);
                }}
                className="btn-ripple inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/18 cursor-pointer"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Thử chuông trầm' : 'Deep Bowl'}</span>
              </button>

              <button
                type="button"
                data-testid="sanctuary-log-toggle"
                onClick={() => setShowLogForm((v) => !v)}
                className="btn-ripple inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20 cursor-pointer"
              >
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Ghi cảm nhận' : 'Log Session'}</span>
              </button>
            </div>

            {/* Master Volume */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? (isVi ? 'Bật âm lượng' : 'Unmute') : isVi ? 'Tắt tiếng' : 'Mute'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
              >
                {muted || masterVolume === 0 ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : masterVolume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setMasterVolume(v);
                  if (v > 0 && muted) setMuted(false);
                }}
                aria-label={isVi ? 'Âm lượng tổng' : 'Master volume'}
                className="h-1.5 w-full max-w-[260px] cursor-pointer appearance-none rounded-full bg-[#1C263B] accent-[#D4AF37]"
              />
              <span className="font-mono text-xs tabular-nums text-slate-400">
                {Math.round((muted ? 0 : masterVolume) * 100)}%
              </span>
            </div>

            {completedBanner && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-100">
                {isVi
                  ? 'Phiên đã hoàn tất. Bạn có thể lưu cảm nhận bên dưới để hệ thống tìm ra tần số hiệu quả nhất với cơ thể.'
                  : 'Session complete. Log your state below so the app learns which element serves you best.'}
              </div>
            )}
          </div>
        </div>
      </Panel>

      {/* Session Calibration Check-In Drawer */}
      {showLogForm && (
        <Panel className="border-[#D4AF37]/35 p-5">
          <form onSubmit={handleSaveSession} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Ghi nhận cảm nhận thật sau phiên' : 'Record Real Post-Session State'}
              </h3>
              <button
                type="button"
                onClick={() => setShowLogForm(false)}
                className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs text-slate-300">
                  {isVi ? 'Độ bình tĩnh sau phiên (1–5)' : 'Calmness after (1–5)'}
                </p>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      data-testid={`calm-after-${n}`}
                      onClick={() => setCalmAfter(n)}
                      className={`h-9 flex-1 rounded-lg border font-mono text-xs transition cursor-pointer ${
                        calmAfter === n
                          ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F8E8B0]'
                          : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-slate-300">
                  {isVi ? 'Độ tỉnh táo / tập trung (1–5)' : 'Clarity / Focus after (1–5)'}
                </p>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      data-testid={`focus-after-${n}`}
                      onClick={() => setFocusAfter(n)}
                      className={`h-9 flex-1 rounded-lg border font-mono text-xs transition cursor-pointer ${
                        focusAfter === n
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                          : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400 hover:border-emerald-400/40'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={180}
                placeholder={
                  isVi
                    ? 'Ghi chú ngắn (tùy chọn): vd. đầu óc nhẹ hơn, làm việc sâu tốt...'
                    : 'Optional short note: e.g. calmer shoulders, deep focus...'
                }
                className="flex-1 rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/75 px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60 focus:outline-none"
              />
              <button
                type="submit"
                data-testid="sanctuary-save-log"
                className="btn-ripple inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap"
              >
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Lưu phiên cảm nhận' : 'Save Check-In'}</span>
              </button>
            </div>
          </form>
        </Panel>
      )}

      {/* Mode Selection */}
      <div className="grid gap-4 md:grid-cols-3">
        {(['focus', 'reset', 'sleep'] as SanctuaryMode[]).map((m) => {
          const spec = SANCTUARY_MODES[m];
          const active = mode === m;
          const isRec = recommendation.mode === m;
          return (
            <button
              key={m}
              type="button"
              data-testid={`sanctuary-mode-${m}`}
              onClick={() => handleSelectMode(m)}
              className={`panel-luxury tilt-luxury flex flex-col justify-between gap-3 rounded-2xl border p-5 text-left transition cursor-pointer ${
                active
                  ? 'border-[#D4AF37]/70 bg-[#10192D]/95 shadow-[0_14px_34px_rgba(212,175,55,0.14)]'
                  : 'border-[#D4AF37]/16 bg-[#0A1020]/82 hover:border-[#D4AF37]/42'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5C76B]">
                    <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                    {spec.cadence.inhale}-{spec.cadence.holdIn}-{spec.cadence.exhale}
                    {spec.cadence.holdOut ? `-${spec.cadence.holdOut}` : ''}
                  </span>
                  {isRec && (
                    <span className="text-[10.5px] font-medium text-emerald-300">
                      {isVi ? 'Hợp giờ này' : 'Suggested now'}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                  {isVi ? spec.labelVi : spec.labelEn}
                </h3>
                <p className="text-xs leading-relaxed text-slate-300">
                  {isVi ? spec.subtitleVi : spec.subtitleEn}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {spec.durationsMin.map((min) => (
                  <span
                    key={min}
                    onClick={(evt) => {
                      evt.stopPropagation();
                      if (mode !== m) handleSelectMode(m);
                      setDurationMin(min);
                      setElapsedSec(0);
                      baseElapsedRef.current = 0;
                    }}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums transition ${
                      active && durationMin === min
                        ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F8E8B0]'
                        : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/45'
                    }`}
                  >
                    {min}m
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Element Tuning + Layer Mixer */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Ngũ Âm · Điều chỉnh theo Hành' : 'Five-Element Harmonic Tuning'}
            </h3>
            <span className="font-mono text-[11px] text-slate-400">A = 432Hz</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {FIVE_ELEMENTS_ORDER.map((el) => {
              const spec = ELEMENT_HARMONICS[el];
              const active = element === el;
              const isRec = recommendation.element === el;
              return (
                <button
                  key={el}
                  type="button"
                  data-testid={`sanctuary-element-${el}`}
                  onClick={() => handleSelectElement(el)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition cursor-pointer ${
                    active
                      ? 'bg-[#10192E]'
                      : 'border-[#F5F2EA]/10 bg-[#060913]/55 hover:border-[#D4AF37]/40'
                  }`}
                  style={active ? { borderColor: spec.accentHex } : undefined}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="text-sm font-semibold"
                      style={{ color: spec.accentHex }}
                    >
                      {getElementLabel(el, lang)}
                    </span>
                    {isRec && (
                      <span
                        className="h-2 w-2 rounded-full bg-emerald-400"
                        title={isVi ? 'Hành đề xuất cho bạn' : 'Recommended balancing element'}
                      />
                    )}
                  </div>
                  <span className="font-mono text-[10.5px] tabular-nums text-slate-400">
                    {spec.octaveFreqHz}Hz
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {isVi
              ? `Âm sắc hiện tại: ${elSpec.noteVi} · Nền thiên nhiên: ${elSpec.natureVi}. Bấm trực tiếp để nghe chuông thử hoặc chuyển tần số mượt mà.`
              : `Active scale: ${elSpec.noteEn} · Bed texture: ${elSpec.natureEn}. Click any element to audition its harmonic bowl.`}
          </p>
        </Panel>

        <Panel className="space-y-4 p-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Bàn trộn lớp âm thanh' : 'Soundscape Layer Mixer'}
            </h3>
          </div>
          <div className="space-y-3">
            {[
              {
                key: 'harmony' as const,
                label: isVi ? 'Hòa âm Ngũ Cung' : 'Harmonic Drone',
                hint: isVi ? elSpec.noteVi : elSpec.noteEn,
              },
              {
                key: 'nature' as const,
                label: isVi ? 'Nền thiên nhiên' : 'Ambient Texture',
                hint: isVi ? elSpec.natureVi : elSpec.natureEn,
              },
              {
                key: 'chimes' as const,
                label: isVi ? 'Chuông xoay điểm nhịp' : 'Singing Bowl Chimes',
                hint: isVi ? 'Gõ ngẫu nhiên theo thang Ngũ Âm' : 'Gentle pentatonic intervals',
              },
              {
                key: 'binaural' as const,
                label: isVi ? 'Sóng não nhẹ (tai nghe)' : 'Binaural Pulse (headphones)',
                hint: isVi ? modeSpec.binauralLabelVi : modeSpec.binauralLabelEn,
              },
            ].map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F5F2EA]">{row.label}</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(mix[row.key] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={mix[row.key]}
                  onChange={(e) => updateMix(row.key, parseFloat(e.target.value))}
                  aria-label={row.label}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#1C263B] accent-[#D4AF37]"
                />
                <p className="text-[11px] text-slate-400">{row.hint}</p>
              </div>
            ))}

            {/* Hall Reverb Slider */}
            <div className="space-y-1 border-t border-[#F5F2EA]/8 pt-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#F5F2EA]">
                  {isVi ? 'Độ vang thiền đường' : 'Hall Reverb'}
                </span>
                <span className="font-mono tabular-nums text-slate-400">
                  {Math.round(reverbLevel * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                data-testid="sanctuary-reverb-slider"
                value={reverbLevel}
                onChange={(e) => setReverbLevel(parseFloat(e.target.value))}
                aria-label={isVi ? 'Độ vang thiền đường' : 'Hall reverb'}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#1C263B] accent-[#D4AF37]"
              />
              <p className="text-[11px] text-slate-400">
                {isVi
                  ? 'Không gian vang ấm 3,2 giây giúp tiếng chuông ngân dài, không gắt'
                  : 'Warm 3.2s cedar hall tail so bowls bloom without harshness'}
              </p>
            </div>

            {/* Optional Breath-Cycle Inhale Bell Toggle */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#F5F2EA]">
                  {isVi ? 'Chuông nhắc nhịp hít' : 'Breath-cycle bowl cue'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {isVi
                    ? 'Điểm một tiếng chuông trầm êm mỗi đầu chu kỳ thở'
                    : 'Soft deep bowl chime at the start of every inhale cycle'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={breathBell}
                data-testid="sanctuary-breath-bell"
                onClick={() => setBreathBell((v) => !v)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition cursor-pointer ${
                  breathBell
                    ? 'border-[#D4AF37]/80 bg-[#D4AF37]/30'
                    : 'border-[#F5F2EA]/15 bg-[#060913]/80'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full transition ${
                    breathBell
                      ? 'translate-x-6 bg-[#F8E8B0]'
                      : 'translate-x-1 bg-slate-400'
                  }`}
                />
              </button>
            </div>
          </div>
        </Panel>
      </div>

      {/* Real Personal Calibration History */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Hiệu chuẩn cá nhân (Dữ liệu thật)' : 'Personal Calibration (Real Logged Data)'}
            </h3>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Chỉ thống kê từ các phiên bạn thực sự ghi nhận — không hiển thị số liệu giả lập.'
                : 'Computed strictly from sessions you log yourself — zero fabricated metrics.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
            <Clock className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span data-testid="sanctuary-total-sessions">
              {stats.totalSessions}{' '}
              {isVi ? 'phiên' : stats.totalSessions === 1 ? 'session' : 'sessions'}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5">
            <p className="text-[11px] text-slate-400">{isVi ? 'Tổng phút tĩnh tâm' : 'Total Minutes'}</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">
              {stats.totalMinutes}
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5">
            <p className="text-[11px] text-slate-400">{isVi ? 'Bình tĩnh trung bình' : 'Avg Calmness'}</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F8E8B0]">
              {stats.avgCalmAfter !== null ? `${stats.avgCalmAfter}/5` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5">
            <p className="text-[11px] text-slate-400">{isVi ? 'Mức cải thiện' : 'Calm Delta'}</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-300">
              {stats.avgCalmDelta !== null
                ? `${stats.avgCalmDelta >= 0 ? '+' : ''}${stats.avgCalmDelta}`
                : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5">
            <p className="text-[11px] text-slate-400">{isVi ? 'Hành hợp nhất' : 'Best Observed Element'}</p>
            <p className="mt-1 font-display text-xl font-semibold text-[#F5F2EA]">
              {stats.bestElement ? getElementLabel(stats.bestElement.element, lang) : '—'}
            </p>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4AF37]/25 bg-[#060913]/45 px-4 py-6 text-center text-xs text-slate-400">
            {isVi
              ? 'Chưa có phiên nào được lưu. Hoàn thành 1 phiên 3 phút hoặc bấm “Ghi cảm nhận” để bắt đầu đo hiệu quả riêng của bạn.'
              : 'No logged sessions yet. Complete a 3-minute reset or click “Log Session” to start measuring what genuinely works for you.'}
          </div>
        ) : (
          <div className="divide-y divide-[#F5F2EA]/8 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/45">
            {logs.slice(0, 8).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-semibold"
                      style={{ color: ELEMENT_HARMONICS[entry.element].accentHex }}
                    >
                      {getElementLabel(entry.element, lang)}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-200">
                      {isVi ? SANCTUARY_MODES[entry.mode].labelVi : SANCTUARY_MODES[entry.mode].labelEn}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.max(1, Math.round(entry.durationSec / 60))}m
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">{entry.dateIso}</span>
                  </div>
                  {entry.note && <p className="truncate text-slate-300">{entry.note}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums text-[#F8E8B0]">
                    {isVi ? 'Tĩnh' : 'Calm'}{' '}
                    {entry.calmBefore !== null ? `${entry.calmBefore}→${entry.calmAfter}` : `${entry.calmAfter}/5`}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-300">
                    {isVi ? 'Tập trung' : 'Focus'} {entry.focusAfter}/5
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(entry.id)}
                    aria-label={isVi ? 'Xóa phiên này' : 'Delete this session'}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
