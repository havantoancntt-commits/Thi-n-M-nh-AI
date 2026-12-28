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

export interface NatalChart {
  epistemicClass: 'SYMBOLIC';
  zodiacSystem: string;
  houseSystem: string;
  julianDayUT: number;
  sunSign: ZodiacSign;
  moonSign: ZodiacSign;
  ascendant: { longitude: number; sign: ZodiacSign; degreeInSign: number };
  midheaven: { longitude: number; sign: ZodiacSign; degreeInSign: number };
  planets: PlanetPosition[];
  aspects: PlanetaryAspect[];
  transitsNow: { planet: string; currentSign: ZodiacSign; natalHouse: number; note: string }[];
  elementBalance: Record<'Fire' | 'Earth' | 'Air' | 'Water', number>;
  ephemerisNote: string;
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function norm360(x: number): number {
  let r = x % 360;
  if (r < 0) r += 360;
  return r;
}

function getJulianDayUT(year: number, month: number, day: number, utcHourDecimal: number): number {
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

function computeGeocentricLon(planetKey: string, d: number): number {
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
    return {
      id: pm.id,
      nameVi: pm.nameVi,
      nameEn: pm.nameEn,
      symbol: pm.symbol,
      longitude: Number(lon.toFixed(2)),
      sign,
      degreeInSign,
      house,
      meaning: pm.meaning,
    };
  });

  // Compute major aspects among the first 7 classical planets + outer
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
    const { sign } = signFromLon(lon);
    const natalHouse = ((sign.index - ascInfo.sign.index + 12) % 12) + 1;
    return {
      planet: meta.nameVi,
      currentSign: sign,
      natalHouse,
      note: `Quá cảnh tại cung ${sign.nameVi}, nhà số ${natalHouse} (Whole Sign).`,
    };
  });

  const elementBalance: NatalChart['elementBalance'] = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  planets.forEach((p) => {
    elementBalance[p.sign.element] += 1;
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
    planets,
    aspects: aspects.slice(0, 14),
    transitsNow,
    elementBalance,
    ephemerisNote:
      'Tính toán theo phương trình quỹ đạo Kepler J2000.0 (Jean Meeus / Schlyter), sai số xấp xỉ ≤ 0.5°–1° cho hành tinh ngoài. Mang ý nghĩa biểu tượng văn hóa, không dùng để khẳng định sự kiện khoa học chắc chắn.',
  };
}
