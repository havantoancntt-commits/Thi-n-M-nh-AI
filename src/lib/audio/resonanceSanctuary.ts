/**
 * Pure, deterministic Five-Element Harmonic Resonance & Breathing Engine.
 * Zero DOM dependencies — safe for Node unit testing and SSR.
 *
 * Tunes classical Eastern pentatonic ratios (Ngũ Âm: Cung, Thương, Giác, Chủy, Vũ)
 * inside the serene A=432Hz Pythagorean frequency family and aligns sessions with
 * the user's Bat Tu balancing element (Dụng Thần) and today's Solar Term / Daily Pulse.
 *
 * Strictly SYMBOLIC for mindfulness & focus reflection — never claims medical cures.
 */

import type { FiveElement } from '../calculations/calendar';
import type { BatTuChart } from '../calculations/battu';
import type { DailyEnergyMode, DailyPulseReport } from '../calculations/dailyPulse';
import type { Language } from '../types';

export type SanctuaryMode = 'focus' | 'reset' | 'sleep';

export type BreathPhaseKey = 'inhale' | 'holdIn' | 'exhale' | 'holdOut';

export interface BreathCadence {
  inhale: number;
  holdIn: number;
  exhale: number;
  holdOut: number;
}

export interface SanctuaryModeSpec {
  id: SanctuaryMode;
  labelVi: string;
  labelEn: string;
  subtitleVi: string;
  subtitleEn: string;
  durationsMin: number[];
  defaultDurationMin: number;
  cadence: BreathCadence;
  binauralHz: number;
  binauralLabelVi: string;
  binauralLabelEn: string;
  defaultMix: SanctuaryMix;
}

export interface SanctuaryMix {
  harmony: number; // 0..1
  nature: number; // 0..1
  chimes: number; // 0..1
  binaural: number; // 0..1
}

export interface ElementHarmonicSpec {
  element: FiveElement;
  noteVi: string; // Ngũ âm: Cung / Thương / Giác / Chủy / Vũ
  noteEn: string;
  baseFreqHz: number; // Root frequency in A=432Hz family
  octaveFreqHz: number;
  ratios: readonly number[]; // Pentatonic scale multipliers
  natureVi: string;
  natureEn: string;
  filterCutoffHz: number;
  noiseKind: 'pink' | 'brown';
  accentHex: string;
  glowRgba: string;
  petalCount: number;
  qualityVi: string;
  qualityEn: string;
}

export interface ResonanceRecommendation {
  epistemicClass: 'SYMBOLIC';
  element: FiveElement;
  mode: SanctuaryMode;
  source: 'battu-favorable' | 'daily-balance' | 'default';
  reasonVi: string;
  reasonEn: string;
  spec: ElementHarmonicSpec;
}

export interface BreathPhaseSnapshot {
  phase: BreathPhaseKey;
  labelVi: string;
  labelEn: string;
  progress: number; // 0..1 within current phase
  phaseRemainingSec: number;
  radiusFactor: number; // 0.62..1.00 smooth cosine-eased scale
  cycleIndex: number;
}

export interface SanctuarySessionLog {
  id: string;
  createdAt: string; // ISO
  dateIso: string; // YYYY-MM-DD
  mode: SanctuaryMode;
  element: FiveElement;
  durationSec: number;
  calmBefore: number | null; // 1..5
  calmAfter: number; // 1..5
  focusAfter: number; // 1..5
  note?: string;
  ambientIds?: AmbientSoundId[];
  intent?: UserIntentId | null;
  recipeId?: string | null;
  solfeggio?: SolfeggioToneId;
}

export interface SanctuaryStats {
  totalSessions: number;
  totalMinutes: number;
  avgCalmAfter: number | null;
  avgFocusAfter: number | null;
  avgCalmDelta: number | null;
  bestElement: { element: FiveElement; avgScore: number; sessions: number } | null;
  bestMode: { mode: SanctuaryMode; avgScore: number; sessions: number } | null;
  bestAmbient: { ambientId: AmbientSoundId; avgScore: number; sessions: number } | null;
}

export const FIVE_ELEMENTS_ORDER: readonly FiveElement[] = [
  'Kim',
  'Mộc',
  'Thủy',
  'Hỏa',
  'Thổ',
] as const;

export const ELEMENT_LABELS_EN: Record<FiveElement, string> = {
  Kim: 'Metal',
  Mộc: 'Wood',
  Thủy: 'Water',
  Hỏa: 'Fire',
  Thổ: 'Earth',
};

/**
 * Pure Ngũ Âm harmonic tunings anchored around A=432Hz Pythagorean intervals.
 */
export const ELEMENT_HARMONICS: Record<FiveElement, ElementHarmonicSpec> = {
  Thổ: {
    element: 'Thổ',
    noteVi: 'Cung · Đồ (Đất trầm)',
    noteEn: 'Gong · Root Earth',
    baseFreqHz: 128, // C3 in 432Hz scientific pitch (C4 = 256Hz)
    octaveFreqHz: 256,
    ratios: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3],
    natureVi: 'Không gian tĩnh lặng',
    natureEn: 'Grounded temple hush',
    filterCutoffHz: 260,
    noiseKind: 'brown',
    accentHex: '#D4AF37',
    glowRgba: 'rgba(212, 175, 55, 0.34)',
    petalCount: 8,
    qualityVi: 'Vững chãi · Neo tâm trí · Chống phân tâm',
    qualityEn: 'Grounding · Centered focus · Calm stability',
  },
  Kim: {
    element: 'Kim',
    noteVi: 'Thương · Rê (Chuông sáng)',
    noteEn: 'Shang · Clear Metal',
    baseFreqHz: 144, // D3 (D4 = 288Hz)
    octaveFreqHz: 288,
    ratios: [1, 9 / 8, 4 / 3, 3 / 2, 16 / 9],
    natureVi: 'Gió sớm trên sườn núi',
    natureEn: 'Crisp highland breeze',
    filterCutoffHz: 520,
    noiseKind: 'pink',
    accentHex: '#E5E7EB',
    glowRgba: 'rgba(229, 231, 235, 0.30)',
    petalCount: 6,
    qualityVi: 'Sáng tỏ · Quyết đoán · Thanh lọc tạp niệm',
    qualityEn: 'Clarity · Decisive mind · Crisp stillness',
  },
  Mộc: {
    element: 'Mộc',
    noteVi: 'Giác · Mi (Nhịp sinh trưởng)',
    noteEn: 'Jue · Living Wood',
    baseFreqHz: 162, // E3 (E4 = 324Hz)
    octaveFreqHz: 324,
    ratios: [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5],
    natureVi: 'Gió lá rừng & suối nhỏ',
    natureEn: 'Soft forest wind & brook',
    filterCutoffHz: 420,
    noiseKind: 'pink',
    accentHex: '#6EE7B7',
    glowRgba: 'rgba(110, 231, 183, 0.28)',
    petalCount: 12,
    qualityVi: 'Sáng tạo · Khởi sinh · Mở rộng tầm nhìn',
    qualityEn: 'Renewal · Creative flow · Gentle expansion',
  },
  Hỏa: {
    element: 'Hỏa',
    noteVi: 'Chủy · Sol (Ánh ấm)',
    noteEn: 'Zhi · Warm Fire',
    baseFreqHz: 192, // G3 (G4 = 384Hz)
    octaveFreqHz: 384,
    ratios: [1, 9 / 8, 5 / 4, 3 / 2, 15 / 8],
    natureVi: 'Hơi ấm lò đồng & hoàng hôn',
    natureEn: 'Warm hearth & dusk air',
    filterCutoffHz: 340,
    noiseKind: 'brown',
    accentHex: '#F59E6B',
    glowRgba: 'rgba(245, 158, 107, 0.30)',
    petalCount: 10,
    qualityVi: 'Nhiệt huyết · Tự tin · Lan tỏa năng lượng',
    qualityEn: 'Warmth · Courage · Radiant momentum',
  },
  Thủy: {
    element: 'Thủy',
    noteVi: 'Vũ · La (Sóng sâu 432Hz)',
    noteEn: 'Yu · Deep Water 432Hz',
    baseFreqHz: 108, // A2 (A4 = 432Hz)
    octaveFreqHz: 216,
    ratios: [1, 6 / 5, 4 / 3, 3 / 2, 8 / 5],
    natureVi: 'Sóng đêm & mưa dịu',
    natureEn: 'Night tide & gentle rain',
    filterCutoffHz: 290,
    noiseKind: 'brown',
    accentHex: '#7DD3FC',
    glowRgba: 'rgba(125, 211, 252, 0.30)',
    petalCount: 9,
    qualityVi: 'Sâu lắng · Phục hồi · Hạ nhịp căng thẳng',
    qualityEn: 'Deep calm · Restoration · Fluid release',
  },
};

export const SANCTUARY_MODES: Record<SanctuaryMode, SanctuaryModeSpec> = {
  focus: {
    id: 'focus',
    labelVi: 'Tập trung sâu',
    labelEn: 'Deep Focus',
    subtitleVi: 'Nhịp thở vuông 4–4–4–4 · Sóng Alpha nhẹ',
    subtitleEn: '4–4–4–4 Box Breathing · Subtle Alpha pulse',
    durationsMin: [10, 15, 25, 45],
    defaultDurationMin: 25,
    cadence: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4 },
    binauralHz: 10,
    binauralLabelVi: 'Sóng Alpha 10Hz · Tập trung tỉnh thức',
    binauralLabelEn: '10Hz Alpha · Calm alertness',
    defaultMix: { harmony: 0.56, nature: 0.30, chimes: 0.68, binaural: 0.22 },
  },
  reset: {
    id: 'reset',
    labelVi: 'Cân bằng nhanh',
    labelEn: '3-Min Reset',
    subtitleVi: 'Nhịp thở 4–2–6 · Hạ căng thẳng giữa giờ',
    subtitleEn: '4–2–6 Reset Breathing · Midday nervous-system calm',
    durationsMin: [3, 5, 10],
    defaultDurationMin: 3,
    cadence: { inhale: 4, holdIn: 2, exhale: 6, holdOut: 0 },
    binauralHz: 7.83,
    binauralLabelVi: 'Nhịp Schumann 7.83Hz · Tái cân bằng',
    binauralLabelEn: '7.83Hz Schumann · Grounded reset',
    defaultMix: { harmony: 0.58, nature: 0.36, chimes: 0.74, binaural: 0.18 },
  },
  sleep: {
    id: 'sleep',
    labelVi: 'Thả lỏng trước ngủ',
    labelEn: 'Night Wind-Down',
    subtitleVi: 'Nhịp thở 4–7–8 · Thả chậm về sóng Theta',
    subtitleEn: '4–7–8 Wind-Down · Gentle Theta drift',
    durationsMin: [10, 15, 20, 30],
    defaultDurationMin: 15,
    cadence: { inhale: 4, holdIn: 7, exhale: 8, holdOut: 0 },
    binauralHz: 4,
    binauralLabelVi: 'Sóng Theta 4Hz · Thư giãn sâu',
    binauralLabelEn: '4Hz Theta · Deep wind-down',
    defaultMix: { harmony: 0.48, nature: 0.46, chimes: 0.52, binaural: 0.15 },
  },
};

/** Classical generative & balancing element mapping (Ngũ Hành tiết chế). */
const BALANCING_CHILD_ELEMENT: Record<FiveElement, FiveElement> = {
  Mộc: 'Hỏa',
  Hỏa: 'Thổ',
  Thổ: 'Kim',
  Kim: 'Thủy',
  Thủy: 'Mộc',
};

const MOTHER_ELEMENT: Record<FiveElement, FiveElement> = {
  Mộc: 'Thủy',
  Hỏa: 'Mộc',
  Thổ: 'Hỏa',
  Kim: 'Thổ',
  Thủy: 'Kim',
};

function recommendModeForContext(
  hour: number,
  dailyMode?: DailyEnergyMode
): SanctuaryMode {
  if (hour >= 21 || hour < 5) return 'sleep';
  if (dailyMode === 'restore') return 'reset';
  if (hour >= 12 && hour < 14) return 'reset';
  return 'focus';
}

/**
 * Resolve the user's personalized balancing element & daily mode deterministically
 * from real Bat Tu favorable elements and today's Daily Cosmic Pulse.
 */
export function resolveResonanceProfile(params: {
  batTu?: BatTuChart | null;
  dailyPulse?: DailyPulseReport | null;
  localHour?: number;
}): ResonanceRecommendation {
  const hour =
    typeof params.localHour === 'number' && Number.isFinite(params.localHour)
      ? Math.max(0, Math.min(23, Math.floor(params.localHour)))
      : 9;
  const pulse = params.dailyPulse ?? null;
  const mode = recommendModeForContext(hour, pulse?.mode);

  const fav = params.batTu?.dayMaster?.favorableElements ?? [];
  if (fav.length > 0) {
    // Prefer the first favorable element that softens today's caution/dominant stem when available.
    const todayEl = pulse?.dayStemElement;
    let picked: FiveElement = fav[0];
    if (todayEl && fav.includes(BALANCING_CHILD_ELEMENT[todayEl])) {
      picked = BALANCING_CHILD_ELEMENT[todayEl];
    } else if (todayEl && fav.includes(MOTHER_ELEMENT[todayEl]) && fav.length > 1 && fav[0] === todayEl) {
      picked = MOTHER_ELEMENT[todayEl];
    }
    const spec = ELEMENT_HARMONICS[picked];
    return {
      epistemicClass: 'SYMBOLIC',
      element: picked,
      mode,
      source: 'battu-favorable',
      reasonVi: todayEl
        ? `Dựa trên Dụng Thần Bát Tự (${fav.join(' / ')}) và Can ngày hành ${todayEl} (${pulse?.dayPillarCanChi ?? ''}), âm sắc ${picked} giúp tiết chế và cân bằng khí lực hôm nay.`
        : `Dựa trên Dụng Thần Bát Tự (${fav.join(' / ')}), hệ thống tinh chỉnh tần số ${picked} (${spec.octaveFreqHz}Hz) để bồi dưỡng sự cân bằng.`,
      reasonEn: todayEl
        ? `Aligned to your Four Pillars favorable element (${fav.join(' / ')}) and today's ${ELEMENT_LABELS_EN[todayEl]} day stem, ${ELEMENT_LABELS_EN[picked]} tones soften and harmonize today's rhythm.`
        : `Aligned to your Four Pillars favorable element (${fav.join(' / ')}), ${ELEMENT_LABELS_EN[picked]} (${spec.octaveFreqHz}Hz) provides your primary balancing resonance.`,
      spec,
    };
  }

  if (pulse?.dayStemElement) {
    const todayEl = pulse.dayStemElement;
    const picked = BALANCING_CHILD_ELEMENT[todayEl];
    const spec = ELEMENT_HARMONICS[picked];
    return {
      epistemicClass: 'SYMBOLIC',
      element: picked,
      mode,
      source: 'daily-balance',
      reasonVi: `Hôm nay (${pulse.dayPillarCanChi}) mang khí ${todayEl} — chọn âm sắc ${picked} để dẫn khí hài hòa theo nguyên lý tương sinh (thêm ngày sinh để đồng bộ Dụng Thần riêng).`,
      reasonEn: `Today (${pulse.dayPillarEn}) carries ${ELEMENT_LABELS_EN[todayEl]} energy — ${ELEMENT_LABELS_EN[picked]} tones smooth the flow. Add your birth data for personal Four Pillars tuning.`,
      spec,
    };
  }

  const spec = ELEMENT_HARMONICS.Thủy;
  return {
    epistemicClass: 'SYMBOLIC',
    element: 'Thủy',
    mode,
    source: 'default',
    reasonVi:
      'Đang dùng tần số nền Thủy 432Hz trung hòa. Nhập dữ liệu sinh để hệ thống tự động chọn Dụng Thần cá nhân.',
    reasonEn:
      'Using neutral 432Hz Water tuning. Enter your birth data to personalize to your Four Pillars balancing element.',
    spec,
  };
}

/**
 * Compute smooth breathing phase & normalized geometry scale at any elapsed time (seconds).
 */
export function computeBreathPhase(
  elapsedSec: number,
  cadence: BreathCadence
): BreathPhaseSnapshot {
  const safeElapsed = Number.isFinite(elapsedSec) && elapsedSec > 0 ? elapsedSec : 0;
  const rawSegments: Array<{
    key: BreathPhaseKey;
    dur: number;
    labelVi: string;
    labelEn: string;
  }> = [
    { key: 'inhale', dur: Math.max(0.5, cadence.inhale), labelVi: 'Hít vào', labelEn: 'Inhale' },
    { key: 'holdIn', dur: Math.max(0, cadence.holdIn), labelVi: 'Giữ nhịp', labelEn: 'Hold' },
    { key: 'exhale', dur: Math.max(0.5, cadence.exhale), labelVi: 'Thở ra', labelEn: 'Exhale' },
    { key: 'holdOut', dur: Math.max(0, cadence.holdOut), labelVi: 'Nghỉ tĩnh', labelEn: 'Rest' },
  ];
  const segments = rawSegments.filter((s) => s.dur > 0);

  const cycleLen = segments.reduce((sum, s) => sum + s.dur, 0);
  const cycleIndex = Math.floor(safeElapsed / cycleLen);
  let pos = safeElapsed % cycleLen;

  for (const seg of segments) {
    if (pos < seg.dur) {
      const progress = Math.max(0, Math.min(1, pos / seg.dur));
      const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI); // 0 -> 1 smooth
      let radiusFactor = 0.62;
      if (seg.key === 'inhale') radiusFactor = 0.62 + 0.38 * eased;
      else if (seg.key === 'holdIn') radiusFactor = 1;
      else if (seg.key === 'exhale') radiusFactor = 1 - 0.38 * eased;
      else radiusFactor = 0.62;

      return {
        phase: seg.key,
        labelVi: seg.labelVi,
        labelEn: seg.labelEn,
        progress,
        phaseRemainingSec: Math.max(1, Math.ceil(seg.dur - pos)),
        radiusFactor: Number(radiusFactor.toFixed(4)),
        cycleIndex,
      };
    }
    pos -= seg.dur;
  }

  return {
    phase: 'inhale',
    labelVi: 'Hít vào',
    labelEn: 'Inhale',
    progress: 0,
    phaseRemainingSec: Math.ceil(cadence.inhale),
    radiusFactor: 0.62,
    cycleIndex,
  };
}

/**
 * Compute real calibration statistics strictly from logged user sessions.
 * Returns null metrics when no sessions exist — zero fabricated numbers.
 */
export function computeResonanceStats(logs: SanctuarySessionLog[]): SanctuaryStats {
  if (!Array.isArray(logs) || logs.length === 0) {
    return {
      totalSessions: 0,
      totalMinutes: 0,
      avgCalmAfter: null,
      avgFocusAfter: null,
      avgCalmDelta: null,
      bestElement: null,
      bestMode: null,
      bestAmbient: null,
    };
  }

  let totalSec = 0;
  let calmSum = 0;
  let focusSum = 0;
  let deltaSum = 0;
  let deltaCount = 0;

  const byElement = new Map<FiveElement, { sum: number; count: number }>();
  const byMode = new Map<SanctuaryMode, { sum: number; count: number }>();
  const byAmbient = new Map<AmbientSoundId, { sum: number; count: number }>();

  for (const entry of logs) {
    totalSec += Math.max(0, entry.durationSec);
    calmSum += entry.calmAfter;
    focusSum += entry.focusAfter;
    if (typeof entry.calmBefore === 'number' && Number.isFinite(entry.calmBefore)) {
      deltaSum += entry.calmAfter - entry.calmBefore;
      deltaCount += 1;
    }
    const composite = (entry.calmAfter + entry.focusAfter) / 2;
    const elBucket = byElement.get(entry.element) ?? { sum: 0, count: 0 };
    elBucket.sum += composite;
    elBucket.count += 1;
    byElement.set(entry.element, elBucket);

    const modeBucket = byMode.get(entry.mode) ?? { sum: 0, count: 0 };
    modeBucket.sum += composite;
    modeBucket.count += 1;
    byMode.set(entry.mode, modeBucket);

    if (Array.isArray(entry.ambientIds)) {
      for (const id of entry.ambientIds) {
        if (!AMBIENT_SOUND_ORDER.includes(id)) continue;
        const ab = byAmbient.get(id) ?? { sum: 0, count: 0 };
        ab.sum += composite;
        ab.count += 1;
        byAmbient.set(id, ab);
      }
    }
  }

  let bestElement: SanctuaryStats['bestElement'] = null;
  for (const [element, b] of byElement.entries()) {
    const avg = Number((b.sum / b.count).toFixed(2));
    if (
      !bestElement ||
      avg > bestElement.avgScore ||
      (avg === bestElement.avgScore && b.count > bestElement.sessions)
    ) {
      bestElement = { element, avgScore: avg, sessions: b.count };
    }
  }

  let bestMode: SanctuaryStats['bestMode'] = null;
  for (const [mode, b] of byMode.entries()) {
    const avg = Number((b.sum / b.count).toFixed(2));
    if (
      !bestMode ||
      avg > bestMode.avgScore ||
      (avg === bestMode.avgScore && b.count > bestMode.sessions)
    ) {
      bestMode = { mode, avgScore: avg, sessions: b.count };
    }
  }

  let bestAmbient: SanctuaryStats['bestAmbient'] = null;
  for (const [ambientId, b] of byAmbient.entries()) {
    const avg = Number((b.sum / b.count).toFixed(2));
    if (
      !bestAmbient ||
      avg > bestAmbient.avgScore ||
      (avg === bestAmbient.avgScore && b.count > bestAmbient.sessions)
    ) {
      bestAmbient = { ambientId, avgScore: avg, sessions: b.count };
    }
  }

  return {
    totalSessions: logs.length,
    totalMinutes: Math.max(1, Math.round(totalSec / 60)),
    avgCalmAfter: Number((calmSum / logs.length).toFixed(1)),
    avgFocusAfter: Number((focusSum / logs.length).toFixed(1)),
    avgCalmDelta: deltaCount > 0 ? Number((deltaSum / deltaCount).toFixed(1)) : null,
    bestElement,
    bestMode,
    bestAmbient,
  };
}

export function formatTimerClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function sanctuaryStorageKey(userId?: string | null): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'guest';
  return `tm_sanctuary_sessions_v1:${scope}`;
}

export function loadSanctuaryLogs(userId?: string | null): SanctuarySessionLog[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(sanctuaryStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 120) : [];
  } catch {
    return [];
  }
}

export function saveSanctuaryLogs(
  logs: SanctuarySessionLog[],
  userId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      sanctuaryStorageKey(userId),
      JSON.stringify(logs.slice(0, 120))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getElementLabel(element: FiveElement, lang: Language): string {
  return lang === 'vi' ? element : ELEMENT_LABELS_EN[element];
}

// ---------------------------------------------------------------------------
// Extended Studio Ambient Soundscape Library (100% procedural, offline-ready)
// ---------------------------------------------------------------------------

export type AmbientSoundId =
  | 'rain'
  | 'ocean'
  | 'forest'
  | 'stream'
  | 'fireplace'
  | 'wind'
  | 'temple'
  | 'brown';

export type AmbientLevels = Partial<Record<AmbientSoundId, number>>;

export interface AmbientSoundSpec {
  id: AmbientSoundId;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
  bestForVi: string;
  bestForEn: string;
  accentHex: string;
  defaultLevel: number;
  elementAffinity: readonly FiveElement[];
}

export const AMBIENT_SOUND_ORDER: readonly AmbientSoundId[] = [
  'rain',
  'ocean',
  'forest',
  'stream',
  'fireplace',
  'wind',
  'temple',
  'brown',
] as const;

export const AMBIENT_SOUNDS: Record<AmbientSoundId, AmbientSoundSpec> = {
  rain: {
    id: 'rain',
    labelVi: 'Mưa hiên nhà',
    labelEn: 'Gentle Rain',
    shortVi: 'Giọt rơi êm dịu',
    shortEn: 'Soft porch drops',
    bestForVi: 'Dễ ngủ · Giảm tiếng ồn nền · Xoa dịu lo âu',
    bestForEn: 'Sleep · Noise masking · Soothing anxiety',
    accentHex: '#7DD3FC',
    defaultLevel: 0.58,
    elementAffinity: ['Thủy', 'Kim'],
  },
  ocean: {
    id: 'ocean',
    labelVi: 'Sóng biển đêm',
    labelEn: 'Ocean Surf',
    shortVi: 'Nhịp sóng dào dạt',
    shortEn: 'Slow tidal waves',
    bestForVi: 'Thả lỏng sâu · Hô hấp đều · Hạ nhịp tim',
    bestForEn: 'Deep release · Steady breath · Unwinding',
    accentHex: '#38BDF8',
    defaultLevel: 0.55,
    elementAffinity: ['Thủy', 'Thổ'],
  },
  forest: {
    id: 'forest',
    labelVi: 'Rừng sớm & chim xa',
    labelEn: 'Morning Forest',
    shortVi: 'Gió lá & tiếng chim thưa',
    shortEn: 'Canopy breeze & distant birds',
    bestForVi: 'Sáng tạo · Tái tạo năng lượng · Sáng tỉnh táo',
    bestForEn: 'Creativity · Renewal · Calm morning',
    accentHex: '#6EE7B7',
    defaultLevel: 0.5,
    elementAffinity: ['Mộc', 'Hỏa'],
  },
  stream: {
    id: 'stream',
    labelVi: 'Suối nguồn róc rách',
    labelEn: 'Mountain Stream',
    shortVi: 'Nước chảy thanh trong',
    shortEn: 'Clear flowing brook',
    bestForVi: 'Học tập · Đọc sách · Thanh lọc tâm trí',
    bestForEn: 'Studying · Reading · Mental clarity',
    accentHex: '#5EEAD4',
    defaultLevel: 0.5,
    elementAffinity: ['Thủy', 'Mộc'],
  },
  fireplace: {
    id: 'fireplace',
    labelVi: 'Lò sưởi ấm áp',
    labelEn: 'Warm Hearth',
    shortVi: 'Củi tí tách dịu nhẹ',
    shortEn: 'Gentle cedar embers',
    bestForVi: 'Cảm giác an toàn · Đêm lạnh · Chữa lành cảm xúc',
    bestForEn: 'Cozy safety · Evening warmth · Comfort',
    accentHex: '#F59E6B',
    defaultLevel: 0.48,
    elementAffinity: ['Hỏa', 'Thổ'],
  },
  wind: {
    id: 'wind',
    labelVi: 'Gió thông trên đồi',
    labelEn: 'Pine Ridge Wind',
    shortVi: 'Làn gió luân chuyển',
    shortEn: 'Sweeping highland air',
    bestForVi: 'Thiền sâu · Thoáng đầu óc · Xả áp lực',
    bestForEn: 'Meditation · Mental space · Decompression',
    accentHex: '#CBD5E1',
    defaultLevel: 0.45,
    elementAffinity: ['Kim', 'Mộc'],
  },
  temple: {
    id: 'temple',
    labelVi: 'Đêm thiền viện',
    labelEn: 'Night Temple',
    shortVi: 'Tĩnh mịch & tiếng dế xa',
    shortEn: 'Quiet courtyard & soft dusk',
    bestForVi: 'Tĩnh tọa · Chiêm nghiệm · Buông bỏ suy nghĩ',
    bestForEn: 'Stillness · Reflection · Letting go',
    accentHex: '#E5C76B',
    defaultLevel: 0.44,
    elementAffinity: ['Thổ', 'Kim'],
  },
  brown: {
    id: 'brown',
    labelVi: 'Sóng nâu tĩnh sâu',
    labelEn: 'Deep Brown Noise',
    shortVi: 'Che chắn mọi xao nhãng',
    shortEn: 'Velvet distraction mask',
    bestForVi: 'Tập trung cường độ cao · Chặn tiếng ồn · Tắt dòng suy nghĩ',
    bestForEn: 'Deep focus · Blocking chatter · Quiet mind',
    accentHex: '#D4AF37',
    defaultLevel: 0.46,
    elementAffinity: ['Thổ', 'Thủy'],
  },
};

export type SolfeggioToneId = 'none' | '174' | '396' | '432' | '528' | '639' | '741';

export interface SolfeggioToneSpec {
  id: SolfeggioToneId;
  hz: number | null;
  labelVi: string;
  labelEn: string;
  benefitVi: string;
  benefitEn: string;
}

export const SOLFEGGIO_TONES: readonly SolfeggioToneSpec[] = [
  { id: 'none', hz: null, labelVi: 'Theo Ngũ Âm', labelEn: 'Element Root', benefitVi: 'Dùng nốt gốc theo Hành đã chọn', benefitEn: 'Follow active element root tone' },
  { id: '174', hz: 174, labelVi: '174 Hz', labelEn: '174 Hz', benefitVi: 'Êm trầm · Thả lỏng cơ thể', benefitEn: 'Deep grounding · Physical release' },
  { id: '396', hz: 396, labelVi: '396 Hz', labelEn: '396 Hz', benefitVi: 'Giải tỏa lo âu · Bớt nặng nề', benefitEn: 'Release tension & worry' },
  { id: '432', hz: 432, labelVi: '432 Hz', labelEn: '432 Hz', benefitVi: 'Cân bằng tự nhiên · Dịu tâm', benefitEn: 'Natural harmonic balance' },
  { id: '528', hz: 528, labelVi: '528 Hz', labelEn: '528 Hz', benefitVi: 'Sáng trong · Tái tạo tinh thần', benefitEn: 'Clear renewal & calm uplift' },
  { id: '639', hz: 639, labelVi: '639 Hz', labelEn: '639 Hz', benefitVi: 'Hòa hợp · Xoa dịu cảm xúc', benefitEn: 'Warmth & emotional ease' },
  { id: '741', hz: 741, labelVi: '741 Hz', labelEn: '741 Hz', benefitVi: 'Thanh lọc · Mở lối tập trung', benefitEn: 'Mental declutter & clarity' },
] as const;

export function resolveSolfeggioFreqHz(id: SolfeggioToneId | undefined, fallbackOctaveHz: number): number {
  const match = SOLFEGGIO_TONES.find((t) => t.id === id);
  if (!match || match.hz === null) return fallbackOctaveHz;
  // Fold very high tones softly down into pleasant chest/mid-warm register
  if (match.hz > 460) return Number((match.hz / 2).toFixed(2));
  return match.hz;
}

export function getActiveAmbientIds(levels: AmbientLevels): AmbientSoundId[] {
  return AMBIENT_SOUND_ORDER.filter((id) => (levels[id] ?? 0) > 0.02);
}

// ---------------------------------------------------------------------------
// User Intent & Curated Soundscape Recipes
// ---------------------------------------------------------------------------

export type UserIntentId =
  | 'stress'
  | 'focus'
  | 'sleep'
  | 'anxious'
  | 'creative'
  | 'fatigue'
  | 'emotional'
  | 'morning';

export interface UserIntentSpec {
  id: UserIntentId;
  labelVi: string;
  labelEn: string;
  hintVi: string;
  hintEn: string;
  recommendedMode: SanctuaryMode;
  preferredBinauralHz: number;
  preferredAmbient: readonly AmbientSoundId[];
  preferredSolfeggio: SolfeggioToneId;
  preferredElements: readonly FiveElement[];
}

export const USER_INTENT_ORDER: readonly UserIntentId[] = [
  'stress',
  'focus',
  'sleep',
  'anxious',
  'creative',
  'fatigue',
  'emotional',
  'morning',
] as const;

export const USER_INTENTS: Record<UserIntentId, UserIntentSpec> = {
  stress: {
    id: 'stress',
    labelVi: 'Căng thẳng',
    labelEn: 'Stressed',
    hintVi: 'Xả áp lực nhanh',
    hintEn: 'Fast pressure release',
    recommendedMode: 'reset',
    preferredBinauralHz: 7.83,
    preferredAmbient: ['rain', 'ocean'],
    preferredSolfeggio: '396',
    preferredElements: ['Thủy', 'Thổ'],
  },
  focus: {
    id: 'focus',
    labelVi: 'Tập trung sâu',
    labelEn: 'Deep Focus',
    hintVi: 'Làm việc / học tập',
    hintEn: 'Work / study flow',
    recommendedMode: 'focus',
    preferredBinauralHz: 10,
    preferredAmbient: ['brown', 'stream'],
    preferredSolfeggio: '741',
    preferredElements: ['Kim', 'Thổ'],
  },
  sleep: {
    id: 'sleep',
    labelVi: 'Khó ngủ',
    labelEn: 'Need Sleep',
    hintVi: 'Thả chậm vào giấc',
    hintEn: 'Drift into rest',
    recommendedMode: 'sleep',
    preferredBinauralHz: 2.5,
    preferredAmbient: ['rain', 'ocean', 'temple'],
    preferredSolfeggio: '174',
    preferredElements: ['Thủy', 'Thổ'],
  },
  anxious: {
    id: 'anxious',
    labelVi: 'Lo âu / Bồn chồn',
    labelEn: 'Anxious',
    hintVi: 'Neo lại nhịp thở',
    hintEn: 'Anchor breathing',
    recommendedMode: 'reset',
    preferredBinauralHz: 6,
    preferredAmbient: ['ocean', 'fireplace'],
    preferredSolfeggio: '396',
    preferredElements: ['Thổ', 'Thủy'],
  },
  creative: {
    id: 'creative',
    labelVi: 'Sáng tạo',
    labelEn: 'Creative',
    hintVi: 'Khơi dòng ý tưởng',
    hintEn: 'Open fresh ideas',
    recommendedMode: 'focus',
    preferredBinauralHz: 8,
    preferredAmbient: ['forest', 'stream'],
    preferredSolfeggio: '528',
    preferredElements: ['Mộc', 'Hỏa'],
  },
  fatigue: {
    id: 'fatigue',
    labelVi: 'Mệt mỏi',
    labelEn: 'Low Energy',
    hintVi: 'Phục hồi sinh lực',
    hintEn: 'Gentle recharge',
    recommendedMode: 'reset',
    preferredBinauralHz: 7.83,
    preferredAmbient: ['forest', 'wind'],
    preferredSolfeggio: '528',
    preferredElements: ['Mộc', 'Hỏa'],
  },
  emotional: {
    id: 'emotional',
    labelVi: 'Xoa dịu cảm xúc',
    labelEn: 'Emotional Ease',
    hintVi: 'Ấm áp & tự thương',
    hintEn: 'Warmth & comfort',
    recommendedMode: 'reset',
    preferredBinauralHz: 6,
    preferredAmbient: ['fireplace', 'rain'],
    preferredSolfeggio: '639',
    preferredElements: ['Hỏa', 'Thổ'],
  },
  morning: {
    id: 'morning',
    labelVi: 'Khởi động sáng',
    labelEn: 'Morning Start',
    hintVi: 'Tỉnh táo nhẹ nhàng',
    hintEn: 'Clear start',
    recommendedMode: 'focus',
    preferredBinauralHz: 10,
    preferredAmbient: ['forest', 'stream'],
    preferredSolfeggio: '432',
    preferredElements: ['Mộc', 'Kim'],
  },
};

export interface SoundscapeRecipe {
  id: string;
  titleVi: string;
  titleEn: string;
  taglineVi: string;
  taglineEn: string;
  mode: SanctuaryMode;
  element: FiveElement;
  durationMin: number;
  binauralHz: number;
  solfeggio: SolfeggioToneId;
  reverbLevel: number;
  mix: SanctuaryMix;
  ambient: AmbientLevels;
  intents: readonly UserIntentId[];
  hourWindow: [number, number]; // inclusive start..exclusive end, supports wrap (e.g. 21..5)
  bestForVi: string;
  bestForEn: string;
}

export const SOUNDSCAPE_RECIPES: readonly SoundscapeRecipe[] = [
  {
    id: 'midnight-rain-temple',
    titleVi: 'Mưa Đêm Thiền Viện',
    titleEn: 'Midnight Rain Temple',
    taglineVi: 'Mưa hiên nhà · Đêm thiền viện · Sóng Delta 2.5Hz',
    taglineEn: 'Porch rain · Night temple · 2.5Hz Delta drift',
    mode: 'sleep',
    element: 'Thủy',
    durationMin: 20,
    binauralHz: 2.5,
    solfeggio: '174',
    reverbLevel: 0.56,
    mix: { harmony: 0.42, nature: 0.68, chimes: 0.34, binaural: 0.16 },
    ambient: { rain: 0.72, temple: 0.38 },
    intents: ['sleep', 'stress', 'anxious'],
    hourWindow: [21, 5],
    bestForVi: 'Khó ngủ, đầu óc suy nghĩ miên man về đêm',
    bestForEn: 'Insomnia, racing thoughts late at night',
  },
  {
    id: 'deep-work-brown',
    titleVi: 'Tĩnh Lặng Tập Trung Sâu',
    titleEn: 'Deep Work Shield',
    taglineVi: 'Sóng nâu tĩnh sâu · Suối nhỏ · Alpha 10Hz',
    taglineEn: 'Deep brown noise · Soft brook · 10Hz Alpha',
    mode: 'focus',
    element: 'Kim',
    durationMin: 25,
    binauralHz: 10,
    solfeggio: '741',
    reverbLevel: 0.24,
    mix: { harmony: 0.36, nature: 0.64, chimes: 0.28, binaural: 0.22 },
    ambient: { brown: 0.68, stream: 0.28 },
    intents: ['focus', 'morning'],
    hourWindow: [8, 12],
    bestForVi: 'Làm việc cần tập trung cao, nơi có tiếng ồn xung quanh',
    bestForEn: 'Deep work sprints in distracting environments',
  },
  {
    id: 'hearth-rain-comfort',
    titleVi: 'Mưa Ấm Bên Lò Sưởi',
    titleEn: 'Rain & Warm Hearth',
    taglineVi: 'Mưa hiên nhà · Lò sưởi ấm · Tần số 639Hz',
    taglineEn: 'Gentle rain · Cedar hearth · 639Hz warmth',
    mode: 'reset',
    element: 'Hỏa',
    durationMin: 10,
    binauralHz: 6,
    solfeggio: '639',
    reverbLevel: 0.44,
    mix: { harmony: 0.48, nature: 0.62, chimes: 0.46, binaural: 0.14 },
    ambient: { rain: 0.56, fireplace: 0.58 },
    intents: ['emotional', 'anxious', 'stress', 'sleep'],
    hourWindow: [17, 23],
    bestForVi: 'Tối mệt mỏi, cần cảm giác an toàn và ấm lòng',
    bestForEn: 'Evening comfort, emotional unwinding',
  },
  {
    id: 'ocean-breath-reset',
    titleVi: 'Nhịp Sóng Hạ Áp Lực',
    titleEn: 'Ocean Breath Reset',
    taglineVi: 'Sóng biển đêm · Gió nhẹ · Schumann 7.83Hz',
    taglineEn: 'Ocean surf · Soft breeze · 7.83Hz Schumann',
    mode: 'reset',
    element: 'Thủy',
    durationMin: 5,
    binauralHz: 7.83,
    solfeggio: '396',
    reverbLevel: 0.48,
    mix: { harmony: 0.46, nature: 0.66, chimes: 0.52, binaural: 0.18 },
    ambient: { ocean: 0.72, wind: 0.30 },
    intents: ['stress', 'anxious', 'fatigue'],
    hourWindow: [12, 18],
    bestForVi: 'Giữa ngày căng thẳng, tim đập nhanh hoặc vừa họp xong',
    bestForEn: 'Midday reset after intense meetings or tension',
  },
  {
    id: 'morning-forest-flow',
    titleVi: 'Rừng Sớm Khơi Nguồn',
    titleEn: 'Morning Forest Flow',
    taglineVi: 'Rừng sớm & chim xa · Suối nguồn · 528Hz',
    taglineEn: 'Morning forest · Clear stream · 528Hz',
    mode: 'focus',
    element: 'Mộc',
    durationMin: 15,
    binauralHz: 10,
    solfeggio: '528',
    reverbLevel: 0.36,
    mix: { harmony: 0.44, nature: 0.65, chimes: 0.48, binaural: 0.18 },
    ambient: { forest: 0.66, stream: 0.48 },
    intents: ['morning', 'creative', 'fatigue'],
    hourWindow: [5, 11],
    bestForVi: 'Khởi động buổi sáng tươi tỉnh hoặc lên ý tưởng mới',
    bestForEn: 'Fresh morning clarity and creative brainstorming',
  },
  {
    id: 'pine-wind-stillness',
    titleVi: 'Gió Thông Đỉnh Núi',
    titleEn: 'Pine Ridge Stillness',
    taglineVi: 'Gió thông · Đêm thiền viện · Ngũ Âm 432Hz',
    taglineEn: 'Pine wind · Temple hush · 432Hz root',
    mode: 'reset',
    element: 'Thổ',
    durationMin: 10,
    binauralHz: 7.83,
    solfeggio: '432',
    reverbLevel: 0.52,
    mix: { harmony: 0.50, nature: 0.58, chimes: 0.58, binaural: 0.15 },
    ambient: { wind: 0.62, temple: 0.40 },
    intents: ['anxious', 'stress', 'emotional'],
    hourWindow: [14, 21],
    bestForVi: 'Đầu óc bí bách, cần không gian thoáng rộng và tĩnh tại',
    bestForEn: 'Clearing mental clutter and restoring calm presence',
  },
  {
    id: 'creative-stream-528',
    titleVi: 'Suối Sáng Tạo 528Hz',
    titleEn: 'Creative Brook 528Hz',
    taglineVi: 'Suối nguồn · Rừng sớm · Sóng Alpha–Theta 8Hz',
    taglineEn: 'Mountain stream · Forest air · 8Hz flow',
    mode: 'focus',
    element: 'Mộc',
    durationMin: 25,
    binauralHz: 8,
    solfeggio: '528',
    reverbLevel: 0.38,
    mix: { harmony: 0.46, nature: 0.58, chimes: 0.44, binaural: 0.18 },
    ambient: { stream: 0.66, forest: 0.42 },
    intents: ['creative', 'focus', 'morning'],
    hourWindow: [9, 17],
    bestForVi: 'Viết lách, thiết kế, giải quyết vấn đề cần góc nhìn mới',
    bestForEn: 'Writing, design, and imaginative deep work',
  },
  {
    id: 'deep-ocean-delta',
    titleVi: 'Biển Đêm Ru Giấc Sâu',
    titleEn: 'Deep Ocean Slumber',
    taglineVi: 'Sóng biển đêm · Sóng nâu dịu · Theta 4Hz',
    taglineEn: 'Ocean surf · Soft brown noise · 4Hz Theta',
    mode: 'sleep',
    element: 'Thổ',
    durationMin: 30,
    binauralHz: 4,
    solfeggio: '174',
    reverbLevel: 0.58,
    mix: { harmony: 0.38, nature: 0.72, chimes: 0.25, binaural: 0.15 },
    ambient: { ocean: 0.68, brown: 0.42 },
    intents: ['sleep', 'fatigue'],
    hourWindow: [21, 6],
    bestForVi: 'Thư giãn toàn thân trước giờ ngủ sâu, che tiếng ồn phố',
    bestForEn: 'Full-body wind-down blocking city noise overnight',
  },
] as const;

function isHourInWindow(hour: number, [start, end]: [number, number]): boolean {
  if (start === end) return true;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

export interface SmartSoundRecommendation {
  epistemicClass: 'SYMBOLIC';
  primary: SoundscapeRecipe;
  alternatives: SoundscapeRecipe[];
  reasonVi: string;
  reasonEn: string;
  tagsVi: string[];
  tagsEn: string[];
  baseElement: FiveElement;
  signalSource: 'intent' | 'pulse' | 'history' | 'battu' | 'time';
}

/**
 * Smart multi-signal soundscape recommender combining:
 * 1) User's chosen intent/mood right now
 * 2) Latest optical BPM handoff (if available)
 * 3) Bát Tự favorable element & Daily Cosmic Pulse
 * 4) Real logged effectiveness history (calm delta & focus scores)
 * 5) Current local time-of-day
 */
export function recommendSoundscapesForContext(params: {
  intent?: UserIntentId | null;
  batTu?: BatTuChart | null;
  dailyPulse?: DailyPulseReport | null;
  localHour?: number;
  lastBpm?: number | null;
  logs?: SanctuarySessionLog[];
}): SmartSoundRecommendation {
  const hour =
    typeof params.localHour === 'number' && Number.isFinite(params.localHour)
      ? ((Math.floor(params.localHour) % 24) + 24) % 24
      : 9;
  const profile = resolveResonanceProfile({
    batTu: params.batTu,
    dailyPulse: params.dailyPulse,
    localHour: hour,
  });
  const stats = computeResonanceStats(params.logs ?? []);
  const intent = params.intent ?? null;
  const intentSpec = intent ? USER_INTENTS[intent] : null;
  const highBpm = typeof params.lastBpm === 'number' && params.lastBpm >= 84;

  // Score every recipe deterministically
  const scored = SOUNDSCAPE_RECIPES.map((recipe) => {
    let score = 0;

    // 1. Explicit intent (highest priority so user feels understood instantly)
    if (intent && recipe.intents.includes(intent)) score += 36;
    if (intentSpec && recipe.mode === intentSpec.recommendedMode) score += 12;
    if (intentSpec && intentSpec.preferredElements.includes(recipe.element)) score += 6;

    // 2. Time of day fit
    if (isHourInWindow(hour, recipe.hourWindow)) score += 16;

    // 3. BioPulse elevated heart rate safety nudge toward calming/slow modes
    if (highBpm) {
      if (recipe.mode === 'reset' || recipe.mode === 'sleep') score += 18;
      if (recipe.ambient.ocean || recipe.ambient.rain) score += 8;
    }

    // 4. Bát Tự & Daily Pulse balancing element match
    if (recipe.element === profile.element) score += 14;
    if (recipe.mode === profile.mode) score += 8;

    // 5. Real user history effectiveness boost
    if (stats.bestElement && recipe.element === stats.bestElement.element && stats.bestElement.sessions >= 1) {
      score += 11;
    }
    if (stats.bestAmbient && (recipe.ambient[stats.bestAmbient.ambientId] ?? 0) > 0.2) {
      score += 10;
    }
    if (stats.bestMode && recipe.mode === stats.bestMode.mode) {
      score += 6;
    }

    return { recipe, score };
  }).sort((a, b) => b.score - a.score);

  const primary = scored[0].recipe;
  const alternatives = scored.slice(1, 4).map((s) => s.recipe);

  const tagsVi: string[] = [];
  const tagsEn: string[] = [];
  const reasonsVi: string[] = [];
  const reasonsEn: string[] = [];
  let signalSource: SmartSoundRecommendation['signalSource'] = 'time';

  if (intentSpec) {
    signalSource = 'intent';
    tagsVi.push(intentSpec.labelVi);
    tagsEn.push(intentSpec.labelEn);
    reasonsVi.push(`khớp nhu cầu “${intentSpec.labelVi.toLowerCase()}” hiện tại`);
    reasonsEn.push(`matched to your “${intentSpec.labelEn.toLowerCase()}” intent`);
  }

  if (highBpm && params.lastBpm) {
    signalSource = signalSource === 'time' ? 'pulse' : signalSource;
    tagsVi.push(`Nhịp tim ${params.lastBpm} BPM`);
    tagsEn.push(`${params.lastBpm} BPM`);
    reasonsVi.push(`nhịp tim đang hơi nhanh (${params.lastBpm} BPM) nên ưu tiên âm sóng chậm`);
    reasonsEn.push(`elevated pulse (${params.lastBpm} BPM) favors slower calming waves`);
  }

  if (stats.bestAmbient && (primary.ambient[stats.bestAmbient.ambientId] ?? 0) > 0.2) {
    if (signalSource === 'time') signalSource = 'history';
    const amb = AMBIENT_SOUNDS[stats.bestAmbient.ambientId];
    tagsVi.push(`Hợp nhất: ${amb.labelVi}`);
    tagsEn.push(`Top logged: ${amb.labelEn}`);
    reasonsVi.push(`bạn từng chấm điểm thư giãn cao với ${amb.labelVi.toLowerCase()}`);
    reasonsEn.push(`you logged strong calm scores with ${amb.labelEn.toLowerCase()}`);
  } else if (profile.source === 'battu-favorable') {
    if (signalSource === 'time') signalSource = 'battu';
    tagsVi.push(`Dụng thần ${profile.element}`);
    tagsEn.push(`Favorable ${ELEMENT_LABELS_EN[profile.element]}`);
    reasonsVi.push(`đồng bộ Dụng Thần Bát Tự hành ${profile.element}`);
    reasonsEn.push(`tuned to your favorable ${ELEMENT_LABELS_EN[profile.element]} element`);
  }

  const timeLabelVi = hour >= 21 || hour < 5 ? 'đêm muộn' : hour < 11 ? 'buổi sáng' : hour < 14 ? 'giữa trưa' : hour < 18 ? 'buổi chiều' : 'buổi tối';
  const timeLabelEn = hour >= 21 || hour < 5 ? 'late night' : hour < 11 ? 'morning' : hour < 14 ? 'midday' : hour < 18 ? 'afternoon' : 'evening';
  tagsVi.push(`Khung ${timeLabelVi}`);
  tagsEn.push(timeLabelEn);

  const reasonVi =
    reasonsVi.length > 0
      ? `Gợi ý “${primary.titleVi}” vì ${reasonsVi.join(', ')} trong khung ${timeLabelVi}.`
      : `Khung ${timeLabelVi} hợp nhất với “${primary.titleVi}” — ${primary.bestForVi.toLowerCase()}.`;
  const reasonEn =
    reasonsEn.length > 0
      ? `Suggesting “${primary.titleEn}” because ${reasonsEn.join(', ')} for this ${timeLabelEn}.`
      : `Ideal for ${timeLabelEn}: “${primary.titleEn}” — ${primary.bestForEn.toLowerCase()}.`;

  return {
    epistemicClass: 'SYMBOLIC',
    primary,
    alternatives,
    reasonVi,
    reasonEn,
    tagsVi: tagsVi.slice(0, 3),
    tagsEn: tagsEn.slice(0, 3),
    baseElement: profile.element,
    signalSource,
  };
}

// ---------------------------------------------------------------------------
// Daily Ritual, Streak & Habit Loop (100% real logged sessions)
// ---------------------------------------------------------------------------

export interface HabitDayPoint {
  dateIso: string;
  labelVi: string;
  labelEn: string;
  minutes: number;
  sessions: number;
  isToday: boolean;
}

export interface SanctuaryHabitStats {
  currentStreakDays: number;
  longestStreakDays: number;
  todayMinutes: number;
  sessionsToday: number;
  dailyGoalMin: number;
  todayGoalMet: boolean;
  ritualsDoneToday: {
    morning: boolean; // 04:00..11:59
    midday: boolean; // 12:00..17:59
    evening: boolean; // 18:00..03:59
  };
  last7Days: HabitDayPoint[];
}

function toLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysLocal(date: Date, delta: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + delta);
  return next;
}

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const WEEKDAY_SHORT_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export function computeSanctuaryHabitStats(
  logs: SanctuarySessionLog[],
  dailyGoalMin = 10,
  now: Date = new Date()
): SanctuaryHabitStats {
  const safeGoal = Math.max(3, Math.min(120, Math.round(dailyGoalMin)));
  const todayIso = toLocalDateIso(now);

  const minutesByDate = new Map<string, number>();
  const sessionsByDate = new Map<string, number>();
  const ritualsDoneToday = { morning: false, midday: false, evening: false };

  for (const entry of logs) {
    const mins = Math.max(0.5, (entry.durationSec || 0) / 60);
    const iso = entry.dateIso;
    minutesByDate.set(iso, (minutesByDate.get(iso) ?? 0) + mins);
    sessionsByDate.set(iso, (sessionsByDate.get(iso) ?? 0) + 1);

    if (iso === todayIso) {
      const parsed = new Date(entry.createdAt);
      const hr = Number.isNaN(parsed.getTime()) ? now.getHours() : parsed.getHours();
      if (hr >= 4 && hr < 12) ritualsDoneToday.morning = true;
      else if (hr >= 12 && hr < 18) ritualsDoneToday.midday = true;
      else ritualsDoneToday.evening = true;
    }
  }

  // Last 7 days strip
  const last7Days: HabitDayPoint[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const d = addDaysLocal(now, offset);
    const iso = toLocalDateIso(d);
    const wd = d.getDay();
    last7Days.push({
      dateIso: iso,
      labelVi: WEEKDAY_SHORT_VI[wd],
      labelEn: WEEKDAY_SHORT_EN[wd],
      minutes: Math.round(minutesByDate.get(iso) ?? 0),
      sessions: sessionsByDate.get(iso) ?? 0,
      isToday: offset === 0,
    });
  }

  // Current streak (keeps streak alive if user practiced yesterday even before practicing today)
  let currentStreakDays = 0;
  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!sessionsByDate.has(toLocalDateIso(cursor))) {
    cursor = addDaysLocal(cursor, -1);
  }
  while (sessionsByDate.has(toLocalDateIso(cursor))) {
    currentStreakDays += 1;
    cursor = addDaysLocal(cursor, -1);
  }

  // Longest streak across all logged dates
  const uniqueSorted = [...sessionsByDate.keys()].sort();
  let longestStreakDays = 0;
  let run = 0;
  let prevMs: number | null = null;
  for (const iso of uniqueSorted) {
    const [y, m, d] = iso.split('-').map(Number);
    const curMs = Date.UTC(y, (m || 1) - 1, d || 1);
    if (prevMs !== null && Math.round((curMs - prevMs) / 86_400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreakDays) longestStreakDays = run;
    prevMs = curMs;
  }

  const todayMinutes = Math.round(minutesByDate.get(todayIso) ?? 0);
  const sessionsToday = sessionsByDate.get(todayIso) ?? 0;

  return {
    currentStreakDays,
    longestStreakDays,
    todayMinutes,
    sessionsToday,
    dailyGoalMin: safeGoal,
    todayGoalMet: todayMinutes >= safeGoal,
    ritualsDoneToday,
    last7Days,
  };
}

// ---------------------------------------------------------------------------
// Saved Custom Presets & Persistent Sanctuary Preferences (per-account)
// ---------------------------------------------------------------------------

export interface SanctuarySavedPreset {
  id: string;
  name: string;
  createdAt: string;
  mode: SanctuaryMode;
  element: FiveElement;
  durationMin: number;
  binauralHz: number;
  solfeggio: SolfeggioToneId;
  reverbLevel: number;
  mix: SanctuaryMix;
  ambient: AmbientLevels;
}

export interface SanctuaryPreferences {
  dailyGoalMin: number;
  lastMode?: SanctuaryMode;
  lastElement?: FiveElement;
  lastDurationMin?: number;
  lastBinauralHz?: number;
  lastSolfeggio?: SolfeggioToneId;
  lastReverbLevel?: number;
  lastMix?: SanctuaryMix;
  lastAmbient?: AmbientLevels;
  breathBell?: boolean;
  fadeOutEnabled?: boolean;
}

function sanctuaryPresetsKey(userId?: string | null): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'guest';
  return `tm_sanctuary_presets_v1:${scope}`;
}

function sanctuaryPrefsKey(userId?: string | null): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'guest';
  return `tm_sanctuary_prefs_v1:${scope}`;
}

export function loadSanctuaryPresets(userId?: string | null): SanctuarySavedPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(sanctuaryPresetsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function saveSanctuaryPresets(
  presets: SanctuarySavedPreset[],
  userId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      sanctuaryPresetsKey(userId),
      JSON.stringify(presets.slice(0, 12))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadSanctuaryPrefs(userId?: string | null): SanctuaryPreferences {
  if (typeof window === 'undefined') return { dailyGoalMin: 10, fadeOutEnabled: true };
  try {
    const raw = window.localStorage.getItem(sanctuaryPrefsKey(userId));
    if (!raw) return { dailyGoalMin: 10, fadeOutEnabled: true };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { dailyGoalMin: 10, fadeOutEnabled: true };
    return {
      dailyGoalMin: typeof parsed.dailyGoalMin === 'number' ? Math.max(3, Math.min(120, parsed.dailyGoalMin)) : 10,
      lastMode: parsed.lastMode,
      lastElement: parsed.lastElement,
      lastDurationMin: typeof parsed.lastDurationMin === 'number' ? parsed.lastDurationMin : undefined,
      lastBinauralHz: typeof parsed.lastBinauralHz === 'number' ? parsed.lastBinauralHz : undefined,
      lastSolfeggio: parsed.lastSolfeggio,
      lastReverbLevel: typeof parsed.lastReverbLevel === 'number' ? parsed.lastReverbLevel : undefined,
      lastMix: parsed.lastMix,
      lastAmbient: parsed.lastAmbient,
      breathBell: Boolean(parsed.breathBell),
      fadeOutEnabled: parsed.fadeOutEnabled !== false,
    };
  } catch {
    return { dailyGoalMin: 10, fadeOutEnabled: true };
  }
}

export function saveSanctuaryPrefs(
  prefs: SanctuaryPreferences,
  userId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(sanctuaryPrefsKey(userId), JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

