import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  HeartPulse,
  Lock,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  TrendingDown,
  TrendingUp,
  Waves,
  Wind,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { OdometerNumber, showVisualToast } from '../ui/LuxuryEffects';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { FiveElement } from '../../lib/calculations/calendar';
import type { Language, ScreenId, UserAccount } from '../../lib/types';
import {
  analyzeRppgSamples,
  computePulseComparison,
  computeSessionImpactSummary,
  extractCleanIbisFromTimestamps,
  loadBioPulseLogs,
  saveBioPulseLogs,
  saveSanctuaryHandoff,
  type BioPulseRecord,
  type PulseAnalysisResult,
  type RppgSample,
} from '../../lib/sensors/rppgPulse';
import { BioPulseResultPanel } from './BioPulseResultPanel';

const MAX_BUFFER_SAMPLES = 1200;
const AUTO_LOCK_STABLE_TICKS = 3; // ~750ms of consistent high-confidence lock before auto-saving

type VideoFrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, metadata: { mediaTime: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * Samples central ROI average RGB and 3×3 spatial uniformity (0..1)
 * so partial fingertip coverage is detected honestly.
 */
function sampleFrameMetrics(
  img: Uint8ClampedArray,
  width: number,
  height: number
): { red: number; green: number; blue: number; uniformity: number } {
  const x0 = Math.floor(width * 0.16);
  const x1 = Math.floor(width * 0.84);
  const y0 = Math.floor(height * 0.16);
  const y1 = Math.floor(height * 0.84);

  const cellW = Math.max(1, Math.floor((x1 - x0) / 3));
  const cellH = Math.max(1, Math.floor((y1 - y0) / 3));
  const cellMeans: number[] = [];

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let totalPx = 0;

  for (let gy = 0; gy < 3; gy += 1) {
    for (let gx = 0; gx < 3; gx += 1) {
      let cr = 0;
      let count = 0;
      const sy = y0 + gy * cellH;
      const ey = gy === 2 ? y1 : sy + cellH;
      const sx = x0 + gx * cellW;
      const ex = gx === 2 ? x1 : sx + cellW;
      for (let y = sy; y < ey; y += 1) {
        const rowOff = y * width;
        for (let x = sx; x < ex; x += 1) {
          const i = (rowOff + x) * 4;
          const r = img[i];
          const g = img[i + 1];
          const b = img[i + 2];
          rSum += r;
          gSum += g;
          bSum += b;
          cr += r;
          count += 1;
        }
      }
      if (count > 0) {
        cellMeans.push(cr / count);
        totalPx += count;
      }
    }
  }

  if (totalPx === 0) {
    return { red: 0, green: 0, blue: 0, uniformity: 0 };
  }

  const meanR = rSum / totalPx;
  const meanG = gSum / totalPx;
  const meanB = bSum / totalPx;

  let uniformity = 1;
  if (cellMeans.length > 0 && meanR > 1) {
    const variance =
      cellMeans.reduce((acc, v) => acc + (v - meanR) * (v - meanR), 0) / cellMeans.length;
    const cv = Math.sqrt(variance) / meanR;
    uniformity = Math.max(0, Math.min(1, 1 - cv * 1.8));
  }

  return { red: meanR, green: meanG, blue: meanB, uniformity };
}

export function BioPulseScreen({
  lang,
  user,
  batTu,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  batTu: BatTuChart | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const videoRef = useRef<VideoFrameCallbackVideo | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const vfcRef = useRef<number | null>(null);
  const samplesRef = useRef<RppgSample[]>([]);
  const stableTicksRef = useRef<number>(0);
  const lastBpmRef = useRef<number | null>(null);
  const aeLockedRef = useRef<boolean>(false);
  const autoLockEnabledRef = useRef<boolean>(true);
  const isLockedRef = useRef<boolean>(false);

  const [active, setActive] = useState(false);
  const [autoLockEnabled, setAutoLockEnabled] = useState(true);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [aeLocked, setAeLocked] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [contextTag, setContextTag] = useState<BioPulseRecord['context']>('before-sanctuary');
  const [analysis, setAnalysis] = useState<PulseAnalysisResult>(() => analyzeRppgSamples([]));
  const [logs, setLogs] = useState<BioPulseRecord[]>(() => loadBioPulseLogs(user?.id));
  const [lastSaved, setLastSaved] = useState<BioPulseRecord | null>(null);
  const [lockedSnapshot, setLockedSnapshot] = useState<PulseAnalysisResult | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | BioPulseRecord['context']>('all');
  const [beatFlash, setBeatFlash] = useState(false);
  const lastBeatSeenRef = useRef<number | null>(null);
  const [contactRgb, setContactRgb] = useState<{ r: number; g: number; b: number }>({ r: 0, g: 0, b: 0 });

  useEffect(() => {
    autoLockEnabledRef.current = autoLockEnabled;
  }, [autoLockEnabled]);

  const favorableElement: FiveElement = batTu?.dayMaster.favorableElements[0] ?? 'Thủy';

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (vfcRef.current !== null && videoRef.current?.cancelVideoFrameCallback) {
      try {
        videoRef.current.cancelVideoFrameCallback(vfcRef.current);
      } catch {
        // ignore
      }
      vfcRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
    setTorchOn(false);
    setTorchSupported(false);
    setAeLocked(false);
    aeLockedRef.current = false;
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const saveCurrentReading = useCallback(
    (snap: PulseAnalysisResult, autoLocked = false) => {
      if (snap.bpm === null || snap.calmScore === null) return;
      const ibisMs = extractCleanIbisFromTimestamps(snap.peakTimestampsMs);
      const entry: BioPulseRecord = {
        id: `bp-${Date.now()}`,
        createdAt: new Date().toISOString(),
        bpm: snap.bpm,
        rmssdMs: snap.rmssdMs,
        calmScore: snap.calmScore,
        qualityPct: snap.qualityPct,
        durationSec: Math.round(snap.effectiveDurationSec || snap.sampleDurationSec),
        context: contextTag,
        uncertaintyBpm: snap.bpmUncertainty ?? undefined,
        autoLocked,
        perfusionIndexPct: snap.perfusionIndexPct || undefined,
        spectralSnr: snap.spectralSnr || undefined,
        beatCount: snap.beatCount || undefined,
        ibisMs: ibisMs.length >= 3 ? ibisMs : undefined,
      };
      setLogs((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        saveBioPulseLogs(next, user?.id);
        return next;
      });
      setLastSaved(entry);
      setInspectedId(entry.id);
      showVisualToast({
        message: isVi
          ? `${autoLocked ? 'Đã tự động khóa' : 'Đã lưu'}: ${entry.bpm}${snap.bpmUncertainty ? ` ± ${snap.bpmUncertainty}` : ''} BPM · Tĩnh tại ${entry.calmScore}/100`
          : `${autoLocked ? 'Auto-locked' : 'Saved'}: ${entry.bpm}${snap.bpmUncertainty ? ` ± ${snap.bpmUncertainty}` : ''} BPM · Calm ${entry.calmScore}/100`,
        tone: 'emerald',
      });
    },
    [contextTag, isVi, user?.id]
  );

  // Ref for stable callback invocation inside frame loop
  const saveReadingRef = useRef(saveCurrentReading);
  useEffect(() => {
    saveReadingRef.current = saveCurrentReading;
  }, [saveCurrentReading]);

  const tryLockExposure = useCallback(async () => {
    if (aeLockedRef.current) return;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track?.getCapabilities || !track?.applyConstraints) return;
    const caps = track.getCapabilities() as {
      exposureMode?: string[];
      whiteBalanceMode?: string[];
      focusMode?: string[];
    };
    const adv: Record<string, string> = {};
    if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('manual')) {
      adv.exposureMode = 'manual';
    }
    if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('manual')) {
      adv.whiteBalanceMode = 'manual';
    }
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('manual')) {
      adv.focusMode = 'manual';
    }
    if (Object.keys(adv).length === 0) return;
    try {
      await track.applyConstraints({
        advanced: [adv as unknown as MediaTrackConstraintSet],
      });
      aeLockedRef.current = true;
      setAeLocked(true);
    } catch {
      // Many devices silently ignore manual locks — keep running smoothly
    }
  }, []);

  const triggerBeatPulse = useCallback((beatTs: number | null) => {
    if (beatTs === null || lastBeatSeenRef.current === beatTs) return;
    lastBeatSeenRef.current = beatTs;
    setBeatFlash(true);
    window.setTimeout(() => setBeatFlash(false), 180);
  }, []);

  const startCapture = useCallback(async () => {
    setCameraError(null);
    samplesRef.current = [];
    stableTicksRef.current = 0;
    lastBpmRef.current = null;
    lastBeatSeenRef.current = null;
    isLockedRef.current = false;
    aeLockedRef.current = false;
    setLockedSnapshot(null);
    setLastSaved(null);
    setAeLocked(false);
    setContactRgb({ r: 0, g: 0, b: 0 });
    setAnalysis(analyzeRppgSamples([]));

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        isVi
          ? 'Thiết bị hoặc trình duyệt hiện tại chưa hỗ trợ truy cập camera.'
          : 'Camera access is not supported on this device or browser.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 320 },
          height: { ideal: 240 },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
      const hasTorch = Boolean(caps.torch);
      setTorchSupported(hasTorch);

      if (hasTorch) {
        try {
          await track.applyConstraints({
            advanced: [{ torch: true } as unknown as MediaTrackConstraintSet],
          });
          setTorchOn(true);
        } catch {
          setTorchOn(false);
        }
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      setActive(true);

      let lastUiUpdate = 0;
      let lastContactUi = 0;

      const processFrame = (timestampMs: number) => {
        if (isLockedRef.current) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (vid && canvas && vid.readyState >= 2) {
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            const { red, green, blue, uniformity } = sampleFrameMetrics(
              img,
              canvas.width,
              canvas.height
            );
            samplesRef.current.push({ tMs: timestampMs, red, green, blue, uniformity });
            if (samplesRef.current.length > MAX_BUFFER_SAMPLES) {
              samplesRef.current = samplesRef.current.slice(-MAX_BUFFER_SAMPLES);
            }
            if (timestampMs - lastContactUi > 160) {
              lastContactUi = timestampMs;
              setContactRgb({
                r: Math.round(red),
                g: Math.round(green),
                b: Math.round(blue),
              });
            }
          }
        }

        if (timestampMs - lastUiUpdate > 240) {
          lastUiUpdate = timestampMs;
          const next = analyzeRppgSamples(samplesRef.current);
          setAnalysis(next);
          triggerBeatPulse(next.lastBeatAtMs);

          // Lock exposure/white balance once fingertip stabilizes to prevent AE pumping
          if (!aeLockedRef.current && next.effectiveDurationSec >= 1.5 && next.contactIssue === 'none') {
            void tryLockExposure();
          }

          // Smart Auto-Lock: require consecutive stable high-confidence snapshots
          if (autoLockEnabledRef.current && next.autoLockReady && next.bpm !== null) {
            if (lastBpmRef.current !== null && Math.abs(next.bpm - lastBpmRef.current) <= 3) {
              stableTicksRef.current += 1;
            } else {
              stableTicksRef.current = 1;
            }
            lastBpmRef.current = next.bpm;

            if (stableTicksRef.current >= AUTO_LOCK_STABLE_TICKS) {
              isLockedRef.current = true;
              setLockedSnapshot(next);
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                try {
                  navigator.vibrate([35, 65, 22]);
                } catch {
                  // ignore unsupported haptics
                }
              }
              saveReadingRef.current(next, true);
              stopCamera();
              return;
            }
          } else {
            stableTicksRef.current = Math.max(0, stableTicksRef.current - 1);
            if (next.bpm !== null) lastBpmRef.current = next.bpm;
          }
        }
      };

      const vfcVideo = videoRef.current;
      if (vfcVideo?.requestVideoFrameCallback) {
        const onVideoFrame = (_now: number, metadata: { mediaTime: number }) => {
          if (isLockedRef.current || !streamRef.current) return;
          processFrame(metadata.mediaTime * 1000);
          if (!isLockedRef.current && streamRef.current) {
            vfcRef.current = vfcVideo.requestVideoFrameCallback!(onVideoFrame);
          }
        };
        vfcRef.current = vfcVideo.requestVideoFrameCallback(onVideoFrame);
      } else {
        const tick = (now: number) => {
          if (isLockedRef.current || !streamRef.current) return;
          processFrame(now);
          if (!isLockedRef.current && streamRef.current) {
            rafRef.current = requestAnimationFrame(tick);
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      }
    } catch {
      stopCamera();
      setCameraError(
        isVi
          ? 'Không thể mở camera. Hãy cấp quyền truy cập camera trong cài đặt trình duyệt rồi thử lại.'
          : 'Unable to open camera. Grant camera permission in your browser settings and try again.'
      );
    }
  }, [isVi, stopCamera, triggerBeatPulse, tryLockExposure]);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchOn(false);
    }
  }, [torchOn, torchSupported]);

  const activeResult = lockedSnapshot ?? analysis;

  const handleOpenSanctuary = useCallback(() => {
    const bpmValue = activeResult.bpm ?? lastSaved?.bpm ?? 72;
    const calmValue = activeResult.calmScore ?? lastSaved?.calmScore ?? null;
    saveSanctuaryHandoff({
      mode: activeResult.recommendedMode,
      element: batTu ? favorableElement : activeResult.recommendedElementHint,
      bpm: bpmValue,
      calmScore: calmValue,
    });
    stopCamera();
    onNavigate('sanctuary');
  }, [activeResult, batTu, favorableElement, lastSaved, onNavigate, stopCamera]);

  const handleClearLogs = () => {
    setLogs([]);
    saveBioPulseLogs([], user?.id);
    showVisualToast({ message: isVi ? 'Đã xóa lịch sử đo cục bộ.' : 'Cleared local pulse history.', tone: 'gold' });
  };

  const comparison = useMemo(() => {
    const target = lockedSnapshot ?? (activeResult.bpm !== null && activeResult.calmScore !== null ? activeResult : null);
    if (!target || target.bpm === null || target.calmScore === null) return null;
    // Skip comparing the just-saved entry against itself
    const priorHistory = lastSaved ? logs.filter((item) => item.id !== lastSaved.id) : logs;
    return computePulseComparison(
      {
        bpm: target.bpm,
        calmScore: target.calmScore,
        rmssdMs: target.rmssdMs,
        context: contextTag,
      },
      priorHistory
    );
  }, [activeResult, contextTag, lastSaved, lockedSnapshot, logs]);

  const progressPct = lockedSnapshot ? 100 : activeResult.autoLockProgressPct;
  const ringRadius = 44;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressPct / 100);

  const wavePath = useMemo(() => {
    const w = 520;
    const h = 112;
    const wf = activeResult.waveform;
    if (wf.length < 2) return `M 0 ${h / 2} L ${w} ${h / 2}`;
    return wf
      .map((val, idx) => {
        const x = (idx / (wf.length - 1)) * w;
        const y = h / 2 - val * (h * 0.39);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [activeResult.waveform]);

  const peakDots = useMemo(() => {
    const w = 520;
    const h = 112;
    const wf = activeResult.waveform;
    if (wf.length < 2 || activeResult.peakIndices.length === 0) return [];
    return activeResult.peakIndices
      .filter((idx) => idx >= 0 && idx < wf.length)
      .map((idx) => ({
        x: (idx / (wf.length - 1)) * w,
        y: h / 2 - wf[idx] * (h * 0.39),
      }));
  }, [activeResult.peakIndices, activeResult.waveform]);

  const filteredLogs = useMemo(() => {
    if (historyFilter === 'all') return logs;
    return logs.filter((item) => item.context === historyFilter);
  }, [historyFilter, logs]);

  const sparklinePaths = useMemo(() => {
    if (filteredLogs.length < 2) return null;
    const recent = [...filteredLogs.slice(0, 14)].reverse();
    const minBpm = Math.min(...recent.map((r) => r.bpm)) - 2;
    const maxBpm = Math.max(...recent.map((r) => r.bpm)) + 2;
    const spanBpm = Math.max(4, maxBpm - minBpm);
    const bpmPath = recent
      .map((r, i) => {
        const x = (i / (recent.length - 1)) * 180;
        const y = 34 - ((r.bpm - minBpm) / spanBpm) * 28;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    const calmPath = recent
      .map((r, i) => {
        const x = (i / (recent.length - 1)) * 180;
        const y = 34 - (r.calmScore / 100) * 28;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    return {
      bpmPath,
      calmPath,
      minBpm: Math.min(...recent.map((r) => r.bpm)),
      maxBpm: Math.max(...recent.map((r) => r.bpm)),
    };
  }, [filteredLogs]);

  const sessionImpact = useMemo(() => computeSessionImpactSummary(logs), [logs]);

  const inspectedRecord = useMemo<BioPulseRecord | null>(() => {
    if (inspectedId) {
      const found = logs.find((item) => item.id === inspectedId);
      if (found) return found;
    }
    if (lockedSnapshot && lockedSnapshot.bpm !== null && lockedSnapshot.calmScore !== null) {
      if (lastSaved) return lastSaved;
      return {
        id: 'locked-temp',
        createdAt: new Date().toISOString(),
        bpm: lockedSnapshot.bpm,
        rmssdMs: lockedSnapshot.rmssdMs,
        calmScore: lockedSnapshot.calmScore,
        qualityPct: lockedSnapshot.qualityPct,
        durationSec: Math.round(lockedSnapshot.effectiveDurationSec || lockedSnapshot.sampleDurationSec),
        context: contextTag,
        uncertaintyBpm: lockedSnapshot.bpmUncertainty ?? undefined,
        autoLocked: true,
        perfusionIndexPct: lockedSnapshot.perfusionIndexPct || undefined,
        spectralSnr: lockedSnapshot.spectralSnr || undefined,
        beatCount: lockedSnapshot.beatCount || undefined,
        ibisMs: extractCleanIbisFromTimestamps(lockedSnapshot.peakTimestampsMs),
      };
    }
    return null;
  }, [contextTag, inspectedId, lastSaved, lockedSnapshot, logs]);

  const inspectedComparison = useMemo(() => {
    if (!inspectedRecord) return null;
    const prior = logs.filter((item) => item.id !== inspectedRecord.id);
    return computePulseComparison(inspectedRecord, prior);
  }, [inspectedRecord, logs]);

  const avgBpm = useMemo(() => {
    if (logs.length === 0) return null;
    return Math.round(logs.reduce((a, b) => a + b.bpm, 0) / logs.length);
  }, [logs]);

  const stateLabel = lockedSnapshot
    ? isVi
      ? 'Đã khóa kết quả chính xác'
      : 'Locked · High Confidence'
    : activeResult.state === 'excellent'
      ? isVi
        ? 'Tín hiệu rất rõ'
        : 'Excellent Lock'
      : activeResult.state === 'good'
        ? isVi
          ? 'Tín hiệu tốt'
          : 'Good Lock'
        : activeResult.state === 'weak'
          ? isVi
            ? 'Đang lọc nhiễu...'
            : 'Filtering Signal...'
          : activeResult.state === 'settling'
            ? isVi
              ? 'Đang ổn định...'
              : 'Stabilizing...'
            : isVi
              ? 'Chờ chạm ngón tay'
              : 'Waiting for Fingertip';

  const contactToneColor =
    active && contactRgb.r > 0
      ? `rgb(${Math.min(255, contactRgb.r)}, ${Math.min(180, contactRgb.g)}, ${Math.min(160, contactRgb.b)})`
      : 'rgba(212, 175, 55, 0.18)';

  return (
    <div className="space-y-6 pb-8">
      <SectionHeader
        eyebrow={isVi ? 'Sinh Trắc Quang Học v2 · Auto-Lock rPPG' : 'Optical Bio-Feedback v2 · Auto-Lock rPPG'}
        title={isVi ? 'Cảm Biến Nhịp Tim & Tĩnh Tại' : 'Optical Pulse & Calm Sensor'}
        subtitle={
          isVi
            ? 'Chạm nhẹ ngón tay lên camera sau — hệ thống tự lọc nhiễu, kiểm chứng phổ tần số, tự động khóa & lưu kết quả ngay khi tín hiệu đạt độ tin cậy cao (~9–12 giây).'
            : 'Rest a fingertip on the rear camera — the engine filters noise, cross-checks spectral frequency, and automatically locks and saves once confidence peaks (~9–12s).'
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Live Capture & Oscilloscope */}
        <Panel className="space-y-5 border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] via-[#080D1A] to-[#060913] lg:col-span-7">
          {/* Top Status Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                {active && !lockedSnapshot && (
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full ${
                      activeResult.state === 'excellent' || activeResult.state === 'good'
                        ? 'bg-emerald-400/80'
                        : 'bg-amber-400/80'
                    }`}
                  />
                )}
                <span
                  className={`relative inline-flex h-2.5 w-2.5 rounded-full transition-transform duration-150 ${
                    beatFlash ? 'scale-150' : 'scale-100'
                  } ${
                    lockedSnapshot
                      ? 'bg-emerald-400'
                      : active
                        ? activeResult.state === 'excellent' || activeResult.state === 'good'
                          ? 'bg-emerald-400'
                          : 'bg-amber-400'
                        : 'bg-slate-500'
                  }`}
                />
              </span>
              <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#E5C76B]">
                {active || lockedSnapshot ? stateLabel : isVi ? 'Sẵn sàng đo tự động' : 'Ready for Auto-Scan'}
              </span>
              {active && aeLocked && (
                <span className="font-mono text-[10px] text-emerald-300/80">
                  {isVi ? '· Đã khóa phơi sáng' : '· AE Locked'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['before-sanctuary', 'after-sanctuary', 'baseline'] as const).map((ctx) => (
                <button
                  key={ctx}
                  type="button"
                  onClick={() => setContextTag(ctx)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                    contextTag === ctx
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F8E8B0]'
                      : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ctx === 'before-sanctuary'
                    ? isVi
                      ? 'Trước thiền'
                      : 'Pre-Session'
                    : ctx === 'after-sanctuary'
                      ? isVi
                        ? 'Sau thiền'
                        : 'Post-Session'
                      : isVi
                        ? 'Chuẩn sáng'
                        : 'Baseline'}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Readout with Smart Auto-Lock Ring */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            {/* Optical Lock Ring + BPM */}
            <div className="flex items-center gap-4 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/85 p-3.5 sm:col-span-6">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke={lockedSnapshot || activeResult.autoLockReady ? '#34D399' : '#D4AF37'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <div
                  className={`absolute inset-3 flex flex-col items-center justify-center rounded-full border transition-all duration-150 ${
                    beatFlash ? 'scale-105 border-emerald-300/60' : 'border-white/10'
                  }`}
                  style={{
                    background: `radial-gradient(circle, ${contactToneColor} 0%, rgba(6,9,19,0.92) 74%)`,
                  }}
                >
                  {lockedSnapshot ? (
                    <Lock className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <HeartPulse
                      className={`h-4 w-4 transition-transform duration-150 ${
                        beatFlash ? 'scale-125 text-emerald-300' : 'text-[#E5C76B]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-200">
                    {progressPct}%
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
                  {isVi ? 'Nhịp tim (BPM)' : 'Heart Rate'}
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <p className="font-mono text-4xl font-semibold tabular-nums text-[#F8E8B0]">
                    {activeResult.bpm !== null ? (
                      <OdometerNumber value={String(activeResult.bpm)} />
                    ) : (
                      '—'
                    )}
                  </p>
                  {activeResult.bpmUncertainty !== null && activeResult.bpm !== null && (
                    <span className="font-mono text-xs tabular-nums text-slate-400">
                      ±{activeResult.bpmUncertainty}
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-[10.5px] text-slate-400">
                  {activeResult.bpm !== null
                    ? isVi
                      ? `Tin cậy ${activeResult.bpmConfidencePct}% · ${activeResult.beatCount} nhịp`
                      : `${activeResult.bpmConfidencePct}% conf · ${activeResult.beatCount} beats`
                    : isVi
                      ? `${activeResult.fps} FPS · Chế độ ${autoLockEnabled ? 'tự khóa' : 'liên tục'}`
                      : `${activeResult.fps} FPS · ${autoLockEnabled ? 'Auto-lock' : 'Continuous'}`}
                </p>
              </div>
            </div>

            {/* RMSSD & Calm Index */}
            <div className="grid grid-cols-2 gap-3 sm:col-span-6">
              <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#060913]/80 p-3.5 text-center">
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
                  {isVi ? 'Biến thiên (ms)' : 'RMSSD (ms)'}
                </p>
                <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-sky-300">
                  {activeResult.rmssdMs !== null ? activeResult.rmssdMs : '—'}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                  {activeResult.perfusionIndexPct > 0
                    ? `PI ${activeResult.perfusionIndexPct.toFixed(2)}%`
                    : isVi
                      ? 'Độ tưới máu'
                      : 'Perfusion'}
                </p>
              </div>
              <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#060913]/80 p-3.5 text-center">
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
                  {isVi ? 'Chỉ số tĩnh tại' : 'Calm Index'}
                </p>
                <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-emerald-300">
                  {activeResult.calmScore !== null ? activeResult.calmScore : '—'}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                  {activeResult.spectralSnr > 0
                    ? `SNR ${activeResult.spectralSnr.toFixed(1)}×`
                    : '/100'}
                </p>
              </div>
            </div>
          </div>

          {/* Before/After Session Delta */}
          {comparison && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs">
              <span className="text-slate-300">
                {contextTag === 'after-sanctuary'
                  ? isVi
                    ? `So với lần trước thiền (${comparison.reference.bpm} BPM):`
                    : `Vs. pre-session (${comparison.reference.bpm} BPM):`
                  : isVi
                    ? `So với lần đo gần nhất (${comparison.reference.bpm} BPM):`
                    : `Vs. prior reading (${comparison.reference.bpm} BPM):`}
              </span>
              <span className="inline-flex items-center gap-3 font-mono tabular-nums">
                <span
                  className={`inline-flex items-center gap-1 ${
                    comparison.deltaBpm <= 0 ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {comparison.deltaBpm <= 0 ? (
                    <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {comparison.deltaBpm > 0 ? `+${comparison.deltaBpm}` : comparison.deltaBpm} BPM
                </span>
                <span
                  className={comparison.deltaCalm >= 0 ? 'text-emerald-300' : 'text-amber-300'}
                >
                  {isVi ? 'Tĩnh tại' : 'Calm'}{' '}
                  {comparison.deltaCalm > 0 ? `+${comparison.deltaCalm}` : comparison.deltaCalm}
                </span>
              </span>
            </div>
          )}

          {/* Oscilloscope with systolic peak dots */}
          <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/20 bg-[#050811] p-3">
            <div className="mb-2 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                {isVi ? 'Sóng mạch lọc dải thông & đỉnh tâm thu' : 'Bandpass Pulse & Systolic Peaks'}
              </span>
              <span className="font-mono tabular-nums text-slate-300">
                {activeResult.effectiveDurationSec.toFixed(1)}s · {activeResult.qualityPct}%
              </span>
            </div>
            <svg viewBox="0 0 520 112" className="h-28 w-full" role="img" aria-label={isVi ? 'Đồ thị sóng mạch' : 'Pulse waveform'}>
              <line x1="0" y1="56" x2="520" y2="56" stroke="rgba(212,175,55,0.14)" strokeDasharray="4 4" />
              <path
                d={wavePath}
                fill="none"
                stroke={
                  lockedSnapshot || activeResult.state === 'excellent' || activeResult.state === 'good'
                    ? '#34D399'
                    : '#D4AF37'
                }
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {peakDots.map((pt, i) => (
                <circle
                  key={`${pt.x.toFixed(1)}-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3"
                  fill="#F8E8B0"
                  stroke="#050811"
                  strokeWidth="1.2"
                />
              ))}
            </svg>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
              <div
                className="h-full bg-gradient-to-r from-[#D4AF37] to-emerald-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {activeResult.ibiBpm !== null && activeResult.spectralBpm !== null && (
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-500">
                <span>
                  {isVi ? 'Đỉnh thời gian (IBI)' : 'Time-domain'}: {activeResult.ibiBpm} BPM
                </span>
                <span>
                  {isVi ? 'Phổ tần số (DFT)' : 'Spectral'}: {activeResult.spectralBpm} BPM
                </span>
              </div>
            )}
          </div>

          {/* Hidden camera sampling surface */}
          <video ref={videoRef} playsInline muted className="hidden" />
          <canvas ref={canvasRef} width={64} height={48} className="hidden" />

          {cameraError && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              {cameraError}
            </div>
          )}

          {/* Actionable Guidance */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              lockedSnapshot
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : active && activeResult.contactIssue !== 'none'
                  ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                  : 'border-white/10 bg-white/[0.02] text-slate-300'
            }`}
          >
            {isVi ? activeResult.guidanceVi : activeResult.guidanceEn}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!active ? (
              <button
                type="button"
                onClick={startCapture}
                className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 py-2.5 text-xs font-semibold text-[#060913] transition hover:brightness-110"
              >
                {lockedSnapshot ? (
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                {lockedSnapshot
                  ? isVi
                    ? 'Đo lại lượt mới'
                    : 'Measure Again'
                  : isVi
                    ? 'Bắt đầu đo thông minh'
                    : 'Start Smart Scan'}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {isVi ? 'Dừng đo' : 'Stop Scan'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setAutoLockEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                autoLockEnabled
                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              {autoLockEnabled
                ? isVi
                  ? 'Tự khóa & lưu: Bật'
                  : 'Auto-lock: On'
                : isVi
                  ? 'Theo dõi liên tục'
                  : 'Continuous'}
            </button>

            {active && torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                  torchOn
                    ? 'border-[#F8E8B0]/60 bg-[#D4AF37]/20 text-[#F8E8B0]'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Flashlight className="h-3.5 w-3.5" aria-hidden="true" />
                {torchOn
                  ? isVi
                    ? 'Đèn flash: Bật'
                    : 'Torch: On'
                  : isVi
                    ? 'Đèn flash: Tắt'
                    : 'Torch: Off'}
              </button>
            )}

            {!lockedSnapshot && (
              <button
                type="button"
                disabled={activeResult.bpm === null}
                onClick={() => saveCurrentReading(activeResult, false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isVi ? 'Lưu ngay' : 'Save Now'}
              </button>
            )}
          </div>
        </Panel>

        {/* Smart Sanctuary Recommendation & Instructions */}
        <div className="space-y-5 lg:col-span-5">
          <Panel className="space-y-4 border-[#D4AF37]/25 bg-gradient-to-br from-[#0B1224] to-[#060913]">
            <div className="flex items-center gap-2 text-[#E5C76B]">
              <Wind className="h-4 w-4" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Cầu nối Buồng Cộng Hưởng' : 'Sanctuary Breath Handoff'}
              </h3>
            </div>
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#060913]/80 p-3.5">
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
                {isVi ? 'Nhịp thở đề xuất' : 'Recommended Cadence'}
              </p>
              <p className="mt-1 font-display text-xl font-semibold text-[#F8E8B0]">
                {isVi ? activeResult.cadenceLabelVi : activeResult.cadenceLabelEn}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                {isVi
                  ? `Tần số cộng hưởng: hành ${batTu ? favorableElement : activeResult.recommendedElementHint} (chuẩn 432Hz)`
                  : `Resonance tuning: ${batTu ? favorableElement : activeResult.recommendedElementHint} (432Hz family)`}
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenSanctuary}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/25"
            >
              <Waves className="h-4 w-4" aria-hidden="true" />
              {isVi ? 'Mở Buồng Cộng Hưởng theo nhịp này' : 'Open Sanctuary with This Preset'}
            </button>
          </Panel>

          <Panel className="space-y-3">
            <div className="flex items-center gap-2 text-[#E5C76B]">
              <HeartPulse className="h-4 w-4" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Cơ chế đo tự động chuẩn xác' : 'How Smart Auto-Lock Works'}
              </h3>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                {isVi
                  ? '• Tự động khởi động lại bộ đếm khi bạn nhấc và đặt lại đầu ngón tay để loại bỏ hoàn toàn nhiễu cũ.'
                  : '• Automatically resets the window whenever your fingertip lifts so stale frames never skew results.'}
              </li>
              <li>
                {isVi
                  ? '• Kết hợp hai thuật toán độc lập (đỉnh nội suy dưới khung hình + phổ tần số DFT) để chống đếm đôi nhịp.'
                  : '• Dual-method fusion (sub-frame peak interpolation + DFT spectral check) prevents double counting.'}
              </li>
              <li>
                {isVi
                  ? '• Khi độ tin cậy vượt 80% ổn định, máy tự động rung nhẹ, lưu kết quả và tắt đèn flash tiết kiệm pin.'
                  : '• Once confidence locks above 80%, the sensor gently vibrates, saves, and powers off the torch.'}
              </li>
              <li className="text-slate-400">
                {isVi
                  ? '• Mọi khung hình chỉ xử lý tức thì trong RAM trên thiết bị. Chỉ phục vụ thư giãn, không thay thế thiết bị y tế.'
                  : '• Processed strictly in RAM on-device. For mindfulness & wellness only, not medical diagnosis.'}
              </li>
            </ul>
          </Panel>
        </div>
      </div>

      {/* Executive Pulse Result Dossier (auto-shown after lock or clicking any saved reading) */}
      {inspectedRecord && !active && (
        <BioPulseResultPanel
          record={inspectedRecord}
          history={logs.filter((item) => item.id !== inspectedRecord.id)}
          comparison={inspectedComparison}
          favorableElement={batTu ? favorableElement : activeResult.recommendedElementHint}
          lang={lang}
          onOpenSanctuary={handleOpenSanctuary}
          onMeasureAgain={() => {
            setInspectedId(null);
            void startCapture();
          }}
          onCloseInspect={() => setInspectedId(null)}
        />
      )}

      {/* History + Pre/Post Impact + Dual-metric Trend */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Nhật ký nhịp tĩnh tại gần đây' : 'Recent Calm Readings'}
            </h3>
            {avgBpm !== null && (
              <span className="font-mono text-xs text-slate-400">
                {isVi ? `· TB ${avgBpm} BPM` : `· Avg ${avgBpm} BPM`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {sparklinePaths && (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="font-mono text-[10px] text-slate-500">
                  {sparklinePaths.minBpm}–{sparklinePaths.maxBpm}
                </span>
                <svg viewBox="0 0 180 38" className="h-8 w-36" aria-hidden="true">
                  <path
                    d={sparklinePaths.calmPath}
                    fill="none"
                    stroke="rgba(52,211,153,0.65)"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                    strokeLinecap="round"
                  />
                  <path
                    d={sparklinePaths.bpmPath}
                    fill="none"
                    stroke="#D4AF37"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}
            {logs.length > 0 && (
              <button
                type="button"
                onClick={handleClearLogs}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-400 hover:border-rose-400/40 hover:text-rose-200"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                {isVi ? 'Xóa lịch sử' : 'Clear'}
              </button>
            )}
          </div>
        </div>

        {/* Pre vs Post Sanctuary Average Impact */}
        {sessionImpact && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] px-4 py-2.5 text-xs">
            <span className="text-slate-200">
              {isVi
                ? `Hiệu quả trung bình Trước → Sau thiền (${sessionImpact.preCount}/${sessionImpact.postCount} phiên):`
                : `Average Pre → Post Sanctuary Shift (${sessionImpact.preCount}/${sessionImpact.postCount} logs):`}
            </span>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span className={sessionImpact.deltaBpm <= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                {sessionImpact.preAvgBpm} → {sessionImpact.postAvgBpm} BPM (
                {sessionImpact.deltaBpm > 0 ? `+${sessionImpact.deltaBpm}` : sessionImpact.deltaBpm})
              </span>
              <span className={sessionImpact.deltaCalm >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                {isVi ? 'Tĩnh tại' : 'Calm'} {sessionImpact.deltaCalm > 0 ? `+${sessionImpact.deltaCalm}` : sessionImpact.deltaCalm}
              </span>
            </div>
          </div>
        )}

        {/* History Filter Row */}
        {logs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'before-sanctuary', 'after-sanctuary', 'baseline'] as const).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                onClick={() => setHistoryFilter(filterKey)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                  historyFilter === filterKey
                    ? 'border-[#D4AF37]/55 bg-[#D4AF37]/15 text-[#F8E8B0]'
                    : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-200'
                }`}
              >
                {filterKey === 'all'
                  ? isVi ? `Tất cả (${logs.length})` : `All (${logs.length})`
                  : filterKey === 'before-sanctuary'
                    ? isVi ? 'Trước thiền' : 'Pre-Session'
                    : filterKey === 'after-sanctuary'
                      ? isVi ? 'Sau thiền' : 'Post-Session'
                      : isVi ? 'Chuẩn sáng' : 'Baseline'}
              </button>
            ))}
            <span className="ml-auto hidden font-mono text-[10px] text-slate-500 sm:inline">
              {isVi ? 'Chạm vào thẻ để mở báo cáo chi tiết' : 'Click any reading to inspect full dossier'}
            </span>
          </div>
        )}

        {logs.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#060913]/60 p-4 text-xs text-slate-400">
            <CameraOff className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>
              {isVi
                ? 'Chưa có phiên đo nào được lưu. Bắt đầu một lượt đo thông minh để xem báo cáo phân tích chuyên sâu & xu hướng trước/sau thiền.'
                : 'No readings saved yet. Start a smart scan to unlock detailed pulse dossiers and pre/post trends.'}
            </span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-[#060913]/60 p-4 text-xs text-slate-400">
            {isVi ? 'Chưa có phiên đo nào thuộc nhóm lọc này.' : 'No readings match this context filter yet.'}
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredLogs.slice(0, 8).map((item) => {
              const isSelected = inspectedRecord?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setInspectedId(item.id)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#D4AF37]/65 bg-[#D4AF37]/10'
                      : 'border-white/10 bg-[#060913]/75 hover:border-[#D4AF37]/35 hover:bg-[#0B1224]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-xl font-semibold tabular-nums text-[#F8E8B0]">
                      {item.bpm}
                      {item.uncertaintyBpm ? (
                        <span className="ml-1 text-[10px] font-normal text-slate-400">
                          ±{item.uncertaintyBpm}
                        </span>
                      ) : null}{' '}
                      <span className="text-[11px] font-normal text-slate-400">BPM</span>
                    </span>
                    <span className="font-mono text-xs text-emerald-300">{item.calmScore}/100</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {item.context === 'before-sanctuary'
                      ? isVi ? 'Trước thiền' : 'Pre-session'
                      : item.context === 'after-sanctuary'
                        ? isVi ? 'Sau thiền' : 'Post-session'
                        : isVi ? 'Chuẩn sáng' : 'Baseline'}
                    {item.rmssdMs !== null ? ` · RMSSD ${item.rmssdMs}ms` : ''}
                    {item.autoLocked ? (isVi ? ' · Tự khóa' : ' · Auto') : ''}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {new Date(item.createdAt).toLocaleString(isVi ? 'vi-VN' : 'en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
