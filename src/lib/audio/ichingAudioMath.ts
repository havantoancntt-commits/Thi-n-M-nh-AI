/**
 * Pure, deterministic acoustic & musical math for the Sacred I Ching Casting Ritual.
 * Zero DOM / WebAudio dependencies — fully unit-testable in Node.
 *
 * Uses classical Eastern pentatonic ratios (Ngũ Âm: Cung, Thương, Giác, Chủy, Vũ)
 * anchored in the warm A=432Hz Pythagorean frequency family so every hexagram
 * carries a unique, reverent, harmonious voice matching its Five Element.
 */

import type { LineValue } from '../calculations/iching';

export type SacredElementKey = 'Kim' | 'Mộc' | 'Thủy' | 'Hỏa' | 'Thổ';

export interface ElementVoiceSpec {
  element: SacredElementKey;
  rootHz: number; // Warm chest-register tonic (108..192Hz)
  scaleRatios: readonly number[]; // 6 ascending ratios (Hào 1 -> Hào 6)
  gongHz: number; // Deep Đại Hồng Chung fundamental
  filterCutoffHz: number;
}

export const ICHING_ELEMENT_VOICES: Record<SacredElementKey, ElementVoiceSpec> = {
  Thủy: {
    element: 'Thủy',
    rootHz: 108, // A2 (A4 = 432Hz)
    scaleRatios: [1, 6 / 5, 4 / 3, 3 / 2, 8 / 5, 2],
    gongHz: 72,
    filterCutoffHz: 1450,
  },
  Thổ: {
    element: 'Thổ',
    rootHz: 128, // C3 (C4 = 256Hz)
    scaleRatios: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2],
    gongHz: 85.3,
    filterCutoffHz: 1320,
  },
  Kim: {
    element: 'Kim',
    rootHz: 144, // D3 (D4 = 288Hz)
    scaleRatios: [1, 9 / 8, 4 / 3, 3 / 2, 16 / 9, 2],
    gongHz: 96,
    filterCutoffHz: 2100,
  },
  Mộc: {
    element: 'Mộc',
    rootHz: 162, // E3 (E4 = 324Hz)
    scaleRatios: [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5, 2],
    gongHz: 108,
    filterCutoffHz: 1760,
  },
  Hỏa: {
    element: 'Hỏa',
    rootHz: 192, // G3 (G4 = 384Hz)
    scaleRatios: [1, 9 / 8, 5 / 4, 3 / 2, 15 / 8, 2],
    gongHz: 96,
    filterCutoffHz: 1680,
  },
};

export function resolveElementVoice(element?: string | null): ElementVoiceSpec {
  if (element && element in ICHING_ELEMENT_VOICES) {
    return ICHING_ELEMENT_VOICES[element as SacredElementKey];
  }
  return ICHING_ELEMENT_VOICES.Thổ;
}

export interface LineRevealTone {
  freqHz: number;
  haloFreqHz: number | null; // Extra shimmering fifth/octave for moving lines (6/9)
  isMoving: boolean;
  isYang: boolean;
  pan: number; // subtle stereo drift (-0.35..+0.35)
  durationSec: number;
}

/**
 * Compute the sacred ascending chime tone for one hexagram line (index 0 = Hào 1 .. 5 = Hào 6).
 */
export function resolveHexagramLineTone(
  lineValue: LineValue,
  lineIndex: number,
  element?: string | null
): LineRevealTone {
  const voice = resolveElementVoice(element);
  const idx = Math.max(0, Math.min(5, Math.floor(lineIndex)));
  const ratio = voice.scaleRatios[idx];
  const isMoving = lineValue === 6 || lineValue === 9;
  const isYang = lineValue === 7 || lineValue === 9;

  // Base singing register (one octave above tonic for crystalline clarity)
  let freqHz = voice.rootHz * 2 * ratio;
  if (freqHz > 560) freqHz /= 2;

  // Moving lines carry a mystic upper-fifth shimmer signaling transformation
  const haloFreqHz = isMoving ? Number((freqHz * 1.498).toFixed(2)) : null;

  // Subtle upward stereo arc across the 6 lines
  const pan = Number((-0.34 + (idx / 5) * 0.68).toFixed(3));
  const durationSec = isMoving ? 3.8 : 2.3;

  return {
    freqHz: Number(freqHz.toFixed(2)),
    haloFreqHz,
    isMoving,
    isYang,
    pan,
    durationSec,
  };
}

export interface CoinImpactEvent {
  delayMs: number;
  freqHz: number;
  gain: number;
  pan: number;
  isBounce: boolean;
}

/**
 * Deterministic acoustic micro-schedule for tossing 3 antique bronze coins onto cedar wood.
 */
export function buildCoinTossTimings(throwIndex: number): CoinImpactEvent[] {
  const seed = Math.abs(Math.floor(throwIndex));
  const jitter = (offset: number) => ((seed * 37 + offset * 19) % 23) - 11; // -11..+11

  // 3 distinct bronze coins landing slightly staggered with natural bounce ticks
  const coins: Array<{ baseMs: number; baseHz: number; pan: number }> = [
    { baseMs: 28, baseHz: 2620 + jitter(1) * 14, pan: -0.36 },
    { baseMs: 74, baseHz: 2980 + jitter(2) * 16, pan: 0.04 },
    { baseMs: 118, baseHz: 2440 + jitter(3) * 12, pan: 0.38 },
  ];

  const events: CoinImpactEvent[] = [];
  for (let i = 0; i < coins.length; i += 1) {
    const c = coins[i];
    const landMs = Math.max(8, c.baseMs + Math.round(jitter(i + 4) * 0.6));
    events.push({
      delayMs: landMs,
      freqHz: c.baseHz,
      gain: 0.88 - i * 0.06,
      pan: c.pan,
      isBounce: false,
    });
    // Subtle metallic secondary bounce clink
    events.push({
      delayMs: landMs + 58 + (i * 11),
      freqHz: Math.round(c.baseHz * 1.045),
      gain: 0.34,
      pan: Number((c.pan * 0.85).toFixed(2)),
      isBounce: true,
    });
  }

  return events.sort((a, b) => a.delayMs - b.delayMs);
}

export interface RevealChordSpec {
  gongHz: number;
  bowlFreqsHz: number[];
  shimmerFreqsHz: number[];
  tailSec: number;
}

/**
 * Computes the grand temple reveal chord when a complete hexagram locks into view.
 */
export function resolveRevealChordHz(params: {
  element?: string | null;
  secondaryElement?: string | null;
  hasMovingLines: boolean;
  hexagramNumber: number;
}): RevealChordSpec {
  const primary = resolveElementVoice(params.element);
  const root = primary.rootHz;
  const n = Math.max(1, Math.min(64, Math.floor(params.hexagramNumber)));

  // Warm sacred fifth & octave bowl chord
  const bowlFreqsHz = [
    Number((root * 1.5).toFixed(2)),
    Number((root * 2).toFixed(2)),
    Number((root * 3).toFixed(2)),
  ];

  // If transformed hexagram has a different element, weave in a subtle bridge harmonic
  if (params.hasMovingLines) {
    const secondary = resolveElementVoice(params.secondaryElement);
    const bridgeRatio = secondary.rootHz !== primary.rootHz ? secondary.rootHz / primary.rootHz : 9 / 4;
    let bridgeHz = root * 2 * bridgeRatio;
    while (bridgeHz > 520) bridgeHz /= 2;
    while (bridgeHz < 220) bridgeHz *= 2;
    bowlFreqsHz.push(Number(bridgeHz.toFixed(2)));
  }

  // Gentle golden wind-chime ascending cascade scaled subtly by hexagram number
  const shift = ((n - 1) % 3) * 0.04 + 1;
  const shimmerFreqsHz = [
    Number((root * 4 * shift).toFixed(2)),
    Number((root * 4 * (3 / 2) * shift).toFixed(2)),
    Number((root * 6 * shift).toFixed(2)),
  ].map((hz) => (hz > 1420 ? Number((hz / 2).toFixed(2)) : hz));

  return {
    gongHz: primary.gongHz,
    bowlFreqsHz,
    shimmerFreqsHz,
    tailSec: params.hasMovingLines ? 7.8 : 6.4,
  };
}
