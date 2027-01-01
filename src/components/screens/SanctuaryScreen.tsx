import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Clock,
  CloudRain,
  Flame,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Droplets,
  Radio,
  Compass,
  Headphones,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { PhysiognomyGratitudeCard } from '../ui/PhysiognomyGratitudeCard';
import {
  OdometerNumber,
  showVisualToast,
  triggerGoldenBurstFromEvent,
} from '../ui/LuxuryEffects';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { DailyPulseReport } from '../../lib/calculations/dailyPulse';
import type { BirthProfile, Language, ScreenId, UserAccount } from '../../lib/types';
import {
  AMBIENT_SOUNDS,
  AMBIENT_SOUND_ORDER,
  ELEMENT_HARMONICS,
  FIVE_ELEMENTS_ORDER,
  SANCTUARY_MODES,
  SOLFEGGIO_TONES,
  SOUNDSCAPE_RECIPES,
  USER_INTENTS,
  USER_INTENT_ORDER,
  computeBreathPhase,
  computeResonanceStats,
  computeSanctuaryHabitStats,
  formatTimerClock,
  getActiveAmbientIds,
  getElementLabel,
  loadSanctuaryLogs,
  loadSanctuaryPrefs,
  loadSanctuaryPresets,
  recommendSoundscapesForContext,
  resolveResonanceProfile,
  resolveSolfeggioFreqHz,
  saveSanctuaryLogs,
  saveSanctuaryPrefs,
  saveSanctuaryPresets,
  type AmbientLevels,
  type AmbientSoundId,
  type BreathPhaseSnapshot,
  type SanctuaryMix,
  type SanctuaryMode,
  type SanctuarySavedPreset,
  type SanctuarySessionLog,
  type SolfeggioToneId,
  type SoundscapeRecipe,
  type UserIntentId,
} from '../../lib/audio/resonanceSanctuary';
import { computeGentleEndFade } from '../../lib/audio/sanctuaryDsp';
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

const BINAURAL_OPTIONS: ReadonlyArray<{ hz: number; labelVi: string; labelEn: string }> = [
  { hz: 2.5, labelVi: '2.5Hz · Delta ngủ sâu', labelEn: '2.5Hz · Deep Delta' },
  { hz: 4, labelVi: '4Hz · Theta thả lỏng', labelEn: '4Hz · Restful Theta' },
  { hz: 6, labelVi: '6Hz · Theta thiền định', labelEn: '6Hz · Calm Theta' },
  { hz: 7.83, labelVi: '7.83Hz · Schumann cân bằng', labelEn: '7.83Hz · Schumann' },
  { hz: 8, labelVi: '8Hz · Dòng sáng tạo', labelEn: '8Hz · Creative Flow' },
  { hz: 10, labelVi: '10Hz · Alpha tập trung', labelEn: '10Hz · Alert Alpha' },
];

function renderAmbientIcon(id: AmbientSoundId, className = 'h-4 w-4') {
  switch (id) {
    case 'rain':
      return <CloudRain className={className} aria-hidden="true" />;
    case 'ocean':
      return <Waves className={className} aria-hidden="true" />;
    case 'forest':
      return <Trees className={className} aria-hidden="true" />;
    case 'stream':
      return <Droplets className={className} aria-hidden="true" />;
    case 'fireplace':
      return <Flame className={className} aria-hidden="true" />;
    case 'wind':
      return <Wind className={className} aria-hidden="true" />;
    case 'temple':
      return <Moon className={className} aria-hidden="true" />;
    case 'brown':
      return <Radio className={className} aria-hidden="true" />;
  }
}

export function SanctuaryScreen({
  lang,
  user,
  birth,
  batTu,
  dailyPulse,
  onNavigate,
  onOpenSupport,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  dailyPulse: DailyPulseReport | null;
  onNavigate: (s: ScreenId) => void;
  onOpenSupport?: () => void;
}) {
  const isVi = lang === 'vi';
  const localHour = useMemo(() => new Date().getHours(), []);

  // Load persisted user preferences & logs synchronously once per account
  const initialPrefs = useMemo(() => loadSanctuaryPrefs(user?.id), [user?.id]);
  const [logs, setLogs] = useState<SanctuarySessionLog[]>(() => loadSanctuaryLogs(user?.id));
  const [presets, setPresets] = useState<SanctuarySavedPreset[]>(() =>
    loadSanctuaryPresets(user?.id)
  );

  const [selectedIntent, setSelectedIntent] = useState<UserIntentId | null>(null);
  const [lastBpm, setLastBpm] = useState<number | null>(null);
  const [dailyGoalMin, setDailyGoalMin] = useState<number>(initialPrefs.dailyGoalMin ?? 10);

  const recommendation = useMemo(
    () => resolveResonanceProfile({ batTu, dailyPulse, localHour }),
    [batTu, dailyPulse, localHour]
  );

  const smartRec = useMemo(
    () =>
      recommendSoundscapesForContext({
        intent: selectedIntent,
        batTu,
        dailyPulse,
        localHour,
        lastBpm,
        logs,
      }),
    [selectedIntent, batTu, dailyPulse, localHour, lastBpm, logs]
  );

  // Initialize controls from last persisted setup or smart time/context recipe
  const [mode, setMode] = useState<SanctuaryMode>(
    initialPrefs.lastMode ?? smartRec.primary.mode
  );
  const [element, setElement] = useState<FiveElement>(
    initialPrefs.lastElement ?? recommendation.element
  );
  const [durationMin, setDurationMin] = useState<number>(
    initialPrefs.lastDurationMin ?? SANCTUARY_MODES[initialPrefs.lastMode ?? smartRec.primary.mode].defaultDurationMin
  );
  const [mix, setMix] = useState<SanctuaryMix>(
    initialPrefs.lastMix ?? smartRec.primary.mix
  );
  const [ambient, setAmbient] = useState<AmbientLevels>(
    initialPrefs.lastAmbient ?? smartRec.primary.ambient
  );
  const [solfeggio, setSolfeggio] = useState<SolfeggioToneId>(
    initialPrefs.lastSolfeggio ?? smartRec.primary.solfeggio
  );
  const [binauralHz, setBinauralHz] = useState<number>(
    initialPrefs.lastBinauralHz ?? smartRec.primary.binauralHz
  );
  const [reverbLevel, setReverbLevel] = useState<number>(
    initialPrefs.lastReverbLevel ?? smartRec.primary.reverbLevel
  );
  const [breathBell, setBreathBell] = useState<boolean>(Boolean(initialPrefs.breathBell));
  const [fadeOutEnabled, setFadeOutEnabled] = useState<boolean>(
    initialPrefs.fadeOutEnabled !== false
  );
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(
    initialPrefs.lastAmbient ? null : smartRec.primary.id
  );

  const [masterVolume, setMasterVolume] = useState<number>(0.85);
  const [muted, setMuted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [completedBanner, setCompletedBanner] = useState<boolean>(false);

  // Recipe / Preset tab + save dialog state
  const [libraryTab, setLibraryTab] = useState<'curated' | 'saved'>('curated');
  const [presetName, setPresetName] = useState<string>('');
  const [showPresetInput, setShowPresetInput] = useState<boolean>(false);
  const [showFineMixer, setShowFineMixer] = useState<boolean>(false);

  // Real user calibration state
  const [calmBefore, setCalmBefore] = useState<number | null>(null);
  const [showLogForm, setShowLogForm] = useState<boolean>(false);
  const [calmAfter, setCalmAfter] = useState<number>(4);
  const [focusAfter, setFocusAfter] = useState<number>(4);
  const [note, setNote] = useState<string>('');

  const modeSpec = SANCTUARY_MODES[mode];
  const elSpec = ELEMENT_HARMONICS[element];
  const activeAmbientIds = useMemo(() => getActiveAmbientIds(ambient), [ambient]);
  const totalDurationSec = durationMin * 60;
  const remainingSec = Math.max(0, totalDurationSec - elapsedSec);
  const sessionFadeFactor =
    isPlaying && fadeOutEnabled ? computeGentleEndFade(remainingSec, 6) : 1;

  const stats = useMemo(() => computeResonanceStats(logs), [logs]);
  const habit = useMemo(
    () => computeSanctuaryHabitStats(logs, dailyGoalMin),
    [logs, dailyGoalMin]
  );

  const [breath, setBreath] = useState<BreathPhaseSnapshot>(() =>
    computeBreathPhase(0, modeSpec.cadence)
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const elapsedRef = useRef(elapsedSec);
  const modeRef = useRef(mode);
  const elementRef = useRef(element);
  const solfeggioRef = useRef(solfeggio);
  const breathBellRef = useRef(breathBell);
  const lastCycleRef = useRef<number>(0);
  const runStartWallRef = useRef<number>(0);
  const baseElapsedRef = useRef<number>(0);
  const activeElementInitRef = useRef(Boolean(initialPrefs.lastElement));

  isPlayingRef.current = isPlaying;
  elapsedRef.current = elapsedSec;
  modeRef.current = mode;
  elementRef.current = element;
  solfeggioRef.current = solfeggio;
  breathBellRef.current = breathBell;

  // Check BioPulse handoff once on mount
  useEffect(() => {
    const handoff = consumeSanctuaryHandoff();
    if (!handoff) return;
    setLastBpm(handoff.bpm);
    const nextIntent: UserIntentId =
      handoff.bpm >= 86 ? 'stress' : handoff.mode === 'sleep' ? 'sleep' : handoff.mode === 'focus' ? 'focus' : 'stress';
    setSelectedIntent(nextIntent);
    setMode(handoff.mode);
    setElement(handoff.element);
    setDurationMin(SANCTUARY_MODES[handoff.mode].defaultDurationMin);
    setMix(SANCTUARY_MODES[handoff.mode].defaultMix);
    setBinauralHz(SANCTUARY_MODES[handoff.mode].binauralHz);
    if (handoff.bpm >= 86) {
      setAmbient({ ocean: 0.7, rain: 0.42 });
      setSolfeggio('396');
    }
    showVisualToast({
      message: isVi
        ? `Đã đồng bộ từ Cảm Biến Nhịp Tim (${handoff.bpm} BPM) → gợi ý âm sóng chậm phù hợp`
        : `Synced from Optical Pulse (${handoff.bpm} BPM) → tuned calming cadence`,
      tone: 'gold',
    });
  }, [isVi]);

  // Reload per-account logs, presets & preferences when signing in/out
  useEffect(() => {
    setLogs(loadSanctuaryLogs(user?.id));
    setPresets(loadSanctuaryPresets(user?.id));
    const p = loadSanctuaryPrefs(user?.id);
    setDailyGoalMin(p.dailyGoalMin ?? 10);
  }, [user?.id]);

  // Persist user's sanctuary setup automatically across closes/PWA restarts
  useEffect(() => {
    saveSanctuaryPrefs(
      {
        dailyGoalMin,
        lastMode: mode,
        lastElement: element,
        lastDurationMin: durationMin,
        lastBinauralHz: binauralHz,
        lastSolfeggio: solfeggio,
        lastReverbLevel: reverbLevel,
        lastMix: mix,
        lastAmbient: ambient,
        breathBell,
        fadeOutEnabled,
      },
      user?.id
    );
  }, [
    dailyGoalMin,
    mode,
    element,
    durationMin,
    binauralHz,
    solfeggio,
    reverbLevel,
    mix,
    ambient,
    breathBell,
    fadeOutEnabled,
    user?.id,
  ]);

  // Sync default recommended element once when Bat Tu loads asynchronously (if user hasn't picked)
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

  // Push live mixer / volume / reverb / ambient / fade updates to synth
  useEffect(() => {
    if (!isPlaying) return;
    sanctuarySynth.updateConfig({
      element,
      mode,
      masterVolume: muted ? 0 : masterVolume,
      reverbLevel,
      binauralHz,
      solfeggio,
      mix,
      ambient,
      sessionFadeFactor,
    });
  }, [
    isPlaying,
    element,
    mode,
    masterVolume,
    reverbLevel,
    binauralHz,
    solfeggio,
    muted,
    mix,
    ambient,
    sessionFadeFactor,
  ]);

  const startPlaybackWith = useCallback(
    (override?: Partial<{
      element: FiveElement;
      mode: SanctuaryMode;
      durationMin: number;
      mix: SanctuaryMix;
      ambient: AmbientLevels;
      reverbLevel: number;
      binauralHz: number;
      solfeggio: SolfeggioToneId;
    }>) => {
      const targetMode = override?.mode ?? modeRef.current;
      const targetElement = override?.element ?? elementRef.current;
      const targetDuration = override?.durationMin ?? durationMin;
      const targetMix = override?.mix ?? mix;
      const targetAmbient = override?.ambient ?? ambient;
      const targetReverb = override?.reverbLevel ?? reverbLevel;
      const targetBinaural = override?.binauralHz ?? binauralHz;
      const targetSolfeggio = override?.solfeggio ?? solfeggioRef.current;

      if (override || elapsedRef.current >= targetDuration * 60) {
        setElapsedSec(0);
        baseElapsedRef.current = 0;
      } else {
        baseElapsedRef.current = elapsedRef.current;
      }

      lastCycleRef.current = computeBreathPhase(
        baseElapsedRef.current,
        SANCTUARY_MODES[targetMode].cadence
      ).cycleIndex;
      setCompletedBanner(false);
      runStartWallRef.current = performance.now();

      sanctuarySynth.start({
        element: targetElement,
        mode: targetMode,
        masterVolume: muted ? 0 : masterVolume,
        reverbLevel: targetReverb,
        binauralHz: targetBinaural,
        solfeggio: targetSolfeggio,
        mix: targetMix,
        ambient: targetAmbient,
        sessionFadeFactor: 1,
      });
      setIsPlaying(true);
    },
    [durationMin, masterVolume, reverbLevel, binauralHz, muted, mix, ambient]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      sanctuarySynth.stop();
      setIsPlaying(false);
      return;
    }
    startPlaybackWith();
  }, [startPlaybackWith]);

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
    setBinauralHz(spec.binauralHz);
    setActiveRecipeId(null);
    setElapsedSec(0);
    baseElapsedRef.current = 0;
    lastCycleRef.current = 0;
    setCompletedBanner(false);
    setBreath(computeBreathPhase(0, spec.cadence));
  };

  const handleSelectElement = (nextEl: FiveElement) => {
    if (nextEl === element) return;
    setElement(nextEl);
    activeElementInitRef.current = true;
    if (!isPlaying) {
      const previewHz = resolveSolfeggioFreqHz(solfeggio, ELEMENT_HARMONICS[nextEl].octaveFreqHz);
      sanctuarySynth.playBowl(previewHz, 0.78);
    }
  };

  const applyRecipe = (recipe: SoundscapeRecipe, autoPlay = false) => {
    setMode(recipe.mode);
    setElement(recipe.element);
    activeElementInitRef.current = true;
    setDurationMin(recipe.durationMin);
    setMix({ ...recipe.mix });
    setAmbient({ ...recipe.ambient });
    setReverbLevel(recipe.reverbLevel);
    setBinauralHz(recipe.binauralHz);
    setSolfeggio(recipe.solfeggio);
    setActiveRecipeId(recipe.id);
    setElapsedSec(0);
    baseElapsedRef.current = 0;
    lastCycleRef.current = 0;
    setCompletedBanner(false);
    setBreath(computeBreathPhase(0, SANCTUARY_MODES[recipe.mode].cadence));

    if (autoPlay) {
      startPlaybackWith({
        mode: recipe.mode,
        element: recipe.element,
        durationMin: recipe.durationMin,
        mix: recipe.mix,
        ambient: recipe.ambient,
        reverbLevel: recipe.reverbLevel,
        binauralHz: recipe.binauralHz,
        solfeggio: recipe.solfeggio,
      });
    } else if (!isPlaying) {
      const previewHz = resolveSolfeggioFreqHz(
        recipe.solfeggio,
        ELEMENT_HARMONICS[recipe.element].octaveFreqHz
      );
      sanctuarySynth.playBowl(previewHz, 0.65);
    }

    showVisualToast({
      tone: 'gold',
      message: isVi
        ? `Đã áp dụng công thức “${recipe.titleVi}”`
        : `Loaded recipe “${recipe.titleEn}”`,
    });
  };

  const applySavedPreset = (preset: SanctuarySavedPreset) => {
    setMode(preset.mode);
    setElement(preset.element);
    activeElementInitRef.current = true;
    setDurationMin(preset.durationMin);
    setMix({ ...preset.mix });
    setAmbient({ ...preset.ambient });
    setReverbLevel(preset.reverbLevel);
    setBinauralHz(preset.binauralHz);
    setSolfeggio(preset.solfeggio);
    setActiveRecipeId(null);
    setElapsedSec(0);
    baseElapsedRef.current = 0;
    setBreath(computeBreathPhase(0, SANCTUARY_MODES[preset.mode].cadence));
    startPlaybackWith({
      mode: preset.mode,
      element: preset.element,
      durationMin: preset.durationMin,
      mix: preset.mix,
      ambient: preset.ambient,
      reverbLevel: preset.reverbLevel,
      binauralHz: preset.binauralHz,
      solfeggio: preset.solfeggio,
    });
  };

  const handleToggleAmbient = (id: AmbientSoundId) => {
    setActiveRecipeId(null);
    setAmbient((prev) => {
      const current = prev[id] ?? 0;
      if (current > 0.02) {
        return { ...prev, [id]: 0 };
      }
      const next = { ...prev, [id]: AMBIENT_SOUNDS[id].defaultLevel };
      // Keep nature master audible when activating any layer
      setMix((m) => (m.nature < 0.35 ? { ...m, nature: 0.62 } : m));
      return next;
    });
  };

  const handleAmbientLevel = (id: AmbientSoundId, level: number) => {
    setActiveRecipeId(null);
    setAmbient((prev) => ({ ...prev, [id]: level }));
    if (level > 0.04 && mix.nature < 0.25) {
      setMix((m) => ({ ...m, nature: 0.6 }));
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    const fallbackName = isVi
      ? `${getElementLabel(element, lang)} · ${activeAmbientIds
          .slice(0, 2)
          .map((id) => AMBIENT_SOUNDS[id].labelVi)
          .join(' + ') || SANCTUARY_MODES[mode].labelVi}`
      : `${getElementLabel(element, lang)} · ${SANCTUARY_MODES[mode].labelEn}`;
    const entry: SanctuarySavedPreset = {
      id: `pr_${Date.now()}`,
      name: (trimmed || fallbackName).slice(0, 48),
      createdAt: new Date().toISOString(),
      mode,
      element,
      durationMin,
      binauralHz,
      solfeggio,
      reverbLevel,
      mix: { ...mix },
      ambient: { ...ambient },
    };
    const next = [entry, ...presets].slice(0, 12);
    setPresets(next);
    saveSanctuaryPresets(next, user?.id);
    setPresetName('');
    setShowPresetInput(false);
    setLibraryTab('saved');
    showVisualToast({
      tone: 'emerald',
      message: isVi ? `Đã lưu công thức “${entry.name}”` : `Saved preset “${entry.name}”`,
    });
  };

  const handleDeletePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    saveSanctuaryPresets(next, user?.id);
  };

  const handleQuickRitual = (slot: 'morning' | 'midday' | 'evening') => {
    const recipe =
      slot === 'morning'
        ? SOUNDSCAPE_RECIPES.find((r) => r.id === 'morning-forest-flow') ?? SOUNDSCAPE_RECIPES[0]
        : slot === 'midday'
          ? SOUNDSCAPE_RECIPES.find((r) => r.id === 'ocean-breath-reset') ?? SOUNDSCAPE_RECIPES[0]
          : SOUNDSCAPE_RECIPES.find((r) => r.id === 'midnight-rain-temple') ?? SOUNDSCAPE_RECIPES[0];
    const targetDuration = slot === 'morning' ? 5 : slot === 'midday' ? 3 : 15;
    setSelectedIntent(slot === 'morning' ? 'morning' : slot === 'midday' ? 'stress' : 'sleep');
    applyRecipe({ ...recipe, durationMin: targetDuration }, true);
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
        const endHz = resolveSolfeggioFreqHz(
          solfeggioRef.current,
          ELEMENT_HARMONICS[elementRef.current].octaveFreqHz
        );
        sanctuarySynth.playBowl(endHz, 0.85);
        sanctuarySynth.stop();
        setIsPlaying(false);
        setCompletedBanner(true);
        setShowLogForm(true);
        showVisualToast({
          tone: 'emerald',
          message: isVi
            ? `Hoàn thành phiên ${durationMin} phút (${element}). Hãy ghi lại cảm nhận để hệ thống gợi ý chuẩn hơn.`
            : `Completed ${durationMin}-minute ${getElementLabel(element, lang)} session. Log how you feel.`,
        });
        return;
      }
      setElapsedSec(nextElapsed);
      const snap = computeBreathPhase(nextElapsed, SANCTUARY_MODES[modeRef.current].cadence);
      if (breathBellRef.current && snap.cycleIndex > lastCycleRef.current) {
        lastCycleRef.current = snap.cycleIndex;
        const cueHz = resolveSolfeggioFreqHz(
          solfeggioRef.current,
          ELEMENT_HARMONICS[elementRef.current].octaveFreqHz
        );
        sanctuarySynth.playBowl(cueHz, 0.56);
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

      // Harmonic petal mandala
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

      // Counter-rotating inner sacred polygon ring
      ctx.rotate(-angle * 1.6);
      ctx.strokeStyle = spec.accentHex;
      ctx.globalAlpha = playing ? 0.52 + energy * 0.3 : 0.32;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let v = 0; v <= petals; v += 1) {
        const a = (v / petals) * Math.PI * 2;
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

      // Session progress arc on outer bezel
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
      ambientIds: activeAmbientIds.length > 0 ? activeAmbientIds : undefined,
      intent: selectedIntent,
      recipeId: activeRecipeId,
      solfeggio,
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
        ? `Đã lưu phiên ${Math.max(1, Math.round(recordedSec / 60))} phút. Chuỗi ngày & gợi ý thông minh đã cập nhật!`
        : `Saved ${Math.max(1, Math.round(recordedSec / 60))}-min session. Streak & recommendations updated!`,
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

  const displayFreqHz = resolveSolfeggioFreqHz(solfeggio, elSpec.octaveFreqHz);
  const goalPct = Math.min(100, Math.round((habit.todayMinutes / habit.dailyGoalMin) * 100));
  const currentRecipeObj = activeRecipeId
    ? SOUNDSCAPE_RECIPES.find((r) => r.id === activeRecipeId) ?? null
    : null;

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        eyebrow={isVi ? 'BUỒNG CỘNG HƯỞNG · 8 ÂM THIÊN NHIÊN & NGŨ ÂM' : 'STUDIO SOUNDSCAPE & BREATH SANCTUARY'}
        epistemic="SYMBOLIC"
        lang={lang}
        title={
          isVi
            ? 'Buồng Cộng Hưởng Ngũ Hành'
            : 'Five-Element Resonance Sanctuary'
        }
        subtitle={
          isVi
            ? 'Thư viện 8 lớp âm thanh thiên nhiên thư giãn sinh tạo thời gian thực, tự động gợi ý theo tâm trạng, nhịp sinh học, Dụng Thần Bát Tự và lịch sử hiệu quả của riêng bạn.'
            : '8 real-time procedural nature layers intelligently tuned to your current intent, time of day, heart rhythm, balancing element, and logged effectiveness.'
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

      {/* Daily Ritual & Streak Bar (Retention Loop) */}
      <Panel className="p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/12 text-[#F8E8B0]">
                  <Flame className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">
                    {isVi ? 'Nhịp luyện tập mỗi ngày' : 'Daily Resonance Rhythm'}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span
                      data-testid="sanctuary-streak"
                      className="font-display text-2xl font-semibold text-[#F5F2EA]"
                    >
                      {habit.currentStreakDays}{' '}
                      <span className="text-sm font-normal text-slate-300">
                        {isVi ? 'ngày liên tiếp' : habit.currentStreakDays === 1 ? 'day streak' : 'days streak'}
                      </span>
                    </span>
                    {habit.longestStreakDays > 0 && (
                      <span className="font-mono text-[11px] text-slate-400">
                        ({isVi ? 'kỷ lục' : 'best'} {habit.longestStreakDays})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400">{isVi ? 'Mục tiêu:' : 'Goal:'}</span>
                {[5, 10, 15, 20].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setDailyGoalMin(g)}
                    className={`rounded-md border px-2 py-0.5 font-mono transition cursor-pointer ${
                      dailyGoalMin === g
                        ? 'border-[#D4AF37]/80 bg-[#D4AF37]/20 text-[#F8E8B0]'
                        : 'border-[#F5F2EA]/10 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/40'
                    }`}
                  >
                    {g}m
                  </button>
                ))}
              </div>
            </div>

            {/* Today's progress bar + 7-day dots */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  {isVi ? 'Hôm nay' : 'Today'}:{' '}
                  <strong className="font-mono text-[#F8E8B0]">
                    {habit.todayMinutes}/{habit.dailyGoalMin} {isVi ? 'phút' : 'min'}
                  </strong>
                </span>
                <span className={habit.todayGoalMet ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                  {habit.todayGoalMet
                    ? isVi
                      ? 'Đã đạt mục tiêu hôm nay'
                      : 'Daily goal met'
                    : `${goalPct}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C263B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-emerald-400 transition-all duration-500"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
              <div className="grid grid-cols-7 gap-1.5 pt-1">
                {habit.last7Days.map((day) => {
                  const done = day.sessions > 0;
                  return (
                    <div
                      key={day.dateIso}
                      className={`flex flex-col items-center rounded-lg border py-1.5 text-[10px] ${
                        done
                          ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200'
                          : day.isToday
                            ? 'border-[#D4AF37]/50 bg-[#D4AF37]/8 text-[#F8E8B0]'
                            : 'border-[#F5F2EA]/8 bg-[#060913]/45 text-slate-500'
                      }`}
                      title={`${day.dateIso}: ${day.minutes} ${isVi ? 'phút' : 'min'}`}
                    >
                      <span className="font-medium">{isVi ? day.labelVi : day.labelEn}</span>
                      <span className="mt-0.5 font-mono tabular-nums">
                        {done ? `${day.minutes}m` : '·'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3 Daily Anchor Rituals */}
          <div className="flex flex-col justify-center gap-2 border-t border-[#F5F2EA]/8 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E5C76B]">
              {isVi ? '3 nghi thức chạm nhanh hôm nay' : '3 quick daily anchors'}
            </p>
            {[
              {
                id: 'morning' as const,
                icon: <Sunrise className="h-4 w-4 text-emerald-300" aria-hidden="true" />,
                title: isVi ? 'Khởi tâm sáng · 5 phút' : 'Morning Start · 5 min',
                sub: isVi ? 'Rừng sớm & Suối · Tỉnh táo' : 'Forest & Stream · Clear',
                done: habit.ritualsDoneToday.morning,
              },
              {
                id: 'midday' as const,
                icon: <Sun className="h-4 w-4 text-[#F8E8B0]" aria-hidden="true" />,
                title: isVi ? 'Xả nhịp trưa · 3 phút' : 'Midday Reset · 3 min',
                sub: isVi ? 'Sóng biển & Gió · Hạ áp lực' : 'Ocean & Breeze · Reset',
                done: habit.ritualsDoneToday.midday,
              },
              {
                id: 'evening' as const,
                icon: <Moon className="h-4 w-4 text-sky-300" aria-hidden="true" />,
                title: isVi ? 'Thả lỏng tối · 15 phút' : 'Night Wind-Down · 15 min',
                sub: isVi ? 'Mưa đêm & Thiền viện · Ngủ sâu' : 'Rain & Temple · Sleep',
                done: habit.ritualsDoneToday.evening,
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`sanctuary-ritual-${item.id}`}
                onClick={() => handleQuickRitual(item.id)}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                  item.done
                    ? 'border-emerald-400/35 bg-emerald-950/20 hover:bg-emerald-950/30'
                    : 'border-[#F5F2EA]/10 bg-[#060913]/55 hover:border-[#D4AF37]/45'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.icon}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#F5F2EA]">{item.title}</p>
                    <p className="truncate text-[11px] text-slate-400">{item.sub}</p>
                  </div>
                </div>
                {item.done ? (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                ) : (
                  <Play className="h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* Hero Chamber */}
      <Panel beam className="p-5 sm:p-7">
        <div className="grid items-center gap-7 lg:grid-cols-[minmax(0,390px)_1fr]">
          {/* Sacred Geometry Breathing Canvas */}
          <div className="relative mx-auto flex w-full max-w-[350px] flex-col items-center">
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
                    ? `${breath.phaseRemainingSec}s · ${binauralHz}Hz`
                    : `${displayFreqHz}Hz · ${modeSpec.cadence.inhale}-${modeSpec.cadence.holdIn}-${modeSpec.cadence.exhale}${modeSpec.cadence.holdOut ? `-${modeSpec.cadence.holdOut}` : ''}`}
                </span>
              </div>
            </div>
          </div>

          {/* Active Context & Transport Controls */}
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
                    {getElementLabel(element, lang)} · {displayFreqHz}Hz
                  </span>
                </span>
                {activeAmbientIds.slice(0, 3).map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-2.5 py-1 text-slate-200"
                  >
                    {renderAmbientIcon(id, 'h-3 w-3 text-[#E5C76B]')}
                    {isVi ? AMBIENT_SOUNDS[id].labelVi : AMBIENT_SOUNDS[id].labelEn}
                  </span>
                ))}
                {dailyPulse && (
                  <span className="rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-2.5 py-1 text-slate-300">
                    {isVi
                      ? `${dailyPulse.dayPillarCanChi} · ${dailyPulse.solarTermVi}`
                      : `${dailyPulse.dayPillarEn} · ${dailyPulse.solarTermVi}`}
                  </span>
                )}
              </div>

              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
                {currentRecipeObj
                  ? isVi
                    ? currentRecipeObj.titleVi
                    : currentRecipeObj.titleEn
                  : isVi
                    ? elSpec.qualityVi
                    : elSpec.qualityEn}
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                {currentRecipeObj
                  ? isVi
                    ? currentRecipeObj.bestForVi
                    : currentRecipeObj.bestForEn
                  : isVi
                    ? recommendation.reasonVi
                    : recommendation.reasonEn}
              </p>
            </div>

            {/* Pre-session Calm Rating */}
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/55 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {isVi
                    ? 'Độ bình tĩnh trước phiên (để đo mức cải thiện thật)'
                    : 'Calm before session (to measure your real delta)'}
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
            <div className="flex flex-wrap items-center gap-2.5">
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
                onClick={() => sanctuarySynth.playBowl(displayFreqHz, 0.88)}
                className="btn-ripple inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/18 cursor-pointer"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Thử chuông' : 'Bowl'}</span>
              </button>

              <button
                type="button"
                data-testid="sanctuary-log-toggle"
                onClick={() => setShowLogForm((v) => !v)}
                className="btn-ripple inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20 cursor-pointer"
              >
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Ghi cảm nhận' : 'Log'}</span>
              </button>
            </div>

            {/* Master Volume + Save Preset */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex min-w-0 flex-1 items-center gap-3">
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
                  className="h-1.5 w-full max-w-[220px] cursor-pointer appearance-none rounded-full bg-[#1C263B] accent-[#D4AF37]"
                />
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {Math.round((muted ? 0 : masterVolume) * 100)}%
                </span>
              </div>

              <button
                type="button"
                data-testid="sanctuary-save-preset-toggle"
                onClick={() => setShowPresetInput((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/28 bg-[#D4AF37]/8 px-3 text-[11.5px] font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/16 cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Lưu bản phối này' : 'Save Mix'}</span>
              </button>
            </div>

            {showPresetInput && (
              <form onSubmit={handleSavePreset} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  maxLength={48}
                  placeholder={
                    isVi
                      ? 'Đặt tên bản phối (vd: Mưa đêm đọc sách)...'
                      : 'Name this mix (e.g. Late rain reading)...'
                  }
                  className="flex-1 rounded-xl border border-[#D4AF37]/30 bg-[#060913]/80 px-3 py-2 text-xs text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/70 focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="sanctuary-save-preset-btn"
                  className="rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap"
                >
                  {isVi ? 'Lưu yêu thích' : 'Save Preset'}
                </button>
              </form>
            )}

            {completedBanner && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-100">
                {isVi
                  ? 'Phiên đã hoàn tất êm ái. Hãy ghi lại cảm nhận bên dưới để hệ thống nhớ tổ hợp hiệu quả nhất với bạn.'
                  : 'Session finished gently. Log your state below so future recommendations get even smarter.'}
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
                    ? 'Ghi chú ngắn (tùy chọn): vd. mưa hiên nhà rất dễ ngủ...'
                    : 'Optional short note: e.g. porch rain helped unwind...'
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

      {/* Smart Mood/Context Prescription Engine */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Gợi ý thông minh theo trạng thái của bạn' : 'Smart Prescription for How You Feel'}
            </h3>
          </div>
          {selectedIntent && (
            <button
              type="button"
              onClick={() => setSelectedIntent(null)}
              className="text-[11px] text-slate-400 hover:text-[#F8E8B0] cursor-pointer"
            >
              {isVi ? 'Tự động theo giờ' : 'Auto by time'}
            </button>
          )}
        </div>

        {/* 8 Intent Selector Buttons */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {USER_INTENT_ORDER.map((id) => {
            const spec = USER_INTENTS[id];
            const active = selectedIntent === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`sanctuary-intent-${id}`}
                aria-pressed={active}
                onClick={() => setSelectedIntent((prev) => (prev === id ? null : id))}
                className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#D4AF37]/80 bg-[#D4AF37]/16 text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/10 bg-[#060913]/55 text-slate-200 hover:border-[#D4AF37]/40'
                }`}
              >
                <p className="text-xs font-semibold">{isVi ? spec.labelVi : spec.labelEn}</p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">
                  {isVi ? spec.hintVi : spec.hintEn}
                </p>
              </button>
            );
          })}
        </div>

        {/* Highlighted Primary Recommendation */}
        <div className="rounded-2xl border border-[#D4AF37]/38 bg-gradient-to-br from-[#101A30]/95 to-[#070B17]/95 p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                <span className="font-semibold uppercase tracking-[0.14em] text-emerald-300">
                  {isVi ? 'Đề xuất tốt nhất lúc này' : 'Best match right now'}
                </span>
                {(isVi ? smartRec.tagsVi : smartRec.tagsEn).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-[#F5F2EA]/12 bg-[#060913]/65 px-2 py-0.5 text-slate-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <h4 className="font-display text-xl font-semibold text-[#F5F2EA]">
                {isVi ? smartRec.primary.titleVi : smartRec.primary.titleEn}
              </h4>
              <p className="text-xs leading-relaxed text-slate-300">
                {isVi ? smartRec.reasonVi : smartRec.reasonEn}
              </p>
              <p className="font-mono text-[11px] text-[#E5C76B]">
                {isVi ? smartRec.primary.taglineVi : smartRec.primary.taglineEn} ·{' '}
                {smartRec.primary.durationMin}m
              </p>
            </div>
            <button
              type="button"
              data-testid="sanctuary-apply-rec"
              onClick={() => applyRecipe(smartRec.primary, true)}
              className="btn-ripple inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E5C76B] to-[#D4AF37] px-5 text-xs font-semibold text-[#060913] shadow-[0_8px_24px_rgba(212,175,55,0.22)] transition hover:brightness-105 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Áp dụng & Nghe ngay' : 'Apply & Play'}</span>
            </button>
          </div>

          {/* 3 Alternative tailored suggestions */}
          <div className="mt-4 grid gap-2 border-t border-[#F5F2EA]/8 pt-3.5 sm:grid-cols-3">
            {smartRec.alternatives.map((alt) => (
              <button
                key={alt.id}
                type="button"
                onClick={() => applyRecipe(alt, true)}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/55 px-3 py-2 text-left transition hover:border-[#D4AF37]/45 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#F5F2EA]">
                    {isVi ? alt.titleVi : alt.titleEn}
                  </p>
                  <p className="truncate text-[10.5px] text-slate-400">
                    {getElementLabel(alt.element, lang)} · {alt.binauralHz}Hz · {alt.durationMin}m
                  </p>
                </div>
                <Play className="h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* 8-Layer Procedural Nature Soundscape Mixer */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi
                ? 'Thư viện 8 âm thanh thiên nhiên (Phối trộn tự do)'
                : '8 Real-Time Nature Soundscapes'}
            </h3>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Chạm để bật/tắt và pha trộn nhiều lớp cùng lúc (vd: Mưa hiên nhà + Lò sưởi ấm). Hoạt động 100% offline.'
                : 'Tap to layer multiple procedural sounds together (e.g. Gentle Rain + Warm Hearth). 100% offline-ready.'}
            </p>
          </div>
          {activeAmbientIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setAmbient({});
                setActiveRecipeId(null);
              }}
              className="rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/60 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
            >
              {isVi ? `Tắt hết (${activeAmbientIds.length})` : `Mute all (${activeAmbientIds.length})`}
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {AMBIENT_SOUND_ORDER.map((id) => {
            const spec = AMBIENT_SOUNDS[id];
            const level = ambient[id] ?? 0;
            const active = level > 0.02;
            return (
              <div
                key={id}
                data-testid={`sanctuary-ambient-${id}`}
                data-active={active ? 'true' : 'false'}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition ${
                  active
                    ? 'bg-[#101A30]/92 shadow-[0_8px_24px_rgba(0,0,0,0.28)]'
                    : 'border-[#F5F2EA]/10 bg-[#060913]/55 hover:border-[#D4AF37]/38'
                }`}
                style={active ? { borderColor: `${spec.accentHex}88` } : undefined}
              >
                <button
                  type="button"
                  onClick={() => handleToggleAmbient(id)}
                  aria-pressed={active}
                  className="flex items-start justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: active ? `${spec.accentHex}70` : 'rgba(245,242,234,0.12)',
                        backgroundColor: active ? `${spec.accentHex}1F` : 'rgba(10,16,32,0.75)',
                        color: active ? spec.accentHex : '#94A3B8',
                      }}
                    >
                      {renderAmbientIcon(id, 'h-4 w-4')}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#F5F2EA]">
                        {isVi ? spec.labelVi : spec.labelEn}
                      </p>
                      <p className="truncate text-[10.5px] text-slate-400">
                        {isVi ? spec.shortVi : spec.shortEn}
                      </p>
                    </div>
                  </div>
                  <span
                    className="font-mono text-[10.5px] tabular-nums"
                    style={{ color: active ? spec.accentHex : '#64748B' }}
                  >
                    {active ? `${Math.round(level * 100)}%` : 'OFF'}
                  </span>
                </button>

                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={level}
                    onChange={(e) => handleAmbientLevel(id, parseFloat(e.target.value))}
                    aria-label={isVi ? spec.labelVi : spec.labelEn}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#1C263B] accent-[#D4AF37]"
                  />
                  <p className="line-clamp-1 text-[10px] text-slate-400">
                    {isVi ? spec.bestForVi : spec.bestForEn}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Curated Recipes & Saved User Presets */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/70 p-1">
            <button
              type="button"
              onClick={() => setLibraryTab('curated')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                libraryTab === 'curated'
                  ? 'bg-[#D4AF37]/20 text-[#F8E8B0]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isVi
                ? `Công thức phối sẵn (${SOUNDSCAPE_RECIPES.length})`
                : `Curated Mixes (${SOUNDSCAPE_RECIPES.length})`}
            </button>
            <button
              type="button"
              onClick={() => setLibraryTab('saved')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                libraryTab === 'saved'
                  ? 'bg-[#D4AF37]/20 text-[#F8E8B0]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isVi
                ? `Đã lưu của bạn (${presets.length})`
                : `Your Saved (${presets.length})`}
            </button>
          </div>
        </div>

        {libraryTab === 'curated' ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SOUNDSCAPE_RECIPES.map((recipe) => {
              const active = activeRecipeId === recipe.id;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => applyRecipe(recipe, true)}
                  className={`flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                    active
                      ? 'border-[#D4AF37]/75 bg-[#101A30]/92'
                      : 'border-[#F5F2EA]/10 bg-[#060913]/55 hover:border-[#D4AF37]/42'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span
                        className="font-semibold"
                        style={{ color: ELEMENT_HARMONICS[recipe.element].accentHex }}
                      >
                        {getElementLabel(recipe.element, lang)} · {recipe.durationMin}m
                      </span>
                      <span className="font-mono text-slate-400">{recipe.binauralHz}Hz</span>
                    </div>
                    <p className="text-xs font-semibold text-[#F5F2EA]">
                      {isVi ? recipe.titleVi : recipe.titleEn}
                    </p>
                    <p className="line-clamp-2 text-[10.5px] leading-relaxed text-slate-400">
                      {isVi ? recipe.bestForVi : recipe.bestForEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : presets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4AF37]/25 bg-[#060913]/45 px-4 py-6 text-center text-xs text-slate-400">
            {isVi
              ? 'Bạn chưa lưu bản phối riêng nào. Hãy phối âm thanh ưa thích rồi bấm “Lưu bản phối này” để mở lại chỉ với 1 chạm mỗi ngày.'
              : 'No saved mixes yet. Dial in your favorite blend and click “Save Mix” for 1-tap daily recall.'}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 px-3.5 py-3"
              >
                <button
                  type="button"
                  onClick={() => applySavedPreset(preset)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="truncate text-xs font-semibold text-[#F5F2EA]">{preset.name}</p>
                  <p className="truncate font-mono text-[10.5px] text-slate-400">
                    {getElementLabel(preset.element, lang)} · {preset.durationMin}m ·{' '}
                    {preset.binauralHz}Hz
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePreset(preset.id)}
                  aria-label={isVi ? 'Xóa công thức' : 'Delete preset'}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Breathing Mode Selection */}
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
              className={`panel-luxury flex flex-col justify-between gap-3 rounded-2xl border p-5 text-left transition cursor-pointer ${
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

      {/* Element Tuning + Solfeggio + Fine Audio Mixer (Collapsible on Mobile) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Ngũ Âm & Tần số cộng hưởng' : 'Five-Element & Solfeggio Tuning'}
            </h3>
            <span className="font-mono text-[11px] text-slate-400">{displayFreqHz}Hz</span>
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
                    <span className="text-sm font-semibold" style={{ color: spec.accentHex }}>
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

          <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-3">
            <p className="text-[11px] font-medium text-slate-300">
              {isVi ? 'Neo tần số Solfeggio (tùy chọn)' : 'Optional Solfeggio Anchor'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SOLFEGGIO_TONES.map((t) => {
                const active = solfeggio === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSolfeggio(t.id);
                      if (!isPlaying) {
                        const hz = resolveSolfeggioFreqHz(t.id, elSpec.octaveFreqHz);
                        sanctuarySynth.playBowl(hz, 0.7);
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono transition cursor-pointer ${
                      active
                        ? 'border-[#D4AF37]/80 bg-[#D4AF37]/20 text-[#F8E8B0]'
                        : 'border-[#F5F2EA]/10 bg-[#060913]/55 text-slate-400 hover:border-[#D4AF37]/40'
                    }`}
                    title={isVi ? t.benefitVi : t.benefitEn}
                  >
                    {isVi ? t.labelVi : t.labelEn}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">
              {(() => {
                const cur = SOLFEGGIO_TONES.find((t) => t.id === solfeggio) ?? SOLFEGGIO_TONES[0];
                return isVi ? cur.benefitVi : cur.benefitEn;
              })()}
            </p>
          </div>
        </Panel>

        <Panel className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Tinh chỉnh tầng âm & sóng não' : 'Fine Harmonic & Wave Mixer'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowFineMixer((v) => !v)}
              className="text-[11px] text-[#E5C76B] hover:underline sm:hidden cursor-pointer"
            >
              {showFineMixer ? (isVi ? 'Thu gọn' : 'Hide') : isVi ? 'Mở rộng' : 'Expand'}
            </button>
          </div>

          <div className={`${showFineMixer ? 'block' : 'hidden sm:block'} space-y-3`}>
            {[
              {
                key: 'harmony' as const,
                label: isVi ? 'Hòa âm Ngũ Cung / Pad nền' : 'Harmonic Pad',
                hint: isVi ? elSpec.noteVi : elSpec.noteEn,
              },
              {
                key: 'nature' as const,
                label: isVi ? 'Âm lượng tổng 8 nền thiên nhiên' : 'Nature Layers Master',
                hint:
                  activeAmbientIds.length > 0
                    ? activeAmbientIds
                        .map((id) => (isVi ? AMBIENT_SOUNDS[id].labelVi : AMBIENT_SOUNDS[id].labelEn))
                        .join(' · ')
                    : isVi
                      ? 'Chưa bật lớp thiên nhiên nào'
                      : 'No active nature layer',
              },
              {
                key: 'chimes' as const,
                label: isVi ? 'Chuông xoay điểm nhịp' : 'Singing Bowl Chimes',
                hint: isVi ? 'Ngân tự nhiên theo thang Ngũ Âm' : 'Gentle pentatonic intervals',
              },
              {
                key: 'binaural' as const,
                label: isVi ? 'Sóng não nhẹ (nên dùng tai nghe)' : 'Binaural Pulse (headphones)',
                hint: `${binauralHz}Hz`,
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
                <p className="truncate text-[11px] text-slate-400">{row.hint}</p>
              </div>
            ))}

            {/* Binaural Frequency Preset Chips */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                <Headphones className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                <span>{isVi ? 'Chọn tần số sóng não' : 'Select binaural band'}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BINAURAL_OPTIONS.map((opt) => (
                  <button
                    key={opt.hz}
                    type="button"
                    onClick={() => setBinauralHz(opt.hz)}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-mono transition cursor-pointer ${
                      Math.abs(binauralHz - opt.hz) < 0.05
                        ? 'border-[#D4AF37]/80 bg-[#D4AF37]/20 text-[#F8E8B0]'
                        : 'border-[#F5F2EA]/10 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/40'
                    }`}
                  >
                    {isVi ? opt.labelVi : opt.labelEn}
                  </button>
                ))}
              </div>
            </div>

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
            </div>

            {/* Breath-Cycle Bell & Gentle End Fade Toggles */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F5F2EA]">
                    {isVi ? 'Chuông nhắc nhịp hít' : 'Breath-cycle bowl cue'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isVi
                      ? 'Điểm một tiếng chuông trầm êm mỗi đầu chu kỳ thở'
                      : 'Soft deep bowl chime at each inhale'}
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
                      breathBell ? 'translate-x-6 bg-[#F8E8B0]' : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F5F2EA]">
                    {isVi ? 'Hạ âm êm cuối phiên (6 giây)' : 'Gentle 6s ending fade-out'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isVi
                      ? 'Âm thanh nhỏ dần trước khi kết thúc, không gây giật mình'
                      : 'Smoothly fades audio out so sleep/calm stays uninterrupted'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={fadeOutEnabled}
                  onClick={() => setFadeOutEnabled((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition cursor-pointer ${
                    fadeOutEnabled
                      ? 'border-[#D4AF37]/80 bg-[#D4AF37]/30'
                      : 'border-[#F5F2EA]/15 bg-[#060913]/80'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full transition ${
                      fadeOutEnabled ? 'translate-x-6 bg-[#F8E8B0]' : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </div>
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
                ? 'Chỉ thống kê từ các phiên bạn ghi nhận — kết quả tự động nuôi ngược lại bộ gợi ý thông minh.'
                : 'Computed strictly from your real logs — feeds directly back into your smart recommendations.'}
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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5">
            <p className="text-[11px] text-slate-400">{isVi ? 'Tổng phút tĩnh tâm' : 'Total Minutes'}</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">
              {stats.totalMinutes}
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5">
            <p className="text-[11px] text-slate-400">{isVi ? 'Bình tĩnh TB' : 'Avg Calmness'}</p>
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
            <p className="text-[11px] text-slate-400">{isVi ? 'Hành hợp nhất' : 'Best Element'}</p>
            <p className="mt-1 font-display text-lg font-semibold text-[#F5F2EA]">
              {stats.bestElement ? getElementLabel(stats.bestElement.element, lang) : '—'}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3.5 sm:col-span-1">
            <p className="text-[11px] text-slate-400">{isVi ? 'Âm hợp nhất' : 'Best Sound'}</p>
            <p className="mt-1 truncate font-display text-base font-semibold text-sky-200">
              {stats.bestAmbient
                ? isVi
                  ? AMBIENT_SOUNDS[stats.bestAmbient.ambientId].labelVi
                  : AMBIENT_SOUNDS[stats.bestAmbient.ambientId].labelEn
                : '—'}
            </p>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4AF37]/25 bg-[#060913]/45 px-4 py-6 text-center text-xs text-slate-400">
            {isVi
              ? 'Chưa có phiên nào được lưu. Hoàn thành 1 nghi thức 3 phút hoặc bấm “Ghi cảm nhận” để bắt đầu chuỗi ngày và hiệu chuẩn riêng.'
              : 'No logged sessions yet. Complete a 3-minute anchor or click “Log” to start your daily streak and personal calibration.'}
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
                    {entry.ambientIds && entry.ambientIds.length > 0 && (
                      <>
                        <span className="text-slate-500">·</span>
                        <span className="text-sky-200">
                          {entry.ambientIds
                            .slice(0, 2)
                            .map((id) => (isVi ? AMBIENT_SOUNDS[id].labelVi : AMBIENT_SOUNDS[id].labelEn))
                            .join(', ')}
                        </span>
                      </>
                    )}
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

      <p className="text-[11px] leading-relaxed text-slate-400">
        {isVi
          ? 'Lưu ý an toàn sức khỏe: Buồng Cộng Hưởng và các tần số âm thanh chỉ hỗ trợ thư giãn, hít thở điều độ và tập trung cá nhân — không phải thiết bị y tế, không thay thế chẩn đoán hay điều trị bệnh.'
          : 'Wellness notice: The Resonance Sanctuary and soundscapes are strictly for relaxation and focus — not medical devices or clinical treatments.'}
      </p>

      <PhysiognomyGratitudeCard
        id="sanctuary-gratitude-card"
        lang={lang}
        onOpenFullModal={onOpenSupport}
        memo="UNG HO CONG HUONG AI"
        headingVi="Đồng hành duy trì Buồng Cộng Hưởng miễn phí & không quảng cáo"
        headingEn="Help keep Resonance Sanctuary free & ad-free"
        bodyVi="Hệ thống tổng hợp 8 âm thanh thiên nhiên, tần số hài hòa và nhật ký thói quen luôn mở miễn phí để bạn thư giãn mỗi ngày. Mọi đóng góp tự nguyện giúp duy trì hạ tầng máy chủ và nâng cấp chất lượng âm thanh."
        bodyEn="Our 8-layer nature soundscape studio and daily habit tracker remain free with zero ads. Voluntary contributions help sustain hosting and audio engineering."
        ariaLabelVi="Ủng hộ tự nguyện duy trì Buồng Cộng Hưởng"
        ariaLabelEn="Voluntary support for Resonance Sanctuary"
      />
    </div>
  );
}
