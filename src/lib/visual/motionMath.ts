/**
 * Pure, deterministic math helpers for subtle Quiet Luxury GPU motion effects.
 * Zero DOM dependencies — 100% unit-testable via node:test.
 */

export interface TiltResult {
  rotateX: number; // degrees
  rotateY: number; // degrees
  spotX: number; // percentage 0..100
  spotY: number; // percentage 0..100
}

export interface Offset2D {
  x: number;
  y: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Compute subtle, museum-grade 3D micro-tilt angles and spotlight coordinates
 * from pointer position inside an element bounding box.
 */
export function computeCardTilt(
  pointerX: number,
  pointerY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxDeg = 2.6
): TiltResult {
  const safeW = Math.max(1, rect.width);
  const safeH = Math.max(1, rect.height);
  const nx = clamp((pointerX - rect.left) / safeW, 0, 1);
  const ny = clamp((pointerY - rect.top) / safeH, 0, 1);
  const cx = (nx - 0.5) * 2; // -1..1
  const cy = (ny - 0.5) * 2; // -1..1
  const limit = clamp(Math.abs(maxDeg), 0, 6);

  return {
    rotateX: Number((-cy * limit).toFixed(3)),
    rotateY: Number((cx * limit).toFixed(3)),
    spotX: Number((nx * 100).toFixed(2)),
    spotY: Number((ny * 100).toFixed(2)),
  };
}

/**
 * Compute gentle magnetic button pull offset toward cursor (max few pixels).
 */
export function computeMagneticOffset(
  pointerX: number,
  pointerY: number,
  rect: { left: number; top: number; width: number; height: number },
  strength = 0.18,
  maxPx = 4.5
): Offset2D {
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const dx = pointerX - centerX;
  const dy = pointerY - centerY;
  const limit = clamp(Math.abs(maxPx), 0, 12);
  const k = clamp(strength, 0, 0.5);

  return {
    x: Number(clamp(dx * k, -limit, limit).toFixed(2)),
    y: Number(clamp(dy * k, -limit, limit).toFixed(2)),
  };
}

/**
 * Compute normalized scroll progress (0..1) safely without divide-by-zero.
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number
): number {
  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  if (maxScroll <= 0) return 0;
  return Number(clamp(scrollY / maxScroll, 0, 1).toFixed(4));
}

/**
 * Split a formatted numeric string (e.g. "09" or "37") into per-character slots
 * so rolling odometer digits animate only the digits that actually changed.
 */
export function splitOdometerDigits(value: string): string[] {
  return String(value).split('');
}

/**
 * Compute constellation thread alpha fading smoothly to zero at maxDist.
 */
export function computeProximityAlpha(
  distSq: number,
  maxDist: number,
  peakAlpha: number
): number {
  const safeMax = Math.max(1, maxDist);
  const maxSq = safeMax * safeMax;
  if (distSq >= maxSq || distSq < 0) return 0;
  const ratio = 1 - Math.sqrt(distSq) / safeMax;
  return Number(clamp(ratio * ratio * peakAlpha, 0, 1).toFixed(4));
}
