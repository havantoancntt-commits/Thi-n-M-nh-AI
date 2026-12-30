/**
 * Living Personal Codex (Hiến Pháp Cá Nhân Sống) Engine.
 * Synthesizes Eastern (Bát Tự, Tử Vi), Western (Tropical Natal), Numerology,
 * Big Five Psychology, Behavior Profile, and REAL verified Ledger calibration
 * into a versioned 5-Law Personal Strategic Constitution.
 *
 * Strictly zero fabricated scores: version tier & completeness reflect real inputs.
 * Epistemic transparency: each law explicitly tags its evidentiary layer.
 */

import type { BatTuChart } from './battu';
import type { TuViChart } from './tuvi';
import type { NatalChart } from './astrology';
import type { NumerologyReport } from './numerology';
import { computeCalibrationPassport } from '../forecast/calibration';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  EpistemicClass,
  Language,
  PredictionRecord,
  ScreenId,
} from '../types';

export interface CodexLaw {
  roman: 'I' | 'II' | 'III' | 'IV' | 'V';
  titleVi: string;
  titleEn: string;
  eyebrowVi: string;
  eyebrowEn: string;
  epistemic: EpistemicClass;
  principleVi: string;
  principleEn: string;
  evidenceVi: string[];
  evidenceEn: string[];
  directiveVi: string;
  directiveEn: string;
}

export interface CodexMilestone {
  id: 'birth' | 'psychology' | 'behavior' | 'verified-1' | 'verified-5' | 'verified-20';
  versionLabel: string;
  unlocked: boolean;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  targetScreen: ScreenId;
  actionLabelVi: string;
  actionLabelEn: string;
}

export interface PersonalCodexReport {
  version: string;
  editionVi: string;
  editionEn: string;
  ownerName: string;
  generatedAt: string;
  completedLayers: number;
  totalLayers: number;
  verifiedCount: number;
  brierScore: number | null;
  calibrationBias: number | null;
  laws: CodexLaw[];
  milestones: CodexMilestone[];
  missingLinks: { labelVi: string; labelEn: string; screen: ScreenId }[];
}

function getDominantWesternElement(natal: NatalChart): {
  dominant: 'Fire' | 'Earth' | 'Air' | 'Water';
  vi: string;
  en: string;
  weakestVi: string;
  weakestEn: string;
} {
  const counts: Record<'Fire' | 'Earth' | 'Air' | 'Water', number> = {
    Fire: 0,
    Earth: 0,
    Air: 0,
    Water: 0,
  };
  for (const p of natal.planets.slice(0, 7)) {
    counts[p.sign.element] += 1;
  }
  const labels: Record<'Fire' | 'Earth' | 'Air' | 'Water', { vi: string; en: string }> = {
    Fire: { vi: 'Hỏa (chủ động, nhiệt lực)', en: 'Fire (drive, initiative)' },
    Earth: { vi: 'Thổ (thực tế, bền vững)', en: 'Earth (groundedness, structure)' },
    Air: { vi: 'Khí (ý tưởng, kết nối)', en: 'Air (ideas, synthesis)' },
    Water: { vi: 'Thủy (chiều sâu, cảm nhận)', en: 'Water (depth, perception)' },
  };
  const sorted = (Object.keys(counts) as ('Fire' | 'Earth' | 'Air' | 'Water')[]).sort(
    (a, b) => counts[b] - counts[a]
  );
  const top = sorted[0];
  const bot = sorted[sorted.length - 1];
  return {
    dominant: top,
    vi: labels[top].vi,
    en: labels[top].en,
    weakestVi: labels[bot].vi,
    weakestEn: labels[bot].en,
  };
}

function getWeakestBatTuElement(batTu: BatTuChart): string {
  const entries = Object.entries(batTu.elementDistribution) as [string, number][];
  entries.sort((a, b) => a[1] - b[1]);
  return entries[0]?.[0] ?? 'Thủy';
}

function getMenhMainStars(tuVi: TuViChart): string[] {
  const menh = tuVi.palaces.find((p) => p.isMenh);
  if (!menh) return [];
  return menh.stars.filter((s) => s.group === 'Chính tinh').map((s) => s.name);
}

const BEHAVIOR_STYLE_VI: Record<BehaviorProfile['decisionStyle'], string> = {
  analytical: 'Phân tích dữ liệu',
  intuitive: 'Trực giác tổng thể',
  balanced: 'Cân bằng lý tính – cảm nhận',
  cautious: 'Thận trọng kiểm chứng',
};

const BEHAVIOR_STYLE_EN: Record<BehaviorProfile['decisionStyle'], string> = {
  analytical: 'Analytical',
  intuitive: 'Intuitive',
  balanced: 'Balanced',
  cautious: 'Cautious',
};

export function buildPersonalCodex(params: {
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
}): PersonalCodexReport {
  const { birth, batTu, tuVi, natal, numerology, bigFive, behavior, predictions } = params;
  const passport = computeCalibrationPassport(predictions);
  const verifiedCount = passport.summary.verifiedCount;

  const hasPsy = Boolean(bigFive);
  const hasBeh = Boolean(behavior);
  const hasV1 = verifiedCount >= 1;
  const hasV5 = verifiedCount >= 5;
  const hasV20 = verifiedCount >= 20;

  // Deterministic version strictly bound to real inputs & ledger outcomes
  let version = 'v1.0';
  let editionVi = 'Ấn bản Nền tảng (Lá số đa hệ thống)';
  let editionEn = 'Foundation Edition (Multi-System Chart)';
  if (hasV20) {
    version = 'v3.0';
    editionVi = 'Ấn bản Chuẩn mực (Đã hiệu chuẩn sâu ≥20 mẫu)';
    editionEn = 'Sovereign Edition (Deeply Calibrated ≥20 verified)';
  } else if (hasV5) {
    version = 'v2.0';
    editionVi = 'Ấn bản Sống (Đã kiểm chứng ≥5 dự báo thực tế)';
    editionEn = 'Living Edition (Verified ≥5 real outcomes)';
  } else if (hasV1 || (hasPsy && hasBeh)) {
    version = hasV1 ? 'v1.2' : 'v1.1';
    editionVi = hasV1
      ? 'Ấn bản Thực chứng (Đang tích lũy kiểm chứng)'
      : 'Ấn bản Hợp nhất (Đã đồng bộ Tâm lý & Hành vi)';
    editionEn = hasV1
      ? 'Empirical Edition (Accumulating verification)'
      : 'Unified Edition (Psychology & Behavior synced)';
  }

  const completedLayers =
    1 + (hasPsy ? 1 : 0) + (hasBeh ? 1 : 0) + (hasV1 ? 1 : 0);

  const westEl = getDominantWesternElement(natal);
  const weakEl = getWeakestBatTuElement(batTu);
  const menhStars = getMenhMainStars(tuVi);
  const favorableText = batTu.dayMaster.favorableElements.join(', ');
  const cautionText = batTu.dayMaster.cautionElements.join(', ');
  const menhStarsText =
    menhStars.length > 0 ? menhStars.join(' · ') : 'Vô chính diệu (linh hoạt theo hoàn cảnh)';
  const clashInteractions = batTu.interactions.filter((i) => i.nature === 'Cần lưu ý');

  // Law I: Core Energy Rhythm
  const law1: CodexLaw = {
    roman: 'I',
    titleVi: 'Nhịp Năng Lượng Gốc',
    titleEn: 'Core Operating Rhythm',
    eyebrowVi: 'Bản chất vận hành · Hợp nhất Đông – Tây',
    eyebrowEn: 'Operating baseline · East–West fusion',
    epistemic: 'SYMBOLIC',
    principleVi:
      batTu.dayMaster.strengthEstimate === 'Vượng'
        ? `Cốt lõi của bạn mang lực đẩy chủ động (${batTu.dayMaster.stemName} ${batTu.dayMaster.element} · Vượng). Bạn đạt hiệu suất cao nhất khi tự đặt tiêu chuẩn đầu ra rõ ràng thay vì chạy theo kỳ vọng mờ nhạt bên ngoài.`
        : batTu.dayMaster.strengthEstimate === 'Nhược'
        ? `Cốt lõi của bạn vận hành bền vững qua nhịp cộng hưởng (${batTu.dayMaster.stemName} ${batTu.dayMaster.element} · Nhược). Điểm mạnh thật sự nằm ở chọn đúng môi trường, đồng minh và tiết chế việc gồng gánh đơn độc.`
        : `Cốt lõi của bạn giữ thế cân bằng linh hoạt (${batTu.dayMaster.stemName} ${batTu.dayMaster.element} · Cân bằng). Bạn chuyển trạng thái nhanh giữa tấn công và phòng thủ khi giữ được kỷ luật nhịp sinh hoạt.`,
    principleEn:
      batTu.dayMaster.strengthEstimate === 'Vượng'
        ? `Your core operates on self-directed thrust (${batTu.dayMaster.stemName} ${batTu.dayMaster.element} · Strong). Output peaks when you own clear standards rather than drifting under external noise.`
        : batTu.dayMaster.strengthEstimate === 'Nhược'
        ? `Your core thrives on resonance and leverage (${batTu.dayMaster.stemName} ${batTu.dayMaster.element} · Delicate). Sustainable mastery comes from choosing the right environment and alliances rather than solo overload.`
        : `Your core holds adaptable equilibrium (${batTu.dayMaster.stemName} ${batTu.dayMaster.element} · Balanced). You shift cleanly between offense and defense when daily routines stay structured.`,
    evidenceVi: [
      `Bát Tự: Nhật chủ ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}), hành bổ trợ ${favorableText}.`,
      `Tử Vi: Cung Mệnh tại ${tuVi.menhBranchName} (${tuVi.cucName}), chính tinh ${menhStarsText}.`,
      `Chiêm tinh: Mặt Trời ${natal.sunSign.nameVi} · Cung Mọc ${natal.ascendant.sign.nameVi} · Nổi trội nguyên tố ${westEl.vi}.`,
      `Thần số học: Đường đời ${numerology.lifePath} · Năm cá nhân ${numerology.personalYear}.`,
    ],
    evidenceEn: [
      `Four Pillars: Day Master ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}), support elements ${favorableText}.`,
      `Tu Vi: Self Palace at ${tuVi.menhBranchName} (${tuVi.cucName}), main stars ${menhStarsText}.`,
      `Astrology: Sun ${natal.sunSign.nameEn} · ASC ${natal.ascendant.sign.nameEn} · Dominant ${westEl.en}.`,
      `Numerology: Life Path ${numerology.lifePath} · Personal Year ${numerology.personalYear}.`,
    ],
    directiveVi: `Gom 80% sức sáng tạo vào khung giờ sung sức nhất trong ngày; chủ động nạp môi trường mang tính ${favorableText} khi cần khôi phục độ sắc bén.`,
    directiveEn: `Concentrate 80% of deep creative work in your peak energy window; deliberately seek environments echoing ${favorableText} when resetting focus.`,
  };

  // Law II: 3 Cognitive Traps (real Big Five + Calibration Bias + Symbolic cautions)
  const trapVi: string[] = [];
  const trapEn: string[] = [];

  if (passport.biasStatus === 'overconfident' && passport.bias !== null) {
    const pts = Math.abs(passport.bias * 100).toFixed(1);
    trapVi.push(
      `Thiên kiến tự tin quá mức (+${pts}%): Sổ cái xác minh cho thấy xác suất bạn gán thường cao hơn thực tế. Luôn trừ hao 10–15 điểm % trước cam kết lớn.`
    );
    trapEn.push(
      `Overconfidence bias (+${pts}%): Your verified ledger shows assigned probabilities exceed real hit rates. Trim 10–15 pts before major commitments.`
    );
  } else if (passport.biasStatus === 'underconfident' && passport.bias !== null) {
    const pts = Math.abs(passport.bias * 100).toFixed(1);
    trapVi.push(
      `Do dự quá mức (−${pts}%): Thực tế khả quan hơn mức tự tin bạn ước lượng — cẩn thận bỏ lỡ cửa sổ hành động đẹp.`
    );
    trapEn.push(
      `Underconfidence drag (−${pts}%): Observed reality outperforms your estimates — watch for hesitation costing clean windows.`
    );
  }

  if (bigFive) {
    if (bigFive.openness >= 68 && bigFive.conscientiousness < 55) {
      trapVi.push(
        `Mở rộng sớm khi chưa khóa quy trình: Điểm Sáng tạo cao (${bigFive.openness}) nhưng Kỷ luật vừa phải (${bigFive.conscientiousness}) dễ tạo nhiều dự án dang dở.`
      );
      trapEn.push(
        `Premature expansion: High Openness (${bigFive.openness}) paired with moderate Conscientiousness (${bigFive.conscientiousness}) breeds half-finished bets.`
      );
    }
    if (bigFive.neuroticism >= 62) {
      trapVi.push(
        `Phản ứng dây chuyền khi căng thẳng: Nhạy cảm cảm xúc (${bigFive.neuroticism}) dễ biến sai lệch ngắn hạn thành quyết định phòng thủ cực đoan.`
      );
      trapEn.push(
        `Stress amplification: Elevated Neuroticism (${bigFive.neuroticism}) can turn short-term noise into reactive retreats.`
      );
    }
    if (bigFive.agreeableness <= 40) {
      trapVi.push(
        `Thẳng thắn gây ma sát ngầm: Điểm Hòa nhã thấp (${bigFive.agreeableness}) dễ khiến đối tác rút lui dù lập luận của bạn hoàn toàn đúng.`
      );
      trapEn.push(
        `Friction from bluntness: Lower Agreeableness (${bigFive.agreeableness}) risks losing allies even when your logic is sound.`
      );
    }
    if (bigFive.conscientiousness >= 75) {
      trapVi.push(
        `Cầu toàn làm chậm điểm rơi: Kỷ luật rất cao (${bigFive.conscientiousness}) dễ kéo dài thời gian chuẩn bị quá mức khi thời điểm đã chín.`
      );
      trapEn.push(
        `Perfectionism lag: Very high Conscientiousness (${bigFive.conscientiousness}) can delay execution past optimal timing.`
      );
    }
  }

  if (trapVi.length < 3) {
    trapVi.push(
      `Điểm khuyết nguyên tố ${weakEl} & nhóm hành cần tiết chế (${cautionText}): Khi áp lực tăng, tránh ra quyết định ngay trong trạng thái bốc đồng hoặc mệt mỏi.`
    );
    trapEn.push(
      `Underrepresented element ${weakEl} & caution group (${cautionText}): Avoid high-stakes decisions while fatigued or reactive.`
    );
  }
  if (trapVi.length < 3 && clashInteractions.length > 0) {
    trapVi.push(
      `Cấu trúc xung đột nội tại (${clashInteractions[0].pair}): Dễ xuất hiện trạng thái muốn đi nhanh nhưng nền tảng chưa đồng bộ — bắt buộc tách giai đoạn thử nghiệm và mở rộng.`
    );
    trapEn.push(
      `Structural tension (${clashInteractions[0].pair}): Competing inner drives push for speed before alignment — separate pilot from scale.`
    );
  }
  if (trapVi.length < 3) {
    trapVi.push(
      `Bẫy thiếu kiểm chứng: Dễ tin vào cảm giác quen thuộc thay vì dữ liệu thực tế — mọi nhận định quan trọng cần kèm tiêu chí Đạt/Chưa đạt rõ ràng.`
    );
    trapEn.push(
      `Unverified intuition trap: Familiarity feels like truth — attach explicit Pass/Fail criteria to every consequential call.`
    );
  }

  const law2: CodexLaw = {
    roman: 'II',
    titleVi: 'Ba Bẫy Nhận Thức Cần Canh Giữ',
    titleEn: 'Three Cognitive Traps to Guard',
    eyebrowVi: hasV1 || hasPsy ? 'Đối chiếu tâm lý & hiệu chuẩn thực tế' : 'Cảnh báo quy ước biểu tượng',
    eyebrowEn: hasV1 || hasPsy ? 'Psychology & calibration cross-check' : 'Symbolic caution layer',
    epistemic: hasV1 ? 'PROBABILISTIC' : hasPsy ? 'HYPOTHESIS' : 'SYMBOLIC',
    principleVi:
      'Đẳng cấp chiến lược không nằm ở việc đoán trúng tương lai nhiều nhất, mà ở việc nhìn thấy trước điểm mù của chính mình trước khi nó biến thành chi phí không thể đảo ngược.',
    principleEn:
      'Strategic edge rarely comes from predicting the future — it comes from catching your own blind spot before it turns into irreversible cost.',
    evidenceVi: trapVi.slice(0, 3),
    evidenceEn: trapEn.slice(0, 3),
    directiveVi:
      'Áp dụng quy tắc 24 giờ cho mọi quyết định ảnh hưởng đến tiền bạc, danh dự hoặc cam kết dài hạn; luôn viết xuống 1 lý do khiến bản thân có thể sai.',
    directiveEn:
      'Enforce a 24-hour cooling window on irreversible financial, reputational, or relational commitments; write down one reason you might be wrong.',
  };

  // Law III: Selecting Allies & Environment
  const law3: CodexLaw = {
    roman: 'III',
    titleVi: 'Chuẩn Chọn Cộng Sự & Môi Trường',
    titleEn: 'Protocol for Allies & Environment',
    eyebrowVi: 'Bổ khuyết hệ thống · Ranh giới hợp tác',
    eyebrowEn: 'Systemic complement · Alliance boundaries',
    epistemic: hasBeh ? 'HYPOTHESIS' : 'SYMBOLIC',
    principleVi: `Không chọn cộng sự giống hệt mình. Đội hình mạnh nhất với bạn là người bù được phần thiếu (${weakEl} / ${westEl.weakestVi}) và dám nói sự thật khó nghe khi bạn đang hưng phấn.`,
    principleEn: `Do not mirror yourself when choosing allies. Your strongest counterweight brings what you lack (${weakEl} / ${westEl.weakestEn}) and speaks plain truth when momentum runs high.`,
    evidenceVi: [
      `Môi trường tương sinh theo Bát Tự: ưu tiên yếu tố ${favorableText}, hạn chế dồn quá nhiều áp lực mang tính ${cautionText}.`,
      `Chiêm tinh: bổ sung góc nhìn từ người có nền ${westEl.weakestVi} để cân bằng thế mạnh ${westEl.vi}.`,
      behavior
        ? `Ranh giới xã hội hiện tại: ${behavior.socialBoundaryStyle === 'open' ? 'Cởi mở' : behavior.socialBoundaryStyle === 'selective' ? 'Chọn lọc' : 'Cấu trúc rõ ràng'} · Phong cách quyết định: ${BEHAVIOR_STYLE_VI[behavior.decisionStyle]}.`
        : 'Chưa khai báo Hồ sơ Hành vi — khuyên bạn bổ sung để tinh chỉnh ranh giới hợp tác.',
    ],
    evidenceEn: [
      `Supportive environment: prioritize ${favorableText} dynamics while moderating excess ${cautionText} pressure.`,
      `Astrology counterweight: partner with strong ${westEl.weakestEn} traits to balance your ${westEl.en}.`,
      behavior
        ? `Current boundary style: ${behavior.socialBoundaryStyle} · Decision style: ${BEHAVIOR_STYLE_EN[behavior.decisionStyle]}.`
        : 'Behavior Profile not set yet — complete it to sharpen partnership rules.',
    ],
    directiveVi:
      'Mọi thỏa thuận hợp tác phải rõ 3 dòng trước khi bắt đầu: quyền quyết định cuối, cách chia trách nhiệm khi kết quả xấu và điều kiện rút lui văn minh.',
    directiveEn:
      'Lock three clauses before any partnership starts: final decision owner, downside responsibility split, and clean exit terms.',
  };

  // Law IV: Adversity Protocol
  const resilienceNoteVi = behavior
    ? `Độ bền tâm lý tự đánh giá ${behavior.resilienceScore}/10 · Kỷ luật ${behavior.disciplineScore}/10.`
    : 'Chưa ghi nhận điểm Độ bền tâm lý — tạm áp dụng giao thức phục hồi tiêu chuẩn.';
  const resilienceNoteEn = behavior
    ? `Self-reported resilience ${behavior.resilienceScore}/10 · Discipline ${behavior.disciplineScore}/10.`
    : 'Resilience score pending — applying baseline recovery protocol.';

  const law4: CodexLaw = {
    roman: 'IV',
    titleVi: 'Giao Thức Khi Gặp Nghịch Cảnh',
    titleEn: 'Adversity & Recovery Protocol',
    eyebrowVi: 'Bảo toàn vốn tinh thần & tài nguyên',
    eyebrowEn: 'Preserving mental & strategic capital',
    epistemic: hasBeh ? 'HYPOTHESIS' : 'SYMBOLIC',
    principleVi:
      'Khi nhịp vận và thực tế đi ngược kỳ vọng, mục tiêu duy nhất không phải "gỡ lại ngay" mà là thu hẹp biên độ sai, giữ tỉnh táo và bảo toàn quyền lựa chọn cho chu kỳ kế tiếp.',
    principleEn:
      'When cycles and reality turn hostile, the sole objective is not to win it back immediately — it is to cap downside, preserve clarity, and keep optionality alive.',
    evidenceVi: [
      resilienceNoteVi,
      `Trục cân bằng khi mất nhịp: ưu tiên thói quen tái tạo gắn với hành ${favorableText} (giấc ngủ, vận động đều, giảm tiếng ồn thông tin).`,
      `Tử Vi: Cung Thân tại ${tuVi.thanBranchName} — hậu vận và năng lực hồi phục mạnh lên khi giữ vững kỷ luật nội tại.`,
    ],
    evidenceEn: [
      resilienceNoteEn,
      `Reset anchor: restore rhythm through structured habits aligned with ${favorableText} balance (sleep, movement, quiet focus).`,
      `Tu Vi: Body Palace at ${tuVi.thanBranchName} — long-term resilience strengthens when internal discipline stays steady.`,
    ],
    directiveVi:
      'Khi gặp biến cố bất ngờ: (1) Tạm dừng cam kết mới trong 72 giờ, (2) Liệt kê phần còn kiểm soát được hôm nay, (3) Cắt 1 khoản tiêu hao năng lượng lớn nhất.',
    directiveEn:
      'Upon major setbacks: (1) Freeze new commitments for 72 hours, (2) List what remains inside your control today, (3) Cut your single biggest energy leak.',
  };

  // Law V: Asymmetric Edge
  const law5: CodexLaw = {
    roman: 'V',
    titleVi: 'Lợi Thế Bất Đối Xứng Độc Quyền',
    titleEn: 'Asymmetric Strategic Edge',
    eyebrowVi: 'Điểm hội tụ tạo khác biệt dài hạn',
    eyebrowEn: 'Convergence zone of lasting leverage',
    epistemic: hasV1 ? 'PROBABILISTIC' : 'SYMBOLIC',
    principleVi: `Lợi thế hiếm có nhất của ${birth.fullName || 'bạn'} xuất hiện tại giao điểm của: chiều sâu ${batTu.dayMaster.element} (${batTu.dayMaster.stemName}), sắc thái ${tuVi.chuMenhStar}, năng lượng ${natal.sunSign.nameVi}–${natal.ascendant.sign.nameVi} và năng lực lặp lại kỷ luật từ Đường đời ${numerology.lifePath}.`,
    principleEn: `Your rarest edge sits where ${batTu.dayMaster.element} depth (${batTu.dayMaster.stemName}), ${tuVi.chuMenhStar} character, ${natal.sunSign.nameEn}–${natal.ascendant.sign.nameEn} framing, and Life Path ${numerology.lifePath} execution converge.`,
    evidenceVi: [
      `Đóng góp dài hạn: ưu tiên xây dựng tài sản tri thức, uy tín nghề nghiệp hoặc hệ thống có thể cộng dồn theo thời gian thay vì đánh cược ngắn hạn.`,
      `Kiểm chứng cá nhân: ${verifiedCount > 0 ? `Đã xác minh ${verifiedCount} dự báo (Brier Score: ${passport.summary.brierScore !== null ? passport.summary.brierScore.toFixed(3) : '—'}).` : 'Chưa có dự báo đã xác minh trong Sổ cái — mỗi mẫu hoàn tất sẽ tự nâng cấp phiên bản Hiến pháp.'}`,
      `Năm cá nhân ${numerology.personalYear}: tập trung làm sắc bén 1 mũi nhọn duy nhất đủ tạo dấu ấn không thể nhầm lẫn.`,
    ],
    evidenceEn: [
      `Compounding path: build durable knowledge, reputation, and repeatable systems rather than chasing short-term luck.`,
      `Empirical feedback: ${verifiedCount > 0 ? `${verifiedCount} verified forecasts (Brier Score: ${passport.summary.brierScore !== null ? passport.summary.brierScore.toFixed(3) : '—'}).` : 'No verified outcomes yet — each resolved forecast upgrades this Codex.'}`,
      `Personal Year ${numerology.personalYear}: sharpen one signature spearhead rather than scattering effort.`,
    ],
    directiveVi:
      'Định kỳ mỗi quý đọc lại 5 điều luật này và hỏi đúng 1 câu: "Trong 90 ngày qua, hành động nào của tôi đang đi đúng — và hành động nào đang tự phản bội chính Hiến pháp của mình?"',
    directiveEn:
      'Review these five laws once per quarter with one question: "In the past 90 days, which habit honored this Codex — and which quietly betrayed it?"',
  };

  const milestones: CodexMilestone[] = [
    {
      id: 'birth',
      versionLabel: 'v1.0',
      unlocked: true,
      titleVi: 'Khởi tạo Nền tảng Lá số',
      titleEn: 'Chart Foundation Initialized',
      descVi: 'Đã đồng bộ Bát Tự, Tử Vi, Chiêm tinh Nhiệt đới & Thần số học.',
      descEn: 'Synced Four Pillars, Tu Vi, Tropical Astrology & Numerology.',
      targetScreen: 'birth-input',
      actionLabelVi: 'Chỉnh sửa',
      actionLabelEn: 'Edit',
    },
    {
      id: 'psychology',
      versionLabel: 'v1.1',
      unlocked: hasPsy,
      titleVi: 'Tích hợp Tâm lý học Big Five',
      titleEn: 'Big Five Psychology Synced',
      descVi: 'Mở khóa chẩn đoán thiên kiến hành vi dựa trên trắc nghiệm đảo chiều điểm.',
      descEn: 'Unlocks behavioral blind-spot analysis from reverse-scored OCEAN traits.',
      targetScreen: 'psychology',
      actionLabelVi: 'Làm bài test',
      actionLabelEn: 'Take Test',
    },
    {
      id: 'behavior',
      versionLabel: 'v1.1+',
      unlocked: hasBeh,
      titleVi: 'Tích hợp Hồ sơ Hành vi',
      titleEn: 'Behavior Profile Synced',
      descVi: 'Tinh chỉnh giao thức chọn cộng sự & phục hồi khi gặp nghịch cảnh.',
      descEn: 'Sharpens alliance protocols and adversity recovery rules.',
      targetScreen: 'psychology',
      actionLabelVi: 'Cập nhật',
      actionLabelEn: 'Update',
    },
    {
      id: 'verified-1',
      versionLabel: 'v1.2',
      unlocked: hasV1,
      titleVi: 'Xác minh Thực tế Đầu tiên',
      titleEn: 'First Verified Outcome',
      descVi: 'Đã khóa và đối chiếu ít nhất 1 dự báo thực tế trong Sổ cái SHA-256.',
      descEn: 'Locked and verified at least 1 real forecast inside the SHA-256 Ledger.',
      targetScreen: hasV1 ? 'ledger' : 'forecast',
      actionLabelVi: hasV1 ? 'Xem Sổ cái' : 'Khóa dự báo',
      actionLabelEn: hasV1 ? 'Open Ledger' : 'Lock Forecast',
    },
    {
      id: 'verified-5',
      versionLabel: 'v2.0',
      unlocked: hasV5,
      titleVi: 'Hiến pháp Sống (≥5 mẫu kiểm chứng)',
      titleEn: 'Living Edition (≥5 Verified)',
      descVi: 'Đủ độ sâu để hiệu chỉnh thiên kiến tự tin/thận trọng theo dữ liệu cá nhân thật.',
      descEn: 'Sufficient sample to calibrate overconfidence/underconfidence empirically.',
      targetScreen: 'calibration',
      actionLabelVi: 'Hiệu chuẩn',
      actionLabelEn: 'Calibration',
    },
    {
      id: 'verified-20',
      versionLabel: 'v3.0',
      unlocked: hasV20,
      titleVi: 'Ấn bản Chuẩn mực (≥20 mẫu kiểm chứng)',
      titleEn: 'Sovereign Edition (≥20 Verified)',
      descVi: 'Cấp độ kỷ luật trí tuệ hiếm có — lịch sử phán đoán đã được minh chứng dài hạn.',
      descEn: 'Rare long-term empirical proof of calibrated personal judgment.',
      targetScreen: 'calibration',
      actionLabelVi: 'Xem Hộ chiếu',
      actionLabelEn: 'View Passport',
    },
  ];

  const missingLinks: { labelVi: string; labelEn: string; screen: ScreenId }[] = [];
  if (!hasPsy) {
    missingLinks.push({
      labelVi: 'Bổ sung Tâm lý Big Five để sắc bén hóa Luật II',
      labelEn: 'Add Big Five traits to sharpen Law II',
      screen: 'psychology',
    });
  }
  if (!hasBeh) {
    missingLinks.push({
      labelVi: 'Cập nhật Hồ sơ Hành vi để cá nhân hóa Luật III & IV',
      labelEn: 'Add Behavior Profile for Laws III & IV',
      screen: 'psychology',
    });
  }
  if (!hasV1) {
    missingLinks.push({
      labelVi: 'Khóa & xác minh dự báo đầu tiên để nâng cấp lên v1.2',
      labelEn: 'Lock & verify your first forecast to reach v1.2',
      screen: 'forecast',
    });
  }

  return {
    version,
    editionVi,
    editionEn,
    ownerName: birth.fullName || 'Ẩn danh',
    generatedAt: new Date().toISOString(),
    completedLayers,
    totalLayers: 4,
    verifiedCount,
    brierScore: passport.summary.brierScore,
    calibrationBias: passport.bias,
    laws: [law1, law2, law3, law4, law5],
    milestones,
    missingLinks,
  };
}

export function formatCodexMarkdown(report: PersonalCodexReport, lang: Language): string {
  const isVi = lang === 'vi';
  const lines: string[] = [
    `# ${isVi ? 'HIẾN PHÁP CÁ NHÂN SỐNG' : 'LIVING PERSONAL CODEX'} · ${report.version}`,
    `**${isVi ? 'Chủ sở hữu' : 'Owner'}:** ${report.ownerName}`,
    `**${isVi ? 'Ấn bản' : 'Edition'}:** ${isVi ? report.editionVi : report.editionEn}`,
    `**${isVi ? 'Ngày xuất' : 'Generated'}:** ${report.generatedAt.slice(0, 10)}`,
    `**${isVi ? 'Mẫu xác minh thực tế' : 'Verified Forecasts'}:** ${report.verifiedCount}${report.brierScore !== null ? ` (Brier ${report.brierScore.toFixed(3)})` : ''}`,
    '',
    '---',
    '',
  ];

  for (const law of report.laws) {
    lines.push(
      `## ${law.roman}. ${isVi ? law.titleVi : law.titleEn} [${law.epistemic}]`,
      `> ${isVi ? law.principleVi : law.principleEn}`,
      '',
      ...(isVi ? law.evidenceVi : law.evidenceEn).map((e) => `- ${e}`),
      '',
      `**${isVi ? 'Chỉ dẫn thực thi' : 'Directive'}:** ${isVi ? law.directiveVi : law.directiveEn}`,
      ''
    );
  }

  lines.push(
    '---',
    isVi
      ? '*Lưu ý: Tài liệu mang tính tự quán chiếu chiến lược và văn hóa (Nghị định 13/2023 & 147/2024), không thay thế tư vấn pháp lý, y tế hoặc tài chính chuyên nghiệp.*'
      : '*Note: Cultural and strategic self-reflection artifact; not legal, medical, or financial advice.*'
  );
  return lines.join('\n');
}
