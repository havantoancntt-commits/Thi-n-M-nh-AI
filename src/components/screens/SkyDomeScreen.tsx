import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Compass,
  Crosshair,
  LocateFixed,
  Orbit,
  Sparkles,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { showVisualToast } from '../ui/LuxuryEffects';
import type { NatalChart } from '../../lib/calculations/astrology';
import {
  computeSkyDomeSnapshot,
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
import type { BirthProfile, Language, ScreenId } from '../../lib/types';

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

  const defaultLat = birth?.latitude ?? 21.0285;
  const defaultLon = birth?.longitude ?? 105.8542;

  const [coords, setCoords] = useState<{ lat: number; lon: number; label: string }>({
    lat: defaultLat,
    lon: defaultLon,
    label: birth?.birthPlace || (isVi ? 'Hà Nội (mặc định)' : 'Hanoi (default)'),
  });
  const [now, setNow] = useState(() => new Date());
  const [cameraOn, setCameraOn] = useState(false);
  const [sensorOn, setSensorOn] = useState(false);
  const [viewAzDeg, setViewAzDeg] = useState(180);
  const [viewAltDeg, setViewAltDeg] = useState(32);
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

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const requestGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showVisualToast({ message: isVi ? 'Thiết bị không hỗ trợ GPS.' : 'Geolocation unavailable.', tone: 'gold' });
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
          message: isVi ? 'Không lấy được GPS — đang giữ vị trí hiện tại.' : 'GPS unavailable — keeping current location.',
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
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showVisualToast({
        message: isVi ? 'Trình duyệt chưa hỗ trợ camera AR.' : 'AR camera not supported in this browser.',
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
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
    } catch {
      stopCamera();
      showVisualToast({
        message: isVi ? 'Không thể mở camera — bạn vẫn dùng tốt Vòm Sao 2D.' : 'Camera unavailable — interactive 2D dome remains active.',
        tone: 'gold',
      });
    }
  }, [cameraOn, isVi, stopCamera]);

  const enableSensors = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      showVisualToast({ message: isVi ? 'Thiết bị không có cảm biến hướng.' : 'Orientation sensors unavailable.', tone: 'gold' });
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
    setSensorOn(true);
    showVisualToast({ message: isVi ? 'Đã bật theo dõi hướng bầu trời AR.' : 'Live AR sky orientation enabled.', tone: 'gold' });
  }, [isVi]);

  useEffect(() => {
    if (!sensorOn) return;
    let lastTs = performance.now();
    const startTs = lastTs;
    let hasAbsolute = false;
    const supportsAbsolute =
      typeof window !== 'undefined' && 'ondeviceorientationabsolute' in window;

    const processOrient = (e: DeviceOrientationEvent, isAbsoluteEvent: boolean) => {
      const wk = (e as unknown as { webkitCompassHeading?: number | null }).webkitCompassHeading ?? null;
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
      if (typeof e.beta === 'number') {
        setViewAltDeg(Math.max(-5, Math.min(88, Math.round(e.beta - 25))));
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

  const domeRadius = 128;

  return (
    <div className="space-y-6 pb-8">
      <SectionHeader
        eyebrow={isVi ? 'Thiên Văn Thực Tại · AR + GPS + Natal Transit' : 'Live Astronomy · AR + GPS + Natal Transits'}
        title={isVi ? 'Vòm Sao Thực Tại AR' : 'AR Sky Dome & Live Transits'}
        subtitle={
          isVi
            ? 'Chiếu chính xác vị trí 7 thiên thể cổ điển và 12 chòm Hoàng Đạo ngay trên bầu trời thực tại tọa độ GPS của bạn, làm sáng các góc chiếu đang tác động lên Bản đồ sao gốc.'
            : 'Projects real-time positions of the 7 classical planets and 12 Zodiac markers onto the live sky above your GPS coordinates, highlighting active transits to your natal chart.'
        }
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleCameraAr}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/55 bg-[#D4AF37]/15 px-3.5 py-2 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/25"
          >
            {cameraOn ? <CameraOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Camera className="h-3.5 w-3.5" aria-hidden="true" />}
            {cameraOn ? (isVi ? 'Tắt Camera AR' : 'Stop AR Camera') : isVi ? 'Mở Camera AR' : 'Open AR Camera'}
          </button>
          <button
            type="button"
            onClick={requestGps}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-slate-200 transition hover:bg-white/10"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            {isVi ? 'Khóa GPS thực' : 'Lock GPS'}
          </button>
          <button
            type="button"
            onClick={enableSensors}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs transition ${
              sensorOn
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            {sensorOn ? (isVi ? 'Cảm biến: Đang bật' : 'Sensor: Active') : isVi ? 'Theo hướng máy' : 'Track Heading'}
          </button>
        </div>

        <span className="font-mono text-[11px] text-slate-400">
          {coords.label} · LST {snapshot.lstDeg.toFixed(1)}° · {snapshot.visibleCount}/7 {isVi ? 'trên chân trời' : 'above horizon'}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Interactive AR / Sky Dome Viewport */}
        <Panel className="space-y-4 border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] to-[#050811] lg:col-span-7">
          {cameraOn ? (
            <div className="relative h-[360px] overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-black">
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover opacity-85" />
              {/* Brass Horizon Reticle */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060913]/45 via-transparent to-[#060913]/70" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#D4AF37]/60">
                <Crosshair className="h-10 w-10" aria-hidden="true" />
              </div>

              {/* Projected Zodiac & Planets */}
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
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-xs text-[#D4AF37]/55"
                    style={{ left: `${proj.xPct}%`, top: `${proj.yPct}%` }}
                  >
                    {zp.sign.symbol}
                  </span>
                );
              })}

              {snapshot.planets.map((p) => {
                const proj = projectAltAzToArViewport({
                  targetAzDeg: p.azimuthDeg,
                  targetAltDeg: p.altitudeDeg,
                  viewAzDeg,
                  viewAltDeg,
                });
                if (!proj.inView) return null;
                const activeTransit = snapshot.transits.some((t) => t.skyPlanet === p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-2 py-1 font-mono text-xs backdrop-blur-md transition ${
                      selectedId === p.id
                        ? 'scale-110 border-[#F8E8B0] bg-[#D4AF37]/30 text-[#F8E8B0]'
                        : activeTransit
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                          : 'border-white/25 bg-[#060913]/75 text-slate-100'
                    }`}
                    style={{ left: `${proj.xPct}%`, top: `${proj.yPct}%` }}
                  >
                    {p.symbol} {p.nameEn}
                  </button>
                );
              })}

              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between font-mono text-[10.5px] text-[#F8E8B0]/90">
                <span>AZ {Math.round(viewAzDeg)}°</span>
                <span>ALT {Math.round(viewAltDeg)}°</span>
              </div>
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
                <circle cx="0" cy="0" r={domeRadius + 6} fill="url(#domeBg)" stroke="rgba(212,175,55,0.4)" strokeWidth="1.2" />
                <circle cx="0" cy="0" r={domeRadius * 0.66} fill="none" stroke="rgba(212,175,55,0.16)" strokeDasharray="3 4" />
                <circle cx="0" cy="0" r={domeRadius * 0.33} fill="none" stroke="rgba(212,175,55,0.16)" strokeDasharray="3 4" />
                <line x1={-domeRadius} y1="0" x2={domeRadius} y2="0" stroke="rgba(255,255,255,0.08)" />
                <line x1="0" y1={-domeRadius} x2="0" y2={domeRadius} stroke="rgba(255,255,255,0.08)" />

                {/* Cardinal Labels (Sky orientation: N top, E left, S bottom, W right) */}
                <text x="0" y={-domeRadius - 14} textAnchor="middle" fill="#E5C76B" fontSize="11" fontWeight="600">N</text>
                <text x="0" y={domeRadius + 22} textAnchor="middle" fill="#94A3B8" fontSize="11">S</text>
                <text x={-domeRadius - 16} y="4" textAnchor="middle" fill="#94A3B8" fontSize="11">E</text>
                <text x={domeRadius + 16} y="4" textAnchor="middle" fill="#94A3B8" fontSize="11">W</text>

                {/* Zodiac markers */}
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

                {/* Classical Planets */}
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
                        <circle r="13" fill="none" stroke="rgba(52,211,153,0.65)" strokeWidth="1.2" strokeDasharray="2 2" />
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
                  ? 'Chạm từng thiên thể trên vòm sao để xem góc phương vị, độ cao & ý nghĩa. Vòng xanh lục = đang tạo góc chiếu với Bản đồ sao gốc.'
                  : 'Tap any planet on the dome to inspect altitude, azimuth, and meaning. Green dashed ring = active transit to your natal chart.'}
              </p>
            </div>
          )}

          {/* Manual view pan sliders when AR camera is open without gyro */}
          {cameraOn && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-[11px] text-slate-400">
                <span>{isVi ? 'Phương vị nhìn (Azimuth)' : 'View Azimuth'}: {Math.round(viewAzDeg)}°</span>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={viewAzDeg}
                  onChange={(e) => setViewAzDeg(Number(e.target.value))}
                  className="w-full accent-[#D4AF37]"
                />
              </label>
              <label className="space-y-1 text-[11px] text-slate-400">
                <span>{isVi ? 'Độ cao nhìn (Altitude)' : 'View Altitude'}: {Math.round(viewAltDeg)}°</span>
                <input
                  type="range"
                  min={-5}
                  max={88}
                  value={viewAltDeg}
                  onChange={(e) => setViewAltDeg(Number(e.target.value))}
                  className="w-full accent-[#D4AF37]"
                />
              </label>
            </div>
          )}
        </Panel>

        {/* Planet Inspector & Active Natal Transits */}
        <div className="space-y-5 lg:col-span-5">
          <Panel className="space-y-3 border-[#D4AF37]/25">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl" style={{ color: selectedPlanet.colorHex }}>{selectedPlanet.symbol}</span>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                    {isVi ? selectedPlanet.nameVi : selectedPlanet.nameEn}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    {selectedPlanet.sign.symbol} {isVi ? selectedPlanet.sign.nameVi : selectedPlanet.sign.nameEn} · {selectedPlanet.degreeInSign}°
                  </p>
                </div>
              </div>
              <span className={`rounded-lg border px-2 py-0.5 font-mono text-[10.5px] ${
                selectedPlanet.isVisible
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}>
                {selectedPlanet.isVisible ? (isVi ? 'Trên chân trời' : 'Above horizon') : isVi ? 'Dưới chân trời' : 'Below horizon'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center font-mono text-xs">
              <div className="rounded-xl border border-white/10 bg-[#060913]/80 p-2.5">
                <p className="text-[10px] text-slate-400">{isVi ? 'Độ cao (Alt)' : 'Altitude'}</p>
                <p className="mt-0.5 text-base font-semibold text-[#F8E8B0]">{selectedPlanet.altitudeDeg.toFixed(1)}°</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#060913]/80 p-2.5">
                <p className="text-[10px] text-slate-400">{isVi ? 'Phương vị (Az)' : 'Azimuth'}</p>
                <p className="mt-0.5 text-base font-semibold text-sky-300">{selectedPlanet.azimuthDeg.toFixed(1)}°</p>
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
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1.5 text-[11.5px] font-medium text-[#F8E8B0] hover:bg-[#D4AF37]/20"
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
                    onClick={() => setSelectedId(t.skyPlanet)}
                    className={`w-full rounded-xl border p-2.5 text-left text-xs transition ${
                      t.nature === 'harmony'
                        ? 'border-emerald-400/25 bg-emerald-500/[0.06] hover:bg-emerald-500/10'
                        : t.nature === 'tension'
                          ? 'border-amber-400/25 bg-amber-500/[0.06] hover:bg-amber-500/10'
                          : 'border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] hover:bg-[#D4AF37]/15'
                    }`}
                  >
                    <p className="font-mono text-[11px] font-semibold text-[#F5F2EA]">
                      {t.skySymbol} {isVi ? t.skyNameVi : t.skyNameEn} · {isVi ? t.typeVi : t.typeEn} · {t.natalSymbol} {isVi ? t.natalNameVi : t.natalNameEn}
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
