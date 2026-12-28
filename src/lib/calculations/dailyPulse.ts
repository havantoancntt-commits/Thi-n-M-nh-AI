/**
 * Deterministic Daily Cosmic Pulse & Meridian Ritual Engine.
 * Synthesizes today's astronomical Can-Chi Day Pillar, Vietnamese Lunar Date,
 * Solar Term, Western Sun Transit, and Pythagorean Personal Day Number into a
 * calm, actionable daily reflection rhythm.
 *
 * Strictly SYMBOLIC for personal reflection — never claims certainty over events.
 */

import type { BirthProfile, Language } from '../types';
import {
  BRANCH_ELEMENT,
  EARTHLY_BRANCHES,
  EARTHLY_BRANCHES_EN,
  FiveElement,
  HEAVENLY_STEMS,
  HEAVENLY_STEMS_EN,
  SOLAR_TERM_NAMES,
  STEM_ELEMENT,
  convertLunarToSolar,
  convertSolarToLunar,
  getDayStemBranch,
  getSolarTermIndex,
  getStemBranchLabel,
  getSunLongitudeDeg,
  jdFromDate,
} from './calendar';
import { getTenGod, type BatTuChart } from './battu';
import { ZODIAC_SIGNS, type NatalChart, type ZodiacSign } from './astrology';
import { reduceNumerology, sumDigits } from './numerology';

export type DailyEnergyMode = 'launch' | 'focus' | 'connect' | 'restore';

export interface GoldenWindow {
  branchIdx: number;
  branchVi: string;
  branchEn: string;
  timeRange: string;
  focusVi: string;
  focusEn: string;
}

export interface DailyPulseReport {
  epistemicClass: 'SYMBOLIC';
  dateIso: string; // YYYY-MM-DD
  weekdayVi: string;
  weekdayEn: string;
  lunarDateLabel: string;
  solarTermVi: string;
  dayPillarCanChi: string;
  dayPillarEn: string;
  dayStemElement: FiveElement;
  dayBranchElement: FiveElement;
  tenGodWithUser: string | null;
  transitSunSign: ZodiacSign;
  transitAspectVi: string;
  transitAspectEn: string;
  personalDay: number | null; // 1..9 when birth provided, null otherwise
  universalDay: number; // 1..9
  compositeScore: number; // 35..96 symbolic rhythm index
  easternScore: number;
  westernScore: number;
  numerologyScore: number;
  mode: DailyEnergyMode;
  headlineVi: string;
  headlineEn: string;
  microActionVi: string;
  microActionEn: string;
  reflectionQuestionVi: string;
  reflectionQuestionEn: string;
  doItemsVi: string[];
  doItemsEn: string[];
  avoidItemsVi: string[];
  avoidItemsEn: string[];
  goldenWindows: [GoldenWindow, GoldenWindow];
  easternNoteVi: string;
  easternNoteEn: string;
  westernNoteVi: string;
  westernNoteEn: string;
}

export interface EnergyTimelineBlock {
  branchIdx: number;
  branchVi: string;
  branchEn: string;
  timeRange: string;
  startHour: number;
  endHour: number;
  score: number; // 32..96
  isGolden: boolean;
  isCurrent: boolean;
  activityVi: string;
  activityEn: string;
}

export interface GoldenWindowLiveStatus {
  window: GoldenWindow;
  state: 'active' | 'upcoming' | 'passed';
  minutesDelta: number; // minutes left (active) or minutes until start (upcoming) or 0 (passed)
}

export interface SolarTermTransitionInfo {
  termName: string;
  dateIso: string;
  daysAway: number;
}

export interface DailyForecastSummary {
  dateIso: string;
  weekdayShortVi: string;
  weekdayShortEn: string;
  dayPillarCanChi: string;
  mode: DailyEnergyMode;
  compositeScore: number;
  primaryWindowRange: string;
  isToday: boolean;
}

export interface DailyCheckInEntry {
  dateIso: string; // YYYY-MM-DD
  energy: 1 | 2 | 3 | 4 | 5;
  intent: DailyEnergyMode;
  completedAt: string;
}

export interface DailyStreakSummary {
  currentStreak: number;
  longestStreak: number;
  totalCheckIns: number;
  checkedInToday: boolean;
  last14Days: { dateIso: string; entry: DailyCheckInEntry | null }[];
}

export const DAILY_MODE_META: Record<
  DailyEnergyMode,
  {
    vi: string;
    en: string;
    shortVi: string;
    shortEn: string;
    accentColor: string;
    textClass: string;
    borderClass: string;
  }
> = {
  launch: {
    vi: 'Khởi tạo & Bứt phá',
    en: 'Launch & Initiate',
    shortVi: 'Khởi tạo',
    shortEn: 'Launch',
    accentColor: '#E5C76B',
    textClass: 'text-[#F8E8B0]',
    borderClass: 'border-[#D4AF37]/45',
  },
  focus: {
    vi: 'Đào sâu & Thực thi',
    en: 'Deep Focus',
    shortVi: 'Đào sâu',
    shortEn: 'Focus',
    accentColor: '#7DD3FC',
    textClass: 'text-sky-200',
    borderClass: 'border-sky-400/40',
  },
  connect: {
    vi: 'Kết nối & Đồng điệu',
    en: 'Connect & Align',
    shortVi: 'Kết nối',
    shortEn: 'Connect',
    accentColor: '#C4B5FD',
    textClass: 'text-violet-200',
    borderClass: 'border-violet-400/40',
  },
  restore: {
    vi: 'Tích lũy & Tái tạo',
    en: 'Restore & Reflect',
    shortVi: 'Tích lũy',
    shortEn: 'Restore',
    accentColor: '#94A3B8',
    textClass: 'text-slate-200',
    borderClass: 'border-slate-400/35',
  },
};

const WEEKDAYS_VI = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ELEMENT_ORDER: FiveElement[] = ['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy'];
const ELEMENT_EN: Record<FiveElement, string> = {
  Mộc: 'Wood',
  Hỏa: 'Fire',
  Thổ: 'Earth',
  Kim: 'Metal',
  Thủy: 'Water',
};

const BRANCH_TIME_RANGES = [
  '23:00–01:00', '01:00–03:00', '03:00–05:00', '05:00–07:00',
  '07:00–09:00', '09:00–11:00', '11:00–13:00', '13:00–15:00',
  '15:00–17:00', '17:00–19:00', '19:00–21:00', '21:00–23:00',
] as const;

// Classical Hoàng Đạo (Thanh Long / Minh Đường / Kim Quỹ / Thiên Đức / Ngọc Đường / Tư Mệnh)
// preferred daytime branches per day branch mod 6 (starting at 0 = Tý/Ngọ)
const DAYTIME_AUSPICIOUS_PAIRS: [number, number][] = [
  [3, 6],  // Tý / Ngọ -> Mão (05–07, Ngọc Đường), Ngọ (11–13, Tư Mệnh)
  [2, 5],  // Sửu / Mùi -> Dần (03–05, Kim Quỹ), Tỵ (09–11, Ngọc Đường)
  [4, 7],  // Dần / Thân -> Thìn (07–09, Kim Quỹ), Mùi (13–15, Ngọc Đường)
  [3, 6],  // Mão / Dậu -> Mão (05–07, Minh Đường), Ngọ (11–13, Kim Quỹ)
  [5, 8],  // Thìn / Tuất -> Tỵ (09–11, Minh Đường), Thân (15–17, Kim Quỹ)
  [4, 7],  // Tỵ / Hợi -> Thìn (07–09, Tư Mệnh), Mùi (13–15, Minh Đường)
];

const MODE_COPY: Record<
  DailyEnergyMode,
  {
    headlineVi: string;
    headlineEn: string;
    microVi: string;
    microEn: string;
    qVi: string;
    qEn: string;
    doVi: string[];
    doEn: string[];
    avoidVi: string[];
    avoidEn: string[];
  }
> = {
  launch: {
    headlineVi: 'Nhịp thuận để mở đầu dự án, chốt quyết định và bước ra khỏi vùng an toàn.',
    headlineEn: 'A clean window to initiate, pitch bold ideas, and take decisive first steps.',
    microVi: 'Chọn 1 việc bạn đã trì hoãn và hoàn thành bước khởi động đầu tiên trong 25 phút trước trưa.',
    microEn: 'Pick one postponed initiative and execute the first 25-minute sprint before noon.',
    qVi: 'Quyết định nào hôm nay sẽ giúp 90 ngày tới của bạn nhẹ nhàng hơn?',
    qEn: 'Which single decision today makes your next 90 days meaningfully lighter?',
    doVi: [
      'Khởi động đầu việc quan trọng nhất trong khung giờ vàng đầu ngày',
      'Trình bày đề xuất, thương lượng hoặc chốt mốc hành động rõ ràng',
      'Khóa 1 dự báo có tiêu chí xác minh cụ thể vào Sổ cái',
    ],
    doEn: [
      'Kick off your highest-leverage initiative in your first golden window',
      'Pitch proposals, align stakeholders, and commit clear next milestones',
      'Lock one verifiable forecast into the Ledger',
    ],
    avoidVi: [
      'Trải dàn quá 3 mục tiêu cùng lúc khiến mất động lượng',
      'Quyết định vội khi chưa đối chiếu số liệu hoặc kịch bản rủi ro',
    ],
    avoidEn: [
      'Spreading momentum across more than 3 competing priorities',
      'Making irreversible leaps without checking downside scenarios',
    ],
  },
  focus: {
    headlineVi: 'Năng lượng ổn định cho phân tích sâu, cấu trúc hệ thống và xử lý việc khó.',
    headlineEn: 'Steady rhythm ideal for deep work, structured analysis, and closing hard loops.',
    microVi: 'Tắt thông báo trong 90 phút buổi sáng để hoàn tất trọn vẹn một đầu việc quan trọng nhất.',
    microEn: 'Silence notifications for one 90-minute morning block and ship your highest-leverage task.',
    qVi: 'Điều gì đang tiêu tốn sự chú ý của bạn mà không tạo ra giá trị tương xứng?',
    qEn: 'What is consuming your attention without returning proportional value?',
    doVi: [
      'Bảo vệ 1 khối 90 phút tập trung sâu không bị gián đoạn',
      'Hoàn tất tài liệu, mô hình, mã nguồn hoặc việc tồn đọng lâu ngày',
      'Rà soát chi phí, giả định và kiểm chứng dự báo đến hạn',
    ],
    doEn: [
      'Protect one uninterrupted 90-minute deep-work block',
      'Close complex deliverables, models, or lingering backlog items',
      'Audit assumptions, budgets, and due Ledger forecasts',
    ],
    avoidVi: [
      'Họp kéo dài thiếu chương trình nghị sự rõ ràng',
      'Thay đổi hướng chiến lược giữa chừng vì nhiễu thông tin ngắn hạn',
    ],
    avoidEn: [
      'Unstructured meetings without a clear decision agenda',
      'Pivoting strategy impulsively on short-term noise',
    ],
  },
  connect: {
    headlineVi: 'Thời điểm hài hòa cho đối thoại chân thành, lắng nghe đối tác và củng cố niềm tin.',
    headlineEn: 'Harmonious pace for meaningful dialogue, co-creation, and strengthening trust.',
    microVi: 'Chủ động nhắn một lời cảm ơn hoặc đề xuất 15 phút trò chuyện với một người quan trọng.',
    microEn: 'Send one thoughtful note or schedule a 15-minute check-in with someone who matters.',
    qVi: 'Trong mối quan hệ gần nhất, bạn có thể lắng nghe sâu hơn ở điểm nào hôm nay?',
    qEn: 'In your closest collaboration, where could deeper listening unlock progress today?',
    doVi: [
      'Gặp gỡ đối tác, cố vấn hoặc trao đổi phản hồi mang tính xây dựng',
      'Mở Synastry kiểm tra nhịp phối hợp trước cuộc họp quan trọng',
      'Kết nối lại với người cùng tầm nhìn và chia sẻ giá trị thực chất',
    ],
    doEn: [
      'Hold partner check-ins, mentoring calls, or constructive feedback talks',
      'Run Synastry check before major collaboration conversations',
      'Reconnect with high-trust peers and offer tangible value',
    ],
    avoidVi: [
      'Tranh luận hơn thua hoặc phản ứng phòng thủ khi bất đồng góc nhìn',
      'Hứa hẹn vượt quá năng lực thực thi của tuần này',
    ],
    avoidEn: [
      'Ego-driven debates or defensive reactions during friction',
      'Over-committing beyond this week’s real execution capacity',
    ],
  },
  restore: {
    headlineVi: 'Nên chậm lại có chủ đích: rà soát kế hoạch, hồi phục thể lực và dọn gọn tâm trí.',
    headlineEn: 'Slow down intentionally: review assumptions, restore stamina, and clear mental clutter.',
    microVi: 'Ghi lại 3 bài học ngắn trong tuần và đi ngủ sớm hơn thường lệ ít nhất 30 phút.',
    microEn: 'Journal three quick lessons from the week and wind down 30 minutes earlier tonight.',
    qVi: 'Thói quen nhỏ nào cần dừng lại để giữ năng lượng bền bỉ cho tuần sau?',
    qEn: 'Which small habit should you pause so next week starts with full clarity?',
    doVi: [
      'Tổng kết 3 bài học đáng giữ và 1 việc nên dừng lại',
      'Vận động nhẹ, đọc sâu và ngủ sớm hơn tối thiểu 30 phút',
      'Dọn gọn lịch tuần tới quanh 2 khung giờ vàng ưu tiên',
    ],
    doEn: [
      'Distill 3 lessons worth keeping and 1 friction point to stop',
      'Prioritize light movement, quiet reading, and earlier rest',
      'Declutter next week’s calendar around top golden windows',
    ],
    avoidVi: [
      'Đưa ra cam kết tài chính hoặc cảm xúc lớn khi năng lượng thấp',
      'Cố ép làm việc khuya làm giảm độ tỉnh táo ngày mai',
    ],
    avoidEn: [
      'Major emotional or financial commitments while fatigued',
      'Late-night overwork that degrades tomorrow’s clarity',
    ],
  },
};

const NUMEROLOGY_DAY_BOOST: Record<number, { score: number; modeHint: DailyEnergyMode }> = {
  1: { score: 82, modeHint: 'launch' },
  2: { score: 62, modeHint: 'connect' },
  3: { score: 78, modeHint: 'connect' },
  4: { score: 66, modeHint: 'focus' },
  5: { score: 74, modeHint: 'launch' },
  6: { score: 68, modeHint: 'connect' },
  7: { score: 48, modeHint: 'restore' },
  8: { score: 80, modeHint: 'focus' },
  9: { score: 54, modeHint: 'restore' },
};

function formatDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getElementScore(userEl: FiveElement, dayEl: FiveElement): { score: number; labelVi: string; labelEn: string } {
  const ui = ELEMENT_ORDER.indexOf(userEl);
  const di = ELEMENT_ORDER.indexOf(dayEl);
  const diff = (di - ui + 5) % 5;
  if (diff === 4) return { score: 84, labelVi: 'Tương sinh nâng đỡ', labelEn: 'Nurturing support' };
  if (diff === 0) return { score: 74, labelVi: 'Đồng khí tăng nội lực', labelEn: 'Resonant energy' };
  if (diff === 1) return { score: 66, labelVi: 'Thuận xuất sáng tạo', labelEn: 'Creative expression' };
  if (diff === 2) return { score: 60, labelVi: 'Cần quản trị tài nguyên', labelEn: 'Focused resource flow' };
  return { score: 46, labelVi: 'Có áp lực, nên giữ nhịp chậm', labelEn: 'Tension — pace thoughtfully' };
}

function sunAspectScore(natalLon: number | null, transitLon: number): { score: number; vi: string; en: string } {
  if (natalLon === null) {
    return { score: 64, vi: 'Góc chiếu phổ quát toàn cầu', en: 'Universal sky transit' };
  }
  let diff = Math.abs(transitLon - natalLon) % 360;
  if (diff > 180) diff = 360 - diff;

  if (diff <= 14) return { score: 84, vi: 'Trùng tụ Mặt Trời (khởi nguồn mới)', en: 'Solar Conjunction (fresh cycle)' };
  if (Math.abs(diff - 120) <= 14) return { score: 82, vi: 'Tam hợp thuận lợi (Trine)', en: 'Harmonious Trine' };
  if (Math.abs(diff - 60) <= 14) return { score: 74, vi: 'Lục hợp cơ hội (Sextile)', en: 'Supportive Sextile' };
  if (Math.abs(diff - 90) <= 14) return { score: 50, vi: 'Vuông góc rèn kỷ luật (Square)', en: 'Dynamic Square' };
  if (Math.abs(diff - 180) <= 14) return { score: 54, vi: 'Đối đỉnh soi chiếu (Opposition)', en: 'Reflective Opposition' };
  return { score: 64, vi: 'Vận hành trung tính ổn định', en: 'Balanced transition' };
}

export function computeDailyPulse({
  date = new Date(),
  birth = null,
  batTu = null,
  natal = null,
  timeZoneOffsetHours = 7,
}: {
  date?: Date;
  birth?: BirthProfile | null;
  batTu?: BatTuChart | null;
  natal?: NatalChart | null;
  timeZoneOffsetHours?: number;
}): DailyPulseReport {
  const tz = birth?.timezoneOffsetHours ?? timeZoneOffsetHours;
  const yy = date.getFullYear();
  const mm = date.getMonth() + 1;
  const dd = date.getDate();
  const jd = jdFromDate(dd, mm, yy);

  const lunar = convertSolarToLunar(dd, mm, yy, tz);
  const solarTermIdx = getSolarTermIndex(jd, tz);
  const solarTermVi = SOLAR_TERM_NAMES[solarTermIdx] ?? 'Xuân Phân';

  const daySB = getDayStemBranch(jd);
  const dayPillarCanChi = getStemBranchLabel(daySB.stem, daySB.branch);
  const dayPillarEn = `${HEAVENLY_STEMS_EN[daySB.stem].split(' ')[0]} ${EARTHLY_BRANCHES_EN[daySB.branch].split(' ')[0]}`;
  const dayStemElement = STEM_ELEMENT[daySB.stem];
  const dayBranchElement = BRANCH_ELEMENT[daySB.branch];

  const sunLon = getSunLongitudeDeg(jd, tz);
  const transitSunSign = ZODIAC_SIGNS[Math.floor(sunLon / 30) % 12];

  const universalDay = reduceNumerology(sumDigits(dd) + sumDigits(mm) + sumDigits(yy), false);

  let personalDay: number | null = null;
  if (birth) {
    const birthSolar =
      birth.inputType === 'lunar'
        ? convertLunarToSolar(birth.day, birth.month, birth.year, Boolean(birth.isLunarLeapMonth), tz)
        : { day: birth.day, month: birth.month, year: birth.year };
    const personalYear = reduceNumerology(sumDigits(birthSolar.day) + sumDigits(birthSolar.month) + sumDigits(yy), false);
    const personalMonth = reduceNumerology(personalYear + mm, false);
    personalDay = reduceNumerology(personalMonth + dd, false);
  }

  let tenGodWithUser: string | null = null;
  let easternScore = 64;
  let easternNoteVi = `Ngày ${dayPillarCanChi} mang khí ${dayStemElement}/${dayBranchElement}.`;
  let easternNoteEn = `${dayPillarEn} day carries ${ELEMENT_EN[dayStemElement]}/${ELEMENT_EN[dayBranchElement]} energy.`;

  if (batTu) {
    tenGodWithUser = getTenGod(batTu.dayMaster.stemIdx, daySB.stem);
    const rel = getElementScore(batTu.dayMaster.element, dayStemElement);
    easternScore = rel.score;
    easternNoteVi = `${tenGodWithUser} · ${rel.labelVi} với Nhật chủ ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}).`;
    easternNoteEn = `${rel.labelEn} for Day Master ${ELEMENT_EN[batTu.dayMaster.element]} (${dayStemElement} day).`;
  }

  const natalSunLon = natal ? natal.planets.find((p) => p.id === 'sun')?.longitude ?? null : null;
  const west = sunAspectScore(natalSunLon, sunLon);
  const westernNoteVi = `Mặt Trời tại ${transitSunSign.symbol} ${transitSunSign.nameVi} — ${west.vi}.`;
  const westernNoteEn = `Sun in ${transitSunSign.symbol} ${transitSunSign.nameEn} — ${west.en}.`;

  const numKey = personalDay ?? universalDay;
  const numMeta = NUMEROLOGY_DAY_BOOST[numKey] ?? NUMEROLOGY_DAY_BOOST[5];

  const compositeRaw = Math.round(easternScore * 0.4 + west.score * 0.35 + numMeta.score * 0.25);
  const compositeScore = Math.max(35, Math.min(96, compositeRaw));

  let mode: DailyEnergyMode;
  if (compositeScore >= 76) {
    mode = numMeta.modeHint === 'connect' ? 'connect' : 'launch';
  } else if (compositeScore >= 64) {
    mode = numMeta.modeHint === 'connect' ? 'connect' : 'focus';
  } else if (compositeScore >= 54) {
    mode = 'focus';
  } else {
    mode = 'restore';
  }

  const copy = MODE_COPY[mode];
  const pair = DAYTIME_AUSPICIOUS_PAIRS[daySB.branch % 6] ?? [4, 6];
  const goldenWindows: [GoldenWindow, GoldenWindow] = [
    {
      branchIdx: pair[0],
      branchVi: `Giờ ${EARTHLY_BRANCHES[pair[0]]}`,
      branchEn: EARTHLY_BRANCHES_EN[pair[0]].split(' ')[0] + ' Hour',
      timeRange: BRANCH_TIME_RANGES[pair[0]],
      focusVi: 'Tập trung sâu & khởi sự',
      focusEn: 'Deep work & initiation',
    },
    {
      branchIdx: pair[1],
      branchVi: `Giờ ${EARTHLY_BRANCHES[pair[1]]}`,
      branchEn: EARTHLY_BRANCHES_EN[pair[1]].split(' ')[0] + ' Hour',
      timeRange: BRANCH_TIME_RANGES[pair[1]],
      focusVi: 'Đối thoại, ký kết & rà soát',
      focusEn: 'Alignment, meetings & review',
    },
  ];

  const wd = date.getDay();
  const leapStr = lunar.isLeap ? ' nhuận' : '';

  return {
    epistemicClass: 'SYMBOLIC',
    dateIso: formatDateIso(date),
    weekdayVi: WEEKDAYS_VI[wd],
    weekdayEn: WEEKDAYS_EN[wd],
    lunarDateLabel: `${lunar.day}/${lunar.month}${leapStr} Âm lịch`,
    solarTermVi,
    dayPillarCanChi,
    dayPillarEn,
    dayStemElement,
    dayBranchElement,
    tenGodWithUser,
    transitSunSign,
    transitAspectVi: west.vi,
    transitAspectEn: west.en,
    personalDay,
    universalDay,
    compositeScore,
    easternScore,
    westernScore: west.score,
    numerologyScore: numMeta.score,
    mode,
    headlineVi: copy.headlineVi,
    headlineEn: copy.headlineEn,
    microActionVi: copy.microVi,
    microActionEn: copy.microEn,
    reflectionQuestionVi: copy.qVi,
    reflectionQuestionEn: copy.qEn,
    doItemsVi: copy.doVi,
    doItemsEn: copy.doEn,
    avoidItemsVi: copy.avoidVi,
    avoidItemsEn: copy.avoidEn,
    goldenWindows,
    easternNoteVi,
    easternNoteEn,
    westernNoteVi,
    westernNoteEn,
  };
}

const BRANCH_HOURS: [number, number][] = [
  [23, 1], [1, 3], [3, 5], [5, 7],
  [7, 9], [9, 11], [11, 13], [13, 15],
  [15, 17], [17, 19], [19, 21], [21, 23],
];

const BRANCH_ACTIVITIES: { vi: string; en: string }[] = [
  { vi: 'Ngủ sâu & phục hồi', en: 'Deep rest & recovery' },
  { vi: 'Tĩnh tâm tái tạo năng lượng', en: 'Restorative stillness' },
  { vi: 'Nghỉ ngơi, chuẩn bị ngày mới', en: 'Early dawn preparation' },
  { vi: 'Thức dậy, lập kế hoạch & vận động', en: 'Wake up, plan & move' },
  { vi: 'Tư duy rõ nét, xử lý việc khó', en: 'Peak clarity & hard tasks' },
  { vi: 'Phối hợp, họp & sáng tạo', en: 'Collaboration & creative flow' },
  { vi: 'Đỉnh năng lượng & nghỉ trưa ngắn', en: 'Midday crest & brief reset' },
  { vi: 'Triển khai, rà soát & phân tích', en: 'Execution & analytical review' },
  { vi: 'Đàm phán, kết nối & tổng hợp', en: 'Alignment & meetings' },
  { vi: 'Chốt đầu việc, dọn gọn lịch trình', en: 'Wrap up & organize tomorrow' },
  { vi: 'Học sâu, đọc sách & gia đình', en: 'Deep reading & family time' },
  { vi: 'Thư giãn, viết nhật ký & ngủ sớm', en: 'Journal, unwind & sleep' },
];

export function isHourInBranch(hour: number, branchIdx: number): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (branchIdx === 0) return h >= 23 || h < 1;
  const [start, end] = BRANCH_HOURS[branchIdx] ?? [0, 2];
  return h >= start && h < end;
}

export function computeDayEnergyTimeline(
  pulse: DailyPulseReport,
  currentHour: number = new Date().getHours()
): EnergyTimelineBlock[] {
  const goldenSet = new Set([pulse.goldenWindows[0].branchIdx, pulse.goldenWindows[1].branchIdx]);
  const dayCircadianCurve = [34, 30, 36, 56, 78, 86, 74, 68, 76, 62, 52, 40];
  return Array.from({ length: 12 }, (_, idx) => {
    const isGolden = goldenSet.has(idx);
    const baseCurve = dayCircadianCurve[idx] ?? 55;
    const blended = Math.round(baseCurve * 0.55 + pulse.compositeScore * 0.45 + (isGolden ? 14 : 0));
    const score = Math.max(28, Math.min(98, blended));
    const act = BRANCH_ACTIVITIES[idx] ?? BRANCH_ACTIVITIES[0];
    const [startHour, endHour] = BRANCH_HOURS[idx] ?? [0, 2];
    return {
      branchIdx: idx,
      branchVi: EARTHLY_BRANCHES[idx],
      branchEn: EARTHLY_BRANCHES_EN[idx].split(' ')[0],
      timeRange: BRANCH_TIME_RANGES[idx],
      startHour,
      endHour,
      score,
      isGolden,
      isCurrent: isHourInBranch(currentHour, idx),
      activityVi: act.vi,
      activityEn: act.en,
    };
  });
}

export function getGoldenWindowStatuses(
  pulse: DailyPulseReport,
  nowDate: Date = new Date()
): GoldenWindowLiveStatus[] {
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  return pulse.goldenWindows.map((win) => {
    const [startH, endH] = BRANCH_HOURS[win.branchIdx] ?? [7, 9];
    const startMin = startH * 60;
    const endMin = endH === 0 ? 1440 : endH * 60;
    if (nowMinutes >= startMin && nowMinutes < endMin) {
      return { window: win, state: 'active' as const, minutesDelta: endMin - nowMinutes };
    }
    if (nowMinutes < startMin) {
      return { window: win, state: 'upcoming' as const, minutesDelta: startMin - nowMinutes };
    }
    return { window: win, state: 'passed' as const, minutesDelta: 0 };
  });
}

export function computeNextSolarTermTransition(
  fromDate: Date = new Date(),
  timeZoneOffsetHours: number = 7
): SolarTermTransitionInfo | null {
  const baseJd = jdFromDate(fromDate.getDate(), fromDate.getMonth() + 1, fromDate.getFullYear());
  const currentIdx = getSolarTermIndex(baseJd, timeZoneOffsetHours);
  for (let delta = 1; delta <= 20; delta += 1) {
    const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate() + delta);
    const jd = jdFromDate(d.getDate(), d.getMonth() + 1, d.getFullYear());
    const idx = getSolarTermIndex(jd, timeZoneOffsetHours);
    if (idx !== currentIdx) {
      return {
        termName: SOLAR_TERM_NAMES[idx] ?? 'Tiết mới',
        dateIso: formatDateIso(d),
        daysAway: delta,
      };
    }
  }
  return null;
}

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function compute7DayPowerForecast({
  startDate = new Date(),
  birth = null,
  batTu = null,
  natal = null,
  timeZoneOffsetHours = 7,
}: {
  startDate?: Date;
  birth?: BirthProfile | null;
  batTu?: BatTuChart | null;
  natal?: NatalChart | null;
  timeZoneOffsetHours?: number;
}): DailyForecastSummary[] {
  const out: DailyForecastSummary[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const p = computeDailyPulse({ date: d, birth, batTu, natal, timeZoneOffsetHours });
    const wd = d.getDay();
    out.push({
      dateIso: p.dateIso,
      weekdayShortVi: i === 0 ? 'Nay' : WEEKDAY_SHORT_VI[wd],
      weekdayShortEn: i === 0 ? 'Today' : WEEKDAY_SHORT_EN[wd],
      dayPillarCanChi: p.dayPillarCanChi,
      mode: p.mode,
      compositeScore: p.compositeScore,
      primaryWindowRange: p.goldenWindows[0].timeRange,
      isToday: i === 0,
    });
  }
  return out;
}

export function computeDailyStreak(
  entries: DailyCheckInEntry[],
  today: Date = new Date()
): DailyStreakSummary {
  const byDate = new Map<string, DailyCheckInEntry>();
  for (const e of entries) {
    if (e && typeof e.dateIso === 'string') {
      byDate.set(e.dateIso, e);
    }
  }

  const todayIso = formatDateIso(today);
  const checkedInToday = byDate.has(todayIso);

  // Build last 14 days array oldest -> newest
  const last14Days: { dateIso: string; entry: DailyCheckInEntry | null }[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const iso = formatDateIso(d);
    last14Days.push({ dateIso: iso, entry: byDate.get(iso) ?? null });
  }

  // Current streak ending today (or yesterday if not checked in yet today)
  let currentStreak = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!byDate.has(todayIso)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (byDate.has(formatDateIso(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest historical streak
  const sortedDates = Array.from(byDate.keys()).sort();
  let longestStreak = 0;
  let run = 0;
  let prevMs: number | null = null;
  for (const iso of sortedDates) {
    const [y, m, d] = iso.split('-').map(Number);
    const ms = Date.UTC(y, (m || 1) - 1, d || 1);
    if (prevMs !== null && Math.round((ms - prevMs) / 86_400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevMs = ms;
  }

  return {
    currentStreak,
    longestStreak,
    totalCheckIns: byDate.size,
    checkedInToday,
    last14Days,
  };
}

export function formatDailyShareText(pulse: DailyPulseReport, lang: Language, name?: string): string {
  const isVi = lang === 'vi';
  const modeLabel = DAILY_MODE_META[pulse.mode][isVi ? 'vi' : 'en'];
  const dayLabel = pulse.personalDay ?? pulse.universalDay;
  const owner = name ? (isVi ? ` · ${name}` : ` · ${name}`) : '';
  if (isVi) {
    return `Thiên Mệnh AI — Nhịp ngày ${pulse.dateIso}${owner}\n${pulse.dayPillarCanChi} (${pulse.lunarDateLabel}) · ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameVi} · Ngày số ${dayLabel}\nChế độ: ${modeLabel} (${pulse.compositeScore}/100)\nKhung giờ vàng: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange}\n"${pulse.reflectionQuestionVi}"\nhttps://thienmenhai.vercel.app`;
  }
  return `Thiên Mệnh AI — Daily Pulse ${pulse.dateIso}${owner}\n${pulse.dayPillarEn} · ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameEn} · Day #${dayLabel}\nMode: ${modeLabel} (${pulse.compositeScore}/100)\nGolden Windows: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange}\n"${pulse.reflectionQuestionEn}"\nhttps://thienmenhai.vercel.app`;
}

export { HEAVENLY_STEMS, EARTHLY_BRANCHES };
