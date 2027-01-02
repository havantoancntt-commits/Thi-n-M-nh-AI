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

export type StarBrightnessCode = 'M' | 'V' | 'Đ' | 'B' | 'H';

export interface TuViStar {
  name: string;
  group: 'Chính tinh' | 'Phụ tinh' | 'Tứ hóa';
  nature: 'Cát' | 'Trung tính' | 'Cần lưu ý';
  note: string;
  brightness?: StarBrightnessCode;
  brightnessLabel?: string;
}

export interface TuViPalace {
  branchIdx: number;
  branchName: string;
  palaceCanChi: string;
  element: string;
  palaceName: string;
  isMenh: boolean;
  isThan: boolean;
  hasTuan: boolean;
  hasTriet: boolean;
  isCurrentMajorLimit: boolean;
  isAnnualLimit: boolean;
  isTieuHan: boolean;
  majorLimitStartAge: number;
  trangSinhStage: string;
  stars: TuViStar[];
  themeSummary: string;
}

export interface TuViPattern {
  name: string;
  category: 'Cát cách' | 'Cấu trúc' | 'Cần lưu ý';
  palaces: string[];
  summary: string;
}

export interface TuViChart {
  school: string;
  epistemicClass: 'SYMBOLIC';
  referenceYear: number;
  birthYearLunar: number;
  ageVirtual: number;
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
  tuanBranches: [string, string];
  trietBranches: [string, string];
  currentMajorLimitBranch: string | null;
  tieuHanBranch: string;
  classicalPatterns: TuViPattern[];
  tamPhuongTuChinh: { role: string; palaceName: string; branchName: string; mainStars: string[] }[];
  tuHoa: { label: string; star: string }[];
  palaces: TuViPalace[]; // ordered by branch index 0..11 (Tý..Hợi)
  annualLimitBranch: string;
  notes: string[];
  ruleSource: string;
}

const BRANCH_ELEMENTS: Record<number, string> = {
  0: 'Thủy', // Tý
  1: 'Thổ',  // Sửu
  2: 'Mộc',  // Dần
  3: 'Mộc',  // Mão
  4: 'Thổ',  // Thìn
  5: 'Hỏa',  // Tỵ
  6: 'Hỏa',  // Ngọ
  7: 'Thổ',  // Mùi
  8: 'Kim',  // Thân
  9: 'Kim',  // Dậu
  10: 'Thổ', // Tuất
  11: 'Thủy', // Hợi
};

const BRIGHTNESS_LABELS: Record<StarBrightnessCode, string> = {
  M: 'Miếu địa',
  V: 'Vượng địa',
  Đ: 'Đắc địa',
  B: 'Bình hòa',
  H: 'Hãm địa',
};

/**
 * Canonical Nam Phái brightness table (index 0=Tý .. 11=Hợi) for all 14 Chính Tinh.
 */
const MAIN_STAR_BRIGHTNESS: Record<string, StarBrightnessCode[]> = {
  //                Tý   Sửu  Dần  Mão  Thìn Tỵ   Ngọ  Mùi  Thân Dậu  Tuất Hợi
  'Tử Vi':        ['B', 'Đ', 'M', 'B', 'V', 'M', 'M', 'Đ', 'M', 'B', 'V', 'B'],
  'Thiên Cơ':     ['Đ', 'Đ', 'H', 'M', 'M', 'V', 'Đ', 'Đ', 'V', 'M', 'M', 'H'],
  'Thái Dương':   ['H', 'Đ', 'V', 'V', 'V', 'M', 'M', 'Đ', 'H', 'H', 'H', 'H'],
  'Vũ Khúc':      ['V', 'M', 'V', 'Đ', 'M', 'H', 'V', 'M', 'V', 'Đ', 'M', 'H'],
  'Thiên Đồng':   ['V', 'H', 'M', 'Đ', 'H', 'Đ', 'H', 'H', 'M', 'H', 'H', 'Đ'],
  'Liêm Trinh':   ['V', 'Đ', 'V', 'H', 'M', 'H', 'V', 'Đ', 'V', 'H', 'M', 'H'],
  'Thiên Phủ':    ['M', 'B', 'M', 'B', 'V', 'Đ', 'M', 'Đ', 'M', 'B', 'V', 'Đ'],
  'Thái Âm':      ['V', 'Đ', 'H', 'H', 'H', 'H', 'H', 'Đ', 'V', 'M', 'M', 'M'],
  'Tham Lang':    ['H', 'M', 'Đ', 'H', 'V', 'H', 'H', 'M', 'Đ', 'H', 'V', 'H'],
  'Cự Môn':       ['V', 'H', 'V', 'M', 'H', 'H', 'V', 'H', 'Đ', 'M', 'H', 'Đ'],
  'Thiên Tướng':  ['V', 'Đ', 'M', 'H', 'V', 'Đ', 'V', 'Đ', 'M', 'H', 'V', 'Đ'],
  'Thiên Lương':  ['V', 'Đ', 'V', 'V', 'M', 'H', 'M', 'Đ', 'V', 'H', 'M', 'H'],
  'Thất Sát':     ['M', 'Đ', 'M', 'H', 'H', 'V', 'M', 'Đ', 'M', 'H', 'H', 'V'],
  'Phá Quân':     ['M', 'V', 'H', 'H', 'Đ', 'H', 'M', 'V', 'H', 'H', 'Đ', 'H'],
};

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

const THAI_TUE_RING = [
  { name: 'Thái Tuế', nature: 'Trung tính' as const, note: 'Trọng tâm năng lượng của năm sinh, tính chính danh và nguyên tắc.' },
  { name: 'Thiếu Dương', nature: 'Cát' as const, note: 'Sáng suốt, linh hoạt và có tinh thần tiến thủ.' },
  { name: 'Tang Môn', nature: 'Cần lưu ý' as const, note: 'Dễ suy tư, lo lắng; nên giữ nhịp nghỉ ngơi và chia sẻ.' },
  { name: 'Thiếu Âm', nature: 'Cát' as const, note: 'Ôn hòa, bao dung và dễ tạo thiện cảm.' },
  { name: 'Quan Phù', nature: 'Cần lưu ý' as const, note: 'Chú trọng giấy tờ, quy định và tránh tranh luận cảm tính.' },
  { name: 'Tử Phù', nature: 'Cần lưu ý' as const, note: 'Nhắc nhở quản trị kỳ vọng và giữ sức bền tâm lý.' },
  { name: 'Tuế Phá', nature: 'Cần lưu ý' as const, note: 'Tinh thần đổi mới mạnh, dễ va chạm nếp cũ nếu thiếu khéo léo.' },
  { name: 'Long Đức', nature: 'Cát' as const, note: 'Đức độ, giải hòa và gặp sự nâng đỡ mềm dẻo.' },
  { name: 'Bạch Hổ', nature: 'Cần lưu ý' as const, note: 'Ý chí kiên cường, nghị lực cao; cần tránh quá tải.' },
  { name: 'Phúc Đức', nature: 'Cát' as const, note: 'Lạc quan, hướng thiện và dễ hồi phục tinh thần.' },
  { name: 'Điếu Khách', nature: 'Cần lưu ý' as const, note: 'Nhắc giữ lời nói chuẩn mực và chăm sóc không gian sống.' },
  { name: 'Trực Phù', nature: 'Trung tính' as const, note: 'Thẳng thắn, trung thực và chuộng sự minh bạch.' },
];

const TRIET_BY_STEM: Record<number, [number, number]> = {
  0: [8, 9], 5: [8, 9], // Giáp Kỷ -> Thân Dậu
  1: [6, 7], 6: [6, 7], // Ất Canh -> Ngọ Mùi
  2: [4, 5], 7: [4, 5], // Bính Tân -> Thìn Tỵ
  3: [2, 3], 8: [2, 3], // Đinh Nhâm -> Dần Mão
  4: [0, 1], 9: [0, 1], // Mậu Quý -> Tý Sửu
};

function findTuViBranch(lunarDay: number, cuc: 2 | 3 | 4 | 5 | 6): number {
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

function getHoaLinhStarts(yearBranch: number): [number, number] {
  if ([2, 6, 10].includes(yearBranch)) return [1, 3]; // Dần Ngọ Tuất -> Hỏa Sửu, Linh Mão
  if ([8, 0, 4].includes(yearBranch)) return [2, 10]; // Thân Tý Thìn -> Hỏa Dần, Linh Tuất
  if ([5, 9, 1].includes(yearBranch)) return [3, 10]; // Tỵ Dậu Sửu -> Hỏa Mão, Linh Tuất
  return [9, 10]; // Hợi Mão Mùi -> Hỏa Dậu, Linh Tuất
}

function getTieuHanStart(yearBranch: number): number {
  if ([2, 6, 10].includes(yearBranch)) return 4; // Dần Ngọ Tuất -> Thìn
  if ([8, 0, 4].includes(yearBranch)) return 10; // Thân Tý Thìn -> Tuất
  if ([5, 9, 1].includes(yearBranch)) return 7; // Tỵ Dậu Sửu -> Mùi
  return 1; // Hợi Mão Mùi -> Sửu
}

function getCoQuaBranches(yearBranch: number): [number, number] {
  if ([11, 0, 1].includes(yearBranch)) return [2, 10]; // Hợi Tý Sửu -> Cô Dần, Quả Tuất
  if ([2, 3, 4].includes(yearBranch)) return [5, 1];   // Dần Mão Thìn -> Cô Tỵ, Quả Sửu
  if ([5, 6, 7].includes(yearBranch)) return [8, 4];   // Tỵ Ngọ Mùi -> Cô Thân, Quả Thìn
  return [11, 7]; // Thân Dậu Tuất -> Cô Hợi, Quả Mùi
}

function detectClassicalPatterns(
  palaces: TuViPalace[],
  menhBranch: number
): TuViPattern[] {
  const patterns: TuViPattern[] = [];
  const tptcIdx = [menhBranch, (menhBranch + 4) % 12, (menhBranch + 8) % 12, (menhBranch + 6) % 12];
  const tptcMain = new Set<string>();
  const tptcAll = new Set<string>();
  for (const idx of tptcIdx) {
    for (const s of palaces[idx].stars) {
      tptcAll.add(s.name);
      if (s.group === 'Chính tinh') tptcMain.add(s.name);
    }
  }
  const menhPal = palaces[menhBranch];
  const menhMain = menhPal.stars.filter((s) => s.group === 'Chính tinh').map((s) => s.name);

  if (menhMain.length === 0) {
    patterns.push({
      name: 'Mệnh Vô Chính Diệu',
      category: 'Cấu trúc',
      palaces: ['Mệnh', 'Thiên Di'],
      summary: 'Cung Mệnh không có chính tinh đóng trực tiếp — mang tính linh hoạt thích ứng cao, nên tham chiếu sao đối cung Thiên Di và vòng Đại Vận.',
    });
  }
  if (['Tử Vi', 'Thiên Phủ', 'Vũ Khúc', 'Thiên Tướng'].filter((s) => tptcMain.has(s)).length >= 3) {
    patterns.push({
      name: 'Tử Phủ Vũ Tướng',
      category: 'Cát cách',
      palaces: ['Mệnh', 'Quan Lộc', 'Tài Bạch'],
      summary: 'Cấu trúc biểu tượng cho năng lực quản trị, tính tổ chức, uy tín và khả năng xây dựng hệ thống bền vững.',
    });
  }
  if (['Thất Sát', 'Phá Quân', 'Tham Lang'].filter((s) => tptcMain.has(s)).length >= 2 && menhMain.some((m) => ['Thất Sát', 'Phá Quân', 'Tham Lang'].includes(m))) {
    patterns.push({
      name: 'Sát Phá Tham',
      category: 'Cấu trúc',
      palaces: ['Mệnh', 'Quan Lộc', 'Tài Bạch'],
      summary: 'Khí chất tiên phong, ưa đổi mới và thích nghi tốt với biến động; phát huy mạnh khi có kỷ luật quản trị rủi ro rõ ràng.',
    });
  }
  if (['Thiên Cơ', 'Thái Âm', 'Thiên Đồng', 'Thiên Lương'].filter((s) => tptcMain.has(s)).length >= 3) {
    patterns.push({
      name: 'Cơ Nguyệt Đồng Lương',
      category: 'Cát cách',
      palaces: ['Mệnh', 'Quan Lộc', 'Tài Bạch'],
      summary: 'Cấu trúc tượng trưng cho tư duy chiến lược, chuyên môn sâu, cố vấn và phát triển ổn định theo chiều dài thời gian.',
    });
  }
  if (tptcMain.has('Cự Môn') && tptcMain.has('Thái Dương')) {
    patterns.push({
      name: 'Cự Nhật Đồng Lâm / Hội Chiếu',
      category: 'Cát cách',
      palaces: ['Mệnh', 'Thiên Di'],
      summary: 'Biểu tượng năng lực ngôn ngữ, phản biện minh bạch và khả năng trình bày, truyền đạt trước tập thể.',
    });
  }
  if (tptcAll.has('Lộc Tồn') && tptcAll.has('Hóa Lộc')) {
    patterns.push({
      name: 'Song Lộc Triều Viên',
      category: 'Cát cách',
      palaces: ['Tam Phương Mệnh'],
      summary: 'Lộc Tồn và Hóa Lộc cùng hội chiếu — biểu tượng tư duy tích lũy, nhạy bén cơ hội và trân trọng giá trị thực chất.',
    });
  }
  if (tptcAll.has('Lộc Tồn') && tptcAll.has('Thiên Mã')) {
    patterns.push({
      name: 'Lộc Mã Giao Trì',
      category: 'Cát cách',
      palaces: ['Tam Phương Mệnh'],
      summary: 'Gắn với tinh thần chủ động dịch chuyển, mở rộng cơ hội thông qua học hỏi và hợp tác đa vùng.',
    });
  }
  if (tptcAll.has('Văn Xương') && tptcAll.has('Văn Khúc')) {
    patterns.push({
      name: 'Xương Khúc Hội Chiếu',
      category: 'Cát cách',
      palaces: ['Tam Phương Mệnh'],
      summary: 'Hỗ trợ tư duy học thuật, khả năng thẩm mỹ và viết lách truyền cảm hứng.',
    });
  }
  if (tptcAll.has('Địa Không') && tptcAll.has('Địa Kiếp')) {
    patterns.push({
      name: 'Không Kiếp Hội Tam Phương',
      category: 'Cần lưu ý',
      palaces: ['Tam Phương Mệnh'],
      summary: 'Tư duy đột phá khác lối mòn nhưng dễ biến động bất ngờ — nên luôn có phương án dự phòng thực tế.',
    });
  }
  if (tptcMain.has('Tham Lang') && (tptcAll.has('Hỏa Tinh') || tptcAll.has('Linh Tinh'))) {
    patterns.push({
      name: 'Hỏa/Linh Tham Tương Hội',
      category: 'Cấu trúc',
      palaces: ['Tam Phương Mệnh'],
      summary: 'Năng lượng hành động nhanh và bứt phá mạnh mẽ — cần neo giữ mục tiêu dài hạn để bền vững.',
    });
  }

  return patterns;
}

/**
 * Pure helper returning Bản Cung, 2 Tam Hợp, and 1 Đối Chiếu for ANY selected palace branch (0..11).
 */
export function getTamPhuongTuChinhForBranch(
  chart: TuViChart,
  branchIdx: number
): {
  self: TuViPalace;
  tamHopA: TuViPalace;
  tamHopB: TuViPalace;
  opposite: TuViPalace;
  roles: { role: string; branchIdx: number; palaceName: string; branchName: string; mainStars: string[] }[];
} {
  const b = ((branchIdx % 12) + 12) % 12;
  const self = chart.palaces[b];
  const tamHopA = chart.palaces[(b + 4) % 12];
  const tamHopB = chart.palaces[(b + 8) % 12];
  const opposite = chart.palaces[(b + 6) % 12];
  const roles = [
    { role: 'Bản cung', pal: self },
    { role: 'Tam hợp', pal: tamHopA },
    { role: 'Tam hợp', pal: tamHopB },
    { role: 'Đối cung', pal: opposite },
  ].map(({ role, pal }) => ({
    role,
    branchIdx: pal.branchIdx,
    palaceName: pal.palaceName,
    branchName: pal.branchName,
    mainStars: pal.stars.filter((s) => s.group === 'Chính tinh').map((s) => s.name),
  }));
  return { self, tamHopA, tamHopB, opposite, roles };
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

  // An Mệnh & Thân
  const menhBranch = (2 + (lunar.month - 1) - hourBranch + 24) % 12;
  const thanBranch = (2 + (lunar.month - 1) + hourBranch) % 12;

  // Ngũ Hổ Độn (first month Dần stem) -> Can Chi for all 12 palaces
  const firstMonthStem = ((yearSB.stem % 5) * 2 + 2) % 10;
  const menhOffsetFromDan = (menhBranch - 2 + 12) % 12;
  const menhStem = (firstMonthStem + menhOffsetFromDan) % 10;
  const cucInfo = getCucFromMenhCanChi(menhStem, menhBranch);

  const tuViBranch = findTuViBranch(lunar.day, cucInfo.num);
  const thienPhuBranch = (4 - tuViBranch + 12) % 12;

  const isYangYear = yearSB.stem % 2 === 0;
  const isClockwise =
    (profile.genderConvention === 'male' && isYangYear) ||
    (profile.genderConvention === 'female' && !isYangYear);
  const dir = isClockwise ? 1 : -1;

  // Tuần & Triệt
  const giapStart = (yearSB.branch - yearSB.stem + 12) % 12;
  const tuanIdx: [number, number] = [(giapStart + 10) % 12, (giapStart + 11) % 12];
  const trietIdx: [number, number] = TRIET_BY_STEM[yearSB.stem] ?? [8, 9];

  // Reference year limits (Tuổi mụ = referenceYear - birthYearLunar + 1)
  const ageVirtual = Math.max(1, referenceYear - lunar.year + 1);
  const refYearSB = getYearStemBranchByLunar(referenceYear);
  const annualBranchIdx = refYearSB.branch;
  const tieuHanStart = getTieuHanStart(yearSB.branch);
  const tieuHanIdx =
    profile.genderConvention === 'male'
      ? (tieuHanStart + ageVirtual - 1) % 12
      : ((tieuHanStart - (ageVirtual - 1)) % 12 + 12) % 12;

  const TRANG_SINH_STAGES = [
    'Tràng Sinh', 'Mộc Dục', 'Quan Đới', 'Lâm Quan',
    'Đế Vượng', 'Suy', 'Bệnh', 'Tử',
    'Mộ', 'Tuyệt', 'Thai', 'Dưỡng',
  ];
  const TRANG_SINH_START: Record<number, number> = {
    2: 8, 5: 8, 3: 11, 4: 5, 6: 2,
  };
  const tsStart = TRANG_SINH_START[cucInfo.num] ?? 8;

  // Build 12 palaces indexed by Earthly Branch 0..11
  const palaces: TuViPalace[] = Array.from({ length: 12 }, (_, b) => {
    const palaceIdx = (b - menhBranch + 12) % 12;
    const stepsFromMenh = ((b - menhBranch) * dir + 24) % 12;
    const tsOffset = ((b - tsStart) * dir + 24) % 12;
    const stemOffsetFromDan = (b - 2 + 12) % 12;
    const palaceStem = (firstMonthStem + stemOffsetFromDan) % 10;
    const majorLimitStartAge = cucInfo.num + stepsFromMenh * 10;
    const isCurrentMajorLimit =
      ageVirtual >= majorLimitStartAge && ageVirtual <= majorLimitStartAge + 9;

    return {
      branchIdx: b,
      branchName: EARTHLY_BRANCHES[b],
      palaceCanChi: `${HEAVENLY_STEMS[palaceStem]} ${EARTHLY_BRANCHES[b]}`,
      element: BRANCH_ELEMENTS[b] ?? 'Thổ',
      palaceName: PALACE_NAMES[palaceIdx],
      isMenh: b === menhBranch,
      isThan: b === thanBranch,
      hasTuan: tuanIdx.includes(b),
      hasTriet: trietIdx.includes(b),
      isCurrentMajorLimit,
      isAnnualLimit: b === annualBranchIdx,
      isTieuHan: b === tieuHanIdx,
      majorLimitStartAge,
      trangSinhStage: TRANG_SINH_STAGES[tsOffset],
      stars: [],
      themeSummary: PALACE_THEMES[PALACE_NAMES[palaceIdx]] ?? '',
    };
  });

  const addStar = (branch: number, star: TuViStar) => {
    const idx = ((branch % 12) + 12) % 12;
    const table = MAIN_STAR_BRIGHTNESS[star.name];
    if (table && star.group === 'Chính tinh') {
      const code = table[idx];
      palaces[idx].stars.push({
        ...star,
        brightness: code,
        brightnessLabel: BRIGHTNESS_LABELS[code],
      });
      return;
    }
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

  // Lục Cát (Tả Phù, Hữu Bật, Văn Xương, Văn Khúc, Thiên Khôi, Thiên Việt)
  addStar(4 + (lunar.month - 1), { name: 'Tả Phù', group: 'Phụ tinh', nature: 'Cát', note: 'Biểu tượng cho sự hỗ trợ từ môi trường.' });
  addStar(10 - (lunar.month - 1), { name: 'Hữu Bật', group: 'Phụ tinh', nature: 'Cát', note: 'Biểu tượng cho khả năng phối hợp.' });
  addStar(10 - hourBranch, { name: 'Văn Xương', group: 'Phụ tinh', nature: 'Cát', note: 'Tư duy học thuật và diễn đạt rõ ràng.' });
  addStar(4 + hourBranch, { name: 'Văn Khúc', group: 'Phụ tinh', nature: 'Cát', note: 'Cảm nhận nghệ thuật và sáng tạo.' });

  const LOC_TON_BRANCH: Record<number, number> = {
    0: 2, 1: 3, 2: 5, 3: 6, 4: 5, 5: 6, 6: 8, 7: 9, 8: 11, 9: 0,
  };
  const locTonBranch = LOC_TON_BRANCH[yearSB.stem] ?? 2;
  addStar(locTonBranch, { name: 'Lộc Tồn', group: 'Phụ tinh', nature: 'Cát', note: 'Tích lũy bền vững, sự cẩn trọng và nguồn lực.' });
  addStar(locTonBranch + 1, { name: 'Kình Dương', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Năng lượng sắc bén, quyết liệt; cần kiểm soát nóng vội.' });
  addStar(locTonBranch - 1, { name: 'Đà La', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Chậm chắc, dễ trì hoãn nếu thiếu mốc hành động.' });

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

  // Lục Sát completion: Hỏa Tinh, Linh Tinh, Địa Không, Địa Kiếp
  const [hoaStart, linhStart] = getHoaLinhStarts(yearSB.branch);
  addStar(hoaStart + dir * hourBranch, { name: 'Hỏa Tinh', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Tốc độ, nhiệt huyết bùng phát; lưu ý tránh nóng vội.' });
  addStar(linhStart - dir * hourBranch, { name: 'Linh Tinh', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Trực giác nhạy, nội lực bền; cần giải tỏa áp lực âm ỉ.' });
  addStar(11 + hourBranch, { name: 'Địa Kiếp', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Đột biến bất ngờ, cần dự phòng rủi ro cẩn trọng.' });
  addStar(11 - hourBranch, { name: 'Địa Không', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Tư duy khác lối mòn; tránh quyết định thiếu dữ kiện.' });

  // Thiên Mã, Đào Hoa, Hồng Loan, Thiên Hỷ
  const thienMaB = [2, 6, 10].includes(yearSB.branch) ? 8 : [8, 0, 4].includes(yearSB.branch) ? 2 : [5, 9, 1].includes(yearSB.branch) ? 11 : 5;
  const daoHoaB = [2, 6, 10].includes(yearSB.branch) ? 3 : [8, 0, 4].includes(yearSB.branch) ? 9 : [5, 9, 1].includes(yearSB.branch) ? 6 : 0;
  const hongLoanB = (3 - yearSB.branch + 12) % 12;
  addStar(thienMaB, { name: 'Thiên Mã', group: 'Phụ tinh', nature: 'Trung tính', note: 'Biểu tượng vận động, công tác xa và chuyển dịch.' });
  addStar(daoHoaB, { name: 'Đào Hoa', group: 'Phụ tinh', nature: 'Cát', note: 'Thẩm mỹ, sức hút và giao tiếp mềm dẻo.' });
  addStar(hongLoanB, { name: 'Hồng Loan', group: 'Phụ tinh', nature: 'Cát', note: 'Hòa khí, nhân duyên và sự đón nhận.' });
  addStar(hongLoanB + 6, { name: 'Thiên Hỷ', group: 'Phụ tinh', nature: 'Cát', note: 'Tin vui, tinh thần lạc quan và gắn kết.' });

  // Long Trì / Phượng Các, Thiên Khốc / Thiên Hư, Cô Thần / Quả Tú
  addStar(4 + yearSB.branch, { name: 'Long Trì', group: 'Phụ tinh', nature: 'Cát', note: 'Tinh tế, khéo léo và gu thẩm mỹ sâu.' });
  addStar(10 - yearSB.branch, { name: 'Phượng Các', group: 'Phụ tinh', nature: 'Cát', note: 'Phong thái chỉn chu và khả năng tổ chức không gian.' });
  addStar(6 - yearSB.branch, { name: 'Thiên Khốc', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Cảm xúc sâu lắng, dễ nhạy cảm trước thay đổi.' });
  addStar(6 + yearSB.branch, { name: 'Thiên Hư', group: 'Phụ tinh', nature: 'Cần lưu ý', note: 'Nhắc giữ tính thực tế và kiểm chứng kỳ vọng.' });
  const [coB, quaB] = getCoQuaBranches(yearSB.branch);
  addStar(coB, { name: 'Cô Thần', group: 'Phụ tinh', nature: 'Trung tính', note: 'Ưa không gian độc lập, tự chủ nội tâm.' });
  addStar(quaB, { name: 'Quả Tú', group: 'Phụ tinh', nature: 'Trung tính', note: 'Kín đáo, chọn lọc kỹ trong kết nối thân thiết.' });

  // Vòng Thái Tuế (12 sao)
  THAI_TUE_RING.forEach((st, idx) => {
    addStar(yearSB.branch + idx, {
      name: st.name,
      group: 'Phụ tinh',
      nature: st.nature,
      note: st.note,
    });
  });

  // Tứ Hóa theo Thiên Can năm sinh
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

  const currentMajorLimitPalace = palaces.find((p) => p.isCurrentMajorLimit) ?? null;
  const classicalPatterns = detectClassicalPatterns(palaces, menhBranch);
  const amDuongLabel = `${isYangYear ? 'Dương' : 'Âm'} ${profile.genderConvention === 'male' ? 'Nam' : 'Nữ'} (${isClockwise ? 'Thuận hành' : 'Nghịch hành'})`;

  const notes = [
    `Chuyển đổi lịch âm theo múi giờ UTC${tz >= 0 ? '+' : ''}${tz} (hiệu chỉnh Hồ Ngọc Đức / Jean Meeus).`,
    `Áp dụng quy ước Nam Phái chuẩn mực: 14 Chính Tinh kèm độ sáng Miếu–Vượng–Đắc–Bình–Hãm, Lục Cát, Lục Sát, Vòng Thái Tuế (12 sao), Vòng Tràng Sinh, Tứ Hóa theo Thiên Can năm sinh (${HEAVENLY_STEMS[yearSB.stem]}), Tuần/Triệt, Đại Vận và Tiểu Hạn năm ${referenceYear}.`,
    'Lá số Tử Vi là hệ thống biểu tượng văn hóa phương Đông để tự chiêm nghiệm — không khẳng định chắc chắn tương lai, sức khỏe hay tài vận.',
  ];
  if (profile.timeCertainty !== 'exact') {
    notes.push('Cảnh báo: Giờ sinh chưa xác định chắc chắn — vị trí cung Mệnh, Thân và phân bố 14 chính tinh có thể thay đổi sang giờ liền kề.');
  }

  return {
    school: 'Tử Vi Đẩu Số — Nam Phái Chuẩn Mực',
    epistemicClass: 'SYMBOLIC',
    referenceYear,
    birthYearLunar: lunar.year,
    ageVirtual,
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
    tuanBranches: [EARTHLY_BRANCHES[tuanIdx[0]], EARTHLY_BRANCHES[tuanIdx[1]]],
    trietBranches: [EARTHLY_BRANCHES[trietIdx[0]], EARTHLY_BRANCHES[trietIdx[1]]],
    currentMajorLimitBranch: currentMajorLimitPalace?.branchName ?? null,
    tieuHanBranch: EARTHLY_BRANCHES[tieuHanIdx],
    classicalPatterns,
    tamPhuongTuChinh,
    tuHoa,
    palaces,
    annualLimitBranch: EARTHLY_BRANCHES[annualBranchIdx],
    notes,
    ruleSource: 'Tử Vi Đẩu Số Nam Phái (Mệnh/Thân/Cục/14 Chính Tinh + Độ sáng/Lục Cát/Lục Sát/Thái Tuế/Tràng Sinh/Tứ Hóa/Tuần Triệt) · Lịch âm Việt Nam UTC+7',
  };
}

