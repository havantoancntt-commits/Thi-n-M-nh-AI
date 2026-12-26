/**
 * Deterministic Big Five (mini-15) Scoring, Validation & Insight Engine.
 * Strictly classified as HYPOTHESIS (self-reported screening, not clinical diagnosis).
 */

import type { BigFiveScores } from '../types';

export type BigFiveTraitKey = keyof Omit<BigFiveScores, 'completedAt' | 'itemCount'>;

export interface BigFiveItem {
  id: number;
  key: BigFiveTraitKey;
  textVi: string;
  textEn: string;
  reverse?: boolean;
}

export const BIG_FIVE_ITEMS: BigFiveItem[] = [
  {
    id: 1,
    key: 'openness',
    textVi: 'Tôi thích khám phá ý tưởng mới và đặt câu hỏi "vì sao".',
    textEn: 'I enjoy exploring novel ideas and asking why.',
  },
  {
    id: 2,
    key: 'openness',
    textVi: 'Tôi thường bị thu hút bởi nghệ thuật, triết học hoặc mô hình trừu tượng.',
    textEn: 'I appreciate art, philosophy, or abstract models.',
  },
  {
    id: 3,
    key: 'openness',
    textVi: 'Tôi sẵn sàng thử nghiệm cách làm việc khác với thói quen cũ.',
    textEn: 'I am willing to experiment beyond familiar routines.',
  },
  {
    id: 4,
    key: 'conscientiousness',
    textVi: 'Tôi lập kế hoạch trước và giữ đúng cam kết thời hạn.',
    textEn: 'I plan ahead and reliably meet deadlines.',
  },
  {
    id: 5,
    key: 'conscientiousness',
    textVi: 'Tôi chú ý đến chi tiết khi hoàn thiện công việc quan trọng.',
    textEn: 'I pay attention to detail on important tasks.',
  },
  {
    id: 6,
    key: 'conscientiousness',
    textVi: 'Tôi duy trì thói quen làm việc ngay cả khi không còn hứng thú.',
    textEn: 'I maintain discipline even when motivation fades.',
  },
  {
    id: 7,
    key: 'extraversion',
    textVi: 'Tôi cảm thấy có năng lượng khi trao đổi trong nhóm đông người.',
    textEn: 'I feel energized in group conversations.',
  },
  {
    id: 8,
    key: 'extraversion',
    textVi: 'Tôi thường chủ động bắt chuyện với người mới.',
    textEn: 'I comfortably initiate conversations with new people.',
  },
  {
    id: 9,
    key: 'extraversion',
    textVi: 'Tôi thích chia sẻ suy nghĩ ra bên ngoài để làm rõ vấn đề.',
    textEn: 'I like thinking out loud with others.',
  },
  {
    id: 10,
    key: 'agreeableness',
    textVi: 'Tôi cố gắng hiểu góc nhìn của người khác trước khi phản biện.',
    textEn: 'I seek to understand others before debating.',
  },
  {
    id: 11,
    key: 'agreeableness',
    textVi: 'Tôi ưu tiên hợp tác công bằng hơn là cạnh tranh gay gắt.',
    textEn: 'I value fair cooperation over harsh competition.',
  },
  {
    id: 12,
    key: 'agreeableness',
    textVi: 'Người xung quanh thường tin cậy sự lắng nghe của tôi.',
    textEn: 'People often rely on my empathy and listening.',
  },
  {
    id: 13,
    key: 'neuroticism',
    textVi: 'Tôi dễ lo lắng kéo dài khi có việc ngoài dự kiến.',
    textEn: 'I worry for long periods when plans shift.',
  },
  {
    id: 14,
    key: 'neuroticism',
    textVi: 'Tâm trạng của tôi thay đổi nhanh trước lời phê bình.',
    textEn: 'My mood reacts sharply to criticism.',
  },
  {
    id: 15,
    key: 'neuroticism',
    textVi: 'Tôi khó buông bỏ căng thẳng cuối ngày.',
    textEn: 'I find it difficult to unwind after stress.',
  },
];

export type TraitLevel = 'high' | 'balanced' | 'low';

export interface TraitMeta {
  key: BigFiveTraitKey;
  code: string;
  labelVi: string;
  labelEn: string;
  barColor: string;
}

export const BIG_FIVE_TRAIT_META: TraitMeta[] = [
  { key: 'openness', code: 'O', labelVi: 'Cởi mở trải nghiệm', labelEn: 'Openness', barColor: '#E5C76B' },
  { key: 'conscientiousness', code: 'C', labelVi: 'Tận tâm & Kỷ luật', labelEn: 'Conscientiousness', barColor: '#7DD3FC' },
  { key: 'extraversion', code: 'E', labelVi: 'Hướng ngoại', labelEn: 'Extraversion', barColor: '#A78BFA' },
  { key: 'agreeableness', code: 'A', labelVi: 'Dễ chịu & Hợp tác', labelEn: 'Agreeableness', barColor: '#6EE7B7' },
  { key: 'neuroticism', code: 'N', labelVi: 'Nhạy cảm cảm xúc', labelEn: 'Neuroticism', barColor: '#FDBA74' },
];

export function getTraitLevel(score: number): TraitLevel {
  if (score >= 68) return 'high';
  if (score <= 34) return 'low';
  return 'balanced';
}

export function getTraitInsight(
  key: BigFiveTraitKey,
  score: number
): { level: TraitLevel; levelVi: string; levelEn: string; noteVi: string; noteEn: string } {
  const level = getTraitLevel(score);
  const levelVi = level === 'high' ? 'Cao' : level === 'low' ? 'Thấp' : 'Cân bằng';
  const levelEn = level === 'high' ? 'High' : level === 'low' ? 'Low' : 'Balanced';

  const map: Record<BigFiveTraitKey, Record<TraitLevel, { vi: string; en: string }>> = {
    openness: {
      high: {
        vi: 'Giàu trí tưởng tượng và tò mò học hỏi; nên chọn 1–2 ý tưởng lõi để tránh phân tán.',
        en: 'Curiosity-driven and creative; anchor on 1–2 core bets to avoid scattering.',
      },
      balanced: {
        vi: 'Cân bằng giữa đổi mới và tính thực tiễn khi giải quyết bài toán mới.',
        en: 'Balances experimentation with practical grounding.',
      },
      low: {
        vi: 'Ưu tiên quy trình rõ ràng, thực dụng và kết quả đã kiểm chứng.',
        en: 'Prefers proven playbooks, clarity, and concrete outcomes.',
      },
    },
    conscientiousness: {
      high: {
        vi: 'Kỷ luật, đáng tin cậy và giữ cam kết tốt; lưu ý tránh quá cầu toàn.',
        en: 'Reliable and disciplined; watch for perfectionism slowing delivery.',
      },
      balanced: {
        vi: 'Giữ được nhịp kế hoạch mà vẫn linh hoạt khi bối cảnh thay đổi.',
        en: 'Blends planning with healthy adaptability.',
      },
      low: {
        vi: 'Thích ứng nhanh và phóng khoáng; nên dùng checklist ngắn cho việc quan trọng.',
        en: 'Spontaneous and flexible; short checklists keep critical milestones safe.',
      },
    },
    extraversion: {
      high: {
        vi: 'Lấy năng lượng từ tương tác và dễ khuấy động nhóm; dành thêm khoảng lặng để suy ngẫm sâu.',
        en: 'Energized by collaboration; protect quiet blocks for deep reflection.',
      },
      balanced: {
        vi: 'Linh hoạt chuyển đổi giữa làm việc độc lập và giao tiếp đội nhóm.',
        en: 'Shifts smoothly between solo focus and social energy.',
      },
      low: {
        vi: 'Tái tạo năng lượng khi ở một mình; tỏa sáng khi chuẩn bị kỹ trước cuộc họp.',
        en: 'Recharges in solitude; excels with thoughtful preparation before meetings.',
      },
    },
    agreeableness: {
      high: {
        vi: 'Thấu cảm và dễ xây dựng lòng tin; luyện tập nói "không" rõ ràng để giữ ranh giới.',
        en: 'Empathetic and trust-building; practice firm boundaries when needed.',
      },
      balanced: {
        vi: 'Cân bằng giữa lắng nghe người khác và bảo vệ quan điểm cá nhân.',
        en: 'Balances cooperation with healthy assertiveness.',
      },
      low: {
        vi: 'Thẳng thắn, phản biện sắc bén; thêm bước công nhận góc nhìn để đối thoại êm hơn.',
        en: 'Direct and analytical; brief acknowledgement softens tough feedback.',
      },
    },
    neuroticism: {
      high: {
        vi: 'Nhạy bén với rủi ro và áp lực; ưu tiên thói quen ngủ đủ, viết nhật ký và tạm dừng 15 phút trước quyết định lớn.',
        en: 'Attuned to risk and stress; protect sleep, journaling, and cooldown pauses.',
      },
      balanced: {
        vi: 'Phản ứng cảm xúc tự nhiên và phục hồi tương đối ổn định sau va chạm.',
        en: 'Natural emotional range with steady recovery after setbacks.',
      },
      low: {
        vi: 'Bình tĩnh trước biến động; lưu ý lắng nghe tín hiệu mệt mỏi âm ỉ của cơ thể.',
        en: 'Calm under pressure; stay attentive to subtle fatigue or others’ stress.',
      },
    },
  };

  return {
    level,
    levelVi,
    levelEn,
    noteVi: map[key][level].vi,
    noteEn: map[key][level].en,
  };
}

export interface ScoreBigFiveResult {
  scores: BigFiveScores;
  isStraightLined: boolean;
  dominantKey: BigFiveTraitKey;
}

export function getUnansweredIndices(answers: (number | null)[]): number[] {
  const missing: number[] = [];
  for (let i = 0; i < BIG_FIVE_ITEMS.length; i += 1) {
    const v = answers[i];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 5) {
      missing.push(i);
    }
  }
  return missing;
}

export function scoreBigFiveAnswers(
  answers: (number | null)[],
  completedAt: string = new Date().toISOString()
): ScoreBigFiveResult {
  const missing = getUnansweredIndices(answers);
  if (missing.length > 0) {
    throw new Error(`UNANSWERED_ITEMS:${missing.join(',')}`);
  }

  const valid = answers as number[];
  const isStraightLined = valid.every((v) => v === valid[0]);

  const buckets: Record<BigFiveTraitKey, number[]> = {
    openness: [],
    conscientiousness: [],
    extraversion: [],
    agreeableness: [],
    neuroticism: [],
  };

  BIG_FIVE_ITEMS.forEach((item, idx) => {
    const raw = valid[idx];
    const adjusted = item.reverse ? 6 - raw : raw;
    const score0to100 = ((adjusted - 1) / 4) * 100;
    buckets[item.key].push(score0to100);
  });

  const avg = (arr: number[]) =>
    Math.max(0, Math.min(100, Math.round(arr.reduce((a, b) => a + b, 0) / arr.length)));

  const scores: BigFiveScores = {
    openness: avg(buckets.openness),
    conscientiousness: avg(buckets.conscientiousness),
    extraversion: avg(buckets.extraversion),
    agreeableness: avg(buckets.agreeableness),
    neuroticism: avg(buckets.neuroticism),
    completedAt,
    itemCount: BIG_FIVE_ITEMS.length,
  };

  let dominantKey: BigFiveTraitKey = 'openness';
  let bestVal = -1;
  for (const meta of BIG_FIVE_TRAIT_META) {
    if (scores[meta.key] > bestVal) {
      bestVal = scores[meta.key];
      dominantKey = meta.key;
    }
  }

  return { scores, isStraightLined, dominantKey };
}

export function isFlatUniformBigFive(scores: BigFiveScores): boolean {
  const vals = [
    scores.openness,
    scores.conscientiousness,
    scores.extraversion,
    scores.agreeableness,
    scores.neuroticism,
  ];
  return vals.every((v) => v === vals[0]);
}
