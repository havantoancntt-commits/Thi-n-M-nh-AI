/**
 * Pure, deterministic AR Sky Dome & Live Natal Transit Engine.
 * Zero DOM dependencies — safe for Node unit testing and SSR.
 *
 * Computes:
 * - Julian Day (UT) & Greenwich / Local Sidereal Time (GMST / LST)
 * - Geocentric tropical ecliptic longitudes for Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn
 * - Equatorial (RA/Dec) -> Topocentric Horizontal (Altitude/Azimuth) coordinates for any GPS point
 * - 12 Zodiac ecliptic ring arc points above & below the horizon
 * - Active transits comparing current sky planets against the user's Natal Chart
 * - Camera AR rectilinear projection & 2D stereographic sky-chart projection
 *
 * Astronomical math based on Jean Meeus / Paul Schlyter J2000.0 Keplerian approximations.
 * Transit meanings are strictly classified as SYMBOLIC interpretation.
 */

import { ZODIAC_SIGNS, type NatalChart, type ZodiacSign } from './astrology';
import { normalizeDeg360, signedAngleDiff } from './solarCompass';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const OBLIQUITY_J2000_DEG = 23.439291;

export type SkyPlanetId = 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn';

export interface SkyPlanetBody {
  id: SkyPlanetId;
  nameVi: string;
  nameEn: string;
  symbol: string;
  colorHex: string;
  eclipticLonDeg: number;
  eclipticLatDeg: number;
  raDeg: number;
  decDeg: number;
  altitudeDeg: number; // -90..+90
  azimuthDeg: number; // 0=N, 90=E, 180=S, 270=W
  isVisible: boolean; // altitude >= -1
  sign: ZodiacSign;
  degreeInSign: number;
  meaningVi: string;
  meaningEn: string;
}

export interface SkyZodiacPoint {
  sign: ZodiacSign;
  eclipticLonDeg: number;
  altitudeDeg: number;
  azimuthDeg: number;
  isVisible: boolean;
}

export interface ActiveTransitAspect {
  skyPlanet: SkyPlanetId;
  skySymbol: string;
  skyNameVi: string;
  skyNameEn: string;
  natalPlanetId: string;
  natalSymbol: string;
  natalNameVi: string;
  natalNameEn: string;
  type: 'Conjunction' | 'Sextile' | 'Square' | 'Trine' | 'Opposition';
  typeVi: string;
  typeEn: string;
  orbDeg: number;
  exactAngleDeg: number;
  nature: 'harmony' | 'tension' | 'focus';
  summaryVi: string;
  summaryEn: string;
}

export interface SkyDomeSnapshot {
  timestampIso: string;
  julianDayUT: number;
  lstDeg: number;
  latitude: number;
  longitude: number;
  planets: SkyPlanetBody[];
  zodiacPoints: SkyZodiacPoint[];
  visibleCount: number;
  transits: ActiveTransitAspect[];
  dominantSkyPlanet: SkyPlanetBody;
}

export function dateToJulianDayUT(date: Date): number {
  return date.getTime() / 86_400_000 + 2_440_587.5;
}

export function computeGmstDeg(jdUT: number): number {
  const d = jdUT - 2_451_545.0;
  const gmst = 280.46061837 + 360.98564736629 * d;
  return normalizeDeg360(gmst);
}

export function computeLocalSiderealDeg(jdUT: number, longitudeDeg: number): number {
  return normalizeDeg360(computeGmstDeg(jdUT) + longitudeDeg);
}

export function eclipticToEquatorial(lonDeg: number, latDeg = 0, obliquityDeg = OBLIQUITY_J2000_DEG): {
  raDeg: number;
  decDeg: number;
} {
  const l = lonDeg * DEG;
  const b = latDeg * DEG;
  const e = obliquityDeg * DEG;

  const sinDec = Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));

  const y = Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e);
  const x = Math.cos(l);
  const ra = normalizeDeg360(Math.atan2(y, x) * RAD);

  return { raDeg: ra, decDeg: dec * RAD };
}

export function equatorialToHorizontal(params: {
  raDeg: number;
  decDeg: number;
  lstDeg: number;
  latitudeDeg: number;
}): { altitudeDeg: number; azimuthDeg: number } {
  const ha = normalizeDeg360(params.lstDeg - params.raDeg) * DEG;
  const dec = params.decDeg * DEG;
  const lat = params.latitudeDeg * DEG;

  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const y = -Math.sin(ha) * Math.cos(dec);
  const x = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha);
  const az = normalizeDeg360(Math.atan2(y, x) * RAD);

  return {
    altitudeDeg: Number((alt * RAD).toFixed(2)),
    azimuthDeg: Number(az.toFixed(2)),
  };
}

interface OrbitalElements {
  N: number;
  i: number;
  w: number;
  a: number;
  e: number;
  M: number;
}

function solveEccentricAnomaly(Mdeg: number, e: number): number {
  const M = normalizeDeg360(Mdeg) * DEG;
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let k = 0; k < 5; k += 1) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-6) break;
  }
  return E;
}

function heliocentricXYZ(el: OrbitalElements): { x: number; y: number; z: number } {
  const E = solveEccentricAnomaly(el.M, el.e);
  const xv = el.a * (Math.cos(E) - el.e);
  const yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);

  const N = el.N * DEG;
  const i = el.i * DEG;
  const w = el.w * DEG;
  const u = v + w;

  const x = r * (Math.cos(N) * Math.cos(u) - Math.sin(N) * Math.sin(u) * Math.cos(i));
  const y = r * (Math.sin(N) * Math.cos(u) + Math.cos(N) * Math.sin(u) * Math.cos(i));
  const z = r * (Math.sin(u) * Math.sin(i));
  return { x, y, z };
}

function computeSunGeoLon(d: number): { lon: number; xEarth: number; yEarth: number } {
  const w = 282.9404 + 4.70935e-5 * d;
  const e = 0.016709 - 1.151e-9 * d;
  const M = normalizeDeg360(356.047 + 0.9856002585 * d);
  const E = solveEccentricAnomaly(M, e);
  const xv = Math.cos(E) - e;
  const yv = Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv) * RAD;
  const r = Math.hypot(xv, yv);
  const lon = normalizeDeg360(v + w);
  // Heliocentric Earth vector is opposite geocentric Sun vector
  const xs = r * Math.cos(lon * DEG);
  const ys = r * Math.sin(lon * DEG);
  return { lon, xEarth: -xs, yEarth: -ys };
}

function computeMoonEcliptic(d: number): { lon: number; lat: number } {
  const L0 = normalizeDeg360(218.3164 + 13.17639648 * d);
  const M = normalizeDeg360(134.9634 + 13.06499295 * d) * DEG;
  const Ms = normalizeDeg360(357.5291 + 0.98560028 * d) * DEG;
  const D = normalizeDeg360(297.8502 + 12.19074912 * d) * DEG;
  const F = normalizeDeg360(93.2721 + 13.22935024 * d) * DEG;

  const lon = normalizeDeg360(
    L0 +
      6.289 * Math.sin(M) +
      1.274 * Math.sin(2 * D - M) +
      0.658 * Math.sin(2 * D) +
      0.214 * Math.sin(2 * M) -
      0.186 * Math.sin(Ms) -
      0.114 * Math.sin(2 * F)
  );
  const lat =
    5.128 * Math.sin(F) +
    0.28 * Math.sin(M + F) +
    0.277 * Math.sin(M - F) +
    0.173 * Math.sin(2 * D - F);

  return { lon, lat };
}

const PLANET_META: Record<
  SkyPlanetId,
  { nameVi: string; nameEn: string; symbol: string; colorHex: string; meaningVi: string; meaningEn: string }
> = {
  sun: {
    nameVi: 'Mặt Trời',
    nameEn: 'Sun',
    symbol: '☉',
    colorHex: '#F8E8B0',
    meaningVi: 'Sinh khí, ý thức trung tâm & định hướng chủ đạo.',
    meaningEn: 'Vitality, core consciousness, and central purpose.',
  },
  moon: {
    nameVi: 'Mặt Trăng',
    nameEn: 'Moon',
    symbol: '☽',
    colorHex: '#E2E8F0',
    meaningVi: 'Cảm xúc, nhịp sinh học & trực giác phản chiếu.',
    meaningEn: 'Emotional rhythm, intuition, and restorative energy.',
  },
  mercury: {
    nameVi: 'Sao Thủy',
    nameEn: 'Mercury',
    symbol: '☿',
    colorHex: '#93C5FD',
    meaningVi: 'Tư duy, giao tiếp, phân tích & tốc độ xử lý thông tin.',
    meaningEn: 'Mind, communication, negotiation, and clarity.',
  },
  venus: {
    nameVi: 'Sao Kim',
    nameEn: 'Venus',
    symbol: '♀',
    colorHex: '#F9A8D4',
    meaningVi: 'Thẩm mỹ, hòa hợp quan hệ & cảm nhận giá trị.',
    meaningEn: 'Aesthetics, harmony in relationships, and values.',
  },
  mars: {
    nameVi: 'Sao Hỏa',
    nameEn: 'Mars',
    symbol: '♂',
    colorHex: '#FCA5A5',
    meaningVi: 'Động lực hành động, bản lĩnh & quyết đoán.',
    meaningEn: 'Drive, courage, execution, and decisive action.',
  },
  jupiter: {
    nameVi: 'Sao Mộc',
    nameEn: 'Jupiter',
    symbol: '♃',
    colorHex: '#FCD34D',
    meaningVi: 'Mở rộng tầm nhìn, trí tuệ & cơ hội dài hạn.',
    meaningEn: 'Expansion, wisdom, perspective, and opportunity.',
  },
  saturn: {
    nameVi: 'Sao Thổ',
    nameEn: 'Saturn',
    symbol: '♄',
    colorHex: '#CBD5E1',
    meaningVi: 'Kỷ luật, cấu trúc, trách nhiệm & độ bền vững.',
    meaningEn: 'Discipline, structure, responsibility, and mastery.',
  },
};

function computePlanetEcliptic(id: Exclude<SkyPlanetId, 'sun' | 'moon'>, d: number, xEarth: number, yEarth: number) {
  let el: OrbitalElements;
  if (id === 'mercury') {
    el = {
      N: 48.3313 + 3.24587e-5 * d,
      i: 7.0047 + 5.0e-8 * d,
      w: 29.1241 + 1.01444e-5 * d,
      a: 0.387098,
      e: 0.205635 + 5.59e-10 * d,
      M: 168.6562 + 4.0923344368 * d,
    };
  } else if (id === 'venus') {
    el = {
      N: 76.6799 + 2.4659e-5 * d,
      i: 3.3946 + 2.75e-8 * d,
      w: 54.891 + 1.38374e-5 * d,
      a: 0.72333,
      e: 0.006773 - 1.302e-9 * d,
      M: 48.0052 + 1.6021302244 * d,
    };
  } else if (id === 'mars') {
    el = {
      N: 49.5574 + 2.11081e-5 * d,
      i: 1.8497 - 1.78e-8 * d,
      w: 286.5016 + 2.92961e-5 * d,
      a: 1.523688,
      e: 0.093405 + 2.516e-9 * d,
      M: 18.6021 + 0.5240207766 * d,
    };
  } else if (id === 'jupiter') {
    el = {
      N: 100.4542 + 2.76854e-5 * d,
      i: 1.303 - 1.557e-7 * d,
      w: 273.8777 + 1.64505e-5 * d,
      a: 5.20256,
      e: 0.048498 + 4.469e-9 * d,
      M: 19.895 + 0.0830853001 * d,
    };
  } else {
    el = {
      N: 113.6634 + 2.3898e-5 * d,
      i: 2.4886 - 1.081e-7 * d,
      w: 339.3939 + 2.97661e-5 * d,
      a: 9.55475,
      e: 0.055546 - 9.499e-9 * d,
      M: 316.967 + 0.0334442282 * d,
    };
  }
  const h = heliocentricXYZ(el);
  const gx = h.x - xEarth;
  const gy = h.y - yEarth;
  const gz = h.z;
  const lon = normalizeDeg360(Math.atan2(gy, gx) * RAD);
  const lat = Math.atan2(gz, Math.hypot(gx, gy)) * RAD;
  return { lon, lat };
}

const TRANSIT_ANGLES: {
  type: ActiveTransitAspect['type'];
  typeVi: string;
  typeEn: string;
  angle: number;
  maxOrb: number;
  nature: ActiveTransitAspect['nature'];
}[] = [
  { type: 'Conjunction', typeVi: 'Trùng tụ (0°)', typeEn: 'Conjunction (0°)', angle: 0, maxOrb: 5.5, nature: 'focus' },
  { type: 'Trine', typeVi: 'Tam hợp (120°)', typeEn: 'Trine (120°)', angle: 120, maxOrb: 5, nature: 'harmony' },
  { type: 'Sextile', typeVi: 'Lục hợp (60°)', typeEn: 'Sextile (60°)', angle: 60, maxOrb: 4, nature: 'harmony' },
  { type: 'Square', typeVi: 'Vuông góc (90°)', typeEn: 'Square (90°)', angle: 90, maxOrb: 4.5, nature: 'tension' },
  { type: 'Opposition', typeVi: 'Đối đỉnh (180°)', typeEn: 'Opposition (180°)', angle: 180, maxOrb: 5, nature: 'tension' },
];

export function computeActiveNatalTransits(
  skyPlanets: ReadonlyArray<SkyPlanetBody>,
  natal: NatalChart | null
): ActiveTransitAspect[] {
  if (!natal || !Array.isArray(natal.planets)) return [];
  const results: ActiveTransitAspect[] = [];

  for (const sky of skyPlanets) {
    for (const nat of natal.planets) {
      const diff = Math.abs(signedAngleDiff(sky.eclipticLonDeg, nat.longitude));
      for (const spec of TRANSIT_ANGLES) {
        const orb = Math.abs(diff - spec.angle);
        if (orb <= spec.maxOrb) {
          const natureVi =
            spec.nature === 'harmony'
              ? 'thuận dòng, dễ mở rộng'
              : spec.nature === 'tension'
                ? 'tạo áp lực chuyển hóa, cần bình tĩnh'
                : 'khuếch đại trọng tâm chú ý';
          const natureEn =
            spec.nature === 'harmony'
              ? 'flowing and supportive'
              : spec.nature === 'tension'
                ? 'dynamic tension calling for awareness'
                : 'amplified focus and activation';
          results.push({
            skyPlanet: sky.id,
            skySymbol: sky.symbol,
            skyNameVi: sky.nameVi,
            skyNameEn: sky.nameEn,
            natalPlanetId: nat.id,
            natalSymbol: nat.symbol,
            natalNameVi: nat.nameVi,
            natalNameEn: nat.nameEn,
            type: spec.type,
            typeVi: spec.typeVi,
            typeEn: spec.typeEn,
            orbDeg: Number(orb.toFixed(1)),
            exactAngleDeg: spec.angle,
            nature: spec.nature,
            summaryVi: `${sky.nameVi} thực tại ${spec.typeVi} với ${nat.nameVi} gốc (sai số ${orb.toFixed(1)}°) — xu hướng ${natureVi}.`,
            summaryEn: `Transit ${sky.nameEn} ${spec.typeEn} natal ${nat.nameEn} (orb ${orb.toFixed(1)}°) — ${natureEn}.`,
          });
          break;
        }
      }
    }
  }

  return results.sort((a, b) => a.orbDeg - b.orbDeg).slice(0, 10);
}

/**
 * Computes full live sky dome snapshot at the observer's GPS position and timestamp.
 */
export function computeSkyDomeSnapshot(params: {
  date: Date;
  latitude: number;
  longitude: number;
  natal?: NatalChart | null;
}): SkyDomeSnapshot {
  const jdUT = dateToJulianDayUT(params.date);
  // Schlyter day count relative to 2000 Jan 0.0 UT (JD 2451543.5)
  const d = jdUT - 2_451_543.5;
  const lstDeg = computeLocalSiderealDeg(jdUT, params.longitude);
  const sunData = computeSunGeoLon(d);
  const moonData = computeMoonEcliptic(d);

  const ids: SkyPlanetId[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
  const planets: SkyPlanetBody[] = ids.map((id) => {
    const meta = PLANET_META[id];
    let lon = 0;
    let lat = 0;
    if (id === 'sun') {
      lon = sunData.lon;
    } else if (id === 'moon') {
      lon = moonData.lon;
      lat = moonData.lat;
    } else {
      const p = computePlanetEcliptic(id, d, sunData.xEarth, sunData.yEarth);
      lon = p.lon;
      lat = p.lat;
    }
    const eq = eclipticToEquatorial(lon, lat);
    const hz = equatorialToHorizontal({
      raDeg: eq.raDeg,
      decDeg: eq.decDeg,
      lstDeg,
      latitudeDeg: params.latitude,
    });
    const signIndex = Math.floor(normalizeDeg360(lon) / 30) % 12;
    const sign = ZODIAC_SIGNS[signIndex];
    const degreeInSign = Number((normalizeDeg360(lon) % 30).toFixed(1));
    return {
      id,
      nameVi: meta.nameVi,
      nameEn: meta.nameEn,
      symbol: meta.symbol,
      colorHex: meta.colorHex,
      eclipticLonDeg: Number(lon.toFixed(2)),
      eclipticLatDeg: Number(lat.toFixed(2)),
      raDeg: eq.raDeg,
      decDeg: eq.decDeg,
      altitudeDeg: hz.altitudeDeg,
      azimuthDeg: hz.azimuthDeg,
      isVisible: hz.altitudeDeg >= -1,
      sign,
      degreeInSign,
      meaningVi: meta.meaningVi,
      meaningEn: meta.meaningEn,
    };
  });

  const zodiacPoints: SkyZodiacPoint[] = ZODIAC_SIGNS.map((sign) => {
    const lon = sign.index * 30 + 15;
    const eq = eclipticToEquatorial(lon, 0);
    const hz = equatorialToHorizontal({
      raDeg: eq.raDeg,
      decDeg: eq.decDeg,
      lstDeg,
      latitudeDeg: params.latitude,
    });
    return {
      sign,
      eclipticLonDeg: lon,
      altitudeDeg: hz.altitudeDeg,
      azimuthDeg: hz.azimuthDeg,
      isVisible: hz.altitudeDeg >= 0,
    };
  });

  const transits = computeActiveNatalTransits(planets, params.natal ?? null);
  const dominantSkyPlanet = [...planets].sort((a, b) => b.altitudeDeg - a.altitudeDeg)[0];

  return {
    timestampIso: params.date.toISOString(),
    julianDayUT: Number(jdUT.toFixed(5)),
    lstDeg: Number(lstDeg.toFixed(2)),
    latitude: params.latitude,
    longitude: params.longitude,
    planets,
    zodiacPoints,
    visibleCount: planets.filter((p) => p.isVisible).length,
    transits,
    dominantSkyPlanet,
  };
}

/**
 * Projects a sky object's Altitude/Azimuth into normalized viewport coordinates (0..100%)
 * for an AR camera window centered on (viewAzimuthDeg, viewAltitudeDeg).
 */
export function projectAltAzToArViewport(params: {
  targetAzDeg: number;
  targetAltDeg: number;
  viewAzDeg: number;
  viewAltDeg: number;
  fovXDeg?: number;
  fovYDeg?: number;
}): { xPct: number; yPct: number; inView: boolean } {
  const fovX = params.fovXDeg ?? 72;
  const fovY = params.fovYDeg ?? 58;
  const dAz = signedAngleDiff(params.targetAzDeg, params.viewAzDeg);
  const dAlt = params.targetAltDeg - params.viewAltDeg;
  const xPct = 50 + (dAz / (fovX / 2)) * 50;
  const yPct = 50 - (dAlt / (fovY / 2)) * 50;
  const inView = xPct >= -6 && xPct <= 106 && yPct >= -6 && yPct <= 106;
  return { xPct, yPct, inView };
}

/**
 * Stereographic top-down projection onto a circular sky dome (0..radius, zenith at center,
 * North at top, East at left — classic astronomical sky-chart orientation).
 */
export function projectAltAzToDome(params: {
  altitudeDeg: number;
  azimuthDeg: number;
  radius: number;
}): { x: number; y: number; rFrac: number } {
  const clampedAlt = Math.max(-15, Math.min(90, params.altitudeDeg));
  const rFrac = Math.max(0, (90 - clampedAlt) / 90);
  const r = rFrac * params.radius;
  // Classic sky map looking up: North is up, East is left
  const angleRad = (90 + params.azimuthDeg) * DEG;
  return {
    x: r * Math.cos(angleRad),
    y: -r * Math.sin(angleRad),
    rFrac,
  };
}

/**
 * Exact rear-camera optical elevation angle (-90..+90 deg) from W3C DeviceOrientation
 * Euler angles: beta=90° upright faces the horizon (0°), beta=135° looks 45° up,
 * beta=180° points straight up at zenith (+90°).
 */
export function computeCameraElevationDeg(
  beta: number | null,
  gamma: number | null = 0
): number | null {
  if (typeof beta !== 'number' || !Number.isFinite(beta)) return null;
  const b = beta * DEG;
  const g = (typeof gamma === 'number' && Number.isFinite(gamma) ? gamma : 0) * DEG;
  const camUp = Math.max(-1, Math.min(1, -Math.cos(b) * Math.cos(g)));
  const elevDeg = Math.asin(camUp) * RAD;
  const rounded = Number(Math.max(-15, Math.min(89, elevDeg)).toFixed(1));
  return rounded === 0 ? 0 : rounded;
}

const COMPASS_8_VI = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'] as const;
const COMPASS_8_SHORT_VI = ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'] as const;
const COMPASS_8_EN = ['North', 'NE', 'East', 'SE', 'South', 'SW', 'West', 'NW'] as const;
const COMPASS_8_SHORT_EN = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function formatCompassDirectionLabel(
  azimuthDeg: number,
  isVi: boolean
): { short: string; full: string; deg: number } {
  const clean = normalizeDeg360(azimuthDeg);
  const idx = Math.round(clean / 45) % 8;
  return {
    short: isVi ? COMPASS_8_SHORT_VI[idx] : COMPASS_8_SHORT_EN[idx],
    full: isVi ? COMPASS_8_VI[idx] : COMPASS_8_EN[idx],
    deg: Math.round(clean) % 360,
  };
}

export function formatAltitudeBandLabel(altitudeDeg: number, isVi: boolean): string {
  if (altitudeDeg < -2) return isVi ? 'Dưới chân trời' : 'Below horizon';
  if (altitudeDeg < 12) return isVi ? 'Gần chân trời' : 'Near horizon';
  if (altitudeDeg < 38) return isVi ? 'Tầm thấp' : 'Low sky';
  if (altitudeDeg < 68) return isVi ? 'Lưng trời' : 'Mid sky';
  return isVi ? 'Đỉnh trời' : 'Near zenith';
}

export interface ArHorizonTick {
  markDeg: number;
  leftPct: number;
  isCardinal: boolean;
  label: string | null;
}

/**
 * Generates world-fixed azimuth ribbon ticks for the top of the AR viewfinder.
 */
export function buildArHorizonTapeTicks(
  viewAzDeg: number,
  fovXDeg = 72,
  isVi = true
): ArHorizonTick[] {
  const half = fovXDeg / 2;
  const clean = normalizeDeg360(viewAzDeg);
  const step = 15;
  const base = Math.round(clean / step) * step;
  const ticks: ArHorizonTick[] = [];

  for (let off = -60; off <= 60; off += step) {
    const markDeg = Math.round(normalizeDeg360(base + off));
    const delta = signedAngleDiff(markDeg, clean);
    if (Math.abs(delta) > half + 2) continue;
    const isCardinal = markDeg % 90 === 0;
    const isIntercardinal = markDeg % 45 === 0;
    const label = isIntercardinal
      ? formatCompassDirectionLabel(markDeg, isVi).short
      : markDeg % 30 === 0
        ? `${markDeg}°`
        : null;
    ticks.push({
      markDeg,
      leftPct: 50 + (delta / half) * 50,
      isCardinal,
      label,
    });
  }
  return ticks;
}

export interface TargetGuidance {
  dAzDeg: number; // + turn right, - turn left
  dAltDeg: number; // + tilt up, - tilt down
  distanceDeg: number;
  pointerAngleDeg: number; // CSS rotation (0 = right, 90 = down, -90 = up, 180 = left)
  inCenter: boolean;
  hintText: string;
}

/**
 * Computes intuitive directional guidance from current view center toward a selected planet.
 */
export function computeTargetGuidance(params: {
  targetAzDeg: number;
  targetAltDeg: number;
  viewAzDeg: number;
  viewAltDeg: number;
  isVi: boolean;
}): TargetGuidance {
  const dAz = signedAngleDiff(params.targetAzDeg, params.viewAzDeg);
  const dAlt = params.targetAltDeg - params.viewAltDeg;
  const distanceDeg = Math.hypot(dAz, dAlt);
  // Screen space: +x = right (+dAz), +y = down (-dAlt)
  const pointerAngleDeg = Math.atan2(-dAlt, dAz) * RAD;
  const inCenter = distanceDeg <= 8;

  if (inCenter) {
    return {
      dAzDeg: Number(dAz.toFixed(1)),
      dAltDeg: Number(dAlt.toFixed(1)),
      distanceDeg: Number(distanceDeg.toFixed(1)),
      pointerAngleDeg,
      inCenter: true,
      hintText: params.isVi ? 'Đã khóa ngay tâm ngắm' : 'Locked at center reticle',
    };
  }

  const parts: string[] = [];
  if (Math.abs(dAz) >= 6) {
    parts.push(
      params.isVi
        ? `${dAz > 0 ? 'Xoay phải' : 'Xoay trái'} ${Math.round(Math.abs(dAz))}°`
        : `Turn ${dAz > 0 ? 'right' : 'left'} ${Math.round(Math.abs(dAz))}°`
    );
  }
  if (Math.abs(dAlt) >= 6) {
    parts.push(
      params.isVi
        ? `${dAlt > 0 ? 'ngẩng lên' : 'hạ xuống'} ${Math.round(Math.abs(dAlt))}°`
        : `tilt ${dAlt > 0 ? 'up' : 'down'} ${Math.round(Math.abs(dAlt))}°`
    );
  }

  return {
    dAzDeg: Number(dAz.toFixed(1)),
    dAltDeg: Number(dAlt.toFixed(1)),
    distanceDeg: Number(distanceDeg.toFixed(1)),
    pointerAngleDeg,
    inCenter: false,
    hintText:
      parts.length > 0
        ? parts.join(' · ')
        : params.isVi
          ? 'Sắp vào tâm ngắm'
          : 'Almost centered',
  };
}
