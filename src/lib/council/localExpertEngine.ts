/**
 * Deterministic 7-Agent ODF Expert Engine (Zero API Key, Zero Vendor Lock-In).
 * Synthesizes auditable cultural symbolism, Big Five/behavior hypotheses,
 * real data-quality audits, calibration metrics, and critical-thinking checks
 * strictly from the user's actual computed charts and records.
 * Always identifies itself honestly as `LOCAL_EXPERT_ENGINE` (never disguised as an LLM).
 */

import type { BatTuChart } from '../calculations/battu';
import type { TuViChart } from '../calculations/tuvi';
import type { NatalChart } from '../calculations/astrology';
import { evaluatePredictions } from '../forecast/metrics';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilAgentOutput,
  CouncilSession,
  Language,
  PredictionRecord,
} from '../types';

export const LOCAL_EXPERT_MODEL_VERSION = 'ODF-ExpertEngine-v1.0';

function getFiveElementExtremes(batTu: BatTuChart): { dominant: string; weakest: string } {
  const entries = (Object.entries(batTu.elementDistribution) as Array<[string, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const total = entries.reduce((sum, [, v]) => sum + v, 0) || 1;
  return {
    dominant: `${entries[0][0]} (${Math.round((entries[0][1] / total) * 100)}%)`,
    weakest: `${entries[entries.length - 1][0]} (${Math.round((entries[entries.length - 1][1] / total) * 100)}%)`,
  };
}

function getBigFiveExtremes(bf: BigFiveScores, isVi: boolean): { highest: string; lowest: string } {
  const items: Array<[string, number]> = [
    [isVi ? 'Cởi mở (Openness)' : 'Openness', bf.openness],
    [isVi ? 'Tận tâm (Conscientiousness)' : 'Conscientiousness', bf.conscientiousness],
    [isVi ? 'Hướng ngoại (Extraversion)' : 'Extraversion', bf.extraversion],
    [isVi ? 'Hòa đồng (Agreeableness)' : 'Agreeableness', bf.agreeableness],
    [isVi ? 'Nhạy cảm cảm xúc (Neuroticism)' : 'Neuroticism', bf.neuroticism],
  ];
  items.sort((a, b) => b[1] - a[1]);
  return {
    highest: `${items[0][0]} (${Math.round(items[0][1])}/100)`,
    lowest: `${items[items.length - 1][0]} (${Math.round(items[items.length - 1][1])}/100)`,
  };
}

function makeSessionId(): string {
  const chars = 'ABCDEF0123456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CS-${out}`;
}

export function runLocalExpertCouncil(params: {
  userId: string;
  question: string;
  domain: string;
  language: Language;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  tuVi: TuViChart | null;
  natal: NatalChart | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
  sessionId?: string;
}): CouncilSession {
  const isVi = params.language !== 'en';
  const { birth, batTu, tuVi, natal, bigFive, behavior, predictions, domain } = params;
  const question = params.question.trim();

  const hasBirth = Boolean(birth);
  const exactTime = birth?.timeCertainty === 'exact';
  const hasPsych = Boolean(bigFive || behavior);
  const evalStats = evaluatePredictions(predictions);
  const hasVerifiedForecasts = evalStats.verifiedCount > 0;
  const goals = birth?.currentGoals?.filter((g) => g.trim().length > 0) ?? [];

  const completenessItems = [
    hasBirth,
    exactTime,
    Boolean(bigFive),
    Boolean(behavior),
    hasVerifiedForecasts,
  ];
  const completenessCount = completenessItems.filter(Boolean).length;
  const completenessPct = Math.round((completenessCount / completenessItems.length) * 100);

  // 1. Eastern Metaphysics (SYMBOLIC)
  const easternAgent: CouncilAgentOutput = (() => {
    if (!birth || !batTu) {
      return {
        agentId: 'EASTERN_METAPHYSICS',
        agentName: isVi ? 'Hội đồng Huyền học Phương Đông' : 'Eastern Metaphysics Council',
        roleTitle: isVi ? 'Tử Vi, Bát Tự & Tiết Khí' : 'Zi Wei, BaZi & Solar Terms',
        status: 'INSUFFICIENT_DATA',
        epistemicClass: 'SYMBOLIC',
        summary: isVi
          ? 'Chưa có hồ sơ ngày/giờ sinh để lập lá số Bát Tự và Tử Vi. Hãy cập nhật trong mục Nhập hồ sơ sinh.'
          : 'No birth profile provided yet. Add your birth details to compute BaZi and Zi Wei.',
        arguments: [
          isVi
            ? 'Không tạo luận giải biểu tượng chung chung khi thiếu thông tin gốc.'
            : 'Refusing to generate generic symbolic claims without birth inputs.',
        ],
        evidenceSources: [isVi ? 'Trạng thái hồ sơ sinh: trống' : 'Birth profile: missing'],
        assumptions: [],
        limitations: [isVi ? 'Thiếu ngày sinh dương/âm lịch và múi giờ.' : 'Missing birth date and timezone.'],
        contradictionsFound: [],
        actionableGuidance: [
          isVi
            ? 'Nhập ngày sinh (dương hoặc âm lịch) tại mục Hồ sơ sinh để kích hoạt lớp biểu tượng Đông phương.'
            : 'Enter your birth date under Birth Profile to activate Eastern symbolism.',
        ],
      };
    }

    const extremes = getFiveElementExtremes(batTu);
    const tuViLine = tuVi
      ? isVi
        ? `Tử Vi đặt cung Mệnh tại ${tuVi.menhBranchName} (${tuVi.cucName}, Nạp âm ${tuVi.napAm}, Lưu niên ${tuVi.annualLimitBranch}). ${exactTime ? 'Giờ sinh ở mức chính xác nên vị trí cung Mệnh ổn định.' : 'Lưu ý: giờ sinh chưa chắc chắn tuyệt đối nên cung Mệnh và chính tinh có thể dịch chuyển.'}`
        : `Zi Wei places Life Palace at ${tuVi.menhBranchName} (${tuVi.cucName}, ${tuVi.napAm}, annual branch ${tuVi.annualLimitBranch}). ${exactTime ? 'Birth time is exact.' : 'Birth time is uncertain—palace placements may shift.'}`
      : '';

    return {
      agentId: 'EASTERN_METAPHYSICS',
      agentName: isVi ? 'Hội đồng Huyền học Phương Đông' : 'Eastern Metaphysics Council',
      roleTitle: isVi ? 'Tử Vi, Bát Tự & Tiết Khí' : 'Zi Wei, BaZi & Solar Terms',
      status: 'COMPLETED',
      epistemicClass: 'SYMBOLIC',
      summary: isVi
        ? `Với Nhật chủ ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate}) gặp lưu niên ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi}) và lưu nguyệt ${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi}), biểu tượng trọng tâm xoay quanh kỷ luật, thích ứng và cân bằng nhịp độ.`
        : `Day Master ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate}) meets year pillar ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi}) and month pillar ${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi}), framing pacing and balance.`,
      arguments: [
        isVi
          ? `Cân bằng Ngũ hành nổi trội: ${extremes.dominant}; thấp nhất: ${extremes.weakest}. Hành gợi ý cân bằng biểu tượng: ${batTu.dayMaster.favorableElements.join(', ')}.`
          : `Five-Element balance — strongest: ${extremes.dominant}; lowest: ${extremes.weakest}. Balancing symbols: ${batTu.dayMaster.favorableElements.join(', ')}.`,
        ...(tuViLine ? [tuViLine] : []),
        isVi
          ? `Đối chiếu câu hỏi thuộc lĩnh vực "${domain}": dùng lăng kính Đông phương để soi chiếu nhịp độ (nhanh/chậm, tích lũy/mở rộng), không coi đây là số phận bất biến.`
          : `For "${domain}", Eastern symbolism frames pacing (consolidate vs. expand), never fixed fate.`,
      ],
      evidenceSources: [
        `Bát Tự Tứ Trụ (${birth.day}/${birth.month}/${birth.year} ${birth.hour}:${String(birth.minute).padStart(2, '0')})`,
        `Lưu niên ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi})`,
        `Lưu nguyệt ${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi})`,
        ...(tuVi ? [`Tử Vi Nam Phái: Mệnh ${tuVi.menhBranchName} / ${tuVi.cucName}`] : []),
      ],
      assumptions: [
        isVi
          ? 'Hệ thống Ngũ hành và Tử Vi được dùng như di sản văn hóa & ngôn ngữ biểu tượng để tự phản chiếu.'
          : 'Five Elements and Zi Wei are used purely as cultural and reflective symbolism.',
      ],
      limitations: [
        isVi
          ? 'Không có giá trị dự báo định lượng chắc chắn về thu nhập, sức khỏe hay biến cố.'
          : 'Does not predict guaranteed quantitative outcomes for income, health, or events.',
        ...(!exactTime
          ? [isVi ? `Độ chắc chắn giờ sinh: ${birth.timeCertainty} (giảm độ tin cậy của cung Mệnh).` : `Birth time certainty: ${birth.timeCertainty}.`]
          : []),
      ],
      contradictionsFound: [],
      actionableGuidance: [
        isVi
          ? 'Dùng chủ đề cân bằng ngũ hành làm câu hỏi tự vấn: kế hoạch hiện tại đang thiên quá nhiều về hành động nóng vội hay quá thận trọng?'
          : 'Use the balance theme as a reflection check on pacing before major commitments.',
      ],
    };
  })();

  // 2. Western Astrology (SYMBOLIC)
  const westernAgent: CouncilAgentOutput = (() => {
    if (!birth || !natal) {
      return {
        agentId: 'WESTERN_ASTROLOGY',
        agentName: isVi ? 'Hội đồng Chiêm tinh Phương Tây' : 'Western Astrology Council',
        roleTitle: isVi ? 'Bản đồ sao Nhiệt đới' : 'Tropical Natal Chart',
        status: 'INSUFFICIENT_DATA',
        epistemicClass: 'SYMBOLIC',
        summary: isVi
          ? 'Chưa có dữ liệu sinh để tính vị trí Mặt Trời, Mặt Trăng và Cung Mọc (ASC).'
          : 'Missing birth details required for Sun, Moon, and Ascendant calculations.',
        arguments: [],
        evidenceSources: [isVi ? 'Bản đồ sao: trống' : 'Natal chart: missing'],
        assumptions: [],
        limitations: [isVi ? 'Thiếu tọa độ thời gian/địa điểm sinh.' : 'Missing birth time/place coordinates.'],
        contradictionsFound: [],
        actionableGuidance: [
          isVi ? 'Bổ sung hồ sơ sinh để mở khóa góc nhìn nguyên mẫu tâm lý phương Tây.' : 'Add your birth profile to view Western archetype themes.',
        ],
      };
    }

    const domEl = Object.entries(natal.elementBalance).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    return {
      agentId: 'WESTERN_ASTROLOGY',
      agentName: isVi ? 'Hội đồng Chiêm tinh Phương Tây' : 'Western Astrology Council',
      roleTitle: isVi ? 'Bản đồ sao Nhiệt đới' : 'Tropical Natal Chart',
      status: 'COMPLETED',
      epistemicClass: 'SYMBOLIC',
      summary: isVi
        ? `Tổ hợp biểu tượng gồm Mặt Trời ${natal.sunSign.nameVi}, Mặt Trăng ${natal.moonSign.nameVi} và Cung Mọc ${natal.ascendant.sign.nameVi} (nguyên tố trội: ${domEl}).`
        : `Symbolic triad: Sun ${natal.sunSign.nameEn}, Moon ${natal.moonSign.nameEn}, ASC ${natal.ascendant.sign.nameEn} (dominant element: ${domEl}).`,
      arguments: [
        isVi
          ? `Mặt Trời (${natal.sunSign.nameVi}) đại diện cho định hướng ý thức; Mặt Trăng (${natal.moonSign.nameVi}) đại diện cho nhu cầu an toàn cảm xúc khi xử lý áp lực ở "${domain}".`
          : `Sun (${natal.sunSign.nameEn}) symbolizes conscious aim; Moon (${natal.moonSign.nameEn}) reflects emotional safety needs under "${domain}" pressure.`,
        isVi
          ? exactTime
            ? `Cung Mọc ${natal.ascendant.sign.nameVi} phản ánh phong cách biểu lộ ra bên ngoài với độ tin cậy giờ sinh ở mức exact.`
            : `Vì giờ sinh ở trạng thái ${birth.timeCertainty}, Cung Mọc ${natal.ascendant.sign.nameVi} chỉ nên tham khảo rất thận trọng.`
          : exactTime
          ? `ASC ${natal.ascendant.sign.nameEn} reflects outward approach using exact birth time.`
          : `ASC ${natal.ascendant.sign.nameEn} is tentative due to ${birth.timeCertainty} birth time.`,
      ],
      evidenceSources: [
        `Tropical Zodiac: Sun ${natal.sunSign.nameEn}, Moon ${natal.moonSign.nameEn}, ASC ${natal.ascendant.sign.nameEn}`,
        `Coordinates: ${birth.latitude.toFixed(2)}, ${birth.longitude.toFixed(2)} (UTC${birth.timezoneOffsetHours >= 0 ? '+' : ''}${birth.timezoneOffsetHours})`,
      ],
      assumptions: [isVi ? 'Sử dụng hệ Hoàng đạo Nhiệt đới (Tropical) làm ẩn dụ tính cách.' : 'Uses Tropical zodiac strictly as archetype metaphor.'],
      limitations: [isVi ? 'Vị trí hành tinh không tạo quan hệ nhân quả vật lý lên quyết định nghề nghiệp hay tài chính.' : 'Planetary positions do not causally determine outcomes.'],
      contradictionsFound: [],
      actionableGuidance: [
        isVi
          ? 'Tách bạch nhu cầu cảm xúc ngắn hạn khỏi tiêu chí đánh giá khách quan trước khi chốt quyết định.'
          : 'Separate short-term emotional comfort from objective criteria before deciding.',
      ],
    };
  })();

  // 3. Human Psychology (HYPOTHESIS)
  const psychAgent: CouncilAgentOutput = (() => {
    if (!hasPsych) {
      return {
        agentId: 'HUMAN_PSYCHOLOGY',
        agentName: isVi ? 'Hội đồng Tâm lý học Con người' : 'Human Psychology Council',
        roleTitle: isVi ? 'Big Five, Hành vi & Sức bền' : 'Big Five, Behavior & Resilience',
        status: 'INSUFFICIENT_DATA',
        epistemicClass: 'HYPOTHESIS',
        summary: isVi
          ? 'Chưa có dữ liệu khảo sát Big Five hoặc hồ sơ hành vi thực tế để đưa ra giả thuyết tâm lý đáng tin cậy.'
          : 'No Big Five or behavioral profile completed yet to ground psychological hypotheses.',
        arguments: [
          isVi
            ? 'Hội đồng từ chối suy diễn tính cách chỉ từ ngày tháng năm sinh.'
            : 'Refusing to infer psychological traits from birth date alone.',
        ],
        evidenceSources: ['Big Five: INSUFFICIENT_DATA', 'Behavior: INSUFFICIENT_DATA'],
        assumptions: [],
        limitations: [isVi ? 'Thiếu bài đo tâm lý tự đánh giá.' : 'Missing self-assessment data.'],
        contradictionsFound: [],
        actionableGuidance: [
          isVi
            ? 'Hoàn tất khảo sát Big Five (mini-15) và Hồ sơ hành vi trong mục Tâm lý để nâng cấp độ chính xác phân tích.'
            : 'Complete the Big Five survey and Behavior profile to ground action plans.',
        ],
      };
    }

    const args: string[] = [];
    const sources: string[] = [];
    if (bigFive) {
      const ext = getBigFiveExtremes(bigFive, isVi);
      args.push(
        isVi
          ? `Chỉ số Big Five nổi trội nhất: ${ext.highest}; thấp nhất: ${ext.lowest} (cỡ khảo sát: ${bigFive.itemCount} mục).`
          : `Big Five peak: ${ext.highest}; lowest: ${ext.lowest} (${bigFive.itemCount} items).`
      );
      if (bigFive.neuroticism >= 65) {
        args.push(
          isVi
            ? 'Nhạy cảm cảm xúc tương đối cao → nên đặt quy tắc "chờ 24–48 giờ" trước quyết định lớn dưới áp lực.'
            : 'Elevated Neuroticism → apply a 24–48h cooling rule before high-stakes decisions.'
        );
      }
      if (bigFive.conscientiousness >= 65) {
        args.push(
          isVi
            ? 'Tính tận tâm tốt → phù hợp chia nhỏ mục tiêu thành checklist đo lường hàng tuần.'
            : 'Strong Conscientiousness → excels with measurable weekly checklists.'
        );
      }
      sources.push(`Big Five mini-${bigFive.itemCount}`);
    }
    if (behavior) {
      args.push(
        isVi
          ? `Phong cách quyết định: ${behavior.decisionStyle}; thói quen tài chính: ${behavior.financialHabit}; kỷ luật: ${behavior.disciplineScore}/10; sức bền: ${behavior.resilienceScore}/10.`
          : `Decision style: ${behavior.decisionStyle}; financial habit: ${behavior.financialHabit}; discipline: ${behavior.disciplineScore}/10; resilience: ${behavior.resilienceScore}/10.`
      );
      sources.push('Behavior self-report');
    }

    return {
      agentId: 'HUMAN_PSYCHOLOGY',
      agentName: isVi ? 'Hội đồng Tâm lý học Con người' : 'Human Psychology Council',
      roleTitle: isVi ? 'Big Five, Hành vi & Sức bền' : 'Big Five, Behavior & Resilience',
      status: 'COMPLETED',
      epistemicClass: 'HYPOTHESIS',
      summary: isVi
        ? `Phân tích giả thuyết dựa trên ${bigFive ? 'Big Five' : ''}${bigFive && behavior ? ' & ' : ''}${behavior ? 'hồ sơ hành vi' : ''} để tối ưu cách bạn thực thi quyết định trong "${domain}".`
        : `Hypothesis framing grounded in ${bigFive ? 'Big Five' : ''}${bigFive && behavior ? ' & ' : ''}${behavior ? 'behavior profile' : ''} for "${domain}".`,
      arguments: args,
      evidenceSources: sources,
      assumptions: [isVi ? 'Dữ liệu tự đánh giá phản ánh trung thực thói quen hiện tại.' : 'Self-report reflects current actual habits.'],
      limitations: [isVi ? 'Đây không phải chẩn đoán lâm sàng tâm lý.' : 'Not a clinical psychological diagnosis.'],
      contradictionsFound: [],
      actionableGuidance: [
        isVi
          ? 'Thiết kế môi trường mặc định (tự động hóa tiết kiệm, lịch cố định) thay vì chỉ dựa vào ý chí nhất thời.'
          : 'Design environment defaults rather than relying solely on willpower.',
      ],
    };
  })();

  // 4. Data Intelligence Audit (VERIFIED / UNKNOWN)
  const verifiedList: string[] = [];
  const missingList: string[] = [];
  if (hasBirth) verifiedList.push(isVi ? `Hồ sơ sinh (${birth!.day}/${birth!.month}/${birth!.year})` : `Birth profile (${birth!.day}/${birth!.month}/${birth!.year})`);
  else missingList.push(isVi ? 'Hồ sơ ngày giờ sinh' : 'Birth profile');

  if (exactTime) verifiedList.push(isVi ? 'Giờ sinh chính xác (exact)' : 'Exact birth time');
  else if (hasBirth) missingList.push(isVi ? `Xác thực giờ sinh (hiện tại: ${birth!.timeCertainty})` : `Verified birth time (currently ${birth!.timeCertainty})`);

  if (bigFive) verifiedList.push(`Big Five (${bigFive.itemCount} mục)`);
  else missingList.push('Big Five');

  if (behavior) verifiedList.push(isVi ? 'Hồ sơ hành vi' : 'Behavior profile');
  else missingList.push(isVi ? 'Hồ sơ hành vi' : 'Behavior profile');

  if (hasVerifiedForecasts) {
    verifiedList.push(isVi ? `Sổ cái kiểm chứng (n = ${evalStats.verifiedCount})` : `Verified ledger (n = ${evalStats.verifiedCount})`);
  } else {
    missingList.push(isVi ? 'Kết quả dự báo đã xác minh trong Sổ cái (n = 0)' : 'Verified prediction outcomes (n = 0)');
  }

  const dataAgent: CouncilAgentOutput = {
    agentId: 'DATA_INTELLIGENCE',
    agentName: isVi ? 'Hội đồng Trí tuệ Dữ liệu' : 'Data Intelligence Council',
    roleTitle: isVi ? 'Kiểm toán Chất lượng & Biến số' : 'Data Quality & Variable Audit',
    status: completenessCount >= 3 ? 'COMPLETED' : 'INSUFFICIENT_DATA',
    epistemicClass: completenessCount >= 3 ? 'VERIFIED' : 'UNKNOWN',
    summary: isVi
      ? `Độ đầy đủ dữ liệu nền đạt ${completenessPct}% (${completenessCount}/5 lớp). Mọi kết luận định lượng chỉ hợp lệ trên các biến đã xác minh.`
      : `Context completeness is ${completenessPct}% (${completenessCount}/5 layers). Quantitative claims require verified records.`,
    arguments: [
      isVi ? `Đã có: ${verifiedList.join(', ') || 'chưa có'}.` : `Present: ${verifiedList.join(', ') || 'none'}.`,
      isVi ? `Còn thiếu: ${missingList.join(', ') || 'không có'}.` : `Missing: ${missingList.join(', ') || 'none'}.`,
      isVi
        ? 'Không tự điền số giả định cho các biến kinh tế cá nhân (thu nhập, chi tiêu, nợ, quỹ dự phòng) chưa được cung cấp.'
        : 'Zero fabricated substitutes for missing financial or empirical metrics.',
    ],
    evidenceSources: [isVi ? 'Kiểm toán trực tiếp hồ sơ người dùng hiện hành' : 'Live audit of user workspace records'],
    assumptions: [isVi ? 'Các bản ghi đã lưu phản ánh đúng dữ liệu bạn tự nhập.' : 'Stored records reflect user-entered facts.'],
    limitations: [isVi ? 'Chưa bao gồm biến số thị trường vĩ mô bên ngoài.' : 'Excludes external macroeconomic feeds.'],
    contradictionsFound:
      !hasVerifiedForecasts && /(tài chính|finance|career|đầu tư|risk|rủi ro)/i.test(domain)
        ? [isVi ? 'Câu hỏi liên quan tài chính/định lượng nhưng chưa có dự báo thực tế đã kiểm chứng.' : 'Finance/quantitative question lacks verified empirical records.']
        : [],
    actionableGuidance: [
      isVi
        ? 'Ghi nhận ít nhất 3 tiêu chí đo lường thực tế (KPI, ngân sách hoặc mốc thời gian) vào Sổ cái trước khi hành động.'
        : 'Record 3 measurable criteria in the Immutable Ledger before committing.',
    ],
  };

  // 5. Forecasting Scenarios (PROBABILISTIC)
  const forecastAgent: CouncilAgentOutput = {
    agentId: 'FORECASTING',
    agentName: isVi ? 'Hội đồng Dự báo Kịch bản' : 'Scenario Forecasting Council',
    roleTitle: isVi ? 'Mô hình Xác suất & Bất định' : 'Probability & Uncertainty Framing',
    status: 'COMPLETED',
    epistemicClass: 'PROBABILISTIC',
    summary: hasVerifiedForecasts
      ? isVi
        ? `Dựa trên ${evalStats.verifiedCount} dự báo đã xác minh (Brier Score: ${evalStats.brierScore?.toFixed(3) ?? '—'}), độ chính xác nền của bạn là cơ sở tham chiếu thật để lập 3 kịch bản.`
        : `Grounded in ${evalStats.verifiedCount} verified forecasts (Brier Score: ${evalStats.brierScore?.toFixed(3) ?? '—'}) to frame 3 scenarios.`
      : isVi
      ? 'Chưa có mẫu xác minh trong Sổ cái nên tuyệt đối KHÔNG gán phần trăm tùy tiện. Dưới đây là 3 kịch bản định tính rõ điều kiện kích hoạt.'
      : 'With zero verified outcomes, no arbitrary percentages are invented. Below are 3 qualitative scenarios with clear triggers.',
    arguments: [
      isVi
        ? `Kịch bản Tích cực: Bạn xác định tiêu chí thành công rõ ràng, hành động theo lịch đều đặn và điều chỉnh sớm theo phản hồi thực tế cho "${question.slice(0, 72)}".`
        : `Optimistic: Clear success metrics, steady execution, and early feedback adaptation for "${question.slice(0, 72)}".`,
      isVi
        ? `Kịch bản Cơ sở: Tiến độ diễn ra vừa phải, gặp một số trì hoãn nhỏ nhưng vẫn giữ được an toàn nguồn lực và kỷ luật nền tảng.`
        : `Baseline: Moderate progress with manageable delays while preserving baseline safety.`,
      isVi
        ? `Kịch bản Thận trọng: Biến động khách quan hoặc thiếu dữ liệu khiến giả định ban đầu sai lệch — cần giới hạn thiệt hại tối đa (stop-loss) từ trước.`
        : `Adverse: External shocks or wrong assumptions stall progress — pre-define acceptable downside limits.`,
    ],
    evidenceSources: hasVerifiedForecasts
      ? [`Immutable Ledger (n = ${evalStats.verifiedCount})`]
      : [isVi ? 'Khung kịch bản chuẩn 3 nhánh (không bịa %)' : 'Standard 3-branch scenario framework'],
    assumptions: [isVi ? 'Chất lượng kết quả phụ thuộc chủ yếu vào chất lượng chuẩn bị và quản trị rủi ro.' : 'Outcomes depend primarily on preparation and risk bounds.'],
    limitations: [isVi ? 'Không thể đoán trước cú sốc vĩ mô bất ngờ.' : 'Cannot foresee exogenous shocks.'],
    contradictionsFound: [],
    actionableGuidance: [
      isVi
        ? 'Khóa câu hỏi này thành một dự báo có ngày đáo hạn cụ thể trong Sổ cái SHA-256 để tự đo độ nhạy phán đoán sau này.'
        : 'Lock this decision as a dated forecast in the SHA-256 Ledger to track real calibration.',
    ],
  };

  // 6. Critical Thinking (VERIFIED)
  const contradictions: string[] = [];
  if (hasBirth && !exactTime) {
    contradictions.push(
      isVi
        ? `Giờ sinh đang ở mức "${birth!.timeCertainty}" nên các kết luận dựa vào cung Mệnh Tử Vi hoặc Cung Mọc Chiêm tinh không ổn định.`
        : `Birth time certainty is "${birth!.timeCertainty}", making Ascendant/Life Palace interpretations unstable.`
    );
  }
  if (!hasPsych && hasBirth) {
    contradictions.push(
      isVi
        ? 'Đang có dữ liệu huyền học nhưng thiếu dữ liệu tâm lý/hành vi thực tế — dễ rơi vào thiên kiến chỉ đọc điều hợp ý.'
        : 'Symbolic data is present while behavioral data is missing — watch for selective interpretation bias.'
    );
  }

  const criticalAgent: CouncilAgentOutput = {
    agentId: 'CRITICAL_THINKING',
    agentName: isVi ? 'Hội đồng Tư duy Phản biện' : 'Critical Thinking Council',
    roleTitle: isVi ? 'Kiểm toán Thiên kiến & Logic' : 'Bias & Logic Audit',
    status: 'COMPLETED',
    epistemicClass: 'VERIFIED',
    summary: isVi
      ? 'Cảnh giác hiệu ứng Barnum (mô tả chung nghe có vẻ đúng với mọi người) và thiên kiến xác nhận khi đối chiếu biểu tượng với quyết định thực tế.'
      : 'Guard against the Barnum effect and confirmation bias when pairing symbolism with real decisions.',
    arguments: [
      isVi
        ? 'Phép thử ngược: "Nếu bỏ toàn bộ lá số sang một bên, các con số và dữ liệu thực tế có còn ủng hộ lựa chọn này không?"'
        : 'Inversion test: "Ignoring all charts, do concrete facts still support this choice?"',
      isVi
        ? 'Xác định 1 bằng chứng cụ thể có thể làm bạn thay đổi quyết định (điều kiện bác bỏ) để tránh cố chấp.'
        : 'Write down one falsifying signal that would change your mind.',
    ],
    evidenceSources: [isVi ? 'Nguyên tắc nhận thức luận & đối chiếu chéo 5 hội đồng' : 'Epistemic audit across 5 specialist agents'],
    assumptions: [isVi ? 'Người dùng ưu tiên sự trung thực hơn lời an ủi dễ nghe.' : 'Prioritizes truth over comforting vagueness.'],
    limitations: [isVi ? 'Động cơ nội bộ phân tích cấu trúc xác định — không thay thế đối thoại mở với chuyên gia pháp lý/tài chính.' : 'Deterministic engine—not a substitute for licensed professionals.'],
    contradictionsFound: contradictions,
    actionableGuidance: [
      isVi
        ? 'Không vay nợ, đầu cơ hay đưa ra quyết định pháp lý/y tế chỉ dựa vào chỉ báo biểu tượng.'
        : 'Never take debt or make legal/medical choices solely on symbolic indicators.',
    ],
  };

  // 7. Supreme Synthesis (PROBABILISTIC)
  const coreInsight = isVi
    ? `Kết luận tổng hợp ODF cho câu hỏi "${question}" (${domain}): ${completenessPct >= 60 ? 'Bạn đã có nền tảng dữ liệu tương đối tốt để đối chiếu cả góc nhìn biểu tượng lẫn hành vi.' : 'Dữ liệu thực tế hiện mới đạt ' + completenessPct + '% — nên bổ sung hồ sơ sinh/Big Five/Sổ cái trước khi quyết định lớn.'} Điểm mấu chốt vẫn là hành động đo lường được, có giới hạn rủi ro rõ ràng và không lệ thuộc hoàn toàn vào ngày giờ sinh.`
    : `ODF synthesis for "${question}" (${domain}): ${completenessPct >= 60 ? 'Context is reasonably grounded across symbolic and behavioral layers.' : 'Context completeness is ' + completenessPct + '% — add missing layers before major commitments.'} Real progress relies on measurable actions and explicit risk limits.`;

  const synthesisActions = [
    ...(goals.length > 0
      ? [isVi ? `Liên kết quyết định với mục tiêu hiện tại của bạn: "${goals[0]}".` : `Tie this decision directly to your stated goal: "${goals[0]}".`]
      : []),
    isVi ? 'Lập 3 kịch bản (Tích cực / Cơ sở / Thận trọng) kèm giới hạn rủi ro chấp nhận được.' : 'Write Optimistic/Baseline/Adverse branches with clear downside limits.',
    isVi ? 'Lưu một dự báo có ngày đáo hạn vào Sổ cái SHA-256 để tự kiểm chứng khách quan.' : 'Lock a dated prediction in the SHA-256 Ledger for empirical calibration.',
    ...(missingList.length > 0
      ? [isVi ? `Bổ sung biến còn thiếu ưu tiên nhất: ${missingList[0]}.` : `Fill the highest-value missing input: ${missingList[0]}.`]
      : []),
  ];

  const supremeAgent: CouncilAgentOutput = {
    agentId: 'SUPREME_SYNTHESIS',
    agentName: isVi ? 'Hội đồng Tổng hợp Tối cao' : 'Supreme Synthesis Council',
    roleTitle: isVi ? 'Điều phối viên 5 lớp ODF' : 'ODF 5-Layer Integrator',
    status: 'COMPLETED',
    epistemicClass: 'PROBABILISTIC',
    summary: coreInsight,
    arguments: [
      isVi
        ? 'Lớp biểu tượng (Đông/Tây) chỉ gợi ý nhịp độ và câu hỏi tự vấn.'
        : 'Symbolic layers (East/West) strictly inform pacing and reflection.',
      isVi
        ? 'Lớp thực nghiệm (Dữ liệu/Sổ cái/Phản biện) mới là trọng tài quyết định cuối cùng.'
        : 'Empirical layers (Data/Ledger/Critical Thinking) remain the final decision arbiter.',
    ],
    evidenceSources: [isVi ? 'Tổng hợp từ 6 hội đồng thành viên (ODF Expert Engine nội bộ)' : 'Synthesis of 6 specialist agents (Local ODF Expert Engine)'],
    assumptions: [isVi ? 'Tôn trọng quyền tự chủ quyết định của con người.' : 'Respects full human agency.'],
    limitations: [
      isVi
        ? 'Đây là phân tích thuật toán nội bộ (0 API Key), hoàn toàn minh bạch và không giả mạo mô hình LLM bên ngoài.'
        : 'Deterministic local engine (zero API key)—honestly labeled, never disguised as an external LLM.',
    ],
    contradictionsFound: contradictions,
    actionableGuidance: synthesisActions.slice(0, 3),
  };

  return {
    sessionId: params.sessionId || makeSessionId(),
    userId: params.userId,
    question,
    domain,
    mode: 'LOCAL_EXPERT_ENGINE',
    modelVersion: LOCAL_EXPERT_MODEL_VERSION,
    createdAt: new Date().toISOString(),
    overallStatus: completenessCount >= 2 ? 'COMPLETED' : 'INSUFFICIENT_DATA',
    dataQualityNote: isVi
      ? `Chạy bởi ODF Expert Engine nội bộ (0 API Key) · Độ đầy đủ hồ sơ thật: ${completenessPct}% (${completenessCount}/5 lớp).`
      : `Powered by local ODF Expert Engine (zero API key) · Real context completeness: ${completenessPct}% (${completenessCount}/5 layers).`,
    agents: [
      easternAgent,
      westernAgent,
      psychAgent,
      dataAgent,
      forecastAgent,
      criticalAgent,
      supremeAgent,
    ],
    synthesis: {
      coreInsight,
      convergences: [
        isVi
          ? 'Các hội đồng đều thống nhất ưu tiên quản trị rủi ro và tiêu chí đo lường thực tế.'
          : 'All councils converge on risk bounds and measurable criteria.',
        isVi
          ? 'Tách bạch rõ ràng giữa lớp ẩn dụ văn hóa và bằng chứng định lượng.'
          : 'Clear separation between cultural metaphor and empirical evidence.',
      ],
      divergences: contradictions.length > 0
        ? contradictions
        : [isVi ? 'Chưa phát hiện mâu thuẫn nghiêm trọng giữa các lớp dữ liệu hiện có.' : 'No critical divergence across currently provided layers.'],
      verifiedFacts: verifiedList,
      symbolicThemes: [
        ...(batTu ? [`Bát Tự: ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate}) / Lưu niên ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi})`] : []),
        ...(natal ? [`Chiêm tinh: Sun ${natal.sunSign.nameEn}, Moon ${natal.moonSign.nameEn}`] : []),
      ],
      hypotheses: hasPsych
        ? [isVi ? 'Đặc điểm tâm lý/hành vi tự báo cáo giúp gợi ý cấu trúc thực thi phù hợp hơn.' : 'Self-reported traits guide execution habit design.']
        : [],
      unknowns: missingList,
      recommendedActions: synthesisActions,
      ethicsReminder: isVi
        ? 'Tuân thủ Nghị định 147/2024/NĐ-CP & 13/2023/NĐ-CP: phân tích chỉ nhằm mục đích tự chiêm nghiệm, phản biện logic và hỗ trợ quản trị quyết định — không mê tín dị đoan, không cam đoan tương lai hay thay thế tư vấn chuyên môn.'
        : 'Designed for self-reflection, structured critical thinking, and risk-aware decisions — never superstition or certainty over fate.',
    },
  };
}
