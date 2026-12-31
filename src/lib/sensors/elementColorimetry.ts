/**
 * Pure, deterministic Five-Element Camera Colorimetry Engine.
 * Zero DOM dependencies — safe for Node unit testing and SSR.
 *
 * Extracts the top 3 dominant perceptual colors from RGBA image data,
 * maps each accurately to the classical Five Elements (Kim, Mộc, Thủy, Hỏa, Thổ),
 * scores visual & symbolic harmony against the user's Bat Tu Day Master / favorable elements
 * and today's Daily Pulse, and recommends 1 complementary balancing accent swatch.
 *
 * Strictly SYMBOLIC styling & mindfulness guidance — zero images ever leave the device.
 */

import type { FiveElement } from '../calculations/calendar';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export interface ExtractedSwatch {
  hex: string;
  rgb: RgbColor;
  hsl: HslColor;
  ratioPct: number; // share among dominant palette (sums ~100)
  element: FiveElement;
  elementEn: string;
  toneLabelVi: string;
  toneLabelEn: string;
}

export interface ElementPaletteProfile {
  swatches: ExtractedSwatch[];
  dominantElement: FiveElement;
  elementWeights: Record<FiveElement, number>; // 0..100
  harmonyScore: number; // 0..100
  harmonyVerdictVi: string;
  harmonyVerdictEn: string;
  targetElement: FiveElement;
  accentRecommendation: {
    element: FiveElement;
    hex: string;
    nameVi: string;
    nameEn: string;
    reasonVi: string;
    reasonEn: string;
  };
}

export interface SavedElementPalette {
  id: string;
  createdAt: string;
  label: string;
  swatches: ExtractedSwatch[];
  dominantElement: FiveElement;
  harmonyScore: number;
  accentHex: string;
}

const STORAGE_KEY_PREFIX = 'tm_element_lens_v1:';

const GENERATES: Record<FiveElement, FiveElement> = {
  Mộc: 'Hỏa',
  Hỏa: 'Thổ',
  Thổ: 'Kim',
  Kim: 'Thủy',
  Thủy: 'Mộc',
};

const CONTROLS: Record<FiveElement, FiveElement> = {
  Mộc: 'Thổ',
  Thổ: 'Thủy',
  Thủy: 'Hỏa',
  Hỏa: 'Kim',
  Kim: 'Mộc',
};

export const ELEMENT_EN_LABEL: Record<FiveElement, string> = {
  Kim: 'Metal',
  Mộc: 'Wood',
  Thủy: 'Water',
  Hỏa: 'Fire',
  Thổ: 'Earth',
};

export const ELEMENT_ACCENT_SWATCHES: Record<
  FiveElement,
  { hex: string; nameVi: string; nameEn: string }
> = {
  Kim: { hex: '#E5E7EB', nameVi: 'Bạc ngà / Trắng ngọc', nameEn: 'Ivory Silver / Pearl' },
  Mộc: { hex: '#34D399', nameVi: 'Xanh ngọc bích / Lục bảo', nameEn: 'Jade Green / Emerald' },
  Thủy: { hex: '#38BDF8', nameVi: 'Xanh dương trầm / Hải quân', nameEn: 'Deep Sapphire / Navy' },
  Hỏa: { hex: '#F97316', nameVi: 'Đỏ hổ phách / San hô ấm', nameEn: 'Amber Coral / Vermilion' },
  Thổ: { hex: '#D4AF37', nameVi: 'Vàng đồng / Nâu cát ấm', nameEn: 'Brushed Brass / Warm Sand' },
};

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

/**
 * Maps an HSL color cleanly to its classical Five Element (Kim, Mộc, Thủy, Hỏa, Thổ).
 */
export function classifyColorElement(hsl: HslColor): {
  element: FiveElement;
  toneLabelVi: string;
  toneLabelEn: string;
} {
  // Handle near-white / near-black first because HSL saturation explodes near L=0% or L=100%
  if (hsl.l >= 82 && hsl.s <= 40) {
    return { element: 'Kim', toneLabelVi: 'Trắng / Bạc sáng', toneLabelEn: 'Ivory / Pearl White' };
  }
  if (hsl.l <= 15) {
    return { element: 'Thủy', toneLabelVi: 'Đen / Than trầm', toneLabelEn: 'Obsidian / Charcoal' };
  }
  // Low saturation neutrals
  if (hsl.s < 16) {
    if (hsl.l >= 68) return { element: 'Kim', toneLabelVi: 'Trắng / Bạc sáng', toneLabelEn: 'Light / Metallic' };
    if (hsl.l <= 26) return { element: 'Thủy', toneLabelVi: 'Đen / Than trầm', toneLabelEn: 'Obsidian / Charcoal' };
    if (hsl.l >= 48) return { element: 'Kim', toneLabelVi: 'Xám bạc / Ánh kim', toneLabelEn: 'Silver Gray' };
    return { element: 'Thổ', toneLabelVi: 'Xám đá / Nâu tro', toneLabelEn: 'Slate / Stone' };
  }

  // Warm muted browns/beiges belong strongly to Thổ (Earth)
  if (hsl.h >= 18 && hsl.h <= 52 && hsl.l <= 68 && hsl.s <= 78) {
    if (hsl.h >= 34 && hsl.l >= 45) {
      return { element: 'Thổ', toneLabelVi: 'Vàng ấm / Cát đồng', toneLabelEn: 'Warm Gold / Sand' };
    }
    return { element: 'Thổ', toneLabelVi: 'Nâu đất / Hổ phách', toneLabelEn: 'Earth Brown / Ochre' };
  }

  // Chromatic hues
  if (hsl.h >= 68 && hsl.h <= 168) {
    return { element: 'Mộc', toneLabelVi: 'Xanh lá / Ngọc lục', toneLabelEn: 'Emerald / Botanical' };
  }
  if (hsl.h > 168 && hsl.h <= 262) {
    return { element: 'Thủy', toneLabelVi: 'Xanh dương / Hải quân', toneLabelEn: 'Ocean / Indigo' };
  }
  if (hsl.h > 262 && hsl.h < 332) {
    // Deep violet -> Thủy/Hỏa boundary; bright magenta/pink -> Hỏa
    if (hsl.l < 42 && hsl.h < 292) {
      return { element: 'Thủy', toneLabelVi: 'Tím chàm sâu', toneLabelEn: 'Deep Indigo Violet' };
    }
    return { element: 'Hỏa', toneLabelVi: 'Hồng tím / Đỏ rượu', toneLabelEn: 'Berry / Magenta' };
  }
  // Reds, corals, oranges, bright yellows
  if (hsl.h >= 42 && hsl.h < 68) {
    return { element: 'Thổ', toneLabelVi: 'Vàng nghệ / Đất nắng', toneLabelEn: 'Amber / Ochre Gold' };
  }
  return { element: 'Hỏa', toneLabelVi: 'Đỏ / Cam năng lượng', toneLabelEn: 'Crimson / Coral Fire' };
}

function colorDistSq(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  // Weighted RGB perceptual distance
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
}

/**
 * Deterministic k-means (k=3) extraction on RGBA pixels, seeded from highest-frequency
 * quantized buckets so results never flicker across frames.
 */
export function extractDominantPalette(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  maxClusters = 3
): ExtractedSwatch[] {
  if (!width || !height || rgba.length < 4) return [];

  // Sample grid inside central 70% ROI for cleaner subject targeting
  const x0 = Math.floor(width * 0.15);
  const x1 = Math.max(x0 + 1, Math.floor(width * 0.85));
  const y0 = Math.floor(height * 0.15);
  const y1 = Math.max(y0 + 1, Math.floor(height * 0.85));
  const stepX = Math.max(1, Math.floor((x1 - x0) / 36));
  const stepY = Math.max(1, Math.floor((y1 - y0) / 36));

  const samples: RgbColor[] = [];
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

  for (let y = y0; y < y1; y += stepY) {
    for (let x = x0; x < x1; x += stepX) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3] ?? 255;
      if (a < 120) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      samples.push({ r, g, b });
      // 32-level quantization for deterministic seed discovery
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.r += r;
        existing.g += g;
        existing.b += b;
        existing.count += 1;
      } else {
        buckets.set(key, { r, g, b, count: 1 });
      }
    }
  }

  if (samples.length === 0) return [];

  const sortedBuckets = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .map((b) => ({ r: b.r / b.count, g: b.g / b.count, b: b.b / b.count }));

  // Pick perceptually distinct initial centroids
  const centroids: RgbColor[] = [sortedBuckets[0]];
  for (const cand of sortedBuckets.slice(1)) {
    if (centroids.length >= maxClusters) break;
    const minDist = Math.min(...centroids.map((c) => colorDistSq(cand, c)));
    if (minDist >= 1100) centroids.push(cand);
  }
  while (centroids.length < Math.min(maxClusters, sortedBuckets.length)) {
    const next = sortedBuckets.find((b) => !centroids.includes(b));
    if (!next) break;
    centroids.push(next);
  }

  let counts = new Array<number>(centroids.length).fill(0);
  // 5 deterministic Lloyd iterations
  for (let iter = 0; iter < 5; iter += 1) {
    const sums = centroids.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
    for (const s of samples) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < centroids.length; i += 1) {
        const d = colorDistSq(s, centroids[i]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      sums[bestIdx].r += s.r;
      sums[bestIdx].g += s.g;
      sums[bestIdx].b += s.b;
      sums[bestIdx].count += 1;
    }
    counts = sums.map((x) => x.count);
    for (let i = 0; i < centroids.length; i += 1) {
      if (sums[i].count > 0) {
        centroids[i] = {
          r: sums[i].r / sums[i].count,
          g: sums[i].g / sums[i].count,
          b: sums[i].b / sums[i].count,
        };
      }
    }
  }

  const total = Math.max(1, counts.reduce((a, b) => a + b, 0));
  return centroids
    .map((rgb, i) => ({ rgb, count: counts[i] }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .map(({ rgb, count }) => {
      const rounded: RgbColor = {
        r: Math.round(rgb.r),
        g: Math.round(rgb.g),
        b: Math.round(rgb.b),
      };
      const hsl = rgbToHsl(rounded);
      const cls = classifyColorElement(hsl);
      return {
        hex: rgbToHex(rounded),
        rgb: rounded,
        hsl,
        ratioPct: Math.round((count / total) * 100),
        element: cls.element,
        elementEn: ELEMENT_EN_LABEL[cls.element],
        toneLabelVi: cls.toneLabelVi,
        toneLabelEn: cls.toneLabelEn,
      };
    });
}

function pairHarmonyScore(scanned: FiveElement, target: FiveElement): number {
  if (scanned === target) return 96; // Tương hợp (same element)
  if (GENERATES[scanned] === target) return 90; // Tương sinh nuôi dưỡng mục tiêu
  if (GENERATES[target] === scanned) return 82; // Mục tiêu sinh ra màu này (dễ chịu)
  if (CONTROLS[scanned] === target) return 52; // Xung nhẹ
  return 44; // Bị khắc mạnh
}

export function evaluatePaletteHarmony(params: {
  swatches: ExtractedSwatch[];
  favorableElements?: FiveElement[];
  todayElement?: FiveElement | null;
}): ElementPaletteProfile {
  const weights: Record<FiveElement, number> = { Kim: 0, Mộc: 0, Thủy: 0, Hỏa: 0, Thổ: 0 };
  for (const s of params.swatches) {
    weights[s.element] += s.ratioPct;
  }

  const dominantElement = (Object.entries(weights) as [FiveElement, number][]).sort(
    (a, b) => b[1] - a[1]
  )[0][0];

  const targetElement: FiveElement =
    params.favorableElements?.[0] ?? params.todayElement ?? 'Thổ';

  let weightedScore = 0;
  let totalRatio = 0;
  for (const s of params.swatches) {
    weightedScore += pairHarmonyScore(s.element, targetElement) * s.ratioPct;
    totalRatio += s.ratioPct;
  }
  const harmonyScore = totalRatio > 0 ? Math.round(weightedScore / totalRatio) : 70;

  let harmonyVerdictVi = 'Cân bằng hài hòa';
  let harmonyVerdictEn = 'Harmoniously balanced';
  if (harmonyScore >= 85) {
    harmonyVerdictVi = 'Rất tương hợp với Dụng Thần';
    harmonyVerdictEn = 'Highly aligned with your balancing element';
  } else if (harmonyScore >= 70) {
    harmonyVerdictVi = 'Khá hài hòa, dễ phối nhấn';
    harmonyVerdictEn = 'Balanced — ready for a subtle accent';
  } else {
    harmonyVerdictVi = 'Hơi tương khắc — nên thêm 1 màu cầu nối';
    harmonyVerdictEn = 'Dynamic contrast — add one bridging accent';
  }

  // Choose smart bridging accent element (either targetElement or generator bridge)
  let accentEl: FiveElement = targetElement;
  if (dominantElement === targetElement) {
    accentEl = params.favorableElements?.[1] ?? GENERATES[targetElement];
  } else if (CONTROLS[dominantElement] === targetElement || CONTROLS[targetElement] === dominantElement) {
    // Classic "Thông quan" bridge: element generated by dominantElement that feeds targetElement
    const bridge = GENERATES[dominantElement];
    accentEl = bridge;
  }
  const swatch = ELEMENT_ACCENT_SWATCHES[accentEl];

  return {
    swatches: params.swatches,
    dominantElement,
    elementWeights: weights,
    harmonyScore,
    harmonyVerdictVi,
    harmonyVerdictEn,
    targetElement,
    accentRecommendation: {
      element: accentEl,
      hex: swatch.hex,
      nameVi: swatch.nameVi,
      nameEn: swatch.nameEn,
      reasonVi:
        dominantElement === targetElement
          ? `Bộ màu đã rất hợp hành ${targetElement}. Thêm điểm nhấn ${accentEl} (${swatch.nameVi}) để tạo chiều sâu tinh tế.`
          : `Thêm 1 phụ kiện nhỏ thuộc hành ${accentEl} (${swatch.nameVi}) giúp thông quan giữa ${dominantElement} và ${targetElement}.`,
      reasonEn:
        dominantElement === targetElement
          ? `Your palette already supports ${ELEMENT_EN_LABEL[targetElement]}. Add a subtle ${ELEMENT_EN_LABEL[accentEl]} accent for depth.`
          : `A small ${ELEMENT_EN_LABEL[accentEl]} accent bridges ${ELEMENT_EN_LABEL[dominantElement]} and ${ELEMENT_EN_LABEL[targetElement]}.`,
    },
  };
}

export function loadSavedPalettes(userId?: string | null): SavedElementPalette[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function saveElementPalettes(list: SavedElementPalette[], userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${userId || 'guest'}`,
      JSON.stringify(list.slice(0, 24))
    );
  } catch {
    // ignore storage errors
  }
}
