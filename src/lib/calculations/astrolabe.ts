/**
 * Interactive Precision Astrolabe (Thiên Cầu Cơ Khí Sống) Engine.
 * Reuses the exact J2000.0 Keplerian ephemeris from astrology.ts to compute
 * live transit planetary longitudes, retrograde states, and dynamic
 * Transit↔Natal aspect chords synchronized with Bát Tự Đại Vận & Tử Vi 12 palaces.
 *
 * Strictly SYMBOLIC astronomical/cultural reflection — zero superstition or medical claims.
 */

import {
  ZODIAC_SIGNS,
  computeGeocentricLon,
  getJulianDayUT,
  type NatalChart,
  type ZodiacSign,
} from './astrology';
import {
  BRANCH_ELEMENT,
  STEM_ELEMENT,
  convertLunarToSolar,
  getStemBranchLabel,
  getYearStemBranchByLunar,
  type FiveElement,
} from './calendar';
import { getTenGod, type BatTuChart, type LuckPillar } from './battu';
import type { TuViChart } from './tuvi';
import type { BirthProfile } from '../types';

export interface AstrolabeTransitPlanet {
  id: 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn';
  nameVi: string;
  nameEn: string;
  symbol: string;
  longitude: number; // 0..360
  sign: ZodiacSign;
  degreeInSign: number;
  isRetrograde: boolean;
  meaningVi: string;
  meaningEn: string;
}

export interface AstrolabeAspect {
  id: string;
  transitId: AstrolabeTransitPlanet['id'];
  transitSymbol: string;
  transitNameVi: string;
  transitNameEn: string;
  transitLon: number;
  natalId: string;
  natalSymbol: string;
  natalNameVi: string;
  natalNameEn: string;
  natalLon: number;
  type: 'Conjunction' | 'Sextile' | 'Square' | 'Trine' | 'Opposition';
  typeVi: string;
  orb: number;
  nature: 'harmonic' | 'tension' | 'focused';
  noteVi: string;
  noteEn: string;
}

export interface AstrolabeSnapshot {
  targetDateIso: string; // YYYY-MM-DD
  year: number;
  month: number;
  day: number;
  age: number;
  isBirthMoment: boolean;
  eastern: {
    yearCanChi: string;
    yearStemElement: FiveElement;
    yearBranchElement: FiveElement;
    tenGodVi: string;
    luckPillarCanChi: string;
    luckPillarAgeRange: string;
  };
  transits: AstrolabeTransitPlanet[];
  aspects: AstrolabeAspect[];
  counts: {
    harmonic: number;
    tension: number;
    focused: number;
    retrograde: number;
  };
  summaryVi: string;
  summaryEn: string;
}

const TRANSIT_META: {
  id: AstrolabeTransitPlanet['id'];
  nameVi: string;
  nameEn: string;
  symbol: string;
  meaningVi: string;
  meaningEn: string;
}[] = [
  {
    id: 'sun',
    nameVi: 'Mặt Trời',
    nameEn: 'Sun',
    symbol: '☉',
    meaningVi: 'Tâm điểm chú ý và nguồn sinh lực hiện tại.',
    meaningEn: 'Current focal point of energy and intention.',
  },
  {
    id: 'moon',
    nameVi: 'Mặt Trăng',
    nameEn: 'Moon',
    symbol: '☽',
    meaningVi: 'Nhịp cảm xúc và phản xạ ngắn hạn theo ngày.',
    meaningEn: 'Short-term emotional tone and daily rhythm.',
  },
  {
    id: 'mercury',
    nameVi: 'Sao Thủy',
    nameEn: 'Mercury',
    symbol: '☿',
    meaningVi: 'Dòng suy nghĩ, giao tiếp và xử lý thông tin.',
    meaningEn: 'Communication flow, dialogue, and decisions.',
  },
  {
    id: 'venus',
    nameVi: 'Sao Kim',
    nameEn: 'Venus',
    symbol: '♀',
    meaningVi: 'Thẩm mỹ, sự hài hòa và giá trị kết nối.',
    meaningEn: 'Harmony, taste, and relational priorities.',
  },
  {
    id: 'mars',
    nameVi: 'Sao Hỏa',
    nameEn: 'Mars',
    symbol: '♂',
    meaningVi: 'Lực đẩy hành động, quyết đoán và biên độ nhiệt.',
    meaningEn: 'Action drive, pacing, and friction tolerance.',
  },
  {
    id: 'jupiter',
    nameVi: 'Sao Mộc',
    nameEn: 'Jupiter',
    symbol: '♃',
    meaningVi: 'Chu kỳ mở rộng tầm nhìn (~11.86 năm).',
    meaningEn: 'Expansion and learning cycle (~11.86 yrs).',
  },
  {
    id: 'saturn',
    nameVi: 'Sao Thổ',
    nameEn: 'Saturn',
    symbol: '♄',
    meaningVi: 'Chu kỳ cấu trúc, kỷ luật và kiểm tra nền móng (~29.46 năm).',
    meaningEn: 'Structure, discipline, and stress-testing (~29.46 yrs).',
  },
];

const ASPECT_RULES: {
  type: AstrolabeAspect['type'];
  typeVi: string;
  angle: number;
  orb: number;
  nature: AstrolabeAspect['nature'];
}[] = [
  { type: 'Conjunction', typeVi: 'Trùng tụ', angle: 0, orb: 5.5, nature: 'focused' },
  { type: 'Sextile', typeVi: 'Lục hợp', angle: 60, orb: 4.5, nature: 'harmonic' },
  { type: 'Square', typeVi: 'Vuông góc', angle: 90, orb: 5.0, nature: 'tension' },
  { type: 'Trine', typeVi: 'Tam hợp', angle: 120, orb: 5.5, nature: 'harmonic' },
  { type: 'Opposition', typeVi: 'Đối xung', angle: 180, orb: 5.5, nature: 'tension' },
];

function norm360(x: number): number {
  const m = x % 360;
  return m < 0 ? m + 360 : m;
}

function angularGap(a: number, b: number): number {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
}

function signedDelta(a: number, b: number): number {
  let d = norm360(a) - norm360(b);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function getBirthSolar(birth: BirthProfile) {
  if (birth.inputType === 'lunar') {
    return convertLunarToSolar(
      birth.day,
      birth.month,
      birth.year,
      Boolean(birth.isLunarLeapMonth),
      birth.timezoneOffsetHours
    );
  }
  return { day: birth.day, month: birth.month, year: birth.year };
}

function findLuckPillarForAge(pillars: LuckPillar[], age: number): LuckPillar | null {
  for (const p of pillars) {
    if (age >= p.startAge && age <= p.endAge) return p;
  }
  if (pillars.length === 0) return null;
  if (age < pillars[0].startAge) return pillars[0];
  return pillars[pillars.length - 1];
}

export function getBirthIsoDate(birth: BirthProfile): string {
  const s = getBirthSolar(birth);
  return `${String(s.year).padStart(4, '0')}-${String(s.month).padStart(2, '0')}-${String(s.day).padStart(2, '0')}`;
}

export function computeAstrolabeSnapshot(params: {
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  targetYear: number;
  targetMonth: number; // 1..12
  targetDay: number; // 1..31
  targetUtcHour?: number;
}): AstrolabeSnapshot {
  const { birth, batTu, natal, targetYear, targetMonth, targetDay } = params;
  const birthSolar = getBirthSolar(birth);
  const birthUtcHour = birth.hour + birth.minute / 60 - birth.timezoneOffsetHours;
  const targetUtcHour = params.targetUtcHour ?? 12;

  const isBirthMoment =
    targetYear === birthSolar.year &&
    targetMonth === birthSolar.month &&
    targetDay === birthSolar.day &&
    Math.abs(targetUtcHour - birthUtcHour) < 0.05;

  const jdUT = getJulianDayUT(targetYear, targetMonth, targetDay, targetUtcHour);
  const d = jdUT - 2451545.0;

  const transits: AstrolabeTransitPlanet[] = TRANSIT_META.map((meta) => {
    const lon = computeGeocentricLon(meta.id, d);
    const lonPrev = computeGeocentricLon(meta.id, d - 0.5);
    const lonNext = computeGeocentricLon(meta.id, d + 0.5);
    const speed = signedDelta(lonNext, lonPrev);
    const isRetrograde = meta.id !== 'sun' && meta.id !== 'moon' && speed < 0;
    const signIdx = Math.floor(norm360(lon) / 30) % 12;
    return {
      ...meta,
      longitude: Number(lon.toFixed(2)),
      sign: ZODIAC_SIGNS[signIdx],
      degreeInSign: Number((norm360(lon) % 30).toFixed(1)),
      isRetrograde,
    };
  });

  // Compute tightest dynamic aspects between Transit planets and key Natal bodies (Sun..Saturn)
  const natalAnchors = natal.planets.slice(0, 7);
  const aspects: AstrolabeAspect[] = [];

  for (const tp of transits) {
    for (const np of natalAnchors) {
      const gap = angularGap(tp.longitude, np.longitude);
      for (const rule of ASPECT_RULES) {
        const orb = Math.abs(gap - rule.angle);
        if (orb <= rule.orb) {
          aspects.push({
            id: `${tp.id}-${np.id}-${rule.type}`,
            transitId: tp.id,
            transitSymbol: tp.symbol,
            transitNameVi: tp.nameVi,
            transitNameEn: tp.nameEn,
            transitLon: tp.longitude,
            natalId: np.id,
            natalSymbol: np.symbol,
            natalNameVi: np.nameVi,
            natalNameEn: np.nameEn,
            natalLon: np.longitude,
            type: rule.type,
            typeVi: rule.typeVi,
            orb: Number(orb.toFixed(2)),
            nature: rule.nature,
            noteVi:
              rule.nature === 'harmonic'
                ? `${tp.nameVi} vận hành hài hòa với ${np.nameVi} gốc (sai số ${orb.toFixed(1)}°) — thuận nhịp khai thác chủ đề liên quan.`
                : rule.nature === 'tension'
                ? `${tp.nameVi} tạo góc ma sát với ${np.nameVi} gốc (sai số ${orb.toFixed(1)}°) — nhắc giữ nhịp chậm và rà soát kỳ vọng.`
                : `${tp.nameVi} trùng tụ ${np.nameVi} gốc (sai số ${orb.toFixed(1)}°) — hội tụ năng lượng cao ở trục này.`,
            noteEn: `${tp.nameEn} forms a ${rule.type} to natal ${np.nameEn} (orb ${orb.toFixed(1)}°).`,
          });
          break;
        }
      }
    }
  }

  aspects.sort((a, b) => a.orb - b.orb);
  const trimmedAspects = aspects.slice(0, 14);

  const counts = {
    harmonic: trimmedAspects.filter((a) => a.nature === 'harmonic').length,
    tension: trimmedAspects.filter((a) => a.nature === 'tension').length,
    focused: trimmedAspects.filter((a) => a.nature === 'focused').length,
    retrograde: transits.filter((t) => t.isRetrograde).length,
  };

  // Eastern synchronization for target year
  const age = Math.max(0, targetYear - birthSolar.year);
  const ysb = getYearStemBranchByLunar(targetYear);
  const yearCanChi = getStemBranchLabel(ysb.stem, ysb.branch);
  const tenGodVi = getTenGod(batTu.dayMaster.stemIdx, ysb.stem);
  const luck = findLuckPillarForAge(batTu.luckPillars, age);

  const summaryVi = isBirthMoment
    ? `Thiên cầu gốc tại thời điểm bạn chào đời (${yearCanChi} · ${natal.sunSign.nameVi} / Cung Mệnh ${params.tuVi.menhBranchName}). Kéo núm thời gian để quan sát bầu trời dịch chuyển.`
    : counts.harmonic > counts.tension + 1
    ? `Nhịp trời nghiêng về hài hòa (${counts.harmonic} góc thuận / ${counts.tension} góc ma sát) trong năm ${yearCanChi} (${tenGodVi}).`
    : counts.tension > counts.harmonic + 1
    ? `Bầu trời xuất hiện nhiều góc thử tải (${counts.tension} góc ma sát / ${counts.harmonic} góc thuận) — thích hợp quan sát và điều chỉnh nhịp trong năm ${yearCanChi}.`
    : `Bầu trời giữ thế cân bằng năng động (${counts.harmonic} thuận · ${counts.tension} ma sát · ${counts.focused} trùng tụ) trong năm ${yearCanChi} (${tenGodVi}).`;

  const summaryEn = isBirthMoment
    ? `Natal precision configuration (${natal.sunSign.nameEn} Sun · ${yearCanChi}). Turn the time dial to watch live transits unfold.`
    : `${counts.harmonic} harmonic · ${counts.tension} tension · ${counts.focused} conjunction aspects active in ${yearCanChi}.`;

  return {
    targetDateIso: `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`,
    year: targetYear,
    month: targetMonth,
    day: targetDay,
    age,
    isBirthMoment,
    eastern: {
      yearCanChi,
      yearStemElement: STEM_ELEMENT[ysb.stem],
      yearBranchElement: BRANCH_ELEMENT[ysb.branch],
      tenGodVi,
      luckPillarCanChi: luck?.canChi ?? batTu.pillars[1]?.canChi ?? yearCanChi,
      luckPillarAgeRange: luck ? `${luck.startAge}–${luck.endAge}` : '—',
    },
    transits,
    aspects: trimmedAspects,
    counts,
    summaryVi,
    summaryEn,
  };
}
