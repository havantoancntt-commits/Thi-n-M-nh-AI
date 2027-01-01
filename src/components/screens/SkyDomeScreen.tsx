import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  LocateFixed,
  Navigation,
  Orbit,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { showVisualToast } from '../ui/LuxuryEffects';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  buildArHorizonTapeTicks,
  computeCameraElevationDeg,
  computeSkyDomeSnapshot,
  computeTargetGuidance,
  formatAltitudeBandLabel,
  formatCompassDirectionLabel,
  projectAltAzToArViewport,
  projectAltAzToDome,
  type SkyPlanetBody,
  type SkyPlanetId,
} from '../../lib/calculations/skyDome';
import {
  applyMagneticDeclination,
  computeTiltCompensatedHeading,
  createCompassFilterState,
  estimateMagneticDeclinationDeg,
  stepCircularHeadingFilter,
} from '../../lib/calculations/compassSensor';
import { normalizeDeg360 } from '../../lib/calculations/solarCompass';
import type { BirthProfile, Language, ScreenId } from '../../lib/types';

type ViewMode = 'dome2d' | 'ar';

// Deterministic subtle background starfield for virtual AR sky & low-light fallback
const AMBIENT_STARS = Array.from({ length: 42 }, (_, i) => {
  const seed = (i * 9301 + 49297) % 233280;
  const seed2 = (i * 4231 + 17891) % 233280;
  return {
    id: i,
    x: ((seed / 233280) * 100).toFixed(1),
    y: ((seed2 / 233280) * 78).toFixed(1),
    size: i % 5 === 0 ? 2.1 : i % 3 === 0 ? 1.5 : 1,
    opacity: (0.28 + (i % 7) * 0.08).toFixed(2),
  };
});

export function SkyDomeScreen({
  lang,
  birth,
  natal,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile | null;
  natal: NatalChart | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const filterRef = useRef(createCompassFilterState(180));
  const altSmoothRef = useRef<number>(28);
  const dragRef = useRef<{ x: number; y: number; startAz: number; startAlt: number } | null>(null);

  const defaultLat = birth?.latitude ?? 21.0285;
  const defaultLon = birth?.longitude ?? 105.8542;

  const [coords, setCoords] = useState<{ lat: number; lon: number; label: string }>({
    lat: defaultLat,
    lon: defaultLon,
    label: birth?.birthPlace || (isVi ? 'Hà Nội (mặc định)' : 'Hanoi (default)'),
  });
  const [now, setNow] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('dome2d');
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraLive, setCameraLive] = useState(false);
  const [sensorOn, setSensorOn] = useState(false);
  const [showSliders, setShowSliders] = useState(false);
  const [viewAzDeg, setViewAzDeg] = useState(180);
  const [viewAltDeg, setViewAltDeg] = useState(28);
  const [selectedId, setSelectedId] = useState<SkyPlanetId>('sun');

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const declinationDeg = useMemo(
    () => estimateMagneticDeclinationDeg(coords.lat, coords.lon),
    [coords.lat, coords.lon]
  );

  const snapshot = useMemo(
    () =>
      computeSkyDomeSnapshot({
        date: now,
        latitude: coords.lat,
        longitude: coords.lon,
        natal,
      }),
    [coords.lat, coords.lon, natal, now]
  );

  const selectedPlanet: SkyPlanetBody =
    snapshot.planets.find((p) => p.id === selectedId) ?? snapshot.dominantSkyPlanet;

  const viewDir = useMemo(() => formatCompassDirectionLabel(viewAzDeg, isVi), [isVi, viewAzDeg]);
  const altBand = useMemo(() => formatAltitudeBandLabel(viewAltDeg, isVi), [isVi, viewAltDeg]);
  const horizonTicks = useMemo(
    () => buildArHorizonTapeTicks(viewAzDeg, 72, isVi),
    [isVi, viewAzDeg]
  );
  const guidance = useMemo(
    () =>
      computeTargetGuidance({
        targetAzDeg: selectedPlanet.azimuthDeg,
        targetAltDeg: selectedPlanet.altitudeDeg,
        viewAzDeg,
        viewAltDeg,
        isVi,
      }),
    [isVi, selectedPlanet.altitudeDeg, selectedPlanet.azimuthDeg, viewAltDeg, viewAzDeg]
  );

  // Attach MediaStream reliably AFTER <video> element mounts (fixes pitch-black AR bug)
  useEffect(() => {
    if (viewMode !== 'ar' || !cameraOn || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    video
      .play()
      .then(() => {
        if (video.readyState >= 2) setCameraLive(true);
      })
      .catch(() => {});
  }, [cameraOn, viewMode]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraLive(false);
    setCameraOn(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const requestGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showVisualToast({
        message: isVi ? 'Thiết bị không hỗ trợ GPS.' : 'Geolocation unavailable.',
        tone: 'gold',
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
          label: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
        });
        showVisualToast({
          message: isVi ? 'Đã khóa tọa độ GPS thực tế cho vòm sao.' : 'GPS coordinates locked to sky dome.',
          tone: 'gold',
        });
      },
      () => {
        showVisualToast({
          message: isVi
            ? 'Không lấy được GPS — đang giữ vị trí hiện tại.'
            : 'GPS unavailable — keeping current location.',
          tone: 'gold',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [isVi]);

  const toggleCameraAr = useCallback(async () => {
    if (cameraOn) {
      stopCamera();
      return;
    }
    setViewMode('ar');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showVisualToast({
        message: isVi
          ? 'Chưa mở được camera — đang hiển thị Bầu trời ảo 360°.'
          : 'Camera unavailable — showing interactive 360° virtual sky.',
        tone: 'gold',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraLive(false);
      setCameraOn(true);
    } catch {
      stopCamera();
      showVisualToast({
        message: isVi
          ? 'Không có quyền camera — bạn vẫn kéo xoay Bầu trời ảo 360° mượt mà.'
          : 'Camera permission denied — interactive 360° sky remains active.',
        tone: 'gold',
      });
    }
  }, [cameraOn, isVi, stopCamera]);

  const toggleSensors = useCallback(async () => {
    if (sensorOn) {
      setSensorOn(false);
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      showVisualToast({
        message: isVi ? 'Thiết bị không có cảm biến hướng.' : 'Orientation sensors unavailable.',
        tone: 'gold',
      });
      return;
    }
    const doe = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof doe.requestPermission === 'function') {
      try {
        const perm = await doe.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }
    setViewMode('ar');
    setSensorOn(true);
    showVisualToast({
      message: isVi ? 'Đã bật xoay hướng AR theo điện thoại.' : 'Live AR phone tracking enabled.',
      tone: 'gold',
    });
  }, [isVi, sensorOn]);

  useEffect(() => {
    if (!sensorOn) return;
    let lastTs = performance.now();
    const startTs = lastTs;
    let hasAbsolute = false;
    const supportsAbsolute =
      typeof window !== 'undefined' && 'ondeviceorientationabsolute' in window;

    const processOrient = (e: DeviceOrientationEvent, isAbsoluteEvent: boolean) => {
      const wk =
        (e as unknown as { webkitCompassHeading?: number | null }).webkitCompassHeading ?? null;
      const hasWebkit = typeof wk === 'number' && Number.isFinite(wk);
      if (isAbsoluteEvent) {
        hasAbsolute = true;
      } else if (hasAbsolute && !hasWebkit) {
        return;
      } else if (!hasWebkit && supportsAbsolute && performance.now() - startTs < 650) {
        return;
      }

      const magHeading = computeTiltCompensatedHeading({
        alpha: e.alpha,
        beta: e.beta,
        gamma: e.gamma,
        screenAngleDeg: window.screen?.orientation?.angle ?? 0,
        webkitCompassHeading: wk,
        mode: 'ar',
      });
      if (magHeading === null) return;
      const trueHeading = applyMagneticDeclination(magHeading, declinationDeg);
      const t = performance.now();
      const dt = Math.max(0.016, Math.min(0.25, (t - lastTs) / 1000));
      lastTs = t;
      filterRef.current = stepCircularHeadingFilter(filterRef.current, trueHeading, dt);
      setViewAzDeg(Math.round(filterRef.current.headingDeg));

      const elev = computeCameraElevationDeg(e.beta, e.gamma);
      if (elev !== null) {
        altSmoothRef.current = altSmoothRef.current + (elev - altSmoothRef.current) * 0.22;
        setViewAltDeg(Math.round(altSmoothRef.current));
      }
    };

    const absHandler = (evt: Event) => processOrient(evt as DeviceOrientationEvent, true);
    const stdHandler = (evt: Event) => processOrient(evt as DeviceOrientationEvent, false);
    if (supportsAbsolute) {
      window.addEventListener('deviceorientationabsolute', absHandler, true);
    }
    window.addEventListener('deviceorientation', stdHandler, true);
    return () => {
      if (supportsAbsolute) {
        window.removeEventListener('deviceorientationabsolute', absHandler, true);
      }
      window.removeEventListener('deviceorientation', stdHandler, true);
    };
  }, [declinationDeg, sensorOn]);

  const aimAt = useCallback((az: number, alt: number, switchToAr = true) => {
    const cleanAz = Math.round(normalizeDeg360(az));
    const cleanAlt = Math.max(-15, Math.min(88, Math.round(alt)));
    filterRef.current = createCompassFilterState(cleanAz);
    altSmoothRef.current = cleanAlt;
    setViewAzDeg(cleanAz);
    setViewAltDeg(cleanAlt);
    if (switchToAr) setViewMode('ar');
  }, []);

  const focusPlanet = useCallback(
    (planet: SkyPlanetBody) => {
      setSelectedId(planet.id);
      aimAt(planet.azimuthDeg, Math.max(0, planet.altitudeDeg), true);
    },
    [aimAt]
  );

  // Smooth drag-to-pan directly inside the AR viewfinder (mouse & touch)
  const onArPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (sensorOn) setSensorOn(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, startAz: viewAzDeg, startAlt: viewAltDeg };
  };

  const onArPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    const nextAz = normalizeDeg360(dragRef.current.startAz - dx * 0.24);
    const nextAlt = Math.max(-15, Math.min(88, dragRef.current.startAlt + dy * 0.22));
    setViewAzDeg(Math.round(nextAz));
    setViewAltDeg(Math.round(nextAlt));
  };

  const onArPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  // Pre-compute ecliptic polyline points projected onto AR screen
  const eclipticPathPoints = useMemo(() => {
    const pts: string[] = [];
    for (const zp of snapshot.zodiacPoints) {
      const proj = projectAltAzToArViewport({
        targetAzDeg: zp.azimuthDeg,
        targetAltDeg: zp.altitudeDeg,
        viewAzDeg,
        viewAltDeg,
      });
      if (proj.xPct >= -15 && proj.xPct <= 115 && proj.yPct >= -15 && proj.yPct <= 115) {
        pts.push(`${proj.xPct.toFixed(1)},${proj.yPct.toFixed(1)}`);
      }
    }
    return pts.length >= 2 ? pts.join(' ') : null;
  }, [snapshot.zodiacPoints, viewAltDeg, viewAzDeg]);

  const horizonProj = projectAltAzToArViewport({
    targetAzDeg: viewAzDeg,
    targetAltDeg: 0,
    viewAzDeg,
    viewAltDeg,
  });
  const alt30Proj = projectAltAzToArViewport({
    targetAzDeg: viewAzDeg,
    targetAltDeg: 30,
    viewAzDeg,
    viewAltDeg,
  });
  const alt60Proj = projectAltAzToArViewport({
    targetAzDeg: viewAzDeg,
    targetAltDeg: 60,
    viewAzDeg,
    viewAltDeg,
  });

  const domeRadius = 128;

  return (
    <div className="space-y-5 pb-8">
      <SectionHeader
        eyebrow={isVi ? 'Thiên Văn Thực Tại · AR + GPS + Natal Transit' : 'Live Astronomy · AR + GPS + Natal Transits'}
        title={isVi ? 'Vòm Sao Thực Tại AR' : 'AR Sky Dome & Live Transits'}
        subtitle={
          isVi
            ? 'Quan sát vị trí thực của 7 hành tinh cổ điển và Hoàng Đạo trên bầu trời quanh bạn — kéo trực tiếp khung ngắm hoặc bật camera để định vị tức thì.'
            : 'Explore real-time positions of the 7 classical planets and Zodiac ring overhead — drag directly on the sky view or overlay your live camera.'
        }
      />

      {/* Mode Switch & Compact Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#D4AF37]/25 bg-[#060913]/85 p-1">
            <button
              type="button"
              data-testid="skydome-mode-dome2d"
              onClick={() => setViewMode('dome2d')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition cursor-pointer ${
                viewMode === 'dome2d'
                  ? 'bg-[#D4AF37] text-[#060913]'
                  : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              {isVi ? 'Vòm Sao 2D' : '2D Dome'}
            </button>
            <button
              type="button"
              data-testid="skydome-mode-ar"
              onClick={() => setViewMode('ar')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition cursor-pointer ${
                viewMode === 'ar'
                  ? 'bg-[#D4AF37] text-[#060913]'
                  : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              {isVi ? 'Khung ngắm AR' : 'AR View'}
            </button>
          </div>

          <button
            type="button"
            data-testid="skydome-camera-btn"
            onClick={() => void toggleCameraAr()}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition cursor-pointer ${
              cameraOn
                ? 'border-[#E5C76B] bg-[#D4AF37]/20 text-[#F8E8B0]'
                : 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E5C76B] hover:bg-[#D4AF37]/20'
            }`}
          >
            {cameraOn ? (
              <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{cameraOn ? (isVi ? 'Tắt Camera' : 'Stop Camera') : isVi ? 'Camera thực' : 'Live Camera'}</span>
          </button>

          <button
            type="button"
            data-testid="skydome-sensor-btn"
            onClick={() => void toggleSensors()}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition cursor-pointer ${
              sensorOn
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sensorOn ? (isVi ? 'Đang bám hướng' : 'Tracking') : isVi ? 'Theo máy' : 'Gyro'}</span>
          </button>

          <button
            type="button"
            onClick={requestGps}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-slate-200 transition hover:bg-white/10 cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>{isVi ? 'GPS' : 'GPS'}</span>
          </button>
        </div>

        <span className="font-mono text-[11px] text-slate-400">
          {coords.label} · {snapshot.visibleCount}/7 {isVi ? 'trên chân trời' : 'above horizon'}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Interactive Observatory Viewport */}
        <Panel className="space-y-3.5 border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] to-[#050811] p-3.5 sm:p-5 lg:col-span-7">
          {viewMode === 'ar' ? (
            <div className="space-y-3">
              <div
                data-testid="skydome-ar-viewport"
                onPointerDown={onArPointerDown}
                onPointerMove={onArPointerMove}
                onPointerUp={onArPointerUp}
                onPointerCancel={onArPointerUp}
                style={{ touchAction: 'none' }}
                className="relative h-[400px] sm:h-[430px] select-none overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[radial-gradient(ellipse_at_50%_15%,#162447_0%,#080F22_52%,#04070F_100%)] cursor-grab active:cursor-grabbing"
              >
                {/* Live Rear Camera Layer (always reliably attached via useEffect) */}
                {cameraOn && (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedData={() => setCameraLive(true)}
                    onPlaying={() => setCameraLive(true)}
                    className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
                      cameraLive ? 'opacity-85' : 'opacity-0'
                    }`}
                  />
                )}

                {/* Ambient Starfield & Atmospheric Depth (visible when virtual sky or dim indoors) */}
                <div
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                    cameraLive ? 'opacity-25' : 'opacity-100'
                  }`}
                >
                  {AMBIENT_STARS.map((s) => (
                    <span
                      key={s.id}
                      className="absolute rounded-full bg-[#F8E8B0]"
                      style={{
                        left: `${s.x}%`,
                        top: `${s.y}%`,
                        width: `${s.size}px`,
                        height: `${s.size}px`,
                        opacity: Number(s.opacity),
                      }}
                    />
                  ))}
                  {/* Soft horizon twilight glow */}
                  {horizonProj.yPct >= 0 && horizonProj.yPct <= 115 && (
                    <div
                      className="absolute inset-x-0 h-36 -translate-y-1/2 bg-gradient-to-t from-[#1E3A5F]/35 via-[#D4AF37]/10 to-transparent"
                      style={{ top: `${horizonProj.yPct}%` }}
                    />
                  )}
                </div>

                {/* Subtle Vignette */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060913]/75 via-transparent to-[#060913]/85" />

                {/* Horizon Line, Elevation Guides & Ecliptic Arc */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  {eclipticPathPoints && (
                    <polyline
                      points={eclipticPathPoints}
                      fill="none"
                      stroke="rgba(229,199,107,0.34)"
                      strokeWidth="0.45"
                      strokeDasharray="1.6 1.6"
                    />
                  )}
                  {alt30Proj.yPct >= 4 && alt30Proj.yPct <= 96 && (
                    <line
                      x1="6"
                      x2="94"
                      y1={alt30Proj.yPct}
                      y2={alt30Proj.yPct}
                      stroke="rgba(248,232,176,0.14)"
                      strokeWidth="0.28"
                      strokeDasharray="1.2 1.8"
                    />
                  )}
                  {alt60Proj.yPct >= 4 && alt60Proj.yPct <= 96 && (
                    <line
                      x1="12"
                      x2="88"
                      y1={alt60Proj.yPct}
                      y2={alt60Proj.yPct}
                      stroke="rgba(248,232,176,0.14)"
                      strokeWidth="0.28"
                      strokeDasharray="1.2 1.8"
                    />
                  )}
                  {horizonProj.yPct >= 0 && horizonProj.yPct <= 100 && (
                    <line
                      x1="0"
                      x2="100"
                      y1={horizonProj.yPct}
                      y2={horizonProj.yPct}
                      stroke="rgba(212,175,55,0.52)"
                      strokeWidth="0.4"
                    />
                  )}
                </svg>

                {/* Altitude & Horizon Labels */}
                {alt30Proj.yPct >= 14 && alt30Proj.yPct <= 86 && (
                  <span
                    className="pointer-events-none absolute left-3 -translate-y-1/2 font-mono text-[9.5px] text-[#F8E8B0]/50"
                    style={{ top: `${alt30Proj.yPct}%` }}
                  >
                    +30°
                  </span>
                )}
                {alt60Proj.yPct >= 14 && alt60Proj.yPct <= 86 && (
                  <span
                    className="pointer-events-none absolute left-3 -translate-y-1/2 font-mono text-[9.5px] text-[#F8E8B0]/50"
                    style={{ top: `${alt60Proj.yPct}%` }}
                  >
                    +60°
                  </span>
                )}
                {horizonProj.yPct >= 14 && horizonProj.yPct <= 88 && (
                  <span
                    className="pointer-events-none absolute right-3 -translate-y-full pb-1 font-mono text-[10px] font-medium text-[#E5C76B]/85"
                    style={{ top: `${horizonProj.yPct}%` }}
                  >
                    {isVi ? 'Chân trời 0°' : 'Horizon 0°'}
                  </span>
                )}

                {/* World-Fixed Top Compass Azimuth Ribbon */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-11 overflow-hidden border-b border-[#D4AF37]/25 bg-[#060913]/65 backdrop-blur-sm">
                  {horizonTicks.map((tick) => (
                    <div
                      key={tick.markDeg}
                      className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                      style={{ left: `${tick.leftPct}%` }}
                    >
                      {tick.label && (
                        <span
                          className={`mb-0.5 font-mono text-[10px] ${
                            tick.isCardinal
                              ? 'font-semibold text-[#F8E8B0]'
                              : 'text-slate-300/80'
                          }`}
                        >
                          {tick.label}
                        </span>
                      )}
                      <span
                        className={`block w-px ${
                          tick.isCardinal
                            ? 'h-3 bg-[#F8E8B0]'
                            : 'h-1.5 bg-[#D4AF37]/45'
                        }`}
                      />
                    </div>
                  ))}
                  <span className="absolute bottom-0 left-1/2 h-3.5 w-0.5 -translate-x-1/2 bg-[#F8E8B0]" />
                </div>

                {/* Live Status Chip (Top-Left) */}
                <div className="pointer-events-none absolute left-3 top-14 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#060913]/75 px-2.5 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-md">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      cameraLive ? 'bg-emerald-400' : 'bg-[#E5C76B]'
                    }`}
                  />
                  <span>
                    {cameraLive
                      ? isVi
                        ? 'Camera AR thực'
                        : 'Live AR camera'
                      : cameraOn
                        ? isVi
                          ? 'Đang mở camera…'
                          : 'Starting camera…'
                        : isVi
                          ? 'Bầu trời ảo 360°'
                          : '360° Virtual sky'}
                  </span>
                </div>

                {/* Inset Mini Sky Radar (Top-Right) */}
                <button
                  type="button"
                  onClick={() => setViewMode('dome2d')}
                  title={isVi ? 'Chạm để mở toàn cảnh Vòm Sao 2D' : 'Tap to open full 2D Sky Dome'}
                  aria-label={isVi ? 'Bản đồ radar thu nhỏ' : 'Mini sky radar'}
                  className="absolute right-3 top-14 flex h-16 w-16 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#060913]/80 backdrop-blur-md transition hover:border-[#F8E8B0] cursor-pointer"
                >
                  <svg viewBox="-34 -34 68 68" className="h-full w-full p-0.5">
                    <circle cx="0" cy="0" r="28" fill="none" stroke="rgba(212,175,55,0.3)" strokeWidth="1" />
                    <circle cx="0" cy="0" r="14" fill="none" stroke="rgba(212,175,55,0.18)" strokeWidth="0.7" strokeDasharray="2 2" />
                    {snapshot.planets.map((p) => {
                      const pt = projectAltAzToDome({
                        altitudeDeg: p.altitudeDeg,
                        azimuthDeg: p.azimuthDeg,
                        radius: 26,
                      });
                      const isSel = p.id === selectedId;
                      return (
                        <circle
                          key={p.id}
                          cx={pt.x}
                          cy={pt.y}
                          r={isSel ? 3.2 : p.isVisible ? 2 : 1.2}
                          fill={isSel ? '#F8E8B0' : p.isVisible ? p.colorHex : '#64748B'}
                        />
                      );
                    })}
                    {(() => {
                      const look = projectAltAzToDome({
                        altitudeDeg: viewAltDeg,
                        azimuthDeg: viewAzDeg,
                        radius: 26,
                      });
                      return (
                        <circle
                          cx={look.x}
                          cy={look.y}
                          r="4.5"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="1.2"
                        />
                      );
                    })()}
                  </svg>
                </button>

                {/* Center Brass Observatory Reticle + Off-screen Target Pointer */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                  <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-[#D4AF37]/25">
                    <Crosshair
                      className={`h-8 w-8 transition-colors ${
                        guidance.inCenter ? 'text-emerald-300' : 'text-[#E5C76B]/70'
                      }`}
                      aria-hidden="true"
                    />
                    {!guidance.inCenter && (
                      <div
                        className="absolute inset-0 flex items-center justify-end"
                        style={{ transform: `rotate(${guidance.pointerAngleDeg}deg)` }}
                      >
                        <Navigation
                          className="-mr-2.5 h-4 w-4 fill-[#F8E8B0] text-[#F8E8B0] drop-shadow-[0_0_6px_rgba(248,232,176,0.8)]"
                          style={{ transform: 'rotate(90deg)' }}
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Projected Zodiac Markers */}
                {snapshot.zodiacPoints.map((zp) => {
                  const proj = projectAltAzToArViewport({
                    targetAzDeg: zp.azimuthDeg,
                    targetAltDeg: zp.altitudeDeg,
                    viewAzDeg,
                    viewAltDeg,
                  });
                  if (!proj.inView) return null;
                  return (
                    <span
                      key={zp.sign.index}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-xs text-[#E5C76B]/60"
                      style={{ left: `${proj.xPct}%`, top: `${proj.yPct}%` }}
                    >
                      {zp.sign.symbol}
                    </span>
                  );
                })}

                {/* Projected Classical Planets */}
                {snapshot.planets.map((p) => {
                  const proj = projectAltAzToArViewport({
                    targetAzDeg: p.azimuthDeg,
                    targetAltDeg: p.altitudeDeg,
                    viewAzDeg,
                    viewAltDeg,
                  });
                  if (!proj.inView) return null;
                  const activeTransit = snapshot.transits.some((t) => t.skyPlanet === p.id);
                  const isSel = selectedId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium backdrop-blur-md transition cursor-pointer ${
                        isSel
                          ? 'z-20 scale-110 border-[#F8E8B0] bg-[#D4AF37]/30 text-[#F8E8B0] shadow-[0_0_18px_rgba(212,175,55,0.45)]'
                          : activeTransit
                            ? 'z-10 border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                            : 'border-white/25 bg-[#060913]/80 text-slate-100 hover:border-[#D4AF37]/50'
                      }`}
                      style={{ left: `${proj.xPct}%`, top: `${proj.yPct}%` }}
                    >
                      <span style={{ color: p.colorHex }}>{p.symbol}</span>
                      <span>{isVi ? p.nameVi.replace('Sao ', '') : p.nameEn}</span>
                    </button>
                  );
                })}

                {/* Smart Target Guidance Pill (above bottom bar) */}
                <div className="absolute bottom-11 left-3 right-3 flex items-center justify-center">
                  <div
                    className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] backdrop-blur-md ${
                      guidance.inCenter
                        ? 'border-emerald-400/45 bg-emerald-500/18 text-emerald-100'
                        : 'border-[#D4AF37]/35 bg-[#060913]/85 text-slate-100'
                    }`}
                  >
                    <span style={{ color: selectedPlanet.colorHex }}>{selectedPlanet.symbol}</span>
                    <span className="truncate font-medium">
                      {isVi ? selectedPlanet.nameVi : selectedPlanet.nameEn}: {guidance.hintText}
                    </span>
                    {!guidance.inCenter && (
                      <button
                        type="button"
                        data-testid="skydome-center-target-btn"
                        onClick={() => focusPlanet(selectedPlanet)}
                        className="shrink-0 rounded-full bg-[#D4AF37] px-2 py-0.5 text-[10px] font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer"
                      >
                        {isVi ? 'Đưa vào tâm' : 'Center'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Human-Readable Bottom HUD Bar */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-white/10 bg-[#060913]/80 px-3.5 py-2 text-[11px] backdrop-blur-md">
                  <span className="font-medium text-[#F8E8B0]">
                    {viewDir.full} · <span className="font-mono tabular-nums">{viewDir.deg}°</span>
                  </span>
                  <span className="hidden text-[10px] text-slate-400 sm:inline">
                    {isVi ? 'Kéo màn hình để xoay bầu trời' : 'Drag to pan across the sky'}
                  </span>
                  <span className="font-medium text-sky-200">
                    {altBand} · <span className="font-mono tabular-nums">{Math.round(viewAltDeg)}°</span>
                  </span>
                </div>
              </div>

              {/* 1-Tap Quick Aim Bar (Replaces ugly giant sliders as primary control) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['sun', 'moon', snapshot.dominantSkyPlanet.id] as SkyPlanetId[])
                    .filter((id, idx, arr) => arr.indexOf(id) === idx)
                    .map((id) => {
                      const p = snapshot.planets.find((item) => item.id === id);
                      if (!p) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => focusPlanet(p)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 text-[11px] font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer"
                        >
                          <Target className="h-3 w-3 text-[#E5C76B]" aria-hidden="true" />
                          <span>
                            {p.symbol} {isVi ? p.nameVi.replace('Sao ', '') : p.nameEn}
                          </span>
                        </button>
                      );
                    })}

                  {[
                    { deg: 0, label: isVi ? 'B' : 'N' },
                    { deg: 90, label: isVi ? 'Đ' : 'E' },
                    { deg: 180, label: isVi ? 'N' : 'S' },
                    { deg: 270, label: isVi ? 'T' : 'W' },
                  ].map((dir) => (
                    <button
                      key={dir.deg}
                      type="button"
                      onClick={() => aimAt(dir.deg, 25, true)}
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-white/12 bg-white/[0.03] px-2 font-mono text-[11px] font-medium text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="skydome-toggle-sliders"
                  onClick={() => setShowSliders((s) => !s)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 text-[11px] text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  <span>{isVi ? 'Tinh chỉnh' : 'Fine-tune'}</span>
                  {showSliders ? (
                    <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Optional Collapsible Precision Sliders */}
              {showSliders && (
                <div className="grid gap-3 rounded-xl border border-white/10 bg-[#060913]/75 p-3 sm:grid-cols-2">
                  <label className="space-y-1.5 text-[11px] text-slate-300">
                    <div className="flex justify-between">
                      <span>{isVi ? 'Hướng ngang' : 'Azimuth'}</span>
                      <span className="font-mono text-[#F8E8B0]">
                        {viewDir.full} · {viewDir.deg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={viewAzDeg}
                      onChange={(e) => setViewAzDeg(Number(e.target.value))}
                      className="w-full accent-[#D4AF37]"
                    />
                  </label>
                  <label className="space-y-1.5 text-[11px] text-slate-300">
                    <div className="flex justify-between">
                      <span>{isVi ? 'Góc ngẩng' : 'Altitude'}</span>
                      <span className="font-mono text-sky-200">
                        {altBand} · {Math.round(viewAltDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-15}
                      max={88}
                      value={viewAltDeg}
                      onChange={(e) => setViewAltDeg(Number(e.target.value))}
                      className="w-full accent-[#D4AF37]"
                    />
                  </label>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#D4AF37]/20 bg-[#050811] p-4">
              <svg
                viewBox="-165 -165 330 330"
                className="w-full max-w-[360px] select-none"
                role="img"
                aria-label={isVi ? 'Bản đồ vòm sao 2D' : '2D Stereographic Sky Dome'}
              >
                <defs>
                  <radialGradient id="domeBg" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#101A36" />
                    <stop offset="75%" stopColor="#070C1B" />
                    <stop offset="100%" stopColor="#04070F" />
                  </radialGradient>
                </defs>
                <circle
                  cx="0"
                  cy="0"
                  r={domeRadius + 6}
                  fill="url(#domeBg)"
                  stroke="rgba(212,175,55,0.4)"
                  strokeWidth="1.2"
                />
                <circle
                  cx="0"
                  cy="0"
                  r={domeRadius * 0.66}
                  fill="none"
                  stroke="rgba(212,175,55,0.16)"
                  strokeDasharray="3 4"
                />
                <circle
                  cx="0"
                  cy="0"
                  r={domeRadius * 0.33}
                  fill="none"
                  stroke="rgba(212,175,55,0.16)"
                  strokeDasharray="3 4"
                />
                <line x1={-domeRadius} y1="0" x2={domeRadius} y2="0" stroke="rgba(255,255,255,0.08)" />
                <line x1="0" y1={-domeRadius} x2="0" y2={domeRadius} stroke="rgba(255,255,255,0.08)" />

                <text x="0" y={-domeRadius - 14} textAnchor="middle" fill="#E5C76B" fontSize="11" fontWeight="600">
                  {isVi ? 'B' : 'N'}
                </text>
                <text x="0" y={domeRadius + 22} textAnchor="middle" fill="#94A3B8" fontSize="11">
                  {isVi ? 'N' : 'S'}
                </text>
                <text x={-domeRadius - 16} y="4" textAnchor="middle" fill="#94A3B8" fontSize="11">
                  {isVi ? 'Đ' : 'E'}
                </text>
                <text x={domeRadius + 16} y="4" textAnchor="middle" fill="#94A3B8" fontSize="11">
                  {isVi ? 'T' : 'W'}
                </text>

                {snapshot.zodiacPoints.map((zp) => {
                  if (zp.altitudeDeg < -8) return null;
                  const pt = projectAltAzToDome({
                    altitudeDeg: zp.altitudeDeg,
                    azimuthDeg: zp.azimuthDeg,
                    radius: domeRadius,
                  });
                  return (
                    <text
                      key={zp.sign.index}
                      x={pt.x}
                      y={pt.y + 4}
                      textAnchor="middle"
                      fill={zp.isVisible ? 'rgba(212,175,55,0.48)' : 'rgba(148,163,184,0.22)'}
                      fontSize="11"
                    >
                      {zp.sign.symbol}
                    </text>
                  );
                })}

                {snapshot.planets.map((p) => {
                  const pt = projectAltAzToDome({
                    altitudeDeg: p.altitudeDeg,
                    azimuthDeg: p.azimuthDeg,
                    radius: domeRadius,
                  });
                  const activeTransit = snapshot.transits.some((t) => t.skyPlanet === p.id);
                  const isSel = selectedId === p.id;
                  return (
                    <g
                      key={p.id}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      className="cursor-pointer"
                      onClick={() => setSelectedId(p.id)}
                    >
                      {activeTransit && (
                        <circle
                          r="13"
                          fill="none"
                          stroke="rgba(52,211,153,0.65)"
                          strokeWidth="1.2"
                          strokeDasharray="2 2"
                        />
                      )}
                      <circle
                        r={isSel ? 10 : 7.5}
                        fill={p.isVisible ? '#0A1020' : '#060913'}
                        stroke={isSel ? '#F8E8B0' : p.isVisible ? p.colorHex : 'rgba(148,163,184,0.45)'}
                        strokeWidth={isSel ? 2 : 1.3}
                      />
                      <text
                        y="4"
                        textAnchor="middle"
                        fill={p.isVisible ? p.colorHex : '#64748B'}
                        fontSize={isSel ? '11.5' : '10'}
                      >
                        {p.symbol}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p className="mt-2 text-center text-[11px] text-slate-400">
                {isVi
                  ? 'Chạm từng thiên thể để xem thông tin chi tiết, hoặc chuyển sang Khung ngắm AR để định vị trực tiếp trên bầu trời.'
                  : 'Tap any planet to inspect its details, or switch to AR View to aim directly at it in the sky.'}
              </p>
            </div>
          )}
        </Panel>

        {/* Planet Inspector & Active Natal Transits */}
        <div className="space-y-5 lg:col-span-5">
          <Panel className="space-y-3 border-[#D4AF37]/25">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl" style={{ color: selectedPlanet.colorHex }}>
                  {selectedPlanet.symbol}
                </span>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                    {isVi ? selectedPlanet.nameVi : selectedPlanet.nameEn}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    {selectedPlanet.sign.symbol}{' '}
                    {isVi ? selectedPlanet.sign.nameVi : selectedPlanet.sign.nameEn} ·{' '}
                    {selectedPlanet.degreeInSign}°
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => focusPlanet(selectedPlanet)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/12 px-2.5 text-[11px] font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/22 cursor-pointer"
              >
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Ngắm AR' : 'Aim AR'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center font-mono text-xs">
              <div className="rounded-xl border border-white/10 bg-[#060913]/80 p-2.5">
                <p className="text-[10px] text-slate-400">{isVi ? 'Góc ngẩng' : 'Altitude'}</p>
                <p className="mt-0.5 text-base font-semibold text-[#F8E8B0]">
                  {selectedPlanet.altitudeDeg.toFixed(1)}°
                </p>
                <p className="text-[10px] text-slate-400">
                  {formatAltitudeBandLabel(selectedPlanet.altitudeDeg, isVi)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#060913]/80 p-2.5">
                <p className="text-[10px] text-slate-400">{isVi ? 'Phương vị' : 'Azimuth'}</p>
                <p className="mt-0.5 text-base font-semibold text-sky-300">
                  {selectedPlanet.azimuthDeg.toFixed(1)}°
                </p>
                <p className="text-[10px] text-slate-400">
                  {formatCompassDirectionLabel(selectedPlanet.azimuthDeg, isVi).full}
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              {isVi ? selectedPlanet.meaningVi : selectedPlanet.meaningEn}
            </p>

            {/* Quick Planet Selector */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {snapshot.planets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                    selectedId === p.id
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F8E8B0]'
                      : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {p.symbol} {isVi ? p.nameVi.replace('Sao ', '') : p.nameEn}
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="space-y-3">
            <div className="flex items-center gap-2 text-[#E5C76B]">
              <Orbit className="h-4 w-4" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Góc chiếu đang kích hoạt (Transit)' : 'Active Natal Transits'}
              </h3>
            </div>

            {!natal ? (
              <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#060913]/70 p-3.5 text-xs text-slate-300">
                <p>
                  {isVi
                    ? 'Nhập hồ sơ sinh để vòm sao tự phát sáng những hành tinh đang tương tác trực tiếp với Bản đồ sao gốc của bạn.'
                    : 'Enter your birth profile to illuminate live sky transits against your natal chart.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('birth-input')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1.5 text-[11.5px] font-medium text-[#F8E8B0] hover:bg-[#D4AF37]/20 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {isVi ? 'Nhập thông tin sinh' : 'Enter Birth Profile'}
                </button>
              </div>
            ) : snapshot.transits.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isVi
                  ? 'Hiện không có góc chiếu sát (<5°) — bầu trời đang ở nhịp tương đối tĩnh.'
                  : 'No tight (<5°) natal transits right now — the sky is relatively calm.'}
              </p>
            ) : (
              <div className="space-y-2">
                {snapshot.transits.slice(0, 6).map((t, i) => (
                  <button
                    key={`${t.skyPlanet}-${t.natalPlanetId}-${i}`}
                    type="button"
                    onClick={() => {
                      const target = snapshot.planets.find((p) => p.id === t.skyPlanet);
                      if (target) focusPlanet(target);
                    }}
                    className={`w-full rounded-xl border p-2.5 text-left text-xs transition cursor-pointer ${
                      t.nature === 'harmony'
                        ? 'border-emerald-400/25 bg-emerald-500/[0.06] hover:bg-emerald-500/10'
                        : t.nature === 'tension'
                          ? 'border-amber-400/25 bg-amber-500/[0.06] hover:bg-amber-500/10'
                          : 'border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] hover:bg-[#D4AF37]/15'
                    }`}
                  >
                    <p className="font-mono text-[11px] font-semibold text-[#F5F2EA]">
                      {t.skySymbol} {isVi ? t.skyNameVi : t.skyNameEn} · {isVi ? t.typeVi : t.typeEn} · {t.natalSymbol}{' '}
                      {isVi ? t.natalNameVi : t.natalNameEn}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      {isVi ? t.summaryVi : t.summaryEn}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
