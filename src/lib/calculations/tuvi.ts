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
  tuHoa: { label: string; star: string }[];
  palaces: TuViPalace[]; // ordered by branch index 0..11 (Tý..Hợi)
  annualLimitBranch: string;
  notes: string[];
  ruleSource: string;
}

const CUC_BY_STEM_BRANCH_GROUP: Record<string, { name: string; num: 2 | 3 | 4 | 5 | 6 }> = {
  '0_0': { name: 'Thủy Nhị Cục', num: 2 },
  '0_1': { name: 'Hỏa Lục Cục', num: 6 },
  '0_2': { name: 'Mộc Tam Cục', num: 3 },
  '1_0': { name: 'Hỏa Lục Cục', num: 6 },
  '1_1': { name: 'Thổ Ngũ Cục', num: 5 },
  '1_2': { name: 'Kim Tứ Cục', num: 4 },
  '2_0': { name: 'Thổ Ngũ Cục', num: 5 },
  '2_1': { name: 'Mộc Tam Cục', num: 3 },
  '2_2': { name: 'Thủy Nhị Cục', num: 2 },
  '3_0': { name: 'Mộc Tam Cục', num: 3 },
  '3_1': { name: 'Kim Tứ Cục', num: 4 },
  '3_2': { name: 'Hỏa Lục Cục', num: 6 },
  '4_0': { name: 'Kim Tứ Cục', num: 4 },
  '4_1': { name: 'Thủy Nhị Cục', num: 2 },
  '4_2': { name: 'Thổ Ngũ Cục', num: 5 },
};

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

  // Determine Ngũ Hành Cục via Ngũ Hổ Độn on Mệnh Palace stem
  const firstMonthStem = ((yearSB.stem % 5) * 2 + 2) % 10;
  const menhOffsetFromDan = (menhBranch - 2 + 12) % 12;
  const menhStem = (firstMonthStem + menhOffsetFromDan) % 10;
  const stemPair = menhStem % 5;
  const branchPair = Math.floor(menhBranch / 2) % 3;
  const cucInfo = CUC_BY_STEM_BRANCH_GROUP[`${stemPair}_${branchPair}`] ?? {
    name: 'Thủy Nhị Cục',
    num: 2 as const,
  };

  const tuViBranch = findTuViBranch(lunar.day, cucInfo.num);
  // Thiên Phủ symmetry axis across Dần-Thân (2 + 2 = 4)
  const thienPhuBranch = (4 - tuViBranch + 12) % 12;

  const isYangYear = yearSB.stem % 2 === 0;
  const isClockwise =
    (profile.genderConvention === 'male' && isYangYear) ||
    (profile.genderConvention === 'female' && !isYangYear);
  const dir = isClockwise ? 1 : -1;

  // Build 12 empty palaces indexed by Earthly Branch 0..11
  const palaces: TuViPalace[] = Array.from({ length: 12 }, (_, b) => {
    // Palace names arranged counter-clockwise starting from Mệnh
    const palaceIdx = (menhBranch - b + 12) % 12;
    const stepsFromMenh = ((b - menhBranch) * dir + 24) % 12;
    return {
      branchIdx: b,
      branchName: EARTHLY_BRANCHES[b],
      palaceName: PALACE_NAMES[palaceIdx],
      isMenh: b === menhBranch,
      isThan: b === thanBranch,
      majorLimitStartAge: cucInfo.num + stepsFromMenh * 10,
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

  // Key auxiliary stars (Tả Phù, Hữu Bật, Văn Xương, Văn Khúc)
  addStar(4 + (lunar.month - 1), { name: 'Tả Phù', group: 'Phụ tinh', nature: 'Cát', note: 'Biểu tượng cho sự hỗ trợ từ môi trường.' });
  addStar(10 - (lunar.month - 1), { name: 'Hữu Bật', group: 'Phụ tinh', nature: 'Cát', note: 'Biểu tượng cho khả năng phối hợp.' });
  addStar(10 - hourBranch, { name: 'Văn Xương', group: 'Phụ tinh', nature: 'Cát', note: 'Tư duy học thuật và diễn đạt rõ ràng.' });
  addStar(4 + hourBranch, { name: 'Văn Khúc', group: 'Phụ tinh', nature: 'Cát', note: 'Cảm nhận nghệ thuật và sáng tạo.' });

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

  const refYearSB = getYearStemBranchByLunar(referenceYear);
  const amDuongLabel = `${isYangYear ? 'Dương' : 'Âm'} ${profile.genderConvention === 'male' ? 'Nam' : 'Nữ'} (${isClockwise ? 'Thuận hành' : 'Nghịch hành'})`;

  const notes = [
    `Chuyển đổi lịch âm theo múi giờ UTC${tz >= 0 ? '+' : ''}${tz} (hiệu chỉnh Hồ Ngọc Đức / Jean Meeus).`,
    `Áp dụng quy ước Nam Phái phổ thông cho Tứ Hóa theo Thiên Can năm sinh (${HEAVENLY_STEMS[yearSB.stem]}).`,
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
    tuHoa,
    palaces,
    annualLimitBranch: EARTHLY_BRANCHES[refYearSB.branch],
    notes,
    ruleSource: 'Tử Vi Đẩu Số Nam Phái (Quy tắc an Mệnh/Thân/Cục/14 Chính Tinh chuẩn) · Lịch âm Việt Nam UTC+7',
  };
}
