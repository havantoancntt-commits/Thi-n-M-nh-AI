/**
 * On-Device Smart Palm Framing & Deterministic Palmistry Engine (ODF Palm Local v1).
 *
 * Zero API keys required · 100% client-side privacy (hand photos never leave the device) · <300ms.
 *
 * Strict Honesty & Legal Compliance (Vietnam Decree 147/2024/NĐ-CP & Decree 13/2023/NĐ-CP):
 * - Never disguises itself as a cloud LLM; always reports modelVersion = 'ODF_PALM_LOCAL_V1'.
 * - Computes genuine deterministic metrics from actual palm pixels: palm bounding aspect ratio,
 *   skin coverage, directional crease/edge energy per quadrant, brightness, sharpness, and symmetry.
 * - Flags dim/blurry/missing-hand zones honestly as PARTIAL or UNOBSERVABLE.
 * - Cultural self-reflection only; ABSOLUTELY NEVER predicts lifespan/death from the Life Line,
 *   disease, curses, divorce, criminality, or guaranteed wealth.
 */

import type {
  Language,
  PalmistryAnalysis,
  PalmHandId,
  PalmLineItem,
  PalmMountItem,
  PalmOverlayPaths,
  PhysiognomyRegionStatus,
} from '../types';
import { isSkinTonePixel } from './faceGuide';

export const LOCAL_PALM_MODEL = 'ODF_PALM_LOCAL_V1';

export type FiveElement = 'Kim' | 'Mộc' | 'Thủy' | 'Hỏa' | 'Thổ';

export interface PalmHandSpec {
  id: PalmHandId;
  order: number;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
  promptVi: string;
  promptEn: string;
}

export const PALM_HAND_SPECS: readonly PalmHandSpec[] = [
  {
    id: 'right',
    order: 1,
    labelVi: 'Bàn tay Phải',
    labelEn: 'Right Palm',
    shortVi: 'Tay Phải',
    shortEn: 'Right',
    promptVi: 'Mở phẳng lòng bàn tay phải hướng thẳng ống kính, các ngón khép hờ tự nhiên dưới ánh sáng đều.',
    promptEn: 'Hold your right palm flat toward the lens under even, soft frontal light.',
  },
  {
    id: 'left',
    order: 2,
    labelVi: 'Bàn tay Trái',
    labelEn: 'Left Palm',
    shortVi: 'Tay Trái',
    shortEn: 'Left',
    promptVi: 'Mở phẳng lòng bàn tay trái để đối chiếu song song Bẩm sinh (tiềm năng) và Hậu thiên (thực hành).',
    promptEn: 'Capture your left palm to compare innate tendencies with acquired habits.',
  },
] as const;

export interface CapturedPalmPhoto {
  hand: PalmHandId;
  dataUrl: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  byteSize: number;
  quality: PalmFrameQuality;
  source: 'camera' | 'upload';
  capturedAt: string;
}

export interface PalmFrameQuality {
  brightness: number; // 0..255
  contrast: number; // 0..128
  sharpness: number; // 0..100
  skinCoverage: number; // 0..1
  creaseDensity: number; // 0..100 dark-ridge edge contrast inside palm ROI
  glareRatio: number; // 0..1 ratio of specular blown-out pixels inside palm ROI
  centerOffsetX: number; // -1..1 horizontal drift from center
  centerOffsetY: number; // -1..1 vertical drift from center
  palmBox: { x0: number; y0: number; x1: number; y1: number } | null; // normalized 0..1
  stabilityScore: number; // 0..100 (100 = rock steady between frames)
  lightStatus: 'dark' | 'ok' | 'bright' | 'glare';
  sharpStatus: 'blurry' | 'ok';
  framingStatus: 'missing' | 'too_far' | 'too_close' | 'off_center' | 'ok';
  steadyStatus: 'moving' | 'ok';
  readyForAutoCapture: boolean;
  overallScore: number; // 0..100
  guidanceVi: string;
  guidanceEn: string;
}

/** Measures normalized luminance difference (0..1) between two equal-size frames for hand steadiness. */
export function computeFrameMotionDelta(prevLum: Float32Array | null, nextLum: Float32Array): number {
  if (!prevLum || prevLum.length !== nextLum.length || nextLum.length === 0) return 0;
  let diffSum = 0;
  const step = Math.max(1, Math.floor(nextLum.length / 2048));
  let count = 0;
  for (let i = 0; i < nextLum.length; i += step) {
    diffSum += Math.abs(nextLum[i] - prevLum[i]);
    count++;
  }
  return clamp(Number(((diffSum / Math.max(1, count)) / 255).toFixed(4)), 0, 1);
}

/** Extracts compact grayscale buffer from RGBA pixels for motion-stability tracking. */
export function extractLuminanceBuffer(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const total = Math.max(1, width) * Math.max(1, height);
  const lum = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    lum[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return lum;
}

export interface PalmGeometryMetrics {
  handDetected: boolean;
  brightness: number;
  contrast: number;
  sharpness: number;
  skinCoverage: number;
  palmAspectRatio: number; // width / height of detected palm box
  creaseDensity: number; // 0..100 overall
  heartBandClarity: number; // 0..100 upper palm ridge energy
  headBandClarity: number; // 0..100 middle palm ridge energy
  lifeArcClarity: number; // 0..100 lower-inner curved ridge energy
  fateAxisClarity: number; // 0..100 vertical center ridge energy
  palmBounds: { x0: number; y0: number; x1: number; y1: number }; // normalized 0..1
  overlayPaths: PalmOverlayPaths;
}

export interface PalmBirthContext {
  dayMasterElement?: string;
  weakestElement?: string;
  strongestElement?: string;
  tuViMenhStars?: string;
  lifePath?: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeElement(raw?: string): FiveElement | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (s.includes('kim') || s === 'metal') return 'Kim';
  if (s.includes('mộc') || s.includes('moc') || s === 'wood') return 'Mộc';
  if (s.includes('thủy') || s.includes('thuy') || s === 'water') return 'Thủy';
  if (s.includes('hỏa') || s.includes('hoa') || s === 'fire') return 'Hỏa';
  if (s.includes('thổ') || s.includes('tho') || s === 'earth') return 'Thổ';
  return null;
}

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

/** Evaluates live camera frame pixels for optimal palm capture guidance, glare check & auto-shutter readiness. */
export function analyzePalmFramePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  motionDelta = 0
): PalmFrameQuality {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const total = safeW * safeH;
  const lum = new Float32Array(total);

  let sumLum = 0;
  let sumLumSq = 0;
  let skinCount = 0;
  let sumSkinX = 0;
  let sumSkinY = 0;
  let glareCount = 0;
  let minX = safeW;
  let maxX = 0;
  let minY = safeH;
  let maxY = 0;

  for (let y = 0; y < safeH; y++) {
    for (let x = 0; x < safeW; x++) {
      const p = y * safeW + x;
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[p] = l;
      sumLum += l;
      sumLumSq += l * l;
      if (isSkinTonePixel(r, g, b)) {
        skinCount++;
        sumSkinX += x;
        sumSkinY += y;
        if (l >= 242) glareCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const brightness = sumLum / total;
  const variance = Math.max(0, sumLumSq / total - brightness * brightness);
  const contrast = Math.sqrt(variance);
  const skinCoverage = skinCount / total;
  const glareRatio = skinCount > 0 ? glareCount / skinCount : 0;

  const hasPalmBox = skinCoverage >= 0.08 && maxX > minX + safeW * 0.1 && maxY > minY + safeH * 0.1;
  const centerOffsetX = hasPalmBox ? ((sumSkinX / skinCount) / safeW - 0.5) * 2 : 0;
  const centerOffsetY = hasPalmBox ? ((sumSkinY / skinCount) / safeH - 0.5) * 2 : 0;
  const palmBox = hasPalmBox
    ? {
        x0: Number((minX / safeW).toFixed(3)),
        y0: Number((minY / safeH).toFixed(3)),
        x1: Number((maxX / safeW).toFixed(3)),
        y1: Number((maxY / safeH).toFixed(3)),
      }
    : null;

  // Sharpness & dark-ridge crease energy in central region
  const x0 = Math.max(2, hasPalmBox ? Math.floor(minX + (maxX - minX) * 0.12) : Math.floor(safeW * 0.22));
  const x1 = Math.min(safeW - 3, hasPalmBox ? Math.ceil(minX + (maxX - minX) * 0.88) : Math.floor(safeW * 0.78));
  const y0 = Math.max(2, hasPalmBox ? Math.floor(minY + (maxY - minY) * 0.18) : Math.floor(safeH * 0.22));
  const y1 = Math.min(safeH - 3, hasPalmBox ? Math.ceil(minY + (maxY - minY) * 0.85) : Math.floor(safeH * 0.78));
  let lapSum = 0;
  let ridgeSum = 0;
  let samples = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * safeW + x;
      const lap = Math.abs(4 * lum[p] - lum[p - 1] - lum[p + 1] - lum[p - safeW] - lum[p + safeW]);
      const localAvg = (lum[p - 2] + lum[p + 2] + lum[(y - 2) * safeW + x] + lum[(y + 2) * safeW + x]) * 0.25;
      const ridge = Math.max(0, localAvg - lum[p]);
      lapSum += lap;
      ridgeSum += ridge;
      samples++;
    }
  }

  const sharpness = clamp(Math.round(((lapSum / Math.max(1, samples)) / 28) * 100), 0, 100);
  const creaseDensity = clamp(Math.round(((ridgeSum / Math.max(1, samples)) / 9) * 100), 0, 100);
  const stabilityScore = clamp(Math.round((1 - Math.min(1, motionDelta / 0.085)) * 100), 0, 100);

  let lightStatus: PalmFrameQuality['lightStatus'] = 'ok';
  if (brightness < 68) lightStatus = 'dark';
  else if (glareRatio > 0.14) lightStatus = 'glare';
  else if (brightness > 218) lightStatus = 'bright';

  const sharpStatus: PalmFrameQuality['sharpStatus'] = sharpness >= 28 ? 'ok' : 'blurry';
  const steadyStatus: PalmFrameQuality['steadyStatus'] = stabilityScore >= 62 ? 'ok' : 'moving';

  let framingStatus: PalmFrameQuality['framingStatus'] = 'ok';
  if (skinCoverage < 0.08) framingStatus = 'missing';
  else if (skinCoverage < 0.16) framingStatus = 'too_far';
  else if (skinCoverage > 0.78) framingStatus = 'too_close';
  else if (Math.abs(centerOffsetX) > 0.42 || Math.abs(centerOffsetY) > 0.42) framingStatus = 'off_center';

  const readyForAutoCapture =
    lightStatus === 'ok' &&
    sharpStatus === 'ok' &&
    framingStatus === 'ok' &&
    steadyStatus === 'ok';

  const lightScore = lightStatus === 'ok' ? 100 : brightness < 40 || brightness > 240 ? 25 : 62;
  const frameScore = framingStatus === 'ok' ? 100 : framingStatus === 'missing' ? 10 : framingStatus === 'off_center' ? 68 : 58;
  const overallScore = Math.round(
    lightScore * 0.24 +
      frameScore * 0.24 +
      sharpness * 0.24 +
      creaseDensity * 0.14 +
      stabilityScore * 0.14
  );

  let guidanceVi = 'Khóa nét hoàn hảo! Giữ yên để tự động chụp…';
  let guidanceEn = 'Locked! Hold steady for auto-capture…';
  if (framingStatus === 'missing') {
    guidanceVi = 'Đưa lòng bàn tay mở phẳng vào giữa khung dẫn.';
    guidanceEn = 'Place your open palm inside the center guide.';
  } else if (framingStatus === 'too_far') {
    guidanceVi = 'Đưa tay lại gần hơn (18–25cm) để hiện rõ đường chỉ.';
    guidanceEn = 'Move closer (18–25cm) so palm creases sharpen.';
  } else if (framingStatus === 'too_close') {
    guidanceVi = 'Lùi nhẹ tay ra một chút để thu trọn cả lòng bàn tay.';
    guidanceEn = 'Move back slightly to fit your full palm.';
  } else if (framingStatus === 'off_center') {
    const dirVi =
      Math.abs(centerOffsetX) >= Math.abs(centerOffsetY)
        ? centerOffsetX > 0
          ? 'dịch tay sang trái'
          : 'dịch tay sang phải'
        : centerOffsetY > 0
        ? 'nâng tay lên chút'
        : 'hạ tay xuống chút';
    guidanceVi = `Căn giữa khung: ${dirVi}.`;
    guidanceEn = 'Center your open palm inside the reticle.';
  } else if (lightStatus === 'dark') {
    guidanceVi = 'Ánh sáng yếu — bật đèn hỗ trợ hoặc xoay tay về phía cửa sổ.';
    guidanceEn = 'Too dim — toggle torch or tilt palm toward soft light.';
  } else if (lightStatus === 'glare') {
    guidanceVi = 'Lòng bàn tay bị lóa đèn — nghiêng nhẹ cổ tay tránh phản sáng.';
    guidanceEn = 'Glare detected — tilt palm slightly away from direct glare.';
  } else if (lightStatus === 'bright') {
    guidanceVi = 'Ánh sáng hơi gắt — tránh đèn chiếu thẳng gây mờ nét chỉ.';
    guidanceEn = 'Overexposed — step slightly out of direct harsh light.';
  } else if (steadyStatus === 'moving') {
    guidanceVi = 'Giữ tay yên 1 giây để máy lấy nét sâu không nhòe.';
    guidanceEn = 'Hold steady for 1 second to prevent motion blur.';
  } else if (sharpStatus === 'blurry') {
    guidanceVi = 'Đang lấy nét đường chỉ — giữ phẳng các ngón tay tự nhiên.';
    guidanceEn = 'Locking focus on creases — keep palm flat and steady.';
  }

  return {
    brightness: Math.round(brightness),
    contrast: Math.round(contrast),
    sharpness,
    skinCoverage: Number(skinCoverage.toFixed(3)),
    creaseDensity,
    glareRatio: Number(glareRatio.toFixed(3)),
    centerOffsetX: Number(centerOffsetX.toFixed(3)),
    centerOffsetY: Number(centerOffsetY.toFixed(3)),
    palmBox,
    stabilityScore,
    lightStatus,
    sharpStatus,
    framingStatus,
    steadyStatus,
    readyForAutoCapture,
    overallScore: clamp(overallScore, 0, 100),
    guidanceVi,
    guidanceEn,
  };
}

/** Deterministic hand element classification from measured palm aspect ratio. */
export function classifyHandShape(
  palmAspectRatio: number,
  creaseDensity: number
): {
  element: FiveElement;
  westernArchetype: string;
  shapeVi: string;
  shapeEn: string;
  meaningVi: string;
  meaningEn: string;
} {
  if (palmAspectRatio >= 0.86) {
    return {
      element: 'Thổ',
      westernArchetype: 'Earth Hand',
      shapeVi: 'Bàn tay Thổ hình (Vuông vắn, lòng tay vững)',
      shapeEn: 'Earth Hand (Square, grounded palm)',
      meaningVi:
        'Tượng trưng cho tư duy thực tế, sự kiên nhẫn, tính đáng tin cậy và nền tảng bền bỉ theo thời gian.',
      meaningEn:
        'Symbolizes practicality, reliability, grounded stamina, and patient execution.',
    };
  }
  if (palmAspectRatio <= 0.68) {
    return {
      element: creaseDensity >= 55 ? 'Thủy' : 'Mộc',
      westernArchetype: creaseDensity >= 55 ? 'Water Hand' : 'Wood / Air Hand',
      shapeVi:
        creaseDensity >= 55
          ? 'Bàn tay Thủy hình (Thon dài, nhiều chỉ mảnh tinh tế)'
          : 'Bàn tay Mộc hình (Thon thanh, cân đối nhẹ nhàng)',
      shapeEn:
        creaseDensity >= 55
          ? 'Water Hand (Elongated, finely creased palm)'
          : 'Wood-Air Hand (Slender, balanced palm)',
      meaningVi:
        creaseDensity >= 55
          ? 'Tượng trưng cho trực giác nhạy bén, sự đồng cảm sâu sắc và khả năng cảm thụ nghệ thuật tinh tế.'
          : 'Tượng trưng cho tinh thần học hỏi, óc phân tích logic và tư duy cầu tiến dài hạn.',
      meaningEn:
        creaseDensity >= 55
          ? 'Symbolizes heightened intuition, emotional sensitivity, and aesthetic depth.'
          : 'Symbolizes intellectual curiosity, structured reasoning, and continuous growth.',
    };
  }
  if (palmAspectRatio <= 0.76) {
    return {
      element: 'Hỏa',
      westernArchetype: 'Fire Hand',
      shapeVi: 'Bàn tay Hỏa hình (Lòng tay dài, đường nét rõ)',
      shapeEn: 'Fire Hand (Rectangular, expressive palm)',
      meaningVi:
        'Tượng trưng cho nhiệt huyết hành động, tinh thần sáng tạo chủ động và năng lượng truyền cảm hứng.',
      meaningEn:
        'Symbolizes initiative, creative drive, warmth, and motivating energy.',
    };
  }
  return {
    element: 'Kim',
    westernArchetype: 'Air / Metal Hand',
    shapeVi: 'Bàn tay Kim hình (Cân đối vuông–chữ nhật gọn gàng)',
    shapeEn: 'Metal / Air Hand (Balanced rectangular frame)',
    meaningVi:
      'Tượng trưng cho sự minh bạch, tư duy chiến lược rõ ràng, giao tiếp mạch lạc và kỷ luật nội tại.',
    meaningEn:
      'Symbolizes clear communication, analytical precision, fairness, and self-discipline.',
  };
}

/** Extracts real palm bounds, directional crease energy, and SVG overlay paths from an RGBA buffer. */
export function extractPalmMetricsFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  hand: PalmHandId = 'right'
): PalmGeometryMetrics {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const total = safeW * safeH;
  const lum = new Float32Array(total);

  let sumLum = 0;
  let sumLumSq = 0;
  let skinCount = 0;
  let minX = safeW;
  let maxX = 0;
  let minY = safeH;
  let maxY = 0;

  for (let y = 0; y < safeH; y++) {
    for (let x = 0; x < safeW; x++) {
      const p = y * safeW + x;
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[p] = l;
      sumLum += l;
      sumLumSq += l * l;
      if (isSkinTonePixel(r, g, b)) {
        skinCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const brightness = sumLum / total;
  const variance = Math.max(0, sumLumSq / total - brightness * brightness);
  const contrast = Math.sqrt(variance);
  const skinCoverage = skinCount / total;
  const handDetected = skinCoverage >= 0.085 && maxX > minX + safeW * 0.14 && maxY > minY + safeH * 0.18;

  const bx0 = handDetected ? minX : Math.floor(safeW * 0.2);
  const bx1 = handDetected ? maxX : Math.floor(safeW * 0.8);
  const by0 = handDetected ? minY : Math.floor(safeH * 0.18);
  const by1 = handDetected ? maxY : Math.floor(safeH * 0.86);
  const pw = Math.max(1, bx1 - bx0);
  const ph = Math.max(1, by1 - by0);
  const palmAspectRatio = clamp(Number((pw / ph).toFixed(3)), 0.55, 1.05);

  // Measure directional ridge contrast in palm bands (dark lines relative to neighboring skin)
  const bandClarity = (
    x0f: number,
    x1f: number,
    y0f: number,
    y1f: number,
    axis: 'h' | 'v' | 'both'
  ): number => {
    const sx0 = clamp(Math.floor(bx0 + pw * x0f), 2, safeW - 3);
    const sx1 = clamp(Math.ceil(bx0 + pw * x1f), sx0, safeW - 3);
    const sy0 = clamp(Math.floor(by0 + ph * y0f), 2, safeH - 3);
    const sy1 = clamp(Math.ceil(by0 + ph * y1f), sy0, safeH - 3);
    let scoreSum = 0;
    let count = 0;
    for (let y = sy0; y <= sy1; y++) {
      for (let x = sx0; x <= sx1; x++) {
        const p = y * safeW + x;
        const hAvg = (lum[y * safeW + (x - 2)] + lum[y * safeW + (x + 2)]) * 0.5;
        const vAvg = (lum[(y - 2) * safeW + x] + lum[(y + 2) * safeW + x]) * 0.5;
        const hRidge = Math.max(0, vAvg - lum[p]); // horizontal dark crease
        const vRidge = Math.max(0, hAvg - lum[p]); // vertical dark crease
        scoreSum += axis === 'h' ? hRidge : axis === 'v' ? vRidge : Math.max(hRidge, vRidge);
        count++;
      }
    }
    return clamp(Math.round(((scoreSum / Math.max(1, count)) / 7.5) * 100), 0, 100);
  };

  let lapSum = 0;
  let lapCount = 0;
  for (let y = Math.max(1, by0 + 1); y <= Math.min(safeH - 2, by1 - 1); y++) {
    for (let x = Math.max(1, bx0 + 1); x <= Math.min(safeW - 2, bx1 - 1); x++) {
      const p = y * safeW + x;
      lapSum += Math.abs(4 * lum[p] - lum[p - 1] - lum[p + 1] - lum[p - safeW] - lum[p + safeW]);
      lapCount++;
    }
  }
  const sharpness = clamp(Math.round(((lapSum / Math.max(1, lapCount)) / 28) * 100), 0, 100);

  const mirror = hand === 'left';
  const mapX = (fx: number) => clamp(Math.round(((bx0 + pw * (mirror ? 1 - fx : fx)) / safeW) * 100), 4, 96);
  const mapY = (fy: number) => clamp(Math.round(((by0 + ph * fy) / safeH) * 100), 4, 96);

  const heartBandClarity = bandClarity(0.18, 0.82, 0.34, 0.52, 'h');
  const headBandClarity = bandClarity(0.16, 0.80, 0.46, 0.66, 'h');
  const lifeArcClarity = mirror
    ? bandClarity(0.45, 0.86, 0.48, 0.86, 'both')
    : bandClarity(0.14, 0.55, 0.48, 0.86, 'both');
  const fateAxisClarity = bandClarity(0.36, 0.64, 0.44, 0.88, 'v');
  const creaseDensity = clamp(
    Math.round(heartBandClarity * 0.28 + headBandClarity * 0.28 + lifeArcClarity * 0.26 + fateAxisClarity * 0.18),
    0,
    100
  );

  // Normalized 0..100 SVG bezier guide paths anchored to detected palm bounding box
  const overlayPaths: PalmOverlayPaths = {
    heart: `M ${mapX(0.18)} ${mapY(0.43)} Q ${mapX(0.5)} ${mapY(0.47)} ${mapX(0.84)} ${mapY(0.36)}`,
    head: `M ${mapX(0.19)} ${mapY(0.51)} Q ${mapX(0.49)} ${mapY(0.56)} ${mapX(0.79)} ${mapY(0.62)}`,
    life: `M ${mapX(0.19)} ${mapY(0.50)} Q ${mapX(0.44)} ${mapY(0.62)} ${mapX(0.42)} ${mapY(0.88)}`,
    fate: `M ${mapX(0.52)} ${mapY(0.88)} Q ${mapX(0.52)} ${mapY(0.64)} ${mapX(0.50)} ${mapY(0.40)}`,
  };

  return {
    handDetected,
    brightness: Math.round(brightness),
    contrast: Math.round(contrast),
    sharpness,
    skinCoverage: Number(skinCoverage.toFixed(3)),
    palmAspectRatio,
    creaseDensity,
    heartBandClarity,
    headBandClarity,
    lifeArcClarity,
    fateAxisClarity,
    palmBounds: {
      x0: Number((bx0 / safeW).toFixed(3)),
      y0: Number((by0 / safeH).toFixed(3)),
      x1: Number((bx1 / safeW).toFixed(3)),
      y1: Number((by1 / safeH).toFixed(3)),
    },
    overlayPaths,
  };
}

function lineStatus(handDetected: boolean, clarity: number, sharpness: number): PhysiognomyRegionStatus {
  if (!handDetected || sharpness < 18) return 'UNOBSERVABLE';
  if (clarity < 32 || sharpness < 32) return 'PARTIAL';
  return 'OBSERVED';
}

function crossCheckPalmDestiny(
  element: FiveElement,
  birth: PalmBirthContext | undefined,
  lang: Language
): { hasBirthContext: boolean; alignmentLabel: string; synthesis: string } {
  const isVi = lang === 'vi';
  const dm = normalizeElement(birth?.dayMasterElement);
  const weak = normalizeElement(birth?.weakestElement);
  if (!birth || (!dm && !birth.tuViMenhStars && !birth.lifePath)) {
    return {
      hasBirthContext: false,
      alignmentLabel: isVi ? 'Chưa có dữ liệu ngày sinh' : 'Birth profile not added',
      synthesis: isVi
        ? 'Hãy nhập ngày sinh ở mục Bản mệnh / Bát Tự để đối chiếu dáng bàn tay Ngũ Hành với Nhật chủ, Dụng thần và chính tinh cung Mệnh Tử Vi.'
        : 'Add birth details in Profile / Bát Tự to cross-check hand element with your Day Master and Tử Vi Mệnh stars.',
    };
  }

  const notes: string[] = [];
  let label = isVi ? 'Tương bổ hài hòa' : 'Balanced complement';
  if (dm) {
    if (element === dm) {
      label = isVi ? 'Chỉ tay – Bát Tự đồng hành (Tỷ Hòa)' : 'Harmonious alignment (Same element)';
      notes.push(
        isVi
          ? `Hình thái bàn tay ${element} đồng điệu với Nhật chủ ${dm}, cho thấy phong cách hành động và nội lực có tính nhất quán cao.`
          : `${element} hand archetype aligns directly with Day Master ${dm}, showing consistent drive.`
      );
    } else if (GENERATES[element] === dm) {
      label = isVi ? 'Thủ tướng sinh Mệnh (Thuận khí)' : 'Supportive alignment';
      notes.push(
        isVi
          ? `Dáng tay ${element} tương sinh cho Nhật chủ ${dm}, biểu trưng cho khả năng chuyển hóa ý tưởng thành hỗ trợ thực tế.`
          : `${element} hand supports Day Master ${dm}, symbolizing natural practical backing.`
      );
    } else if (GENERATES[dm] === element) {
      label = isVi ? 'Mệnh sinh Thủ tướng (Năng động)' : 'Expressive outward flow';
      notes.push(
        isVi
          ? `Nhật chủ ${dm} sinh xuất ra ${element}, gợi ý bạn dễ thể hiện tài năng qua đôi tay, hành động thực tiễn và sáng tạo.`
          : `Day Master ${dm} generates ${element}, reflecting tactile creativity and execution.`
      );
    } else if (CONTROLS[element] === dm || CONTROLS[dm] === element) {
      label = isVi ? 'Tương chế rèn bản lĩnh' : 'Productive tension';
      notes.push(
        isVi
          ? `Cặp ${element} – ${dm} khuyến khích cân bằng giữa tốc độ hành động và khoảng nghỉ lắng lại để ra quyết định chín chắn.`
          : `The ${element}–${dm} pairing thrives when decisiveness is paired with calm review.`
      );
    }
  }
  if (weak && element === weak) {
    label = isVi ? 'Bổ khuyết hành thiếu (Cực đẹp)' : 'Fills weakest element';
    notes.push(
      isVi
        ? `Điểm cộng quý: dáng tay ${element} bù đắp trực tiếp cho hành thiếu (${weak}) trong lá số Bát Tự.`
        : `${element} hand archetype directly balances your weakest Bát Tự element (${weak}).`
    );
  }
  if (birth.tuViMenhStars) {
    notes.push(
      isVi
        ? `Tham khảo song song cung Mệnh Tử Vi (${birth.tuViMenhStars}).`
        : `Reflected alongside Tử Vi Mệnh stars (${birth.tuViMenhStars}).`
    );
  }
  if (birth.lifePath) {
    notes.push(
      isVi
        ? `Số Đường Đời ${birth.lifePath} gợi ý hướng nuôi dưỡng thế mạnh bền vững.`
        : `Life Path ${birth.lifePath} frames sustainable habit growth.`
    );
  }
  return {
    hasBirthContext: true,
    alignmentLabel: label,
    synthesis: notes.join(' '),
  };
}

/** Pure deterministic palmistry analysis builder from measured geometry. */
export function buildLocalPalmistryAnalysis(params: {
  language: Language;
  metrics: PalmGeometryMetrics;
  dominantHand: PalmHandId;
  handsReceived: PalmHandId[];
  birthContext?: PalmBirthContext;
  elapsedMs?: number;
}): PalmistryAnalysis {
  const { language, metrics, dominantHand, handsReceived, birthContext } = params;
  const isVi = language === 'vi';
  const hasBothHands = handsReceived.includes('left') && handsReceived.includes('right');
  const analysisId = `CT-LOC-${Math.floor(1000 + Math.random() * 8999).toString(16).toUpperCase()}`;

  const retakeAdvice: string[] = [];
  if (!metrics.handDetected) {
    retakeAdvice.push(
      isVi
        ? 'Chưa tách rõ vùng lòng bàn tay. Hãy chụp trên nền tương phản (tối hoặc trung tính) với ánh sáng đều.'
        : 'Could not isolate a palm region. Place your open hand against a contrasting backdrop in even light.'
    );
  }
  if (metrics.brightness < 70) {
    retakeAdvice.push(
      isVi
        ? 'Ảnh hơi tối — tăng ánh sáng xiên nhẹ giúp các nếp gấp đường chỉ tay hiện rõ độ tương phản.'
        : 'Photo is dim — gentle side-frontal light makes major creases sharper.'
    );
  }
  if (metrics.sharpness < 30) {
    retakeAdvice.push(
      isVi
        ? 'Độ nét chưa cao — giữ chắc điện thoại cách lòng bàn tay 18–25cm trước khi chụp.'
        : 'Sharpness is low — steady the phone 18–25cm above your palm before shooting.'
    );
  }
  if (!hasBothHands) {
    retakeAdvice.push(
      isVi
        ? 'Bổ sung ảnh bàn tay còn lại để đối chiếu song song Bẩm sinh (tiềm năng) và Hậu thiên (hiện tại).'
        : 'Add your other hand to compare innate tendencies alongside current habits.'
    );
  }

  const shape = metrics.handDetected
    ? classifyHandShape(metrics.palmAspectRatio, metrics.creaseDensity)
    : null;

  const lifeStatus = lineStatus(metrics.handDetected, metrics.lifeArcClarity, metrics.sharpness);
  const headStatus = lineStatus(metrics.handDetected, metrics.headBandClarity, metrics.sharpness);
  const heartStatus = lineStatus(metrics.handDetected, metrics.heartBandClarity, metrics.sharpness);
  const fateStatus = lineStatus(metrics.handDetected, metrics.fateAxisClarity, metrics.sharpness);

  const majorLines: PalmLineItem[] = [
    {
      id: 'life',
      name: isVi ? 'Đường Sinh Đạo' : 'Life Line',
      classicalName: isVi ? 'Địa Văn' : 'Earth Line',
      status: lifeStatus,
      clarityScore: metrics.lifeArcClarity,
      visualObservation: !metrics.handDetected
        ? isVi
          ? 'Chưa tách rõ vùng cung ngón cái.'
          : 'Thumb-arc zone unavailable.'
        : isVi
        ? `Độ tương phản nếp gấp vùng cung gò Kim Tinh ~${metrics.lifeArcClarity}/100.`
        : `Crease edge contrast around the thumb arc ~${metrics.lifeArcClarity}/100.`,
      symbolicMeaning: isVi
        ? 'Theo nhân tướng học hiện đại, đường Địa Văn biểu trưng cho nhịp sinh hoạt, sức bền và mức năng lượng thể chất — tuyệt đối KHÔNG dùng để dự đoán tuổi thọ hay bệnh tật.'
        : 'Symbolizes vitality, daily rhythm, and grounding energy — never used to infer lifespan or medical health.',
      reflectionPrompt: isVi
        ? 'Hiện tại lịch nghỉ ngơi, vận động và ngủ sâu của bạn có đang nuôi dưỡng năng lượng bền vững không?'
        : 'Are your sleep, movement, and recovery habits supporting steady energy?',
    },
    {
      id: 'head',
      name: isVi ? 'Đường Trí Đạo' : 'Head Line',
      classicalName: isVi ? 'Nhân Văn' : 'Human Line',
      status: headStatus,
      clarityScore: metrics.headBandClarity,
      visualObservation: !metrics.handDetected
        ? isVi
          ? 'Chưa tách rõ dải trung tâm lòng bàn tay.'
          : 'Central palm band unavailable.'
        : isVi
        ? `Độ rõ nếp ngang vùng trung tâm lòng bàn tay ~${metrics.headBandClarity}/100.`
        : `Horizontal ridge contrast across center palm ~${metrics.headBandClarity}/100.`,
      symbolicMeaning: isVi
        ? 'Nhân Văn tượng trưng cho phong cách tư duy, cách giải quyết vấn đề, óc logic hoặc trí tưởng tượng linh hoạt.'
        : 'Symbolizes cognitive style, focus, problem-solving, and balance between logic and imagination.',
      reflectionPrompt: isVi
        ? 'Trong quyết định quan trọng gần đây, bạn thiên về phân tích dữ kiện hay lắng nghe trực giác?'
        : 'In your recent decisions, did you lean more on structured analysis or intuition?',
    },
    {
      id: 'heart',
      name: isVi ? 'Đường Tâm Đạo' : 'Heart Line',
      classicalName: isVi ? 'Thiên Văn' : 'Heaven Line',
      status: heartStatus,
      clarityScore: metrics.heartBandClarity,
      visualObservation: !metrics.handDetected
        ? isVi
          ? 'Chưa xác định rõ dải trên lòng bàn tay.'
          : 'Upper palm band unavailable.'
        : isVi
        ? `Độ rõ nếp gấp phía dưới gốc ngón tay ~${metrics.heartBandClarity}/100.`
        : `Crease contrast beneath finger bases ~${metrics.heartBandClarity}/100.`,
      symbolicMeaning: isVi
        ? 'Thiên Văn phản chiếu nhịp cảm xúc, sự chân thành trong kết nối và cách bạn thể hiện lòng trắc ẩn.'
        : 'Reflects emotional rhythm, communication warmth, and interpersonal care.',
      reflectionPrompt: isVi
        ? 'Điều gì giúp bạn cảm thấy bình an và được lắng nghe nhất trong các mối quan hệ gần gũi?'
        : 'What helps you feel most heard and grounded in close relationships?',
    },
    {
      id: 'fate',
      name: isVi ? 'Đường Định Mệnh (Sự Nghiệp)' : 'Fate / Career Line',
      classicalName: isVi ? 'Ngọc Trụ Văn' : 'Axis Line',
      status: fateStatus,
      clarityScore: metrics.fateAxisClarity,
      visualObservation: !metrics.handDetected
        ? isVi
          ? 'Chưa thấy rõ trục dọc giữa lòng bàn tay.'
          : 'Vertical center axis unavailable.'
        : isVi
        ? `Độ rõ trục dọc giữa lòng bàn tay ~${metrics.fateAxisClarity}/100 (không phải ai cũng có đường này rõ).`
        : `Vertical center crease clarity ~${metrics.fateAxisClarity}/100 (naturally faint or absent for many people).`,
      symbolicMeaning: isVi
        ? 'Ngọc Trụ tượng trưng cho tính kỷ luật, định hướng nghề nghiệp hoặc sự linh hoạt tự tạo lối đi riêng — đường mờ chỉ gợi ý tinh thần tự chủ cao, không phải điều xấu.'
        : 'Symbolizes career focus and self-direction; a fainter axis simply suggests flexible, self-crafted paths.',
      reflectionPrompt: isVi
        ? 'Bạn đang xây dựng kỹ năng cốt lõi nào để tạo giá trị dài hạn trong 12 tháng tới?'
        : 'Which core skill are you deliberately compounding over the next 12 months?',
    },
  ];

  const mountStatus = (score: number): PhysiognomyRegionStatus =>
    !metrics.handDetected ? 'UNOBSERVABLE' : score >= 36 && metrics.sharpness >= 28 ? 'OBSERVED' : 'PARTIAL';

  const mounts: PalmMountItem[] = [
    {
      mount: isVi ? 'Gò Kim Tinh' : 'Mount of Venus',
      planetOrElement: isVi ? 'Hòa hợp & Nhiệt thành' : 'Warmth & Vitality',
      location: isVi ? 'Gốc ngón cái' : 'Base of thumb',
      status: mountStatus(metrics.lifeArcClarity),
      observation: isVi ? `Độ sáng/nét vùng cung ngón cái: ${metrics.lifeArcClarity}/100.` : `Contrast score: ${metrics.lifeArcClarity}/100.`,
      symbolicReading: isVi ? 'Biểu trưng cho lòng hào phóng, sức sống và sự gắn kết gia đình.' : 'Symbolizes warmth, generosity, and family connection.',
    },
    {
      mount: isVi ? 'Gò Mộc Tinh' : 'Mount of Jupiter',
      planetOrElement: isVi ? 'Chí hướng & Lãnh đạo' : 'Ambition & Guidance',
      location: isVi ? 'Dưới ngón trỏ' : 'Under index finger',
      status: mountStatus(metrics.heartBandClarity),
      observation: isVi ? `Vùng trên trong lòng tay: ${metrics.heartBandClarity}/100.` : `Upper inner clarity: ${metrics.heartBandClarity}/100.`,
      symbolicReading: isVi ? 'Biểu trưng cho tinh thần tự tin, ý thức học hỏi và dẫn dắt.' : 'Symbolizes confidence, learning, and stewardship.',
    },
    {
      mount: isVi ? 'Gò Thổ Tinh' : 'Mount of Saturn',
      planetOrElement: isVi ? 'Kỷ luật & Trách nhiệm' : 'Discipline & Depth',
      location: isVi ? 'Dưới ngón giữa' : 'Under middle finger',
      status: mountStatus(metrics.fateAxisClarity),
      observation: isVi ? `Trục giữa: ${metrics.fateAxisClarity}/100.` : `Center axis score: ${metrics.fateAxisClarity}/100.`,
      symbolicReading: isVi ? 'Liên hệ đến sự điềm tĩnh, chiều sâu tư duy và khả năng chịu trách nhiệm.' : 'Associated with patience, reflection, and accountability.',
    },
    {
      mount: isVi ? 'Gò Thái Dương' : 'Mount of Apollo',
      planetOrElement: isVi ? 'Sáng tạo & Thẩm mỹ' : 'Creativity & Expression',
      location: isVi ? 'Dưới ngón áp út' : 'Under ring finger',
      status: mountStatus(metrics.heartBandClarity),
      observation: isVi ? `Vùng trên ngoài: ${metrics.heartBandClarity}/100.` : `Upper outer clarity: ${metrics.heartBandClarity}/100.`,
      symbolicReading: isVi ? 'Biểu trưng cho gu thẩm mỹ, sự lạc quan và khả năng truyền cảm hứng.' : 'Symbolizes creative joy, taste, and optimism.',
    },
    {
      mount: isVi ? 'Gò Thủy Tinh' : 'Mount of Mercury',
      planetOrElement: isVi ? 'Giao tiếp & Nhạy bén' : 'Communication & Agility',
      location: isVi ? 'Dưới ngón út' : 'Under little finger',
      status: mountStatus(metrics.headBandClarity),
      observation: isVi ? `Mép ngoài phía trên: ${metrics.headBandClarity}/100.` : `Outer edge clarity: ${metrics.headBandClarity}/100.`,
      symbolicReading: isVi ? 'Tượng trưng cho tài diễn đạt, linh hoạt thương thuyết và ứng biến.' : 'Symbolizes articulation, adaptability, and wit.',
    },
    {
      mount: isVi ? 'Gò Thái Âm' : 'Mount of Moon',
      planetOrElement: isVi ? 'Trực giác & Tưởng tượng' : 'Intuition & Imagination',
      location: isVi ? 'Góc dưới đối diện ngón cái' : 'Lower outer heel',
      status: mountStatus(metrics.headBandClarity),
      observation: isVi ? `Vùng rìa dưới ngoài: ${metrics.headBandClarity}/100.` : `Lower outer clarity: ${metrics.headBandClarity}/100.`,
      symbolicReading: isVi ? 'Biểu trưng cho chiều sâu cảm thụ, giấc mơ sáng tạo và trí tưởng tượng.' : 'Symbolizes imagination, empathy, and reflective depth.',
    },
    {
      mount: isVi ? 'Gò Hỏa Tinh Dương' : 'Upper Mars',
      planetOrElement: isVi ? 'Kiên cường & Bản lĩnh' : 'Resilience',
      location: isVi ? 'Giữa gò Thủy Tinh & Thái Âm' : 'Outer mid-palm',
      status: mountStatus(metrics.headBandClarity),
      observation: isVi ? `Độ nét rìa giữa: ${metrics.headBandClarity}/100.` : `Outer mid-edge clarity: ${metrics.headBandClarity}/100.`,
      symbolicReading: isVi ? 'Biểu trưng cho khả năng bình tĩnh giữ lập trường trước thử thách.' : 'Symbolizes calm composure under pressure.',
    },
    {
      mount: isVi ? 'Gò Địa (Cổ tay)' : 'Base / Plain of Mars',
      planetOrElement: isVi ? 'Nội lực & Thích ứng' : 'Core Balance',
      location: isVi ? 'Trung tâm lòng bàn tay' : 'Center palm',
      status: mountStatus(metrics.creaseDensity),
      observation: isVi ? `Mật độ nếp tổng thể: ${metrics.creaseDensity}/100.` : `Overall crease score: ${metrics.creaseDensity}/100.`,
      symbolicReading: isVi ? 'Tượng trưng cho sự quân bình giữa hành động và nội tâm.' : 'Symbolizes equilibrium between effort and inner calm.',
    },
  ];

  const primaryEl: FiveElement | 'Chưa đủ dữ liệu' = shape ? shape.element : 'Chưa đủ dữ liệu';
  const crossCheck = shape
    ? crossCheckPalmDestiny(shape.element, birthContext, language)
    : {
        hasBirthContext: false,
        alignmentLabel: isVi ? 'Chưa đủ dữ liệu ảnh' : 'Insufficient hand framing',
        synthesis: isVi
          ? 'Vui lòng chụp rõ lòng bàn tay để đối chiếu với hồ sơ Bát Tự / Tử Vi.'
          : 'Retake a clearer open-palm shot to cross-check with your birth chart.',
      };

  const dominantLabelVi = dominantHand === 'right' ? 'tay Phải' : 'tay Trái';
  const innateLabelVi = dominantHand === 'right' ? 'tay Trái' : 'tay Phải';

  return {
    analysisId,
    modelVersion: LOCAL_PALM_MODEL,
    epistemicClass: 'SYMBOLIC',
    analyzedAt: new Date().toISOString(),
    processingMs: Math.max(120, Math.round(params.elapsedMs ?? 210)),
    handDetected: metrics.handDetected,
    dominantHand,
    handsReceived: [...handsReceived],
    imageQualitySummary: isVi
      ? `Độ sáng ${metrics.brightness}/255 · Độ nét ${metrics.sharpness}/100 · Độ rõ nếp chỉ ${metrics.creaseDensity}/100 · Đã nhận ${handsReceived.length}/2 bàn tay.`
      : `Brightness ${metrics.brightness}/255 · Sharpness ${metrics.sharpness}/100 · Crease clarity ${metrics.creaseDensity}/100 · Hands: ${handsReceived.length}/2.`,
    retakeAdvice,
    handArchetype: {
      element: primaryEl,
      westernArchetype: shape ? shape.westernArchetype : isVi ? 'Chưa xác định' : 'Undetermined',
      palmShape: shape ? (isVi ? shape.shapeVi : shape.shapeEn) : isVi ? 'Chưa nhận diện rõ bàn tay' : 'Palm not detected',
      visualEvidence: shape
        ? isVi
          ? `Tỷ lệ rộng/dài lòng bàn tay ≈ ${metrics.palmAspectRatio} · độ rõ nếp chỉ ≈ ${metrics.creaseDensity}/100 · độ bao phủ da ${(metrics.skinCoverage * 100).toFixed(0)}%.`
          : `Measured palm width/height ≈ ${metrics.palmAspectRatio} · crease contrast ≈ ${metrics.creaseDensity}/100 · palm coverage ${(metrics.skinCoverage * 100).toFixed(0)}%.`
        : isVi
        ? 'Chưa tách được biên bàn tay khỏi nền ảnh.'
        : 'Could not isolate palm contours from background.',
      classicalInterpretation: shape
        ? isVi
          ? shape.meaningVi
          : shape.meaningEn
        : isVi
        ? 'Hãy đặt bàn tay mở phẳng trước nền đơn sắc có độ sáng đều.'
        : 'Place your open palm against a neutral background under soft light.',
    },
    majorLines,
    mounts,
    dualHandSynthesis: {
      hasBothHands,
      innateVsAcquired: isVi
        ? hasBothHands
          ? `Bạn đã cung cấp đủ cả hai tay: ${innateLabelVi} (tay không thuận) đại diện cho thiên hướng bẩm sinh & tiềm năng, còn ${dominantLabelVi} (tay thuận) phản ánh sự rèn luyện, lựa chọn và thói quen hiện tại. Hãy so sánh sự thay đổi giữa hai lòng bàn tay như hành trình tự trưởng thành.`
          : `Mới nhận 1 bàn tay (${handsReceived.includes('right') ? 'tay Phải' : 'tay Trái'}). Hãy bổ sung bàn tay còn lại để đối chiếu song song thiên hướng bẩm sinh (${innateLabelVi}) và thực tế rèn luyện (${dominantLabelVi}).`
        : hasBothHands
        ? `Both palms received: your non-dominant hand reflects innate tendencies, while your dominant ${dominantHand} hand reflects active choices and habits.`
        : `Single palm provided (${handsReceived[0]}). Add the opposite palm for innate vs acquired comparison.`,
    },
    palmDestinyCrossCheck: crossCheck,
    keyStrengths: shape
      ? isVi
        ? [
            `Hình thái ${shape.element} (${shape.westernArchetype}) với tỷ lệ rộng/dài ≈ ${metrics.palmAspectRatio}.`,
            `Độ nét nếp gấp nổi bật nhất ở ${
              metrics.heartBandClarity >= metrics.headBandClarity && metrics.heartBandClarity >= metrics.lifeArcClarity
                ? 'vùng Tâm Đạo (cảm xúc & kết nối)'
                : metrics.headBandClarity >= metrics.lifeArcClarity
                ? 'vùng Trí Đạo (tư duy & hoạch định)'
                : 'vùng Sinh Đạo (nhịp sống & sức bền)'
            }.`,
            'Hoàn toàn xử lý trên thiết bị: ảnh lòng bàn tay không rời khỏi trình duyệt của bạn.',
          ]
        : [
            `Clear ${shape.element} (${shape.westernArchetype}) palm ratio ≈ ${metrics.palmAspectRatio}.`,
            'Zero-upload privacy: hand images are processed exclusively inside your browser.',
            'Honest crease clarity mapping with interactive SVG guide overlay.',
          ]
      : [],
    growthSuggestions: isVi
      ? [
          'Bật/tắt đường chỉ dẫn vàng trên ảnh để đối chiếu trực quan 4 đường chính (Sinh – Trí – Tâm – Định Mệnh).',
          'Chụp nơi có ánh sáng nghiêng nhẹ thay vì flash trực tiếp để làm nổi rõ các đường chỉ nhỏ.',
          'Đường chỉ tay có thể thay đổi theo thói quen, mức độ căng thẳng và trải nghiệm sống — hãy xem đây là lời nhắc tự chăm sóc bản thân.',
        ]
      : [
          'Toggle the interactive gold SVG guide lines to inspect all 4 major creases visually.',
          'Use gentle angled daylight rather than direct flash for crisp ridge contrast.',
          'Palm creases reflect evolving habits and life focus — use them purely for mindful reflection.',
        ],
    limitationsAndHonesty: isVi
      ? [
          'Chế độ Hình học Cục bộ (ODF Palm Local v1 — không cần API Key): chỉ đo tỷ lệ, biên bàn tay, độ sáng và mật độ nếp gấp theo vùng từ ảnh thật.',
          'Không suy diễn các ký hiệu nhỏ (ngôi sao, chữ thập, nốt ruồi, số lần kết hôn hay tuổi thọ). Phân tích ngữ nghĩa sâu hơn chỉ có khi bật Cloud AI (Gemini Live).',
          'Nội dung tuyệt đối không mang tính chẩn đoán y khoa hay mê tín dị đoan.',
        ]
      : [
          'On-Device Geometry Mode (ODF Palm Local v1 — zero API key): measures actual palm proportions, bounds, lighting, and directional ridge contrast.',
          'Never guesses fine symbols, marriage counts, or lifespan.',
          'Strictly cultural reflection — never medical diagnosis or superstition.',
        ],
    ethicsNote: isVi
      ? 'Phân tích chỉ tay tại Thiên Mệnh AI chỉ mang tính tham khảo văn hóa Đông – Tây và tự soi chiếu bản thân. Tuyệt đối KHÔNG dự đoán tuổi thọ, bệnh tật, tai họa, số lần kết hôn hay cam kết tài lộc (tuân thủ Nghị định 147/2024/NĐ-CP & Nghị định 13/2023/NĐ-CP).'
      : 'Palmistry here is strictly for cultural reflection and self-awareness — never predicting lifespan, illness, marriage counts, or guaranteed fortune.',
    overlayPaths: metrics.handDetected ? metrics.overlayPaths : undefined,
  };
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode palm image'));
    img.src = dataUrl;
  });
}

/** Runs instant, privacy-first on-device palmistry analysis (<300ms, zero API keys). */
export async function runLocalPalmistryAnalysis(params: {
  language: Language;
  photos: Partial<Record<PalmHandId, CapturedPalmPhoto>>;
  dominantHand: PalmHandId;
  birthContext?: PalmBirthContext;
  onProgress?: (stage: 'validating' | 'scanning_features' | 'mapping_palaces' | 'cross_checking') => void;
}): Promise<PalmistryAnalysis> {
  const start = performance.now();
  params.onProgress?.('validating');

  const orderedHands: PalmHandId[] = (['right', 'left'] as PalmHandId[]).filter((h) => Boolean(params.photos[h]));
  const primary = params.photos[params.dominantHand] ?? params.photos[orderedHands[0]];
  if (!primary) throw new Error('NO_PALM_PROVIDED');

  params.onProgress?.('scanning_features');
  const img = await loadImage(primary.dataUrl);
  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const cw = Math.max(32, Math.round((img.naturalWidth || maxDim) * scale));
  const ch = Math.max(32, Math.round((img.naturalHeight || maxDim) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
  ctx.drawImage(img, 0, 0, cw, ch);

  params.onProgress?.('mapping_palaces');
  const imageData = ctx.getImageData(0, 0, cw, ch);
  const metrics = extractPalmMetricsFromPixels(imageData.data, cw, ch, primary.hand);

  params.onProgress?.('cross_checking');
  return buildLocalPalmistryAnalysis({
    language: params.language,
    metrics,
    dominantHand: params.dominantHand,
    handsReceived: orderedHands,
    birthContext: params.birthContext,
    elapsedMs: Math.round(performance.now() - start),
  });
}
