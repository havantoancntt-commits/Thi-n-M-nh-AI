/**
 * Destiny Knowledge Graph & 12 Life Categories Builder (ODF 5-Layer Methodology).
 * Explicitly separates VERIFIED, PROBABILISTIC, SYMBOLIC, HYPOTHESIS, and UNKNOWN outputs.
 */

import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  KnowledgeEdge,
  KnowledgeNode,
  KnowledgeSource,
  LifeCategoryReport,
  PredictionRecord,
} from '../types';
import type { BatTuChart } from '../calculations/battu';
import type { TuViChart } from '../calculations/tuvi';
import type { NatalChart } from '../calculations/astrology';
import type { NumerologyReport } from '../calculations/numerology';

export const KNOWLEDGE_SOURCES: KnowledgeSource[] = [
  {
    id: 'src-meeus',
    name: 'Astronomical Algorithms (Jean Meeus)',
    school: 'Thiên văn tính toán chuẩn quốc tế',
    version: '2nd Ed. (approx)',
    description: 'Phương trình Julian Day, Sóc (New Moon), kinh độ Mặt Trời (24 Tiết khí) và quỹ đạo hành tinh Kepler.',
    epistemicClass: 'VERIFIED',
    limitations: 'Xấp xỉ giải tích cho hành tinh ngoài có độ lệch nhỏ (≤ 0.5°–1°). Không thay thế JPL DE440 cho nghiên cứu vật lý thiên văn.',
  },
  {
    id: 'src-lunar-vn',
    name: 'Âm lịch Việt Nam (quy tắc múi giờ UTC+7)',
    school: 'Lịch pháp Việt Nam hiện đại (hiệu chỉnh Hồ Ngọc Đức)',
    version: 'v1.0',
    description: 'Chuyển đổi Dương lịch – Âm lịch có xử lý tháng nhuận dựa trên điểm Sóc và Trung khí.',
    epistemicClass: 'VERIFIED',
    limitations: 'Lịch sử trước năm 1900 hoặc đổi múi giờ chính trị có thể chênh lệch theo vùng.',
  },
  {
    id: 'src-tuvi-namphai',
    name: 'Tử Vi Đẩu Số — Nam Phái phổ thông',
    school: 'Huyền học phương Đông',
    version: 'rule-set-1.0',
    description: 'Quy tắc an Mệnh, Thân, Ngũ Hành Cục, 14 chính tinh và Tứ Hóa theo Thiên Can năm sinh.',
    epistemicClass: 'SYMBOLIC',
    limitations: 'Các trường phái khác (Bắc Phái, Phi Tinh, Trung Châu) có cách an phụ tinh và Tứ Hóa khác nhau.',
  },
  {
    id: 'src-battu-tubinh',
    name: 'Bát Tự / Tứ Trụ — Tử Bình Tiết Khí',
    school: 'Huyền học phương Đông',
    version: 'rule-set-1.0',
    description: 'Xác định 4 trụ theo mốc Lập Xuân và 12 tiết khí, phân tích Ngũ Hành, Thập Thần và Đại Vận.',
    epistemicClass: 'SYMBOLIC',
    limitations: 'Trọng số mạnh/nhược Nhật Chủ là quy ước nội bộ minh bạch, chưa phải thước đo khoa học thực nghiệm.',
  },
  {
    id: 'src-iching-kw',
    name: 'Kinh Dịch — Chu Dịch (64 quẻ Văn Vương)',
    school: 'Triết học biểu tượng phương Đông',
    version: 'canonical-64',
    description: '64 quẻ chủ/biến/hỗ theo thứ tự Văn Vương và phép gieo 3 đồng xu.',
    epistemicClass: 'SYMBOLIC',
    limitations: 'Chỉ dùng để chiêm nghiệm bối cảnh và mở rộng góc nhìn quyết định.',
  },
  {
    id: 'src-astro-tropical',
    name: 'Western Astrology (Tropical / Whole Sign)',
    school: 'Chiêm tinh học phương Tây',
    version: 'rule-set-1.0',
    description: 'Tính góc hoàng đạo Mặt Trời, Mặt Trăng, Cung Mọc, 10 thiên thể, hệ nhà Whole Sign và các góc chiếu chính.',
    epistemicClass: 'SYMBOLIC',
    limitations: 'Không đồng nhất với chiêm tinh Vệ Đà (Sidereal) và không có giá trị chẩn đoán khoa học.',
  },
  {
    id: 'src-bigfive',
    name: 'Mô hình nhân cách Big Five (OCEAN)',
    school: 'Tâm lý học nhân cách (tự báo cáo)',
    version: 'mini-15-item-screening',
    description: 'Bảng câu hỏi sàng lọc ngắn 15 mục tự đánh giá theo 5 chiều: Cởi mở, Tận tâm, Hướng ngoại, Dễ chịu, Nhạy cảm cảm xúc.',
    epistemicClass: 'HYPOTHESIS',
    limitations: 'Bản sàng lọc rút gọn chỉ phục vụ tự hiểu mình, không thay thế công cụ trắc nghiệm tâm lý lâm sàng chuẩn hóa.',
  },
];

export function buildKnowledgeGraph(params: {
  userName: string;
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive?: BigFiveScores | null;
  behavior?: BehaviorProfile | null;
  predictions: PredictionRecord[];
}): { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] } {
  const nodes: KnowledgeNode[] = [
    {
      id: 'user',
      label: params.userName || 'Hồ sơ cá nhân',
      type: 'UserProfile',
      epistemicClass: 'VERIFIED',
      detail: `Mục tiêu hiện tại: ${params.birth.currentGoals.join(', ') || 'Chưa cập nhật'}`,
    },
    {
      id: 'birth',
      label: `${params.birth.day}/${params.birth.month}/${params.birth.year} ${String(params.birth.hour).padStart(2, '0')}:${String(params.birth.minute).padStart(2, '0')}`,
      type: 'BirthData',
      epistemicClass: params.birth.timeCertainty === 'exact' ? 'VERIFIED' : 'UNKNOWN',
      detail: `${params.birth.birthPlace} · Độ chắc chắn giờ sinh: ${params.birth.timeCertainty}`,
    },
    {
      id: 'sys-tuvi',
      label: `Tử Vi: ${params.tuVi.cucName}`,
      type: 'SymbolicSystem',
      epistemicClass: 'SYMBOLIC',
      detail: `Mệnh tại ${params.tuVi.menhBranchName} · Thân tại ${params.tuVi.thanBranchName}`,
    },
    {
      id: 'sys-battu',
      label: `Bát Tự: ${params.batTu.dayMaster.stemName} (${params.batTu.dayMaster.element})`,
      type: 'SymbolicSystem',
      epistemicClass: 'SYMBOLIC',
      detail: `Nhật chủ ${params.batTu.dayMaster.strengthEstimate} · ${params.batTu.solarTermAtBirth}`,
    },
    {
      id: 'sys-astro',
      label: `Chiêm tinh: ${params.natal.sunSign.nameVi} / ${params.natal.moonSign.nameVi}`,
      type: 'AstrologyRule',
      epistemicClass: 'SYMBOLIC',
      detail: `Cung Mọc: ${params.natal.ascendant.sign.nameVi} · Whole Sign`,
    },
    {
      id: 'sys-num',
      label: `Thần số: Chủ đạo ${params.numerology.lifePath}`,
      type: 'SymbolicSystem',
      epistemicClass: 'SYMBOLIC',
      detail: `Năm cá nhân: ${params.numerology.personalYear}`,
    },
    {
      id: 'model-v1',
      label: 'ODF Engine v1.0',
      type: 'ModelVersion',
      epistemicClass: 'VERIFIED',
      detail: 'Tách biệt 5 lớp: Symbolic, Human Intelligence, Life Cycle, Scenario, Verification.',
    },
  ];

  const edges: KnowledgeEdge[] = [
    { id: 'e1', source: 'birth', target: 'user', relation: 'SUPPORTS' },
    { id: 'e2', source: 'sys-tuvi', target: 'birth', relation: 'DERIVED_FROM' },
    { id: 'e3', source: 'sys-battu', target: 'birth', relation: 'DERIVED_FROM' },
    { id: 'e4', source: 'sys-astro', target: 'birth', relation: 'DERIVED_FROM' },
    { id: 'e5', source: 'sys-num', target: 'birth', relation: 'DERIVED_FROM' },
    { id: 'e6', source: 'sys-battu', target: 'sys-astro', relation: 'CORRELATES_WITH' },
  ];

  if (params.bigFive) {
    nodes.push({
      id: 'psych-bf',
      label: `Big Five (Tận tâm ${params.bigFive.conscientiousness})`,
      type: 'PsychologyTrait',
      epistemicClass: 'HYPOTHESIS',
      detail: `Cởi mở ${params.bigFive.openness} · Hướng ngoại ${params.bigFive.extraversion} · Dễ chịu ${params.bigFive.agreeableness}`,
    });
    edges.push({ id: 'e-bf', source: 'psych-bf', target: 'user', relation: 'SUPPORTS' });
  }

  if (params.behavior) {
    nodes.push({
      id: 'beh-1',
      label: `Hành vi: Kỷ luật ${params.behavior.disciplineScore}/10`,
      type: 'Behavior',
      epistemicClass: 'HYPOTHESIS',
      detail: `Ra quyết định: ${params.behavior.decisionStyle} · Tài chính: ${params.behavior.financialHabit}`,
    });
    edges.push({ id: 'e-beh', source: 'beh-1', target: 'user', relation: 'SUPPORTS' });
  }

  params.predictions.slice(0, 4).forEach((pred, idx) => {
    const pid = `pred-${idx}`;
    nodes.push({
      id: pid,
      label: `Dự báo ${Math.round(pred.predictionProbability * 100)}%`,
      type: 'Prediction',
      epistemicClass: 'PROBABILISTIC',
      detail: pred.targetEvent.slice(0, 90),
    });
    edges.push({ id: `e-pm-${idx}`, source: pid, target: 'model-v1', relation: 'DERIVED_FROM' });
    if (params.behavior) {
      edges.push({ id: `e-pb-${idx}`, source: 'beh-1', target: pid, relation: 'PREDICTS' });
    }
    if (pred.outcome && pred.outcome.status !== 'INSUFFICIENT_DATA') {
      const oid = `out-${idx}`;
      nodes.push({
        id: oid,
        label: pred.outcome.status === 'SUCCEEDED' ? 'Đã xảy ra' : 'Không xảy ra',
        type: 'Outcome',
        epistemicClass: 'VERIFIED',
        detail: pred.outcome.observedResult,
      });
      edges.push({
        id: `e-po-${idx}`,
        source: pid,
        target: oid,
        relation: pred.outcome.status === 'SUCCEEDED' ? 'VERIFIED_BY' : 'INVALIDATED_BY',
      });
    }
  });

  return { nodes, edges };
}

export function build12LifeCategories(params: {
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive?: BigFiveScores | null;
  behavior?: BehaviorProfile | null;
  predictions: PredictionRecord[];
}): LifeCategoryReport[] {
  const menhPalace = params.tuVi.palaces.find((p) => p.isMenh);
  const quanPalace = params.tuVi.palaces.find((p) => p.palaceName === 'Quan Lộc');
  const taiPalace = params.tuVi.palaces.find((p) => p.palaceName === 'Tài Bạch');
  const phuThePalace = params.tuVi.palaces.find((p) => p.palaceName === 'Phu Thê');
  const phucDucPalace = params.tuVi.palaces.find((p) => p.palaceName === 'Phúc Đức');
  const noBocPalace = params.tuVi.palaces.find((p) => p.palaceName === 'Nô Bộc');

  const menhStars = menhPalace?.stars.map((s) => s.name).join(', ') || 'Chưa xác định';
  const quanStars = quanPalace?.stars.map((s) => s.name).join(', ') || 'Vô chính diệu';
  const taiStars = taiPalace?.stars.map((s) => s.name).join(', ') || 'Vô chính diệu';
  const phuTheStars = phuThePalace?.stars.map((s) => s.name).join(', ') || 'Vô chính diệu';
  const uncertain = params.birth.timeCertainty === 'exact' ? 'MEDIUM' : 'HIGH';

  const bigFiveLine = params.bigFive
    ? `Kết quả tự đánh giá Big Five ghi nhận Tận tâm ${params.bigFive.conscientiousness}/100, Cởi mở ${params.bigFive.openness}/100, Hướng ngoại ${params.bigFive.extraversion}/100.`
    : 'Chưa hoàn thành bảng khảo sát Big Five (dữ liệu tâm lý đang ở trạng thái UNKNOWN).';

  const revision = [{ date: params.birth.updatedAt.slice(0, 10), note: 'Khởi tạo phân tích tự động từ hồ sơ sinh.' }];

  return [
    {
      id: 'ban-menh', index: 1, titleVi: 'Bản mệnh', titleEn: 'Core Identity',
      epistemicClass: 'SYMBOLIC',
      overview: `Tổng hợp biểu tượng từ Mệnh ${params.tuVi.menhBranchName} (${menhStars}), Nhật chủ ${params.batTu.dayMaster.stemName} (${params.batTu.dayMaster.element}) và Mặt Trời ${params.natal.sunSign.nameVi}.`,
      detailedAnalysis: `Trong hệ Tử Vi, cung Mệnh đóng tại ${params.tuVi.menhBranchName} thuộc ${params.tuVi.cucName}. Ở Bát Tự, Nhật chủ ${params.batTu.dayMaster.stemName} hành ${params.batTu.dayMaster.element} được ước tính mức ${params.batTu.dayMaster.strengthEstimate} (${params.batTu.dayMaster.strengthScore}/100 theo trọng số quy ước). Phương Tây đặt Mặt Trời tại ${params.natal.sunSign.nameVi} và Cung Mọc tại ${params.natal.ascendant.sign.nameVi}.`,
      inputsUsed: ['Ngày/giờ/nơi sinh', 'Múi giờ UTC+' + params.birth.timezoneOffsetHours],
      methodsUsed: ['Tử Vi Nam Phái', 'Bát Tự Tử Bình', 'Chiêm tinh Tropical'],
      strengths: [`Tư duy biểu tượng gắn với Số chủ đạo ${params.numerology.lifePath}`, `Nhật chủ ${params.batTu.dayMaster.element} giúp định vị rõ chủ đề cân bằng năng lượng`],
      limitations: ['Hệ thống biểu tượng không quyết định giới hạn năng lực thực tế'],
      opportunities: ['Dùng ngôn ngữ biểu tượng để đặt câu hỏi tự phản chiếu sâu sắc hơn'],
      risks: ['Tránh hiệu ứng Barnum — đọc các mô tả chung như sự khẳng định tuyệt đối'],
      assumptions: [`Giờ sinh độ chắc chắn: ${params.birth.timeCertainty}`],
      uncertaintyLevel: uncertain,
      actionRecommendations: ['Hoàn thiện bài khảo sát Big Five và theo dõi hành vi thực tế 30 ngày để đối chiếu.'],
      revisionHistory: revision,
    },
    {
      id: 'tinh-cach', index: 2, titleVi: 'Tính cách', titleEn: 'Personality',
      epistemicClass: params.bigFive ? 'HYPOTHESIS' : 'SYMBOLIC',
      overview: `${bigFiveLine} Kết hợp biểu tượng Mặt Trăng ${params.natal.moonSign.nameVi} và Thần số Biểu đạt ${params.numerology.expressionNumber}.`,
      detailedAnalysis: `Tâm lý học thực nghiệm ưu tiên hành vi quan sát được và bảng đánh giá chuẩn hóa thay vì ngày sinh. ${params.bigFive ? `Với điểm Dễ chịu ${params.bigFive.agreeableness}/100 và Nhạy cảm cảm xúc ${params.bigFive.neuroticism}/100, bạn có thể theo dõi cách phản ứng trước áp lực công việc.` : 'Hãy hoàn tất khảo sát trong mục Phân tích tâm lý để bổ sung lớp dữ liệu thực tế.'}`,
      inputsUsed: ['Khảo sát Big Five', 'Mặt Trời / Mặt Trăng / Cung Mọc', 'Tên chuẩn hóa Latinh'],
      methodsUsed: ['Big Five (mini-15)', 'Western Astrology', 'Numerology'],
      strengths: ['Đối chiếu chéo giữa tự nhận thức thực tế và ngôn ngữ biểu tượng'],
      limitations: ['Bảng sàng lọc 15 mục không thay thế đánh giá tâm lý lâm sàng'],
      opportunities: ['Nhận diện thói quen cảm xúc lặp lại trong tình huống áp lực'],
      risks: ['Thiên kiến xác nhận khi tự gán nhãn tính cách cố định'],
      assumptions: ['Phản hồi tự đánh giá phản ánh trung thực bối cảnh 3 tháng gần đây'],
      uncertaintyLevel: params.bigFive ? 'MEDIUM' : 'HIGH',
      actionRecommendations: ['Ghi nhật ký 3 tình huống ra quyết định mỗi tuần để kiểm chứng giả thuyết tính cách.'],
      revisionHistory: revision,
    },
    {
      id: 'tai-van', index: 3, titleVi: 'Tài vận', titleEn: 'Financial Outlook',
      epistemicClass: params.behavior ? 'HYPOTHESIS' : 'SYMBOLIC',
      overview: `Cung Tài Bạch mang nhóm sao ${taiStars}. Thói quen tài chính thực tế: ${params.behavior?.financialHabit ?? 'chưa cập nhật'}.`,
      detailedAnalysis: `Nền tảng dự báo tài chính thực tế dựa trên thu nhập, tỷ lệ tiết kiệm, quỹ dự phòng và quản trị rủi ro — tuyệt đối không đưa ngày sinh hay ngũ hành vào mô hình dự báo lợi nhuận. Dữ liệu huyền học tại cung Tài Bạch chỉ gợi ý phong cách chi tiêu và thái độ trước cơ hội để tự chiêm nghiệm.`,
      inputsUsed: ['Hành vi tài chính tự khai', 'Cung Tài Bạch Tử Vi', 'Bát Tự Thập Thần'],
      methodsUsed: ['Phân tích hành vi tài chính', 'Tử Vi Đẩu Số (biểu tượng)'],
      strengths: ['Nhắc nhở tách bạch cảm xúc biểu tượng khỏi quyết định tài chính'],
      limitations: ['Không có dữ liệu dòng tiền thực tế để định lượng xác suất lợi nhuận'],
      opportunities: ['Thiết lập mục tiêu tài chính có thời hạn và ghi vào Prediction Ledger để kiểm chứng'],
      risks: ['Tuyệt đối không vay nợ hoặc đầu tư mạo hiểm chỉ dựa trên ngày tốt hay lá số'],
      assumptions: ['Chưa kết nối dữ liệu thu chi thực tế'],
      uncertaintyLevel: 'HIGH',
      actionRecommendations: ['Xây dựng quỹ dự phòng 6 tháng và theo dõi ngân sách hàng tuần.', 'Tạo dự báo xác suất định lượng cho mục tiêu tiết kiệm quý tới.'],
      revisionHistory: revision,
    },
    {
      id: 'su-nghiep', index: 4, titleVi: 'Sự nghiệp', titleEn: 'Career Path',
      epistemicClass: params.behavior ? 'HYPOTHESIS' : 'SYMBOLIC',
      overview: `Cung Quan Lộc (${quanStars}) đối chiếu với Thiên Đỉnh (MC) tại ${params.natal.midheaven.sign.nameVi} và năng lực thực tế.`,
      detailedAnalysis: `Các mục tiêu sự nghiệp đã khai báo: ${params.birth.currentGoals.join(', ') || 'chưa xác định'}. Kết hợp góc nhìn biểu tượng từ đại vận Bát Tự hiện tại và dữ liệu kỹ năng (${params.behavior?.primarySkills.join(', ') || 'cần bổ sung'}).`,
      inputsUsed: ['Mục tiêu cá nhân', 'Kỹ năng tự khai', 'Cung Quan Lộc', 'MC Chiêm tinh'],
      methodsUsed: ['Capability Intelligence', 'Tử Vi', 'Western Astrology'],
      strengths: ['Có thể lượng hóa tiến độ sự nghiệp theo từng quý'],
      limitations: ['Thiếu biến số thị trường lao động và ngành nghề cụ thể'],
      opportunities: ['Chọn 1–2 kỹ năng lõi tạo lợi thế cạnh tranh đo được trong 90 ngày'],
      risks: ['Phân tán nguồn lực vào quá nhiều mục tiêu song song'],
      assumptions: ['Người dùng duy trì tối thiểu 5–8 giờ phát triển chuyên môn mỗi tuần'],
      uncertaintyLevel: 'MEDIUM',
      actionRecommendations: ['Xác định KPI sự nghiệp cụ thể cho 90 ngày và khóa dự báo trong sổ cái kiểm chứng.'],
      revisionHistory: revision,
    },
    {
      id: 'tinh-duyen', index: 5, titleVi: 'Tình duyên', titleEn: 'Relationships',
      epistemicClass: 'SYMBOLIC',
      overview: `Cung Phu Thê có nhóm sao ${phuTheStars}; Sao Kim (Venus) tại ${params.natal.planets.find((p) => p.id === 'venus')?.sign.nameVi ?? '—'}.`,
      detailedAnalysis: `Phong cách giao tiếp và ranh giới cá nhân (${params.behavior?.socialBoundaryStyle ?? 'chưa cập nhật'}) quyết định chất lượng mối quan hệ thực tế nhiều hơn bất kỳ cung hoàng đạo hay tuổi hợp khắc nào. Nền tảng không gán nhãn tiêu cực hay dự đoán sự phản bội từ ngày sinh.`,
      inputsUsed: ['Ranh giới cá nhân', 'Cung Phu Thê', 'Vị trí Sao Kim & Mặt Trăng'],
      methodsUsed: ['Social Relationship Intelligence', 'Tử Vi', 'Chiêm tinh'],
      strengths: ['Tập trung vào kỹ năng giao tiếp và thấu hiểu nhu cầu đôi bên'],
      limitations: ['Không có dữ liệu từ phía đối tác để đánh giá tương tác hai chiều'],
      opportunities: ['Thực hành lắng nghe chủ động và thỏa thuận kỳ vọng rõ ràng'],
      risks: ['Quy chụp hành vi người khác chỉ dựa vào cung mệnh'],
      assumptions: ['Chất lượng quan hệ phụ thuộc chủ yếu vào hành vi giao tiếp nhất quán'],
      uncertaintyLevel: 'HIGH',
      actionRecommendations: ['Xác định 3 giá trị cốt lõi và ranh giới không thể thương lượng trong mối quan hệ.'],
      revisionHistory: revision,
    },
    {
      id: 'gia-dao', index: 6, titleVi: 'Gia đạo', titleEn: 'Family & Home',
      epistemicClass: 'SYMBOLIC',
      overview: `Tham chiếu cung Điền Trạch và Phụ Mẫu trong Tử Vi cùng hướng nhà Bát Trạch làm góc nhìn văn hóa.`,
      detailedAnalysis: `Sự ổn định gia đạo được bồi đắp qua đối thoại định kỳ, phân chia trách nhiệm công bằng và không gian sống an toàn, thông thoáng ánh sáng tự nhiên.`,
      inputsUsed: ['Cung Phụ Mẫu / Điền Trạch', 'Bát Trạch Phong Thủy'],
      methodsUsed: ['Tử Vi Đẩu Số', 'Bát Trạch (tham khảo văn hóa)'],
      strengths: ['Nhìn nhận gia đình theo cả yếu tố tinh thần lẫn công năng không gian sống'],
      limitations: ['Không đánh giá được động lực nội bộ gia đình khi thiếu thông tin thực tế'],
      opportunities: ['Duy trì thời gian kết nối chất lượng không màn hình mỗi tuần'],
      risks: ['Áp dụng quy tắc phong thủy máy móc gây căng thẳng không cần thiết'],
      assumptions: ['Hài hòa gia đạo cần sự chủ động từ các thành viên'],
      uncertaintyLevel: 'HIGH',
      actionRecommendations: ['Ưu tiên cải thiện ánh sáng, thông gió và trật tự sinh hoạt trước khi xét yếu tố biểu tượng.'],
      revisionHistory: revision,
    },
    {
      id: 'quy-nhan', index: 7, titleVi: 'Quý nhân', titleEn: 'Mentors & Support',
      epistemicClass: 'SYMBOLIC',
      overview: `Gợi mở từ vị trí Tả Phù, Hữu Bật, Thiên Khôi/Việt và nhà 11 trong biểu đồ chiêm tinh.`,
      detailedAnalysis: `Trong khoa học xã hội, "quý nhân" thực tế hình thành từ mạng lưới tin cậy (social capital): người cố vấn chuyên môn, đồng nghiệp giữ cam kết và cộng đồng cùng chuẩn mực đạo đức.`,
      inputsUsed: ['Cung Nô Bộc', 'Hành vi xã hội'],
      methodsUsed: ['Social Relationship Intelligence', 'Tử Vi Đẩu Số'],
      strengths: ['Biến khái niệm biểu tượng thành chiến lược xây dựng mạng lưới thực chất'],
      limitations: ['Không thể tiên đoán cụ thể ai sẽ giúp đỡ dựa trên ngày sinh'],
      opportunities: ['Chủ động chia sẻ giá trị và giữ uy tín cam kết với người cố vấn'],
      risks: ['Thụ động chờ đợi may mắn từ bên ngoài'],
      assumptions: ['Chất lượng kết nối tỷ lệ với sự chủ động và độ tin cậy'],
      uncertaintyLevel: 'HIGH',
      actionRecommendations: ['Kết nối và trao đổi định kỳ với ít nhất 2 người đi trước trong lĩnh vực mục tiêu.'],
      revisionHistory: revision,
    },
    {
      id: 'quan-he-xa-hoi', index: 8, titleVi: 'Quan hệ xã hội và rủi ro', titleEn: 'Social Network & Boundaries',
      epistemicClass: 'HYPOTHESIS',
      overview: `Cung Nô Bộc mang ${noBocPalace?.stars.map((s) => s.name).join(', ') || 'các phụ tinh'}; nhấn mạnh ranh giới hành vi quan sát được.`,
      detailedAnalysis: `Thiên Mệnh AI nghiêm cấm gán nhãn người khác là "tiểu nhân" hay "nguy hiểm" dựa trên ngày sinh, cung hoàng đạo hoặc diện mạo. Đánh giá rủi ro quan hệ phải dựa trên bằng chứng hành vi: giữ lời hứa, minh bạch tài chính và tôn trọng ranh giới.`,
      inputsUsed: ['Phong cách ranh giới cá nhân', 'Nguyên tắc đạo đức hệ thống'],
      methodsUsed: ['Behavior Intelligence', 'Critical Thinking Audit'],
      strengths: ['Bảo vệ người dùng khỏi thiên kiến quy chụp'],
      limitations: ['Phụ thuộc vào thông tin quan sát thực tế do người dùng ghi nhận'],
      opportunities: ['Sử dụng checklist đánh giá cam kết trước khi hợp tác lớn'],
      risks: ['Ra quyết định hợp tác theo cảm tính mà thiếu văn bản rõ ràng'],
      assumptions: ['Quan hệ bền vững dựa trên minh bạch và có qua có lại'],
      uncertaintyLevel: 'MEDIUM',
      actionRecommendations: ['Luôn văn bản hóa các thỏa thuận tài chính hoặc hợp tác quan trọng.'],
      revisionHistory: revision,
    },
    {
      id: 'noi-tam', index: 9, titleVi: 'Sức mạnh nội tâm', titleEn: 'Inner Resilience',
      epistemicClass: params.behavior ? 'HYPOTHESIS' : 'SYMBOLIC',
      overview: `Cung Phúc Đức (${phucDucPalace?.stars.map((s) => s.name).join(', ') || 'chính/phụ tinh'}) kết hợp chỉ số phục hồi ${params.behavior?.resilienceScore ?? '—'}/10.`,
      detailedAnalysis: `Khả năng phục hồi tâm lý được nuôi dưỡng từ giấc ngủ, vận động, mạng lưới hỗ trợ và kỹ năng điều tiết cảm xúc. Nếu gặp căng thẳng kéo dài, hãy tham khảo chuyên gia tâm lý hoặc y tế thay vì nội dung huyền học.`,
      inputsUsed: ['Điểm phục hồi tự đánh giá', 'Cung Phúc Đức', 'Mặt Trăng'],
      methodsUsed: ['Psychology Intelligence', 'Tử Vi'],
      strengths: ['Tập trung vào hành vi tự chăm sóc chủ động'],
      limitations: ['Không thay thế tư vấn sức khỏe tâm thần chuyên môn'],
      opportunities: ['Duy trì 15 phút phản tỉnh mỗi tối để nhận diện sớm căng thẳng'],
      risks: ['Chịu đựng áp lực quá tải trong thời gian dài'],
      assumptions: ['Người dùng tự theo dõi mức năng lượng thực tế hàng tuần'],
      uncertaintyLevel: 'MEDIUM',
      actionRecommendations: ['Thiết lập lịch nghỉ phục hồi cố định sau mỗi giai đoạn dự án cao điểm.'],
      revisionHistory: revision,
    },
    {
      id: 'van-han-rui-ro', index: 10, titleVi: 'Vận hạn và phòng ngừa rủi ro', titleEn: 'Risk Management & Cycles',
      epistemicClass: 'SYMBOLIC',
      overview: `Lưu niên ${params.batTu.currentYearPillar.year} (${params.batTu.currentYearPillar.canChi}) và các góc chiếu quá cảnh hiện tại.`,
      detailedAnalysis: `Thiên Mệnh AI không dùng nỗi sợ về "tam tai", "hạn nặng" hay lời tiên đoán tai họa để tạo sự lệ thuộc. Thay vào đó, mọi chu kỳ biến động được chuyển thành quy trình quản trị rủi ro chủ động: dự phòng tài chính, kiểm tra sức khỏe định kỳ và đánh giá đa kịch bản.`,
      inputsUsed: ['Lưu niên Bát Tự', 'Transits Chiêm tinh hiện tại'],
      methodsUsed: ['Cross-System Symbolic Synthesis', 'Quản trị rủi ro'],
      strengths: ['Chuyển hóa tâm lý lo âu thành danh mục phòng ngừa cụ thể'],
      limitations: ['Biến cố ngẫu nhiên không thể suy ra từ lịch sinh'],
      opportunities: ['Xây dựng kế hoạch dự phòng (Adverse Scenario) cho mục tiêu trọng điểm'],
      risks: ['Tự kỷ ám thị tiêu cực khi đọc thông tin vận hạn gây sợ hãi'],
      assumptions: ['Chủ động phòng ngừa giúp giảm đáng kể tác động tiêu cực'],
      uncertaintyLevel: 'HIGH',
      actionRecommendations: ['Rà soát bảo hiểm, quỹ dự phòng và sức khỏe định kỳ 6 tháng/lần.'],
      revisionHistory: revision,
    },
    {
      id: 'buoc-ngoat', index: 11, titleVi: 'Bước ngoặt cuộc đời', titleEn: 'Life Turning Points',
      epistemicClass: 'SYMBOLIC',
      overview: `Các chặng Đại vận 10 năm trong Bát Tự (khởi từ ${params.batTu.luckPillars[0]?.startAge ?? 1} tuổi) và chu kỳ Năm cá nhân ${params.numerology.personalYear}.`,
      detailedAnalysis: `Các mốc chuyển giao chu kỳ được trình bày như khung thời gian nhắc bạn nhìn lại mục tiêu dài hạn, kỹ năng và hoàn cảnh sống — không phải thời điểm định mệnh bắt buộc xảy ra biến cố.`,
      inputsUsed: ['8 chặng Đại vận Bát Tự', 'Chu kỳ 9 năm Thần số học'],
      methodsUsed: ['Life Cycle Map (ODF Layer 3)'],
      strengths: ['Giúp suy nghĩ theo tầm nhìn 5–10 năm thay vì ngắn hạn'],
      limitations: ['Bước ngoặt thực tế thường xuất phát từ quyết định và cơ hội môi trường'],
      opportunities: ['Dùng mỗi đầu năm cá nhân để kiểm toán lại mục tiêu sống'],
      risks: ['Trì hoãn quyết định đúng đắn chỉ để "chờ qua năm hạn"'],
      assumptions: ['Chưa ghi nhận đầy đủ lịch sử các sự kiện đời sống đã qua'],
      uncertaintyLevel: 'HIGH',
      actionRecommendations: ['Cập nhật lại mục tiêu dài hạn mỗi khi hoàn cảnh nghề nghiệp hoặc gia đình thay đổi.'],
      revisionHistory: revision,
    },
    {
      id: 'tuong-lai-kich-ban', index: 12, titleVi: 'Tương lai và các kịch bản', titleEn: 'Future Scenarios & Forecasts',
      epistemicClass: 'PROBABILISTIC',
      overview: `Hiện có ${params.predictions.length} dự báo xác suất được khóa trong Prediction Ledger với mã băm toàn vẹn.`,
      detailedAnalysis: `Tương lai được mô hình hóa theo 3 kịch bản (Optimistic, Baseline, Adverse) dựa trên biến số cá nhân và bối cảnh thực tế P(Y | X, C, M). Hiệu quả mô hình chỉ được kết luận thông qua Brier Score, Log Loss và đường cong Calibration trên các dự báo đã đến hạn xác minh.`,
      inputsUsed: ['Prediction Ledger', 'Giả định thực nghiệm', 'Mức độ bất định'],
      methodsUsed: ['Probability Forecast Engine', 'Prediction Verification Engine'],
      strengths: ['Có thể kiểm chứng sai số thực tế và cải thiện theo thời gian'],
      limitations: ['Cần tích lũy đủ số lượng mẫu xác minh (n ≥ 20–30) để có ý nghĩa thống kê'],
      opportunities: ['Chủ động điều chỉnh hành động khi các tín hiệu cảnh báo kịch bản Adverse xuất hiện'],
      risks: ['Quá tự tin vào xác suất chủ quan khi chưa hiệu chuẩn'],
      assumptions: ['Mọi dự báo đã khóa đều không được chỉnh sửa hoặc xóa sau khi tạo'],
      uncertaintyLevel: 'MEDIUM',
      actionRecommendations: ['Mở mục Dự báo tương lai để thiết lập kịch bản quý tới và khóa vào sổ cái.'],
      revisionHistory: revision,
    },
  ];
}
