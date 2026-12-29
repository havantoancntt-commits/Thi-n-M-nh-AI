/**
 * Pure deterministic on-device image analysis & guided angle helper for AI Physiognomy.
 * Runs 100% locally in the browser on downscaled frames so no raw video leaves the device.
 */

export type CaptureAngleId = 'front' | 'left45' | 'right45';

export interface AngleSpec {
  id: CaptureAngleId;
  order: number;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
  promptVi: string;
  promptEn: string;
  targetYawHintVi: string;
  targetYawHintEn: string;
  optional: boolean;
}

export const ANGLE_SPECS: readonly AngleSpec[] = [
  {
    id: 'front',
    order: 1,
    labelVi: 'Chính diện (0°)',
    labelEn: 'Front (0°)',
    shortVi: 'Chính diện',
    shortEn: 'Front',
    promptVi: 'Nhìn thẳng vào ống kính, thả lỏng cơ mặt, giữ trán và tai lộ rõ.',
    promptEn: 'Look straight at the lens with a relaxed expression; keep forehead and ears clear.',
    targetYawHintVi: 'Giữ đầu thẳng, mắt ngang đường chuẩn.',
    targetYawHintEn: 'Keep head level, eyes aligned with the guide line.',
    optional: false,
  },
  {
    id: 'left45',
    order: 2,
    labelVi: 'Nghiêng trái (~45°)',
    labelEn: 'Left 45°',
    shortVi: 'Nghiêng trái',
    shortEn: 'Left 45°',
    promptVi: 'Xoay nhẹ mặt sang bên TRÁI của bạn để thấy rõ sống mũi, gò má và tai phải.',
    promptEn: 'Turn your head gently to your LEFT to show nose bridge, cheekbone, and right ear.',
    targetYawHintVi: 'Xoay nhẹ sang trái ~45°, mắt vẫn hướng gần ống kính.',
    targetYawHintEn: 'Turn ~45° left while keeping your cheek and ear clearly lit.',
    optional: true,
  },
  {
    id: 'right45',
    order: 3,
    labelVi: 'Nghiêng phải (~45°)',
    labelEn: 'Right 45°',
    shortVi: 'Nghiêng phải',
    shortEn: 'Right 45°',
    promptVi: 'Xoay nhẹ mặt sang bên PHẢI của bạn để thấy rõ viền hàm, sơn căn và tai trái.',
    promptEn: 'Turn your head gently to your RIGHT to show jawline, nose bridge, and left ear.',
    targetYawHintVi: 'Xoay nhẹ sang phải ~45°, tránh che khuất đường quai hàm.',
    targetYawHintEn: 'Turn ~45° right with jawline unobstructed.',
    optional: true,
  },
] as const;

export interface FaceBoundsNormalized {
  x: number; // 0..1 center X
  y: number; // 0..1 center Y
  width: number; // 0..1
  height: number; // 0..1
  source: 'native' | 'estimated' | 'none';
}

export interface FrameQualityReport {
  brightness: number; // 0..255 average luminance
  contrast: number; // 0..128 luminance std dev
  sharpness: number; // normalized 0..100 Laplacian edge energy
  centerOffsetX: number; // -1..1 (negative = left, positive = right)
  centerOffsetY: number; // -1..1 (negative = up, positive = down)
  faceSizeRatio: number; // 0..1 face height / frame height
  brightnessAsymmetry: number; // -1..1 (positive = brighter on right half)
  estimatedYawBias: number; // -1..1 rough left/right horizontal shift of face mass
  lightStatus: 'dark' | 'ok' | 'bright';
  sharpStatus: 'blurry' | 'ok';
  framingStatus: 'missing' | 'too_far' | 'too_close' | 'off_center' | 'ok';
  poseStatus: 'ok' | 'turn_left' | 'turn_right' | 'center_head';
  readyForAutoCapture: boolean;
  overallScore: number; // 0..100
  guidanceVi: string;
  guidanceEn: string;
}

export interface CapturedAnglePhoto {
  angle: CaptureAngleId;
  dataUrl: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  byteSize: number;
  quality: FrameQualityReport;
  source: 'camera' | 'upload';
  capturedAt: string;
}

const SKIN_PIXEL_MIN_RATIO = 0.045;

/** Simple RGB → YCbCr heuristic used purely on-device for fallback framing when FaceDetector API is absent. */
export function isSkinTonePixel(r: number, g: number, b: number): boolean {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return y > 45 && y < 245 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 178;
}

/**
 * Evaluates raw RGBA frame pixels deterministically without external ML weights.
 * Optionally accepts native FaceDetector bounding box normalized to [0..1].
 */
export function analyzeFramePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  targetAngle: CaptureAngleId,
  nativeFaceBox?: FaceBoundsNormalized | null
): FrameQualityReport {
  const totalPixels = Math.max(1, width * height);
  const gray = new Float32Array(totalPixels);

  let sumLum = 0;
  let sumLumSq = 0;
  let leftLumSum = 0;
  let rightLumSum = 0;
  let leftCount = 0;
  let rightCount = 0;

  let skinCount = 0;
  let skinSumX = 0;
  let skinSumY = 0;
  let skinMinX = width;
  let skinMaxX = 0;
  let skinMinY = height;
  let skinMaxY = 0;

  const halfW = width / 2;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = (rowOff + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[rowOff + x] = lum;
      sumLum += lum;
      sumLumSq += lum * lum;

      if (x < halfW) {
        leftLumSum += lum;
        leftCount++;
      } else {
        rightLumSum += lum;
        rightCount++;
      }

      // Focus fallback skin detection on central 82% region to reduce arm/wall noise
      if (
        x >= width * 0.09 &&
        x <= width * 0.91 &&
        y >= height * 0.05 &&
        y <= height * 0.95 &&
        isSkinTonePixel(r, g, b)
      ) {
        skinCount++;
        skinSumX += x;
        skinSumY += y;
        if (x < skinMinX) skinMinX = x;
        if (x > skinMaxX) skinMaxX = x;
        if (y < skinMinY) skinMinY = y;
        if (y > skinMaxY) skinMaxY = y;
      }
    }
  }

  const brightness = sumLum / totalPixels;
  const variance = Math.max(0, sumLumSq / totalPixels - brightness * brightness);
  const contrast = Math.sqrt(variance);
  const leftAvg = leftLumSum / Math.max(1, leftCount);
  const rightAvg = rightLumSum / Math.max(1, rightCount);
  const brightnessAsymmetry = Math.max(
    -1,
    Math.min(1, (rightAvg - leftAvg) / Math.max(24, brightness))
  );

  // Discrete Laplacian variance on interior region (measures optical sharpness / motion blur)
  let lapSum = 0;
  let lapSumSq = 0;
  let lapCount = 0;
  const xStart = Math.max(1, Math.floor(width * 0.18));
  const xEnd = Math.min(width - 2, Math.floor(width * 0.82));
  const yStart = Math.max(1, Math.floor(height * 0.15));
  const yEnd = Math.min(height - 2, Math.floor(height * 0.85));

  for (let y = yStart; y <= yEnd; y++) {
    const rowOff = y * width;
    for (let x = xStart; x <= xEnd; x++) {
      const c = gray[rowOff + x];
      const lap =
        gray[rowOff + x - 1] +
        gray[rowOff + x + 1] +
        gray[rowOff - width + x] +
        gray[rowOff + width + x] -
        4 * c;
      lapSum += lap;
      lapSumSq += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapSum / Math.max(1, lapCount);
  const lapVar = Math.max(0, lapSumSq / Math.max(1, lapCount) - lapMean * lapMean);
  // Scaled to human-readable 0..100 sharpness metric
  const sharpness = Math.min(100, Math.round((Math.sqrt(lapVar) / 26) * 100));

  // Face bounds: prefer native FaceDetector, fallback to YCbCr central skin cluster
  const roiArea = totalPixels * 0.82 * 0.9;
  const skinRatio = skinCount / Math.max(1, roiArea);

  let faceBox: FaceBoundsNormalized = {
    x: 0.5,
    y: 0.5,
    width: 0,
    height: 0,
    source: 'none',
  };

  if (nativeFaceBox && nativeFaceBox.source === 'native' && nativeFaceBox.height > 0.05) {
    faceBox = nativeFaceBox;
  } else if (skinRatio >= SKIN_PIXEL_MIN_RATIO && skinMaxY > skinMinY && skinMaxX > skinMinX) {
    const boxW = Math.min(0.95, (skinMaxX - skinMinX) / width);
    const boxH = Math.min(0.95, (skinMaxY - skinMinY) / height);
    faceBox = {
      x: (skinSumX / skinCount) / width,
      y: (skinSumY / skinCount) / height,
      width: boxW,
      height: boxH,
      source: 'estimated',
    };
  }

  const centerOffsetX = faceBox.source === 'none' ? 0 : (faceBox.x - 0.5) * 2;
  const centerOffsetY = faceBox.source === 'none' ? 0 : (faceBox.y - 0.47) * 2;
  const faceSizeRatio = faceBox.source === 'none' ? 0 : faceBox.height;

  // Lighting evaluation
  let lightStatus: FrameQualityReport['lightStatus'] = 'ok';
  if (brightness < 68) lightStatus = 'dark';
  else if (brightness > 218) lightStatus = 'bright';

  // Sharpness evaluation
  const sharpStatus: FrameQualityReport['sharpStatus'] = sharpness >= 24 ? 'ok' : 'blurry';

  // Framing evaluation
  let framingStatus: FrameQualityReport['framingStatus'] = 'ok';
  if (faceBox.source === 'none') {
    framingStatus = 'missing';
  } else if (faceSizeRatio < 0.28) {
    framingStatus = 'too_far';
  } else if (faceSizeRatio > 0.84) {
    framingStatus = 'too_close';
  } else if (Math.abs(centerOffsetX) > 0.34 || Math.abs(centerOffsetY) > 0.34) {
    framingStatus = 'off_center';
  }

  // Approximate yaw / pose hint (combines center mass shift inside face box + half-frame luminance asymmetry)
  const estimatedYawBias =
    faceBox.source === 'none'
      ? 0
      : Math.max(-1, Math.min(1, centerOffsetX * 0.6 + brightnessAsymmetry * 0.4));

  let poseStatus: FrameQualityReport['poseStatus'] = 'ok';
  if (framingStatus === 'ok') {
    if (targetAngle === 'front' && Math.abs(centerOffsetX) > 0.22) {
      poseStatus = 'center_head';
    } else if (targetAngle === 'left45' && brightnessAsymmetry < -0.35 && centerOffsetX > 0.25) {
      poseStatus = 'turn_left';
    } else if (targetAngle === 'right45' && brightnessAsymmetry > 0.35 && centerOffsetX < -0.25) {
      poseStatus = 'turn_right';
    }
  }

  // Compose score 0..100
  const lightScore =
    lightStatus === 'ok'
      ? Math.max(60, 100 - Math.abs(brightness - 135) * 0.45)
      : Math.max(15, 50 - Math.abs(brightness - 135) * 0.25);
  const sharpScore = Math.min(100, sharpness * 1.15);
  const frameScore =
    framingStatus === 'ok'
      ? Math.max(70, 100 - (Math.abs(centerOffsetX) + Math.abs(centerOffsetY)) * 45)
      : framingStatus === 'missing'
      ? 10
      : 45;

  const overallScore = Math.round(
    Math.min(100, Math.max(0, lightScore * 0.32 + sharpScore * 0.33 + frameScore * 0.35))
  );

  // Ready for automatic shutter capture
  const readyForAutoCapture =
    lightStatus === 'ok' &&
    sharpStatus === 'ok' &&
    framingStatus === 'ok' &&
    poseStatus === 'ok';

  // Crisp, human-friendly real-time guidance
  let guidanceVi = 'Sẵn sàng — giữ yên để chụp tự động';
  let guidanceEn = 'Hold steady — ready for auto-capture';

  if (lightStatus === 'dark') {
    guidanceVi = 'Thiếu sáng — quay về hướng ánh sáng tự nhiên';
    guidanceEn = 'Too dark — face a soft light source';
  } else if (lightStatus === 'bright') {
    guidanceVi = 'Ánh sáng gắt — giảm ngược sáng hoặc hạ độ phơi sáng';
    guidanceEn = 'Overexposed — step away from harsh backlight';
  } else if (framingStatus === 'missing') {
    guidanceVi = 'Đưa khuôn mặt vào chính giữa khung bầu dục';
    guidanceEn = 'Position your face inside the oval guide';
  } else if (framingStatus === 'too_far') {
    guidanceVi = 'Lại gần hơn một chút để rõ ngũ quan';
    guidanceEn = 'Move slightly closer for clear facial detail';
  } else if (framingStatus === 'too_close') {
    guidanceVi = 'Lùi ra xa một chút để trọn vẹn trán và cằm';
    guidanceEn = 'Step back slightly so forehead and chin fit';
  } else if (framingStatus === 'off_center') {
    if (centerOffsetX < -0.25) {
      guidanceVi = 'Dịch nhẹ sang phải vào tâm khung';
      guidanceEn = 'Shift slightly right to center your face';
    } else if (centerOffsetX > 0.25) {
      guidanceVi = 'Dịch nhẹ sang trái vào tâm khung';
      guidanceEn = 'Shift slightly left to center your face';
    } else if (centerOffsetY < -0.25) {
      guidanceVi = 'Hạ thấp máy hoặc nâng nhẹ đầu lên';
      guidanceEn = 'Lower camera slightly or lift your chin';
    } else {
      guidanceVi = 'Nâng nhẹ máy ngang tầm mắt';
      guidanceEn = 'Raise camera to eye level';
    }
  } else if (sharpStatus === 'blurry') {
    guidanceVi = 'Giữ chắc máy trong 1 giây để ảnh sắc nét';
    guidanceEn = 'Hold steady for a sharper image';
  } else if (poseStatus === 'center_head') {
    guidanceVi = 'Căn đầu thẳng chính diện theo đường trục';
    guidanceEn = 'Align your head straight along the center line';
  } else if (poseStatus === 'turn_left') {
    guidanceVi = 'Xoay nhẹ mặt sang trái ~45°';
    guidanceEn = 'Turn your head gently ~45° to your left';
  } else if (poseStatus === 'turn_right') {
    guidanceVi = 'Xoay nhẹ mặt sang phải ~45°';
    guidanceEn = 'Turn your head gently ~45° to your right';
  } else if (targetAngle === 'left45') {
    guidanceVi = 'Góc trái đẹp — giữ yên để chụp tự động';
    guidanceEn = 'Great left angle — hold steady to capture';
  } else if (targetAngle === 'right45') {
    guidanceVi = 'Góc phải đẹp — giữ yên để chụp tự động';
    guidanceEn = 'Great right angle — hold steady to capture';
  }

  return {
    brightness: Math.round(brightness),
    contrast: Math.round(contrast),
    sharpness,
    centerOffsetX: Number(centerOffsetX.toFixed(2)),
    centerOffsetY: Number(centerOffsetY.toFixed(2)),
    faceSizeRatio: Number(faceSizeRatio.toFixed(2)),
    brightnessAsymmetry: Number(brightnessAsymmetry.toFixed(2)),
    estimatedYawBias: Number(estimatedYawBias.toFixed(2)),
    lightStatus,
    sharpStatus,
    framingStatus,
    poseStatus,
    readyForAutoCapture,
    overallScore,
    guidanceVi,
    guidanceEn,
  };
}

/** Validates image MIME type for upload inputs before decoding. */
export function isAllowedImageMime(mimeType: string): boolean {
  const m = mimeType.trim().toLowerCase();
  return m === 'image/jpeg' || m === 'image/jpg' || m === 'image/png' || m === 'image/webp';
}

/** Estimates decoded byte size of a base64 string or data URL. */
export function estimateBase64Bytes(input: string): number {
  const raw = input.includes(',') ? input.slice(input.indexOf(',') + 1) : input;
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned) return 0;
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}

/** Returns next uncaptured angle after the current angle, or null if all 3 are complete. */
export function getNextMissingAngle(
  captured: Partial<Record<CaptureAngleId, CapturedAnglePhoto>>,
  current: CaptureAngleId
): CaptureAngleId | null {
  const order: CaptureAngleId[] = ['front', 'left45', 'right45'];
  const startIdx = order.indexOf(current);
  for (let i = 1; i <= order.length; i++) {
    const candidate = order[(startIdx + i) % order.length];
    if (!captured[candidate]) return candidate;
  }
  return null;
}

/** Compresses a video frame or HTMLImageElement into an EXIF-stripped JPEG data URL (max 1024px). */
export function encodeCompressedPortrait(
  source: HTMLVideoElement | HTMLImageElement,
  angle: CaptureAngleId,
  options?: {
    mirror?: boolean;
    maxEdge?: number;
    jpegQuality?: number;
    sourceType?: 'camera' | 'upload';
    nativeFaceBox?: FaceBoundsNormalized | null;
  }
): CapturedAnglePhoto {
  const srcW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth || source.width;
  const srcH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight || source.height;
  if (!srcW || !srcH) {
    throw new Error('EMPTY_IMAGE_DIMENSIONS');
  }

  const maxEdge = options?.maxEdge ?? 768;
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  if (options?.mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, outW, outH);

  // Quality evaluation on downscaled analysis canvas (max 160px)
  const analysisW = 144;
  const analysisH = Math.max(96, Math.round((outH / outW) * analysisW));
  const probe = document.createElement('canvas');
  probe.width = analysisW;
  probe.height = analysisH;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });
  let quality: FrameQualityReport;
  if (pCtx) {
    pCtx.drawImage(canvas, 0, 0, analysisW, analysisH);
    const imgData = pCtx.getImageData(0, 0, analysisW, analysisH);
    quality = analyzeFramePixels(
      imgData.data,
      analysisW,
      analysisH,
      angle,
      options?.nativeFaceBox ?? null
    );
  } else {
    quality = {
      brightness: 128,
      contrast: 40,
      sharpness: 50,
      centerOffsetX: 0,
      centerOffsetY: 0,
      faceSizeRatio: 0.5,
      brightnessAsymmetry: 0,
      estimatedYawBias: 0,
      lightStatus: 'ok',
      sharpStatus: 'ok',
      framingStatus: 'ok',
      poseStatus: 'ok',
      readyForAutoCapture: true,
      overallScore: 70,
      guidanceVi: 'Đã ghi nhận ảnh',
      guidanceEn: 'Photo captured',
    };
  }

  const dataUrl = canvas.toDataURL('image/jpeg', options?.jpegQuality ?? 0.78);
  return {
    angle,
    dataUrl,
    mimeType: 'image/jpeg',
    width: outW,
    height: outH,
    byteSize: estimateBase64Bytes(dataUrl),
    quality,
    source: options?.sourceType ?? 'upload',
    capturedAt: new Date().toISOString(),
  };
}

export interface TamDinhRatios {
  upperPct: number;
  middlePct: number;
  lowerPct: number;
  balanceLabelVi: string;
  balanceLabelEn: string;
  spreadPct: number;
}

/**
 * Computes transparent geometric proportions of the 3 classical facial zones
 * directly from the user's hairline, brow, nose-tip, and chin guide coordinates.
 */
export function computeTamDinhRatios(
  hairlineY: number,
  browY: number,
  noseTipY: number,
  chinY: number
): TamDinhRatios {
  const upperRaw = Math.max(1, browY - hairlineY);
  const middleRaw = Math.max(1, noseTipY - browY);
  const lowerRaw = Math.max(1, chinY - noseTipY);
  const total = upperRaw + middleRaw + lowerRaw;

  const upperPct = Math.round((upperRaw / total) * 100);
  const middlePct = Math.round((middleRaw / total) * 100);
  const lowerPct = Math.max(0, 100 - upperPct - middlePct);
  const spreadPct = Math.max(upperPct, middlePct, lowerPct) - Math.min(upperPct, middlePct, lowerPct);

  let balanceLabelVi = 'Tỷ lệ Tam Đình cân đối';
  let balanceLabelEn = 'Balanced three-zone ratio';
  if (spreadPct > 9) {
    if (upperPct >= middlePct && upperPct >= lowerPct) {
      balanceLabelVi = 'Thượng Đình chiếm ưu thế';
      balanceLabelEn = 'Upper zone dominant';
    } else if (middlePct >= upperPct && middlePct >= lowerPct) {
      balanceLabelVi = 'Trung Đình chiếm ưu thế';
      balanceLabelEn = 'Middle zone dominant';
    } else {
      balanceLabelVi = 'Hạ Đình chiếm ưu thế';
      balanceLabelEn = 'Lower zone dominant';
    }
  }

  return {
    upperPct,
    middlePct,
    lowerPct,
    balanceLabelVi,
    balanceLabelEn,
    spreadPct,
  };
}
