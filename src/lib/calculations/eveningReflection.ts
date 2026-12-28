/**
 * Evening 30-Second Reflection ("Khép Ngày 30 Giây"), Graceful Streak,
 * Self-Learning Rhythm Insights, and Daily Mindfulness Wisdom Card engine.
 *
 * Strictly factual & zero fake data:
 * - Adaptive patterns only unlock after REFLECTION_MIN_DAYS_FOR_PATTERNS real logs.
 * - Graceful Streak preserves momentum across 1 missed rest day per 7-day window.
 * - All wisdom messages are deterministic per date + element + personal/universal day.
 */

import type { Language } from '../types';
import type { FiveElement } from './calendar';
import type { DailyEnergyMode } from './dailyPulse';

export type GuidanceMatch = 'exact' | 'partial' | 'different';

export interface EveningReflectionEntry {
  dateIso: string; // YYYY-MM-DD
  moodEnergy: 1 | 2 | 3 | 4 | 5;
  guidanceMatch: GuidanceMatch;
  gratitudeOrLesson: string;
  elementAtDay: FiveElement;
  dayPillarCanChi: string;
  mode: DailyEnergyMode;
  compositeScore: number;
  savedAt: string;
}

export interface GracefulDayCell {
  dateIso: string;
  state: 'done' | 'grace' | 'today' | 'missed';
  entry: EveningReflectionEntry | null;
}

export interface GracefulStreakStats {
  currentStreak: number;
  longestStreak: number;
  graceDaysUsedInWeek: number;
  graceDayAvailable: boolean;
  totalEntries: number;
  last14Days: GracefulDayCell[];
}

export interface ElementMoodInsight {
  element: FiveElement;
  avgMood: number;
  count: number;
}

export interface ModeMoodInsight {
  mode: DailyEnergyMode;
  avgMood: number;
  count: number;
}

export interface AdaptiveRhythmInsights {
  totalEntries: number;
  readyForPatterns: boolean;
  matchRatePct: number | null; // null when 0 entries
  avgMood: number | null;
  bestElement: ElementMoodInsight | null;
  lowestElement: ElementMoodInsight | null;
  bestMode: ModeMoodInsight | null;
  elementBreakdown: ElementMoodInsight[];
  personalizedTipVi: string | null;
  personalizedTipEn: string | null;
}

export interface DailyWisdomCard {
  id: string;
  dateIso: string;
  element: FiveElement;
  titleVi: string;
  titleEn: string;
  messageVi: string;
  messageEn: string;
  practiceVi: string;
  practiceEn: string;
  blessingVi: string;
  blessingEn: string;
}

export const REFLECTION_MIN_DAYS_FOR_PATTERNS = 5;
const STORAGE_PREFIX = 'tm_evening_reflection_v1_';
const MAX_STORED_ENTRIES = 180;

const ELEMENT_EN: Record<FiveElement, string> = {
  'Mộc': 'Wood',
  'Hỏa': 'Fire',
  'Thổ': 'Earth',
  'Kim': 'Metal',
  'Thủy': 'Water',
};

const MODE_VI: Record<DailyEnergyMode, string> = {
  launch: 'Khởi động & Quyết đoán',
  focus: 'Đào sâu & Thực thi',
  connect: 'Kết nối & Hợp tác',
  restore: 'Nghỉ dưỡng & Cân bằng',
};

const MODE_EN: Record<DailyEnergyMode, string> = {
  launch: 'Launch & Decide',
  focus: 'Deep Focus & Execute',
  connect: 'Connect & Collaborate',
  restore: 'Restore & Balance',
};

export function formatElementLabel(element: FiveElement, lang: Language): string {
  return lang === 'vi' ? `Hành ${element}` : `${ELEMENT_EN[element]} Element`;
}

export function formatModeLabel(mode: DailyEnergyMode, lang: Language): string {
  return lang === 'vi' ? MODE_VI[mode] : MODE_EN[mode];
}

export function computeReflectionStorageKey(userId: string | null): string {
  const safe = userId && userId.trim() ? userId.trim().slice(0, 64) : 'guest';
  return `${STORAGE_PREFIX}${safe}`;
}

export function loadReflectionEntries(storageKey: string): EveningReflectionEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is EveningReflectionEntry =>
        Boolean(item) &&
        typeof item.dateIso === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.dateIso) &&
        typeof item.moodEnergy === 'number' &&
        item.moodEnergy >= 1 &&
        item.moodEnergy <= 5 &&
        (item.guidanceMatch === 'exact' ||
          item.guidanceMatch === 'partial' ||
          item.guidanceMatch === 'different')
    );
  } catch {
    return [];
  }
}

export function saveReflectionEntries(
  storageKey: string,
  entries: EveningReflectionEntry[]
): void {
  if (typeof window === 'undefined') return;
  try {
    const deduped = new Map<string, EveningReflectionEntry>();
    for (const e of entries) {
      deduped.set(e.dateIso, e);
    }
    const sorted = Array.from(deduped.values())
      .sort((a, b) => (a.dateIso < b.dateIso ? 1 : -1))
      .slice(0, MAX_STORED_ENTRIES);
    window.localStorage.setItem(storageKey, JSON.stringify(sorted));
  } catch {
    // ignore quota errors safely
  }
}

export function toDateIsoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Computes a calm, humane "Graceful Streak" (Chuỗi Bình An):
 * Users keep their active streak even if they miss up to 1 rest day per 7-day rolling window.
 */
export function computeGracefulStreak(
  entries: EveningReflectionEntry[],
  nowDate: Date = new Date()
): GracefulStreakStats {
  const todayIso = toDateIsoLocal(nowDate);
  const byDate = new Map<string, EveningReflectionEntry>();
  for (const e of entries) {
    byDate.set(e.dateIso, e);
  }

  // Walk backwards from today (or yesterday if today isn't logged yet) to compute current streak.
  let currentStreak = 0;
  let graceUsedInRecentWeek = 0;
  const startOffset = byDate.has(todayIso) ? 0 : -1;
  let consecutiveMisses = 0;
  const graceDates = new Set<string>();
  const recentWindowDates: string[] = [];

  for (let i = startOffset; i >= -180; i--) {
    const iso = addDaysIso(todayIso, i);
    const hasEntry = byDate.has(iso);
    if (hasEntry) {
      currentStreak += 1;
      consecutiveMisses = 0;
      recentWindowDates.push(iso);
    } else {
      consecutiveMisses += 1;
      // Allow 1 grace rest day ONLY when bridging between an existing prior entry and the current streak
      // (never mark the day before a user's very first log as a used grace day).
      if (consecutiveMisses === 1 && currentStreak > 0 && byDate.has(addDaysIso(iso, -1))) {
        const prevGraceInside7 = Array.from(graceDates).some((gIso) => {
          for (let k = 1; k <= 6; k++) {
            if (addDaysIso(iso, k) === gIso) return true;
          }
          return false;
        });
        if (!prevGraceInside7) {
          graceDates.add(iso);
          continue;
        }
      }
      break;
    }
  }

  // Compute longest streak across all logged dates (sorted ascending, allowing 1-day grace per 7 days)
  const sortedDates = Array.from(byDate.keys()).sort();
  let longestStreak = 0;
  let running = 0;
  let lastLoggedIso: string | null = null;
  let lastGraceIso: string | null = null;

  for (const iso of sortedDates) {
    if (!lastLoggedIso) {
      running = 1;
    } else {
      const next1 = addDaysIso(lastLoggedIso, 1);
      const next2 = addDaysIso(lastLoggedIso, 2);
      if (iso === next1) {
        running += 1;
      } else if (iso === next2) {
        const gapDay = next1;
        const canUseGrace =
          !lastGraceIso || addDaysIso(lastGraceIso, 7) <= gapDay;
        if (canUseGrace) {
          lastGraceIso = gapDay;
          running += 1;
        } else {
          running = 1;
        }
      } else {
        running = 1;
        lastGraceIso = null;
      }
    }
    lastLoggedIso = iso;
    if (running > longestStreak) longestStreak = running;
  }

  // Count grace days inside last 7 calendar days (excluding today)
  for (let i = -6; i <= -1; i++) {
    const iso = addDaysIso(todayIso, i);
    if (graceDates.has(iso)) {
      graceUsedInRecentWeek += 1;
    }
  }

  const last14Days: GracefulDayCell[] = [];
  for (let i = -13; i <= 0; i++) {
    const iso = addDaysIso(todayIso, i);
    const entry = byDate.get(iso) ?? null;
    let state: GracefulDayCell['state'];
    if (entry) state = 'done';
    else if (iso === todayIso) state = 'today';
    else if (graceDates.has(iso)) state = 'grace';
    else state = 'missed';
    last14Days.push({ dateIso: iso, state, entry });
  }

  return {
    currentStreak,
    longestStreak,
    graceDaysUsedInWeek: graceUsedInRecentWeek,
    graceDayAvailable: graceUsedInRecentWeek === 0,
    totalEntries: byDate.size,
    last14Days,
  };
}

/**
 * Learns real personal rhythm patterns from the user's own evening reflections.
 * Never fabricates patterns when sample size is below REFLECTION_MIN_DAYS_FOR_PATTERNS.
 */
export function computeAdaptiveRhythmInsights(
  entries: EveningReflectionEntry[]
): AdaptiveRhythmInsights {
  const total = entries.length;
  if (total === 0) {
    return {
      totalEntries: 0,
      readyForPatterns: false,
      matchRatePct: null,
      avgMood: null,
      bestElement: null,
      lowestElement: null,
      bestMode: null,
      elementBreakdown: [],
      personalizedTipVi: null,
      personalizedTipEn: null,
    };
  }

  let matchSum = 0;
  let moodSum = 0;
  const byElement = new Map<FiveElement, { sum: number; count: number }>();
  const byMode = new Map<DailyEnergyMode, { sum: number; count: number }>();

  for (const e of entries) {
    matchSum += e.guidanceMatch === 'exact' ? 1 : e.guidanceMatch === 'partial' ? 0.5 : 0;
    moodSum += e.moodEnergy;

    const elBucket = byElement.get(e.elementAtDay) ?? { sum: 0, count: 0 };
    elBucket.sum += e.moodEnergy;
    elBucket.count += 1;
    byElement.set(e.elementAtDay, elBucket);

    const modeBucket = byMode.get(e.mode) ?? { sum: 0, count: 0 };
    modeBucket.sum += e.moodEnergy;
    modeBucket.count += 1;
    byMode.set(e.mode, modeBucket);
  }

  const matchRatePct = Math.round((matchSum / total) * 100);
  const avgMood = Number((moodSum / total).toFixed(2));
  const readyForPatterns = total >= REFLECTION_MIN_DAYS_FOR_PATTERNS;

  const elementBreakdown: ElementMoodInsight[] = Array.from(byElement.entries())
    .map(([element, stats]) => ({
      element,
      avgMood: Number((stats.sum / stats.count).toFixed(2)),
      count: stats.count,
    }))
    .sort((a, b) => b.avgMood - a.avgMood || b.count - a.count);

  if (!readyForPatterns) {
    return {
      totalEntries: total,
      readyForPatterns: false,
      matchRatePct,
      avgMood,
      bestElement: null,
      lowestElement: null,
      bestMode: null,
      elementBreakdown,
      personalizedTipVi: null,
      personalizedTipEn: null,
    };
  }

  const qualifiedElements = elementBreakdown.filter((el) => el.count >= 2);
  const bestElement = qualifiedElements[0] ?? elementBreakdown[0] ?? null;
  const lowestElement =
    qualifiedElements.length >= 2
      ? qualifiedElements[qualifiedElements.length - 1]
      : elementBreakdown.length >= 2
      ? elementBreakdown[elementBreakdown.length - 1]
      : null;

  const modeList: ModeMoodInsight[] = Array.from(byMode.entries())
    .map(([mode, stats]) => ({
      mode,
      avgMood: Number((stats.sum / stats.count).toFixed(2)),
      count: stats.count,
    }))
    .sort((a, b) => b.avgMood - a.avgMood || b.count - a.count);
  const bestMode = modeList[0] ?? null;

  let personalizedTipVi: string | null = null;
  let personalizedTipEn: string | null = null;

  if (bestElement && lowestElement && bestElement.element !== lowestElement.element) {
    personalizedTipVi = `Từ ${total} ngày bạn tự ghi nhận: bạn thường thấy vững và nhẹ lòng nhất vào ngày Hành ${bestElement.element} (TB ${bestElement.avgMood}/5). Vào ngày Hành ${lowestElement.element} (TB ${lowestElement.avgMood}/5), hãy chủ động giảm bớt việc gấp và ngủ sớm hơn 30 phút.`;
    personalizedTipEn = `Across your ${total} logged days: you feel steadiest on ${ELEMENT_EN[bestElement.element]} days (avg ${bestElement.avgMood}/5). On ${ELEMENT_EN[lowestElement.element]} days (avg ${lowestElement.avgMood}/5), ease urgent commitments and rest 30 minutes earlier.`;
  } else if (bestMode) {
    personalizedTipVi = `Qua ${total} ngày đối chiếu thực tế, bạn đạt cảm giác hài hòa cao nhất vào những ngày có nhịp "${MODE_VI[bestMode.mode]}" (TB ${bestMode.avgMood}/5). Hãy ưu tiên đặt việc quan trọng vào nhóm ngày này.`;
    personalizedTipEn = `Across ${total} reviewed days, you feel most balanced during "${MODE_EN[bestMode.mode]}" days (avg ${bestMode.avgMood}/5). Schedule meaningful work inside this rhythm.`;
  }

  return {
    totalEntries: total,
    readyForPatterns: true,
    matchRatePct,
    avgMood,
    bestElement,
    lowestElement:
      lowestElement && bestElement && lowestElement.element !== bestElement.element
        ? lowestElement
        : null,
    bestMode,
    elementBreakdown,
    personalizedTipVi,
    personalizedTipEn,
  };
}

interface WisdomTemplate {
  titleVi: string;
  titleEn: string;
  messageVi: string;
  messageEn: string;
  practiceVi: string;
  practiceEn: string;
  blessingVi: string;
  blessingEn: string;
}

const WISDOM_DECK: Record<FiveElement, WisdomTemplate[]> = {
  'Mộc': [
    {
      titleVi: 'Nuôi dưỡng từ gốc rễ',
      titleEn: 'Tend the Quiet Root',
      messageVi:
        'Cây cao không lớn trong một buổi sáng. Hôm nay, hãy kiên nhẫn với một việc nhỏ đang âm thầm nảy mầm trong bạn — sự bền bỉ hiền hòa luôn đi xa hơn vội vã.',
      messageEn:
        'A tall tree never matures in a single morning. Today, stay patient with one quiet seed taking root — gentle consistency always outlasts haste.',
      practiceVi: 'Dành 3 phút hít thở chậm và viết ra 1 điều nhỏ bạn muốn vun đắp tuần này.',
      practiceEn: 'Take 3 calm breaths and write one small habit you want to nurture this week.',
      blessingVi: 'Chúc bạn một ngày xanh trong, tâm an và từng bước vững vàng.',
      blessingEn: 'Wishing you a clear mind, steady roots, and peaceful growth today.',
    },
    {
      titleVi: 'Mềm dẻo trước gió lớn',
      titleEn: 'Grace Under Shifting Wind',
      messageVi:
        'Cành tre biết uốn mình nên không gãy giữa bão. Khi kế hoạch đổi khác hôm nay, hãy xem đó là dịp học thêm một cách đi mới nhẹ nhàng hơn.',
      messageEn:
        'Bamboo bends in the wind and remains whole. When plans shift today, treat the detour as a gentler path waiting to be learned.',
      practiceVi: 'Nếu có chuyện ngoài ý muốn, mỉm cười dừng 5 giây trước khi hồi đáp.',
      practiceEn: 'Pause five quiet seconds before replying to anything unexpected today.',
      blessingVi: 'Mong bạn luôn uyển chuyển ngoài đời và tĩnh tại nơi tâm.',
      blessingEn: 'May you move flexibly through the day while staying grounded within.',
    },
  ],
  'Hỏa': [
    {
      titleVi: 'Sưởi ấm không thiêu đốt',
      titleEn: 'Warmth Without Burning',
      messageVi:
        'Ngọn đèn đẹp nhất là ngọn đèn đủ sáng để soi đường và đủ dịu để không làm chói mắt người đối diện. Hôm nay, hãy nói lời ấm áp hơn là lời thắng thua.',
      messageEn:
        'The finest lamp lights the way softly without glaring in anyone’s eyes. Today, choose warmth over winning the argument.',
      practiceVi: 'Gửi một lời hỏi thăm chân thành tới người thân hoặc đồng nghiệp bạn quý.',
      practiceEn: 'Send one genuine thank-you or check-in message to someone you appreciate.',
      blessingVi: 'Chúc bạn luôn giữ được ngọn lửa nhiệt huyết sáng lành và bao dung.',
      blessingEn: 'Wishing you a bright, kind-hearted energy that uplifts everyone nearby.',
    },
    {
      titleVi: 'Lắng sáng khi trời về chiều',
      titleEn: 'Soften the Inner Flame',
      messageVi:
        'Sự hăng hái rất quý, nhưng đôi khi dừng lại nghỉ một nhịp mới giúp bạn nhìn rõ đâu là điều thực sự xứng đáng để dồn tâm sức.',
      messageEn:
        'Enthusiasm is a gift, yet pausing to catch your breath reveals which commitments truly deserve your heart.',
      practiceVi: 'Tắt màn hình trước giờ ngủ 20 phút và uống một ngụm nước ấm.',
      practiceEn: 'Step away from bright screens 20 minutes before sleep with warm water or tea.',
      blessingVi: 'Mong buổi tối của bạn êm ả, nhẹ gánh và ngủ thật sâu.',
      blessingEn: 'May your evening grow gentle, unhurried, and deeply restful.',
    },
  ],
  'Thổ': [
    {
      titleVi: 'Vững chãi như mặt đất',
      titleEn: 'Steady as the Ground',
      messageVi:
        'Đất không tranh với ai nhưng nâng đỡ muôn loài. Khi làm việc bằng lòng chân thành và nhịp điệu đều đặn, niềm tin sẽ tự tìm về bạn.',
      messageEn:
        'The earth never competes, yet sustains everything resting upon it. Steady care and sincerity quietly build lasting trust.',
      practiceVi: 'Dọn gọn một góc bàn hoặc gian bếp — không gian thoáng giúp lòng nhẹ.',
      practiceEn: 'Tidy one small corner of your desk or room to clear mental clutter.',
      blessingVi: 'Chúc bạn một ngày bình ổn, ăn ngon, ngủ yên và tròn đầy sức khỏe.',
      blessingEn: 'Wishing you a grounded day, nourishing meals, and calm vitality.',
    },
    {
      titleVi: 'Đủ là giàu có',
      titleEn: 'Enough Is Abundance',
      messageVi:
        'Hạnh phúc không nằm ở việc giữ thêm thật nhiều, mà ở lúc ta chợt nhận ra những gì mình đang có đã đủ làm ấm một ngày dài.',
      messageEn:
        'Peace rarely comes from accumulating more; it arrives when we notice what we already have is quietly enough.',
      practiceVi: 'Nói thầm lời cảm ơn với 3 điều bình dị ngay quanh bạn tối nay.',
      practiceEn: 'Silently appreciate three ordinary comforts already around you tonight.',
      blessingVi: 'Mong tâm trí bạn luôn đầy ắp sự đủ đầy và bình an.',
      blessingEn: 'May your heart rest easily in gratitude and quiet sufficiency.',
    },
  ],
  'Kim': [
    {
      titleVi: 'Buông bớt để tinh anh',
      titleEn: 'Simplify to Shine',
      messageVi:
        'Bản nhạc hay nằm cả ở những khoảng lặng. Hôm nay, hãy mạnh dạn buông một lo nghĩ không cần thiết để giữ lại sự sáng suốt cho việc thật quan trọng.',
      messageEn:
        'Fine music lives in its pauses as much as its notes. Set down one unnecessary worry today so clarity stays sharp for what matters.',
      practiceVi: 'Gạch bỏ 1 việc chưa cấp thiết trong danh sách hôm nay để giảm áp lực.',
      practiceEn: 'Let go of one non-urgent task on today’s list without guilt.',
      blessingVi: 'Chúc bạn trí sáng, lòng trong và quyết định sáng suốt nhẹ nhàng.',
      blessingEn: 'Wishing you crisp clarity, clean boundaries, and effortless poise.',
    },
    {
      titleVi: 'Nghiêm cẩn mà hiền hòa',
      titleEn: 'Firmness With Kindness',
      messageVi:
        'Giữ kỷ luật với bản thân nhưng đừng khắt khe với trái tim mình. Một lời tha thứ nhỏ cho chính mình hôm nay sẽ mở đường cho ngày mai tốt đẹp hơn.',
      messageEn:
        'Honor your discipline without being harsh on your heart. A quiet moment of self-forgiveness today opens space for tomorrow.',
      practiceVi: 'Khi tự trách mình, đổi sang câu: “Hôm nay mình đã cố gắng hết sức có thể.”',
      practiceEn: 'Replace self-criticism with: “Today I did the best I could with what I knew.”',
      blessingVi: 'Mong bạn luôn vững nguyên tắc mà vẫn tràn đầy sự dịu dàng.',
      blessingEn: 'May you hold clear principles wrapped in steady kindness.',
    },
  ],
  'Thủy': [
    {
      titleVi: 'Nước lắng thì thấy bóng trăng',
      titleEn: 'Still Water Mirrors the Moon',
      messageVi:
        'Mặt nước gợn sóng không thể soi rõ vầng trăng; tâm trí mệt mỏi cũng khó đưa ra lựa chọn sáng. Hãy để lòng lắng lại trước khi quyết định lớn.',
      messageEn:
        'Rippled water cannot mirror the moon cleanly, nor can a weary mind decide clearly. Let your thoughts settle before choosing big paths.',
      practiceVi: 'Ngồi yên 2 phút không cầm điện thoại, chỉ nghe nhịp thở tự nhiên.',
      practiceEn: 'Sit still for 2 phone-free minutes and simply listen to your natural breath.',
      blessingVi: 'Chúc bạn tâm lắng trong veo, trực giác sáng và đường đi thuận hòa.',
      blessingEn: 'Wishing you tranquil awareness, clear intuition, and gentle flow.',
    },
    {
      titleVi: 'Lắng nghe là liều thuốc quý',
      titleEn: 'Listening as Quiet Medicine',
      messageVi:
        'Người sâu sắc thường nói ít nhưng hiểu nhiều. Hôm nay, thử lắng nghe người thân trọn vẹn thêm một chút — câu trả lời bạn cần đôi khi nằm ngay trong sự thấu hiểu đó.',
      messageEn:
        'Deep wisdom speaks gently and listens fully. Give someone you love an extra moment of undivided attention today.',
      practiceVi: 'Trong cuộc trò chuyện tới, nghe hết câu rồi mới nghĩ cách trả lời.',
      practiceEn: 'In your next conversation, listen completely before forming a reply.',
      blessingVi: 'Mong gia đạo bạn êm ấm, thấu hiểu và gắn bó bền lâu.',
      blessingEn: 'May understanding and quiet harmony flow through your home today.',
    },
  ],
};

function simpleDateSeed(dateIso: string): number {
  let hash = 0;
  for (let i = 0; i < dateIso.length; i++) {
    hash = (hash * 31 + dateIso.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function computeDailyWisdomCard(
  dateIso: string,
  element: FiveElement,
  dayNumber: number
): DailyWisdomCard {
  const deck = WISDOM_DECK[element] ?? WISDOM_DECK['Thổ'];
  const idx = (simpleDateSeed(dateIso) + Math.max(0, dayNumber)) % deck.length;
  const item = deck[idx];
  return {
    id: `wisdom-${dateIso}-${element}-${idx}`,
    dateIso,
    element,
    ...item,
  };
}

export function buildWisdomShareText(
  card: DailyWisdomCard,
  dayPillarCanChi: string,
  lang: Language
): string {
  if (lang === 'vi') {
    return [
      `✦ Thiên Mệnh AI · Thông điệp Tỉnh thức (${card.dateIso})`,
      `${dayPillarCanChi} · Hành ${card.element}`,
      '',
      `“${card.titleVi}”`,
      card.messageVi,
      '',
      `Thực hành 1 phút: ${card.practiceVi}`,
      card.blessingVi,
      '',
      '— Thiên Mệnh AI · https://thienmenhai.vercel.app',
    ].join('\n');
  }
  return [
    `✦ Thiên Mệnh AI · Daily Mindfulness Card (${card.dateIso})`,
    `${dayPillarCanChi} · ${ELEMENT_EN[card.element]} Element`,
    '',
    `“${card.titleEn}”`,
    card.messageEn,
    '',
    `1-minute practice: ${card.practiceEn}`,
    card.blessingEn,
    '',
    '— Thiên Mệnh AI · https://thienmenhai.vercel.app',
  ].join('\n');
}

export function buildWisdomSpeechText(
  card: DailyWisdomCard,
  dayPillarCanChi: string,
  lang: Language
): string {
  if (lang === 'vi') {
    return `Thông điệp tỉnh thức hôm nay, ngày ${dayPillarCanChi}, hành ${card.element}. ${card.titleVi}. ${card.messageVi} Gợi ý thực hành một phút: ${card.practiceVi} ${card.blessingVi}`;
  }
  return `Today's mindfulness message for ${dayPillarCanChi}, ${ELEMENT_EN[card.element]} element. ${card.titleEn}. ${card.messageEn} One-minute practice: ${card.practiceEn} ${card.blessingEn}`;
}
