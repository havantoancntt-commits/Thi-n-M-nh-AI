/**
 * Deterministic Cross-System Synastry & Compatibility Engine.
 * Compares two real birth profiles across:
 *   1. Bát Tự Five Elements (Ngũ Hành complementarity)
 *   2. Western Astrology Sun/Moon Element Harmony
 *   3. Pythagorean Numerology Life Path Resonance
 *
 * Strictly SYMBOLIC for healthy communication & self-reflection.
 * Never labels people negatively or makes deterministic destiny claims.
 */

import type { BirthProfile } from '../types';
import { calculateBatTu } from './battu';
import { calculateNatalChart } from './astrology';
import { calculateNumerology } from './numerology';
import type { FiveElement } from './calendar';

export type SynastryLens = 'partner' | 'cofounder' | 'team';

export interface SynastryDimension {
  id: 'eastern' | 'western' | 'numerology';
  labelVi: string;
  labelEn: string;
  score: number; // 40..96
  summaryVi: string;
  summaryEn: string;
  pairLabel: string;
}

export interface SynastryReport {
  epistemicClass: 'SYMBOLIC';
  lens: SynastryLens;
  personAName: string;
  personBName: string;
  personADayMaster: string;
  personBDayMaster: string;
  personASun: string;
  personBSun: string;
  personALifePath: number;
  personBLifePath: number;
  compositeScore: number; // 45..95
  archetypeVi: string;
  archetypeEn: string;
  dimensions: [SynastryDimension, SynastryDimension, SynastryDimension];
  strengthsVi: string[];
  strengthsEn: string[];
  frictionPointsVi: string[];
  frictionPointsEn: string[];
  playbookVi: string[];
  playbookEn: string[];
  computedAt: string;
}

const ELEMENT_ORDER: FiveElement[] = ['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy'];
const ELEMENT_EN: Record<FiveElement, string> = {
  Mộc: 'Wood',
  Hỏa: 'Fire',
  Thổ: 'Earth',
  Kim: 'Metal',
  Thủy: 'Water',
};

const LENS_WEIGHTS: Record<SynastryLens, { eastern: number; western: number; numerology: number }> = {
  partner: { eastern: 0.38, western: 0.37, numerology: 0.25 },
  cofounder: { eastern: 0.35, western: 0.25, numerology: 0.4 },
  team: { eastern: 0.3, western: 0.3, numerology: 0.4 },
};

function easternSynergy(elA: FiveElement, elB: FiveElement, lens: SynastryLens) {
  const ai = ELEMENT_ORDER.indexOf(elA);
  const bi = ELEMENT_ORDER.indexOf(elB);
  const diff = (bi - ai + 5) % 5;

  if (diff === 1 || diff === 4) {
    return {
      score: 90,
      vi: `${elA} ↔ ${elB} tạo vòng tương sinh tự nhiên — một bên khơi nguồn, một bên khuếch đại.`,
      en: `${ELEMENT_EN[elA]} ↔ ${ELEMENT_EN[elB]} forms a nurturing cycle where each reinforces the other.`,
    };
  }
  if (diff === 0) {
    const score = lens === 'partner' ? 76 : 82;
    return {
      score,
      vi: `Cùng hành ${elA} nên dễ đồng cảm nhanh; cần chủ động phân vai để tránh trùng lặp điểm mù.`,
      en: `Shared ${ELEMENT_EN[elA]} element builds fast empathy; clear role splits avoid blind spots.`,
    };
  }
  return {
    score: lens === 'cofounder' ? 74 : 68,
    vi: `${elA} ↔ ${elB} tạo thế đối trọng bổ sung — giúp kiểm chứng góc nhìn nhưng cần đối thoại bình tĩnh.`,
    en: `${ELEMENT_EN[elA]} ↔ ${ELEMENT_EN[elB]} offers productive tension that sharpens decisions when communicated calmly.`,
  };
}

function westernElementHarmony(
  elA: 'Fire' | 'Earth' | 'Air' | 'Water',
  elB: 'Fire' | 'Earth' | 'Air' | 'Water'
): number {
  if (elA === elB) return 86;
  const pair = new Set([elA, elB]);
  if ((pair.has('Fire') && pair.has('Air')) || (pair.has('Earth') && pair.has('Water'))) {
    return 89;
  }
  if ((pair.has('Fire') && pair.has('Earth')) || (pair.has('Air') && pair.has('Water'))) {
    return 68;
  }
  return 62;
}

function reduceBase9(n: number): number {
  let v = n;
  while (v > 9) {
    v = String(v)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return v || 1;
}

function numerologyResonance(lpA: number, lpB: number, lens: SynastryLens) {
  const a = reduceBase9(lpA);
  const b = reduceBase9(lpB);

  const naturalPairs = new Set(['1-5', '1-3', '2-6', '2-8', '3-5', '4-8', '6-9', '7-9']);
  const key = a <= b ? `${a}-${b}` : `${b}-${a}`;

  if (a === b) {
    return {
      score: 82,
      vi: `Cùng nhịp Đường đời gốc ${a}: dễ thống nhất giá trị cốt lõi và tốc độ ra quyết định.`,
      en: `Shared base Life Path ${a}: natural alignment on core values and tempo.`,
    };
  }
  if (naturalPairs.has(key)) {
    return {
      score: 90,
      vi: `Cặp số ${lpA} & ${lpB} cộng hưởng bổ trợ — cân bằng tốt giữa ý tưởng và tính thực thi.`,
      en: `Numbers ${lpA} & ${lpB} complement each other well between vision and execution.`,
    };
  }
  if (lens === 'cofounder' && ((a === 1 && b === 4) || (a === 4 && b === 1) || (a === 3 && b === 8) || (a === 8 && b === 3))) {
    return {
      score: 86,
      vi: `Cặp số ${lpA} & ${lpB} rất phù hợp mô hình đồng sáng lập (một người dẫn hướng, một người giữ kỷ luật).`,
      en: `Numbers ${lpA} & ${lpB} pair well for co-founding — vision meets operational rigor.`,
    };
  }
  const dist = Math.abs(a - b);
  const score = dist <= 2 ? 78 : dist <= 4 ? 71 : 65;
  return {
    score,
    vi: `Đường đời ${lpA} & ${lpB} mang phong cách sống khác biệt; minh bạch kỳ vọng từ sớm là chìa khóa.`,
    en: `Life Paths ${lpA} & ${lpB} bring distinct rhythms; explicit expectations unlock synergy.`,
  };
}

function chooseArchetype(score: number, lens: SynastryLens): { vi: string; en: string } {
  if (lens === 'cofounder') {
    if (score >= 84) return { vi: 'Bộ đôi Kiến tạo Đồng bộ', en: 'Synchronized Builders' };
    if (score >= 74) return { vi: 'Đối tác Bổ khuyết Chiến lược', en: 'Strategic Complements' };
    return { vi: 'Liên minh Phản biện Tăng trưởng', en: 'Constructive Challengers' };
  }
  if (lens === 'team') {
    if (score >= 84) return { vi: 'Cộng hưởng Tần số Cao', en: 'High-Trust Resonance' };
    if (score >= 74) return { vi: 'Phối hợp Cân bằng', en: 'Balanced Collaborators' };
    return { vi: 'Đa góc nhìn Sáng tạo', en: 'Diverse Perspectives' };
  }
  if (score >= 84) return { vi: 'Tương sinh Hòa điệu', en: 'Harmonic Alignment' };
  if (score >= 74) return { vi: 'Đồng hành Bổ trợ', en: 'Complementary Companions' };
  return { vi: 'Đối trọng Trưởng thành', en: 'Growth-Oriented Counterparts' };
}

export function computeSynastry(
  personA: BirthProfile,
  personB: BirthProfile,
  lens: SynastryLens = 'partner'
): SynastryReport {
  const batA = calculateBatTu(personA);
  const batB = calculateBatTu(personB);
  const natA = calculateNatalChart(personA);
  const natB = calculateNatalChart(personB);
  const numA = calculateNumerology(personA);
  const numB = calculateNumerology(personB);

  const east = easternSynergy(batA.dayMaster.element, batB.dayMaster.element, lens);

  const sunScore = westernElementHarmony(natA.sunSign.element, natB.sunSign.element);
  const moonScore = westernElementHarmony(natA.moonSign.element, natB.moonSign.element);
  const westScore = Math.round(sunScore * 0.55 + moonScore * 0.45);
  const westSummaryVi = `Mặt Trời ${natA.sunSign.elementVi}–${natB.sunSign.elementVi} (${sunScore}%) · Mặt Trăng ${natA.moonSign.elementVi}–${natB.moonSign.elementVi} (${moonScore}%).`;
  const westSummaryEn = `Sun ${natA.sunSign.element}–${natB.sunSign.element} (${sunScore}%) · Moon ${natA.moonSign.element}–${natB.moonSign.element} (${moonScore}%).`;

  const num = numerologyResonance(numA.lifePath, numB.lifePath, lens);

  const w = LENS_WEIGHTS[lens];
  const compositeScore = Math.max(
    45,
    Math.min(95, Math.round(east.score * w.eastern + westScore * w.western + num.score * w.numerology))
  );
  const arch = chooseArchetype(compositeScore, lens);

  const strengthsVi: string[] = [];
  const strengthsEn: string[] = [];
  const frictionPointsVi: string[] = [];
  const frictionPointsEn: string[] = [];

  if (east.score >= 82) {
    strengthsVi.push(`Ngũ hành Nhật chủ (${batA.dayMaster.element} & ${batB.dayMaster.element}) dễ tương trợ nhau khi áp lực tăng.`);
    strengthsEn.push(`Day Master elements (${ELEMENT_EN[batA.dayMaster.element]} & ${ELEMENT_EN[batB.dayMaster.element]}) reinforce each other under pressure.`);
  } else {
    frictionPointsVi.push(`Nhịp phản ứng khác nhau giữa hành ${batA.dayMaster.element} và ${batB.dayMaster.element} dễ gây hiểu nhầm khi thiếu bối cảnh.`);
    frictionPointsEn.push(`Different reaction speeds between ${ELEMENT_EN[batA.dayMaster.element]} and ${ELEMENT_EN[batB.dayMaster.element]} need explicit context.`);
  }

  if (westScore >= 82) {
    strengthsVi.push(`Nguyên tố Chiêm tinh (${natA.sunSign.symbol} ${natA.sunSign.nameVi} & ${natB.sunSign.symbol} ${natB.sunSign.nameVi}) giúp trò chuyện tự nhiên và dễ bắt nhịp.`);
    strengthsEn.push(`Astrological elements (${natA.sunSign.symbol} ${natA.sunSign.nameEn} & ${natB.sunSign.symbol} ${natB.sunSign.nameEn}) support effortless dialogue.`);
  } else {
    frictionPointsVi.push(`Cách diễn đạt cảm xúc (Mặt Trăng ${natA.moonSign.nameVi} vs ${natB.moonSign.nameVi}) có thể lệch nhịp khi mệt mỏi.`);
    frictionPointsEn.push(`Emotional expression (Moon ${natA.moonSign.nameEn} vs ${natB.moonSign.nameEn}) may diverge when stressed.`);
  }

  if (num.score >= 82) {
    strengthsVi.push(`Đường đời ${numA.lifePath} & ${numB.lifePath} dễ chia sẻ tầm nhìn dài hạn và nguyên tắc làm việc.`);
    strengthsEn.push(`Life Paths ${numA.lifePath} & ${numB.lifePath} align smoothly on long-term direction.`);
  } else {
    frictionPointsVi.push(`Ưu tiên cá nhân của số ${numA.lifePath} và số ${numB.lifePath} có thể khác nhau nếu không chốt rõ mục tiêu chung.`);
    frictionPointsEn.push(`Personal priorities for #${numA.lifePath} and #${numB.lifePath} benefit from explicit shared milestones.`);
  }

  if (strengthsVi.length === 0) {
    strengthsVi.push('Sự khác biệt rõ nét tạo cơ hội học hỏi góc nhìn mà một người đơn lẻ khó nhìn thấy.');
    strengthsEn.push('Clear differences create complementary blind-spot coverage.');
  }
  if (frictionPointsVi.length === 0) {
    frictionPointsVi.push('Vì dễ đồng thuận nhanh, hãy chủ động giữ một người đóng vai trò phản biện để tránh thiên kiến nhóm.');
    frictionPointsEn.push('High natural agreement can hide blind spots — assign a devil’s advocate on major choices.');
  }

  const playbookVi =
    lens === 'cofounder'
      ? [
          'Viết rõ phạm vi quyền quyết định cuối cùng cho từng mảng (Sản phẩm / Tăng trưởng / Vận hành).',
          'Thiết lập lịch đồng bộ 30 phút mỗi tuần: 10 phút số liệu, 10 phút vướng mắc, 10 phút cam kết.',
          'Đưa các mốc tài chính và điều khoản thoái lui vào thỏa thuận bằng văn bản ngay từ sớm.',
        ]
      : lens === 'team'
      ? [
          'Xác nhận lại định nghĩa "hoàn thành" (Definition of Done) bằng văn bản trước khi bắt tay làm.',
          'Ưu tiên phản hồi dựa trên hành vi và kết quả cụ thể thay vì đánh giá tính cách.',
          'Duy trì không gian an toàn để cả hai nêu rủi ro sớm mà không ngại mất lòng.',
        ]
      : [
          'Dành thời gian nói rõ kỳ vọng về không gian cá nhân, tài chính và kế hoạch 6 tháng tới.',
          'Khi xảy ra bất đồng, áp dụng quy tắc tạm dừng 15 phút trước khi quay lại lắng nghe nhau.',
          'Đánh giá độ bền vững dựa trên sự nhất quán giữa lời nói và hành động hàng ngày.',
        ];

  const playbookEn =
    lens === 'cofounder'
      ? [
          'Document explicit decision ownership across Product, Growth, and Operations.',
          'Run a weekly 30-minute sync: 10m metrics, 10m blockers, 10m commitments.',
          'Lock vesting, capital, and exit agreements in writing early.',
        ]
      : lens === 'team'
      ? [
          'Confirm a written Definition of Done before executing shared tasks.',
          'Keep feedback tied to observable behaviors and deliverables.',
          'Protect psychological safety so risks surface early.',
        ]
      : [
          'Articulate expectations around personal space, finances, and 6-month plans.',
          'Use a 15-minute cooldown rule during heated disagreements before re-engaging.',
          'Measure long-term compatibility by consistency between words and actions.',
        ];

  return {
    epistemicClass: 'SYMBOLIC',
    lens,
    personAName: personA.fullName || 'A',
    personBName: personB.fullName || 'B',
    personADayMaster: `${batA.dayMaster.stemName} (${batA.dayMaster.element})`,
    personBDayMaster: `${batB.dayMaster.stemName} (${batB.dayMaster.element})`,
    personASun: `${natA.sunSign.symbol} ${natA.sunSign.nameVi}`,
    personBSun: `${natB.sunSign.symbol} ${natB.sunSign.nameVi}`,
    personALifePath: numA.lifePath,
    personBLifePath: numB.lifePath,
    compositeScore,
    archetypeVi: arch.vi,
    archetypeEn: arch.en,
    dimensions: [
      {
        id: 'eastern',
        labelVi: 'Bát Tự Ngũ Hành',
        labelEn: 'Four Pillars Elements',
        score: east.score,
        summaryVi: east.vi,
        summaryEn: east.en,
        pairLabel: `${batA.dayMaster.element} ↔ ${batB.dayMaster.element}`,
      },
      {
        id: 'western',
        labelVi: 'Chiêm tinh Mặt Trời & Trăng',
        labelEn: 'Sun & Moon Harmony',
        score: westScore,
        summaryVi: westSummaryVi,
        summaryEn: westSummaryEn,
        pairLabel: `${natA.sunSign.symbol} ↔ ${natB.sunSign.symbol}`,
      },
      {
        id: 'numerology',
        labelVi: 'Thần số Đường đời',
        labelEn: 'Life Path Resonance',
        score: num.score,
        summaryVi: num.vi,
        summaryEn: num.en,
        pairLabel: `#${numA.lifePath} ↔ #${numB.lifePath}`,
      },
    ],
    strengthsVi,
    strengthsEn,
    frictionPointsVi,
    frictionPointsEn,
    playbookVi,
    playbookEn,
    computedAt: new Date().toISOString(),
  };
}
