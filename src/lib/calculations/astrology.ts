/**
 * Deterministic Tropical Western Astrology Astronomical Calculator.
 * Ephemeris approximation using J2000.0 Keplerian mean orbital elements & equation of center
 * (Jean Meeus, Astronomical Algorithms; Paul Schlyter planetary approximations).
 * Coordinate system: Tropical Geocentric Ecliptic · Whole Sign Houses.
 * Strictly classified as SYMBOLIC interpretation.
 */

import { convertLunarToSolar, jdFromDate } from './calendar';
import type { BirthProfile } from '../types';

export interface ZodiacSign {
  index: number;
  nameVi: string;
  nameEn: string;
  symbol: string;
  element: 'Fire' | 'Earth' | 'Air' | 'Water';
  elementVi: string;
}

export const ZODIAC_SIGNS: ZodiacSign[] = [
  { index: 0, nameVi: 'Bạch Dương', nameEn: 'Aries', symbol: '♈', element: 'Fire', elementVi: 'Hỏa' },
  { index: 1, nameVi: 'Kim Ngưu', nameEn: 'Taurus', symbol: '♉', element: 'Earth', elementVi: 'Thổ' },
  { index: 2, nameVi: 'Song Tử', nameEn: 'Gemini', symbol: '♊', element: 'Air', elementVi: 'Khí' },
  { index: 3, nameVi: 'Cự Giải', nameEn: 'Cancer', symbol: '♋', element: 'Water', elementVi: 'Thủy' },
  { index: 4, nameVi: 'Sư Tử', nameEn: 'Leo', symbol: '♌', element: 'Fire', elementVi: 'Hỏa' },
  { index: 5, nameVi: 'Xử Nữ', nameEn: 'Virgo', symbol: '♍', element: 'Earth', elementVi: 'Thổ' },
  { index: 6, nameVi: 'Thiên Bình', nameEn: 'Libra', symbol: '♎', element: 'Air', elementVi: 'Khí' },
  { index: 7, nameVi: 'Bọ Cạp', nameEn: 'Scorpio', symbol: '♏', element: 'Water', elementVi: 'Thủy' },
  { index: 8, nameVi: 'Nhân Mã', nameEn: 'Sagittarius', symbol: '♐', element: 'Fire', elementVi: 'Hỏa' },
  { index: 9, nameVi: 'Ma Kết', nameEn: 'Capricorn', symbol: '♑', element: 'Earth', elementVi: 'Thổ' },
  { index: 10, nameVi: 'Bảo Bình', nameEn: 'Aquarius', symbol: '♒', element: 'Air', elementVi: 'Khí' },
  { index: 11, nameVi: 'Song Ngư', nameEn: 'Pisces', symbol: '♓', element: 'Water', elementVi: 'Thủy' },
];

export interface PlanetPosition {
  id: string;
  nameVi: string;
  nameEn: string;
  symbol: string;
  longitude: number; // 0..360
  sign: ZodiacSign;
  degreeInSign: number; // 0..30
  house: number; // 1..12 Whole Sign
  isRetrograde?: boolean;
  meaning: string;
}

export interface PlanetaryAspect {
  planetA: string;
  planetB: string;
  type: 'Conjunction' | 'Sextile' | 'Square' | 'Trine' | 'Opposition';
  typeVi: string;
  exactAngle: number;
  actualAngle: number;
  orb: number;
  nature: 'Hài hòa' | 'Thử thách' | 'Tập trung';
}

export interface ChartRulerInfo {
  planetId: string;
  nameVi: string;
  nameEn: string;
  symbol: string;
  sign: ZodiacSign;
  house: number;
  isRetrograde: boolean;
}

export interface LunarPhaseInfo {
  angleDeg: number; // 0..360 elongation Moon - Sun
  illuminationPct: number; // 0..100
  phaseVi: string;
  phaseEn: string;
  archetypeVi: string;
}

export interface NatalChart {
  epistemicClass: 'SYMBOLIC';
  zodiacSystem: string;
  houseSystem: string;
  julianDayUT: number;
  sunSign: ZodiacSign;
  moonSign: ZodiacSign;
  ascendant: { longitude: number; sign: ZodiacSign; degreeInSign: number };
  midheaven: { longitude: number; sign: ZodiacSign; degreeInSign: number };
  northNode: { longitude: number; sign: ZodiacSign; degreeInSign: number; house: number };
  southNode: { longitude: number; sign: ZodiacSign; degreeInSign: number; house: number };
  chartRuler: ChartRulerInfo;
  lunarPhase: LunarPhaseInfo;
  planets: PlanetPosition[];
  aspects: PlanetaryAspect[];
  transitsNow: { planet: string; currentSign: ZodiacSign; natalHouse: number; isRetrograde?: boolean; note: string }[];
  elementBalance: Record<'Fire' | 'Earth' | 'Air' | 'Water', number>;
  modalityBalance: Record<'Cardinal' | 'Fixed' | 'Mutable', number>;
  ephemerisNote: string;
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function norm360(x: number): number {
  let r = x % 360;
  if (r < 0) r += 360;
  return r;
}

export function getJulianDayUT(year: number, month: number, day: number, utcHourDecimal: number): number {
  const baseJD = jdFromDate(day, month, year) - 0.5;
  return baseJD + utcHourDecimal / 24;
}

function computeSunLongitude(d: number): number {
  // d = days since J2000.0
  const L = norm360(280.460 + 0.9856474 * d);
  const g = norm360(357.528 + 0.9856003 * d) * DEG;
  return norm360(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
}

function computeMoonLongitude(d: number): number {
  const L = norm360(218.316 + 13.176396 * d);
  const M = norm360(134.963 + 13.064993 * d) * DEG;
  const F = norm360(93.272 + 13.229350 * d) * DEG;
  const D = norm360(297.850 + 12.190749 * d) * DEG;
  const Ms = norm360(357.529 + 0.985600 * d) * DEG;
  return norm360(
    L +
      6.289 * Math.sin(M) +
      1.274 * Math.sin(2 * D - M) +
      0.658 * Math.sin(2 * D) +
      0.214 * Math.sin(2 * M) -
      0.186 * Math.sin(Ms) -
      0.114 * Math.sin(2 * F)
  );
}

interface OrbitalElems {
  N0: number; Nd: number;
  i0: number; id: number;
  w0: number; wd: number;
  a: number;
  e0: number; ed: number;
  M0: number; Md: number;
}

function helioXY(el: OrbitalElems, d: number): { x: number; y: number } {
  const N = norm360(el.N0 + el.Nd * d) * DEG;
  const inc = (el.i0 + el.id * d) * DEG;
  const w = norm360(el.w0 + el.wd * d) * DEG;
  const a = el.a;
  const e = el.e0 + el.ed * d;
  const M = norm360(el.M0 + el.Md * d) * DEG;

  // Solve Kepler's equation E - e*sin(E) = M (3 Newton iterations)
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let iter = 0; iter < 4; iter++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
  }
  const xv = a * (Math.cos(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);

  const xh = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(inc));
  const yh = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(inc));
  return { x: xh, y: yh };
}

function earthHelioXY(d: number): { x: number; y: number } {
  const sunLon = computeSunLongitude(d) * DEG;
  const M = norm360(357.528 + 0.9856003 * d) * DEG;
  const r = 1.00014 - 0.01671 * Math.cos(M) - 0.00014 * Math.cos(2 * M);
  return { x: -r * Math.cos(sunLon), y: -r * Math.sin(sunLon) };
}

const PLANET_ELEMS: Record<string, OrbitalElems> = {
  mercury: { N0: 48.3313, Nd: 3.24587e-5, i0: 7.0047, id: 5.0e-8, w0: 29.1241, wd: 1.01444e-5, a: 0.387098, e0: 0.205635, ed: 5.59e-10, M0: 168.6562, Md: 4.0923344368 },
  venus: { N0: 76.6799, Nd: 2.46590e-5, i0: 3.3946, id: 2.75e-8, w0: 54.8910, wd: 1.38374e-5, a: 0.723330, e0: 0.006773, ed: -1.302e-9, M0: 48.0052, Md: 1.6021302244 },
  mars: { N0: 49.5574, Nd: 2.11081e-5, i0: 1.8497, id: -1.78e-8, w0: 286.5016, wd: 2.92961e-5, a: 1.523688, e0: 0.093405, ed: 2.516e-9, M0: 18.6021, Md: 0.5240207766 },
  jupiter: { N0: 100.4542, Nd: 2.76854e-5, i0: 1.3030, id: -1.557e-7, w0: 273.8777, wd: 1.64505e-5, a: 5.20256, e0: 0.048498, ed: 4.469e-9, M0: 19.8950, Md: 0.0830853001 },
  saturn: { N0: 113.6634, Nd: 2.38980e-5, i0: 2.4886, id: -1.081e-7, w0: 339.3939, wd: 2.97661e-5, a: 9.55475, e0: 0.055546, ed: -9.499e-9, M0: 316.9670, Md: 0.0334442282 },
  uranus: { N0: 74.0005, Nd: 1.3978e-5, i0: 0.7733, id: 1.9e-8, w0: 96.6612, wd: 3.0565e-5, a: 19.18171, e0: 0.047318, ed: 7.45e-9, M0: 142.5905, Md: 0.011725806 },
  neptune: { N0: 131.7806, Nd: 3.0173e-5, i0: 1.7700, id: -2.55e-7, w0: 272.8461, wd: -6.027e-6, a: 30.05826, e0: 0.008606, ed: 2.15e-9, M0: 260.2471, Md: 0.005995147 },
  pluto: { N0: 110.299, Nd: 0, i0: 17.141, id: 0, w0: 113.834, wd: 0, a: 39.482, e0: 0.2488, ed: 0, M0: 14.53, Md: 0.003977 },
};

export function computeGeocentricLon(planetKey: string, d: number): number {
  if (planetKey === 'sun') return computeSunLongitude(d);
  if (planetKey === 'moon') return computeMoonLongitude(d);
  const el = PLANET_ELEMS[planetKey];
  // Paul Schlyter orbital elements use epoch 1999 Dec 31.0 UT (JD 2451543.5 = J2000.0 - 1.5d)
  const dElem = planetKey === 'pluto' ? d : d + 1.5;
  const p = helioXY(el, dElem);
  const e = earthHelioXY(d);
  return norm360(Math.atan2(p.y - e.y, p.x - e.x) * RAD);
}

function computeAscAndMC(jdUT: number, latitudeDeg: number, longitudeDeg: number) {
  const T = (jdUT - 2451545.0) / 36525;
  const gmst = norm360(
    280.46061837 + 360.98564736629 * (jdUT - 2451545.0) + 0.000387933 * T * T
  );
  const lst = norm360(gmst + longitudeDeg) * DEG;
  const eps = (23.4392911 - 0.0130042 * T) * DEG;
  const lat = latitudeDeg * DEG;

  const mcLon = norm360(Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps)) * RAD);
  const ascLon = norm360(
    Math.atan2(
      Math.cos(lst),
      -(Math.sin(eps) * Math.tan(lat) + Math.cos(eps) * Math.sin(lst))
    ) * RAD
  );
  return { ascLon, mcLon };
}

function signFromLon(lon: number): { sign: ZodiacSign; degreeInSign: number } {
  const normalized = norm360(lon);
  const signIdx = Math.floor(normalized / 30) % 12;
  return {
    sign: ZODIAC_SIGNS[signIdx],
    degreeInSign: Number((normalized % 30).toFixed(1)),
  };
}

const PLANET_META = [
  { id: 'sun', nameVi: 'Mặt Trời', nameEn: 'Sun', symbol: '☉', meaning: 'Bản sắc cốt lõi, động lực sáng tạo và ý chí biểu đạt.' },
  { id: 'moon', nameVi: 'Mặt Trăng', nameEn: 'Moon', symbol: '☽', meaning: 'Đời sống cảm xúc, nhu cầu an toàn và phản xạ trực giác.' },
  { id: 'mercury', nameVi: 'Sao Thủy', nameEn: 'Mercury', symbol: '☿', meaning: 'Phong cách tư duy, học hỏi và truyền đạt thông tin.' },
  { id: 'venus', nameVi: 'Sao Kim', nameEn: 'Venus', symbol: '♀', meaning: 'Giá trị cá nhân, thẩm mỹ và cách xây dựng gắn kết.' },
  { id: 'mars', nameVi: 'Sao Hỏa', nameEn: 'Mars', symbol: '♂', meaning: 'Năng lượng hành động, quyết đoán và cách xử lý xung đột.' },
  { id: 'jupiter', nameVi: 'Sao Mộc', nameEn: 'Jupiter', symbol: '♃', meaning: 'Tầm nhìn mở rộng, niềm tin và khuynh hướng học thuật.' },
  { id: 'saturn', nameVi: 'Sao Thổ', nameEn: 'Saturn', symbol: '♄', meaning: 'Kỷ luật, trách nhiệm dài hạn và bài học trưởng thành.' },
  { id: 'uranus', nameVi: 'Sao Thiên Vương', nameEn: 'Uranus', symbol: '♅', meaning: 'Tinh thần đổi mới, độc lập và đột phá tư duy.' },
  { id: 'neptune', nameVi: 'Sao Hải Vương', nameEn: 'Neptune', symbol: '♆', meaning: 'Trí tưởng tượng, lý tưởng và cảm nhận tinh tế.' },
  { id: 'pluto', nameVi: 'Sao Diêm Vương', nameEn: 'Pluto', symbol: '♇', meaning: 'Quá trình chuyển hóa sâu sắc và tái thiết nội lực.' },
] as const;

const ASPECT_DEFS: { type: PlanetaryAspect['type']; typeVi: string; angle: number; orb: number; nature: PlanetaryAspect['nature'] }[] = [
  { type: 'Conjunction', typeVi: 'Trùng tụ', angle: 0, orb: 7, nature: 'Tập trung' },
  { type: 'Sextile', typeVi: 'Lục hợp', angle: 60, orb: 5, nature: 'Hài hòa' },
  { type: 'Square', typeVi: 'Vuông góc', angle: 90, orb: 6, nature: 'Thử thách' },
  { type: 'Trine', typeVi: 'Tam hợp', angle: 120, orb: 7, nature: 'Hài hòa' },
  { type: 'Opposition', typeVi: 'Đối đỉnh', angle: 180, orb: 7, nature: 'Thử thách' },
];

const SIGN_MODALITY: ('Cardinal' | 'Fixed' | 'Mutable')[] = [
  'Cardinal', 'Fixed', 'Mutable', // Aries, Taurus, Gemini
  'Cardinal', 'Fixed', 'Mutable', // Cancer, Leo, Virgo
  'Cardinal', 'Fixed', 'Mutable', // Libra, Scorpio, Sagittarius
  'Cardinal', 'Fixed', 'Mutable', // Capricorn, Aquarius, Pisces
];

// Classical/modern ruler of each sign for Chart Ruler synthesis
const SIGN_RULER_ID: string[] = [
  'mars', 'venus', 'mercury', 'moon', 'sun', 'mercury',
  'venus', 'pluto', 'jupiter', 'saturn', 'uranus', 'neptune',
];

function computeMeanLunarNode(d: number): number {
  // Jean Meeus Astronomical Algorithms Ch. 47 — Mean Longitude of Ascending Node (Ω)
  const T = d / 36525;
  return norm360(
    125.04452 - 1934.136261 * T + 0.0020708 * T * T + (T * T * T) / 450000
  );
}

function isPlanetRetrogradeAt(planetId: string, d: number): boolean {
  if (planetId === 'sun' || planetId === 'moon') return false;
  const lonBefore = computeGeocentricLon(planetId, d - 0.5);
  const lonAfter = computeGeocentricLon(planetId, d + 0.5);
  let delta = lonAfter - lonBefore;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta < 0;
}

function computeLunarPhase(sunLon: number, moonLon: number): LunarPhaseInfo {
  const angle = norm360(moonLon - sunLon);
  const illuminationPct = Math.round(((1 - Math.cos(angle * DEG)) / 2) * 100);
  if (angle < 22.5 || angle >= 337.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Non (Sóc)', phaseEn: 'New Moon', archetypeVi: 'Khởi phát bản năng, gieo ý niệm mới.' };
  }
  if (angle < 67.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Lưỡi Liềm Đầu Tháng', phaseEn: 'Waxing Crescent', archetypeVi: 'Vươn lên từ thử thách, bồi đắp quyết tâm.' };
  }
  if (angle < 112.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Thượng Huyền', phaseEn: 'First Quarter', archetypeVi: 'Hành động dứt khoát, vượt qua ngã rẽ.' };
  }
  if (angle < 157.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Trương Khuyết', phaseEn: 'Waxing Gibbous', archetypeVi: 'Tinh chỉnh kỹ năng, hoàn thiện chi tiết.' };
  }
  if (angle < 202.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Tròn (Vọng)', phaseEn: 'Full Moon', archetypeVi: 'Sáng tỏ nhận thức, cân bằng đối cực.' };
  }
  if (angle < 247.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Sau Rằm', phaseEn: 'Waning Gibbous', archetypeVi: 'Chia sẻ tri thức, truyền đạt kinh nghiệm.' };
  }
  if (angle < 292.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Hạ Huyền', phaseEn: 'Last Quarter', archetypeVi: 'Phản tư, buông bỏ khuôn mẫu cũ.' };
  }
  return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: 'Trăng Tàn (Balsamic)', phaseEn: 'Waning Crescent', archetypeVi: 'Chiều sâu trực giác, chuẩn bị chu kỳ mới.' };
}

export function calculateNatalChart(profile: BirthProfile, referenceDate = new Date()): NatalChart {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar =
    profile.inputType === 'lunar'
      ? convertLunarToSolar(profile.day, profile.month, profile.year, Boolean(profile.isLunarLeapMonth), tz)
      : { day: profile.day, month: profile.month, year: profile.year };

  const localHourDec = profile.hour + profile.minute / 60;
  const utcHourDec = localHourDec - tz;
  const jdUT = getJulianDayUT(solar.year, solar.month, solar.day, utcHourDec);
  const d = jdUT - 2451545.0;

  const { ascLon, mcLon } = computeAscAndMC(jdUT, profile.latitude ?? 10.7769, profile.longitude ?? 106.7009);
  const ascInfo = signFromLon(ascLon);
  const mcInfo = signFromLon(mcLon);

  const planets: PlanetPosition[] = PLANET_META.map((pm) => {
    const lon = computeGeocentricLon(pm.id, d);
    const { sign, degreeInSign } = signFromLon(lon);
    // Whole Sign house placement relative to Ascendant sign
    const house = ((sign.index - ascInfo.sign.index + 12) % 12) + 1;
    const isRetrograde = isPlanetRetrogradeAt(pm.id, d);
    return {
      id: pm.id,
      nameVi: pm.nameVi,
      nameEn: pm.nameEn,
      symbol: pm.symbol,
      longitude: Number(lon.toFixed(2)),
      sign,
      degreeInSign,
      house,
      isRetrograde,
      meaning: pm.meaning,
    };
  });

  // Mean Lunar Nodes (North Node ☊ / South Node ☋)
  const nnLon = computeMeanLunarNode(d);
  const snLon = norm360(nnLon + 180);
  const nnInfo = signFromLon(nnLon);
  const snInfo = signFromLon(snLon);
  const nnHouse = ((nnInfo.sign.index - ascInfo.sign.index + 12) % 12) + 1;
  const snHouse = ((snInfo.sign.index - ascInfo.sign.index + 12) % 12) + 1;

  // Chart Ruler (ruler of Ascendant sign)
  const rulerId = SIGN_RULER_ID[ascInfo.sign.index] ?? 'sun';
  const rulerPlanet = planets.find((p) => p.id === rulerId) ?? planets[0];
  const chartRuler: ChartRulerInfo = {
    planetId: rulerPlanet.id,
    nameVi: rulerPlanet.nameVi,
    nameEn: rulerPlanet.nameEn,
    symbol: rulerPlanet.symbol,
    sign: rulerPlanet.sign,
    house: rulerPlanet.house,
    isRetrograde: Boolean(rulerPlanet.isRetrograde),
  };

  const lunarPhase = computeLunarPhase(planets[0].longitude, planets[1].longitude);

  // Compute major aspects among the 10 bodies
  const aspects: PlanetaryAspect[] = [];
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      let diff = Math.abs(planets[i].longitude - planets[j].longitude);
      if (diff > 180) diff = 360 - diff;
      for (const ad of ASPECT_DEFS) {
        const orb = Math.abs(diff - ad.angle);
        if (orb <= ad.orb) {
          aspects.push({
            planetA: planets[i].nameVi,
            planetB: planets[j].nameVi,
            type: ad.type,
            typeVi: ad.typeVi,
            exactAngle: ad.angle,
            actualAngle: Number(diff.toFixed(1)),
            orb: Number(orb.toFixed(1)),
            nature: ad.nature,
          });
          break;
        }
      }
    }
  }
  aspects.sort((a, b) => a.orb - b.orb);

  // Transits at reference date
  const refJD = getJulianDayUT(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth() + 1,
    referenceDate.getUTCDate(),
    referenceDate.getUTCHours()
  );
  const dRef = refJD - 2451545.0;
  const transitPlanets = ['sun', 'mercury', 'mars', 'jupiter', 'saturn'] as const;
  const transitsNow = transitPlanets.map((pid) => {
    const meta = PLANET_META.find((p) => p.id === pid)!;
    const lon = computeGeocentricLon(pid, dRef);
    const rx = isPlanetRetrogradeAt(pid, dRef);
    const { sign } = signFromLon(lon);
    const natalHouse = ((sign.index - ascInfo.sign.index + 12) % 12) + 1;
    return {
      planet: meta.nameVi,
      currentSign: sign,
      natalHouse,
      isRetrograde: rx,
      note: `Quá cảnh tại cung ${sign.nameVi}${rx ? ' (Nghịch hành Rx)' : ''}, nhà số ${natalHouse} (Whole Sign).`,
    };
  });

  const elementBalance: NatalChart['elementBalance'] = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalityBalance: NatalChart['modalityBalance'] = { Cardinal: 0, Fixed: 0, Mutable: 0 };
  planets.forEach((p) => {
    elementBalance[p.sign.element] += 1;
    modalityBalance[SIGN_MODALITY[p.sign.index]] += 1;
  });

  const sunSign = planets[0].sign;
  const moonSign = planets[1].sign;

  return {
    epistemicClass: 'SYMBOLIC',
    zodiacSystem: 'Tropical Zodiac (Hoàng đạo Nhiệt đới)',
    houseSystem: 'Whole Sign Houses (Hệ nhà Toàn cung)',
    julianDayUT: Number(jdUT.toFixed(4)),
    sunSign,
    moonSign,
    ascendant: { longitude: Number(ascLon.toFixed(2)), sign: ascInfo.sign, degreeInSign: ascInfo.degreeInSign },
    midheaven: { longitude: Number(mcLon.toFixed(2)), sign: mcInfo.sign, degreeInSign: mcInfo.degreeInSign },
    northNode: { longitude: Number(nnLon.toFixed(2)), sign: nnInfo.sign, degreeInSign: nnInfo.degreeInSign, house: nnHouse },
    southNode: { longitude: Number(snLon.toFixed(2)), sign: snInfo.sign, degreeInSign: snInfo.degreeInSign, house: snHouse },
    chartRuler,
    lunarPhase,
    planets,
    aspects: aspects.slice(0, 14),
    transitsNow,
    elementBalance,
    modalityBalance,
    ephemerisNote:
      'Tính toán theo phương trình quỹ đạo Kepler J2000.0 (Jean Meeus / Schlyter), tích hợp phát hiện Nghịch hành (Rx), Bắc/Nam Giao (La Hầu/Kế Đô) và Pha Trăng lúc sinh. Mang ý nghĩa biểu tượng văn hóa, không thay thế khẳng định khoa học.',
  };
}
