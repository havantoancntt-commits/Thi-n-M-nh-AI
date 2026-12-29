import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  Flashlight,
  FlashlightOff,
  FlipHorizontal2,
  Hand,
  Heart,
  ImagePlus,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  SwitchCamera,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NumerologyReport } from '../../lib/calculations/numerology';
import type {
  BirthProfile,
  Language,
  PalmHandId,
  PalmLineItem,
  PalmistryAnalysis,
  PhysiognomyRegionStatus,
  ScreenId,
} from '../../lib/types';
import { isAllowedImageMime } from '../../lib/vision/faceGuide';
import {
  LOCAL_PALM_MODEL,
  PALM_HAND_SPECS,
  analyzePalmFramePixels,
  computeFrameMotionDelta,
  extractLuminanceBuffer,
  runLocalPalmistryAnalysis,
  type CapturedPalmPhoto,
  type PalmFrameQuality,
} from '../../lib/vision/palmEngine';
import { EPISTEMIC_META } from '../../lib/i18n';
import { PhysiognomyGratitudeCard } from '../ui/PhysiognomyGratitudeCard';

const LINE_COLORS: Record<PalmLineItem['id'], { stroke: string; labelVi: string; labelEn: string }> = {
  life: { stroke: '#34D399', labelVi: 'Sinh Đạo', labelEn: 'Life' },
  head: { stroke: '#60A5FA', labelVi: 'Trí Đạo', labelEn: 'Head' },
  heart: { stroke: '#F472B6', labelVi: 'Tâm Đạo', labelEn: 'Heart' },
  fate: { stroke: '#E5C76B', labelVi: 'Định Mệnh', labelEn: 'Fate' },
};

function statusMeta(status: PhysiognomyRegionStatus, isVi: boolean): { label: string; colorClass: string } {
  if (status === 'OBSERVED') {
    return { label: isVi ? 'Quan sát rõ' : 'Observed', colorClass: 'text-emerald-300' };
  }
  if (status === 'PARTIAL') {
    return { label: isVi ? 'Quan sát một phần' : 'Partial', colorClass: 'text-[#E5C76B]' };
  }
  return { label: isVi ? 'Chưa rõ / Bị khuất' : 'Unobservable', colorClass: 'text-slate-400' };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    img.src = url;
  });
}

function encodeCompressedPalmPhoto(
  source: HTMLImageElement | HTMLVideoElement,
  hand: PalmHandId,
  options?: { mirror?: boolean; sourceType?: 'camera' | 'upload' }
): CapturedPalmPhoto {
  const natW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const natH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(natW || 1, natH || 1));
  const outW = Math.max(64, Math.round((natW || maxDim) * scale));
  const outH = Math.max(64, Math.round((natH || maxDim) * scale));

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

  // Measure live palm framing & crease clarity on compact buffer (EXIF stripped automatically via canvas)
  const probeW = 160;
  const probeH = Math.max(100, Math.round((outH / outW) * probeW));
  const probe = document.createElement('canvas');
  probe.width = probeW;
  probe.height = probeH;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });
  const quality: PalmFrameQuality = pCtx
    ? (() => {
        pCtx.drawImage(canvas, 0, 0, probeW, probeH);
        const imgData = pCtx.getImageData(0, 0, probeW, probeH);
        return analyzePalmFramePixels(imgData.data, probeW, probeH);
      })()
    : {
        brightness: 128,
        contrast: 42,
        sharpness: 52,
        skinCoverage: 0.35,
        creaseDensity: 45,
        glareRatio: 0,
        centerOffsetX: 0,
        centerOffsetY: 0,
        palmBox: null,
        stabilityScore: 100,
        lightStatus: 'ok',
        sharpStatus: 'ok',
        framingStatus: 'ok',
        steadyStatus: 'ok',
        readyForAutoCapture: true,
        overallScore: 72,
        guidanceVi: 'Đã ghi nhận ảnh lòng bàn tay.',
        guidanceEn: 'Palm photo captured.',
      };

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const byteSize = Math.floor((base64.length * 3) / 4);

  return {
    hand,
    dataUrl,
    mimeType: 'image/jpeg',
    width: outW,
    height: outH,
    byteSize,
    quality,
    source: options?.sourceType ?? 'upload',
    capturedAt: new Date().toISOString(),
  };
}

/** Optional soft Web Audio confirmation chime on auto-capture lock. */
function playCaptureChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, now);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    window.setTimeout(() => void ctx.close().catch(() => {}), 350);
  } catch {
    // Ignore audio context blocks silently
  }
}

/** Crisp AR-style SVG open-palm framing silhouette guide with corner lock brackets. */
function PalmOutlineGuide({ hand, ready, locked }: { hand: PalmHandId; ready: boolean; locked: boolean }) {
  const stroke = ready ? '#34D399' : '#D4AF37';
  const isLeft = hand === 'left';
  return (
    <div className="pointer-events-none relative flex h-[78%] max-h-[340px] w-[72%] max-w-[280px] items-center justify-center">
      {/* 4 AR corner targeting brackets */}
      <span
        className={`absolute left-0 top-0 h-6 w-6 rounded-tl-lg border-l-2 border-t-2 transition-colors duration-200 ${
          ready ? 'border-emerald-400' : 'border-[#D4AF37]/80'
        }`}
      />
      <span
        className={`absolute right-0 top-0 h-6 w-6 rounded-tr-lg border-r-2 border-t-2 transition-colors duration-200 ${
          ready ? 'border-emerald-400' : 'border-[#D4AF37]/80'
        }`}
      />
      <span
        className={`absolute bottom-0 left-0 h-6 w-6 rounded-bl-lg border-b-2 border-l-2 transition-colors duration-200 ${
          ready ? 'border-emerald-400' : 'border-[#D4AF37]/80'
        }`}
      />
      <span
        className={`absolute bottom-0 right-0 h-6 w-6 rounded-br-lg border-b-2 border-r-2 transition-colors duration-200 ${
          ready ? 'border-emerald-400' : 'border-[#D4AF37]/80'
        }`}
      />
      <svg
        viewBox="0 0 240 300"
        aria-hidden="true"
        className={`h-[92%] w-auto transition-transform duration-300 ${
          isLeft ? '-scale-x-100' : ''
        }`}
      >
        <path
          d="M84 268 C78 232 62 204 52 172 C44 148 54 134 66 144 L78 158 C78 122 80 86 84 68 C87 54 102 54 104 68 L108 118 L112 46 C113 30 130 30 132 46 L136 116 L142 54 C144 38 160 40 162 56 L162 126 L170 84 C173 70 188 74 188 88 L184 166 C182 214 164 242 158 268"
          fill={ready ? 'rgba(52, 211, 153, 0.06)' : 'rgba(212, 175, 55, 0.03)'}
          stroke={stroke}
          strokeWidth={ready ? 2.8 : 2}
          strokeDasharray={ready ? 'none' : '8 6'}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={locked ? 1 : 0.88}
        />
        <path d="M88 152 Q126 158 176 142" fill="none" stroke={stroke} strokeWidth="1.1" opacity="0.38" />
        <path d="M86 168 Q128 180 168 192" fill="none" stroke={stroke} strokeWidth="1.1" opacity="0.38" />
        <path d="M86 166 Q116 196 114 246" fill="none" stroke={stroke} strokeWidth="1.1" opacity="0.38" />
        <line x1="80" y1="268" x2="162" y2="268" stroke={stroke} strokeWidth="1.4" opacity="0.55" strokeDasharray="4 4" />
      </svg>
    </div>
  );
}

export function PalmistryScreen({
  lang,
  birth,
  batTu,
  tuVi,
  numerology,
  onNavigate,
  onOpenSupport,
}: {
  lang: Language;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  tuVi: TuViChart | null;
  numerology: NumerologyReport | null;
  onNavigate: (screen: ScreenId) => void;
  onOpenSupport?: () => void;
}) {
  const isVi = lang === 'vi';

  const [mode, setMode] = useState<'camera' | 'upload'>('upload');
  const [dominantHand, setDominantHand] = useState<PalmHandId>('right');
  const [activeHand, setActiveHand] = useState<PalmHandId>('right');
  const [photos, setPhotos] = useState<Partial<Record<PalmHandId, CapturedPalmPhoto>>>({});
  const [mirror, setMirror] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [autoCapture, setAutoCapture] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [bursting, setBursting] = useState(false);
  const [captureToast, setCaptureToast] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [quality, setQuality] = useState<PalmFrameQuality | null>(null);
  const [countdownProgress, setCountdownProgress] = useState(0);

  // Zero-key dual-mode engine state
  const [geminiAvailable, setGeminiAvailable] = useState<boolean | null>(null);
  const [engineMode, setEngineMode] = useState<'local' | 'cloud'>('local');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const [consent, setConsent] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressStage, setProgressStage] = useState<
    'validating' | 'scanning_features' | 'mapping_palaces' | 'cross_checking' | null
  >(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PalmistryAnalysis | null>(null);

  // Interactive overlay & mount filter states
  const [showOverlay, setShowOverlay] = useState(true);
  const [selectedLineId, setSelectedLineId] = useState<PalmLineItem['id'] | null>(null);
  const [mountFilter, setMountFilter] = useState<'ALL' | 'OBSERVED' | 'PARTIAL'>('ALL');
  const [copiedSummary, setCopiedSummary] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevLumRef = useRef<Float32Array | null>(null);
  const steadySinceRef = useRef<number | null>(null);
  const burstLockRef = useRef(false);
  const resultsRef = useRef<HTMLElement | null>(null);

  // Check server Gemini availability once on mount — defaults cleanly to zero-key on-device engine
  useEffect(() => {
    let cancelled = false;
    fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { geminiConfigured?: boolean } | null) => {
        if (cancelled) return;
        const avail = Boolean(data?.geminiConfigured);
        setGeminiAvailable(avail);
        setEngineMode(avail ? 'cloud' : 'local');
      })
      .catch(() => {
        if (cancelled) return;
        setGeminiAvailable(false);
        setEngineMode('local');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setTorchSupported(false);
    setTorchOn(false);
    setCountdownProgress(0);
    setBursting(false);
    burstLockRef.current = false;
    prevLumRef.current = null;
    steadySinceRef.current = null;
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const startCamera = useCallback(
    async (overrideFacing?: 'environment' | 'user') => {
      const targetFacing = overrideFacing ?? facingMode;
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          isVi
            ? 'Trình duyệt này chưa hỗ trợ Camera trực tiếp. Hãy chuyển sang tab Tải ảnh lên.'
            : 'This browser does not support live camera access. Please switch to Upload.'
        );
        return;
      }
      try {
        stopCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: targetFacing,
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        // Detect hardware torch capability safely
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        }
        setFacingMode(targetFacing);
        setMirror(targetFacing === 'user');
        setCameraActive(true);
      } catch {
        setCameraError(
          isVi
            ? 'Không thể mở Camera (chưa cấp quyền hoặc thiết bị không có camera phù hợp). Bạn có thể tải ảnh từ thư viện.'
            : 'Unable to access camera. Check browser permissions or upload a photo from your gallery.'
        );
      }
    },
    [facingMode, isVi, stopCamera]
  );

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  }, [torchOn, torchSupported]);

  useEffect(() => {
    if (mode !== 'camera') stopCamera();
  }, [mode, stopCamera]);

  const showToast = useCallback((msg: string) => {
    setCaptureToast(msg);
    window.setTimeout(() => setCaptureToast((curr) => (curr === msg ? null : curr)), 2600);
  }, []);

  /** Best-frame burst capture: samples 3 rapid frames and keeps the sharpest + highest crease contrast. */
  const captureBestFrame = useCallback(
    async (hand: PalmHandId, useBurst = true) => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || burstLockRef.current) return;
      burstLockRef.current = true;
      setBursting(true);
      try {
        const samples: CapturedPalmPhoto[] = [];
        const totalFrames = useBurst ? 3 : 1;
        for (let i = 0; i < totalFrames; i++) {
          if (!video.videoWidth) break;
          samples.push(encodeCompressedPalmPhoto(video, hand, { mirror, sourceType: 'camera' }));
          if (i < totalFrames - 1) {
            await new Promise((r) => window.setTimeout(r, 85));
          }
        }
        if (samples.length === 0) return;
        const best = samples.reduce((acc, cur) => {
          const accScore = acc.quality.sharpness * 0.65 + acc.quality.creaseDensity * 0.35;
          const curScore = cur.quality.sharpness * 0.65 + cur.quality.creaseDensity * 0.35;
          return curScore > accScore ? cur : acc;
        });

        setShutterFlash(true);
        window.setTimeout(() => setShutterFlash(false), 180);
        if (soundEnabled) playCaptureChime();
        try {
          navigator.vibrate?.(35);
        } catch {
          // ignore unsupported vibrate
        }

        setPhotos((prev) => ({ ...prev, [hand]: best }));
        setErrorMsg(null);
        steadySinceRef.current = null;
        setCountdownProgress(0);

        const next: PalmHandId | null =
          hand === 'right' && !photos.left
            ? 'left'
            : hand === 'left' && !photos.right
            ? 'right'
            : null;
        const handLabel = hand === 'right' ? (isVi ? 'tay Phải' : 'Right palm') : isVi ? 'tay Trái' : 'Left palm';
        if (next) {
          setActiveHand(next);
          const nextLabel = next === 'right' ? (isVi ? 'tay Phải' : 'Right') : isVi ? 'tay Trái' : 'Left';
          showToast(
            isVi
              ? `Đã lưu ảnh ${handLabel} (${best.quality.overallScore}/100) · Đưa ${nextLabel} vào khung`
              : `Saved ${handLabel} (${best.quality.overallScore}/100) · Next: ${nextLabel}`
          );
        } else {
          showToast(
            isVi
              ? `Đã lưu đủ 2 bàn tay! Sẵn sàng phân tích ngay.`
              : `Both palms captured! Ready to analyze.`
          );
        }
      } finally {
        setBursting(false);
        burstLockRef.current = false;
      }
    },
    [isVi, mirror, photos.left, photos.right, showToast, soundEnabled]
  );

  // Live smart framing + motion-stability + auto-capture loop
  useEffect(() => {
    if (!cameraActive || mode !== 'camera') return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || burstLockRef.current) return;
      let canvas = probeCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement('canvas');
        probeCanvasRef.current = canvas;
      }
      const pw = 160;
      const ph = Math.max(100, Math.round((video.videoHeight / video.videoWidth) * pw));
      canvas.width = pw;
      canvas.height = ph;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, pw, ph);
      const rgba = ctx.getImageData(0, 0, pw, ph).data;
      const nextLum = extractLuminanceBuffer(rgba, pw, ph);
      const motionDelta = computeFrameMotionDelta(prevLumRef.current, nextLum);
      prevLumRef.current = nextLum;

      const report = analyzePalmFramePixels(rgba, pw, ph, motionDelta);
      setQuality(report);

      if (autoCapture && report.readyForAutoCapture && !photos[activeHand]) {
        const now = performance.now();
        if (steadySinceRef.current === null) steadySinceRef.current = now;
        const pct = Math.min(100, ((now - steadySinceRef.current) / 1150) * 100);
        setCountdownProgress(pct);
        if (pct >= 100) {
          void captureBestFrame(activeHand, true);
        }
      } else {
        steadySinceRef.current = null;
        setCountdownProgress(0);
      }
    }, 180);
    return () => window.clearInterval(timer);
  }, [activeHand, autoCapture, cameraActive, captureBestFrame, mode, photos]);

  const handleFileUpload = async (hand: PalmHandId, file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    if (!isAllowedImageMime(file.type)) {
      setErrorMsg(
        isVi ? 'Chỉ hỗ trợ tệp ảnh JPEG, PNG hoặc WebP.' : 'Only JPEG, PNG, or WebP images are supported.'
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg(isVi ? 'Ảnh gốc vượt quá 15MB.' : 'Source image exceeds 15MB.');
      return;
    }
    try {
      const img = await loadImageFromFile(file);
      const compressed = encodeCompressedPalmPhoto(img, hand, { sourceType: 'upload' });
      setPhotos((prev) => ({ ...prev, [hand]: compressed }));
      const other: PalmHandId = hand === 'right' ? 'left' : 'right';
      if (!photos[other]) setActiveHand(other);
    } catch {
      setErrorMsg(isVi ? 'Không thể giải mã tệp ảnh này.' : 'Could not decode this image file.');
    }
  };

  const birthContext = useMemo(() => {
    if (!birth && !batTu && !tuVi && !numerology) return undefined;
    const elementEntries = batTu
      ? (Object.entries(batTu.elementDistribution) as Array<[string, number]>).sort((a, b) => a[1] - b[1])
      : [];
    const weakest = elementEntries[0]?.[0];
    const strongest = elementEntries[elementEntries.length - 1]?.[0];
    const menhPalace = tuVi?.palaces?.find((p) => p.isMenh);
    const tuViMenhStars = menhPalace?.stars
      ?.filter((s) => s.group === 'Chính tinh')
      .map((s) => s.name)
      .join(', ') || undefined;
    return {
      dayMasterElement: batTu?.dayMaster?.element,
      weakestElement: weakest,
      strongestElement: strongest,
      tuViMenhStars,
      lifePath: numerology?.lifePath,
    };
  }, [batTu, birth, numerology, tuVi]);

  const capturedHands = useMemo(
    () => (['right', 'left'] as PalmHandId[]).filter((h) => Boolean(photos[h])),
    [photos]
  );

  // Elapsed timer while analyzing
  useEffect(() => {
    if (!analyzing) return;
    const start = performance.now();
    const id = window.setInterval(() => setElapsedMs(Math.round(performance.now() - start)), 120);
    return () => window.clearInterval(id);
  }, [analyzing]);

  const runLocalFallback = useCallback(
    async (notice?: string) => {
      if (notice) setFallbackNotice(notice);
      const localResult = await runLocalPalmistryAnalysis({
        language: lang,
        photos,
        dominantHand,
        birthContext,
        onProgress: (st) => setProgressStage(st),
      });
      setAnalysis(localResult);
      setShowOverlay(true);
      setSelectedLineId(null);
      window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    },
    [birthContext, dominantHand, lang, photos]
  );

  const handleAnalyze = async () => {
    if (capturedHands.length === 0) {
      setErrorMsg(
        isVi ? 'Hãy chụp hoặc tải ít nhất 1 ảnh lòng bàn tay.' : 'Capture or upload at least one palm image.'
      );
      return;
    }
    if (!consent) {
      setErrorMsg(
        isVi
          ? 'Vui lòng xác nhận đồng ý xử lý ảnh tạm thời trước khi phân tích.'
          : 'Please confirm temporary image processing consent before analyzing.'
      );
      return;
    }

    setErrorMsg(null);
    setFallbackNotice(null);
    setAnalyzing(true);
    setElapsedMs(0);
    setProgressStage('validating');

    try {
      if (engineMode === 'local') {
        await runLocalFallback();
        return;
      }

      const payload = {
        language: lang,
        consentAccepted: true as const,
        dominantHand,
        images: capturedHands.map((hand) => ({
          hand,
          mimeType: photos[hand]!.mimeType,
          dataBase64: photos[hand]!.dataUrl,
        })),
        birthContext,
      };

      const res = await fetch('/api/palmistry/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify(payload),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let gotResult = false;
        let streamFallbackError: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() || '';
          for (const chunk of chunks) {
            const eventLine = chunk.split('\n').find((l) => l.startsWith('event:'));
            const dataLine = chunk.split('\n').find((l) => l.startsWith('data:'));
            if (!eventLine || !dataLine) continue;
            const ev = eventLine.slice(6).trim();
            const parsed = JSON.parse(dataLine.slice(5).trim());
            if (ev === 'progress' && parsed?.stage) {
              setProgressStage(parsed.stage);
            } else if (ev === 'result' && parsed?.analysis) {
              setAnalysis(parsed.analysis as PalmistryAnalysis);
              gotResult = true;
            } else if (ev === 'error') {
              if (
                parsed?.error === 'GEMINI_NOT_CONFIGURED' ||
                parsed?.error === 'UPSTREAM_AUTH_ERROR'
              ) {
                streamFallbackError = parsed.error;
              } else {
                throw new Error(parsed?.message || 'PALMISTRY_ERROR');
              }
            }
          }
        }
        if (streamFallbackError && !gotResult) {
          setEngineMode('local');
          await runLocalFallback(
            isVi
              ? 'Máy chủ chưa bật khóa Gemini đám mây — đã tự động chuyển sang chế độ Hình học Cục bộ tức thì trên thiết bị (bảo mật 100%, không tải ảnh lên mạng).'
              : 'Cloud vision key is not configured — automatically switched to instant on-device geometry mode (100% private).'
          );
          return;
        }
        if (!gotResult) throw new Error(isVi ? 'Không nhận được kết quả từ máy chủ.' : 'No result received.');
        window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        return;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 503 || data?.error === 'GEMINI_NOT_CONFIGURED' || data?.error === 'UPSTREAM_AUTH_ERROR') {
          setEngineMode('local');
          await runLocalFallback(
            isVi
              ? 'Dịch vụ đám mây tạm chưa sẵn sàng — đã tự động phân tích bằng Hình học Cục bộ ngay trên thiết bị.'
              : 'Cloud service unavailable — automatically analyzed on-device.'
          );
          return;
        }
        throw new Error(data?.message || (isVi ? 'Phân tích thất bại.' : 'Analysis failed.'));
      }
      if (data?.analysis) {
        setAnalysis(data.analysis as PalmistryAnalysis);
        window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      }
    } catch (err) {
      const msg = (err as Error)?.message || '';
      if (/fetch|network/i.test(msg)) {
        setEngineMode('local');
        await runLocalFallback(
          isVi
            ? 'Không kết nối được máy chủ đám mây — đã chuyển sang chế độ Hình học Cục bộ trên thiết bị.'
            : 'Network unavailable — analyzed locally on-device.'
        );
      } else {
        setErrorMsg(msg || (isVi ? 'Đã xảy ra lỗi khi phân tích.' : 'An error occurred during analysis.'));
      }
    } finally {
      setAnalyzing(false);
      setProgressStage(null);
    }
  };

  const handleCopySummary = async () => {
    if (!analysis) return;
    const text = [
      `Thiên Mệnh AI — ${isVi ? 'Chỉ tay học' : 'Palmistry'} (${analysis.analysisId})`,
      `${isVi ? 'Động cơ' : 'Engine'}: ${analysis.modelVersion}`,
      `${isVi ? 'Dáng tay' : 'Archetype'}: ${analysis.handArchetype.palmShape} (${analysis.handArchetype.element})`,
      ...analysis.majorLines.map((l) => `- ${l.name} (${l.classicalName}): ${l.symbolicMeaning}`),
      `${isVi ? 'Đối chiếu song thủ' : 'Dual-hand'}: ${analysis.dualHandSynthesis.innateVsAcquired}`,
      analysis.ethicsNote,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      setCopiedSummary(false);
    }
  };

  const previewHand: PalmHandId = photos[dominantHand]
    ? dominantHand
    : capturedHands[0] ?? dominantHand;
  const previewPhoto = photos[previewHand];

  const observedLinesCount = analysis?.majorLines.filter((l) => l.status === 'OBSERVED').length ?? 0;
  const observedMountsCount = analysis?.mounts.filter((m) => m.status === 'OBSERVED').length ?? 0;
  const filteredMounts = useMemo(() => {
    if (!analysis) return [];
    if (mountFilter === 'ALL') return analysis.mounts;
    return analysis.mounts.filter((m) => m.status === mountFilter);
  }, [analysis, mountFilter]);

  const stageLabel = (st: typeof progressStage) => {
    if (st === 'validating') return isVi ? 'Kiểm tra an toàn & định dạng ảnh…' : 'Validating image safety…';
    if (st === 'scanning_features') return isVi ? 'Tách biên bàn tay & quét 4 đường chỉ chính…' : 'Scanning palm bounds & major creases…';
    if (st === 'mapping_palaces') return isVi ? 'Lập bản đồ 8 gò kinh điển…' : 'Mapping 8 classical mounts…';
    if (st === 'cross_checking') return isVi ? 'Đối chiếu song thủ & Bát Tự / Tử Vi…' : 'Cross-checking dual hands & birth chart…';
    return '';
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-10">
      {/* Header Hero */}
      <header className="space-y-3 border-b border-slate-800/80 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs text-[#E5C76B]">
            <Hand className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Thủ Tướng Học Hiện Đại · Đông Tây Hội Tụ' : 'Modern Cultural Palmistry'}</span>
          </div>
          {geminiAvailable !== null && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0A1020] p-1 text-xs">
              <button
                type="button"
                onClick={() => setEngineMode('local')}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 transition cursor-pointer ${
                  engineMode === 'local'
                    ? 'bg-[#D4AF37] font-semibold text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Trên thiết bị' : 'On-device'}</span>
              </button>
              {geminiAvailable && (
                <button
                  type="button"
                  onClick={() => setEngineMode('cloud')}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 transition cursor-pointer ${
                    engineMode === 'cloud'
                      ? 'bg-[#D4AF37] font-semibold text-[#060913]'
                      : 'text-slate-300 hover:text-[#F5F2EA]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gemini AI</span>
                </button>
              )}
            </div>
          )}
        </div>
        <h1 className="font-display text-3xl font-semibold leading-[1.2] text-[#F5F2EA] sm:text-4xl [text-wrap:balance]">
          {isVi ? 'Phân tích Chỉ tay Học Thông Minh' : 'Intelligent Palmistry Studio'}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
          {isVi
            ? 'Hướng dẫn chụp 2 lòng bàn tay tự động lấy nét hoặc tải ảnh riêng tư. Hệ thống phân tích Ngũ Hành dáng tay, 4 đường chỉ chính (Sinh – Trí – Tâm – Định Mệnh) kèm lớp đồ họa tương tác và 8 gò kinh điển — vận hành hoàn toàn không cần API Key.'
            : 'Guided dual-hand smart camera or private upload. Explores Five-Element hand archetypes, 4 major creases with an interactive SVG overlay, and 8 classical mounts — runs seamlessly with zero API keys.'}
        </p>
      </header>

      {/* Capture / Upload Workspace */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Capture & Controls */}
        <div className="space-y-5 lg:col-span-7">
          {/* Mode + Dominant Hand selectors */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#0A1020] p-4">
            <div className="inline-flex rounded-xl border border-slate-800 bg-[#060913] p-1 text-xs">
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 transition cursor-pointer ${
                  mode === 'upload' ? 'bg-[#D4AF37] font-semibold text-[#060913]' : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Tải ảnh lên' : 'Upload Photo'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('camera')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 transition cursor-pointer ${
                  mode === 'camera' ? 'bg-[#D4AF37] font-semibold text-[#060913]' : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Camera thông minh' : 'Smart Camera'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">{isVi ? 'Tay thuận:' : 'Dominant:'}</span>
              <div className="inline-flex rounded-lg border border-slate-800 bg-[#060913] p-0.5">
                {(['right', 'left'] as PalmHandId[]).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setDominantHand(h)}
                    className={`min-h-[30px] rounded-md px-2.5 transition cursor-pointer ${
                      dominantHand === h ? 'bg-[#D4AF37]/20 font-medium text-[#E5C76B]' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {h === 'right' ? (isVi ? 'Phải' : 'Right') : isVi ? 'Trái' : 'Left'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Smart Camera View v2 */}
          {mode === 'camera' ? (
            <div className="overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#0A1020]">
              {/* Top control toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-1.5">
                  {PALM_HAND_SPECS.map((spec) => {
                    const done = Boolean(photos[spec.id]);
                    const active = activeHand === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => setActiveHand(spec.id)}
                        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 transition cursor-pointer ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E5C76B]'
                            : done
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        {done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{isVi ? spec.shortVi : spec.shortEn}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  {torchSupported && cameraActive && (
                    <button
                      type="button"
                      onClick={() => void toggleTorch()}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 transition cursor-pointer ${
                        torchOn
                          ? 'border-[#E5C76B] bg-[#D4AF37]/20 text-[#E5C76B]'
                          : 'border-slate-700 text-slate-300 hover:border-[#D4AF37]/50'
                      }`}
                      aria-label={isVi ? 'Bật hoặc tắt đèn hỗ trợ' : 'Toggle torch'}
                    >
                      {torchOn ? <Flashlight className="h-3.5 w-3.5" /> : <FlashlightOff className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
                      if (cameraActive) void startCamera(nextFacing);
                      else {
                        setFacingMode(nextFacing);
                        setMirror(nextFacing === 'user');
                      }
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-slate-300 hover:border-[#D4AF37]/50 cursor-pointer"
                    aria-label={isVi ? 'Đổi camera trước hoặc sau' : 'Switch front or rear camera'}
                  >
                    <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMirror((v) => !v)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-slate-300 hover:border-[#D4AF37]/50 cursor-pointer"
                    aria-label={isVi ? 'Lật gương khung hình' : 'Mirror preview'}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((v) => !v)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-slate-300 hover:border-[#D4AF37]/50 cursor-pointer"
                    aria-label={isVi ? 'Bật hoặc tắt âm báo chụp' : 'Toggle capture chime'}
                  >
                    {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-slate-500" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoCapture((v) => !v)}
                    className={`inline-flex min-h-[32px] items-center rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                      autoCapture
                        ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    {isVi ? (autoCapture ? 'Tự chụp: Bật' : 'Tự chụp: Tắt') : autoCapture ? 'Auto: On' : 'Auto: Off'}
                  </button>
                </div>
              </div>

              {/* Camera Viewport */}
              <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#040710]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${mirror ? '-scale-x-100' : ''} ${
                    cameraActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {/* Optical shutter flash */}
                {shutterFlash && (
                  <div className="pointer-events-none absolute inset-0 bg-white/80 transition-opacity duration-150" />
                )}

                {/* Floating transition toast */}
                {captureToast && (
                  <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-emerald-400/50 bg-[#060913]/90 px-3.5 py-1.5 text-[11px] font-medium text-emerald-200 backdrop-blur-sm">
                    {captureToast}
                  </div>
                )}

                {!cameraActive ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10">
                      <Hand className="h-8 w-8 text-[#E5C76B]" aria-hidden="true" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-display text-lg font-semibold leading-[1.2] text-[#F5F2EA]">
                        {isVi ? 'Quét bàn tay thông minh AR' : 'Smart AR Palm Scanner'}
                      </p>
                      <p className="max-w-sm text-xs leading-relaxed text-slate-300">
                        {cameraError ||
                          (isVi
                            ? 'Tự kiểm tra ánh sáng, chống lóa, đo độ rung tay và chụp liên tiếp 3 ảnh chọn khoảnh khắc nét nhất.'
                            : 'Live light, glare & steadiness tracking with 3-frame sharpest burst auto-capture.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void startCamera()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>{isVi ? 'Bật Camera quét thông minh' : 'Launch Smart Camera'}</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Live detected palm bounding indicator */}
                    {quality?.palmBox && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute rounded-xl border transition-all duration-150 ${
                          quality.readyForAutoCapture
                            ? 'border-emerald-400/75 bg-emerald-400/5'
                            : 'border-[#D4AF37]/45'
                        }`}
                        style={{
                          left: `${(mirror ? 1 - quality.palmBox.x1 : quality.palmBox.x0) * 100}%`,
                          top: `${quality.palmBox.y0 * 100}%`,
                          width: `${(quality.palmBox.x1 - quality.palmBox.x0) * 100}%`,
                          height: `${(quality.palmBox.y1 - quality.palmBox.y0) * 100}%`,
                        }}
                      />
                    )}

                    {/* AR silhouette reticle */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <PalmOutlineGuide
                        hand={activeHand}
                        ready={Boolean(quality?.readyForAutoCapture)}
                        locked={countdownProgress > 15}
                      />
                    </div>

                    {/* Smart HUD Bottom Overlay */}
                    <div className="absolute inset-x-3 bottom-3 flex flex-col gap-2.5 rounded-xl border border-slate-700/80 bg-[#060913]/88 p-3 backdrop-blur-md">
                      {/* 4 live readiness pills */}
                      <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                        {[
                          {
                            label: isVi ? 'Ánh sáng' : 'Light',
                            ok: quality?.lightStatus === 'ok',
                          },
                          {
                            label: isVi ? 'Độ nét' : 'Focus',
                            ok: quality?.sharpStatus === 'ok',
                          },
                          {
                            label: isVi ? 'Cân khung' : 'Frame',
                            ok: quality?.framingStatus === 'ok',
                          },
                          {
                            label: isVi ? 'Ổn định' : 'Steady',
                            ok: quality?.steadyStatus === 'ok',
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 font-medium transition-colors ${
                              item.ok
                                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                                : 'border-slate-700/80 bg-slate-900/70 text-slate-400'
                            }`}
                          >
                            {item.ok && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                            <span className="truncate">{item.label}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p
                            className={`truncate text-xs font-medium ${
                              quality?.readyForAutoCapture ? 'text-emerald-300' : 'text-[#E5C76B]'
                            }`}
                          >
                            {isVi
                              ? quality?.guidanceVi || 'Đang căn khung lòng bàn tay…'
                              : quality?.guidanceEn || 'Aligning palm frame…'}
                          </p>
                          <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {isVi ? 'Điểm' : 'Score'} {quality?.overallScore ?? '—'}/100 · {isVi ? 'Nét' : 'Sharp'}{' '}
                            {quality?.sharpness ?? '—'} · {isVi ? 'Chỉ' : 'Crease'} {quality?.creaseDensity ?? '—'} ·{' '}
                            {isVi ? 'Vững' : 'Steady'} {quality?.stabilityScore ?? '—'}
                          </p>
                        </div>

                        {/* Circular SVG Countdown Shutter Button */}
                        <button
                          type="button"
                          disabled={bursting}
                          onClick={() => void captureBestFrame(activeHand, true)}
                          aria-label={isVi ? 'Chụp ảnh lòng bàn tay nét nhất' : 'Capture sharpest palm frame'}
                          className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0A1020] transition hover:scale-105 active:scale-95 disabled:opacity-60 cursor-pointer"
                        >
                          <svg className="absolute inset-0 h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                            <circle
                              cx="28"
                              cy="28"
                              r="24"
                              fill="none"
                              stroke="rgba(212,175,55,0.28)"
                              strokeWidth="3.5"
                            />
                            <circle
                              cx="28"
                              cy="28"
                              r="24"
                              fill="none"
                              stroke={countdownProgress > 0 ? '#34D399' : '#D4AF37'}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeDasharray={150.8}
                              strokeDashoffset={150.8 - (150.8 * countdownProgress) / 100}
                              className="transition-all duration-150"
                            />
                          </svg>
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D4AF37] text-[#060913]">
                            {bursting ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Camera className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Mini captured thumbnails strip directly beneath live scanner */}
              {capturedHands.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#060913]/60 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    {PALM_HAND_SPECS.map((spec) => {
                      const p = photos[spec.id];
                      if (!p) return null;
                      return (
                        <div key={spec.id} className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-[#0A1020] p-1 pr-2.5">
                          <img
                            src={p.dataUrl}
                            alt={isVi ? spec.labelVi : spec.labelEn}
                            className="h-10 w-10 rounded-md object-cover"
                          />
                          <div className="text-[10px]">
                            <p className="font-semibold text-emerald-300">{isVi ? spec.shortVi : spec.shortEn}</p>
                            <p className="font-mono text-slate-400 tabular-nums">{p.quality.overallScore}/100</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPhotos((prev) => {
                                const next = { ...prev };
                                delete next[spec.id];
                                return next;
                              });
                              setActiveHand(spec.id);
                            }}
                            className="ml-0.5 text-slate-500 hover:text-rose-300 cursor-pointer"
                            aria-label={isVi ? `Chụp lại ${spec.labelVi}` : `Retake ${spec.labelEn}`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {capturedHands.length === 2 && consent && !analyzing && (
                    <button
                      type="button"
                      onClick={() => void handleAnalyze()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 text-xs font-semibold text-[#060913] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVi ? 'Phân tích ngay' : 'Analyze now'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Upload Dropzone Cards */
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {PALM_HAND_SPECS.map((spec) => {
                const photo = photos[spec.id];
                const isDominant = dominantHand === spec.id;
                return (
                  <div
                    key={spec.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      photo
                        ? 'border-emerald-500/40 bg-[#0A1020]'
                        : 'border-slate-800/80 bg-[#0A1020] hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#F5F2EA]">
                          {isVi ? spec.labelVi : spec.labelEn}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {isDominant
                            ? isVi
                              ? 'Tay thuận · Hậu thiên (thực hành)'
                              : 'Dominant · Acquired'
                            : isVi
                            ? 'Tay không thuận · Bẩm sinh'
                            : 'Non-dominant · Innate'}
                        </p>
                      </div>
                      {photo && (
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => {
                              const next = { ...prev };
                              delete next[spec.id];
                              return next;
                            })
                          }
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300 cursor-pointer"
                          aria-label={isVi ? `Xóa ảnh ${spec.labelVi}` : `Remove ${spec.labelEn}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {photo ? (
                      <div className="mt-3 space-y-2">
                        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-800 bg-[#040710]">
                          <img
                            src={photo.dataUrl}
                            alt={isVi ? spec.labelVi : spec.labelEn}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>
                            {photo.width}×{photo.height} · {formatBytes(photo.byteSize)}
                          </span>
                          <span className={photo.quality.overallScore >= 60 ? 'text-emerald-300' : 'text-[#E5C76B]'}>
                            {photo.quality.overallScore}/100
                          </span>
                        </div>
                      </div>
                    ) : (
                      <label className="mt-3 flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-[#060913]/60 px-4 text-center transition hover:border-[#D4AF37]/60 cursor-pointer">
                        <ImagePlus className="h-7 w-7 text-[#D4AF37]/80" aria-hidden="true" />
                        <span className="text-xs font-medium text-slate-200">
                          {isVi ? 'Chọn hoặc thả ảnh lòng bàn tay' : 'Select or drop palm photo'}
                        </span>
                        <span className="text-[11px] text-slate-500">JPEG · PNG · WebP</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          data-hand-input={spec.id}
                          className="sr-only"
                          onChange={(e) => {
                            void handleFileUpload(spec.id, e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Checklist */}
          <ul className="space-y-2 rounded-2xl border border-slate-800/70 bg-[#0A1020]/70 p-4 text-xs text-slate-300">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
              <span>
                {isVi
                  ? 'Mở phẳng lòng bàn tay, khép hờ tự nhiên dưới ánh sáng nghiêng dịu (tránh đèn flash trực tiếp gây lóa).'
                  : 'Keep palm flat under soft side-frontal light (avoid direct flash glare).'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
              <span>
                {isVi
                  ? 'Chụp đủ cả hai tay để đối chiếu Thiên hướng bẩm sinh và Thói quen rèn luyện hiện tại.'
                  : 'Capture both hands to compare innate tendencies with active habits.'}
              </span>
            </li>
          </ul>
        </div>

        {/* Right: Cross-check, Privacy Consent & Analyze CTA */}
        <aside className="space-y-5 lg:col-span-5">
          <div className="space-y-4 rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020] p-5">
            <div>
              <h2 className="font-display text-xl font-semibold leading-[1.2] text-[#F5F2EA]">
                {isVi ? 'Đối chiếu Chỉ tay – Mệnh lý' : 'Palm – Destiny Cross-Check'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {birthContext?.dayMasterElement || birthContext?.tuViMenhStars || birthContext?.lifePath ? (
                  isVi ? (
                    <>
                      Đã liên kết hồ sơ: Nhật chủ <strong className="text-[#E5C76B]">{birthContext.dayMasterElement || '—'}</strong>
                      {birthContext.lifePath ? ` · Đường đời ${birthContext.lifePath}` : ''}.
                    </>
                  ) : (
                    <>
                      Linked chart: Day Master <strong className="text-[#E5C76B]">{birthContext.dayMasterElement || '—'}</strong>
                      {birthContext.lifePath ? ` · Life Path ${birthContext.lifePath}` : ''}.
                    </>
                  )
                ) : isVi ? (
                  <>
                    Chưa nhập ngày sinh — vẫn xem được Chỉ tay học đầy đủ.{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('birth-input')}
                      className="text-[#E5C76B] underline underline-offset-4 cursor-pointer"
                    >
                      Nhập ngày sinh
                    </button>
                  </>
                ) : (
                  <>
                    No birth date entered yet — palmistry works standalone.{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('birth-input')}
                      className="text-[#E5C76B] underline underline-offset-4 cursor-pointer"
                    >
                      Add birth data
                    </button>
                  </>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800/80 bg-[#060913]/70 p-3.5 text-xs leading-relaxed text-slate-300">
              {engineMode === 'local' ? (
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>
                    {isVi
                      ? 'Chế độ Hình học Cục bộ (0 API Key): Ảnh bàn tay xử lý 100% trong trình duyệt của bạn, KHÔNG tải lên máy chủ hay bất kỳ cơ sở dữ liệu nào.'
                      : 'On-Device Mode (0 API Key): Hand images are processed 100% inside your browser and never leave your device.'}
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                  <span>
                    {isVi
                      ? 'Chế độ Gemini AI Live: Ảnh đã xóa EXIF chỉ gửi tạm để phân tích trong phiên (store: false), không lưu trữ sinh trắc học.'
                      : 'Gemini AI Live: EXIF-stripped image sent statelessly (store: false) with zero biometric retention.'}
                  </span>
                </div>
              )}
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#060913]/50 p-3.5 text-xs leading-relaxed text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-[#D4AF37]"
              />
              <span>
                {engineMode === 'local'
                  ? isVi
                    ? 'Tôi đồng ý phân tích ảnh bàn tay trực tiếp trên thiết bị (dữ liệu sinh trắc học không rời khỏi máy). Tôi hiểu đây là nội dung tham khảo văn hóa.'
                    : 'I consent to on-device palm image analysis (zero upload). I understand this is cultural self-reflection only.'
                  : isVi
                  ? 'Tôi đồng ý gửi ảnh đã nén (đã xóa EXIF) để phân tích tạm thời trong phiên. Ảnh không được lưu trữ trên máy chủ hay cơ sở dữ liệu.'
                  : 'I consent to sending the compressed EXIF-stripped image for stateless analysis with zero storage.'}
              </span>
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/35 p-3.5 text-xs text-rose-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={analyzing}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-60 cursor-pointer"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{isVi ? 'Đang phân tích…' : 'Analyzing…'}</span>
                </>
              ) : (
                <>
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isVi
                      ? `Phân tích Chỉ tay (${capturedHands.length}/2 tay)`
                      : `Analyze Palm (${capturedHands.length}/2)`}
                  </span>
                </>
              )}
            </button>

            {analyzing && progressStage && (
              <div className="space-y-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 p-3 text-xs">
                <div className="flex items-center justify-between text-[#E5C76B]">
                  <span>{stageLabel(progressStage)}</span>
                  <span className="font-mono tabular-nums">{(elapsedMs / 1000).toFixed(1)}s</span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-[#D4AF37] transition-all duration-300"
                    style={{
                      width:
                        progressStage === 'validating'
                          ? '25%'
                          : progressStage === 'scanning_features'
                          ? '52%'
                          : progressStage === 'mapping_palaces'
                          ? '78%'
                          : '94%',
                    }}
                  />
                </div>
              </div>
            )}

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400/80" aria-hidden="true" />
              <span>{isVi ? 'Tuân thủ Nghị định 13/2023 & Nghị định 147/2024' : 'Vietnam Decree 13/2023 & 147/2024 Compliant'}</span>
            </p>
          </div>
        </aside>
      </section>

      {/* Results Studio */}
      {analysis && (
        <section ref={resultsRef} className="space-y-6 border-t border-[#D4AF37]/25 pt-8">
          {fallbackNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 p-3.5 text-xs text-[#F5F2EA]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
              <span>{fallbackNotice}</span>
            </div>
          )}

          {/* Executive Metrics Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0A1020] p-5">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-slate-400">{isVi ? 'Động cơ' : 'Engine'}</p>
                <p className="font-mono text-xs font-semibold text-[#E5C76B]">
                  {analysis.modelVersion === LOCAL_PALM_MODEL ? 'ODF_LOCAL_V1' : analysis.modelVersion}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">{isVi ? 'Đường chỉ rõ' : 'Lines Clear'}</p>
                <p className="font-mono text-sm font-semibold text-[#F5F2EA] tabular-nums">
                  {observedLinesCount}/4
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">{isVi ? 'Gò rõ nét' : 'Mounts Clear'}</p>
                <p className="font-mono text-sm font-semibold text-[#F5F2EA] tabular-nums">
                  {observedMountsCount}/{analysis.mounts.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">{isVi ? 'Thời gian' : 'Time'}</p>
                <p className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
                  {analysis.processingMs ? `${(analysis.processingMs / 1000).toFixed(2)}s` : '—'}
                </p>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060913] px-3 text-slate-200 hover:border-[#D4AF37]/50 cursor-pointer"
              >
                {copiedSummary ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedSummary ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060913] px-3 text-slate-200 hover:border-[#D4AF37]/50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'In / PDF' : 'Print'}</span>
              </button>
              {analysis.handDetected && (
                <a
                  href="#palm-gratitude-card"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-[#E5C76B] hover:border-[#D4AF37]/60"
                >
                  <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Tri ân' : 'Support'}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setAnalysis(null);
                  setFallbackNotice(null);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-800 px-3 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Quét lại' : 'Reset'}</span>
              </button>
            </div>
          </div>

          {/* Interactive Palm Overlay + Hand Archetype */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {previewPhoto && (
              <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#0A1020] p-4 lg:col-span-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F5F2EA]">
                    {previewHand === 'right' ? (isVi ? 'Bàn tay Phải' : 'Right Palm') : isVi ? 'Bàn tay Trái' : 'Left Palm'}
                  </span>
                  {analysis.overlayPaths && (
                    <button
                      type="button"
                      onClick={() => setShowOverlay((v) => !v)}
                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 text-[11px] text-[#E5C76B] cursor-pointer"
                    >
                      {showOverlay ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      <span>{showOverlay ? (isVi ? 'Ẩn đường dẫn' : 'Hide lines') : isVi ? 'Hiện đường dẫn' : 'Show lines'}</span>
                    </button>
                  )}
                </div>

                <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#040710]">
                  <img
                    src={previewPhoto.dataUrl}
                    alt={isVi ? 'Ảnh lòng bàn tay đã phân tích' : 'Analyzed palm image'}
                    className="block h-auto w-full object-contain"
                  />
                  {showOverlay && analysis.overlayPaths && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-label={isVi ? 'Đường chỉ dẫn SVG tương tác' : 'Interactive SVG palm lines'}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      {(['life', 'head', 'heart', 'fate'] as const).map((lineId) => {
                        const active = !selectedLineId || selectedLineId === lineId;
                        return (
                          <path
                            key={lineId}
                            d={analysis.overlayPaths![lineId]}
                            fill="none"
                            stroke={LINE_COLORS[lineId].stroke}
                            strokeWidth={selectedLineId === lineId ? 2.2 : 1.3}
                            strokeLinecap="round"
                            opacity={active ? 0.92 : 0.22}
                            strokeDasharray={lineId === 'fate' ? '3 2' : undefined}
                          />
                        );
                      })}
                    </svg>
                  )}
                </div>

                {analysis.overlayPaths && (
                  <div className="flex flex-wrap gap-1.5">
                    {(['life', 'head', 'heart', 'fate'] as const).map((lineId) => {
                      const active = selectedLineId === lineId;
                      return (
                        <button
                          key={lineId}
                          type="button"
                          onClick={() => setSelectedLineId(active ? null : lineId)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                            active
                              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5F2EA]'
                              : 'border-slate-700/80 bg-[#060913] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: LINE_COLORS[lineId].stroke }}
                          />
                          <span>{isVi ? LINE_COLORS[lineId].labelVi : LINE_COLORS[lineId].labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className={`space-y-4 ${previewPhoto ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#E5C76B]">
                    {isVi ? 'Ngũ Hành Hình Thái Bàn Tay' : 'Hand Element Archetype'}
                  </span>
                  <span className={`text-[11px] ${EPISTEMIC_META.SYMBOLIC.textClass}`}>
                    {isVi ? EPISTEMIC_META.SYMBOLIC.vi : EPISTEMIC_META.SYMBOLIC.en}
                  </span>
                </div>
                <h2 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA]">
                  {analysis.handArchetype.palmShape}
                </h2>
                <p className="text-xs text-slate-400">
                  {analysis.handArchetype.element} · {analysis.handArchetype.westernArchetype}
                </p>
                <p className="text-xs leading-relaxed text-slate-300">
                  <strong className="text-slate-100">{isVi ? 'Quan sát khách quan: ' : 'Observation: '}</strong>
                  {analysis.handArchetype.visualEvidence}
                </p>
                <p className="text-sm leading-relaxed text-slate-200">
                  {analysis.handArchetype.classicalInterpretation}
                </p>
                <p className="border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
                  {analysis.imageQualitySummary}
                </p>
              </div>

              {/* Dual hand + Destiny cross-check */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-[#0A1020] p-4 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#E5C76B]">
                    {isVi ? 'Đối chiếu Song thủ (Trái – Phải)' : 'Dual-Hand Synthesis'}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {analysis.dualHandSynthesis.innateVsAcquired}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-[#0A1020] p-4 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#E5C76B]">
                    {analysis.palmDestinyCrossCheck.alignmentLabel}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {analysis.palmDestinyCrossCheck.synthesis}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Major Lines */}
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA]">
              {isVi ? '4 Đường Chỉ Tay Chính' : 'Four Major Palm Lines'}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {analysis.majorLines.map((line) => {
                const st = statusMeta(line.status, isVi);
                const selected = selectedLineId === line.id;
                return (
                  <article
                    key={line.id}
                    onClick={() => setSelectedLineId(selected ? null : line.id)}
                    className={`rounded-2xl border p-5 transition cursor-pointer ${
                      selected
                        ? 'border-[#D4AF37] bg-[#D4AF37]/8'
                        : 'border-slate-800 bg-[#0A1020] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: LINE_COLORS[line.id].stroke }}
                          />
                          <h3 className="font-display text-lg font-semibold leading-[1.2] text-[#F5F2EA]">
                            {line.name}
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-400">{line.classicalName}</p>
                      </div>
                      <span className={`text-[11px] font-medium ${st.colorClass}`}>{st.label}</span>
                    </div>

                    <div className="mt-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{isVi ? 'Độ rõ nếp gấp quan sát được' : 'Observed ridge clarity'}</span>
                        <span className="font-mono tabular-nums text-slate-200">{line.clarityScore}/100</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${line.clarityScore}%`,
                            backgroundColor: LINE_COLORS[line.id].stroke,
                          }}
                        />
                      </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-300">
                      <strong className="text-slate-100">{isVi ? 'Quan sát: ' : 'Visual: '}</strong>
                      {line.visualObservation}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{line.symbolicMeaning}</p>
                    <p className="mt-2.5 border-t border-slate-800/70 pt-2 text-[11px] italic text-[#E5C76B]">
                      {line.reflectionPrompt}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>

          {/* 8 Classical Mounts */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA]">
                {isVi ? '8 Gò Kinh Điển Trên Lòng Bàn Tay' : 'Eight Classical Mounts'}
              </h2>
              <div className="inline-flex rounded-lg border border-slate-800 bg-[#0A1020] p-1 text-[11px]">
                {(['ALL', 'OBSERVED', 'PARTIAL'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMountFilter(f)}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      mountFilter === f ? 'bg-[#D4AF37] font-semibold text-[#060913]' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f === 'ALL' ? (isVi ? 'Tất cả' : 'All') : f === 'OBSERVED' ? (isVi ? 'Rõ' : 'Clear') : isVi ? 'Một phần' : 'Partial'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {filteredMounts.map((m) => {
                const st = statusMeta(m.status, isVi);
                return (
                  <div key={m.mount} className="rounded-xl border border-slate-800/80 bg-[#0A1020] p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-1">
                      <h3 className="text-sm font-semibold text-[#F5F2EA]">{m.mount}</h3>
                      <span className={`text-[10px] shrink-0 ${st.colorClass}`}>{st.label}</span>
                    </div>
                    <p className="text-[11px] text-[#E5C76B]">{m.planetOrElement}</p>
                    <p className="text-[11px] text-slate-500">{m.location}</p>
                    <p className="text-xs leading-relaxed text-slate-300">{m.symbolicReading}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Strengths, Suggestions & Honesty */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {analysis.keyStrengths.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-[#0A1020] p-5 space-y-2">
                <h3 className="text-sm font-semibold text-emerald-300">{isVi ? 'Điểm sáng nổi bật' : 'Key Strengths'}</h3>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                  {analysis.keyStrengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-2xl border border-slate-800 bg-[#0A1020] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[#E5C76B]">{isVi ? 'Gợi ý chiêm nghiệm' : 'Reflection Guide'}</h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                {analysis.growthSuggestions.map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0A1020] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-200">{isVi ? 'Minh bạch & Giới hạn' : 'Honesty & Limits'}</h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                {analysis.limitationsAndHonesty.map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Subtle Voluntary Gratitude Support Card — STRICTLY only when a palm was detected */}
          {analysis.handDetected && (
            <PhysiognomyGratitudeCard
              id="palm-gratitude-card"
              lang={lang}
              onOpenFullModal={onOpenSupport}
              memo="UNG HO CHI TAY AI"
              headingVi="Gieo duyên đồng hành duy trì công cụ chỉ tay mở"
              headingEn="Help keep AI Palmistry open & ad-free"
              bodyVi="Thiên Mệnh AI giữ tính năng Phân tích Chỉ tay hoàn toàn miễn phí, không quảng cáo, không khóa kết quả và không lưu ảnh sinh trắc học của bạn. Nếu bài phân tích mang lại góc nhìn tự chiêm nghiệm hữu ích, bạn có thể gửi chút tri ân tùy tâm để duy trì nền tảng."
              bodyEn="We keep AI Palmistry completely free, ad-free, and strictly zero-retention. If this reflection was helpful, any voluntary support helps sustain open research and server maintenance."
              ariaLabelVi="Đồng hành duy trì Chỉ tay học AI"
              ariaLabelEn="Voluntary support for AI Palmistry"
            />
          )}

          {/* Legal & Ethical Notice */}
          <footer className="rounded-2xl border border-slate-800/80 bg-[#060913] p-4 text-xs leading-relaxed text-slate-400">
            <strong className="text-slate-200">
              {isVi ? 'Cam kết Pháp lý & Đạo đức: ' : 'Legal & Ethical Notice: '}
            </strong>
            {analysis.ethicsNote}
          </footer>
        </section>
      )}
    </div>
  );
}
