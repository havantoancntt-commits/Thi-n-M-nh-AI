/**
 * Pure, deterministic Solar Astronomy, True Solar Time & Precision Compass Engine.
 * Zero DOM dependencies — safe for Node unit testing and SSR.
 *
 * Computes real astronomical sun position (azimuth & altitude), full-day solar arc,
 * live True Solar Time (Longitude offset + Equation of Time), traditional double-hour
 * (Giờ Địa Chi thực), practical circadian sunlight windows, and directional alignment
 * combining real solar angle with symbolic Eastern Bát Trạch sectors.
 */

import type { BatTrachReport } from './numerology';
import type { Language } from '../types';
import type { FiveElement } from './calendar';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export interface GeoCoords {
  lat: number; // -90..+90
  lon: number; // -180..+180
  tzOffsetHours: number; // e.g. 7 for UTC+7
  labelVi: string;
  labelEn: string;
  source: 'gps' | 'city' | 'profile' | 'default';
  accuracyM?: number;
  updatedAt?: string;
}

export interface SunPosition {
  azimuthDeg: number; // 0=N, 90=E, 180=S, 270=W
  altitudeDeg: number; // -90..+90 (positive = above horizon)
  declinationDeg: number;
  equationOfTimeMin: number;
  hourAngleDeg: number;
  isDaylight: boolean;
  phase: 'night' | 'dawn' | 'day' | 'golden' | 'dusk';
}

export interface SunArcSample {
  minuteOfDay: number; // 0..1440 standard local clock
  clock: string; // HH:MM
  azimuthDeg: number;
  altitudeDeg: number;
}

export interface DaySolarSchedule {
  sunriseMin: number | null;
  solarNoonMin: number;
  sunsetMin: number | null;
  sunriseClock: string | null;
  solarNoonClock: string;
  sunsetClock: string | null;
  dayLengthHours: number | null;
  equationOfTimeMin: number;
  longitudeOffsetMin: number;
  totalSolarOffsetMin: number;
}

export interface TrueSolarClockSnapshot {
  standardClock: string; // HH:MM:SS
  trueSolarClock: string; // HH:MM:SS
  standardMinFloat: number;
  trueSolarMinFloat: number;
  longitudeOffsetMin: number;
  equationOfTimeMin: number;
  totalOffsetMin: number;
  earthlyBranchHour: string; // Tý, Sửu, ..., Hợi
  earthlyBranchRange: string; // e.g. '11:00–13:00'
  elementHour: FiveElement;
}

export interface CircadianWindowItem {
  id: 'morning-light' | 'solar-peak' | 'golden-walk' | 'wind-down';
  titleVi: string;
  titleEn: string;
  tipVi: string;
  tipEn: string;
  startMin: number;
  endMin: number;
  rangeClock: string;
  status: 'active' | 'upcoming' | 'passed';
  startsInMin: number | null;
}

export interface HeadingDirectionInfo {
  headingDeg: number; // 0..359.9
  cardinalCode: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  labelVi: string;
  labelEn: string;
  trigramVi: string;
  element: FiveElement;
  mountain24Vi: string; // 24-Sơn sub-sector
  batTrach: {
    status: 'favorable' | 'caution' | 'neutral';
    starName: string | null;
    noteVi: string;
    noteEn: string;
  };
}

export interface GlareAdvice {
  relation: 'facing-sun' | 'sun-left' | 'sun-right' | 'sun-behind' | 'night';
  deltaDeg: number; // signed angle sun - heading (-180..+180)
  labelVi: string;
  labelEn: string;
  tipVi: string;
  tipEn: string;
}

const COMPASS_SECTORS: readonly {
  code: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  labelVi: string;
  labelEn: string;
  trigramVi: string;
  element: FiveElement;
}[] = [
  { code: 'N', labelVi: 'Bắc', labelEn: 'North', trigramVi: 'Khảm', element: 'Thủy' },
  { code: 'NE', labelVi: 'Đông Bắc', labelEn: 'Northeast', trigramVi: 'Cấn', element: 'Thổ' },
  { code: 'E', labelVi: 'Đông', labelEn: 'East', trigramVi: 'Chấn', element: 'Mộc' },
  { code: 'SE', labelVi: 'Đông Nam', labelEn: 'Southeast', trigramVi: 'Tốn', element: 'Mộc' },
  { code: 'S', labelVi: 'Nam', labelEn: 'South', trigramVi: 'Ly', element: 'Hỏa' },
  { code: 'SW', labelVi: 'Tây Nam', labelEn: 'Southwest', trigramVi: 'Khôn', element: 'Thổ' },
  { code: 'W', labelVi: 'Tây', labelEn: 'West', trigramVi: 'Đoài', element: 'Kim' },
  { code: 'NW', labelVi: 'Tây Bắc', labelEn: 'Northwest', trigramVi: 'Càn', element: 'Kim' },
];

// Classical 24 Mountains (Nhị thập tứ sơn) starting centered at 0° North (Tý)
const MOUNTAINS_24: readonly string[] = [
  'Tý', 'Quý', 'Sửu', 'Cấn', 'Dần', 'Giáp',
  'Mão', 'Ất', 'Thìn', 'Tốn', 'Tỵ', 'Bính',
  'Ngọ', 'Đinh', 'Mùi', 'Khôn', 'Thân', 'Canh',
  'Dậu', 'Tân', 'Tuất', 'Càn', 'Hợi', 'Nhâm',
];

const BRANCH_HOURS: readonly { name: string; range: string; element: FiveElement }[] = [
  { name: 'Tý', range: '23:00–01:00', element: 'Thủy' },
  { name: 'Sửu', range: '01:00–03:00', element: 'Thổ' },
  { name: 'Dần', range: '03:00–05:00', element: 'Mộc' },
  { name: 'Mão', range: '05:00–07:00', element: 'Mộc' },
  { name: 'Thìn', range: '07:00–09:00', element: 'Thổ' },
  { name: 'Tỵ', range: '09:00–11:00', element: 'Hỏa' },
  { name: 'Ngọ', range: '11:00–13:00', element: 'Hỏa' },
  { name: 'Mùi', range: '13:00–15:00', element: 'Thổ' },
  { name: 'Thân', range: '15:00–17:00', element: 'Kim' },
  { name: 'Dậu', range: '17:00–19:00', element: 'Kim' },
  { name: 'Tuất', range: '19:00–21:00', element: 'Thổ' },
  { name: 'Hợi', range: '21:00–23:00', element: 'Thủy' },
];

export const GPS_STORAGE_KEY = 'tm_solar_compass_gps_v1';

export function normalizeDeg360(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((deg % 360) + 360) % 360;
}

/** Signed angular difference `target - base` wrapped cleanly to `(-180, +180]`. */
export function signedAngleDiff(targetDeg: number, baseDeg: number): number {
  const diff = ((targetDeg - baseDeg + 540) % 360) - 180;
  return diff === -180 ? 180 : Number(diff.toFixed(1));
}

export function formatClockHHMM(totalMin: number): string {
  const wrapped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatClockHHMMSS(totalMinFloat: number): string {
  const totalSec = ((Math.floor(totalMinFloat * 60) % 86400) + 86400) % 86400;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function estimateUtcOffsetFromBrowser(): number {
  try {
    return -new Date().getTimezoneOffset() / 60;
  } catch {
    return 7;
  }
}

export function getDayOfYearUtc(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.max(1, Math.min(366, Math.floor((date.getTime() - start) / 86400000)));
}

/**
 * NOAA-inspired solar equation of time & declination from fractional UTC day.
 */
function solarAnglesForUtc(date: Date): { eotMin: number; declRad: number; utcMinutes: number } {
  const doy = getDayOfYearUtc(date);
  const utcMinutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60;
  const gamma = ((2 * Math.PI) / 365) * (doy - 1 + (utcMinutes / 60 - 12) / 24);

  const eotMin =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  return { eotMin, declRad, utcMinutes };
}

/**
 * Real astronomical Sun Azimuth (0°=N, 90°=E, 180°=S, 270°=W) and Altitude (-90..+90°).
 */
export function computeSunPosition(lat: number, lon: number, date: Date = new Date()): SunPosition {
  const clampedLat = Math.max(-89.5, Math.min(89.5, lat));
  const { eotMin, declRad, utcMinutes } = solarAnglesForUtc(date);

  const trueSolarTimeMin = ((utcMinutes + eotMin + 4 * lon) % 1440 + 1440) % 1440;
  let haDeg = trueSolarTimeMin / 4 - 180;
  if (haDeg < -180) haDeg += 360;
  const haRad = haDeg * DEG;
  const latRad = clampedLat * DEG;

  const sinAlt =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const altitudeDeg = altRad * RAD;

  // Azimuth from North, clockwise (East = 90°, South = 180°, West = 270°)
  const cosAlt = Math.max(1e-6, Math.cos(altRad));
  const cosAz =
    (Math.sin(declRad) - Math.sin(latRad) * Math.sin(altRad)) /
    (Math.max(1e-6, Math.cos(latRad)) * cosAlt);
  const rawAz = Math.acos(Math.max(-1, Math.min(1, cosAz))) * RAD;
  const azimuthDeg = haDeg > 0 ? normalizeDeg360(360 - rawAz) : normalizeDeg360(rawAz);

  let phase: SunPosition['phase'] = 'night';
  if (altitudeDeg >= 10) phase = 'day';
  else if (altitudeDeg >= 0) phase = 'golden';
  else if (altitudeDeg >= -6) phase = haDeg < 0 ? 'dawn' : 'dusk';

  return {
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
    altitudeDeg: Number(altitudeDeg.toFixed(1)),
    declinationDeg: Number((declRad * RAD).toFixed(2)),
    equationOfTimeMin: Number(eotMin.toFixed(1)),
    hourAngleDeg: Number(haDeg.toFixed(1)),
    isDaylight: altitudeDeg > -0.833,
    phase,
  };
}

/**
 * Compute daily solar schedule (Sunrise / Solar Noon / Sunset / Day Length)
 * in local standard clock minutes for the given coordinate & UTC offset.
 */
export function computeDaySolarSchedule(
  lat: number,
  lon: number,
  tzOffsetHours: number,
  refDate: Date = new Date()
): DaySolarSchedule {
  const clampedLat = Math.max(-89.5, Math.min(89.5, lat));
  // Anchor at local solar date noon UTC approximation
  const noonProbe = new Date(
    Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate(), 12, 0, 0)
  );
  const { eotMin, declRad } = solarAnglesForUtc(noonProbe);
  const lonOffsetMin = (lon - tzOffsetHours * 15) * 4;
  const totalOffsetMin = lonOffsetMin + eotMin;
  const solarNoonMin = 720 - totalOffsetMin;

  const latRad = clampedLat * DEG;
  const cosH =
    (Math.cos(90.833 * DEG) - Math.sin(latRad) * Math.sin(declRad)) /
    (Math.max(1e-6, Math.cos(latRad)) * Math.max(1e-6, Math.cos(declRad)));

  let sunriseMin: number | null = null;
  let sunsetMin: number | null = null;
  let dayLengthHours: number | null = null;
  if (cosH >= -1 && cosH <= 1) {
    const halfDayMin = Math.acos(cosH) * RAD * 4;
    sunriseMin = solarNoonMin - halfDayMin;
    sunsetMin = solarNoonMin + halfDayMin;
    dayLengthHours = Number(((halfDayMin * 2) / 60).toFixed(1));
  }

  return {
    sunriseMin,
    solarNoonMin,
    sunsetMin,
    sunriseClock: sunriseMin !== null ? formatClockHHMM(sunriseMin) : null,
    solarNoonClock: formatClockHHMM(solarNoonMin),
    sunsetClock: sunsetMin !== null ? formatClockHHMM(sunsetMin) : null,
    dayLengthHours,
    equationOfTimeMin: Number(eotMin.toFixed(1)),
    longitudeOffsetMin: Number(lonOffsetMin.toFixed(1)),
    totalSolarOffsetMin: Number(totalOffsetMin.toFixed(1)),
  };
}

/**
 * Sample the sun's azimuth & altitude arc across the local day.
 */
export function computeSunArcSamples(
  lat: number,
  lon: number,
  tzOffsetHours: number,
  refDate: Date = new Date(),
  stepMin = 30
): SunArcSample[] {
  const safeStep = Math.max(10, Math.min(120, Math.round(stepMin)));
  const year = refDate.getUTCFullYear();
  const month = refDate.getUTCMonth();
  const day = refDate.getUTCDate();
  const localDayStartUtcMs = Date.UTC(year, month, day, 0, 0, 0) - tzOffsetHours * 3600000;

  const samples: SunArcSample[] = [];
  for (let m = 0; m < 1440; m += safeStep) {
    const d = new Date(localDayStartUtcMs + m * 60000);
    const pos = computeSunPosition(lat, lon, d);
    samples.push({
      minuteOfDay: m,
      clock: formatClockHHMM(m),
      azimuthDeg: pos.azimuthDeg,
      altitudeDeg: pos.altitudeDeg,
    });
  }
  return samples;
}

/**
 * Live ticking True Solar Time snapshot + traditional Earthly Branch double-hour (Giờ Địa Chi thực).
 */
export function computeLiveTrueSolarClock(
  lat: number,
  lon: number,
  tzOffsetHours: number,
  now: Date = new Date()
): TrueSolarClockSnapshot {
  const { eotMin, utcMinutes } = solarAnglesForUtc(now);
  const lonOffsetMin = (lon - tzOffsetHours * 15) * 4;
  const totalOffsetMin = lonOffsetMin + eotMin;
  const standardMinFloat = ((utcMinutes + tzOffsetHours * 60) % 1440 + 1440) % 1440;
  const trueSolarMinFloat = ((standardMinFloat + totalOffsetMin) % 1440 + 1440) % 1440;

  // Giờ Tý spans 23:00..01:00 true solar time
  const branchIdx = Math.floor(((trueSolarMinFloat + 60) % 1440) / 120);
  const branch = BRANCH_HOURS[Math.max(0, Math.min(11, branchIdx))];

  return {
    standardClock: formatClockHHMMSS(standardMinFloat),
    trueSolarClock: formatClockHHMMSS(trueSolarMinFloat),
    standardMinFloat,
    trueSolarMinFloat,
    longitudeOffsetMin: Number(lonOffsetMin.toFixed(1)),
    equationOfTimeMin: Number(eotMin.toFixed(1)),
    totalOffsetMin: Number(totalOffsetMin.toFixed(1)),
    earthlyBranchHour: branch.name,
    earthlyBranchRange: branch.range,
    elementHour: branch.element,
  };
}

/**
 * Compute 4 practical circadian sunlight & focus windows anchored to real sunrise/noon/sunset.
 */
export function computeCircadianWindows(
  lat: number,
  lon: number,
  tzOffsetHours: number,
  now: Date = new Date()
): CircadianWindowItem[] {
  const schedule = computeDaySolarSchedule(lat, lon, tzOffsetHours, now);
  const live = computeLiveTrueSolarClock(lat, lon, tzOffsetHours, now);
  const currentMin = live.standardMinFloat;

  const sr = schedule.sunriseMin ?? 360;
  const ss = schedule.sunsetMin ?? 1080;
  const noon = schedule.solarNoonMin;

  const defs: {
    id: CircadianWindowItem['id'];
    titleVi: string;
    titleEn: string;
    tipVi: string;
    tipEn: string;
    startMin: number;
    endMin: number;
  }[] = [
    {
      id: 'morning-light',
      titleVi: 'Đón nắng sáng sớm',
      titleEn: 'Morning Sunlight Cue',
      tipVi: 'Ra ngoài trời 10–15 phút để đồng bộ nhịp tỉnh táo và giấc ngủ tối nay.',
      tipEn: 'Step outside 10–15 min to anchor daytime alertness and tonight’s sleep clock.',
      startMin: sr + 10,
      endMin: sr + 90,
    },
    {
      id: 'solar-peak',
      titleVi: 'Cao điểm ánh sáng & tập trung',
      titleEn: 'High-Light Focus Window',
      tipVi: 'Tận dụng ánh sáng tự nhiên quanh chính ngọ cho việc khó, tránh nhìn chói trực tiếp.',
      tipEn: 'Use natural midday brightness for deep analytical work while shading glare.',
      startMin: noon - 90,
      endMin: noon + 90,
    },
    {
      id: 'golden-walk',
      titleVi: 'Đi bộ giờ vàng hạ nhịp',
      titleEn: 'Golden Hour Walk',
      tipVi: 'Ánh nắng góc thấp êm mắt — lý tưởng để đi bộ thư giãn, chuyển từ làm việc sang nghỉ.',
      tipEn: 'Low warm light signals evening unwind — ideal for a short walk off screens.',
      startMin: ss - 65,
      endMin: ss + 10,
    },
    {
      id: 'wind-down',
      titleVi: 'Chuyển ánh sáng ấm buổi tối',
      titleEn: 'Evening Dimming Window',
      tipVi: 'Giảm đèn trắng lạnh, giữ phòng dịu để cơ thể nghỉ sâu tự nhiên.',
      tipEn: 'Dim cool overhead lighting to help your body shift smoothly toward rest.',
      startMin: ss + 30,
      endMin: ss + 180,
    },
  ];

  return defs.map((item) => {
    const startNorm = ((item.startMin % 1440) + 1440) % 1440;
    const endNorm = ((item.endMin % 1440) + 1440) % 1440;
    let status: CircadianWindowItem['status'] = 'upcoming';
    let startsInMin: number | null = null;

    const inWindow =
      startNorm <= endNorm
        ? currentMin >= startNorm && currentMin <= endNorm
        : currentMin >= startNorm || currentMin <= endNorm;

    if (inWindow) {
      status = 'active';
    } else if (startNorm <= endNorm && currentMin > endNorm) {
      status = 'passed';
    } else {
      status = 'upcoming';
      const delta =
        currentMin <= startNorm ? startNorm - currentMin : 1440 - currentMin + startNorm;
      startsInMin = Math.round(delta);
    }

    return {
      ...item,
      startMin: startNorm,
      endMin: endNorm,
      rangeClock: `${formatClockHHMM(startNorm)}–${formatClockHHMM(endNorm)}`,
      status,
      startsInMin,
    };
  });
}

/**
 * Resolve any compass heading (0..360°) into cardinal sector, 24-Mountain sub-sector,
 * trigram, Five Element, and exact Bát Trạch directional alignment if available.
 */
export function resolveHeadingInfo(
  rawHeadingDeg: number,
  batTrach: BatTrachReport | null
): HeadingDirectionInfo {
  const headingDeg = Number(normalizeDeg360(rawHeadingDeg).toFixed(1));
  const sectorIdx = Math.round(headingDeg / 45) % 8;
  const sector = COMPASS_SECTORS[sectorIdx];
  const m24Idx = Math.round(headingDeg / 15) % 24;
  const mountain24Vi = MOUNTAINS_24[m24Idx];

  let batTrachInfo: HeadingDirectionInfo['batTrach'] = {
    status: 'neutral',
    starName: null,
    noteVi: 'Nhập ngày sinh để đối chiếu hướng Bát Trạch cá nhân.',
    noteEn: 'Add birth data to see your personal Eight Mansions alignment.',
  };

  if (batTrach) {
    const good = batTrach.favorableDirections.find((d) => d.direction === sector.labelVi);
    const bad = batTrach.cautionDirections.find((d) => d.direction === sector.labelVi);
    if (good) {
      batTrachInfo = {
        status: 'favorable',
        starName: good.star,
        noteVi: good.note,
        noteEn: `Favorable classical sector (${good.star}).`,
      };
    } else if (bad) {
      batTrachInfo = {
        status: 'caution',
        starName: bad.star,
        noteVi: bad.note,
        noteEn: `Traditional caution sector (${bad.star}).`,
      };
    }
  }

  return {
    headingDeg,
    cardinalCode: sector.code,
    labelVi: sector.labelVi,
    labelEn: sector.labelEn,
    trigramVi: sector.trigramVi,
    element: sector.element,
    mountain24Vi,
    batTrach: batTrachInfo,
  };
}

/**
 * Practical glare & natural light advice comparing user's aimed heading to the live sun azimuth.
 */
export function computeGlareAdvice(headingDeg: number, sun: SunPosition): GlareAdvice {
  const deltaDeg = signedAngleDiff(sun.azimuthDeg, headingDeg);
  if (!sun.isDaylight) {
    return {
      relation: 'night',
      deltaDeg,
      labelVi: 'Ngoài giờ nắng',
      labelEn: 'After Sunset',
      tipVi: 'Mặt trời đang ở dưới đường chân trời — ưu tiên đèn bàn ấm 2700K–3000K dịu mắt.',
      tipEn: 'The sun is below the horizon — favor warm 2700K–3000K task lighting.',
    };
  }
  const absD = Math.abs(deltaDeg);
  if (absD <= 38) {
    return {
      relation: 'facing-sun',
      deltaDeg,
      labelVi: 'Nhìn thẳng hướng nắng',
      labelEn: 'Facing Sunlight',
      tipVi: 'Dễ lóa màn hình khi làm việc — nên có rèm mỏng tán sáng hoặc xoay bàn lệch 45°–90°.',
      tipEn: 'Direct glare risk on screens — add a sheer diffuser or angle your desk 45°–90°.',
    };
  }
  if (absD >= 142) {
    return {
      relation: 'sun-behind',
      deltaDeg,
      labelVi: 'Nắng ở phía sau lưng',
      labelEn: 'Sunlight Behind You',
      tipVi: 'Ánh sáng chiếu ngược dễ in bóng lên bàn và phản chiếu màn hình — cân nhắc xoay vuông góc cửa sổ.',
      tipEn: 'Backlight can cast reflections on glossy displays — perpendicular placement is calmer.',
    };
  }
  if (deltaDeg > 0) {
    return {
      relation: 'sun-right',
      deltaDeg,
      labelVi: 'Nắng xiên từ bên phải',
      labelEn: 'Sun From Your Right',
      tipVi: 'Góc sáng tự nhiên cân bằng, ít gây lóa trực diện cho mắt (phù hợp bàn làm việc).',
      tipEn: 'Balanced cross-light angle with minimal direct glare — ideal for a desk setup.',
    };
  }
  return {
    relation: 'sun-left',
    deltaDeg,
    labelVi: 'Nắng xiên từ bên trái',
    labelEn: 'Sun From Your Left',
    tipVi: 'Góc sáng lý tưởng cho người thuận tay phải, giảm bóng đổ khi viết tay và đọc sách.',
    tipEn: 'Ideal cross-light for right-handed writing and reading with minimal hand shadow.',
  };
}

export function getElementLabelForCompass(el: FiveElement, lang: Language): string {
  if (lang === 'vi') return el;
  const map: Record<FiveElement, string> = {
    Kim: 'Metal',
    Mộc: 'Wood',
    Thủy: 'Water',
    Hỏa: 'Fire',
    Thổ: 'Earth',
  };
  return map[el];
}

export function loadSavedGpsLocation(): GeoCoords | null {
  try {
    const raw = window.localStorage.getItem(GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoCoords>;
    if (
      typeof parsed.lat !== 'number' ||
      typeof parsed.lon !== 'number' ||
      typeof parsed.tzOffsetHours !== 'number'
    ) {
      return null;
    }
    return {
      lat: parsed.lat,
      lon: parsed.lon,
      tzOffsetHours: parsed.tzOffsetHours,
      labelVi: typeof parsed.labelVi === 'string' ? parsed.labelVi : 'Vị trí GPS của bạn',
      labelEn: typeof parsed.labelEn === 'string' ? parsed.labelEn : 'Your GPS Location',
      source: parsed.source === 'gps' ? 'gps' : 'city',
      accuracyM: typeof parsed.accuracyM === 'number' ? parsed.accuracyM : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveGpsLocation(coords: GeoCoords): void {
  try {
    window.localStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(coords));
  } catch {
    // Ignore storage quota failures
  }
}

export function clearSavedGpsLocation(): void {
  try {
    window.localStorage.removeItem(GPS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
