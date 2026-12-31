/**
 * Pure, deterministic Global Relocation & Travel Meridian Atlas Engine (Mục 2).
 *
 * Computes real astronomical solar quantities (Equation of Time, True Solar Time,
 * Sunrise/Sunset, Solar Noon, Haversine distance, Great-Circle initial bearing,
 * and Astrocartography planetary MC/IC meridian lines from the natal chart) paired
 * transparently with Eastern Bát Trạch directional alignment.
 *
 * All metaphysical layers are strictly labeled SYMBOLIC.
 */

import type { NatalChart } from './astrology';
import type { BatTrachReport } from './numerology';
import { jdFromDate } from './calendar';
import type { BirthProfile, Language } from '../types';

export interface AtlasCity {
  id: string;
  nameVi: string;
  nameEn: string;
  countryVi: string;
  countryEn: string;
  region: 'Asia' | 'Europe' | 'Americas' | 'Oceania';
  lat: number; // +N / -S
  lon: number; // +E / -W
  tzOffset: number; // standard UTC offset hours
}

export interface CompassDirectionInfo {
  code: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  labelVi: string; // matches BatTrach directions ('Bắc', 'Đông Bắc', ...)
  labelEn: string;
}

export interface MeridianLine {
  planetId: string;
  nameVi: string;
  nameEn: string;
  symbol: string;
  mcLongitude: number; // -180..180 East-positive
  icLongitude: number; // opposite side (+-180)
  colorHex: string;
}

export interface MeridianProximity {
  planetId: string;
  nameVi: string;
  nameEn: string;
  symbol: string;
  lineType: 'MC' | 'IC';
  lineLon: number;
  distanceDeg: number; // 0..180
  noteVi: string;
  noteEn: string;
  colorHex: string;
}

export interface LocalSolarMetrics {
  equationOfTimeMin: number;
  longitudeOffsetMin: number;
  totalSolarOffsetMin: number; // True Solar Time - Standard Clock Time
  sunriseClock: string | null; // HH:MM local standard clock, null if polar
  solarNoonClock: string;
  sunsetClock: string | null;
  dayLengthHours: number | null;
  goldenWindowsLocal: [string, string]; // Classical Giờ Mão / Ngọ shifted to True Solar Clock
}

export interface CityEvaluation {
  epistemicClass: 'SYMBOLIC';
  homeCity: AtlasCity;
  city: AtlasCity;
  distanceKm: number;
  bearingDeg: number;
  compass: CompassDirectionInfo;
  solar: LocalSolarMetrics;
  batTrachMatch: {
    status: 'favorable' | 'caution' | 'neutral';
    starName: string | null;
    noteVi: string;
    noteEn: string;
  };
  nearestMeridians: MeridianProximity[];
  alignmentScore: number; // Transparent symbolic score 35..96
  scoreBreakdown: {
    directionPts: number;
    meridianPts: number;
    solarSyncPts: number;
  };
}

export const GLOBAL_CITIES: readonly AtlasCity[] = [
  { id: 'hanoi', nameVi: 'Hà Nội', nameEn: 'Hanoi', countryVi: 'Việt Nam', countryEn: 'Vietnam', region: 'Asia', lat: 21.0285, lon: 105.8542, tzOffset: 7 },
  { id: 'hcmc', nameVi: 'TP. Hồ Chí Minh', nameEn: 'Ho Chi Minh City', countryVi: 'Việt Nam', countryEn: 'Vietnam', region: 'Asia', lat: 10.8231, lon: 106.6297, tzOffset: 7 },
  { id: 'danang', nameVi: 'Đà Nẵng', nameEn: 'Da Nang', countryVi: 'Việt Nam', countryEn: 'Vietnam', region: 'Asia', lat: 16.0544, lon: 108.2022, tzOffset: 7 },
  { id: 'bangkok', nameVi: 'Bangkok', nameEn: 'Bangkok', countryVi: 'Thái Lan', countryEn: 'Thailand', region: 'Asia', lat: 13.7563, lon: 100.5018, tzOffset: 7 },
  { id: 'singapore', nameVi: 'Singapore', nameEn: 'Singapore', countryVi: 'Singapore', countryEn: 'Singapore', region: 'Asia', lat: 1.3521, lon: 103.8198, tzOffset: 8 },
  { id: 'taipei', nameVi: 'Đài Bắc', nameEn: 'Taipei', countryVi: 'Đài Loan', countryEn: 'Taiwan', region: 'Asia', lat: 25.033, lon: 121.5654, tzOffset: 8 },
  { id: 'hongkong', nameVi: 'Hồng Kông', nameEn: 'Hong Kong', countryVi: 'Hồng Kông', countryEn: 'Hong Kong', region: 'Asia', lat: 22.3193, lon: 114.1694, tzOffset: 8 },
  { id: 'shanghai', nameVi: 'Thượng Hải', nameEn: 'Shanghai', countryVi: 'Trung Quốc', countryEn: 'China', region: 'Asia', lat: 31.2304, lon: 121.4737, tzOffset: 8 },
  { id: 'seoul', nameVi: 'Seoul', nameEn: 'Seoul', countryVi: 'Hàn Quốc', countryEn: 'South Korea', region: 'Asia', lat: 37.5665, lon: 126.978, tzOffset: 9 },
  { id: 'tokyo', nameVi: 'Tokyo', nameEn: 'Tokyo', countryVi: 'Nhật Bản', countryEn: 'Japan', region: 'Asia', lat: 35.6762, lon: 139.6503, tzOffset: 9 },
  { id: 'dubai', nameVi: 'Dubai', nameEn: 'Dubai', countryVi: 'UAE', countryEn: 'UAE', region: 'Asia', lat: 25.2048, lon: 55.2708, tzOffset: 4 },
  { id: 'london', nameVi: 'London', nameEn: 'London', countryVi: 'Anh', countryEn: 'UK', region: 'Europe', lat: 51.5074, lon: -0.1278, tzOffset: 0 },
  { id: 'paris', nameVi: 'Paris', nameEn: 'Paris', countryVi: 'Pháp', countryEn: 'France', region: 'Europe', lat: 48.8566, lon: 2.3522, tzOffset: 1 },
  { id: 'zurich', nameVi: 'Zurich', nameEn: 'Zurich', countryVi: 'Thụy Sĩ', countryEn: 'Switzerland', region: 'Europe', lat: 47.3769, lon: 8.5417, tzOffset: 1 },
  { id: 'newyork', nameVi: 'New York', nameEn: 'New York', countryVi: 'Hoa Kỳ', countryEn: 'USA', region: 'Americas', lat: 40.7128, lon: -74.006, tzOffset: -5 },
  { id: 'sanfrancisco', nameVi: 'San Francisco', nameEn: 'San Francisco', countryVi: 'Hoa Kỳ', countryEn: 'USA', region: 'Americas', lat: 37.7749, lon: -122.4194, tzOffset: -8 },
  { id: 'toronto', nameVi: 'Toronto', nameEn: 'Toronto', countryVi: 'Canada', countryEn: 'Canada', region: 'Americas', lat: 43.6532, lon: -79.3832, tzOffset: -5 },
  { id: 'sydney', nameVi: 'Sydney', nameEn: 'Sydney', countryVi: 'Úc', countryEn: 'Australia', region: 'Oceania', lat: -33.8688, lon: 151.2093, tzOffset: 10 },
];

const COMPASS_8: readonly CompassDirectionInfo[] = [
  { code: 'N', labelVi: 'Bắc', labelEn: 'North' },
  { code: 'NE', labelVi: 'Đông Bắc', labelEn: 'Northeast' },
  { code: 'E', labelVi: 'Đông', labelEn: 'East' },
  { code: 'SE', labelVi: 'Đông Nam', labelEn: 'Southeast' },
  { code: 'S', labelVi: 'Nam', labelEn: 'South' },
  { code: 'SW', labelVi: 'Tây Nam', labelEn: 'Southwest' },
  { code: 'W', labelVi: 'Tây', labelEn: 'West' },
  { code: 'NW', labelVi: 'Tây Bắc', labelEn: 'Northwest' },
];

const PLANET_COLORS: Record<string, string> = {
  sun: '#E5C76B',
  moon: '#CBD5E1',
  mercury: '#7DD3FC',
  venus: '#F9A8D4',
  mars: '#F59E6B',
  jupiter: '#6EE7B7',
  saturn: '#A78BFA',
};

const MC_MEANINGS: Record<string, { vi: string; en: string }> = {
  sun: { vi: 'Sức bật sự nghiệp, uy tín & khả năng hiện diện rõ nét.', en: 'Visibility, leadership momentum, and clear personal expression.' },
  moon: { vi: 'Cảm giác thuộc về, nhịp sinh hoạt dễ chịu & trực giác.', en: 'Emotional ease, sense of home, and intuitive flow.' },
  mercury: { vi: 'Học tập, giao thương, truyền thông & kết nối ý tưởng.', en: 'Communication, writing, commerce, and agile networking.' },
  venus: { vi: 'Hài hòa quan hệ, thẩm mỹ, hợp tác thuận duyên.', en: 'Warmth in relationships, aesthetics, and graceful alliances.' },
  mars: { vi: 'Chủ động hành động, cạnh tranh & năng lượng bứt phá.', en: 'Drive, boldness, and fast-paced execution energy.' },
  jupiter: { vi: 'Mở rộng cơ hội, quý nhân, học thuật & tầm nhìn quốc tế.', en: 'Expansion, mentorship, study, and broad opportunity.' },
  saturn: { vi: 'Kỷ luật, bền bỉ, xây nền móng dài hạn có trách nhiệm.', en: 'Structure, patience, and durable long-term mastery.' },
};

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function normalizeLon180(deg: number): number {
  let x = ((deg + 180) % 360 + 360) % 360 - 180;
  if (x === -180) x = 180;
  return x;
}

export function angularLonDiff(a: number, b: number): number {
  const diff = Math.abs(normalizeLon180(a - b));
  return Number(diff.toFixed(1));
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(0, 1 - s)));
  return Math.round(R * c);
}

export function computeInitialBearing(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): { bearingDeg: number; compass: CompassDirectionInfo } {
  if (Math.abs(lat1 - lat2) < 0.001 && Math.abs(lon1 - lon2) < 0.001) {
    return { bearingDeg: 0, compass: COMPASS_8[0] };
  }
  const phi1 = lat1 * DEG;
  const phi2 = lat2 * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  const bearingDeg = Number((((Math.atan2(y, x) * RAD) + 360) % 360).toFixed(1));
  const idx = Math.round(bearingDeg / 45) % 8;
  return { bearingDeg, compass: COMPASS_8[idx] };
}

function formatClockFromMinutes(totalMin: number): string {
  const wrapped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function dayOfYearUtc(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const diff = date.getTime() - start;
  return Math.max(1, Math.min(366, Math.floor(diff / 86400000)));
}

/**
 * Compute True Solar Time offset, Equation of Time, Sunrise/Solar Noon/Sunset,
 * and local golden windows shifted accurately to destination longitude.
 */
export function computeLocalSolarMetrics(
  city: AtlasCity,
  refDate: Date = new Date()
): LocalSolarMetrics {
  const doy = dayOfYearUtc(refDate);
  const B = ((360 / 365) * (doy - 81)) * DEG;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const lonOffset = (city.lon - city.tzOffset * 15) * 4;
  const totalSolarOffset = lonOffset + eot;

  // Solar declination approximation (degrees)
  const decDeg = -23.44 * Math.cos(((360 / 365) * (doy + 10)) * DEG);
  const decRad = decDeg * DEG;
  const latRad = city.lat * DEG;

  const noonMin = 720 - totalSolarOffset;
  const cosH =
    (Math.cos(90.833 * DEG) - Math.sin(latRad) * Math.sin(decRad)) /
    (Math.cos(latRad) * Math.cos(decRad));

  let sunriseClock: string | null = null;
  let sunsetClock: string | null = null;
  let dayLengthHours: number | null = null;

  if (cosH >= -1 && cosH <= 1) {
    const halfDayMin = (Math.acos(cosH) * RAD) * 4;
    sunriseClock = formatClockFromMinutes(noonMin - halfDayMin);
    sunsetClock = formatClockFromMinutes(noonMin + halfDayMin);
    dayLengthHours = Number(((halfDayMin * 2) / 60).toFixed(1));
  }

  // Classical focus windows centered on True Solar morning (08:00) and afternoon (14:00)
  const morningStart = 8 * 60 - totalSolarOffset;
  const afternoonStart = 14 * 60 - totalSolarOffset;
  const goldenWindowsLocal: [string, string] = [
    `${formatClockFromMinutes(morningStart - 60)}–${formatClockFromMinutes(morningStart + 60)}`,
    `${formatClockFromMinutes(afternoonStart - 60)}–${formatClockFromMinutes(afternoonStart + 60)}`,
  ];

  return {
    equationOfTimeMin: Number(eot.toFixed(1)),
    longitudeOffsetMin: Number(lonOffset.toFixed(1)),
    totalSolarOffsetMin: Number(totalSolarOffset.toFixed(1)),
    sunriseClock,
    solarNoonClock: formatClockFromMinutes(noonMin),
    sunsetClock,
    dayLengthHours,
    goldenWindowsLocal,
  };
}

/**
 * Format current local clock time & True Solar Time inside any destination city.
 */
export function getCityClocks(
  city: AtlasCity,
  totalSolarOffsetMin: number,
  now: Date = new Date()
): { standardClock: string; trueSolarClock: string } {
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const stdMin = utcMinutes + city.tzOffset * 60;
  return {
    standardClock: formatClockFromMinutes(stdMin),
    trueSolarClock: formatClockFromMinutes(stdMin + totalSolarOffsetMin),
  };
}

/**
 * Compute Astrocartography Midheaven (MC) & Imum Coeli (IC) longitudes from birth chart.
 * Uses Greenwich Mean Sidereal Time at birth UTC + ecliptic-to-equatorial Right Ascension.
 */
export function computeAstrocartographyLines(
  birth: BirthProfile,
  natal: NatalChart
): MeridianLine[] {
  const tz = birth.timezoneOffsetHours ?? 7;
  const jd0 = jdFromDate(birth.day, birth.month, birth.year) - 0.5; // UTC 0h approx
  const birthHourUtc = birth.hour + (birth.minute ?? 0) / 60 - tz;
  const jdUtc = jd0 + birthHourUtc / 24;
  const d = jdUtc - 2451545.0;

  // Greenwich Mean Sidereal Time (degrees 0..360)
  const gmstDeg = ((280.46061837 + 360.98564736629 * d) % 360 + 360) % 360;
  const oblRad = 23.4393 * DEG;

  const targetIds = new Set(['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn']);
  const lines: MeridianLine[] = [];

  for (const p of natal.planets) {
    if (!targetIds.has(p.id)) continue;
    const lonRad = p.longitude * DEG;
    const raDeg =
      ((Math.atan2(Math.sin(lonRad) * Math.cos(oblRad), Math.cos(lonRad)) * RAD) + 360) % 360;
    const mcLon = normalizeLon180(raDeg - gmstDeg);
    const icLon = normalizeLon180(mcLon + 180);

    lines.push({
      planetId: p.id,
      nameVi: p.nameVi,
      nameEn: p.nameEn,
      symbol: p.symbol,
      mcLongitude: Number(mcLon.toFixed(2)),
      icLongitude: Number(icLon.toFixed(2)),
      colorHex: PLANET_COLORS[p.id] ?? '#D4AF37',
    });
  }

  return lines;
}

export function evaluateCityAlignment(params: {
  homeCity: AtlasCity;
  targetCity: AtlasCity;
  batTrach?: BatTrachReport | null;
  meridianLines?: MeridianLine[];
  refDate?: Date;
}): CityEvaluation {
  const { homeCity, targetCity, batTrach, meridianLines = [], refDate = new Date() } = params;
  const distanceKm = haversineDistanceKm(
    homeCity.lat,
    homeCity.lon,
    targetCity.lat,
    targetCity.lon
  );
  const { bearingDeg, compass } = computeInitialBearing(
    homeCity.lat,
    homeCity.lon,
    targetCity.lat,
    targetCity.lon
  );
  const solar = computeLocalSolarMetrics(targetCity, refDate);

  // 1) Bát Trạch directional match
  let directionPts = 18;
  let batTrachMatch: CityEvaluation['batTrachMatch'] = {
    status: 'neutral',
    starName: null,
    noteVi: 'Nhập ngày sinh để đối chiếu phương hướng Bát Trạch cá nhân.',
    noteEn: 'Enter your birth data to match against your personal Eight Mansions directions.',
  };

  if (distanceKm < 30 && batTrach) {
    directionPts = 22;
    batTrachMatch = {
      status: 'neutral',
      starName: batTrach.quaiName,
      noteVi: `Đây là điểm xuất phát hiện tại (Quái ${batTrach.quaiName} · ${batTrach.group}).`,
      noteEn: `Current origin city (Gua ${batTrach.quaiName}).`,
    };
  } else if (batTrach) {
    const fav = batTrach.favorableDirections.find((d) => d.direction === compass.labelVi);
    const bad = batTrach.cautionDirections.find((d) => d.direction === compass.labelVi);
    if (fav) {
      directionPts = fav.star === 'Sinh Khí' ? 32 : fav.star === 'Thiên Y' || fav.star === 'Diên Niên' ? 28 : 25;
      batTrachMatch = {
        status: 'favorable',
        starName: fav.star,
        noteVi: `Hướng ${compass.labelVi} trùng cung cát ${fav.star} (${batTrach.quaiName}). ${fav.note}`,
        noteEn: `${compass.labelEn} aligns with auspicious ${fav.star} sector (${batTrach.quaiName}).`,
      };
    } else if (bad) {
      directionPts = 10;
      batTrachMatch = {
        status: 'caution',
        starName: bad.star,
        noteVi: `Hướng ${compass.labelVi} rơi vào cung lưu ý ${bad.star}. Ưu tiên ánh sáng, kế hoạch rõ ràng và chỗ ở thông thoáng.`,
        noteEn: `${compass.labelEn} corresponds to ${bad.star}. Favor daylight, calm spaces, and practical logistics.`,
      };
    }
  }

  // 2) Nearest Astrocartography Meridian Lines
  const proximities: MeridianProximity[] = [];
  for (const line of meridianLines) {
    const dMc = angularLonDiff(targetCity.lon, line.mcLongitude);
    const dIc = angularLonDiff(targetCity.lon, line.icLongitude);
    const isMc = dMc <= dIc;
    const dist = isMc ? dMc : dIc;
    const meaning = MC_MEANINGS[line.planetId] ?? { vi: '', en: '' };
    proximities.push({
      planetId: line.planetId,
      nameVi: line.nameVi,
      nameEn: line.nameEn,
      symbol: line.symbol,
      lineType: isMc ? 'MC' : 'IC',
      lineLon: isMc ? line.mcLongitude : line.icLongitude,
      distanceDeg: dist,
      noteVi: isMc
        ? `Gần đường Thiên Đỉnh (MC) ${line.nameVi}: ${meaning.vi}`
        : `Gần đường Thiên Đế (IC) ${line.nameVi}: nhấn mạnh đời sống nội tâm & gốc rễ.`,
      noteEn: isMc
        ? `Near ${line.nameEn} MC line: ${meaning.en}`
        : `Near ${line.nameEn} IC line: emphasizes home life, rest, and inner grounding.`,
      colorHex: line.colorHex,
    });
  }
  proximities.sort((a, b) => a.distanceDeg - b.distanceDeg);
  const nearest = proximities.slice(0, 3);

  let meridianPts = 14;
  if (nearest.length > 0) {
    const best = nearest[0];
    if (best.distanceDeg <= 4) meridianPts = 32;
    else if (best.distanceDeg <= 8) meridianPts = 26;
    else if (best.distanceDeg <= 14) meridianPts = 20;
    else meridianPts = 14;
  }

  // 3) True Solar Time alignment (smaller clock skew = gentler circadian sync)
  const absSkew = Math.abs(solar.totalSolarOffsetMin);
  const solarSyncPts = absSkew <= 15 ? 24 : absSkew <= 35 ? 19 : absSkew <= 55 ? 14 : 10;

  const alignmentScore = Math.max(35, Math.min(96, 12 + directionPts + meridianPts + solarSyncPts));

  return {
    epistemicClass: 'SYMBOLIC',
    homeCity,
    city: targetCity,
    distanceKm,
    bearingDeg,
    compass,
    solar,
    batTrachMatch,
    nearestMeridians: nearest,
    alignmentScore,
    scoreBreakdown: {
      directionPts,
      meridianPts,
      solarSyncPts,
    },
  };
}

export function cityLabel(city: AtlasCity, lang: Language): string {
  return lang === 'vi' ? city.nameVi : city.nameEn;
}
