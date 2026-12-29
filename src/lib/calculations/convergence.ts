/**
 * Exclusive Competitive Moat: Omni Destiny Fusion (ODF) 5-System Convergence Engine.
 * Deterministically cross-validates independent traditions:
 *   1. Bát Tự (Four Pillars / Solar Terms)
 *   2. Tử Vi Đẩu Số (Nam Phái 12-Palace / 14 Main Stars / Tứ Hóa)
 *   3. Western Tropical Astrology (Sun / Moon / ASC / Elements / Modalities)
 *   4. Pythagorean Numerology (Life Path / Expression / Arrows)
 *   5. Big Five Personality (Optional Empirical Layer)
 *
 * Strictly transparent & honest: computes symbolic convergence (how closely independent
 * traditions highlight the same trait axis), NEVER claims scientific certainty or fake accuracy %.
 */

import type { BigFiveScores } from '../types';
import type { BatTuChart } from './battu';
import type { TuViChart } from './tuvi';
import type { NatalChart } from './astrology';
import type { NumerologyReport } from './numerology';

export type ConvergenceAxisId =
  | 'strategy'
  | 'execution'
  | 'empathy'
  | 'discipline'
  | 'innovation';

export interface ConvergenceAxis {
  id: ConvergenceAxisId;
  labelVi: string;
  labelEn: string;
  score: number; // 0..100 composite signal
  agreementCount: number; // how many active systems signal >= 58 on this axis
  activeSystems: number; // 4 or 5 depending on Big Five
  drivers: { system: string; signal: string; value: number }[];
}

export interface ConvergenceInsight {
  epistemicClass: 'SYMBOLIC';
  activeSystemCount: number;
  convergenceIndex: number; // 0..100 cross-tradition agreement score
  archetypeTitleVi: string;
  archetypeTitleEn: string;
  archetypeSubtitleVi: string;
  elementResonance: {
    easternDominant: string;
    westernDominant: string;
    harmonyLabelVi: string;
    noteVi: string;
  };
  axes: ConvergenceAxis[];
  strengthsVi: string[];
  tensionsVi: string[];
  methodologyNoteVi: string;
}

function clamp(v: number): number {
  return Math.round(Math.max(12, Math.min(98, v)));
}

function dominantKey<T extends string>(obj: Record<T, number>): T {
  const entries = Object.entries(obj) as [T, number][];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

const WEST_EL_VI: Record<string, string> = {
  Fire: 'Hỏa (Fire)',
  Earth: 'Thổ (Earth)',
  Air: 'Khí (Air)',
  Water: 'Thủy (Water)',
};

function evaluateElementHarmony(east: string, west: string): { label: string; note: string } {
  if (
    (east === 'Hỏa' && west === 'Fire') ||
    (east === 'Thổ' && west === 'Earth') ||
    (east === 'Thủy' && west === 'Water') ||
    (east === 'Mộc' && west === 'Air')
  ) {
    return {
      label: 'Đồng cộng hưởng cao',
      note: `Ngũ hành nổi trội Bát Tự (${east}) và nguyên tố Chiêm tinh (${WEST_EL_VI[west] ?? west}) cùng nhấn mạnh một khuynh hướng năng lượng rõ nét.`,
    };
  }
  if (
    (east === 'Mộc' && west === 'Water') ||
    (east === 'Hỏa' && west === 'Air') ||
    (east === 'Kim' && west === 'Earth') ||
    (east === 'Thủy' && west === 'Air')
  ) {
    return {
      label: 'Tương sinh bổ trợ',
      note: `Năng lượng Đông (${east}) và Tây (${WEST_EL_VI[west] ?? west}) nâng đỡ lẫn nhau, giúp duy trì độ linh hoạt và cân bằng.`,
    };
  }
  return {
    label: 'Đa cực tạo chiều sâu',
    note: `Hai hệ quy chiếu nhấn mạnh hai cực khác nhau (${east} ↔ ${WEST_EL_VI[west] ?? west}) — gợi ý khả năng thích ứng đa bối cảnh nếu biết điều phối nhịp độ.`,
  };
}

export function computeCrossSystemConvergence(params: {
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive?: BigFiveScores | null;
}): ConvergenceInsight {
  const { batTu, tuVi, natal, numerology, bigFive } = params;
  const activeSystems = bigFive ? 5 : 4;

  // 1) Normalize Bát Tự element ratios (0..100 scale)
  const btTotal = Object.values(batTu.elementDistribution).reduce((a, b) => a + b, 0) || 1;
  const btPct = (el: keyof BatTuChart['elementDistribution']) =>
    (batTu.elementDistribution[el] / btTotal) * 100;
  const eastDominant = dominantKey(batTu.elementDistribution);

  // 2) Normalize Western Element & Modality ratios
  const westTotal = Object.values(natal.elementBalance).reduce((a, b) => a + b, 0) || 1;
  const wPct = (el: keyof NatalChart['elementBalance']) =>
    (natal.elementBalance[el] / westTotal) * 100;
  const westDominant = dominantKey(natal.elementBalance);
  const modTotal = Object.values(natal.modalityBalance).reduce((a, b) => a + b, 0) || 1;
  const mPct = (m: keyof NatalChart['modalityBalance']) =>
    (natal.modalityBalance[m] / modTotal) * 100;

  // 3) Inspect Tử Vi Mệnh Palace main stars for symbolic weights
  const menhPalace = tuVi.palaces.find((p) => p.isMenh);
  const menhStars = new Set((menhPalace?.stars ?? []).map((s) => s.name));
  const hasAny = (list: string[]) => list.some((s) => menhStars.has(s));

  const tvStrategy = hasAny(['Thiên Cơ', 'Tử Vi', 'Cự Môn', 'Thiên Lương', 'Văn Xương']) ? 78 : 52;
  const tvExecution = hasAny(['Thất Sát', 'Phá Quân', 'Vũ Khúc', 'Thái Dương', 'Liêm Trinh']) ? 80 : 50;
  const tvEmpathy = hasAny(['Thái Âm', 'Thiên Đồng', 'Thiên Tướng', 'Đào Hoa', 'Hồng Loan']) ? 78 : 50;
  const tvDiscipline = hasAny(['Thiên Phủ', 'Vũ Khúc', 'Tử Vi', 'Lộc Tồn', 'Đà La']) ? 79 : 52;
  const tvInnovation = hasAny(['Phá Quân', 'Tham Lang', 'Thiên Cơ', 'Thiên Mã', 'Địa Không']) ? 80 : 48;

  // 4) Numerology axis signals
  const lpBase = numerology.lifePath === 11 ? 7 : numerology.lifePath === 22 ? 8 : numerology.lifePath === 33 ? 6 : numerology.lifePath;
  const numStrategy = [1, 7, 8, 22].includes(numerology.lifePath) ? 76 : [3, 4, 9].includes(lpBase) ? 62 : 48;
  const numExecution = [1, 4, 8, 22].includes(numerology.lifePath) ? 80 : [5, 7].includes(lpBase) ? 58 : 48;
  const numEmpathy = [2, 6, 9, 11, 33].includes(numerology.lifePath) ? 80 : [3].includes(lpBase) ? 64 : 46;
  const numDiscipline = [4, 8, 22].includes(numerology.lifePath) ? 82 : [1, 6, 7].includes(lpBase) ? 60 : 46;
  const numInnovation = [3, 5, 11, 1].includes(numerology.lifePath) ? 80 : [7, 9].includes(lpBase) ? 62 : 46;

  // Build 5 cross-system axes
  const buildAxis = (
    id: ConvergenceAxisId,
    labelVi: string,
    labelEn: string,
    drivers: { system: string; signal: string; value: number }[]
  ): ConvergenceAxis => {
    const score = clamp(drivers.reduce((a, d) => a + d.value, 0) / drivers.length);
    const agreementCount = drivers.filter((d) => d.value >= 58).length;
    return { id, labelVi, labelEn, score, agreementCount, activeSystems, drivers };
  };

  const stratDrivers = [
    { system: 'Bát Tự', signal: `Thủy ${btPct('Thủy').toFixed(0)}% · Kim ${btPct('Kim').toFixed(0)}%`, value: clamp(32 + (btPct('Thủy') + btPct('Kim')) * 1.1) },
    { system: 'Tử Vi', signal: menhStars.size ? `Cung Mệnh (${tuVi.menhBranchName})` : 'Vô chính diệu', value: tvStrategy },
    { system: 'Chiêm tinh', signal: `Khí ${wPct('Air').toFixed(0)}% · Nước ${wPct('Water').toFixed(0)}%`, value: clamp(30 + wPct('Air') * 1.3 + wPct('Water') * 0.4) },
    { system: 'Thần số', signal: `Chủ đạo ${numerology.lifePath}`, value: numStrategy },
  ];
  const execDrivers = [
    { system: 'Bát Tự', signal: `Hỏa ${btPct('Hỏa').toFixed(0)}% · Nhật chủ ${batTu.dayMaster.strengthEstimate}`, value: clamp(28 + btPct('Hỏa') * 1.1 + batTu.dayMaster.strengthScore * 0.42) },
    { system: 'Tử Vi', signal: `Chủ mệnh ${tuVi.chuMenhStar}`, value: tvExecution },
    { system: 'Chiêm tinh', signal: `Lửa ${wPct('Fire').toFixed(0)}% · Tiên phong ${mPct('Cardinal').toFixed(0)}%`, value: clamp(28 + wPct('Fire') * 0.9 + mPct('Cardinal') * 0.85) },
    { system: 'Thần số', signal: `Biểu đạt ${numerology.expressionNumber || numerology.lifePath}`, value: numExecution },
  ];
  const empDrivers = [
    { system: 'Bát Tự', signal: `Thủy ${btPct('Thủy').toFixed(0)}% · Mộc ${btPct('Mộc').toFixed(0)}%`, value: clamp(30 + (btPct('Thủy') + btPct('Mộc')) * 0.95) },
    { system: 'Tử Vi', signal: `Cung Mệnh (${tuVi.cucName})`, value: tvEmpathy },
    { system: 'Chiêm tinh', signal: `Nước ${wPct('Water').toFixed(0)}% · Trăng ${natal.moonSign.nameVi}`, value: clamp(30 + wPct('Water') * 1.35) },
    { system: 'Thần số', signal: `Linh hồn ${numerology.soulUrgeNumber || numerology.lifePath}`, value: numEmpathy },
  ];
  const discDrivers = [
    { system: 'Bát Tự', signal: `Thổ ${btPct('Thổ').toFixed(0)}% · Kim ${btPct('Kim').toFixed(0)}%`, value: clamp(30 + (btPct('Thổ') + btPct('Kim')) * 0.95) },
    { system: 'Tử Vi', signal: `Cục ${tuVi.cucName}`, value: tvDiscipline },
    { system: 'Chiêm tinh', signal: `Đất ${wPct('Earth').toFixed(0)}% · Kiên định ${mPct('Fixed').toFixed(0)}%`, value: clamp(28 + wPct('Earth') * 1.0 + mPct('Fixed') * 0.8) },
    { system: 'Thần số', signal: `Trưởng thành ${numerology.maturityNumber}`, value: numDiscipline },
  ];
  const innoDrivers = [
    { system: 'Bát Tự', signal: `Mộc ${btPct('Mộc').toFixed(0)}% · Hỏa ${btPct('Hỏa').toFixed(0)}%`, value: clamp(28 + (btPct('Mộc') + btPct('Hỏa')) * 1.0) },
    { system: 'Tử Vi', signal: `Tứ Hóa (${tuVi.tuHoa[0]?.star ?? '—'})`, value: tvInnovation },
    { system: 'Chiêm tinh', signal: `Khí ${wPct('Air').toFixed(0)}% · Linh hoạt ${mPct('Mutable').toFixed(0)}%`, value: clamp(28 + wPct('Air') * 0.9 + mPct('Mutable') * 0.85) },
    { system: 'Thần số', signal: `Ngày sinh ${numerology.birthdayNumber}`, value: numInnovation },
  ];

  if (bigFive) {
    stratDrivers.push({ system: 'Big Five', signal: `Cởi mở ${bigFive.openness}`, value: clamp(bigFive.openness) });
    execDrivers.push({ system: 'Big Five', signal: `Hướng ngoại ${bigFive.extraversion}`, value: clamp((bigFive.extraversion + bigFive.conscientiousness) / 2) });
    empDrivers.push({ system: 'Big Five', signal: `Hòa đồng ${bigFive.agreeableness}`, value: clamp(bigFive.agreeableness) });
    discDrivers.push({ system: 'Big Five', signal: `Tận tâm ${bigFive.conscientiousness}`, value: clamp(bigFive.conscientiousness) });
    innoDrivers.push({ system: 'Big Five', signal: `Cởi mở ${bigFive.openness}`, value: clamp(bigFive.openness) });
  }

  const axes: ConvergenceAxis[] = [
    buildAxis('strategy', 'Tư duy & Chiến lược', 'Strategic Depth', stratDrivers),
    buildAxis('execution', 'Hành động & Quyết đoán', 'Execution Drive', execDrivers),
    buildAxis('empathy', 'Cảm xúc & Đồng cảm', 'Empathy & Intuition', empDrivers),
    buildAxis('discipline', 'Kỷ luật & Nền tảng', 'Discipline & Structure', discDrivers),
    buildAxis('innovation', 'Sáng tạo & Đổi mới', 'Innovation & Agility', innoDrivers),
  ];

  const sorted = [...axes].sort((a, b) => b.score - a.score);
  const topAxis = sorted[0];
  const lowAxis = sorted[sorted.length - 1];

  const totalAgreement = axes.reduce((sum, ax) => sum + ax.agreementCount, 0);
  const maxAgreement = axes.length * activeSystems;
  const convergenceIndex = Math.round((totalAgreement / maxAgreement) * 100);

  const ARCHETYPE_BY_AXIS: Record<ConvergenceAxisId, { vi: string; en: string; sub: string }> = {
    strategy: {
      vi: 'Nhà Kiến Trúc Chiến Lược',
      en: 'Strategic Architect',
      sub: 'Hội tụ rõ nhất ở năng lực nhìn bức tranh toàn cảnh, phân tích hệ thống và đặt câu hỏi sắc bén.',
    },
    execution: {
      vi: 'Người Tiên Phong Thực Thi',
      en: 'Decisive Catalyst',
      sub: 'Năng lượng nổi bật ở khả năng khởi phát nhanh, chịu áp lực và biến ý tưởng thành hành động.',
    },
    empathy: {
      vi: 'Người Kết Nối Thấu Cảm',
      en: 'Intuitive Connector',
      sub: 'Điểm mạnh nằm ở cảm nhận bối cảnh tinh tế, xây dựng niềm tin và giữ hòa khí tập thể.',
    },
    discipline: {
      vi: 'Người Xây Dựng Nền Tảng',
      en: 'Resilient Builder',
      sub: 'Các hệ quy chiếu đồng thuận ở tính bền bỉ, kỷ luật quy trình và tư duy tích lũy dài hạn.',
    },
    innovation: {
      vi: 'Nhà Đổi Mới Linh Hoạt',
      en: 'Adaptive Innovator',
      sub: 'Thế mạnh nổi trội ở óc sáng tạo, thích ứng nhanh với thay đổi và mở ra lối đi mới.',
    },
  };

  const arch = ARCHETYPE_BY_AXIS[topAxis.id];
  const elemHarm = evaluateElementHarmony(eastDominant, westDominant);

  const strengthsVi = sorted.slice(0, 3).map(
    (ax) => `${ax.labelVi} (${ax.score}/100 · ${ax.agreementCount}/${ax.activeSystems} hệ đồng thuận)`
  );
  const tensionsVi = [
    `Điểm cần cân bằng: ${lowAxis.labelVi} (${lowAxis.score}/100) — nên thiết kế thói quen bù đắp chủ động thay vì gồng ép.`,
    elemHarm.note,
  ];

  return {
    epistemicClass: 'SYMBOLIC',
    activeSystemCount: activeSystems,
    convergenceIndex,
    archetypeTitleVi: arch.vi,
    archetypeTitleEn: arch.en,
    archetypeSubtitleVi: arch.sub,
    elementResonance: {
      easternDominant: eastDominant,
      westernDominant: WEST_EL_VI[westDominant] ?? westDominant,
      harmonyLabelVi: elemHarm.label,
      noteVi: elemHarm.note,
    },
    axes,
    strengthsVi,
    tensionsVi,
    methodologyNoteVi: `Điểm Hội Tụ phản ánh mức độ đồng nhất giữa ${activeSystems} hệ quy chiếu độc lập (Bát Tự, Tử Vi, Chiêm tinh phương Tây, Thần số học${bigFive ? ', Big Five' : ''}). Đây là công cụ tự chiêm nghiệm đa góc nhìn (SYMBOLIC), không phải xác suất dự báo sự kiện.`,
  };
}
