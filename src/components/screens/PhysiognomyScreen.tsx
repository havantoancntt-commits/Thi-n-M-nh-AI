import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Heart,
  ImagePlus,
  Loader2,
  Printer,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Trash2,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NumerologyReport } from '../../lib/calculations/numerology';
import type {
  BirthProfile,
  Language,
  PhysiognomyAnalysis,
  PhysiognomyRegionStatus,
  ScreenId,
} from '../../lib/types';
import {
  ANGLE_SPECS,
  analyzeFramePixels,
  computeTamDinhRatios,
  encodeCompressedPortrait,
  getNextMissingAngle,
  isAllowedImageMime,
  type CaptureAngleId,
  type CapturedAnglePhoto,
  type FaceBoundsNormalized,
  type FrameQualityReport,
} from '../../lib/vision/faceGuide';
import {
  LOCAL_PHYSIOGNOMY_MODEL,
  runLocalPhysiognomyAnalysis,
} from '../../lib/vision/localPhysiognomyEngine';
import { EPISTEMIC_META } from '../../lib/i18n';
import { PhysiognomyGratitudeCard } from '../ui/PhysiognomyGratitudeCard';

interface NativeFaceDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

function getNativeFaceDetector(): NativeFaceDetector | null {
  try {
    const win = window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetector;
    };
    if (typeof win.FaceDetector === 'function') {
      return new win.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    }
  } catch {
    return null;
  }
  return null;
}

function statusMeta(status: PhysiognomyRegionStatus, isVi: boolean): { label: string; colorClass: string } {
  if (status === 'OBSERVED') {
    return {
      label: isVi ? 'Quan sát rõ' : 'Observed',
      colorClass: 'text-emerald-300',
    };
  }
  if (status === 'PARTIAL') {
    return {
      label: isVi ? 'Quan sát một phần' : 'Partial',
      colorClass: 'text-[#E5C76B]',
    };
  }
  return {
    label: isVi ? 'Bị che / Chưa rõ' : 'Unobservable',
    colorClass: 'text-slate-400',
  };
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

export function PhysiognomyScreen({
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

  const [inputMode, setInputMode] = useState<'camera' | 'upload'>('camera');
  const [activeAngle, setActiveAngle] = useState<CaptureAngleId>('front');
  const [photos, setPhotos] = useState<Partial<Record<CaptureAngleId, CapturedAnglePhoto>>>({});

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<NativeFaceDetector | null>(null);
  const stableSinceRef = useRef<number | null>(null);
  const busyDetectRef = useRef<boolean>(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [autoCapture, setAutoCapture] = useState(true);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [countdownProgress, setCountdownProgress] = useState(0);
  const [liveQuality, setLiveQuality] = useState<FrameQualityReport | null>(null);
  const [detectorMode, setDetectorMode] = useState<'native' | 'canvas'>('canvas');
  const [flashActive, setFlashActive] = useState(false);

  // Upload state
  const [dragOverAngle, setDragOverAngle] = useState<CaptureAngleId | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Analysis & consent state
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [streamStage, setStreamStage] = useState<'validating' | 'scanning_features' | 'mapping_palaces' | 'cross_checking'>('validating');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [streamChars, setStreamChars] = useState(0);
  const [copiedReport, setCopiedReport] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PhysiognomyAnalysis | null>(null);
  const [visionStatus, setVisionStatus] = useState<'unknown' | 'ready' | 'unavailable'>('unknown');
  const [engineMode, setEngineMode] = useState<'cloud' | 'local'>('cloud');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const checkVisionStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { geminiConfigured?: boolean } | null;
      if (data && typeof data.geminiConfigured === 'boolean') {
        if (data.geminiConfigured) {
          setVisionStatus('ready');
          setAnalysisError((prev) =>
            prev && /tạm thời chưa sẵn sàng|temporarily unavailable/i.test(prev) ? null : prev
          );
        } else {
          setVisionStatus('unavailable');
          // Seamlessly default to zero-key on-device geometry mode instead of showing a dead-end error
          setEngineMode('local');
        }
      }
    } catch {
      // Ignore transient network errors; handle on submit
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void checkVisionStatus();
  }, [checkVisionStatus]);

  // Results interactive controls
  const [showOverlay, setShowOverlay] = useState(true);
  const [hairlineY, setHairlineY] = useState(18); // %
  const [browY, setBrowY] = useState(40); // %
  const [noseTipY, setNoseTipY] = useState(64); // %
  const [chinY, setChinY] = useState(86); // %
  const [palaceFilter, setPalaceFilter] = useState<'all' | 'OBSERVED' | 'MISSING'>('all');

  const activeSpec = useMemo(
    () => ANGLE_SPECS.find((s) => s.id === activeAngle) ?? ANGLE_SPECS[0],
    [activeAngle]
  );

  const capturedCount = useMemo(
    () => Object.values(photos).filter(Boolean).length,
    [photos]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    stableSinceRef.current = null;
    setCountdownSec(null);
    setCountdownProgress(0);
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  // Ensure camera releases on unmount or when switching to upload mode
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (inputMode !== 'camera') {
      stopCamera();
    }
  }, [inputMode, stopCamera]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      setCameraError(null);
      setCameraStarting(true);
      stopCamera();

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraStarting(false);
        setCameraError(
          isVi
            ? 'Trình duyệt hoặc thiết bị hiện tại không hỗ trợ truy cập Camera trực tiếp. Vui lòng chuyển sang chế độ Tải ảnh lên.'
            : 'Camera access is not supported in this browser. Please switch to Upload Photo mode.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const nativeDet = getNativeFaceDetector();
        detectorRef.current = nativeDet;
        setDetectorMode(nativeDet ? 'native' : 'canvas');
        setCameraActive(true);
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            isVi
              ? 'Quyền Camera chưa được cấp. Hãy cho phép quyền máy ảnh trên thanh địa chỉ trình duyệt hoặc chuyển sang Tải ảnh lên.'
              : 'Camera permission was denied. Allow camera access in your browser bar or switch to Upload mode.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            isVi
              ? 'Không tìm thấy thiết bị Camera. Bạn có thể tải ảnh chân dung trực tiếp từ thư viện.'
              : 'No camera device found. Please upload portrait photos from your device.'
          );
        } else {
          setCameraError(
            isVi
              ? 'Không thể khởi động Camera lúc này. Vui lòng thử lại hoặc sử dụng chế độ Tải ảnh lên.'
              : 'Unable to start the camera right now. Please try again or use Upload mode.'
          );
        }
      } finally {
        setCameraStarting(false);
      }
    },
    [facingMode, isVi, stopCamera]
  );

  const captureCurrentAngle = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    let nativeBox: FaceBoundsNormalized | null = null;
    if (detectorRef.current) {
      try {
        const faces = await detectorRef.current.detect(video);
        if (faces[0]?.boundingBox) {
          const b = faces[0].boundingBox;
          nativeBox = {
            x: (b.x + b.width / 2) / video.videoWidth,
            y: (b.y + b.height / 2) / video.videoHeight,
            width: b.width / video.videoWidth,
            height: b.height / video.videoHeight,
            source: 'native',
          };
        }
      } catch {
        nativeBox = null;
      }
    }

    try {
      setFlashActive(true);
      window.setTimeout(() => setFlashActive(false), 180);

      const shot = encodeCompressedPortrait(video, activeAngle, {
        mirror: facingMode === 'user',
        maxEdge: 768,
        jpegQuality: 0.78,
        sourceType: 'camera',
        nativeFaceBox: nativeBox,
      });

      const nextPhotos = { ...photos, [activeAngle]: shot };
      setPhotos(nextPhotos);
      setAnalysisError(null);
      stableSinceRef.current = null;
      setCountdownSec(null);
      setCountdownProgress(0);

      // Smart progression to next uncaptured angle
      const nextAngle = getNextMissingAngle(nextPhotos, activeAngle);
      if (nextAngle) {
        setActiveAngle(nextAngle);
      } else {
        // All 3 angles captured — release camera to save battery/privacy
        stopCamera();
      }
    } catch {
      setCameraError(
        isVi
          ? 'Không thể chụp khung hình này. Vui lòng thử lại.'
          : 'Could not capture this frame. Please try again.'
      );
    }
  }, [activeAngle, facingMode, isVi, photos, stopCamera]);

  // Real-time on-device analysis + smart auto-shutter countdown loop
  useEffect(() => {
    if (!cameraActive || inputMode !== 'camera') return;

    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight || busyDetectRef.current) return;

      busyDetectRef.current = true;
      try {
        let nativeBox: FaceBoundsNormalized | null = null;
        if (detectorRef.current) {
          try {
            const faces = await detectorRef.current.detect(video);
            if (faces[0]?.boundingBox) {
              const b = faces[0].boundingBox;
              nativeBox = {
                x: (b.x + b.width / 2) / video.videoWidth,
                y: (b.y + b.height / 2) / video.videoHeight,
                width: b.width / video.videoWidth,
                height: b.height / video.videoHeight,
                source: 'native',
              };
            }
          } catch {
            detectorRef.current = null;
            setDetectorMode('canvas');
          }
        }

        if (!probeCanvasRef.current) {
          probeCanvasRef.current = document.createElement('canvas');
        }
        const probe = probeCanvasRef.current;
        const pW = 144;
        const pH = Math.max(96, Math.round((video.videoHeight / video.videoWidth) * pW));
        probe.width = pW;
        probe.height = pH;
        const ctx = probe.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        if (facingMode === 'user') {
          ctx.translate(pW, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, pW, pH);
        const imgData = ctx.getImageData(0, 0, pW, pH);
        const report = analyzeFramePixels(imgData.data, pW, pH, activeAngle, nativeBox);
        setLiveQuality(report);

        // Auto-capture countdown when current angle isn't already captured
        const needsShot = !photos[activeAngle];
        if (autoCapture && needsShot && report.readyForAutoCapture) {
          const now = Date.now();
          if (stableSinceRef.current === null) {
            stableSinceRef.current = now;
          }
          const elapsed = now - stableSinceRef.current;
          const holdMs = 1500; // crisp 1.5s hold for snappy 3-angle capture
          const progress = Math.min(1, elapsed / holdMs);
          setCountdownProgress(progress);
          const sec = Math.max(1, Math.ceil((holdMs - elapsed) / 500));
          setCountdownSec(sec);
          if (elapsed >= holdMs) {
            stableSinceRef.current = null;
            setCountdownSec(null);
            setCountdownProgress(0);
            void captureCurrentAngle();
          }
        } else {
          stableSinceRef.current = null;
          setCountdownSec(null);
          setCountdownProgress(0);
        }
      } finally {
        busyDetectRef.current = false;
      }
    }, 120);

    return () => window.clearInterval(timer);
  }, [activeAngle, autoCapture, cameraActive, captureCurrentAngle, facingMode, inputMode, photos]);

  const handleUploadFile = async (angle: CaptureAngleId, file: File | null | undefined) => {
    setUploadError(null);
    if (!file) return;
    if (!isAllowedImageMime(file.type)) {
      setUploadError(
        isVi
          ? 'Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.'
          : 'Only JPG, PNG, or WebP images are supported.'
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError(
        isVi ? 'Dung lượng tệp gốc tối đa 15MB.' : 'Maximum source file size is 15MB.'
      );
      return;
    }

    try {
      const img = await loadImageFromFile(file);
      const encoded = encodeCompressedPortrait(img, angle, {
        maxEdge: 768,
        jpegQuality: 0.78,
        sourceType: 'upload',
      });
      setPhotos((prev) => ({ ...prev, [angle]: encoded }));
      setAnalysisError(null);
      const next = getNextMissingAngle({ ...photos, [angle]: encoded }, angle);
      if (next) setActiveAngle(next);
    } catch {
      setUploadError(
        isVi
          ? 'Không thể đọc tệp ảnh này. Vui lòng chọn một ảnh chân dung khác.'
          : 'Could not decode this image file. Please select another portrait.'
      );
    }
  };

  const handleRemoveAngle = (angle: CaptureAngleId) => {
    setPhotos((prev) => {
      const copy = { ...prev };
      delete copy[angle];
      return copy;
    });
    setActiveAngle(angle);
  };

  const handleClearAll = () => {
    stopCamera();
    setPhotos({});
    setAnalysis(null);
    setFallbackNotice(null);
    setAnalysisError(null);
    setUploadError(null);
    setActiveAngle('front');
    setPalaceFilter('all');
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const handleAnalyze = async () => {
    setAnalysisError(null);
    const orderedAngles: CaptureAngleId[] = ['front', 'left45', 'right45'];
    const payloadImages = orderedAngles
      .map((a) => photos[a])
      .filter((p): p is CapturedAnglePhoto => Boolean(p))
      .map((p) => ({
        angle: p.angle,
        mimeType: p.mimeType,
        dataBase64: p.dataUrl,
      }));

    if (!payloadImages.length) {
      setAnalysisError(
        isVi
          ? 'Vui lòng chụp hoặc tải lên ít nhất 1 ảnh chính diện trước khi phân tích.'
          : 'Please capture or upload at least one frontal photo before analyzing.'
      );
      return;
    }

    if (!consentAccepted) {
      setAnalysisError(
        isVi
          ? 'Vui lòng tích chọn đồng ý xử lý ảnh tạm thời (không lưu trữ) để tiếp tục.'
          : 'Please confirm temporary image processing consent (zero retention) to proceed.'
      );
      return;
    }

    const elementEntries = batTu
      ? (Object.entries(batTu.elementDistribution) as Array<[string, number]>).sort((a, b) => a[1] - b[1])
      : [];
    const weakestElement = elementEntries[0]?.[0];
    const strongestElement = elementEntries[elementEntries.length - 1]?.[0];

    const birthContext =
      batTu || tuVi || numerology
        ? {
            dayMasterElement: batTu?.dayMaster.element,
            weakestElement,
            strongestElement,
            tuViMenhStars: tuVi?.palaces
              ?.find((p) => p.isMenh)
              ?.stars?.filter((s) => s.group === 'Chính tinh')
              .map((s) => s.name)
              .join(', '),
            lifePath: numerology?.lifePath,
          }
        : undefined;

    stopCamera();
    setFallbackNotice(null);
    setAnalyzing(true);
    setStreamStage('validating');
    setStreamChars(0);
    setElapsedMs(0);
    const localStart = performance.now();
    const tickTimer = window.setInterval(() => {
      setElapsedMs(Math.round(performance.now() - localStart));
    }, 100);

    const executeLocalEngine = async (reasonNote?: string) => {
      const localRes = await runLocalPhysiognomyAnalysis({
        language: lang,
        photos,
        birthContext,
        onProgress: (stage) => setStreamStage(stage),
      });
      // Snap interactive Tam Đình overlay directly to real detected face geometry
      setHairlineY(localRes.suggestedOverlay.hairlineY);
      setBrowY(localRes.suggestedOverlay.browY);
      setNoseTipY(localRes.suggestedOverlay.noseTipY);
      setChinY(localRes.suggestedOverlay.chinY);
      if (reasonNote) {
        setFallbackNotice(reasonNote);
      }
      setAnalysis(localRes.analysis);
    };

    try {
      // Zero-key on-device mode (default on Vercel when no GEMINI_API_KEY is configured, or user-selected)
      if (engineMode === 'local') {
        await executeLocalEngine();
        return;
      }

      const res = await fetch('/api/physiognomy/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          language: lang,
          consentAccepted: true,
          images: payloadImages,
          birthContext,
        }),
      });

      const contentType = res.headers.get('content-type') || '';

      // Live Server-Sent Events streaming path
      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let receivedAnalysis: PhysiognomyAnalysis | null = null;
        let streamErrorCode: string | null = null;
        let streamErrorMsg: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            let evtType = 'message';
            let dataLine = '';
            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) evtType = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;
            try {
              const payload = JSON.parse(dataLine);
              if (evtType === 'progress') {
                if (payload.stage) setStreamStage(payload.stage);
                if (typeof payload.charsReceived === 'number') setStreamChars(payload.charsReceived);
                if (typeof payload.elapsedMs === 'number') setElapsedMs(payload.elapsedMs);
              } else if (evtType === 'result' && payload.analysis) {
                receivedAnalysis = payload.analysis as PhysiognomyAnalysis;
              } else if (evtType === 'error') {
                streamErrorCode = payload.error || null;
                streamErrorMsg = payload.message || null;
              }
            } catch {
              // ignore partial/malformed SSE chunk
            }
          }
        }

        if (streamErrorCode === 'GEMINI_NOT_CONFIGURED' || streamErrorCode === 'UPSTREAM_AUTH_ERROR') {
          setVisionStatus('unavailable');
          setEngineMode('local');
          await executeLocalEngine(
            isVi
              ? 'Đã tự động chuyển sang Động cơ Hình học Cục bộ trên thiết bị (không cần API Key).'
              : 'Switched automatically to the On-Device Geometry Engine (zero API key required).'
          );
          return;
        }
        if (streamErrorMsg) {
          setAnalysisError(streamErrorMsg);
          return;
        }
        if (!receivedAnalysis) {
          setAnalysisError(
            isVi
              ? 'Kết nối bị gián đoạn trước khi hoàn tất phân tích. Vui lòng thử lại.'
              : 'Stream ended before analysis finished. Please retry.'
          );
          return;
        }
        setAnalysis(receivedAnalysis);
        return;
      }

      // Standard JSON fallback path
      const json = await res.json().catch(() => ({}));
      if (
        res.status === 503 ||
        json.error === 'GEMINI_NOT_CONFIGURED' ||
        json.error === 'UPSTREAM_AUTH_ERROR'
      ) {
        setVisionStatus('unavailable');
        setEngineMode('local');
        await executeLocalEngine(
          isVi
            ? 'Đã tự động chuyển sang Động cơ Hình học Cục bộ trên thiết bị (không cần API Key).'
            : 'Switched automatically to the On-Device Geometry Engine (zero API key required).'
        );
        return;
      }
      if (!res.ok || !json.analysis) {
        setAnalysisError(
          json.message ||
            (isVi
              ? 'Không thể hoàn tất phân tích lúc này. Vui lòng thử lại.'
              : 'Could not complete analysis right now. Please try again.')
        );
        return;
      }
      setAnalysis(json.analysis as PhysiognomyAnalysis);
    } catch {
      // Seamless local fallback on offline/unreachable backend so user always gets real on-device geometry
      try {
        await executeLocalEngine(
          isVi
            ? 'Kết nối máy chủ tạm gián đoạn — đã hoàn tất bằng Động cơ Hình học Cục bộ ngay trên thiết bị.'
            : 'Server unreachable — completed via On-Device Geometry Engine locally.'
        );
      } catch {
        setAnalysisError(
          isVi
            ? 'Không thể đọc dữ liệu ảnh lúc này. Vui lòng thử chụp hoặc tải lại ảnh khác.'
            : 'Could not read image data right now. Please retry with another photo.'
        );
      }
    } finally {
      window.clearInterval(tickTimer);
      setElapsedMs(Math.round(performance.now() - localStart));
      setAnalyzing(false);
    }
  };

  const primaryPhoto = photos.front ?? photos.left45 ?? photos.right45 ?? null;

  const tamDinhRatios = useMemo(
    () => computeTamDinhRatios(hairlineY, browY, noseTipY, chinY),
    [hairlineY, browY, noseTipY, chinY]
  );

  const observedStats = useMemo(() => {
    if (!analysis) return { palacesObserved: 0, palacesTotal: 0, organsObserved: 0, organsTotal: 0 };
    return {
      palacesObserved: analysis.twelvePalaces.filter((p) => p.status === 'OBSERVED').length,
      palacesTotal: analysis.twelvePalaces.length,
      organsObserved: analysis.nguQuan.filter((o) => o.status === 'OBSERVED').length,
      organsTotal: analysis.nguQuan.length,
    };
  }, [analysis]);

  const handleCopySummary = async () => {
    if (!analysis) return;
    const lines = [
      `THIEN MENH AI — NHAN TUONG HOC AI (${analysis.analysisId})`,
      `Ngu Hinh: ${analysis.elementArchetype.primaryElement}${analysis.elementArchetype.secondaryElement ? ` - ${analysis.elementArchetype.secondaryElement}` : ''}`,
      `Khuon mat: ${analysis.elementArchetype.faceShape}`,
      `Ty le Tam Dinh (can chinh tay): Thuong ${tamDinhRatios.upperPct}% / Trung ${tamDinhRatios.middlePct}% / Ha ${tamDinhRatios.lowerPct}%`,
      '',
      'TAM DINH:',
      ...analysis.tamDinh.map((z) => `- ${z.zone} [${z.status}]: ${z.visualObservation} -> ${z.symbolicMeaning}`),
      '',
      'NGU QUAN:',
      ...analysis.nguQuan.map((o) => `- ${o.organ} (${o.classicalName}) [${o.status}]: ${o.visualObservation}`),
      '',
      `TUONG - MENH: ${analysis.tuongMenhCrossCheck.alignmentLabel} — ${analysis.tuongMenhCrossCheck.synthesis}`,
      '',
      `Luu y: ${analysis.ethicsNote}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const filteredPalaces = useMemo(() => {
    if (!analysis) return [];
    if (palaceFilter === 'all') return analysis.twelvePalaces;
    if (palaceFilter === 'OBSERVED') {
      return analysis.twelvePalaces.filter((p) => p.status === 'OBSERVED');
    }
    return analysis.twelvePalaces.filter((p) => p.status !== 'OBSERVED');
  }, [analysis, palaceFilter]);

  const circumference = 2 * Math.PI * 26;
  const strokeDashoffset = circumference * (1 - countdownProgress);

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="space-y-3 border-b border-[#D4AF37]/20 pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className={EPISTEMIC_META.SYMBOLIC.textClass}>
            {EPISTEMIC_META.SYMBOLIC[lang]}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isVi ? 'Ma Y & Liễu Trang Thần Tướng' : 'Classical Eastern Physiognomy'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isVi ? 'Không lưu ảnh sinh trắc học' : 'Zero biometric retention'}
          </span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-[0.015em] text-[#F5F2EA] sm:text-4xl [text-wrap:balance]">
              {isVi ? 'Nhân Tướng Học AI Đa Góc' : 'Intelligent Multi-Angle Physiognomy'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {isVi
                ? 'Hướng dẫn căn khung & ánh sáng trực tiếp trên thiết bị (tự động chụp khi đủ nét), hoặc tải ảnh từ thư viện. Hệ thống chỉ mô tả đúng những đường nét quan sát rõ ràng — vùng khuất sẽ ghi nhận trung thực, tuyệt đối không suy diễn.'
                : 'On-device smart camera guidance with automatic capture when lighting and sharpness align, or upload directly from your library. Reports strictly what is clearly visible and flags occluded regions honestly.'}
            </p>
          </div>
          {(capturedCount > 0 || analysis) && (
            <button
              type="button"
              onClick={handleClearAll}
              className="flex min-h-[40px] items-center gap-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Xóa ảnh & phiên' : 'Clear session'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Mode & Zero-Key Status Strip */}
      {!analysis && (
        <div
          role="status"
          className={`no-print flex flex-col gap-3 rounded-xl border p-4 text-xs sm:flex-row sm:items-center sm:justify-between ${
            engineMode === 'local'
              ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-100'
              : 'border-[#D4AF37]/25 bg-[#0A1020] text-slate-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                engineMode === 'local' ? 'text-emerald-300' : 'text-[#E5C76B]'
              }`}
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold text-[#F5F2EA]">
                {engineMode === 'local'
                  ? isVi
                    ? 'Đang bật Phân tích Hình học Cục bộ (Không cần API Key · ~0.3s)'
                    : 'On-Device Geometry Engine Active (Zero API Key · ~0.3s)'
                  : isVi
                  ? 'Đang bật Thị giác AI Đa Góc (Gemini Live)'
                  : 'Cloud Vision AI Active (Gemini Live)'}
              </p>
              <p className="leading-relaxed text-slate-300">
                {engineMode === 'local'
                  ? isVi
                    ? 'Ảnh được đo tỷ lệ Ngũ Hình, Tam Đình, độ đối xứng & ánh sáng trực tiếp trên thiết bị — ảnh gốc không rời khỏi trình duyệt.'
                    : 'Measures real Ngũ Hình ratios, Tam Đình thirds, symmetry & lighting directly on your device — photos never leave your browser.'
                  : isVi
                  ? 'Phân tích chuyên sâu ngũ quan, sắc thái & 12 cung tạm thời trong phiên, không lưu trữ ảnh.'
                  : 'Deep stateless feature & 12-palace analysis with zero biometric retention.'}
              </p>
            </div>
          </div>
          {visionStatus === 'ready' ? (
            <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-[#060913] p-1">
              <button
                type="button"
                onClick={() => setEngineMode('cloud')}
                className={`min-h-[32px] rounded-md px-3 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  engineMode === 'cloud'
                    ? 'bg-[#D4AF37] text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                {isVi ? 'Gemini AI' : 'Gemini AI'}
              </button>
              <button
                type="button"
                onClick={() => setEngineMode('local')}
                className={`min-h-[32px] rounded-md px-3 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  engineMode === 'local'
                    ? 'bg-emerald-400 text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                {isVi ? 'Trên thiết bị' : 'On-device'}
              </button>
            </div>
          ) : visionStatus === 'unavailable' ? (
            <button
              type="button"
              onClick={() => void checkVisionStatus()}
              disabled={checkingStatus}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-emerald-300/35 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-medium text-emerald-100 transition hover:bg-emerald-400/20 disabled:opacity-50 cursor-pointer whitespace-nowrap sm:self-center"
            >
              {checkingStatus ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isVi ? 'Kiểm tra Cloud AI' : 'Check Cloud AI'}</span>
            </button>
          ) : null}
        </div>
      )}

      {/* Capture / Upload Studio */}
      {!analysis && (
        <section className="space-y-6">
          {/* Segmented Mode Control & Angle Selector */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/20 bg-[#0A1020] p-1"
              role="tablist"
              aria-label={isVi ? 'Chọn cách cung cấp ảnh' : 'Choose image input method'}
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'camera'}
                onClick={() => setInputMode('camera')}
                className={`flex min-h-[38px] items-center gap-2 rounded-md px-4 py-1.5 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  inputMode === 'camera'
                    ? 'bg-[#D4AF37] text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Camera thông minh' : 'Smart Camera'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'upload'}
                onClick={() => setInputMode('upload')}
                className={`flex min-h-[38px] items-center gap-2 rounded-md px-4 py-1.5 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  inputMode === 'upload'
                    ? 'bg-[#D4AF37] text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Tải ảnh lên' : 'Upload Photo'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
              <span>
                {isVi
                  ? `Đã thu thập: ${capturedCount}/3 góc`
                  : `Captured: ${capturedCount}/3 angles`}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isVi
                  ? 'Chỉ cần tối thiểu 1 ảnh chính diện'
                  : 'Minimum 1 frontal photo required'}
              </span>
            </div>
          </div>

          {/* 3-Angle Selector Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ANGLE_SPECS.map((spec) => {
              const shot = photos[spec.id];
              const isSelected = activeAngle === spec.id;
              return (
                <div
                  key={spec.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverAngle(spec.id);
                  }}
                  onDragLeave={() => setDragOverAngle(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverAngle(null);
                    void handleUploadFile(spec.id, e.dataTransfer.files?.[0]);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                    dragOverAngle === spec.id
                      ? 'border-[#E5C76B] bg-[#D4AF37]/15'
                      : isSelected
                      ? 'border-[#D4AF37]/70 bg-[#0A1020]'
                      : 'border-slate-700/60 bg-[#0A1020]/60 hover:border-[#D4AF37]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveAngle(spec.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-700/80 bg-[#060913]">
                      {shot ? (
                        <img
                          src={shot.dataUrl}
                          alt={isVi ? spec.labelVi : spec.labelEn}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-mono text-xs text-slate-500 tabular-nums">
                          0{spec.order}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#F5F2EA]">
                        {isVi ? spec.labelVi : spec.labelEn}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {shot
                          ? `${shot.quality.overallScore}/100 · ${formatBytes(shot.byteSize)}`
                          : spec.optional
                          ? isVi
                            ? 'Tùy chọn (tăng độ sâu)'
                            : 'Optional (adds depth)'
                          : isVi
                          ? 'Khuyên dùng đầu tiên'
                          : 'Recommended first'}
                      </p>
                    </div>
                  </button>
                  {shot ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveAngle(spec.id)}
                      aria-label={isVi ? `Xóa ảnh ${spec.labelVi}` : `Remove ${spec.labelEn}`}
                      className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <label
                      className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-slate-700/70 text-slate-300 transition hover:border-[#D4AF37]/60 hover:text-[#E5C76B] cursor-pointer"
                      title={isVi ? 'Chọn ảnh từ máy' : 'Pick from device'}
                    >
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          void handleUploadFile(spec.id, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>

          {/* Active Workspace: Camera HUD or Upload Panel */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col">
              {inputMode === 'camera' ? (
                <div className="relative flex flex-1 min-h-[420px] flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#060913]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`h-full w-full flex-1 object-cover ${
                      facingMode === 'user' ? '-scale-x-100' : ''
                    } ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                  />

                  {/* Flash shutter feedback */}
                  {flashActive && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[#F5F2EA]/75 transition-opacity duration-150"
                    />
                  )}

                  {/* Live Guidance Oval & Tam Đình SVG Overlay */}
                  {cameraActive && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                      {/* Top live scrim & angle instruction */}
                      <div className="bg-gradient-to-b from-black/80 via-black/45 to-transparent px-4 pb-8 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#F5F2EA]">
                            {isVi ? activeSpec.labelVi : activeSpec.labelEn}
                          </span>
                          <span className="text-slate-300 tabular-nums">
                            {detectorMode === 'native'
                              ? isVi
                                ? 'Định vị khuôn mặt gốc'
                                : 'Native Face Tracker'
                              : isVi
                              ? 'Phân tích khung tại máy'
                              : 'On-device Framing'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#E5C76B]">
                          {liveQuality
                            ? isVi
                              ? liveQuality.guidanceVi
                              : liveQuality.guidanceEn
                            : isVi
                            ? activeSpec.promptVi
                            : activeSpec.promptEn}
                        </p>
                      </div>

                      {/* Center SVG Framing Guide */}
                      <svg
                        viewBox="0 0 320 400"
                        className="pointer-events-none absolute left-1/2 top-1/2 h-[72%] w-auto -translate-x-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      >
                        {/* Oval guide color responds cleanly to live quality */}
                        <ellipse
                          cx="160"
                          cy="192"
                          rx="96"
                          ry="132"
                          fill="none"
                          stroke={liveQuality?.readyForAutoCapture ? '#6EE7B7' : '#E5C76B'}
                          strokeWidth="2"
                          strokeDasharray={liveQuality?.readyForAutoCapture ? 'none' : '8 6'}
                          opacity="0.9"
                        />
                        {/* Vertical center axis shifted gently for 45° targets */}
                        <line
                          x1={activeAngle === 'left45' ? 128 : activeAngle === 'right45' ? 192 : 160}
                          y1="62"
                          x2={activeAngle === 'left45' ? 128 : activeAngle === 'right45' ? 192 : 160}
                          y2="322"
                          stroke="#E5C76B"
                          strokeWidth="1"
                          strokeDasharray="4 5"
                          opacity="0.65"
                        />
                        {/* Tam Đình hairline references */}
                        <line x1="78" y1="146" x2="242" y2="146" stroke="#F5F2EA" strokeWidth="0.9" opacity="0.45" />
                        <line x1="74" y1="226" x2="246" y2="226" stroke="#F5F2EA" strokeWidth="0.9" opacity="0.45" />

                        {/* Directional angle turn cues */}
                        {activeAngle === 'left45' && (
                          <path
                            d="M 185 186 L 122 186 M 134 174 L 120 186 L 134 198"
                            fill="none"
                            stroke="#E5C76B"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                        {activeAngle === 'right45' && (
                          <path
                            d="M 135 186 L 198 186 M 186 174 L 200 186 L 186 198"
                            fill="none"
                            stroke="#E5C76B"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </svg>

                      {/* Bottom live quality metrics & shutter controls */}
                      <div className="pointer-events-auto bg-gradient-to-t from-black/90 via-black/65 to-transparent px-4 pb-4 pt-10">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className={liveQuality?.lightStatus === 'ok' ? 'text-emerald-300' : 'text-amber-300'}>
                            {isVi ? 'Ánh sáng' : 'Light'}: {liveQuality?.brightness ?? '—'}
                            {liveQuality
                              ? liveQuality.lightStatus === 'dark'
                                ? isVi
                                  ? ' (tối)'
                                  : ' (dark)'
                                : liveQuality.lightStatus === 'bright'
                                ? isVi
                                  ? ' (chói)'
                                  : ' (bright)'
                                : isVi
                                ? ' (đạt)'
                                : ' (ok)'
                              : ''}
                          </span>
                          <span className={liveQuality?.sharpStatus === 'ok' ? 'text-emerald-300' : 'text-amber-300'}>
                            {isVi ? 'Độ nét' : 'Sharp'}: {liveQuality?.sharpness ?? '—'}/100
                          </span>
                          <span className={liveQuality?.framingStatus === 'ok' ? 'text-emerald-300' : 'text-slate-300'}>
                            {isVi ? 'Điểm khung' : 'Frame'}: {liveQuality?.overallScore ?? '—'}/100
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={handleFlipCamera}
                            aria-label={isVi ? 'Đổi camera trước/sau' : 'Flip camera'}
                            className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/20 bg-black/50 px-3 text-xs text-[#F5F2EA] hover:border-[#D4AF37]/60 cursor-pointer whitespace-nowrap"
                          >
                            <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
                            <span>{isVi ? 'Đổi cam' : 'Flip'}</span>
                          </button>

                          {/* Shutter Button with Auto-Countdown Ring */}
                          <button
                            type="button"
                            onClick={() => void captureCurrentAngle()}
                            aria-label={isVi ? 'Chụp góc hiện tại' : 'Capture current angle'}
                            className="relative flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#F5F2EA]/10 transition active:scale-95 cursor-pointer"
                          >
                            <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                              <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(245,242,234,0.3)" strokeWidth="3" />
                              <circle
                                cx="32"
                                cy="32"
                                r="26"
                                fill="none"
                                stroke={countdownSec ? '#6EE7B7' : '#D4AF37'}
                                strokeWidth="3"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                strokeLinecap="round"
                              />
                            </svg>
                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F5F2EA] font-mono text-base font-bold text-[#060913] tabular-nums">
                              {countdownSec ?? <Camera className="h-5 w-5" aria-hidden="true" />}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setAutoCapture((v) => !v)}
                            className={`flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-xs transition cursor-pointer whitespace-nowrap ${
                              autoCapture
                                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/20 text-[#E5C76B]'
                                : 'border-white/20 bg-black/50 text-slate-300'
                            }`}
                          >
                            <span>
                              {autoCapture
                                ? isVi
                                  ? 'Tự chụp: Bật'
                                  : 'Auto: On'
                                : isVi
                                ? 'Tự chụp: Tắt'
                                : 'Auto: Off'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Idle / Permission Prompt Overlay */}
                  {!cameraActive && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C76B]">
                        <ScanFace className="h-7 w-7" aria-hidden="true" />
                      </div>
                      <div className="max-w-sm space-y-1.5">
                        <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                          {isVi ? 'Bật Camera Hướng Dẫn Tự Động' : 'Enable Guided Smart Camera'}
                        </h2>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {isVi
                            ? 'Camera chỉ xử lý khung hình ngay trên máy của bạn để đo độ sáng, độ nét và tự động bấm máy qua 3 góc chuẩn (Chính diện, Trái 45°, Phải 45°).'
                            : 'Frames are analyzed purely on your device to verify lighting, focus, and guide you smoothly through 3 classical angles.'}
                        </p>
                      </div>

                      {cameraError && (
                        <div className="flex max-w-sm items-start gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 p-3 text-left text-xs text-amber-200">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{cameraError}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => void startCamera(facingMode)}
                          disabled={cameraStarting}
                          className="flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {cameraStarting ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Camera className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {cameraStarting
                              ? isVi
                                ? 'Đang mở Camera…'
                                : 'Starting Camera…'
                              : isVi
                              ? 'Mở Camera ngay'
                              : 'Start Camera'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInputMode('upload')}
                          className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-600/80 px-4 py-2.5 text-sm text-slate-200 transition hover:border-[#D4AF37]/50 hover:text-[#F5F2EA] cursor-pointer whitespace-nowrap"
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          <span>{isVi ? 'Dùng ảnh có sẵn' : 'Upload instead'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverAngle(activeAngle);
                  }}
                  onDragLeave={() => setDragOverAngle(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverAngle(null);
                    void handleUploadFile(activeAngle, e.dataTransfer.files?.[0]);
                  }}
                  className={`flex flex-1 min-h-[380px] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed p-8 text-center transition ${
                    dragOverAngle === activeAngle
                      ? 'border-[#E5C76B] bg-[#D4AF37]/10'
                      : 'border-[#D4AF37]/35 bg-[#0A1020]/70'
                  }`}
                >
                  {photos[activeAngle] ? (
                    <>
                      <div className="relative h-64 w-52 overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-[#060913]">
                        <img
                          src={photos[activeAngle]!.dataUrl}
                          alt={isVi ? activeSpec.labelVi : activeSpec.labelEn}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="space-y-1 text-xs text-slate-300 tabular-nums">
                        <p className="font-semibold text-[#F5F2EA]">
                          {isVi ? activeSpec.labelVi : activeSpec.labelEn}
                        </p>
                        <p>
                          {isVi
                            ? `Ánh sáng ${photos[activeAngle]!.quality.brightness} · Độ nét ${photos[activeAngle]!.quality.sharpness}/100 · Đã tự nén ${formatBytes(photos[activeAngle]!.byteSize)}`
                            : `Light ${photos[activeAngle]!.quality.brightness} · Sharpness ${photos[activeAngle]!.quality.sharpness}/100 · ${formatBytes(photos[activeAngle]!.byteSize)}`}
                        </p>
                        <p className="text-[#E5C76B]">
                          {isVi
                            ? photos[activeAngle]!.quality.guidanceVi
                            : photos[activeAngle]!.quality.guidanceEn}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C76B]">
                        <Upload className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <div className="max-w-sm space-y-1">
                        <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                          {isVi
                            ? `Tải ảnh ${activeSpec.labelVi}`
                            : `Upload ${activeSpec.labelEn}`}
                        </h2>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {isVi ? activeSpec.promptVi : activeSpec.promptEn}
                        </p>
                      </div>
                    </>
                  )}

                  {uploadError && (
                    <p className="text-xs text-rose-300">{uploadError}</p>
                  )}

                  <label className="flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap">
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {photos[activeAngle]
                        ? isVi
                          ? 'Thay ảnh khác'
                          : 'Replace photo'
                        : isVi
                        ? 'Chọn ảnh JPG / PNG / WebP'
                        : 'Select JPG / PNG / WebP'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleUploadFile(activeAngle, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <p className="text-[11px] text-slate-400">
                    {isVi
                      ? 'Ảnh được tự động tối ưu ≤ 768px (tốc độ cao) và xóa sạch dữ liệu EXIF/GPS ngay trong trình duyệt.'
                      : 'Images are optimized to ≤ 768px for fast upload and stripped of EXIF/GPS metadata locally.'}
                  </p>
                </div>
              )}
            </div>

            {/* Right Column: Checklist, Privacy Consent & Analyze CTA */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-6 border-t border-[#D4AF37]/15 pt-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                    {isVi ? 'Quy chuẩn ảnh chính xác nhất' : 'Capture Standards'}
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {isVi
                      ? 'Để giảm sai số ống kính góc rộng và tránh che khuất các cung vị, hãy đảm bảo:'
                      : 'To minimize wide-angle lens distortion and keep all palaces clear:'}
                  </p>
                </div>

                <ul className="divide-y divide-slate-800/80 text-xs text-slate-300">
                  <li className="flex items-start gap-2.5 py-2.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                    <span>
                      {isVi
                        ? 'Ánh sáng đều từ phía trước (cửa sổ/đèn tản), tránh ngược sáng hoặc đổ bóng nửa mặt.'
                        : 'Even frontal lighting; avoid harsh side shadows or backlighting.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 py-2.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                    <span>
                      {isVi
                        ? 'Giữ máy ngang tầm mắt, cách mặt khoảng 45–60cm, không dùng filter làm thon/phóng to.'
                        : 'Hold camera at eye level, 45–60cm away, with zero beauty filters.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 py-2.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                    <span>
                      {isVi
                        ? 'Vén tóc mái lộ trán, tháo kính râm và để hai tai hiện rõ ở góc nghiêng 45°.'
                        : 'Keep forehead unobstructed, remove tinted glasses, and keep ears visible on side angles.'}
                    </span>
                  </li>
                </ul>

                {/* Exclusive Birth Context Status */}
                <div className="border-t border-[#D4AF37]/15 pt-4 space-y-1.5">
                  <p className="text-xs font-semibold text-[#F5F2EA]">
                    {isVi ? 'Đối chiếu độc quyền Tướng – Mệnh' : 'Exclusive Face–Chart Cross-Check'}
                  </p>
                  {birth && batTu ? (
                    <p className="text-xs text-slate-300">
                      {isVi
                        ? `Đang liên kết với Nhật Chủ ${batTu.dayMaster.stemName} (${batTu.dayMaster.element})${numerology ? ` · Đường đời ${numerology.lifePath}` : ''} để đối chiếu Hình tướng bên ngoài và Nội tại Bát Tự.`
                        : `Linked with Day Master ${batTu.dayMaster.stemName} (${batTu.dayMaster.element})${numerology ? ` · Life Path ${numerology.lifePath}` : ''} to compare outer form with inner chart.`}
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        {isVi
                          ? 'Chưa nhập ngày sinh — vẫn xem được Nhân tướng học đầy đủ.'
                          : 'No birth data yet — full physiognomy reading still works.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('birth-input')}
                        className="text-[#E5C76B] underline underline-offset-4 hover:text-[#F5F2EA] cursor-pointer whitespace-nowrap"
                      >
                        {isVi ? 'Nhập ngày sinh' : 'Add birth data'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Privacy Consent + Analyze Button */}
              <div className="space-y-4 border-t border-[#D4AF37]/15 pt-5">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-300">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 bg-[#060913] accent-[#D4AF37]"
                  />
                  <span>
                    {engineMode === 'local'
                      ? isVi
                        ? 'Tôi đồng ý xử lý ảnh cục bộ ngay trên trình duyệt để đo tỷ lệ hình thái. Ảnh gốc hoàn toàn không được gửi đi hay lưu trữ.'
                        : 'I consent to local in-browser image geometry measurement. Photos never leave this device.'
                      : isVi
                      ? 'Tôi đồng ý gửi ảnh đã nén (đã xóa EXIF) để phân tích tạm thời trong phiên. Ảnh không được lưu trữ trên máy chủ hay cơ sở dữ liệu.'
                      : 'I consent to sending resized, EXIF-stripped image(s) for stateless session analysis with zero server or database retention.'}
                  </span>
                </label>

                {analysisError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-3 rounded-lg border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-200"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="leading-relaxed">{analysisError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAnalysisError(null);
                        void checkVisionStatus();
                      }}
                      className="shrink-0 rounded-md border border-rose-300/35 px-2.5 py-1 text-[11px] font-medium text-rose-100 transition hover:bg-rose-400/15 cursor-pointer whitespace-nowrap"
                    >
                      {isVi ? 'Kiểm tra' : 'Retry'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleAnalyze()}
                  disabled={analyzing || capturedCount === 0 || !consentAccepted}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  {analyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ScanFace className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {analyzing
                      ? isVi
                        ? 'Đang quan sát & đối chiếu đa góc…'
                        : 'Analyzing submitted angles…'
                      : isVi
                      ? `Phân tích Nhân tướng (${capturedCount} góc)`
                      : `Analyze Physiognomy (${capturedCount} angle${capturedCount === 1 ? '' : 's'})`}
                  </span>
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>
                    {isVi
                      ? 'Tuân thủ Nghị định 13/2023 & Nghị định 147/2024'
                      : 'Stateless · Privacy-first processing'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Real-time Streaming Analysis Progress Panel */}
      {analyzing && !analysis && (
        <section className="rounded-2xl border border-[#D4AF37]/30 bg-[#0A1020] p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-center">
            {primaryPhoto && (
              <div className="md:col-span-4 relative mx-auto w-full max-w-[240px] overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-[#060913]">
                <img
                  src={primaryPhoto.dataUrl}
                  alt={isVi ? 'Đang quét ảnh chân dung' : 'Scanning portrait'}
                  referrerPolicy="no-referrer"
                  className="aspect-[3/4] w-full object-cover opacity-80"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#E5C76B] to-transparent shadow-[0_0_16px_rgba(229,199,107,0.9)] animate-pulse"
                  style={{
                    top:
                      streamStage === 'validating'
                        ? '22%'
                        : streamStage === 'scanning_features'
                        ? '42%'
                        : streamStage === 'mapping_palaces'
                        ? '64%'
                        : '82%',
                    transition: 'top 400ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                />
              </div>
            )}
            <div className={`${primaryPhoto ? 'md:col-span-8' : 'md:col-span-12'} space-y-4`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Đang phân tích hình thái trực tiếp…' : 'Analyzing facial structure live…'}
                </h2>
                <span className="font-mono text-sm font-semibold text-[#E5C76B] tabular-nums">
                  {(elapsedMs / 1000).toFixed(1)}s
                </span>
              </div>
              <ol className="space-y-2.5 text-xs">
                {(
                  [
                    ['validating', isVi ? 'Kiểm định ảnh & xóa siêu dữ liệu an toàn' : 'Validating image signature'],
                    ['scanning_features', isVi ? 'Quan sát Ngũ Hình & tỷ lệ Tam Đình' : 'Inspecting element shape & zones'],
                    ['mapping_palaces', isVi ? 'Đối chiếu Ngũ Quan & 12 Cung khuôn mặt' : 'Mapping Five Organs & 12 Palaces'],
                    ['cross_checking', isVi ? 'Tổng hợp Tướng – Mệnh & kiểm tra vùng khuất' : 'Cross-checking chart & occluded regions'],
                  ] as const
                ).map(([stageKey, label], idx) => {
                  const stageOrder = ['validating', 'scanning_features', 'mapping_palaces', 'cross_checking'];
                  const currentIdx = stageOrder.indexOf(streamStage);
                  const done = idx < currentIdx;
                  const active = idx === currentIdx;
                  return (
                    <li
                      key={stageKey}
                      className={`flex items-center gap-2.5 border-b border-slate-800/70 pb-2 ${
                        done ? 'text-emerald-300' : active ? 'text-[#E5C76B] font-medium' : 'text-slate-500'
                      }`}
                    >
                      <span className="font-mono text-[11px] tabular-nums">0{idx + 1}</span>
                      <span>{label}</span>
                      {done && <Check className="ml-auto h-3.5 w-3.5" aria-hidden="true" />}
                      {active && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    </li>
                  );
                })}
              </ol>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {streamChars > 0
                  ? isVi
                    ? `Đang nhận dữ liệu thời gian thực: ${streamChars} ký tự`
                    : `Streaming live output: ${streamChars} chars`
                  : isVi
                  ? 'Chế độ phản hồi nhanh · Xử lý tạm thời không lưu trữ ảnh'
                  : 'Low-latency mode · Zero biometric retention'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Results View */}
      {analysis && (
        <section className="space-y-10">
          {/* Transparent fallback notice if cloud automatically routed to on-device */}
          {fallbackNotice && (
            <div className="no-print flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>{fallbackNotice}</span>
            </div>
          )}

          {/* Executive Metrics & Quick Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tabular-nums">
              <div>
                <span className="text-slate-400">{isVi ? 'Động cơ: ' : 'Engine: '}</span>
                <strong
                  className={
                    analysis.modelVersion === LOCAL_PHYSIOGNOMY_MODEL
                      ? 'font-mono text-emerald-300'
                      : 'font-mono text-[#E5C76B]'
                  }
                >
                  {analysis.modelVersion === LOCAL_PHYSIOGNOMY_MODEL
                    ? isVi
                      ? 'Hình học Cục bộ (ODF)'
                      : 'On-Device Geometry'
                    : isVi
                    ? 'Gemini Live'
                    : 'Gemini Live'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{isVi ? 'Độ phủ 12 Cung: ' : 'Palace Coverage: '}</span>
                <strong className="font-mono text-[#F5F2EA]">
                  {observedStats.palacesObserved}/{observedStats.palacesTotal}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{isVi ? 'Ngũ Quan rõ: ' : 'Clear Organs: '}</span>
                <strong className="font-mono text-[#F5F2EA]">
                  {observedStats.organsObserved}/{observedStats.organsTotal}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{isVi ? 'Hoàn tất trong: ' : 'Elapsed: '}</span>
                <strong className="font-mono text-[#E5C76B]">
                  {((analysis.processingMs ?? elapsedMs) / 1000).toFixed(1)}s
                </strong>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#0A1020] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EA] transition hover:border-[#D4AF37]/70 cursor-pointer whitespace-nowrap"
              >
                {copiedReport ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                )}
                <span>
                  {copiedReport
                    ? isVi
                      ? 'Đã sao chép'
                      : 'Copied'
                    : isVi
                    ? 'Sao chép báo cáo'
                    : 'Copy summary'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0A1020] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/50 cursor-pointer whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'In / Lưu PDF' : 'Print / PDF'}</span>
              </button>
              {analysis.faceDetected && (
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('physio-gratitude-card');
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    else if (onOpenSupport) onOpenSupport();
                  }}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-transparent px-3 py-1.5 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
                >
                  <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Tri ân' : 'Support'}</span>
                </button>
              )}
            </div>
          </div>
          {/* No Face Detected Warning */}
          {!analysis.faceDetected && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isVi
                    ? 'Chưa nhận diện được khuôn mặt rõ ràng để luận giải'
                    : 'No clear human face detected for reading'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-amber-100/90">
                {analysis.imageQualitySummary}
              </p>
              {analysis.retakeAdvice.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-xs text-amber-100/90">
                  {analysis.retakeAdvice.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => setAnalysis(null)}
                className="flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#060913] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Chụp / Tải lại ảnh' : 'Retake / Re-upload'}</span>
              </button>
            </div>
          )}

          {/* Primary Overview: Interactive Tam Đình Photo + Element & Cross-Check */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            {primaryPhoto && (
              <div className="lg:col-span-5 space-y-3">
                <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#060913]">
                  <img
                    src={primaryPhoto.dataUrl}
                    alt={isVi ? 'Ảnh phân tích chính' : 'Primary analyzed portrait'}
                    referrerPolicy="no-referrer"
                    className="w-full h-auto max-h-[460px] object-cover"
                  />
                  {showOverlay && (
                    <div className="pointer-events-none absolute inset-0">
                      {/* Center vertical axis */}
                      <div className="absolute bottom-0 left-1/2 top-0 w-px -translate-x-1/2 border-l border-dashed border-[#E5C76B]/55" />
                      {/* Tam Đình horizontal hairlines */}
                      {[
                        { y: hairlineY, label: isVi ? 'Đường chân tóc' : 'Hairline' },
                        { y: browY, label: isVi ? 'Ấn đường' : 'Brow line' },
                        { y: noseTipY, label: isVi ? 'Chuẩn đầu' : 'Nose tip' },
                        { y: chinY, label: isVi ? 'Địa các' : 'Chin' },
                      ].map((line) => (
                        <div
                          key={line.label}
                          style={{ top: `${line.y}%` }}
                          className="absolute left-0 right-0 flex items-center justify-between border-t border-[#E5C76B]/75 px-2.5 pt-0.5"
                        >
                          <span className="rounded bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-[#E5C76B]">
                            {line.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowOverlay((v) => !v)}
                    className="flex min-h-[36px] items-center gap-1.5 text-[#E5C76B] hover:text-[#F5F2EA] cursor-pointer"
                  >
                    {showOverlay ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {showOverlay
                        ? isVi
                          ? 'Ẩn đường Tam Đình'
                          : 'Hide guide lines'
                        : isVi
                        ? 'Hiện đường Tam Đình'
                        : 'Show guide lines'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysis(null)}
                    className="text-slate-300 underline underline-offset-4 hover:text-[#F5F2EA] cursor-pointer"
                  >
                    {isVi ? 'Chụp / bổ sung góc khác' : 'Retake or add angles'}
                  </button>
                </div>

                {showOverlay && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400 tabular-nums">
                    <label className="space-y-1">
                      <span>{isVi ? `Chân tóc (${hairlineY}%)` : `Hairline (${hairlineY}%)`}</span>
                      <input
                        type="range"
                        min={5}
                        max={30}
                        value={hairlineY}
                        onChange={(e) => setHairlineY(Number(e.target.value))}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>{isVi ? `Ấn đường (${browY}%)` : `Brow (${browY}%)`}</span>
                      <input
                        type="range"
                        min={25}
                        max={55}
                        value={browY}
                        onChange={(e) => setBrowY(Number(e.target.value))}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>{isVi ? `Chuẩn đầu (${noseTipY}%)` : `Nose tip (${noseTipY}%)`}</span>
                      <input
                        type="range"
                        min={48}
                        max={75}
                        value={noseTipY}
                        onChange={(e) => setNoseTipY(Number(e.target.value))}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>{isVi ? `Địa các (${chinY}%)` : `Chin (${chinY}%)`}</span>
                      <input
                        type="range"
                        min={70}
                        max={96}
                        value={chinY}
                        onChange={(e) => setChinY(Number(e.target.value))}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>
                    <div className="col-span-2 pt-2 space-y-1.5 border-t border-slate-800/70">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-300">
                          {isVi ? tamDinhRatios.balanceLabelVi : tamDinhRatios.balanceLabelEn}
                        </span>
                        <span className="font-mono text-[#E5C76B] tabular-nums">
                          {tamDinhRatios.upperPct}% / {tamDinhRatios.middlePct}% / {tamDinhRatios.lowerPct}%
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div style={{ width: `${tamDinhRatios.upperPct}%` }} className="bg-[#D4AF37]" title="Thượng Đình" />
                        <div style={{ width: `${tamDinhRatios.middlePct}%` }} className="bg-[#E5C76B]/70" title="Trung Đình" />
                        <div style={{ width: `${tamDinhRatios.lowerPct}%` }} className="bg-slate-400/75" title="Hạ Đình" />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className={`${primaryPhoto ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
              <div className="space-y-2">
                <p className="text-xs text-slate-400">
                  {isVi ? 'Ngũ Hình chủ đạo (hình tướng học cổ điển)' : 'Primary Classical Element Archetype'}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">{analysis.anglesReceived.join(', ')}</span>
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#F5F2EA]">
                  {analysis.elementArchetype.primaryElement}
                  {analysis.elementArchetype.secondaryElement
                    ? ` — ${analysis.elementArchetype.secondaryElement}`
                    : ''}
                </h2>
                <p className="text-xs text-[#E5C76B]">{analysis.elementArchetype.faceShape}</p>
                <p className="text-sm leading-relaxed text-slate-200">
                  {analysis.elementArchetype.visualEvidence}
                </p>
                <p className="text-sm leading-relaxed text-slate-300">
                  {analysis.elementArchetype.classicalInterpretation}
                </p>
              </div>

              {/* Exclusive Cross-Validation: Hình tướng vs Nội tại Bát Tự/Tử Vi */}
              <div className="border-t border-[#D4AF37]/20 pt-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#E5C76B]">
                    {isVi ? 'Đối chiếu độc quyền: Tướng – Mệnh' : 'Exclusive Face–Chart Cross-Check'}
                  </p>
                  {analysis.tuongMenhCrossCheck.alignmentLabel && (
                    <span className="text-xs text-slate-300">
                      {analysis.tuongMenhCrossCheck.alignmentLabel}
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-300">
                  {analysis.tuongMenhCrossCheck.synthesis}
                </p>
                {!analysis.tuongMenhCrossCheck.hasBirthContext && (
                  <button
                    type="button"
                    onClick={() => onNavigate('birth-input')}
                    className="text-xs text-[#E5C76B] underline underline-offset-4 hover:text-[#F5F2EA] cursor-pointer"
                  >
                    {isVi ? 'Nhập ngày giờ sinh để mở khóa đối chiếu này' : 'Enter birth data to unlock cross-validation'}
                  </button>
                )}
              </div>

              {/* Quality Audit */}
              <div className="border-t border-slate-800 pt-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#F5F2EA]">
                  {isVi ? 'Đánh giá chất lượng ảnh đầu vào' : 'Input Image Audit'}
                </p>
                <p className="text-xs leading-relaxed text-slate-300">
                  {analysis.imageQualitySummary}
                </p>
              </div>
            </div>
          </div>

          {/* Tam Đình (3 Facial Zones) */}
          <div className="space-y-4 border-t border-[#D4AF37]/20 pt-8">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Tam Đình (Ba vùng thời vận biểu tượng)' : 'Three Facial Zones (Tam Đình)'}
              </h2>
              <p className="text-xs text-slate-400">
                {isVi
                  ? 'Tách bạch rõ ràng giữa đặc điểm hình thái quan sát trực tiếp và hàm nghĩa biểu tượng cổ điển.'
                  : 'Separates objective visual traits from classical symbolic reflection.'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {analysis.tamDinh.map((z) => {
                const st = statusMeta(z.status, isVi);
                return (
                  <div key={z.zone} className="space-y-2 border-t border-slate-800 pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#F5F2EA]">{z.zone}</h3>
                      <span className={`text-[11px] ${st.colorClass}`}>{st.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{z.span}</p>
                    <p className="text-xs leading-relaxed text-slate-200">{z.visualObservation}</p>
                    <p className="text-xs leading-relaxed text-slate-400">{z.symbolicMeaning}</p>
                    {z.proportionNote && (
                      <p className="text-[11px] text-[#E5C76B]">{z.proportionNote}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ngũ Quan (5 Facial Organs) */}
          <div className="space-y-4 border-t border-[#D4AF37]/20 pt-8">
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Ngũ Quan (Năm bộ phận cốt lõi)' : 'Five Facial Organs (Ngũ Quan)'}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D4AF37]/20 text-[11px] text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Ngũ Quan' : 'Organ'}</th>
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Độ rõ' : 'Visibility'}</th>
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Quan sát thực tế' : 'Observed Feature'}</th>
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Hàm nghĩa cổ điển' : 'Classical Meaning'}</th>
                    <th className="py-2.5 font-medium">{isVi ? 'Gợi ý khí chất' : 'Temperament Reflection'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/75 align-top">
                  {analysis.nguQuan.map((item) => {
                    const st = statusMeta(item.status, isVi);
                    return (
                      <tr key={`${item.organ}-${item.classicalName}`} className="hover:bg-[#0A1020]/60">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[#F5F2EA]">{item.organ}</p>
                          <p className="text-[11px] text-slate-400">{item.classicalName}</p>
                        </td>
                        <td className={`py-3 pr-4 whitespace-nowrap ${st.colorClass}`}>{st.label}</td>
                        <td className="py-3 pr-4 leading-relaxed text-slate-200">{item.visualObservation}</td>
                        <td className="py-3 pr-4 leading-relaxed text-slate-300">{item.classicalMeaning}</td>
                        <td className="py-3 leading-relaxed text-slate-400">{item.temperamentReflection}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 12 Cung Khuôn Mặt */}
          <div className="space-y-4 border-t border-[#D4AF37]/20 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? '12 Cung Khuôn Mặt (Thập Nhị Cung)' : 'Twelve Facial Palaces'}
              </h2>
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-700/70 bg-[#0A1020] p-1 text-xs">
                {(
                  [
                    ['all', isVi ? 'Tất cả' : 'All'],
                    ['OBSERVED', isVi ? 'Quan sát rõ' : 'Observed'],
                    ['MISSING', isVi ? 'Cần bổ sung' : 'Needs view'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPalaceFilter(key)}
                    className={`min-h-[30px] rounded-md px-3 py-1 transition cursor-pointer whitespace-nowrap ${
                      palaceFilter === key
                        ? 'bg-[#D4AF37] font-medium text-[#060913]'
                        : 'text-slate-300 hover:text-[#F5F2EA]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D4AF37]/20 text-[11px] text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Cung vị' : 'Palace'}</th>
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Trạng thái' : 'Status'}</th>
                    <th className="py-2.5 pr-4 font-medium">{isVi ? 'Ghi nhận trực tiếp' : 'Observation'}</th>
                    <th className="py-2.5 font-medium">{isVi ? 'Diễn giải biểu tượng' : 'Symbolic Reading'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/75 align-top">
                  {filteredPalaces.map((p) => {
                    const st = statusMeta(p.status, isVi);
                    return (
                      <tr key={p.palace} className="hover:bg-[#0A1020]/60">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[#F5F2EA]">{p.palace}</p>
                          <p className="text-[11px] text-slate-400">{p.area}</p>
                        </td>
                        <td className={`py-3 pr-4 whitespace-nowrap ${st.colorClass}`}>{st.label}</td>
                        <td className="py-3 pr-4 leading-relaxed text-slate-200">{p.observation}</td>
                        <td className="py-3 leading-relaxed text-slate-300">{p.symbolicReading}</td>
                      </tr>
                    );
                  })}
                  {filteredPalaces.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        {isVi
                          ? 'Không có cung vị nào trong bộ lọc này.'
                          : 'No facial palaces match this filter.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Strengths, Suggestions & Radical Honesty */}
          <div className="grid grid-cols-1 gap-8 border-t border-[#D4AF37]/20 pt-8 md:grid-cols-3">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#F5F2EA]">
                {isVi ? 'Điểm sáng nổi bật' : 'Observed Strengths'}
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300 list-disc pl-4">
                {analysis.keyStrengths.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#F5F2EA]">
                {isVi ? 'Gợi ý rèn luyện & cân bằng' : 'Growth Reflections'}
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300 list-disc pl-4">
                {analysis.growthSuggestions.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#E5C76B]">
                {isVi ? 'Giới hạn & minh bạch dữ liệu' : 'Data Limits & Transparency'}
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400 list-disc pl-4">
                {analysis.limitationsAndHonesty.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Subtle Voluntary Gratitude Card — shown ONLY after a complete real reading */}
          {analysis.faceDetected && (
            <PhysiognomyGratitudeCard
              id="physio-gratitude-card"
              lang={lang}
              onOpenFullModal={onOpenSupport}
            />
          )}

          {/* Ethics Footer */}
          <footer className="border-t border-slate-800 pt-5 text-xs leading-relaxed text-slate-400">
            <p>{analysis.ethicsNote}</p>
          </footer>
        </section>
      )}
    </div>
  );
}
