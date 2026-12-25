/**
 * Personal Timing Radar (12-Month Multi-System Rhythm Map) & RFC 5545 .ics Exporter.
 * Unites Bát Tự solar-term monthly pillars, Western tropical Sun transits,
 * and Pythagorean Personal Month cycles into a single transparent planning timeline.
 * Epistemic class: strictly SYMBOLIC — designed for cultural reflection and energy planning,
 * never predicting disasters, illness, lifespan, or guaranteed financial returns.
 */

import {
  BRANCH_ELEMENT,
  SOLAR_TERM_NAMES,
  STEM_ELEMENT,
  convertLunarToSolar,
  getMonthStemBranchFromLunar,
  getSolarTermIndex,
  getStemBranchLabel,
  getSunLongitudeDeg,
  jdFromDate,
} from './calendar';
import type { BatTuChart } from './battu';
import { ZODIAC_SIGNS, type NatalChart } from './astrology';
import type { BirthProfile, Language } from '../types';

export type TimingMode = 'expand' | 'focus' | 'consolidate' | 'rest';

export interface TimingMonthPoint {
  index: number; // 0..11
  year: number;
  month: number; // 1..12
  labelVi: string;
  labelEn: string;
  solarTermVi: string;
  monthPillarCanChi: string;
  monthStemElement: string;
  monthBranchElement: string;
  easternScore: number; // 0..100
  easternNoteVi: string;
  easternNoteEn: string;
  transitSignVi: string;
  transitSignEn: string;
  transitSymbol: string;
  transitAspectVi: string;
  transitAspectEn: string;
  westernScore: number; // 0..100
  personalYear: number; // 1..9
  personalMonth: number; // 1..9
  numerologyScore: number; // 0..100
  numerologyThemeVi: string;
  numerologyThemeEn: string;
  compositeScore: number; // 0..100
  mode: TimingMode;
  agreement: 'high' | 'moderate' | 'divergent';
  promptVi: string;
  promptEn: string;
}

export interface TimingRadarReport {
  epistemicClass: 'SYMBOLIC';
  startYear: number;
  startMonth: number;
  months: TimingMonthPoint[];
  peakMonth: TimingMonthPoint;
  restMonth: TimingMonthPoint;
  modeCounts: Record<TimingMode, number>;
}

export const TIMING_MODE_META: Record<
  TimingMode,
  {
    vi: string;
    en: string;
    descVi: string;
    descEn: string;
    color: string;
    badgeClass: string;
  }
> = {
  expand: {
    vi: 'Mở rộng',
    en: 'Expand',
    descVi: 'Thuận lợi về mặt biểu tượng để khởi xướng kế hoạch mới, học hỏi và kết nối.',
    descEn: 'Symbolic alignment favoring new initiatives, outreach, and learning.',
    color: '#E5C76B',
    badgeClass: 'border-[#D4AF37]/45 bg-[#D4AF37]/15 text-[#F8E8B0]',
  },
  focus: {
    vi: 'Tập trung',
    en: 'Focus',
    descVi: 'Nhịp độ cân bằng để đào sâu chuyên môn, hoàn thiện công việc trọng tâm.',
    descEn: 'Balanced rhythm for deep execution and focused skill building.',
    color: '#7DD3FC',
    badgeClass: 'border-sky-400/35 bg-sky-400/10 text-sky-200',
  },
  consolidate: {
    vi: 'Củng cố',
    en: 'Consolidate',
    descVi: 'Ưu tiên rà soát ngân sách, tối ưu quy trình, giữ nhịp ổn định và kiểm tra giả định.',
    descEn: 'Ideal for reviewing budgets, tightening processes, and testing assumptions.',
    color: '#C4B5FD',
    badgeClass: 'border-violet-400/35 bg-violet-400/10 text-violet-200',
  },
  rest: {
    vi: 'Nghỉ ngơi',
    en: 'Rest',
    descVi: 'Nhịp chậm phù hợp để chiêm nghiệm, nạp lại năng lượng và điều chỉnh mục tiêu.',
    descEn: 'Gentler pacing suited for reflection, recovery, and recalibrating goals.',
    color: '#94A3B8',
    badgeClass: 'border-slate-400/35 bg-slate-400/10 text-slate-200',
  },
};

const PERSONAL_MONTH_THEMES: Record<
  number,
  { score: number; vi: string; en: string; promptVi: string; promptEn: string }
> = {
  1: {
    score: 82,
    vi: 'Khởi đầu & Chủ động',
    en: 'Initiation & Ownership',
    promptVi: 'Chọn một ưu tiên duy nhất để khởi động rõ ràng kèm mốc kiểm chứng.',
    promptEn: 'Choose one clear initiative to launch with a measurable checkpoint.',
  },
  2: {
    score: 52,
    vi: 'Hợp tác & Lắng nghe',
    en: 'Cooperation & Listening',
    promptVi: 'Dành thời gian đồng bộ kỳ vọng với đối tác và kiên nhẫn quan sát.',
    promptEn: 'Align expectations with collaborators and practice patient observation.',
  },
  3: {
    score: 78,
    vi: 'Diễn đạt & Sáng tạo',
    en: 'Expression & Creativity',
    promptVi: 'Chia sẻ ý tưởng, trình bày kết quả học tập hoặc làm mới cách giao tiếp.',
    promptEn: 'Share ideas, present learnings, or refresh how you communicate.',
  },
  4: {
    score: 56,
    vi: 'Nền tảng & Kỷ luật',
    en: 'Structure & Discipline',
    promptVi: 'Hệ thống hóa lịch làm việc, rà soát tài chính cá nhân và quy trình lõi.',
    promptEn: 'Systemize workflows, review personal finances, and reinforce core habits.',
  },
  5: {
    score: 74,
    vi: 'Linh hoạt & Đổi mới',
    en: 'Agility & Adaptation',
    promptVi: 'Thử nghiệm nhỏ có kiểm soát và sẵn sàng điều chỉnh khi bối cảnh thay đổi.',
    promptEn: 'Run small controlled experiments and adapt thoughtfully to change.',
  },
  6: {
    score: 64,
    vi: 'Trách nhiệm & Hài hòa',
    en: 'Responsibility & Harmony',
    promptVi: 'Chăm chút chất lượng cam kết, gia đình và môi trường làm việc bền vững.',
    promptEn: 'Nurture key commitments, family ties, and a sustainable environment.',
  },
  7: {
    score: 42,
    vi: 'Chiêm nghiệm & Phân tích',
    en: 'Reflection & Analysis',
    promptVi: 'Tạm chậm lại để đọc sâu, kiểm chứng lại giả định và giữ không gian yên tĩnh.',
    promptEn: 'Slow down to study deeply, audit assumptions, and protect quiet focus.',
  },
  8: {
    score: 80,
    vi: 'Điều phối & Giá trị thực',
    en: 'Execution & Real Value',
    promptVi: 'Tập trung vào chỉ số hiệu quả thực tế, quản trị nguồn lực và ra quyết định rõ ràng.',
    promptEn: 'Prioritize measurable outcomes, resource allocation, and crisp decisions.',
  },
  9: {
    score: 48,
    vi: 'Khép lại & Tinh gọn',
    en: 'Completion & Simplifying',
    promptVi: 'Hoàn tất việc tồn đọng, buông bớt cam kết kém hiệu quả trước chu kỳ mới.',
    promptEn: 'Close open loops and prune low-value commitments before the next cycle.',
  },
};

function sumDigits(n: number): number {
  return String(Math.abs(Math.trunc(n)))
    .split('')
    .reduce((acc, ch) => acc + Number(ch), 0);
}

function reduceTo1to9(n: number): number {
  let v = Math.abs(Math.trunc(n));
  if (v === 0) return 9;
  while (v > 9) v = sumDigits(v);
  return v;
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function isSixHarmony(a: number, b: number): boolean {
  // Tý-Sửu (0,1), Dần-Hợi (2,11), Mão-Tuất (3,10), Thìn-Dậu (4,9), Tỵ-Thân (5,8), Ngọ-Mùi (6,7)
  const pairs = [
    [0, 1],
    [2, 11],
    [3, 10],
    [4, 9],
    [5, 8],
    [6, 7],
  ];
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

function getAspectScore(diffSigns: number): {
  score: number;
  vi: string;
  en: string;
} {
  const d = Math.min(diffSigns, 12 - diffSigns);
  switch (d) {
    case 0:
      return { score: 70, vi: 'Trùng tụ (0°)', en: 'Conjunction (0°)' };
    case 2:
      return { score: 78, vi: 'Lục hợp (60°)', en: 'Sextile (60°)' };
    case 3:
      return { score: 42, vi: 'Vuông góc (90°)', en: 'Square (90°)' };
    case 4:
      return { score: 86, vi: 'Tam hợp (120°)', en: 'Trine (120°)' };
    case 6:
      return { score: 46, vi: 'Đối đỉnh (180°)', en: 'Opposition (180°)' };
    default:
      return { score: 58, vi: 'Góc chuyển tiếp', en: 'Transitional' };
  }
}

export function computeTimingRadar12Months(params: {
  birth: BirthProfile;
  batTu: BatTuChart;
  natal: NatalChart;
  startYear: number;
  startMonth?: number;
}): TimingRadarReport {
  const { birth, batTu, natal, startYear, startMonth = 1 } = params;
  const tz = birth.timezoneOffsetHours ?? 7;

  const solarBirth =
    birth.inputType === 'lunar'
      ? convertLunarToSolar(birth.day, birth.month, birth.year, Boolean(birth.isLunarLeapMonth), tz)
      : { day: birth.day, month: birth.month, year: birth.year };

  const dayBranch = batTu.pillars.find((p) => p.key === 'day')?.branchIdx ?? 0;
  const favorableSet = new Set(batTu.dayMaster.favorableElements);
  const cautionSet = new Set(batTu.dayMaster.cautionElements);

  const months: TimingMonthPoint[] = [];
  const modeCounts: Record<TimingMode, number> = {
    expand: 0,
    focus: 0,
    consolidate: 0,
    rest: 0,
  };

  const enMonthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let i = 0; i < 12; i += 1) {
    const absMonth = startMonth - 1 + i;
    const year = startYear + Math.floor(absMonth / 12);
    const month = (absMonth % 12) + 1;

    // 1. Eastern Bát Tự monthly pillar by true solar term longitude at mid-month
    const jdMid = jdFromDate(15, month, year);
    const sunLon = getSunLongitudeDeg(jdMid, tz);
    const termIdx = getSolarTermIndex(jdMid, tz);
    const solarTermVi = SOLAR_TERM_NAMES[termIdx] ?? '';
    const solarMonth = Math.floor(((sunLon - 315 + 360) % 360) / 30) + 1; // 1 = Dần (Lập Xuân)
    const solarYear = month <= 2 && sunLon >= 270 && sunLon < 315 ? year - 1 : year;
    const yearStemIdx = ((solarYear - 4) % 10 + 10) % 10;
    const monthSB = getMonthStemBranchFromLunar(yearStemIdx, solarMonth);
    const monthPillarCanChi = getStemBranchLabel(monthSB.stem, monthSB.branch);
    const monthStemElement = STEM_ELEMENT[monthSB.stem];
    const monthBranchElement = BRANCH_ELEMENT[monthSB.branch];

    let eScore = 58;
    const eNotesVi: string[] = [];
    const eNotesEn: string[] = [];
    if (favorableSet.has(monthStemElement)) {
      eScore += 15;
      eNotesVi.push(`Thiên can ${monthStemElement} thuận Dụng thần`);
      eNotesEn.push(`Stem ${monthStemElement} supports favorable balance`);
    } else if (cautionSet.has(monthStemElement)) {
      eScore -= 13;
      eNotesVi.push(`Thiên can ${monthStemElement} cần điều tiết`);
      eNotesEn.push(`Stem ${monthStemElement} invites mindful pacing`);
    }
    if (favorableSet.has(monthBranchElement)) {
      eScore += 10;
      eNotesVi.push(`Địa chi ${monthBranchElement} bổ trợ`);
      eNotesEn.push(`Branch ${monthBranchElement} adds support`);
    } else if (cautionSet.has(monthBranchElement)) {
      eScore -= 8;
      eNotesVi.push(`Địa chi ${monthBranchElement} nên thận trọng`);
      eNotesEn.push(`Branch ${monthBranchElement} invites caution`);
    }
    if (isSixHarmony(monthSB.branch, dayBranch)) {
      eScore += 10;
      eNotesVi.push('Lục hợp với chi ngày sinh');
      eNotesEn.push('Six-Harmony with natal day branch');
    } else if (Math.abs(monthSB.branch - dayBranch) === 6) {
      eScore -= 10;
      eNotesVi.push('Lục xung với chi ngày (ưu tiên linh hoạt)');
      eNotesEn.push('Branch opposition (favor flexibility)');
    }
    const easternScore = clamp(eScore);

    // 2. Western Astrology Tropical Sun transit against natal Sun & Ascendant
    const transitSignIdx = Math.floor(((sunLon % 360) + 360) % 360 / 30);
    const transitSign = ZODIAC_SIGNS[transitSignIdx] ?? ZODIAC_SIGNS[0];
    const sunDiff = (transitSignIdx - natal.sunSign.index + 12) % 12;
    const ascDiff = (transitSignIdx - natal.ascendant.sign.index + 12) % 12;
    const sunAspect = getAspectScore(sunDiff);
    const ascAspect = getAspectScore(ascDiff);
    const westernScore = clamp(sunAspect.score * 0.7 + ascAspect.score * 0.3);

    // 3. Pythagorean Numerology Personal Year & Personal Month
    const personalYear = reduceTo1to9(
      sumDigits(solarBirth.day) + sumDigits(solarBirth.month) + sumDigits(year)
    );
    const personalMonth = reduceTo1to9(personalYear + month);
    const nTheme = PERSONAL_MONTH_THEMES[personalMonth] ?? PERSONAL_MONTH_THEMES[1];
    const numerologyScore = clamp(nTheme.score);

    // 4. Composite Rhythm Index & Planning Mode
    const compositeScore = clamp(
      easternScore * 0.4 + westernScore * 0.35 + numerologyScore * 0.25
    );

    const mode: TimingMode =
      compositeScore >= 72
        ? 'expand'
        : compositeScore >= 58
        ? 'focus'
        : compositeScore >= 45
        ? 'consolidate'
        : 'rest';
    modeCounts[mode] += 1;

    const spread = Math.max(easternScore, westernScore, numerologyScore) -
      Math.min(easternScore, westernScore, numerologyScore);
    const agreement: TimingMonthPoint['agreement'] =
      spread <= 18 ? 'high' : spread <= 32 ? 'moderate' : 'divergent';

    months.push({
      index: i,
      year,
      month,
      labelVi: `Th${month}/${String(year).slice(-2)}`,
      labelEn: `${enMonthNames[month - 1]} ${String(year).slice(-2)}`,
      solarTermVi,
      monthPillarCanChi,
      monthStemElement,
      monthBranchElement,
      easternScore,
      easternNoteVi: eNotesVi.length > 0 ? eNotesVi.join(' · ') : 'Tương tác ngũ hành trung hòa',
      easternNoteEn: eNotesEn.length > 0 ? eNotesEn.join(' · ') : 'Neutral elemental balance',
      transitSignVi: transitSign.nameVi,
      transitSignEn: transitSign.nameEn,
      transitSymbol: transitSign.symbol,
      transitAspectVi: sunAspect.vi,
      transitAspectEn: sunAspect.en,
      westernScore,
      personalYear,
      personalMonth,
      numerologyScore,
      numerologyThemeVi: nTheme.vi,
      numerologyThemeEn: nTheme.en,
      compositeScore,
      mode,
      agreement,
      promptVi: nTheme.promptVi,
      promptEn: nTheme.promptEn,
    });
  }

  const peakMonth = months.reduce((best, cur) =>
    cur.compositeScore > best.compositeScore ? cur : best
  );
  const restMonth = months.reduce((low, cur) =>
    cur.compositeScore < low.compositeScore ? cur : low
  );

  return {
    epistemicClass: 'SYMBOLIC',
    startYear,
    startMonth,
    months,
    peakMonth,
    restMonth,
    modeCounts,
  };
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsDate(year: number, month: number, day: number): string {
  return `${year}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

export function generateTimingRadarICS(
  report: TimingRadarReport,
  lang: Language,
  profileName?: string
): string {
  const isVi = lang === 'vi';
  const now = new Date();
  const dtStamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Thien Menh AI//Timing Radar ODF//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(isVi ? `Nhịp 12 tháng – Thiên Mệnh AI` : `12-Month Timing Radar – Thien Menh AI`)}`,
  ];

  for (const m of report.months) {
    const modeLabel = TIMING_MODE_META[m.mode][isVi ? 'vi' : 'en'];
    const summary = isVi
      ? `[ODF · ${modeLabel}] Tự chiêm nghiệm Tháng ${m.month}/${m.year}`
      : `[ODF · ${modeLabel}] Monthly Reflection ${m.labelEn}`;
    const desc = isVi
      ? [
          profileName ? `Hồ sơ: ${profileName}` : '',
          `Nhịp tổng hợp (SYMBOLIC): ${m.compositeScore}/100 · Chế độ gợi ý: ${modeLabel}`,
          `Bát Tự Lưu nguyệt: ${m.monthPillarCanChi} (${m.easternNoteVi})`,
          `Chiêm tinh: Mặt Trời ${m.transitSignVi} · ${m.transitAspectVi}`,
          `Thần số học: Năm cá nhân ${m.personalYear} · Tháng ${m.personalMonth} (${m.numerologyThemeVi})`,
          `Gợi ý: ${m.promptVi}`,
          'Lưu ý: Nội dung mang tính tham khảo văn hóa và tự chiêm nghiệm, không dự đoán biến cố hay mê tín.',
        ]
          .filter(Boolean)
          .join('\n')
      : [
          profileName ? `Profile: ${profileName}` : '',
          `Composite Rhythm (SYMBOLIC): ${m.compositeScore}/100 · Mode: ${modeLabel}`,
          `Four Pillars Month: ${m.monthPillarCanChi} (${m.easternNoteEn})`,
          `Astrology Transit: Sun in ${m.transitSignEn} · ${m.transitAspectEn}`,
          `Numerology: Personal Year ${m.personalYear} · Month ${m.personalMonth} (${m.numerologyThemeEn})`,
          `Reflection prompt: ${m.promptEn}`,
          'Note: Strictly for cultural reflection and personal planning.',
        ]
          .filter(Boolean)
          .join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:odf-timing-${m.year}${String(m.month).padStart(2, '0')}@thienmenh.ai`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${formatIcsDate(m.year, m.month, 1)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(m.year, m.month, 2)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
