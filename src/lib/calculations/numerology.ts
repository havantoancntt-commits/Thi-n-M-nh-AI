/**
 * Deterministic Pythagorean Numerology & Bát Trạch Feng Shui Engine.
 * Strictly classified as SYMBOLIC cultural/self-reflection systems.
 */

import { convertLunarToSolar, convertSolarToLunar } from './calendar';
import type { BirthProfile } from '../types';

const LETTER_MAP: Record<string, number> = {
  A: 1, J: 1, S: 1,
  B: 2, K: 2, T: 2,
  C: 3, L: 3, U: 3,
  D: 4, M: 4, V: 4,
  E: 5, N: 5, W: 5,
  F: 6, O: 6, X: 6,
  G: 7, P: 7, Y: 7,
  H: 8, Q: 8, Z: 8,
  I: 9, R: 9,
};

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

function stripVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

export function reduceNumerology(n: number, preserveMaster = true): number {
  let val = Math.abs(Math.floor(n));
  while (val > 9) {
    if (preserveMaster && (val === 11 || val === 22 || val === 33)) return val;
    val = String(val)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return val;
}

export function sumDigits(n: number): number {
  return String(Math.abs(Math.floor(n)))
    .split('')
    .reduce((acc, ch) => acc + Number(ch), 0);
}

const NUMBER_MEANINGS: Record<number, { title: string; summary: string }> = {
  1: { title: 'Khởi xướng & Tự chủ', summary: 'Thiên về chủ động dẫn dắt, độc lập và khởi tạo hướng đi mới.' },
  2: { title: 'Hợp tác & Lắng nghe', summary: 'Nhạy bén trong đối thoại, hòa giải và xây dựng sự đồng thuận.' },
  3: { title: 'Biểu đạt & Sáng tạo', summary: 'Năng lượng ngôn ngữ, thẩm mỹ và kết nối cảm hứng tích cực.' },
  4: { title: 'Cấu trúc & Kỷ luật', summary: 'Nền tảng vững chắc, tư duy hệ thống và tôn trọng quy trình.' },
  5: { title: 'Trải nghiệm & Linh hoạt', summary: 'Khả năng thích ứng cao, cởi mở với thay đổi và đa dạng bối cảnh.' },
  6: { title: 'Trách nhiệm & Chăm sóc', summary: 'Hướng về gia đình, cộng đồng và giữ gìn sự hài hòa.' },
  7: { title: 'Chiêm nghiệm & Phân tích', summary: 'Đào sâu bản chất vấn đề, tự học và tìm kiếm chiều sâu tri thức.' },
  8: { title: 'Quản trị & Thực thi', summary: 'Tư duy tổ chức, hiệu quả nguồn lực và cam kết mục tiêu lớn.' },
  9: { title: 'Nhân văn & Lý tưởng', summary: 'Góc nhìn rộng lớn, mong muốn đóng góp giá trị chung cho xã hội.' },
  11: { title: 'Trực giác & Cảm hứng (Master)', summary: 'Độ nhạy cảm cao trước bối cảnh, cần cân bằng với tính thực tế.' },
  22: { title: 'Kiến tạo Hệ thống (Master)', summary: 'Tư duy xây dựng dài hạn kết hợp giữa tầm nhìn và thực thi kỷ luật.' },
  33: { title: 'Phụng sự & Giáo dục (Master)', summary: 'Hướng tới nâng đỡ người khác bằng sự thấu cảm và trách nhiệm.' },
};

export interface NumerologyReport {
  epistemicClass: 'SYMBOLIC';
  school: string;
  lifePath: number;
  birthdayNumber: number;
  expressionNumber: number;
  soulUrgeNumber: number;
  personalityNumber: number;
  personalYear: number;
  birthChartCounts: Record<number, number>; // digits 1..9
  presentArrows: string[];
  missingDigits: number[];
  meanings: Record<string, { title: string; summary: string }>;
  formulaNotes: string[];
}

export function calculateNumerology(profile: BirthProfile, referenceYear = new Date().getFullYear()): NumerologyReport {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar =
    profile.inputType === 'lunar'
      ? convertLunarToSolar(profile.day, profile.month, profile.year, Boolean(profile.isLunarLeapMonth), tz)
      : { day: profile.day, month: profile.month, year: profile.year };

  const dRed = reduceNumerology(solar.day, true);
  const mRed = reduceNumerology(solar.month, true);
  const yRed = reduceNumerology(sumDigits(solar.year), true);
  const lifePath = reduceNumerology(dRed + mRed + yRed, true);
  const birthdayNumber = reduceNumerology(solar.day, true);

  const letters = stripVietnamese(profile.fullName || '');
  let totalExpr = 0;
  let totalVowel = 0;
  let totalConsonant = 0;
  for (const ch of letters) {
    const val = LETTER_MAP[ch] ?? 0;
    totalExpr += val;
    if (VOWELS.has(ch)) totalVowel += val;
    else totalConsonant += val;
  }
  const expressionNumber = letters ? reduceNumerology(totalExpr, true) : 0;
  const soulUrgeNumber = letters ? reduceNumerology(totalVowel, true) : 0;
  const personalityNumber = letters ? reduceNumerology(totalConsonant, true) : 0;
  const personalYear = reduceNumerology(sumDigits(solar.day) + sumDigits(solar.month) + sumDigits(referenceYear), false);

  const dateDigits = `${solar.day}${solar.month}${solar.year}`.split('').map(Number).filter((x) => x > 0);
  const birthChartCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
  dateDigits.forEach((digit) => {
    birthChartCounts[digit] += 1;
  });

  const missingDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => birthChartCounts[n] === 0);
  const arrowDefs: { name: string; digits: [number, number, number] }[] = [
    { name: 'Trục Kế hoạch (1-2-3)', digits: [1, 2, 3] },
    { name: 'Trục Ý chí (4-5-6)', digits: [4, 5, 6] },
    { name: 'Trục Hành động (7-8-9)', digits: [7, 8, 9] },
    { name: 'Trục Thể chất (1-4-7)', digits: [1, 4, 7] },
    { name: 'Trục Cảm xúc (2-5-8)', digits: [2, 5, 8] },
    { name: 'Trục Trí tuệ (3-6-9)', digits: [3, 6, 9] },
    { name: 'Trục Quyết tâm (1-5-9)', digits: [1, 5, 9] },
    { name: 'Trục Nhạy bén (3-5-7)', digits: [3, 5, 7] },
  ];
  const presentArrows = arrowDefs
    .filter((a) => a.digits.every((x) => birthChartCounts[x] > 0))
    .map((a) => a.name);

  return {
    epistemicClass: 'SYMBOLIC',
    school: 'Pythagorean Numerology (Chuẩn chữ cái Latinh không dấu)',
    lifePath,
    birthdayNumber,
    expressionNumber,
    soulUrgeNumber,
    personalityNumber,
    personalYear,
    birthChartCounts,
    presentArrows,
    missingDigits,
    meanings: {
      lifePath: NUMBER_MEANINGS[lifePath] ?? NUMBER_MEANINGS[reduceNumerology(lifePath, false)],
      expression: NUMBER_MEANINGS[expressionNumber] ?? NUMBER_MEANINGS[reduceNumerology(expressionNumber, false)],
      soulUrge: NUMBER_MEANINGS[soulUrgeNumber] ?? NUMBER_MEANINGS[reduceNumerology(soulUrgeNumber, false)],
      personality: NUMBER_MEANINGS[personalityNumber] ?? NUMBER_MEANINGS[reduceNumerology(personalityNumber, false)],
      personalYear: NUMBER_MEANINGS[personalYear] ?? NUMBER_MEANINGS[1],
    },
    formulaNotes: [
      `Số chủ đạo = Rút gọn(${solar.day}) + Rút gọn(${solar.month}) + Rút gọn(${solar.year}) = ${lifePath}.`,
      `Tên chuẩn hóa Latinh: "${letters || '—'}" dùng để tính Biểu đạt, Linh hồn và Nhân cách.`,
      `Chu kỳ Năm cá nhân (${referenceYear}) = Rút gọn(Ngày + Tháng + ${referenceYear}) = ${personalYear}.`,
    ],
  };
}

export interface BatTrachReport {
  epistemicClass: 'SYMBOLIC';
  school: string;
  quaiSo: number;
  quaiName: string;
  group: 'Đông Tứ Mệnh' | 'Tây Tứ Mệnh';
  favorableDirections: { direction: string; star: string; note: string }[];
  cautionDirections: { direction: string; star: string; note: string }[];
  spatialPrinciples: string[];
}

const QUAI_INFO: Record<number, { name: string; group: 'Đông Tứ Mệnh' | 'Tây Tứ Mệnh'; good: [string, string][]; bad: [string, string][] }> = {
  1: { name: 'Khảm (Thủy)', group: 'Đông Tứ Mệnh', good: [['Đông Nam', 'Sinh Khí'], ['Đông', 'Thiên Y'], ['Nam', 'Diên Niên'], ['Bắc', 'Phục Vị']], bad: [['Tây Nam', 'Tuyệt Mệnh'], ['Đông Bắc', 'Ngũ Quỷ'], ['Tây Bắc', 'Lục Sát'], ['Tây', 'Họa Hại']] },
  2: { name: 'Khôn (Thổ)', group: 'Tây Tứ Mệnh', good: [['Đông Bắc', 'Sinh Khí'], ['Tây', 'Thiên Y'], ['Tây Bắc', 'Diên Niên'], ['Tây Nam', 'Phục Vị']], bad: [['Bắc', 'Tuyệt Mệnh'], ['Đông Nam', 'Ngũ Quỷ'], ['Nam', 'Lục Sát'], ['Đông', 'Họa Hại']] },
  3: { name: 'Chấn (Mộc)', group: 'Đông Tứ Mệnh', good: [['Nam', 'Sinh Khí'], ['Bắc', 'Thiên Y'], ['Đông Nam', 'Diên Niên'], ['Đông', 'Phục Vị']], bad: [['Tây', 'Tuyệt Mệnh'], ['Tây Bắc', 'Ngũ Quỷ'], ['Đông Bắc', 'Lục Sát'], ['Tây Nam', 'Họa Hại']] },
  4: { name: 'Tốn (Mộc)', group: 'Đông Tứ Mệnh', good: [['Bắc', 'Sinh Khí'], ['Nam', 'Thiên Y'], ['Đông', 'Diên Niên'], ['Đông Nam', 'Phục Vị']], bad: [['Đông Bắc', 'Tuyệt Mệnh'], ['Tây Nam', 'Ngũ Quỷ'], ['Tây', 'Lục Sát'], ['Tây Bắc', 'Họa Hại']] },
  6: { name: 'Càn (Kim)', group: 'Tây Tứ Mệnh', good: [['Tây', 'Sinh Khí'], ['Đông Bắc', 'Thiên Y'], ['Tây Nam', 'Diên Niên'], ['Tây Bắc', 'Phục Vị']], bad: [['Nam', 'Tuyệt Mệnh'], ['Đông', 'Ngũ Quỷ'], ['Bắc', 'Lục Sát'], ['Đông Nam', 'Họa Hại']] },
  7: { name: 'Đoài (Kim)', group: 'Tây Tứ Mệnh', good: [['Tây Bắc', 'Sinh Khí'], ['Tây Nam', 'Thiên Y'], ['Đông Bắc', 'Diên Niên'], ['Tây', 'Phục Vị']], bad: [['Đông', 'Tuyệt Mệnh'], ['Nam', 'Ngũ Quỷ'], ['Đông Nam', 'Lục Sát'], ['Bắc', 'Họa Hại']] },
  8: { name: 'Cấn (Thổ)', group: 'Tây Tứ Mệnh', good: [['Tây Nam', 'Sinh Khí'], ['Tây Bắc', 'Thiên Y'], ['Tây', 'Diên Niên'], ['Đông Bắc', 'Phục Vị']], bad: [['Đông Nam', 'Tuyệt Mệnh'], ['Bắc', 'Ngũ Quỷ'], ['Đông', 'Lục Sát'], ['Nam', 'Họa Hại']] },
  9: { name: 'Ly (Hỏa)', group: 'Đông Tứ Mệnh', good: [['Đông', 'Sinh Khí'], ['Đông Nam', 'Thiên Y'], ['Bắc', 'Diên Niên'], ['Nam', 'Phục Vị']], bad: [['Tây Bắc', 'Tuyệt Mệnh'], ['Tây', 'Ngũ Quỷ'], ['Tây Nam', 'Lục Sát'], ['Đông Bắc', 'Họa Hại']] },
};

export function calculateBatTrach(profile: BirthProfile): BatTrachReport {
  const tz = profile.timezoneOffsetHours ?? 7;
  const fengShuiYear =
    profile.inputType === 'solar'
      ? convertSolarToLunar(profile.day, profile.month, profile.year, tz).year
      : profile.year;
  const lastTwo = reduceNumerology(fengShuiYear % 100, false);
  let quaiSo: number;
  if (fengShuiYear < 2000) {
    quaiSo =
      profile.genderConvention === 'male'
        ? reduceNumerology(10 - lastTwo || 9, false)
        : reduceNumerology(5 + lastTwo, false);
  } else {
    quaiSo =
      profile.genderConvention === 'male'
        ? reduceNumerology(9 - lastTwo || 9, false)
        : reduceNumerology(6 + lastTwo, false);
  }
  if (quaiSo === 5) {
    quaiSo = profile.genderConvention === 'male' ? 2 : 8; // Khôn for male, Cấn for female
  }
  const info = QUAI_INFO[quaiSo] ?? QUAI_INFO[1];

  return {
    epistemicClass: 'SYMBOLIC',
    school: 'Phong Thủy Bát Trạch Minh Cảnh (Tham khảo văn hóa)',
    quaiSo,
    quaiName: info.name,
    group: info.group,
    favorableDirections: info.good.map(([direction, star]) => ({
      direction,
      star,
      note: 'Hướng biểu tượng ưu tiên cho bàn làm việc, cửa chính hoặc không gian nghỉ ngơi.',
    })),
    cautionDirections: info.bad.map(([direction, star]) => ({
      direction,
      star,
      note: 'Hướng thường gợi ý giữ gọn gàng, thông thoáng ánh sáng tự nhiên theo quan niệm Bát Trạch.',
    })),
    spatialPrinciples: [
      'Ưu tiên ánh sáng tự nhiên, thông gió chéo, công thái học và an toàn kết cấu trước mọi quy ước biểu tượng.',
      'Không đưa ra kết luận sợ hãi về hướng nhà; Bát Trạch chỉ là một góc nhìn văn hóa về tổ chức không gian.',
    ],
  };
}
