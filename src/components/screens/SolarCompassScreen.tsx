import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Compass,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Unlock,
  Vibrate,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { OdometerNumber, showVisualToast } from '../ui/LuxuryEffects';
import type { BatTrachReport } from '../../lib/calculations/numerology';
import { GLOBAL_CITIES } from '../../lib/calculations/meridianAtlas';
import {
  clearSavedGpsLocation,
  computeCircadianWindows,
  computeDaySolarSchedule,
  computeGlareAdvice,
  computeLiveTrueSolarClock,
  computeSunArcSamples,
  computeSunPosition,
  estimateUtcOffsetFromBrowser,
  getElementLabelForCompass,
  loadSavedGpsLocation,
  normalizeDeg360,
  resolveHeadingInfo,
  saveGpsLocation,
  signedAngleDiff,
  type GeoCoords,
} from '../../lib/calculations/solarCompass';
import {
  applyMagneticDeclination,
  computeHeadingTapeTicks,
  computeTiltCompensatedHeading,
  createCompassFilterState,
  crossedCardinalTick,
  estimateMagneticDeclinationDeg,
  evaluateCompassQuality,
  stepCircularHeadingFilter,
  type CompassFilterState,
  type CompassQualityReport,
} from '../../lib/calculations/compassSensor';
import { useAppPrefs } from '../../hooks/useAppPrefs';
import type { BirthProfile, Language, ScreenId } from '../../lib/types';

type ViewMode = 'compass2d' | 'camera-ar';
type SensorStatus = 'idle' | 'needs-permission' | 'listening' | 'live' | 'denied' | 'unsupported';
type NorthRefMode = 'true' | 'magnetic';
type CameraStatus = 'off' | 'starting' | 'live' | 'denied' | 'unsupported';
type GpsStatus = 'idle' | 'locating' | 'active' | 'denied' | 'error';

interface DeviceOrientationEventWithCompass extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationEventStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function defaultCoordsFromBirth(birth: BirthProfile | null): GeoCoords {
  const saved = loadSavedGpsLocation();
  if (saved) return saved;
  if (birth && typeof birth.latitude === 'number' && typeof birth.longitude === 'number') {
    return {
      lat: birth.latitude,
      lon: birth.longitude,
      tzOffsetHours: birth.timezoneOffsetHours ?? estimateUtcOffsetFromBrowser(),
      labelVi: birth.birthPlace || 'Nơi sinh đã nhập',
      labelEn: birth.birthPlace || 'Saved Birthplace',
      source: 'profile',
    };
  }
  return {
    lat: 21.0285,
    lon: 105.8542,
    tzOffsetHours: 7,
    labelVi: 'Hà Nội, Việt Nam',
    labelEn: 'Hanoi, Vietnam',
    source: 'default',
  };
}

function formatOffsetLabel(min: number): string {
  const sign = min >= 0 ? '+' : '';
  return `${sign}${min.toFixed(1)}m`;
}

function formatCountdownMin(totalMin: number, isVi: boolean): string {
  if (totalMin < 60) return isVi ? `sau ${totalMin} phút` : `in ${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) return isVi ? `sau ${h} giờ` : `in ${h}h`;
  return isVi ? `sau ${h}g ${m}p` : `in ${h}h ${m}m`;
}

export function SolarCompassScreen({
  lang,
  birth,
  batTrach,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile | null;
  batTrach: BatTrachReport | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';

  const { appPrefs, updateAppPrefs } = useAppPrefs();
  const [coords, setCoords] = useState<GeoCoords>(() => defaultCoordsFromBirth(birth));
  const [viewMode, setViewMode] = useState<ViewMode>('compass2d');
  const [headingDeg, setHeadingDeg] = useState<number>(135);
  const northRefMode: NorthRefMode = appPrefs.compassNorthRef;
  const setNorthRefMode = useCallback(
    (updater: NorthRefMode | ((prev: NorthRefMode) => NorthRefMode)) => {
      const next = typeof updater === 'function' ? updater(northRefModeRef.current) : updater;
      updateAppPrefs({ compassNorthRef: next });
    },
    [updateAppPrefs]
  );
  const [lockedHeadingDeg, setLockedHeadingDeg] = useState<number | null>(null);
  const hapticsEnabled = appPrefs.hapticsEnabled;
  const setHapticsEnabled = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof updater === 'function' ? updater(hapticsEnabledRef.current) : updater;
      updateAppPrefs({ hapticsEnabled: next });
    },
    [updateAppPrefs]
  );
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>('idle');
  const [sensorQuality, setSensorQuality] = useState<CompassQualityReport>({
    stability: 'calibrating',
    meanJitterDeg: 0,
    needsCalibration: false,
  });
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('off');
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>(() =>
    loadSavedGpsLocation()?.source === 'gps' ? 'active' : 'idle'
  );
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [astroNow, setAstroNow] = useState<Date>(() => new Date());

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const filterRef = useRef<CompassFilterState>(createCompassFilterState(135));
  const rawTargetRef = useRef<number>(135);
  const lastRawMagneticRef = useRef<number | null>(null);
  const hasAbsoluteSensorRef = useRef<boolean>(false);
  const sensorStartTsRef = useRef<number>(0);
  const webkitAccuracyRef = useRef<number | null>(null);
  const hasReceivedSensorRef = useRef<boolean>(false);
  const manualOverrideRef = useRef<boolean>(false);
  const dragStartAngleRef = useRef<{ pointerAngle: number; startHeading: number } | null>(null);
  const lastUiHeadingRef = useRef<number>(135);
  const lastUiSyncTsRef = useRef<number>(0);
  const lastHapticHeadingRef = useRef<number>(135);
  const lastHapticTsRef = useRef<number>(0);
  const lastDrawnKeyRef = useRef<string>('');
  const viewModeRef = useRef<ViewMode>(viewMode);
  const northRefModeRef = useRef<NorthRefMode>(northRefMode);
  const hapticsEnabledRef = useRef<boolean>(hapticsEnabled);
  const lockedHeadingRef = useRef<number | null>(lockedHeadingDeg);
  const declinationDeg = useMemo(
    () => estimateMagneticDeclinationDeg(coords.lat, coords.lon, astroNow.getUTCFullYear()),
    [coords.lat, coords.lon, astroNow.getUTCFullYear()]
  );
  const declinationRef = useRef<number>(declinationDeg);

  viewModeRef.current = viewMode;
  northRefModeRef.current = northRefMode;
  hapticsEnabledRef.current = hapticsEnabled;
  lockedHeadingRef.current = lockedHeadingDeg;
  declinationRef.current = declinationDeg;

  // Immediately re-target when user toggles True North / Magnetic North or GPS declination updates
  useEffect(() => {
    if (lastRawMagneticRef.current === null || manualOverrideRef.current) return;
    rawTargetRef.current =
      northRefMode === 'true'
        ? applyMagneticDeclination(lastRawMagneticRef.current, declinationDeg)
        : lastRawMagneticRef.current;
  }, [declinationDeg, northRefMode]);

  // Sync live clock every second; astronomical angles update every 30s to eliminate CPU churn
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    const astroId = window.setInterval(() => setAstroNow(new Date()), 30_000);
    return () => {
      window.clearInterval(id);
      window.clearInterval(astroId);
    };
  }, []);

  // Re-initialize default from birth profile once if no saved GPS exists
  useEffect(() => {
    if (!birth) return;
    setCoords((prev) => {
      if (prev.source === 'gps' || prev.source === 'city') return prev;
      return {
        lat: birth.latitude,
        lon: birth.longitude,
        tzOffsetHours: birth.timezoneOffsetHours ?? estimateUtcOffsetFromBrowser(),
        labelVi: birth.birthPlace || 'Nơi sinh đã nhập',
        labelEn: birth.birthPlace || 'Saved Birthplace',
        source: 'profile',
      };
    });
  }, [birth]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus('off');
  }, []);

  // Always stop camera when leaving screen or switching back to 2D
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unsupported');
      showVisualToast({
        tone: 'gold',
        message: isVi
          ? 'Thiết bị hoặc trình duyệt không hỗ trợ Camera trực tiếp — bạn vẫn dùng tốt La Bàn 2D.'
          : 'Camera API is unavailable on this browser — 2D Precision Compass remains ready.',
      });
      return;
    }
    setCameraStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraStatus('live');
      setViewMode('camera-ar');
    } catch {
      setCameraStatus('denied');
      setViewMode('compass2d');
      showVisualToast({
        tone: 'gold',
        message: isVi
          ? 'Chưa được cấp quyền Camera. Bạn có thể xoay la bàn 2D thủ công hoặc bật lại quyền trong trình duyệt.'
          : 'Camera permission was not granted. You can still inspect every angle in 2D Compass mode.',
      });
    }
  }, [isVi]);

  const handleSelectViewMode = useCallback(
    (next: ViewMode) => {
      if (next === viewMode) return;
      if (next === 'compass2d') {
        stopCamera();
        setViewMode('compass2d');
      } else {
        setViewMode('camera-ar');
        void startCamera();
      }
    },
    [viewMode, stopCamera, startCamera]
  );

  // Tilt-compensated, screen-orientation-aware DeviceOrientation listener
  const attachOrientationListener = useCallback(() => {
    const getScreenAngle = () => {
      if (typeof window === 'undefined') return 0;
      const so = window.screen?.orientation?.angle;
      if (typeof so === 'number' && Number.isFinite(so)) return so;
      const winOrient = (window as Window & { orientation?: number }).orientation;
      return typeof winOrient === 'number' ? winOrient : 0;
    };

    sensorStartTsRef.current = performance.now();
    hasAbsoluteSensorRef.current = false;

    const processEvent = (evt: DeviceOrientationEvent, isAbsoluteEvent: boolean) => {
      const e = evt as DeviceOrientationEventWithCompass;
      const hasWebkitCompass =
        typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading);

      // CRITICAL ANTI-JITTER GUARD:
      // On Android Chrome both `deviceorientationabsolute` and relative `deviceorientation` fire together!
      // Once absolute magnetometer data is present, ignore relative gyro events so they never fight each other.
      if (isAbsoluteEvent) {
        hasAbsoluteSensorRef.current = true;
      } else if (hasAbsoluteSensorRef.current && !hasWebkitCompass) {
        return;
      } else if (!hasWebkitCompass && supportsAbsolute && performance.now() - sensorStartTsRef.current < 650) {
        return;
      }

      if (typeof e.webkitCompassAccuracy === 'number' && Number.isFinite(e.webkitCompassAccuracy)) {
        webkitAccuracyRef.current = e.webkitCompassAccuracy;
      }

      const magneticHeading = computeTiltCompensatedHeading({
        alpha: e.alpha,
        beta: e.beta,
        gamma: e.gamma,
        screenAngleDeg: getScreenAngle(),
        webkitCompassHeading: e.webkitCompassHeading ?? null,
        webkitCompassAccuracy: e.webkitCompassAccuracy ?? null,
        mode: viewModeRef.current === 'camera-ar' ? 'ar' : 'auto',
      });
      if (magneticHeading === null) return;

      lastRawMagneticRef.current = magneticHeading;
      const finalTarget =
        northRefModeRef.current === 'true'
          ? applyMagneticDeclination(magneticHeading, declinationRef.current)
          : magneticHeading;

      hasReceivedSensorRef.current = true;
      manualOverrideRef.current = false;
      rawTargetRef.current = finalTarget;
      setSensorStatus((prev) => (prev === 'live' ? prev : 'live'));
    };

    const absHandler = (evt: Event) => processEvent(evt as DeviceOrientationEvent, true);
    const stdHandler = (evt: Event) => processEvent(evt as DeviceOrientationEvent, false);

    const supportsAbsolute =
      typeof window !== 'undefined' && 'ondeviceorientationabsolute' in window;

    if (supportsAbsolute) {
      window.addEventListener('deviceorientationabsolute', absHandler, true);
    }
    window.addEventListener('deviceorientation', stdHandler, true);
    setSensorStatus((prev) => (prev === 'live' ? prev : 'listening'));
    return () => {
      if (supportsAbsolute) {
        window.removeEventListener('deviceorientationabsolute', absHandler, true);
      }
      window.removeEventListener('deviceorientation', stdHandler, true);
    };
  }, []);

  const orientationCleanupRef = useRef<(() => void) | null>(null);

  // Auto-start compass sensor on mount when platform allows without user gesture (Android / Web)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('unsupported');
      return;
    }
    const DO = DeviceOrientationEvent as unknown as DeviceOrientationEventStatic;
    if (typeof DO.requestPermission === 'function') {
      setSensorStatus('needs-permission');
      return;
    }
    orientationCleanupRef.current = attachOrientationListener();
    return () => {
      orientationCleanupRef.current?.();
      orientationCleanupRef.current = null;
    };
  }, [attachOrientationListener]);

  const handleEnableCompassSensor = useCallback(async () => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('unsupported');
      return;
    }
    const DO = DeviceOrientationEvent as unknown as DeviceOrientationEventStatic;
    if (typeof DO.requestPermission === 'function') {
      try {
        const res = await DO.requestPermission();
        if (res !== 'granted') {
          setSensorStatus('denied');
          return;
        }
      } catch {
        setSensorStatus('denied');
        return;
      }
    }
    manualOverrideRef.current = false;
    orientationCleanupRef.current?.();
    orientationCleanupRef.current = attachOrientationListener();
    showVisualToast({
      tone: 'emerald',
      message: isVi
        ? 'Đã kích hoạt la bàn tự động chống nghiêng. Xoay nhẹ hình số 8 nếu thấy cảnh báo hiệu chuẩn.'
        : 'Auto tilt-compensated compass enabled. Move in a gentle figure-8 if calibration is requested.',
    });
  }, [attachOrientationListener, isVi]);

  const setManualHeading = useCallback((deg: number) => {
    const clean = normalizeDeg360(deg);
    manualOverrideRef.current = true;
    rawTargetRef.current = clean;
    filterRef.current = {
      ...filterRef.current,
      headingDeg: clean,
      angularVelocityDegPerSec: 0,
      rawRing: [clean],
      initialized: true,
    };
    lastUiHeadingRef.current = clean;
    lastHapticHeadingRef.current = clean;
    lastDrawnKeyRef.current = '';
    setHeadingDeg(Number(clean.toFixed(1)));
  }, []);

  // Interactive drag-to-spin on 2D compass canvas (desktop & touch fallback)
  const getPointerAngleFromCenter = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const angle = getPointerAngleFromCenter(e.clientX, e.clientY);
    if (angle === null) return;
    dragStartAngleRef.current = {
      pointerAngle: angle,
      startHeading: filterRef.current.headingDeg,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartAngleRef.current) return;
    const angle = getPointerAngleFromCenter(e.clientX, e.clientY);
    if (angle === null) return;
    const delta = signedAngleDiff(angle, dragStartAngleRef.current.pointerAngle);
    // Turning the dial clockwise rotates heading counter-clockwise so top reticle aims intuitively
    setManualHeading(dragStartAngleRef.current.startHeading - delta);
  };

  const handleCanvasPointerUp = () => {
    dragStartAngleRef.current = null;
  };

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsNote(
        isVi
          ? 'Trình duyệt không hỗ trợ định vị GPS. Hãy chọn thành phố bên dưới.'
          : 'Geolocation is unavailable on this browser. Choose a city below.'
      );
      return;
    }
    setGpsStatus('locating');
    setGpsNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: GeoCoords = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
          tzOffsetHours: estimateUtcOffsetFromBrowser(),
          labelVi: `Vị trí GPS thực (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`,
          labelEn: `Live GPS (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`,
          source: 'gps',
          accuracyM: Math.round(pos.coords.accuracy),
          updatedAt: new Date().toISOString(),
        };
        setCoords(next);
        saveGpsLocation(next);
        setGpsStatus('active');
        setGpsNote(
          isVi
            ? `Sai số ước tính ±${Math.round(pos.coords.accuracy)} m · Tọa độ chỉ lưu trên máy bạn.`
            : `Est. accuracy ±${Math.round(pos.coords.accuracy)} m · Stored strictly on your device.`
        );
        showVisualToast({
          tone: 'emerald',
          message: isVi
            ? 'Đã đồng bộ Giờ Mặt Trời Thực & đường nắng theo đúng vị trí GPS của bạn.'
            : 'Synced live True Solar Time and sun trajectory to your GPS coordinates.',
        });
      },
      (err) => {
        setGpsStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error');
        setGpsNote(
          isVi
            ? 'Chưa được cấp quyền vị trí GPS. Bạn vẫn có thể chọn thành phố để tính chính xác.'
            : 'Location permission was declined. Pick a city below for exact solar math.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [isVi]);

  const handleSelectCity = (cityId: string) => {
    const city = GLOBAL_CITIES.find((c) => c.id === cityId);
    if (!city) return;
    const next: GeoCoords = {
      lat: city.lat,
      lon: city.lon,
      tzOffsetHours: city.tzOffset,
      labelVi: `${city.nameVi}, ${city.countryVi}`,
      labelEn: `${city.nameEn}, ${city.countryEn}`,
      source: 'city',
    };
    setCoords(next);
    saveGpsLocation(next);
    setGpsStatus('idle');
    setGpsNote(null);
  };

  const handleClearGps = () => {
    clearSavedGpsLocation();
    setCoords({
      lat: birth?.latitude ?? 21.0285,
      lon: birth?.longitude ?? 105.8542,
      tzOffsetHours: birth?.timezoneOffsetHours ?? 7,
      labelVi: birth?.birthPlace || 'Hà Nội, Việt Nam',
      labelEn: birth?.birthPlace || 'Hanoi, Vietnam',
      source: birth ? 'profile' : 'default',
    });
    setGpsStatus('idle');
    setGpsNote(isVi ? 'Đã xóa tọa độ GPS khỏi thiết bị.' : 'Cleared saved GPS location from this device.');
  };

  // Astronomical calculations keyed to 30s astroNow so 1s clock ticks never trigger heavy recalculation
  const sunPos = useMemo(
    () => computeSunPosition(coords.lat, coords.lon, astroNow),
    [coords.lat, coords.lon, astroNow]
  );
  const schedule = useMemo(
    () => computeDaySolarSchedule(coords.lat, coords.lon, coords.tzOffsetHours, astroNow),
    [coords.lat, coords.lon, coords.tzOffsetHours, astroNow.getUTCDate()]
  );
  const sunArc = useMemo(
    () => computeSunArcSamples(coords.lat, coords.lon, coords.tzOffsetHours, astroNow, 30),
    [coords.lat, coords.lon, coords.tzOffsetHours, astroNow.getUTCDate()]
  );
  const liveClock = useMemo(
    () => computeLiveTrueSolarClock(coords.lat, coords.lon, coords.tzOffsetHours, now),
    [coords.lat, coords.lon, coords.tzOffsetHours, now]
  );
  const circadian = useMemo(
    () => computeCircadianWindows(coords.lat, coords.lon, coords.tzOffsetHours, astroNow),
    [coords.lat, coords.lon, coords.tzOffsetHours, astroNow]
  );
  const headingInfo = useMemo(
    () => resolveHeadingInfo(headingDeg, batTrach),
    [headingDeg, batTrach]
  );
  const glare = useMemo(
    () => computeGlareAdvice(headingDeg, sunPos),
    [headingDeg, sunPos]
  );

  // Relative offset of live Sun inside Camera AR viewfinder (±45° FOV horizontally)
  const sunDeltaDeg = useMemo(
    () => signedAngleDiff(sunPos.azimuthDeg, headingDeg),
    [sunPos.azimuthDeg, headingDeg]
  );
  const sunInFov = Math.abs(sunDeltaDeg) <= 46;
  const sunArXPercent = 50 + (sunDeltaDeg / 90) * 100;
  const sunArYPercent = Math.max(14, Math.min(82, 54 - (sunPos.altitudeDeg / 90) * 38));

  // 60fps Adaptive Circular Smoothing Loop + High-DPI 2D Horology Compass Renderer
  const sunArcRef = useRef(sunArc);
  const sunPosRef = useRef(sunPos);
  const batTrachRef = useRef(batTrach);
  sunArcRef.current = sunArc;
  sunPosRef.current = sunPos;
  batTrachRef.current = batTrach;

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let qualityTimer = 0;

    const frame = (ts: number) => {
      const dtSec = Math.min(0.1, Math.max(0.004, (ts - lastTs) / 1000));
      lastTs = ts;

      // Advance adaptive circular smoothing when live sensor is feeding data
      if (hasReceivedSensorRef.current && !manualOverrideRef.current) {
        const nextFilter = stepCircularHeadingFilter(filterRef.current, rawTargetRef.current, dtSec);
        filterRef.current = nextFilter;

        // Subtle haptic detent tick with 350ms cooldown so edges never buzz continuously
        if (
          hapticsEnabledRef.current &&
          ts - lastHapticTsRef.current >= 350 &&
          typeof navigator !== 'undefined' &&
          'vibrate' in navigator
        ) {
          const tick = crossedCardinalTick(lastHapticHeadingRef.current, nextFilter.headingDeg, 45);
          if (tick !== null) {
            lastHapticTsRef.current = ts;
            try {
              navigator.vibrate(tick % 90 === 0 ? 12 : 6);
            } catch {
              // Ignore blocked vibration
            }
          }
          lastHapticHeadingRef.current = nextFilter.headingDeg;
        }

        // Throttle React UI readout sync (~14Hz) so DOM stays silky while canvas runs at 60fps when moving
        const uiDelta = Math.abs(signedAngleDiff(nextFilter.headingDeg, lastUiHeadingRef.current));
        if ((uiDelta >= 0.45 && ts - lastUiSyncTsRef.current >= 68) || (ts - lastUiSyncTsRef.current >= 280 && uiDelta >= 0.15)) {
          lastUiHeadingRef.current = nextFilter.headingDeg;
          lastUiSyncTsRef.current = ts;
          setHeadingDeg(Number(nextFilter.headingDeg.toFixed(1)));
        }

        qualityTimer += dtSec;
        if (qualityTimer >= 0.75) {
          qualityTimer = 0;
          setSensorQuality(evaluateCompassQuality(nextFilter, webkitAccuracyRef.current));
        }
      }

      // Draw high-DPI 2D Precision Horology Compass Canvas ONLY when dirty (zero idle CPU burn / lag!)
      if (viewMode === 'compass2d' && canvasRef.current) {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const size = Math.max(240, Math.floor(rect.width));
        const renderHeading = filterRef.current.headingDeg;
        const activeSunPos = sunPosRef.current;
        const activeSunArc = sunArcRef.current;
        const activeBatTrach = batTrachRef.current;
        const activeLocked = lockedHeadingRef.current;

        const drawKey = `${size}|${(renderHeading * 10).toFixed(0)}|${Math.round(activeSunPos.azimuthDeg)}|${Math.round(activeSunPos.altitudeDeg)}|${activeLocked ?? 'n'}|${activeBatTrach?.quaiSo ?? 'n'}`;
        if (drawKey !== lastDrawnKeyRef.current) {
          lastDrawnKeyRef.current = drawKey;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
              canvas.width = size * dpr;
              canvas.height = size * dpr;
            }

            ctx.save();
            ctx.scale(dpr, dpr);
            ctx.clearRect(0, 0, size, size);

          const cx = size / 2;
          const cy = size / 2;
          const outerR = size * 0.455;
          const sectorOuterR = outerR * 0.87;
          const sectorInnerR = outerR * 0.5;

          const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, outerR);
          bgGrad.addColorStop(0, '#121B31');
          bgGrad.addColorStop(0.75, '#090F1E');
          bgGrad.addColorStop(1, '#040710');
          ctx.fillStyle = bgGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((-renderHeading * Math.PI) / 180);

          const sectorDefs = [
            { labelVi: 'Bắc', code: 'N', deg: 0 },
            { labelVi: 'Đông Bắc', code: 'NE', deg: 45 },
            { labelVi: 'Đông', code: 'E', deg: 90 },
            { labelVi: 'Đông Nam', code: 'SE', deg: 135 },
            { labelVi: 'Nam', code: 'S', deg: 180 },
            { labelVi: 'Tây Nam', code: 'SW', deg: 225 },
            { labelVi: 'Tây', code: 'W', deg: 270 },
            { labelVi: 'Tây Bắc', code: 'NW', deg: 315 },
          ];

          for (const s of sectorDefs) {
            const a0 = ((s.deg - 22.5 - 90) * Math.PI) / 180;
            const a1 = ((s.deg + 22.5 - 90) * Math.PI) / 180;
            const isGood = activeBatTrach?.favorableDirections.some((d) => d.direction === s.labelVi);
            const isBad = activeBatTrach?.cautionDirections.some((d) => d.direction === s.labelVi);

            ctx.beginPath();
            ctx.arc(0, 0, sectorOuterR, a0, a1);
            ctx.arc(0, 0, sectorInnerR, a1, a0, true);
            ctx.closePath();

            if (isGood) ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
            else if (isBad) ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
            else ctx.fillStyle = 'rgba(212, 175, 55, 0.04)';
            ctx.fill();

            ctx.strokeStyle = isGood
              ? 'rgba(52, 211, 153, 0.34)'
              : isBad
              ? 'rgba(244, 63, 94, 0.2)'
              : 'rgba(212, 175, 55, 0.14)';
            ctx.lineWidth = 1;
            ctx.stroke();

            const midA = ((s.deg - 90) * Math.PI) / 180;
            const labelR = (sectorOuterR + sectorInnerR) / 2;
            ctx.save();
            ctx.translate(Math.cos(midA) * labelR, Math.sin(midA) * labelR);
            ctx.rotate((renderHeading * Math.PI) / 180);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font =
              s.code.length === 1
                ? '600 12px "Inter", system-ui, sans-serif'
                : '500 10px "Inter", system-ui, sans-serif';
            ctx.fillStyle =
              s.code === 'N'
                ? '#F8E8B0'
                : isGood
                ? '#6EE7B7'
                : isBad
                ? '#FDA4AF'
                : '#CBD5E1';
            ctx.fillText(s.code, 0, 0);
            ctx.restore();
          }

          // Precision 72 degree ticks + degree numbers every 30°
          for (let i = 0; i < 72; i += 1) {
            const deg = i * 5;
            const a = ((deg - 90) * Math.PI) / 180;
            const isCardinal = deg % 90 === 0;
            const isMajor = deg % 30 === 0;
            const rIn = outerR - (isCardinal ? 13 : isMajor ? 9 : 5);
            ctx.strokeStyle = isCardinal
              ? 'rgba(229, 199, 107, 0.92)'
              : isMajor
              ? 'rgba(212, 175, 55, 0.52)'
              : 'rgba(212, 175, 55, 0.2)';
            ctx.lineWidth = isCardinal ? 1.8 : 1;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
            ctx.lineTo(Math.cos(a) * (outerR - 1), Math.sin(a) * (outerR - 1));
            ctx.stroke();

            if (isMajor && !isCardinal) {
              const tx = Math.cos(a) * (outerR - 20);
              const ty = Math.sin(a) * (outerR - 20);
              ctx.save();
              ctx.translate(tx, ty);
              ctx.rotate((renderHeading * Math.PI) / 180);
              ctx.fillStyle = 'rgba(203, 213, 225, 0.58)';
              ctx.font = '500 8.5px ui-monospace, monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${deg}`, 0, 0);
              ctx.restore();
            }
          }

          // Locked Heading Target Pin on bezel
          if (activeLocked !== null) {
            const la = ((activeLocked - 90) * Math.PI) / 180;
            ctx.save();
            ctx.rotate(la + Math.PI / 2);
            ctx.strokeStyle = '#34D399';
            ctx.fillStyle = '#34D399';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -outerR + 2);
            ctx.lineTo(-5, -outerR + 13);
            ctx.lineTo(5, -outerR + 13);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          // Daylight Sun Trajectory Arc
          const dayPoints = activeSunArc.filter((p) => p.altitudeDeg >= -1);
          if (dayPoints.length > 1) {
            ctx.beginPath();
            dayPoints.forEach((p, idx) => {
              const rFrac = Math.max(0.18, 1 - Math.max(0, p.altitudeDeg) / 90);
              const r = sectorInnerR * 0.12 + rFrac * (sectorOuterR * 0.96 - sectorInnerR * 0.12);
              const a = ((p.azimuthDeg - 90) * Math.PI) / 180;
              const x = Math.cos(a) * r;
              const y = Math.sin(a) * r;
              if (idx === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            ctx.strokeStyle = 'rgba(245, 200, 90, 0.72)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Live Sun Orb
          const sunRFrac = Math.max(0.16, 1 - Math.max(-5, activeSunPos.altitudeDeg) / 90);
          const sunR = sectorInnerR * 0.12 + Math.min(1, sunRFrac) * (sectorOuterR * 0.96 - sectorInnerR * 0.12);
          const sunA = ((activeSunPos.azimuthDeg - 90) * Math.PI) / 180;
          const sx = Math.cos(sunA) * sunR;
          const sy = Math.sin(sunA) * sunR;

          const sunGlow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 18);
          sunGlow.addColorStop(0, activeSunPos.isDaylight ? 'rgba(255, 232, 148, 0.95)' : 'rgba(148, 163, 184, 0.45)');
          sunGlow.addColorStop(0.5, activeSunPos.isDaylight ? 'rgba(212, 175, 55, 0.4)' : 'rgba(100, 116, 139, 0.15)');
          sunGlow.addColorStop(1, 'rgba(212, 175, 55, 0)');
          ctx.fillStyle = sunGlow;
          ctx.beginPath();
          ctx.arc(sx, sy, 18, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = activeSunPos.isDaylight ? '#FFE89A' : '#94A3B8';
          ctx.beginPath();
          ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
          ctx.fill();

          // Inner North Brass Pointer
          ctx.fillStyle = '#E5C76B';
          ctx.beginPath();
          ctx.moveTo(0, -sectorInnerR + 6);
          ctx.lineTo(-5.5, -sectorInnerR + 22);
          ctx.lineTo(5.5, -sectorInnerR + 22);
          ctx.closePath();
          ctx.fill();

          ctx.restore();

          // Fixed Outer Brass Rim (glows emerald when aligned within ±3° of locked target)
          const lockDelta = activeLocked !== null ? Math.abs(signedAngleDiff(activeLocked, renderHeading)) : null;
          const isAligned = lockDelta !== null && lockDelta <= 3;
          ctx.strokeStyle = isAligned ? 'rgba(52, 211, 153, 0.92)' : 'rgba(212, 175, 55, 0.45)';
          ctx.lineWidth = isAligned ? 2.4 : 1.4;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.stroke();

          // Fixed Top Heading Marker Triangle
          ctx.fillStyle = isAligned ? '#6EE7B7' : '#F8E8B0';
          ctx.beginPath();
          ctx.moveTo(cx, cy - outerR - 8);
          ctx.lineTo(cx - 7, cy - outerR + 3);
          ctx.lineTo(cx + 7, cy - outerR + 3);
          ctx.closePath();
          ctx.fill();

            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    lastDrawnKeyRef.current = '';
    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode]);

  const sunPhaseLabel = isVi
    ? {
        night: 'Ban đêm',
        dawn: 'Bình minh',
        day: 'Ban ngày',
        golden: 'Giờ vàng',
        dusk: 'Hoàng hôn',
      }[sunPos.phase]
    : {
        night: 'Night',
        dawn: 'Dawn',
        day: 'Daylight',
        golden: 'Golden Hour',
        dusk: 'Dusk',
      }[sunPos.phase];

  const auspiciousDirs = batTrach?.favorableDirections.slice(0, 4) ?? [];

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        eyebrow={isVi ? 'LA BÀN AR & ĐỊNH VỊ MẶT TRỜI THỰC' : 'AR COMPASS & TRUE SOLAR TIME'}
        epistemic="VERIFIED"
        lang={lang}
        title={isVi ? 'La Bàn AR & Giờ Mặt Trời Thực' : 'AR Compass & Live Solar Time'}
        subtitle={
          isVi
            ? 'Kết hợp tọa độ GPS thực, quỹ đạo nắng thiên văn thời gian thực và lớp phủ Camera AR (kèm chế độ La Bàn 2D chuẩn cơ khí) ngay trên thiết bị.'
            : 'Real-time GPS True Solar Time, astronomical sun trajectory, and live Camera AR reticle with a precision 2D horology compass fallback.'
        }
        action={
          !birth ? (
            <button
              type="button"
              onClick={() => onNavigate('birth-input')}
              className="btn-ripple inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Gắn hướng Bát Trạch' : 'Add Bát Trạch'}</span>
            </button>
          ) : undefined
        }
      />

      {/* Primary GPS & Live True Solar Clock Strip */}
      <Panel beam className="p-5 sm:p-6">
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
              <span data-testid="solar-location-label" className="font-medium text-[#F5F2EA]">
                {isVi ? coords.labelVi : coords.labelEn}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {coords.lat.toFixed(3)}°, {coords.lon.toFixed(3)}° · UTC
                {coords.tzOffsetHours >= 0 ? `+${coords.tzOffsetHours}` : coords.tzOffsetHours}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#D4AF37]/28 bg-[#060913]/75 p-3.5">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#E5C76B]">
                  {isVi ? 'Giờ Mặt Trời Thực' : 'True Solar Time'}
                </p>
                <div
                  data-testid="solar-true-clock"
                  className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]"
                >
                  <OdometerNumber value={liveClock.trueSolarClock} />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {isVi
                    ? `Giờ ${liveClock.earthlyBranchHour} · Hành ${liveClock.elementHour}`
                    : `${liveClock.earthlyBranchHour} Hour · ${getElementLabelForCompass(liveClock.elementHour, lang)}`}
                </p>
              </div>

              <div className="rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/60 p-3.5">
                <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
                  {isVi ? 'Giờ Đồng Hồ' : 'Standard Clock'}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F5F2EA]">
                  {liveClock.standardClock}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                  Δ {formatOffsetLabel(liveClock.totalOffsetMin)}
                </p>
              </div>

              <div className="col-span-2 rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/60 p-3.5 sm:col-span-1">
                <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">
                  {isVi ? 'Vị trí Mặt Trời' : 'Sun Position'}
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F5F2EA]">
                  {sunPos.azimuthDeg.toFixed(0)}° · {sunPos.altitudeDeg > 0 ? `+${sunPos.altitudeDeg.toFixed(0)}°` : `${sunPos.altitudeDeg.toFixed(0)}°`}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-300">{sunPhaseLabel}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="solar-gps-btn"
                onClick={handleRequestGps}
                disabled={gpsStatus === 'locating'}
                className="btn-magnetic btn-ripple inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#E5C76B] via-[#D4AF37] to-[#B89228] px-4 text-xs font-semibold text-[#060913] shadow-[0_10px_28px_rgba(212,175,55,0.22)] transition hover:brightness-105 disabled:opacity-65 cursor-pointer"
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                <span>
                  {gpsStatus === 'locating'
                    ? isVi
                      ? 'Đang định vị...'
                      : 'Locating...'
                    : isVi
                    ? 'Lấy vị trí GPS thực'
                    : 'Use Live GPS'}
                </span>
              </button>

              {coords.source === 'gps' && (
                <button
                  type="button"
                  onClick={handleClearGps}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5F2EA]/15 bg-[#060913]/65 px-3 text-xs text-slate-300 transition hover:border-rose-400/45 hover:text-rose-200 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Xóa GPS' : 'Clear'}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="solar-city-select" className="text-[11px] text-slate-400">
                {isVi ? 'Hoặc chọn nhanh thành phố:' : 'Or quick-pick a city:'}
              </label>
              <select
                id="solar-city-select"
                data-testid="solar-city-select"
                onChange={(e) => handleSelectCity(e.target.value)}
                defaultValue=""
                className="min-h-[36px] rounded-lg border border-[#F5F2EA]/14 bg-[#060913]/85 px-2.5 text-xs text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
              >
                <option value="" disabled>
                  {isVi ? 'Chọn thành phố...' : 'Select city...'}
                </option>
                {GLOBAL_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isVi ? `${c.nameVi} (${c.countryVi})` : `${c.nameEn} (${c.countryEn})`}
                  </option>
                ))}
              </select>
            </div>

            {gpsNote && <p className="text-[11px] leading-relaxed text-amber-200/90">{gpsNote}</p>}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Sunrise className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
                {schedule.sunriseClock ?? '—'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Sun className="h-3.5 w-3.5 text-[#F8E8B0]" aria-hidden="true" />
                {schedule.solarNoonClock}
              </span>
              <span className="inline-flex items-center gap-1">
                <Sunset className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                {schedule.sunsetClock ?? '—'}
              </span>
              {schedule.dayLengthHours !== null && (
                <span>
                  {schedule.dayLengthHours}h {isVi ? 'ban ngày' : 'daylight'}
                </span>
              )}
            </div>
          </div>
        </div>
      </Panel>

      {/* Main Viewfinder Stage: 2D Horology Compass OR Live Camera AR */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <Panel className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/80 p-1">
              <button
                type="button"
                data-testid="solar-mode-2d"
                onClick={() => handleSelectViewMode('compass2d')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition cursor-pointer ${
                  viewMode === 'compass2d'
                    ? 'bg-[#D4AF37]/20 text-[#F8E8B0]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'La Bàn 2D' : '2D Compass'}</span>
              </button>
              <button
                type="button"
                data-testid="solar-mode-ar"
                onClick={() => handleSelectViewMode('camera-ar')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition cursor-pointer ${
                  viewMode === 'camera-ar'
                    ? 'bg-[#D4AF37]/20 text-[#F8E8B0]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cameraStatus === 'live' ? (
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isVi ? 'Camera AR' : 'Camera AR'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="solar-north-toggle"
                onClick={() => setNorthRefMode((m) => (m === 'true' ? 'magnetic' : 'true'))}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#F5F2EA]/14 bg-[#060913]/75 px-2.5 text-[11px] font-medium text-slate-200 transition hover:border-[#D4AF37]/45 cursor-pointer"
                title={
                  isVi
                    ? `Độ lệch từ trường ước tính tại đây: ${declinationDeg >= 0 ? '+' : ''}${declinationDeg}°`
                    : `Estimated magnetic declination here: ${declinationDeg >= 0 ? '+' : ''}${declinationDeg}°`
                }
              >
                <span className="text-[#E5C76B]">
                  {northRefMode === 'true' ? (isVi ? 'Bắc Thực' : 'True N') : isVi ? 'Bắc Từ' : 'Mag N'}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-400">
                  {declinationDeg >= 0 ? `+${declinationDeg}°` : `${declinationDeg}°`}
                </span>
              </button>

              <button
                type="button"
                data-testid="solar-lock-btn"
                onClick={() =>
                  setLockedHeadingDeg((prev) => (prev === null ? Math.round(headingDeg) : null))
                }
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                  lockedHeadingDeg !== null
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#F5F2EA]/14 bg-[#060913]/75 text-slate-300 hover:border-[#D4AF37]/45'
                }`}
              >
                {lockedHeadingDeg !== null ? (
                  <>
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{lockedHeadingDeg}°</span>
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVi ? 'Khóa góc' : 'Lock'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="solar-haptics-btn"
                onClick={() => setHapticsEnabled((v) => !v)}
                aria-label={isVi ? 'Bật/tắt rung nhẹ khi qua hướng chính' : 'Toggle cardinal haptic tick'}
                className={`inline-flex min-h-[34px] w-9 items-center justify-center rounded-lg border transition cursor-pointer ${
                  hapticsEnabled
                    ? 'border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/70 text-slate-500'
                }`}
              >
                <Vibrate className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="solar-sensor-btn"
                onClick={handleEnableCompassSensor}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer ${
                  sensorStatus === 'live'
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F8E8B0] hover:bg-[#D4AF37]/20'
                }`}
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {sensorStatus === 'live'
                    ? isVi
                      ? 'Đang tự xoay'
                      : 'Auto-Tracking'
                    : sensorStatus === 'needs-permission'
                    ? isVi
                      ? 'Cấp quyền xoay'
                      : 'Enable Sensor'
                    : isVi
                    ? 'Tự xoay'
                    : 'Auto Sensor'}
                </span>
              </button>
            </div>
          </div>

          {/* Honest sensor stability / calibration notice */}
          {sensorQuality.needsCalibration && sensorStatus === 'live' && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-950/25 px-3.5 py-2 text-[11px] text-amber-100">
              {isVi
                ? `Nhiễu từ trường nhẹ (±${sensorQuality.meanJitterDeg}°). Hãy đưa điện thoại ra xa loa/nam châm và xoay hình số 8 để chuẩn xác hơn.`
                : `Mild magnetic interference (±${sensorQuality.meanJitterDeg}°). Move away from metal/speakers and trace a figure-8 to calibrate.`}
            </div>
          )}

          {viewMode === 'compass2d' ? (
            <div className="relative mx-auto flex w-full max-w-[380px] flex-col items-center">
              <div className="relative aspect-square w-full touch-none">
                <canvas
                  ref={canvasRef}
                  data-testid="solar-compass-canvas"
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className="h-full w-full cursor-grab active:cursor-grabbing"
                  aria-label={
                    isVi
                      ? 'La bàn thiên văn 2D tự xoay chống nghiêng hiển thị phương hướng và quỹ đạo mặt trời'
                      : '2D tilt-compensated auto-rotating astronomical compass displaying directions and solar trajectory'
                  }
                />
                {/* Center readout */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5C76B]">
                    {isVi ? headingInfo.labelVi : headingInfo.labelEn}
                  </span>
                  <span
                    data-testid="solar-heading-readout"
                    className="font-display text-4xl font-semibold tabular-nums text-[#F5F2EA]"
                  >
                    {Math.round(headingInfo.headingDeg)}°
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-300">
                    {headingInfo.mountain24Vi} · {headingInfo.trigramVi}
                  </span>
                  {lockedHeadingDeg !== null ? (
                    <span
                      data-testid="solar-lock-delta"
                      className={`mt-1 font-mono text-[11px] font-semibold tabular-nums ${
                        Math.abs(signedAngleDiff(lockedHeadingDeg, headingInfo.headingDeg)) <= 3
                          ? 'text-emerald-300'
                          : 'text-amber-200'
                      }`}
                    >
                      {(() => {
                        const d = signedAngleDiff(lockedHeadingDeg, headingInfo.headingDeg);
                        if (Math.abs(d) <= 3) return isVi ? '✓ Chuẩn góc khóa' : '✓ Aligned';
                        return d > 0
                          ? `↻ +${Math.round(d)}°`
                          : `↺ ${Math.round(d)}°`;
                      })()}
                    </span>
                  ) : (
                    headingInfo.batTrach.starName && (
                      <span
                        className={`mt-1 text-[11px] font-semibold ${
                          headingInfo.batTrach.status === 'favorable'
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {headingInfo.batTrach.starName}
                      </span>
                    )
                  )}
                </div>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {sensorStatus === 'live'
                  ? isVi
                    ? `Đang định vị tự động · ${northRefMode === 'true' ? 'Bắc Thực' : 'Bắc Từ'} · ${
                        sensorQuality.stability === 'high'
                          ? 'Ổn định cao'
                          : sensorQuality.stability === 'medium'
                          ? 'Ổn định vừa'
                          : sensorQuality.stability === 'low'
                          ? 'Cần hiệu chuẩn'
                          : 'Đang lấy mẫu'
                      }`
                    : `Auto-tracking · ${northRefMode === 'true' ? 'True North' : 'Magnetic'} · ${sensorQuality.stability}`
                  : isVi
                  ? 'Có thể kéo xoay trực tiếp mặt la bàn bằng tay/chuột'
                  : 'Drag directly on the dial to rotate manually'}
              </p>
            </div>
          ) : (
            <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#050811]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover opacity-85"
              />
              {/* Obsidian vignette + AR HUD */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060913]/72 via-transparent to-[#060913]/78" />

              {/* World-Fixed Smooth Azimuth Tick Tape (zero label flicker) */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-11 overflow-hidden border-b border-[#E5C76B]/20 bg-[#060913]/50">
                {computeHeadingTapeTicks(headingDeg, 45, 5).map((tick) => (
                  <div
                    key={tick.markDeg}
                    className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                    style={{ left: `${tick.leftPct}%` }}
                  >
                    {tick.label ? (
                      <span
                        className={`mb-0.5 font-mono text-[10px] ${
                          tick.isCardinal ? 'font-semibold text-[#F8E8B0]' : 'text-slate-300'
                        }`}
                      >
                        {tick.label}
                      </span>
                    ) : null}
                    <span
                      className={`block w-px ${
                        tick.isCardinal ? 'h-3 bg-[#F8E8B0]' : tick.markDeg % 15 === 0 ? 'h-2 bg-[#D4AF37]/60' : 'h-1 bg-slate-500/50'
                      }`}
                    />
                  </div>
                ))}
                <span className="absolute bottom-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-[#F8E8B0]" />
              </div>

              {/* Horizon line */}
              <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#E5C76B]/45" />

              {/* Top Azimuth Readout */}
              <div className="pointer-events-none absolute inset-x-4 top-12 flex items-center justify-between text-xs font-mono tabular-nums text-[#F8E8B0]">
                <span>{Math.round(headingInfo.headingDeg)}° {isVi ? headingInfo.labelVi : headingInfo.labelEn}</span>
                <span>{sunPhaseLabel}</span>
              </div>

              {/* Real Sun AR Marker */}
              {sunInFov && (
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center"
                  style={{ left: `${sunArXPercent}%`, top: `${sunArYPercent}%` }}
                >
                  <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-[#FFE89A] bg-[#D4AF37]/30 shadow-[0_0_24px_rgba(248,220,120,0.65)]">
                    <Sun className="h-4 w-4 text-[#FFE89A]" aria-hidden="true" />
                  </div>
                  <span className="mt-1 inline-block rounded bg-[#060913]/80 px-1.5 py-0.5 font-mono text-[10px] text-[#FFE89A]">
                    {sunPos.azimuthDeg.toFixed(0)}° / {sunPos.altitudeDeg.toFixed(0)}°
                  </span>
                </div>
              )}

              {/* Center Precision Reticle */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`relative h-14 w-14 rounded-full border transition ${
                    lockedHeadingDeg !== null &&
                    Math.abs(signedAngleDiff(lockedHeadingDeg, headingInfo.headingDeg)) <= 3
                      ? 'border-emerald-300 shadow-[0_0_20px_rgba(52,211,153,0.45)]'
                      : 'border-[#E5C76B]/60'
                  }`}
                >
                  <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F8E8B0]" />
                </div>
              </div>

              {!sunInFov && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg border border-[#D4AF37]/35 bg-[#060913]/85 px-3 py-1 text-[11px] text-[#F8E8B0] whitespace-nowrap">
                  {sunDeltaDeg > 0
                    ? isVi
                      ? `Xoay sang phải ${Math.round(Math.abs(sunDeltaDeg))}° để thấy Mặt Trời`
                      : `Turn right ${Math.round(Math.abs(sunDeltaDeg))}° to align Sun`
                    : isVi
                    ? `Xoay sang trái ${Math.round(Math.abs(sunDeltaDeg))}° để thấy Mặt Trời`
                    : `Turn left ${Math.round(Math.abs(sunDeltaDeg))}° to align Sun`}
                </div>
              )}
            </div>
          )}

          {/* Manual rotation control for desktop / precision room checks */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                {isVi ? 'Góc ngắm thủ công (máy tính / kiểm tra trước)' : 'Manual heading angle (desktop preview)'}
              </span>
              <span className="font-mono tabular-nums text-[#F8E8B0]">{Math.round(headingDeg)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              step={1}
              data-testid="solar-heading-slider"
              value={Math.round(headingDeg)}
              onChange={(e) => setManualHeading(Number(e.target.value))}
              aria-label={isVi ? 'Chỉnh góc phương vị la bàn' : 'Adjust compass heading angle'}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#1C263B] accent-[#D4AF37]"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {[
                { label: isVi ? 'Bắc 0°' : 'N 0°', deg: 0 },
                { label: isVi ? 'Đông 90°' : 'E 90°', deg: 90 },
                { label: isVi ? 'Nam 180°' : 'S 180°', deg: 180 },
                { label: isVi ? 'Tây 270°' : 'W 270°', deg: 270 },
                { label: isVi ? 'Hướng nắng' : 'Aim Sun', deg: Math.round(sunPos.azimuthDeg) % 360 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => setManualHeading(btn.deg)}
                  className="rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-[#D4AF37]/45 hover:text-[#F8E8B0] cursor-pointer"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </Panel>

        {/* Practical Glare, Desk Orientation & Bát Trạch Insights */}
        <div className="space-y-4">
          <Panel className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
                {isVi ? 'Phân tích hướng đang ngắm' : 'Aimed Direction Analysis'}
              </h3>
              <span className="font-mono text-xs tabular-nums text-[#E5C76B]">
                {isVi ? headingInfo.labelVi : headingInfo.labelEn} · {headingInfo.mountain24Vi}
              </span>
            </div>

            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-[#F8E8B0]">
                {isVi ? `Ánh sáng thực: ${glare.labelVi}` : `Natural Light: ${glare.labelEn}`}
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                {isVi ? glare.tipVi : glare.tipEn}
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 space-y-1.5 ${
                headingInfo.batTrach.status === 'favorable'
                  ? 'border-emerald-400/35 bg-emerald-950/25'
                  : headingInfo.batTrach.status === 'caution'
                  ? 'border-rose-400/30 bg-rose-950/20'
                  : 'border-[#F5F2EA]/10 bg-[#060913]/60'
              }`}
            >
              <p className="text-xs font-semibold text-[#F5F2EA]">
                {headingInfo.batTrach.starName
                  ? isVi
                    ? `Bát Trạch (Biểu tượng): ${headingInfo.batTrach.starName}`
                    : `Eight Mansions (Symbolic): ${headingInfo.batTrach.starName}`
                  : isVi
                  ? 'Bát Trạch cá nhân (Biểu tượng)'
                  : 'Personal Eight Mansions (Symbolic)'}
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                {isVi ? headingInfo.batTrach.noteVi : headingInfo.batTrach.noteEn}
              </p>
            </div>

            {auspiciousDirs.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">
                  {isVi ? '4 hướng thuận mệnh của bạn' : 'Your 4 Favorable Directions'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {auspiciousDirs.map((d) => {
                    const degMap: Record<string, number> = {
                      Bắc: 0,
                      'Đông Bắc': 45,
                      Đông: 90,
                      'Đông Nam': 135,
                      Nam: 180,
                      'Tây Nam': 225,
                      Tây: 270,
                      'Tây Bắc': 315,
                    };
                    const targetDeg = degMap[d.direction] ?? 0;
                    return (
                      <button
                        key={d.direction}
                        type="button"
                        onClick={() => setManualHeading(targetDeg)}
                        className="flex flex-col items-start rounded-xl border border-emerald-400/20 bg-[#060913]/65 px-3 py-2 text-left transition hover:border-emerald-400/50 cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-emerald-200">{d.direction}</span>
                        <span className="text-[11px] text-slate-400">
                          {d.star} · {targetDeg}°
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </Panel>

          <Panel className="space-y-2 p-4">
            <div className="flex items-start gap-2.5 text-xs text-slate-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <p className="leading-relaxed">
                {isVi
                  ? 'Riêng tư tuyệt đối: toàn bộ khung hình Camera và tọa độ GPS đều xử lý trực tiếp ngay trên trình duyệt của bạn — không tải ảnh hay vị trí lên bất kỳ máy chủ nào.'
                  : 'Privacy-first: camera frames and GPS coordinates are processed strictly on your device — zero images or locations are uploaded anywhere.'}
              </p>
            </div>
          </Panel>
        </div>
      </div>

      {/* Actionable Daily Sunlight & Circadian Windows */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
              {isVi ? 'Nhịp ánh sáng thực tại vị trí của bạn' : 'Daily Sunlight Rhythm at Your Location'}
            </h3>
            <p className="text-xs text-slate-400">
              {isVi
                ? `Tính trực tiếp từ bình minh (${schedule.sunriseClock ?? '—'}), chính ngọ (${schedule.solarNoonClock}) và hoàng hôn (${schedule.sunsetClock ?? '—'}) hôm nay.`
                : `Computed directly from today’s sunrise (${schedule.sunriseClock ?? '—'}), solar noon (${schedule.solarNoonClock}), and sunset (${schedule.sunsetClock ?? '—'}).`}
            </p>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {isVi ? 'Độ lệch kinh độ' : 'Lon offset'}: {formatOffsetLabel(schedule.longitudeOffsetMin)} · EoT:{' '}
            {formatOffsetLabel(schedule.equationOfTimeMin)}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {circadian.map((w) => (
            <div
              key={w.id}
              data-testid={`solar-window-${w.id}`}
              className={`rounded-xl border p-4 space-y-2 transition ${
                w.status === 'active'
                  ? 'border-[#D4AF37]/70 bg-[#111B33] shadow-[0_10px_28px_rgba(212,175,55,0.12)]'
                  : 'border-[#F5F2EA]/10 bg-[#060913]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold tabular-nums text-[#F8E8B0]">
                  {w.rangeClock}
                </span>
                <span
                  className={`text-[10.5px] font-medium ${
                    w.status === 'active'
                      ? 'text-emerald-300'
                      : w.status === 'upcoming'
                      ? 'text-slate-300'
                      : 'text-slate-500'
                  }`}
                >
                  {w.status === 'active'
                    ? isVi
                      ? 'Đang diễn ra'
                      : 'Now'
                    : w.status === 'upcoming' && w.startsInMin !== null
                    ? formatCountdownMin(w.startsInMin, isVi)
                    : isVi
                    ? 'Đã qua'
                    : 'Passed'}
                </span>
              </div>
              <p className="text-sm font-semibold text-[#F5F2EA]">
                {isVi ? w.titleVi : w.titleEn}
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                {isVi ? w.tipVi : w.tipEn}
              </p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
