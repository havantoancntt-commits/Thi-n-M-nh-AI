/**
 * Pure DSP math helpers for Sanctuary studio audio quality.
 * Zero DOM / WebAudio dependencies — fully unit-testable in Node.
 */

export interface BowlPartial {
  ratio: number;
  gain: number;
  decaySec: number;
}

/**
 * Clamp singing bowl fundamental into a warm, deep chest-resonance register
 * (never shrill/screechy even on Fire or Metal elements).
 */
export function resolveWarmBowlFrequency(baseOctaveHz: number, scaleRatio = 1): number {
  let freq = baseOctaveHz * scaleRatio;
  if (!Number.isFinite(freq) || freq <= 0) return 216;
  while (freq > 360) freq /= 2;
  while (freq < 108) freq *= 2;
  return Number(freq.toFixed(2));
}

/**
 * Authentic bronze Himalayan singing bowl partial structure tuned for velvet warmth:
 * deep sub-octave body + slow liquid beating pair + gentle singing rim (no harsh 4.9x hiss).
 */
export const WARM_BOWL_PARTIALS: readonly BowlPartial[] = [
  { ratio: 0.5, gain: 0.28, decaySec: 9.8 }, // Deep grounding temple body
  { ratio: 1.0, gain: 0.42, decaySec: 8.6 }, // Clear warm fundamental
  { ratio: 1.0022, gain: 0.24, decaySec: 8.2 }, // Organic liquid shimmer beating
  { ratio: 2.0, gain: 0.14, decaySec: 5.4 }, // Velvet octave resonance
  { ratio: 2.756, gain: 0.055, decaySec: 3.1 }, // Soft bronze rim overtone (low-passed)
];

/**
 * Make any generated noise buffer loop seamlessly with zero click/thump at the seam.
 * Uses equal-power cosine crossfade between the tail window and head window.
 */
export function makeSeamlessLoop(
  samples: Float32Array,
  crossfadeSamples: number
): Float32Array<ArrayBuffer> {
  const len = samples.length;
  const out = new Float32Array(len);
  out.set(samples);
  const fade = Math.max(0, Math.min(Math.floor(len / 4), Math.floor(crossfadeSamples)));
  if (fade === 0 || len < 4) return out;

  // Crossfade the end smoothly into the beginning
  for (let i = 0; i < fade; i += 1) {
    const t = i / fade; // 0..1
    const fadeOutGain = Math.cos(t * Math.PI * 0.5);
    const fadeInGain = Math.sin(t * Math.PI * 0.5);
    const tailIdx = len - fade + i;
    out[tailIdx] = out[tailIdx] * fadeOutGain + out[i] * fadeInGain;
  }
  // Gently shift head start to match exact final sample value for sample-level continuity
  const blendLen = Math.min(fade, 128);
  const seamDelta = out[len - 1] - out[0];
  for (let i = 0; i < blendLen; i += 1) {
    out[i] += seamDelta * (1 - i / blendLen);
  }
  // Soft DC blocker normalization keeping peak cleanly within [-0.85, 0.85]
  let peak = 0;
  for (let i = 0; i < len; i += 1) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.85) {
    const norm = 0.82 / peak;
    for (let i = 0; i < len; i += 1) out[i] *= norm;
  }
  return out;
}

/**
 * Compute gentle smooth exponential curve factor for warm hall impulse response.
 */
export function computeReverbDecayEnvelope(sampleIdx: number, totalSamples: number, curve = 2.8): number {
  if (totalSamples <= 1) return 0;
  const x = Math.max(0, Math.min(1, sampleIdx / (totalSamples - 1)));
  // Gentle 18ms velvet attack avoids metallic impulse slap
  const attack = Math.min(1, x * 60);
  return attack * Math.pow(1 - x, curve);
}

/**
 * Clamp linear peak safely using a soft tanh-like curve so no sample ever hard-clips.
 */
export function softClipSample(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.tanh(x * 0.9);
}

/**
 * Smooth asymmetric ocean surf swell (faster gentle roll-in, slower receding wash).
 */
export function computeWaveLfoLevel(
  phaseRad: number,
  minLevel = 0.22,
  maxLevel = 1.0
): number {
  const s = 0.5 - 0.5 * Math.cos(phaseRad);
  // Subtle crest shaping so waves linger calmly as they recede
  const shaped = Math.pow(s, 1.35);
  return Number((minLevel + (maxLevel - minLevel) * shaped).toFixed(4));
}

/**
 * Map a normalized ambient intensity [0..1] into a natural droplet or ember event interval (ms).
 */
export function computeAmbientEventIntervalMs(
  intensity: number,
  minIntervalMs = 280,
  maxIntervalMs = 2400
): number {
  const k = Math.max(0.05, Math.min(1, Number.isFinite(intensity) ? intensity : 0.3));
  const curved = Math.pow(1 - k, 1.25);
  return Math.round(minIntervalMs + (maxIntervalMs - minIntervalMs) * curved);
}

/**
 * Smooth cosine fade-out factor during the final seconds of a relaxation/sleep session.
 */
export function computeGentleEndFade(remainingSec: number, fadeWindowSec = 5): number {
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) return 0;
  const win = Math.max(0.5, fadeWindowSec);
  if (remainingSec >= win) return 1;
  const t = remainingSec / win;
  return Number((0.5 - 0.5 * Math.cos(t * Math.PI)).toFixed(4));
}

