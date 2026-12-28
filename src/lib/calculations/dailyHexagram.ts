/**
 * Daily One-Cast I Ching Ritual Engine ("Một Quẻ Kinh Dịch & Lời Răn Trong Ngày").
 *
 * Strictly SYMBOLIC for personal reflection — never claims certainty over events.
 * Uses authentic 3-coin probabilities (1/8 Old Yin=6, 3/8 Young Yang=7,
 * 3/8 Young Yin=8, 1/8 Old Yang=9) via CSPRNG and canonical King Wen 64 hexagrams.
 * Locks strictly to one daily cast per local calendar date (`YYYY-MM-DD`).
 */

import type { Language } from '../types';
import {
  SOLAR_TERM_NAMES,
  convertSolarToLunar,
  getDayStemBranch,
  getSolarTermIndex,
  getStemBranchLabel,
  getSunLongitudeDeg,
  jdFromDate,
} from './calendar';
import {
  interpretIChingLines,
  type IChingCastingResult,
  type LineValue,
} from './iching';

/** Single throw of 3 antique coins: true = Dương/Heads (3), false = Âm/Tails (2). */
export type CoinThrow = [boolean, boolean, boolean];

export interface DailyHexagramRecord {
  dateIso: string; // Local YYYY-MM-DD
  dayPillarCanChi: string;
  lunarDateLabel: string;
  solarTermVi: string;
  question: string;
  coinThrows: CoinThrow[]; // 6 throws, bottom (Hào 1) -> top (Hào 6)
  result: IChingCastingResult;
  lockedAt: string; // ISO timestamp
}

export interface DailyHexagramStats {
  currentStreak: number;
  longestStreak: number;
  totalCasts: number;
  castToday: boolean;
  last7Days: {
    dateIso: string;
    record: DailyHexagramRecord | null;
    isToday: boolean;
  }[];
}

export interface DailyHexagramInsight {
  mottoVi: string;
  mottoEn: string;
  movingLineGuidanceVi: string;
  movingLineGuidanceEn: string;
  microReflectionVi: string;
  microReflectionEn: string;
  elementPairVi: string;
  elementPairEn: string;
}

export function toLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDailyHexagramStorageKey(userId: string | null): string {
  const scope = userId && userId.trim() ? userId.trim() : 'guest';
  return `tm_daily_hexagram_v1_${scope}`;
}

export function coinThrowToLineValue(throwCoins: CoinThrow): LineValue {
  const sum =
    (throwCoins[0] ? 3 : 2) +
    (throwCoins[1] ? 3 : 2) +
    (throwCoins[2] ? 3 : 2);
  return sum as LineValue;
}

function secureRandomBit(): boolean {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return (crypto.getRandomValues(new Uint32Array(1))[0] & 1) === 1;
  }
  return Math.random() < 0.5;
}

/** Generate 6 authentic 3-coin throws using CSPRNG. */
export function generateDailyCoinThrows(rng: () => boolean = secureRandomBit): CoinThrow[] {
  const throws: CoinThrow[] = [];
  for (let i = 0; i < 6; i += 1) {
    throws.push([rng(), rng(), rng()]);
  }
  return throws;
}

/** Derive exact Vietnamese Lunar Date, Can-Chi Day Pillar, and Solar Term for local date. */
export function getDayCalendarContext(date: Date, tzOffsetHours = 7): {
  dateIso: string;
  dayPillarCanChi: string;
  lunarDateLabel: string;
  solarTermVi: string;
} {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  const jd = jdFromDate(day, month, year);
  const { stem, branch } = getDayStemBranch(jd);
  const dayPillarCanChi = getStemBranchLabel(stem, branch);
  const lunar = convertSolarToLunar(day, month, year, tzOffsetHours);
  const lunarDateLabel = `${lunar.day}/${lunar.month}${lunar.isLeap ? ' nhuận' : ''} Âm lịch`;
  const sunLon = getSunLongitudeDeg(jd, tzOffsetHours);
  const termIdx = getSolarTermIndex(sunLon);
  const solarTermVi = SOLAR_TERM_NAMES[termIdx] ?? SOLAR_TERM_NAMES[0];
  return {
    dateIso: toLocalDateIso(date),
    dayPillarCanChi,
    lunarDateLabel,
    solarTermVi,
  };
}

/**
 * Cast today's single sacred hexagram.
 * If a record already exists for `dateIso`, returns that locked record unchanged
 * so the daily one-cast ritual stays authentic and immutable for the day.
 */
export function castDailyHexagram(params: {
  date: Date;
  existingRecords: DailyHexagramRecord[];
  question?: string;
  tzOffsetHours?: number;
  rng?: () => boolean;
}): {
  record: DailyHexagramRecord;
  records: DailyHexagramRecord[];
  alreadyLocked: boolean;
} {
  const ctx = getDayCalendarContext(params.date, params.tzOffsetHours ?? 7);
  const existing = params.existingRecords.find((r) => r.dateIso === ctx.dateIso);
  if (existing) {
    return {
      record: existing,
      records: params.existingRecords,
      alreadyLocked: true,
    };
  }

  const sanitizedQuestion = (params.question ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  const coinThrows = generateDailyCoinThrows(params.rng);
  const lines = coinThrows.map(coinThrowToLineValue);
  const displayQuestion = sanitizedQuestion || 'Định hướng sáng suốt cho ngày hôm nay';
  const result = interpretIChingLines(
    lines,
    displayQuestion,
    'Gieo 3 đồng xu cổ · Nghi thức 1 quẻ/ngày (CSPRNG)'
  );

  const record: DailyHexagramRecord = {
    dateIso: ctx.dateIso,
    dayPillarCanChi: ctx.dayPillarCanChi,
    lunarDateLabel: ctx.lunarDateLabel,
    solarTermVi: ctx.solarTermVi,
    question: displayQuestion,
    coinThrows,
    result,
    lockedAt: params.date.toISOString(),
  };

  const merged = [
    record,
    ...params.existingRecords.filter((r) => r.dateIso !== ctx.dateIso),
  ]
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
    .slice(0, 90);

  return {
    record,
    records: merged,
    alreadyLocked: false,
  };
}

const LINE_POSITION_MEANING: Record<number, { vi: string; en: string }> = {
  1: {
    vi: 'Hào 1 (Khởi đầu): chú trọng nền móng nhỏ, chuẩn bị kỹ trước khi bước ra.',
    en: 'Line 1 (Initiation): strengthen quiet foundations before stepping forward.',
  },
  2: {
    vi: 'Hào 2 (Bên trong): giữ sự ngay thẳng, làm tốt phần việc cốt lõi của mình.',
    en: 'Line 2 (Inner Center): act with steadiness and integrity in your immediate sphere.',
  },
  3: {
    vi: 'Hào 3 (Chuyển tiếp): thận trọng trước áp lực, tránh phản ứng vội vàng.',
    en: 'Line 3 (Threshold): stay watchful under friction; avoid impulsive turns.',
  },
  4: {
    vi: 'Hào 4 (Cận kề): linh hoạt phối hợp, lắng nghe người đồng hành trước khi chốt.',
    en: 'Line 4 (Approach): stay agile, listen closely, and coordinate before deciding.',
  },
  5: {
    vi: 'Hào 5 (Chính vị): thời điểm dẫn dắt rõ ràng, công tâm và truyền cảm hứng.',
    en: 'Line 5 (Alignment): lead with clarity, fairness, and calm authority.',
  },
  6: {
    vi: 'Hào 6 (Hoàn mãn): biết dừng đúng lúc, giữ khiêm cung để chuyển chu kỳ êm đẹp.',
    en: 'Line 6 (Culmination): know when to pause with humility as one cycle closes.',
  },
};

export function getDailyHexagramInsight(result: IChingCastingResult): DailyHexagramInsight {
  const { primaryHexagram: p, transformedHexagram: t, movingLineIndices } = result;
  const movingCount = movingLineIndices.length;

  let movingLineGuidanceVi =
    'Không có hào động: giữ tâm tĩnh, sống trọn theo tinh thần Quẻ Chủ trong hôm nay.';
  let movingLineGuidanceEn =
    'No moving lines: anchor calmly in the core principle of your Primary Hexagram today.';

  if (movingCount === 1) {
    const pos = movingLineIndices[0];
    const lineNote = LINE_POSITION_MEANING[pos] ?? LINE_POSITION_MEANING[1];
    movingLineGuidanceVi = `${lineNote.vi} Hướng chuyển hóa về Quẻ ${t.nameVi} (#${t.number}).`;
    movingLineGuidanceEn = `${lineNote.en} Shifting gently toward ${t.nameEn} (#${t.number}).`;
  } else if (movingCount >= 2 && movingCount <= 3) {
    movingLineGuidanceVi = `Có ${movingCount} hào động (${movingLineIndices.map((n) => `Hào ${n}`).join(', ')}): tình thế đang mở ra bước chuyển từ ${p.nameVi} sang ${t.nameVi}.`;
    movingLineGuidanceEn = `${movingCount} moving lines (${movingLineIndices.map((n) => `L${n}`).join(', ')}): today marks a clear shift from ${p.nameEn} toward ${t.nameEn}.`;
  } else if (movingCount >= 4) {
    movingLineGuidanceVi = `Có ${movingCount} hào động — biến chuyển mạnh: lấy tinh thần của Quẻ Biến ${t.nameVi} (#${t.number}) làm điểm tựa chính.`;
    movingLineGuidanceEn = `${movingCount} moving lines — rapid shift: let the Transformed Hexagram ${t.nameEn} (#${t.number}) guide your stance.`;
  }

  return {
    mottoVi: p.advice,
    mottoEn: `${p.nameEn} invites steady awareness and thoughtful action rather than rushing outcomes.`,
    movingLineGuidanceVi,
    movingLineGuidanceEn,
    microReflectionVi: `Hôm nay, đâu là một việc nhỏ bạn có thể làm theo tinh thần “${p.nameVi}”?`,
    microReflectionEn: `Today, what is one small choice aligned with the spirit of “${p.nameEn}”?`,
    elementPairVi: `${p.upperTrigram.nameVi} (${p.upperTrigram.element}) trên ${p.lowerTrigram.nameVi} (${p.lowerTrigram.element})`,
    elementPairEn: `${p.upperTrigram.nameEn} over ${p.lowerTrigram.nameEn}`,
  };
}

function addDaysIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return toLocalDateIso(dt);
}

export function computeDailyHexagramStats(
  records: DailyHexagramRecord[],
  now: Date
): DailyHexagramStats {
  const todayIso = toLocalDateIso(now);
  const byDate = new Map<string, DailyHexagramRecord>();
  for (const r of records) {
    if (!byDate.has(r.dateIso)) byDate.set(r.dateIso, r);
  }

  const castToday = byDate.has(todayIso);

  // Current streak (keeps streak alive if today isn't cast yet but yesterday was)
  let currentStreak = 0;
  let cursor = castToday ? todayIso : addDaysIso(todayIso, -1);
  while (byDate.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysIso(cursor, -1);
  }

  // Longest streak across history
  const sortedDates = Array.from(byDate.keys()).sort();
  let longestStreak = 0;
  let running = 0;
  let prev: string | null = null;
  for (const d of sortedDates) {
    if (prev && addDaysIso(prev, 1) === d) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prev = d;
  }

  const last7Days: DailyHexagramStats['last7Days'] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const iso = addDaysIso(todayIso, offset);
    last7Days.push({
      dateIso: iso,
      record: byDate.get(iso) ?? null,
      isToday: offset === 0,
    });
  }

  return {
    currentStreak,
    longestStreak,
    totalCasts: byDate.size,
    castToday,
    last7Days,
  };
}

export function msUntilLocalMidnight(now: Date): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

export function formatCountdownHhMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function loadDailyHexagramRecords(storageKey: string): DailyHexagramRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DailyHexagramRecord =>
        Boolean(
          item &&
            typeof item.dateIso === 'string' &&
            item.result?.primaryHexagram?.number &&
            Array.isArray(item.coinThrows) &&
            item.coinThrows.length === 6
        )
    );
  } catch {
    return [];
  }
}

export function saveDailyHexagramRecords(
  storageKey: string,
  records: DailyHexagramRecord[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(records.slice(0, 90)));
  } catch {
    // ignore quota errors
  }
}

export function formatDailyHexagramShareText(
  record: DailyHexagramRecord,
  lang: Language,
  ownerName?: string
): string {
  const p = record.result.primaryHexagram;
  const t = record.result.transformedHexagram;
  const hasMoving = record.result.movingLineIndices.length > 0;
  const insight = getDailyHexagramInsight(record.result);

  if (lang === 'vi') {
    return [
      `☯ Quẻ Kinh Dịch Hôm Nay · ${record.dateIso} (${record.lunarDateLabel} · ${record.dayPillarCanChi})`,
      ownerName ? `Dành cho: ${ownerName}` : '',
      `Quẻ Chủ: #${p.number} ${p.nameVi} (${p.upperTrigram.symbol} ${p.upperTrigram.nameVi} / ${p.lowerTrigram.symbol} ${p.lowerTrigram.nameVi})`,
      hasMoving ? `Quẻ Biến: #${t.number} ${t.nameVi} (Hào động: ${record.result.movingLineIndices.join(', ')})` : 'Quẻ tĩnh (không có hào động)',
      `Lời răn: “${insight.mottoVi}”`,
      `— Chiêm nghiệm từ Thiên Mệnh AI (Prof.TOAN) · thienmenhai.vercel.app`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `☯ Daily I Ching Cast · ${record.dateIso} (${record.dayPillarCanChi})`,
    ownerName ? `For: ${ownerName}` : '',
    `Primary: #${p.number} ${p.nameEn} (${p.upperTrigram.symbol}/${p.lowerTrigram.symbol})`,
    hasMoving ? `Transformed: #${t.number} ${t.nameEn} (Moving: ${record.result.movingLineIndices.join(', ')})` : 'Still hexagram',
    `Guidance: “${insight.mottoEn}”`,
    `— Reflection via Thiên Mệnh AI (Prof.TOAN) · thienmenhai.vercel.app`,
  ]
    .filter(Boolean)
    .join('\n');
}
