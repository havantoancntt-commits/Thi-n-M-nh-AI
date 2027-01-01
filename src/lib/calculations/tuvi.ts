/**
 * Deterministic Tử Vi Đẩu Số Chart Generator.
 * School: Nam Phái phổ thông (Vietnamese lunar calendar UTC+7, standard 12-palace & 14-main-star rules).
 * Strictly classified as SYMBOLIC cultural heritage analysis.
 */

import {
  EARTHLY_BRANCHES,
  HEAVENLY_STEMS,
  convertLunarToSolar,
  convertSolarToLunar,
  getHourBranchIndex,
  getNapAm,
  getStemBranchLabel,
  getYearStemBranchByLunar,
} from './calendar';
import type { BirthProfile } from '../types';

export const PALACE_NAMES = [
  'Mệnh', 'Phụ Mẫu', 'Phúc Đức', 'Điền Trạch',
  'Quan Lộc', 'Nô Bộc', 'Thiên Di', 'Tật Ách',
  'Tài Bạch', 'Tử Tức', 'Phu Thê', 'Huynh Đệ',
] as const;

export interface TuViStar {
  name: string;
  group: 'Chính tinh' | 'Phụ tinh' | 'Tứ hóa';
  nature: 'Cát' | 'Trung tính' | 'Cần lưu ý';
  note: string;
}

export interface TuViPalace {
  branchIdx: number;
  branchName: string;
  palaceName: string;
  isMenh: boolean;
  isThan: boolean;
  majorLimitStartAge: number;
  trangSinhStage: string;
  stars: TuViStar[];
  themeSummary: string;
}

export interface TuViChart {
  school: string;
  epistemicClass: 'SYMBOLIC';
  lunarDateLabel: string;
  yearCanChi: string;
  napAm: string;
  amDuongLabel: string;
  cucName: string;
  cucNumber: 2 | 3 | 4 | 5 | 6;
  menhBranchName: string;
  thanBranchName: string;
  tuViStarBranchName: string;
  chuMenhStar: string;
  chuThanStar: string;
  tamPhuongTuChinh: { role: string; palaceName: string; branchName: string; mainStars: string[] }[];
  tuHoa: { label: string; star: string }[];
  palaces: TuViPalace[]; // ordered by branch index 0..11 (Tý..Hợi)
  annualLimitBranch: string;
  notes: string[];
  ruleSource: string;
}

const NAP_AM_ELEMENT_TO_CUC: Record<string, { name: string; num: 2 | 3 | 4 | 5 | 6 }> = {
  Thủy: { name: 'Thủy Nhị Cục', num: 2 },
  Mộc: { name: 'Mộc Tam Cục', num: 3 },
  Kim: { name: 'Kim Tứ Cục', num: 4 },
  Thổ: { name: 'Thổ Ngũ Cục', num: 5 },
  Hỏa: { name: 'Hỏa Lục Cục', num: 6 },
};

function getCucFromMenhCanChi(menhStem: number, menhBranch: number): { name: string; num: 2 | 3 | 4 | 5 | 6 } {
  const napAm = getNapAm(menhStem, menhBranch);
  const tokens = napAm.trim().split(/\s+/);
  const element = tokens[tokens.length - 1] ?? 'Thủy';
  return NAP_AM_ELEMENT_TO_CUC[element] ?? { name: 'Thủy Nhị Cục', num: 2 };
}

const TU_HOA_TABLE: Record<number, [string, string, string, string]> = {
  0: ['Liêm Trinh', 'Phá Quân', 'Vũ Khúc', 'Thái Dương'], // Giáp
  1: ['Thiên Cơ', 'Thiên Lương', 'Tử Vi', 'Thái Âm'],     // Ất
  2: ['Thiên Đồng', 'Thiên Cơ', 'Văn Xương', 'Liêm Trinh'], // Bính
  3: ['Thái Âm', 'Thiên Đồng', 'Thiên Cơ', 'Cự Môn'],     // Đinh
  4: ['Tham Lang', 'Thái Âm', 'Hữu Bật', 'Thiên Cơ'],     // Mậu
  5: ['Vũ Khúc', 'Tham Lang', 'Thiên Lương', 'Văn Khúc'], // Kỷ
  6: ['Thái Dương', 'Vũ Khúc', 'Thái Âm', 'Thiên Đồng'],  // Canh
  7: ['Cự Môn', 'Thái Dương', 'Văn Khúc', 'Văn Xương'],   // Tân
  8: ['Thiên Lương', 'Tử Vi', 'Tả Phù', 'Vũ Khúc'],       // Nhâm
  9: ['Phá Quân', 'Cự Môn', 'Thái Âm', 'Tham Lang'],      // Quý
};

const PALACE_THEMES: Record<string, string> = {
  'Mệnh': 'Biểu tượng khuynh hướng cốt lõi, cách nhìn nhận bản thân và phong cách hành động.',
  'Phụ Mẫu': 'Góc nhìn biểu tượng về nền tảng gia đình, người hướng dẫn và bối cảnh giáo dục.',
  'Phúc Đức': 'Đời sống tinh thần, nội lực phục hồi và giá trị truyền thống.',
  'Điền Trạch': 'Không gian sống, sự ổn định vật chất và môi trường sinh hoạt.',
  'Quan Lộc': 'Định hướng sự nghiệp, vai trò công việc và phong cách thực thi mục tiêu.',
  'Nô Bộc': 'Mạng lưới đồng hành, cộng sự và cách xây dựng ranh giới xã hội.',
  'Thiên Di': 'Cách tương tác với môi trường bên ngoài, thích ứng khi di chuyển hoặc đổi mới.',
  'Tật Ách': 'Lưu ý cân bằng nhịp sống và phục hồi năng lượng (không thay thế chẩn đoán y khoa).',
  'Tài Bạch': 'Tư duy quản trị nguồn lực, tích lũy và thái độ trước cơ hội tài chính.',
  'Tử Tức': 'Tư duy nuôi dưỡng, truyền thừa tri thức và sáng tạo thế hệ mới.',
  'Phu Thê': 'Cách giao tiếp, đồng hành và duy trì cam kết trong quan hệ thân thiết.',
  'Huynh Đệ': 'Mối liên kết ngang hàng với anh chị em và bạn bè đồng trang lứa.',
};

function findTuViBranch(lunarDay: number, cuc: 2 | 3 | 4 | 5 | 6): number {
  // Standard classical algorithm: find smallest q >= lunarDay divisible by cuc
  let add = 0;
  let total = lunarDay;
  while (total % cuc !== 0) {
    total += 1;
    add += 1;
  }
  const quotient = total / cuc;
  const baseIdx = (2 + quotient - 1) % 12; // start counting from Dần (2)
  if (add === 0) return baseIdx;
  return add % 2 === 0 ? (baseIdx + add) % 12 : (baseIdx - add + 12) % 12;
}

export function calculateTuVi(profile: BirthProfile, referenceYear = new Date().getFullYear()): TuViChart {
  const tz = profile.timezoneOffsetHours ?? 7;
  const lunar =
    profile.inputType === 'solar'
      ? convertSolarToLunar(profile.day, profile.month, profile.year, tz)
      : {
          day: profile.day,
          month: profile.month,
          year: profile.year,
          isLeap: Boolean(profile.isLunarLeapMonth),
          jd: 0,
        };

  if (profile.inputType === 'lunar') {
    const s = convertLunarToSolar(lunar.day, lunar.month, lunar.year, lunar.isLeap, tz);
    lunar.jd = convertSolarToLunar(s.day, s.month, s.year, tz).jd;
  }

  const yearSB = getYearStemBranchByLunar(lunar.year);
  const hourBranch = getHourBranchIndex(profile.hour);

  // An Mệnh: From Dần (2), count forward to lunarMonth, then backward to hourBranch
  const menhBranch = (2 + (lunar.month - 1) - hourBranch + 24) % 12;
  // An Thân: From Dần (2), count forward to lunarMonth, then forward to hourBranch
  const thanBranch = (2 + (lunar.month - 1) + hourBranch) % 12;

  // Determine Ngũ Hành Cục via Ngũ Hổ Độn on Mệnh Palace stem + Lục Thập Hoa Giáp Nạp Âm
  const firstMonthStem = ((yearSB.stem % 5) * 2 + 2) % 10;
  const menhOffsetFromDan = (menhBranch - 2 + 12) % 12;
  const menhStem = (firstMonthStem + menhOffsetFromDan) % 10;
  const cucInfo = getCucFromMenhCanChi(menhStem, menhBranch);

  const tuViBranch = findTuViBranch(lunar.day, cucInfo.num);
  // Thiên Phủ symmetry axis across Dần-Thân (2 + 2 = 4)
  const thienPhuBranch = (4 - tuViBranch + 12) % 12;

  const isYangYear = yearSB.stem % 2 === 0;
  const isClockwise =
    (profile.genderConvention === 'male' && isYangYear) ||
    (profile.genderConvention === 'female' && !isYangYear);
  const dir = isClockwise ? 1 : -1;

  // Vòng Tràng Sinh (12 classical stages anchored by Ngũ Hành Cục)
  const TRANG_SINH_STAGES = [
    'Tràng Sinh', 'Mộc Dục', 'Quan Đới', 'Lâm Quan',
    'Đế Vượng', 'Suy', 'Bệnh', 'Tử',
    'Mộ', 'Tuyệt', 'Thai', 'Dưỡng',
  ];
  // Thủy Nhị Cục & Thổ Ngũ Cục -> Thân (8); Mộc Tam Cục -> Hợi (11); Kim Tứ Cục -> Tỵ (5); Hỏa Lục Cục -> Dần (2)
  const TRANG_SINH_START: Record<number, number> = {
    2: 8, 5: 8, 3: 11, 4: 5, 6: 2,
  };
  const tsStart = TRANG_SINH_START[cucInfo.num] ?? 8;

  // Build 12 empty palaces indexed by Earthly Branch 0..11
  const palaces: TuViPalace[] = Array.from({ length: 12 }, (_, b) => {
    // Palace names arranged clockwise starting from Mệnh (Nam Phái: Mệnh → Phụ Mẫu → ... → Quan Lộc → ... → Tài Bạch → ... → Huynh Đệ)
    const palaceIdx = (b - menhBranch + 12) % 12;
    const stepsFromMenh = ((b - menhBranch) * dir + 24) % 12;
    const tsOffset = ((b - tsStart) * dir + 24) % 12;
    return {
      branchIdx: b,
      branchName: EARTHLY_BRANCHES[b],
      palaceName: PALACE_NAMES[palaceIdx],
      isMenh: b === menhBranch,
      isThan: b === thanBranch,
      majorLimitStartAge: cucInfo.num + stepsFromMenh * 10,
      trangSinhStage: TRANG_SINH_STAGES[tsOffset],
      stars: [],
      themeSummary: PALACE_THEMES[PALACE_NAMES[palaceIdx]] ?? '',
    };
  });

  const addStar = (branch: number, star: TuViStar) => {
    const idx = ((branch % 12) + 12) % 12;
    palaces[idx].stars.push(star);
  };

  // Tử Vi group (counter-clockwise offsets)
  addStar(tuViBranch, { name: 'Tử Vi', group: 'Chính tinh', nature: 'Cát', note: 'Sao trung tâm tượng trưng cho tổ chức, trách nhiệm và định hướng.' });
  addStar(tuViBranch - 1, { name: 'Thiên Cơ', group: 'Chính tinh', nature: 'Cát', note: 'Tư duy linh hoạt, phân tích và thích ứng.' });
  addStar(tuViBranch - 3, { name: 'Thái Dương', group: 'Chính tinh', nature: 'Cát', note: 'Tính chủ động, minh bạch và hướng ngoại.' });
  addStar(tuViBranch - 4, { name: 'Vũ Khúc', group: 'Chính tinh', nature: 'Trung tính', note: 'Tính kỷ luật, quản trị nguồn lực và thực tế.' });
  addStar(tuViBranch - 5, { name: 'Thiên Đồng', group: 'Chính tinh', nature: 'Cát', note: 'Hòa hợp, cảm xúc và khả năng làm mới.' });
  addStar(tuViBranch - 8, { name: 'Liêm Trinh', group: 'Chính tinh', nature: 'Trung tính', note: 'Nguyên tắc, ranh giới và năng lượng tập trung.' });

  // Thiên Phủ group (clockwise offsets)
  addStar(thienPhuBranch, { name: 'Thiên Phủ', group: 'Chính tinh', nature: 'Cát', note: 'Ổn định, bảo toàn và quản lý hệ thống.' });
  addStar(thienPhuBranch + 1, { name: 'Thái Âm', group: 'Chính tinh', nature: 'Cát', note: 'Nội tâm tinh tế, tích lũy và trực giác.' });
  addStar(thienPhuBranch + 2, { name: 'Tham Lang', group: 'Chính tinh', nature: 'Trung tính', note: 'Khám phá, giao tiếp và động lực đa dạng.' });
  addStar(thienPhuBranch + 3, { name: 'Cự Môn', group: 'Chính tinh', nature: 'Cần lưu ý', note: 'Tư duy phản biện, ngôn ngữ và kiểm chứng.' });
  addStar(thienPhuBranch + 4, { name: 'Thiên Tướng', group: 'Chính tinh', nature: 'Cát', note: 'Hỗ trợ, công bằng và phối hợp đội nhóm.' });
  addStar(thienPhuBranch + 5, { name: 'Thiên Lương', group: 'Chính tinh', nature: 'Cát', note: 'Kinh nghiệm, cố vấn và che chở tinh thần.' });
  addStar(thienPhuBranch + 6, { name: 'Thất Sát', group: 'Chính tinh', nature: 'Cần lưu ý', note: 'Quyết đoán, hành động nhanh và chịu áp lực.' });
  addStar(thienPhuBranch + 10, { name: 'Phá Quân', group: 'Chính tinh', nature: 'Cần lưu ý', note: 'Cải tổ, đổi mới và sẵn sàng tái cấu trúc.' });

  // Key auxiliary stars (Lục Cát: Tả Phù, Hữu Bật, Văn Xương, Văn Khúc, Thiên Khôi, Thiên Việt)
  addStar(4 + (lunar.month - 1), { name: 'Tả Phù', group: 'Phụ tinh', nature: 'Cát', note: 'Biểu tượng cho sự hỗ trợ từ môi trường.' });
  addStar(10 - (lunar.month - 1), { name: 'Hữu Bật', group: 'Phụ tinh', nature: 'Cát', note: 'Biểu tượng cho khả năng phối hợp.' });
  addStar(10 - hourBranch, { name: 'Văn Xương', group: 'Phụ tinh', nature: 'Cát', note: 'Tư duy học thuật và diễn đạt rõ ràng.' });
  addStar(4 + hourBranch, { name: 'Văn Khúc', group: 'Phụ tinh', nature: 'Cát', note: 'Cảm nhận nghệ thuật và sáng tạo.' });

  // Lộc Tồn, Kình Dương, Đà La (anchored by Year Stem)
  const LOC_TON_BRANCH: Record<number, number> = {
    0: 2, 1: 3, 2: 5, 3: 6, 4: 5, 5: 6, 6: 8, 7: 9, 8: 11, 9: 0,
  };
  const locTonBranch = LOC_TON_BRANCH[yearSB.stem] ?? 2;
  addStar(locTonBranch, { name: 'Lộc Tồn', group: 'Phụ tinh', nature: 'Cát', note: 'Tích lũy bền vững, sự cẩn trọng và nguồn lực.' });
  addStar(locTonBranch + 1, { name: 'Kình Dương', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Năng lượng sắc bén, quyết liệt; cần kiểm soát nóng vội.' });
  addStar(locTonBranch - 1, { name: 'Đà La', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Chậm chắc, dễ trì hoãn nếu thiếu mốc hành động.' });

  // Thiên Khôi & Thiên Việt (Quý Nhân theo Can năm sinh)
  const KHOI_VIET: Record<number, [number, number]> = {
    0: [1, 7], 4: [1, 7], 6: [1, 7],
    1: [0, 8], 5: [0, 8],
    2: [11, 9], 3: [11, 9],
    7: [6, 2],
    8: [3, 5], 9: [3, 5],
  };
  const [khoiB, vietB] = KHOI_VIET[yearSB.stem] ?? [1, 7];
  addStar(khoiB, { name: 'Thiên Khôi', group: 'Phụ tinh', nature: 'Cát', note: 'Cơ hội nâng đỡ, quý nhân hiển lộ.' });
  addStar(vietB, { name: 'Thiên Việt', group: 'Phụ tinh', nature: 'Cát', note: 'Sự trợ lực âm thầm và đúng thời điểm.' });

  // Thiên Mã, Đào Hoa, Hồng Loan, Thiên Hỷ (theo Chi năm sinh)
  const thienMaB = [2, 6, 10].includes(yearSB.branch) ? 8 : [8, 0, 4].includes(yearSB.branch) ? 2 : [5, 9, 1].includes(yearSB.branch) ? 11 : 5;
  const daoHoaB = [2, 6, 10].includes(yearSB.branch) ? 3 : [8, 0, 4].includes(yearSB.branch) ? 9 : [5, 9, 1].includes(yearSB.branch) ? 6 : 0;
  const hongLoanB = (3 - yearSB.branch + 12) % 12; // từ Mão (3) đếm nghịch
  const thienHyB = (hongLoanB + 6) % 12;
  addStar(thienMaB, { name: 'Thiên Mã', group: 'Phụ tinh', nature: 'Trung tính', note: 'Biểu tượng vận động, công tác xa và chuyển dịch.' });
  addStar(daoHoaB, { name: 'Đào Hoa', group: 'Phụ tinh', nature: 'Cát', note: 'Thẩm mỹ, sức hút và giao tiếp mềm dẻo.' });
  addStar(hongLoanB, { name: 'Hồng Loan', group: 'Phụ tinh', nature: 'Cát', note: 'Hòa khí, nhân duyên và sự đón nhận.' });
  addStar(thienHyB, { name: 'Thiên Hỷ', group: 'Phụ tinh', nature: 'Cát', note: 'Tin vui, tinh thần lạc quan và gắn kết.' });

  // Địa Không & Địa Kiếp (từ Hợi=11 theo giờ sinh)
  const diaKiepB = (11 + hourBranch) % 12;
  const diaKhongB = (11 - hourBranch + 12) % 12;
  addStar(diaKiepB, { name: 'Địa Kiếp', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Đột biến bất ngờ, cần dự phòng rủi ro cẩn trọng.' });
  addStar(diaKhongB, { name: 'Địa Không', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Tư duy khác lối mòn; tránh quyết định thiếu dữ kiện.' });

  const hoaStars = TU_HOA_TABLE[yearSB.stem];
  const hoaLabels = ['Hóa Lộc', 'Hóa Quyền', 'Hóa Khoa', 'Hóa Kỵ'] as const;
  const tuHoa = hoaLabels.map((label, i) => {
    const starName = hoaStars[i];
    const targetPalace = palaces.find((p) => p.stars.some((s) => s.name === starName));
    if (targetPalace) {
      targetPalace.stars.push({
        name: label,
        group: 'Tứ hóa',
        nature: label === 'Hóa Kỵ' ? 'Cần lưu ý' : 'Cát',
        note: `Biến hóa năng lượng gắn liền với sao ${starName}.`,
      });
    }
    return { label, star: starName };
  });

  // Chủ Mệnh (theo Chi cung Mệnh) & Chủ Thân (theo Chi năm sinh)
  const CHU_MENH_BY_BRANCH: string[] = [
    'Tham Lang', 'Cự Môn', 'Lộc Tồn', 'Văn Khúc', 'Liêm Trinh', 'Vũ Khúc',
    'Phá Quân', 'Vũ Khúc', 'Liêm Trinh', 'Văn Khúc', 'Lộc Tồn', 'Cự Môn',
  ];
  const CHU_THAN_BY_BRANCH: string[] = [
    'Linh Tinh', 'Thiên Tướng', 'Thiên Lương', 'Thiên Đồng', 'Văn Xương', 'Thiên Cơ',
    'Hỏa Tinh', 'Thiên Tướng', 'Thiên Lương', 'Thiên Đồng', 'Văn Xương', 'Thiên Cơ',
  ];
  const chuMenhStar = CHU_MENH_BY_BRANCH[menhBranch] ?? 'Tham Lang';
  const chuThanStar = CHU_THAN_BY_BRANCH[yearSB.branch] ?? 'Linh Tinh';

  // Tam Phương Tứ Chính của Cung Mệnh (Bản cung, Tài Bạch, Quan Lộc, Thiên Di)
  const tamPhuongBranches = [
    { role: 'Bản Cung (Mệnh)', b: menhBranch },
    { role: 'Tam Hợp (Quan Lộc)', b: (menhBranch + 4) % 12 },
    { role: 'Tam Hợp (Tài Bạch)', b: (menhBranch + 8) % 12 },
    { role: 'Đối Cung (Thiên Di)', b: (menhBranch + 6) % 12 },
  ];
  const tamPhuongTuChinh = tamPhuongBranches.map(({ role, b }) => {
    const pal = palaces[b];
    return {
      role,
      palaceName: pal.palaceName,
      branchName: pal.branchName,
      mainStars: pal.stars.filter((s) => s.group === 'Chính tinh').map((s) => s.name),
    };
  });

  const refYearSB = getYearStemBranchByLunar(referenceYear);
  const amDuongLabel = `${isYangYear ? 'Dương' : 'Âm'} ${profile.genderConvention === 'male' ? 'Nam' : 'Nữ'} (${isClockwise ? 'Thuận hành' : 'Nghịch hành'})`;

  const notes = [
    `Chuyển đổi lịch âm theo múi giờ UTC${tz >= 0 ? '+' : ''}${tz} (hiệu chỉnh Hồ Ngọc Đức / Jean Meeus).`,
    `Áp dụng quy ước Nam Phái phổ thông với 14 Chính Tinh, 15 Phụ Tinh trọng yếu (Lộc–Kình–Đà, Khôi–Việt, Mã, Đào–Hồng–Hỷ, Không–Kiếp, Tả–Hữu, Xương–Khúc), Vòng Tràng Sinh và Tứ Hóa theo Thiên Can năm sinh (${HEAVENLY_STEMS[yearSB.stem]}).`,
    'Lá số Tử Vi là hệ thống biểu tượng văn hóa phương Đông, không dùng để khẳng định chắc chắn sức khỏe, tuổi thọ hay số phận cố định.',
  ];
  if (profile.timeCertainty !== 'exact') {
    notes.push('Cảnh báo: Giờ sinh chưa xác định chắc chắn — vị trí cung Mệnh, Thân và phân bố 14 chính tinh có thể thay đổi sang giờ liền kề.');
  }

  return {
    school: 'Tử Vi Đẩu Số — Nam Phái Phổ Thông',
    epistemicClass: 'SYMBOLIC',
    lunarDateLabel: `${String(lunar.day).padStart(2, '0')}/${String(lunar.month).padStart(2, '0')}${lunar.isLeap ? ' (nhuận)' : ''}/${lunar.year} ÂL`,
    yearCanChi: getStemBranchLabel(yearSB.stem, yearSB.branch),
    napAm: getNapAm(yearSB.stem, yearSB.branch),
    amDuongLabel,
    cucName: cucInfo.name,
    cucNumber: cucInfo.num,
    menhBranchName: EARTHLY_BRANCHES[menhBranch],
    thanBranchName: EARTHLY_BRANCHES[thanBranch],
    tuViStarBranchName: EARTHLY_BRANCHES[tuViBranch],
    chuMenhStar,
    chuThanStar,
    tamPhuongTuChinh,
    tuHoa,
    palaces,
    annualLimitBranch: EARTHLY_BRANCHES[refYearSB.branch],
    notes,
    ruleSource: 'Tử Vi Đẩu Số Nam Phái (Mệnh/Thân/Cục/14 Chính Tinh/15 Phụ Tinh/Tràng Sinh/Tứ Hóa) · Lịch âm Việt Nam UTC+7',
  };
}
