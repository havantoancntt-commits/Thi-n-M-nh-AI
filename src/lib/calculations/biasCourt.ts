/**
 * Bias Court (Tòa Án Thiên Kiến) — Zero-Flattery Red-Team Council Engine.
 * Cross-examines a user's concrete plan/decision using:
 *  - Deterministic I Ching hexagram audit (conflict & moving lines)
 *  - Bát Tự structural tensions & caution elements (if birth data provided)
 *  - Big Five & Behavior blind spots (if completed)
 *  - REAL historical calibration bias from the user's SHA-256 Prediction Ledger
 *
 * Outputs exactly 3 sharp, non-sycophantic artifacts:
 *  1. Primary Failure Mode (#1 reason the plan could collapse)
 *  2. Mandatory Kill-Switch (measurable exit/stop rule)
 *  3. 48-Hour Risk-Lock Checklist (3 actionable steps)
 */

import { castIChingDeterministic, type IChingCastingResult } from './iching';
import type { BatTuChart } from './battu';
import { computeCalibrationPassport } from '../forecast/calibration';
import type {
  BehaviorProfile,
  BigFiveScores,
  PredictionCategory,
  PredictionRecord,
  ScenarioBlock,
} from '../types';

export type ExposureLevel = 'low' | 'medium' | 'high';

export interface BiasCourtInput {
  title: string;
  category: PredictionCategory;
  horizonDays: number;
  selfConfidencePct: number; // 20..95
  exposure: ExposureLevel;
  thesis: string; // why user believes this works
}

export interface BiasCourtCase {
  caseId: string;
  createdAt: string;
  input: BiasCourtInput;
  adjustedProbabilityPct: number; // 10..90
  confidencePenaltyPct: number;
  verdictLevel: 'proceed-guarded' | 'stress-test' | 'hold-rethink';
  verdictLabelVi: string;
  verdictLabelEn: string;
  hexagram: IChingCastingResult;
  primaryFailureModeVi: string;
  primaryFailureModeEn: string;
  killSwitchVi: string;
  killSwitchEn: string;
  riskLocks48hVi: string[];
  riskLocks48hEn: string[];
  crossExamNotes: {
    source: string;
    epistemic: 'VERIFIED' | 'PROBABILISTIC' | 'HYPOTHESIS' | 'SYMBOLIC';
    findingVi: string;
    findingEn: string;
  }[];
  assumptionsToAudit: string[];
  checkedLocks: number[]; // indices 0..2 toggled by user
  lockedPredictionId?: string;
}

export const BIAS_COURT_CATEGORIES: {
  id: PredictionCategory;
  vi: string;
  en: string;
}[] = [
  { id: 'career', vi: 'Sự nghiệp / Chuyển vai', en: 'Career / Role Shift' },
  { id: 'finance', vi: 'Tài chính / Đầu tư', en: 'Finance / Capital' },
  { id: 'project', vi: 'Dự án / Khởi nghiệp', en: 'Project / Venture' },
  { id: 'relationship', vi: 'Hợp tác / Mối quan hệ', en: 'Partnership / Relationship' },
  { id: 'learning', vi: 'Học tập / Chuyển hướng', en: 'Learning / Skill Bet' },
  { id: 'habit', vi: 'Kỷ luật / Thay đổi lối sống', en: 'Habit / System Change' },
];

export function computeBiasCourtStorageKey(userId: string | null): string {
  return `tm_bias_court_cases_v1_${userId || 'guest'}`;
}

export function loadBiasCourtCases(key: string): BiasCourtCase[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BiasCourtCase[]) : [];
  } catch {
    return [];
  }
}

export function saveBiasCourtCases(key: string, cases: BiasCourtCase[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(cases.slice(0, 30)));
  } catch {
    // ignore quota errors
  }
}

export function runBiasCourtTrial(params: {
  input: BiasCourtInput;
  batTu: BatTuChart | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
  nowIso?: string;
}): BiasCourtCase {
  const { input, batTu, bigFive, behavior, predictions, nowIso } = params;
  const now = nowIso ?? new Date().toISOString();
  const titleClean = input.title.trim();
  const seed = `${titleClean.toLowerCase()}|${input.category}|${now.slice(0, 7)}|${batTu?.dayMaster.stemName ?? 'none'}`;
  const hexagram = castIChingDeterministic(seed, titleClean);

  const crossExamNotes: BiasCourtCase['crossExamNotes'] = [];
  let penalty = 0;

  // 1. Real Ledger Calibration Confrontation
  const passport = computeCalibrationPassport(predictions);
  if (passport.biasStatus === 'overconfident' && passport.bias !== null) {
    const histPenalty = Math.min(18, Math.max(5, Math.round(passport.bias * 100)));
    penalty += histPenalty;
    crossExamNotes.push({
      source: 'Sổ cái SHA-256',
      epistemic: 'PROBABILISTIC',
      findingVi: `Lịch sử xác minh thật cho thấy bạn đang tự tin cao hơn thực tế +${(passport.bias * 100).toFixed(1)} điểm %. Tòa trừ trực tiếp −${histPenalty}% vào ước lượng ban đầu.`,
      findingEn: `Your verified ledger shows +${(passport.bias * 100).toFixed(1)} pts overconfidence bias. Applied a direct −${histPenalty}% haircut.`,
    });
  } else if (passport.biasStatus === 'underconfident' && passport.bias !== null) {
    crossExamNotes.push({
      source: 'Sổ cái SHA-256',
      epistemic: 'PROBABILISTIC',
      findingVi: `Dữ liệu xác minh cho thấy bạn thường thận trọng quá mức (${(passport.bias * 100).toFixed(1)} điểm %). Không tăng điểm mù quáng — hãy kiểm tra xem bạn đang sợ sai hay thiếu thông tin thật.`,
      findingEn: `Verified outcomes show slight underconfidence (${(passport.bias * 100).toFixed(1)} pts). Confirm whether hesitation stems from missing facts or fear of error.`,
    });
  } else {
    // Structural base-rate haircut when self-confidence is high with zero verified history
    if (input.selfConfidencePct >= 75) {
      const baseCut = input.exposure === 'high' ? 12 : 8;
      penalty += baseCut;
      crossExamNotes.push({
        source: 'Tỷ lệ nền (Base Rate)',
        epistemic: 'HYPOTHESIS',
        findingVi: `Chưa có đủ mẫu xác minh cá nhân trong Sổ cái, nhưng mức tự tin ${input.selfConfidencePct}% vượt ngưỡng an toàn cho kế hoạch chưa kiểm thử. Khấu trừ phòng thủ −${baseCut}%.`,
        findingEn: `Insufficient verified ledger history yet confidence (${input.selfConfidencePct}%) runs high for an untested bet. Applied −${baseCut}% base-rate haircut.`,
      });
    } else {
      crossExamNotes.push({
        source: 'Sổ cái SHA-256',
        epistemic: 'VERIFIED',
        findingVi:
          passport.summary.verifiedCount > 0
            ? `Đã kiểm tra ${passport.summary.verifiedCount} mẫu xác minh — chưa ghi nhận lệch chuẩn tự tin lớn.`
            : 'Chưa có mẫu xác minh trong Sổ cái — lưu ca phản biện này để tự kiểm chứng năng lực phán đoán.',
        findingEn:
          passport.summary.verifiedCount > 0
            ? `Checked ${passport.summary.verifiedCount} verified records — no severe calibration drift detected.`
            : 'No verified ledger outcomes yet — lock this case to start building real empirical proof.',
      });
    }
  }

  // 2. Exposure & Planning Fallacy
  if (input.exposure === 'high') {
    penalty += 8;
  } else if (input.exposure === 'medium') {
    penalty += 4;
  }
  if (!input.thesis.trim() || input.thesis.trim().length < 25) {
    penalty += 6;
    crossExamNotes.push({
      source: 'Kiểm tra giả định',
      epistemic: 'HYPOTHESIS',
      findingVi:
        'Lập luận ủng hộ quá ngắn — bạn đang quyết định dựa trên cảm hứng thay vì cơ chế nhân quả rõ ràng.',
      findingEn:
        'Supporting thesis is too thin — the call leans on impulse rather than explicit causal logic.',
    });
  }

  // 3. Big Five & Behavior Blind Spots
  let primaryPsyTrapVi = '';
  let primaryPsyTrapEn = '';
  if (bigFive) {
    if (bigFive.openness >= 65 && bigFive.conscientiousness < 55) {
      penalty += 5;
      primaryPsyTrapVi = `bẫy "phóng đại tầm nhìn khi chưa khóa quy trình" (Sáng tạo ${bigFive.openness} vs Kỷ luật ${bigFive.conscientiousness})`;
      primaryPsyTrapEn = `vision-before-systems bias (Openness ${bigFive.openness} vs Conscientiousness ${bigFive.conscientiousness})`;
      crossExamNotes.push({
        source: 'Tâm lý học Big Five',
        epistemic: 'HYPOTHESIS',
        findingVi: `Điểm Sáng tạo cao (${bigFive.openness}) dễ làm bạn đánh giá thấp ma sát vận hành hàng tuần (Kỷ luật ${bigFive.conscientiousness}).`,
        findingEn: `High Openness (${bigFive.openness}) can mask weekly execution friction (Conscientiousness ${bigFive.conscientiousness}).`,
      });
    } else if (bigFive.neuroticism >= 62 && input.exposure === 'high') {
      penalty += 5;
      primaryPsyTrapVi = `áp lực cảm xúc tăng vọt khi kết quả trễ nhịp (Nhạy cảm ${bigFive.neuroticism})`;
      primaryPsyTrapEn = `stress-induced whiplash if early feedback lags (Neuroticism ${bigFive.neuroticism})`;
      crossExamNotes.push({
        source: 'Tâm lý học Big Five',
        epistemic: 'HYPOTHESIS',
        findingVi: `Mức độ chịu rủi ro cao kết hợp độ nhạy cảm xúc ${bigFive.neuroticism}/100 dễ khiến bạn đổi hướng quá sớm giữa chừng.`,
        findingEn: `High stakes plus Neuroticism ${bigFive.neuroticism}/100 raises the odds of abandoning course prematurely.`,
      });
    } else if (bigFive.agreeableness >= 72 && input.category === 'relationship') {
      penalty += 4;
      primaryPsyTrapVi = `ngại đặt ranh giới cứng vì sợ mất hòa khí (Hòa nhã ${bigFive.agreeableness})`;
      primaryPsyTrapEn = `soft boundaries to preserve harmony (Agreeableness ${bigFive.agreeableness})`;
      crossExamNotes.push({
        source: 'Tâm lý học Big Five',
        epistemic: 'HYPOTHESIS',
        findingVi: `Điểm Hòa nhã cao (${bigFive.agreeableness}) dễ khiến bạn nhượng bộ các điều khoản bất lợi khi bắt đầu hợp tác.`,
        findingEn: `High Agreeableness (${bigFive.agreeableness}) risks conceding key terms early in partnerships.`,
      });
    } else {
      crossExamNotes.push({
        source: 'Tâm lý học Big Five',
        epistemic: 'HYPOTHESIS',
        findingVi: `Đã đối chiếu hồ sơ OCEAN — rủi ro hành vi nằm ở tính nhất quán khi kế hoạch kéo dài ${input.horizonDays} ngày.`,
        findingEn: `OCEAN traits reviewed — primary behavioral risk is sustaining discipline across ${input.horizonDays} days.`,
      });
    }
  }
  if (behavior?.financialHabit === 'opportunistic' && input.category === 'finance') {
    penalty += 6;
    crossExamNotes.push({
      source: 'Hồ sơ Hành vi',
      epistemic: 'HYPOTHESIS',
      findingVi: 'Xu hướng tài chính "Cơ hội nhanh" dễ đánh giá thấp xác suất kịch bản bất lợi kéo dài.',
      findingEn: 'Opportunistic financial habit tends to underweight prolonged adverse scenarios.',
    });
  }

  // 4. Bát Tự Caution Check
  if (batTu) {
    const clashes = batTu.interactions.filter((i) => i.nature === 'Cần lưu ý');
    const cautionEls = batTu.dayMaster.cautionElements.join(', ');
    if (clashes.length > 0) {
      penalty += 3;
      crossExamNotes.push({
        source: 'Bát Tự Tứ Trụ',
        epistemic: 'SYMBOLIC',
        findingVi: `Cấu trúc bản mệnh có ${clashes[0].pair} (cần lưu ý nhịp xung đột). Năm nay ${batTu.currentYearPillar.canChi} mang Thập Thần ${batTu.currentYearPillar.tenGodVi} — kiểm tra kỹ nguồn lực dự phòng và tránh nôn nóng.`,
        findingEn: `Natal chart carries ${clashes[0].pair}. Current year ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi}) warrants explicit buffers before scaling.`,
      });
    } else {
      crossExamNotes.push({
        source: 'Bát Tự Tứ Trụ',
        epistemic: 'SYMBOLIC',
        findingVi: `Nhật chủ ${batTu.dayMaster.stemName} cần tiết chế nhóm hành ${cautionEls} — không đẩy cường độ lên tối đa khi thiếu thời gian nghỉ kiểm tra.`,
        findingEn: `Day Master ${batTu.dayMaster.stemName} benefits from moderating ${cautionEls} stress — schedule checkpoint pauses.`,
      });
    }
  }

  // 5. I Ching Deterministic Audit
  const movingCount = hexagram.movingLineIndices.length;
  const externalPressure = hexagram.elementDynamic.relation.includes('Ngoại khắc Nội');
  if (externalPressure || movingCount >= 3) {
    penalty += externalPressure ? 5 : 3;
  }
  crossExamNotes.push({
    source: `Kinh Dịch · Quẻ ${hexagram.primaryHexagram.number}`,
    epistemic: 'SYMBOLIC',
    findingVi: `${hexagram.primaryHexagram.nameVi} (${hexagram.elementDynamic.relation})${movingCount > 0 ? `, biến ${hexagram.transformedHexagram.nameVi} qua ${movingCount} hào động (${hexagram.movingLineIndices.map((h) => `Hào ${h}`).join(', ')})` : ' — quẻ tĩnh'}. ${hexagram.elementDynamic.note}`,
    findingEn: `${hexagram.primaryHexagram.nameEn} (${hexagram.elementDynamic.relation})${movingCount > 0 ? `, turning to ${hexagram.transformedHexagram.nameEn} (${movingCount} moving lines)` : ' — static'}.`,
  });

  const adjustedProbabilityPct = Math.max(
    12,
    Math.min(88, Math.round(input.selfConfidencePct - penalty))
  );

  const verdictLevel: BiasCourtCase['verdictLevel'] =
    adjustedProbabilityPct >= 62 && input.exposure !== 'high'
      ? 'proceed-guarded'
      : adjustedProbabilityPct >= 44
      ? 'stress-test'
      : 'hold-rethink';

  const verdictLabelVi =
    verdictLevel === 'proceed-guarded'
      ? 'Cho phép triển khai — Kèm rào chắn'
      : verdictLevel === 'stress-test'
      ? 'Bắt buộc thử nghiệm nhỏ trước khi dồn lực'
      : 'Tạm hoãn — Xử lý lỗ hổng cốt lõi trước';

  const verdictLabelEn =
    verdictLevel === 'proceed-guarded'
      ? 'Proceed with Guardrails'
      : verdictLevel === 'stress-test'
      ? 'Run Small Pilot First'
      : 'Hold — Fix Core Flaw First';

  // Build #1 Failure Mode (razor-sharp pre-mortem)
  const domainCoreRiskVi: Record<PredictionCategory, string> = {
    career: 'đánh đổi sự ổn định hiện tại nhưng năng lực/lợi thế thực chiến ở vai mới mất lâu hơn gấp đôi để tạo thu nhập',
    finance: 'dòng tiền ngắn hạn bị khóa chặt đúng lúc thị trường/biến cố bất lợi đi ngược kịch bản kỳ vọng',
    project: 'chi phí duy trì và thời gian tiếp cận người dùng thật vượt quá sức chịu đựng trước khi chứng minh được nhu cầu trả tiền',
    relationship: 'kỳ vọng ngầm giữa hai bên chưa từng được nói thẳng, bùng nổ khi gặp bất đồng lợi ích hoặc áp lực đầu tiên',
    learning: 'chạy theo hứng khởi ban đầu nhưng đứt gãy nhịp rèn luyện ở tuần thứ 3–6 do thiếu đầu ra bắt buộc',
    habit: 'đặt cường độ quá cao ngay từ đầu dẫn đến mệt mỏi ý chí và trượt hoàn toàn khi gặp một tuần bận rộn',
    other: 'thiếu tiêu chí dừng rõ ràng khiến chi phí chìm kéo bạn đi xa hơn mức hợp lý',
  };

  const domainCoreRiskEn: Record<PredictionCategory, string> = {
    career: 'surrendering current stability before the new role produces durable income or leverage',
    finance: 'locking liquidity right before an adverse swing breaks your base assumptions',
    project: 'burn rate and distribution lag outlast your runway before real demand is proven',
    relationship: 'unspoken expectations stay hidden until the first real conflict of incentives',
    learning: 'initial excitement fades by week 3–6 due to missing concrete output deadlines',
    habit: 'over-aggressive intensity triggers burnout after the first chaotic week',
    other: 'absent stop criteria allow sunk costs to pull you further off-course',
  };

  const primaryFailureModeVi = primaryPsyTrapVi
    ? `Kế hoạch "${titleClean}" có nguy cơ đổ vỡ cao nhất do ${domainCoreRiskVi[input.category]}, bị khuếch đại trực tiếp bởi ${primaryPsyTrapVi}.`
    : `Kế hoạch "${titleClean}" có nguy cơ đổ vỡ cao nhất do ${domainCoreRiskVi[input.category]}${externalPressure ? ' — đặc biệt khi bối cảnh bên ngoài đang tạo áp lực bất lợi (Quẻ ' + hexagram.primaryHexagram.nameVi + ')' : ''}.`;

  const primaryFailureModeEn = primaryPsyTrapEn
    ? `"${titleClean}" is most likely to fail from ${domainCoreRiskEn[input.category]}, amplified by ${primaryPsyTrapEn}.`
    : `"${titleClean}" is most likely to fail from ${domainCoreRiskEn[input.category]}.`;

  // Mandatory Kill-Switch
  const checkDay = Math.max(7, Math.min(45, Math.round(input.horizonDays * 0.35)));
  const killSwitchVi =
    input.exposure === 'high'
      ? `Tại mốc ngày thứ ${checkDay}: nếu KHÔNG đạt ít nhất 40% chỉ số kiểm chứng tối thiểu (hoặc phát sinh vượt 25% ngân sách/thời gian dự kiến), BẮT BUỘC dừng mở rộng và kích hoạt phương án bảo toàn ngay — không thương lượng thêm.`
      : `Tại mốc ngày thứ ${checkDay}: nếu chưa có bằng chứng thực tế rõ ràng về tiến độ hoặc xuất hiện 2 tín hiệu bất lợi liên tiếp, tạm ngưng 7 ngày để rà soát lại giả định gốc trước khi rót thêm nguồn lực.`;

  const killSwitchEn =
    input.exposure === 'high'
      ? `At day ${checkDay}: if fewer than 40% of minimum proof milestones are met (or cost/time overruns 25%), STOP scaling immediately and trigger capital preservation.`
      : `At day ${checkDay}: without verifiable progress or after 2 consecutive warning signals, pause 7 days and re-audit core assumptions before adding resources.`;

  // 48-hour Risk-Lock Checklist
  const riskLocks48hVi = [
    `Thu hẹp thành bản thử nghiệm 10–20% quy mô gốc có thể đảo ngược trong vòng ${Math.min(14, Math.max(5, Math.round(input.horizonDays * 0.25)))} ngày.`,
    `Viết ra 1 chỉ số Đạt/Chưa đạt định lượng bằng số (cấm dùng từ "ổn hơn", "tiến triển tốt") và gửi hoặc lưu lại ngay hôm nay.`,
    `Nhờ 1 người không hưởng lợi trực tiếp từ kế hoạch này đọc trong 5 phút và bắt lỗi giả định lớn nhất của bạn.`,
  ];

  const riskLocks48hEn = [
    `Shrink scope into a reversible 10–20% pilot testable within ${Math.min(14, Math.max(5, Math.round(input.horizonDays * 0.25)))} days.`,
    `Write one hard numeric Pass/Fail threshold (ban vague words like "better" or "promising").`,
    `Ask one neutral person with zero upside in this plan to spend 5 minutes tearing down your weakest assumption.`,
  ];

  const assumptionsToAudit = [
    `Giả định rằng mọi biến số then chốt vẫn thuận lợi như hiện tại suốt ${input.horizonDays} ngày tới.`,
    `Giả định rằng mức tự tin ban đầu (${input.selfConfidencePct}%) phản ánh bằng chứng thật thay vì mong muốn chủ quan.`,
    `Giả định rằng bạn có thể rút lui gọn gàng nếu kịch bản xấu xảy ra.`,
  ];

  return {
    caseId: `BC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAt: now,
    input: { ...input, title: titleClean },
    adjustedProbabilityPct,
    confidencePenaltyPct: penalty,
    verdictLevel,
    verdictLabelVi,
    verdictLabelEn,
    hexagram,
    primaryFailureModeVi,
    primaryFailureModeEn,
    killSwitchVi,
    killSwitchEn,
    riskLocks48hVi,
    riskLocks48hEn,
    crossExamNotes,
    assumptionsToAudit,
    checkedLocks: [],
  };
}

export function buildLedgerPayloadFromBiasCourt(c: BiasCourtCase): {
  predictionCategory: PredictionCategory;
  targetEvent: string;
  successDefinition: string;
  predictionProbability: number;
  baselineProbability: number;
  forecastHorizonDays: number;
  targetDueDate: string;
  evidenceSnapshot: string;
  assumptions: string[];
  uncertaintyFactors: string[];
  verificationMethod: string;
  scenarios: ScenarioBlock[];
} {
  const p = Number((c.adjustedProbabilityPct / 100).toFixed(2));
  const base = Number((Math.min(0.85, Math.max(0.15, p * 0.85))).toFixed(2));
  const due = new Date(Date.now() + c.input.horizonDays * 86400000).toISOString().slice(0, 10);

  const optShare = Math.round(Math.min(35, Math.max(15, p * 35)));
  const advShare = Math.round(Math.min(45, Math.max(20, (1 - p) * 65)));
  const baseShare = 100 - optShare - advShare;

  return {
    predictionCategory: c.input.category,
    targetEvent: `[Tòa Án Thiên Kiến] ${c.input.title}`,
    successDefinition: c.killSwitchVi,
    predictionProbability: p,
    baselineProbability: base,
    forecastHorizonDays: c.input.horizonDays,
    targetDueDate: due,
    evidenceSnapshot: `Tự tin ban đầu ${c.input.selfConfidencePct}% → Sau phản biện: ${c.adjustedProbabilityPct}% (−${c.confidencePenaltyPct}%). Quẻ ${c.hexagram.primaryHexagram.number} ${c.hexagram.primaryHexagram.nameVi}.`,
    assumptions: c.assumptionsToAudit,
    uncertaintyFactors: [c.primaryFailureModeVi],
    verificationMethod: 'Đối chiếu trực tiếp ngưỡng Kill-Switch và chỉ số định lượng đã cam kết khi đến hạn.',
    scenarios: [
      {
        label: 'OPTIMISTIC',
        title: 'Vượt chuẩn & Xác nhận giả thuyết',
        description: 'Kế hoạch vượt mốc kiểm chứng sớm mà không chạm ngưỡng Kill-Switch.',
        probabilityShare: optShare,
        triggers: ['Hoàn thành bản thử nghiệm sớm hơn kế hoạch', 'Đạt bằng chứng phản hồi thực tế'],
      },
      {
        label: 'BASELINE',
        title: 'Tiến triển có kiểm soát',
        description: 'Đạt mục tiêu cốt lõi trong biên độ cho phép nhờ kỷ luật rào chắn 48h.',
        probabilityShare: baseShare,
        triggers: ['Tuân thủ lịch kiểm tra định kỳ', 'Điều chỉnh nhỏ đúng lúc'],
      },
      {
        label: 'ADVERSE',
        title: 'Kích hoạt Kill-Switch',
        description: c.primaryFailureModeVi,
        probabilityShare: advShare,
        triggers: ['Không đạt mốc kiểm chứng tối thiểu', 'Chi phí/thời gian vượt ngưỡng'],
      },
    ],
  };
}
