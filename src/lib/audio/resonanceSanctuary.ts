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
}

export interface SanctuaryStats {
  totalSessions: number;
  totalMinutes: number;
  avgCalmAfter: number | null;
  avgFocusAfter: number | null;
  avgCalmDelta: number | null;
  bestElement: { element: FiveElement; avgScore: number; sessions: number } | null;
  bestMode: { mode: SanctuaryMode; avgScore: number; sessions: number } | null;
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
    };
  }

  let totalSec = 0;
  let calmSum = 0;
  let focusSum = 0;
  let deltaSum = 0;
  let deltaCount = 0;

  const byElement = new Map<FiveElement, { sum: number; count: number }>();
  const byMode = new Map<SanctuaryMode, { sum: number; count: number }>();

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

  return {
    totalSessions: logs.length,
    totalMinutes: Math.max(1, Math.round(totalSec / 60)),
    avgCalmAfter: Number((calmSum / logs.length).toFixed(1)),
    avgFocusAfter: Number((focusSum / logs.length).toFixed(1)),
    avgCalmDelta: deltaCount > 0 ? Number((deltaSum / deltaCount).toFixed(1)) : null,
    bestElement,
    bestMode,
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
