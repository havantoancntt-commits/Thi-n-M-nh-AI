import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTuVi,
  getTamPhuongTuChinhForBranch,
  type StarBrightnessCode,
} from './tuvi';
import {
  HEXAGRAMS_64,
  castMaiHoaByDateTime,
  getHexagramPalaceInfo,
  interpretIChingLines,
  tossThreeCoinsOnce,
} from './iching';
import type { BirthProfile } from '../types';

const SAMPLE_PROFILE: BirthProfile = {
  id: 'tuvi-master-test-1',
  userId: 'u-test',
  label: 'Test',
  fullName: 'Nguyễn Minh An',
  inputType: 'solar',
  year: 1992,
  month: 8,
  day: 15,
  hour: 9,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Hà Nội, Việt Nam',
  latitude: 21.0285,
  longitude: 105.8542,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const VALID_BRIGHTNESS = new Set<StarBrightnessCode>(['M', 'V', 'Đ', 'B', 'H']);
const ALL_14_MAIN_STARS = [
  'Tử Vi', 'Thiên Cơ', 'Thái Dương', 'Vũ Khúc', 'Thiên Đồng', 'Liêm Trinh',
  'Thiên Phủ', 'Thái Âm', 'Tham Lang', 'Cự Môn', 'Thiên Tướng', 'Thiên Lương',
  'Thất Sát', 'Phá Quân',
];

test('Tử Vi Master: places all 14 main stars with valid canonical brightness codes', () => {
  const chart = calculateTuVi(SAMPLE_PROFILE, 2026);
  assert.equal(chart.palaces.length, 12);

  const foundMainStars = new Map<string, StarBrightnessCode | undefined>();
  for (const p of chart.palaces) {
    assert.ok(p.palaceCanChi.trim().length > 0, `palace ${p.palaceName} missing Can Chi`);
    assert.ok(p.element.trim().length > 0, `palace ${p.palaceName} missing element`);
    for (const s of p.stars) {
      if (s.group === 'Chính tinh') {
        foundMainStars.set(s.name, s.brightness);
      }
    }
  }

  for (const starName of ALL_14_MAIN_STARS) {
    assert.ok(foundMainStars.has(starName), `Missing main star ${starName}`);
    const code = foundMainStars.get(starName);
    assert.ok(code && VALID_BRIGHTNESS.has(code), `Invalid brightness ${String(code)} for ${starName}`);
  }
});

test('Tử Vi Master: includes complete Vòng Thái Tuế, Lục Cát, Lục Sát, and Tuần/Triệt pairs', () => {
  const chart = calculateTuVi(SAMPLE_PROFILE, 2026);
  const allStarNames = new Set(chart.palaces.flatMap((p) => p.stars.map((s) => s.name)));

  const thaiTue12 = [
    'Thái Tuế', 'Thiếu Dương', 'Tang Môn', 'Thiếu Âm',
    'Quan Phù', 'Tử Phù', 'Tuế Phá', 'Long Đức',
    'Bạch Hổ', 'Phúc Đức', 'Điếu Khách', 'Trực Phù',
  ];
  for (const name of thaiTue12) {
    assert.ok(allStarNames.has(name), `Missing Vòng Thái Tuế star: ${name}`);
  }

  const lucCat = ['Tả Phù', 'Hữu Bật', 'Văn Xương', 'Văn Khúc', 'Thiên Khôi', 'Thiên Việt'];
  for (const name of lucCat) {
    assert.ok(allStarNames.has(name), `Missing Lục Cát star: ${name}`);
  }

  const lucSat = ['Kình Dương', 'Đà La', 'Địa Không', 'Địa Kiếp', 'Hỏa Tinh', 'Linh Tinh'];
  for (const name of lucSat) {
    assert.ok(allStarNames.has(name), `Missing Lục Sát star: ${name}`);
  }

  assert.equal(chart.tuanBranches.length, 2);
  assert.notEqual(chart.tuanBranches[0], chart.tuanBranches[1]);
  assert.equal(chart.trietBranches.length, 2);
  assert.notEqual(chart.trietBranches[0], chart.trietBranches[1]);
  assert.equal(chart.palaces.filter((p) => p.hasTuan).length, 2);
  assert.equal(chart.palaces.filter((p) => p.hasTriet).length, 2);
});

test('Tử Vi Master: dynamic referenceYear shifts Đại Vận, Tiểu Hạn, and Lưu Niên accurately', () => {
  const c2026 = calculateTuVi(SAMPLE_PROFILE, 2026);
  const c2035 = calculateTuVi(SAMPLE_PROFILE, 2035);

  assert.equal(c2026.referenceYear, 2026);
  assert.equal(c2035.referenceYear, 2035);
  assert.equal(c2035.ageVirtual - c2026.ageVirtual, 9);

  assert.equal(c2026.palaces.filter((p) => p.isAnnualLimit).length, 1);
  assert.equal(c2026.palaces.filter((p) => p.isTieuHan).length, 1);
  assert.equal(c2026.palaces.filter((p) => p.isCurrentMajorLimit).length, 1);

  assert.notEqual(c2026.annualLimitBranch, c2035.annualLimitBranch);
  assert.notEqual(c2026.tieuHanBranch, c2035.tieuHanBranch);
});

test('Tử Vi Master: getTamPhuongTuChinhForBranch returns 4 distinct classical axes (self, +4, +8, +6)', () => {
  const chart = calculateTuVi(SAMPLE_PROFILE, 2026);
  for (let b = 0; b < 12; b++) {
    const group = getTamPhuongTuChinhForBranch(chart, b);
    assert.equal(group.roles.length, 4);
    assert.equal(group.self.branchIdx, b);
    assert.equal(group.tamHopA.branchIdx, (b + 4) % 12);
    assert.equal(group.tamHopB.branchIdx, (b + 8) % 12);
    assert.equal(group.opposite.branchIdx, (b + 6) % 12);
    const branches = group.roles.map((g) => g.branchIdx);
    assert.deepEqual(branches, [b, (b + 4) % 12, (b + 8) % 12, (b + 6) % 12]);
    assert.equal(new Set(branches).size, 4);
  }
});

test('Kinh Dịch Master: Kinh Phòng 8-Palace maps all 64 unique hexagrams evenly (8 palaces × 8 generations)', () => {
  const palaceCounts = new Map<string, number>();
  const genPairs = new Set<string>();

  for (const h of HEXAGRAMS_64) {
    const bits = `${h.lower}${h.upper}`;
    const info = getHexagramPalaceInfo(bits);
    assert.ok(info.palaceName.length > 0);
    assert.ok(info.palaceElement.length > 0);
    assert.ok(info.generationIndex >= 0 && info.generationIndex <= 7);
    assert.ok(info.theLine >= 1 && info.theLine <= 6);
    assert.ok(info.ungLine >= 1 && info.ungLine <= 6);
    assert.notEqual(info.theLine, info.ungLine);

    palaceCounts.set(info.palaceName, (palaceCounts.get(info.palaceName) ?? 0) + 1);
    genPairs.add(`${info.palaceName}:${info.generationIndex}`);
  }

  assert.equal(palaceCounts.size, 8);
  for (const [palace, count] of palaceCounts.entries()) {
    assert.equal(count, 8, `Palace ${palace} should contain exactly 8 hexagrams`);
  }
  assert.equal(genPairs.size, 64);
});

test('Kinh Dịch Master: interpretIChingLines builds Quẻ Thác, Quẻ Tống, and canonical Nạp Giáp / Lục Thân / Thế-Ứng', () => {
  const res = interpretIChingLines([7, 8, 7, 9, 8, 6], 'Kiểm thử cấu trúc Kinh Dịch');
  assert.equal(res.lineDetails.length, 6);
  assert.equal(res.lineDetails.filter((l) => l.roleBadge === 'Thế').length, 1);
  assert.equal(res.lineDetails.filter((l) => l.roleBadge === 'Ứng').length, 1);

  const validLucThan = new Set(['Huynh Đệ', 'Tử Tôn', 'Thê Tài', 'Quan Quỷ', 'Phụ Mẫu']);
  for (const d of res.lineDetails) {
    assert.ok(validLucThan.has(d.lucThan), `Invalid Lục Thân: ${d.lucThan}`);
    assert.ok(d.canChi.length > 0);
  }

  // Double opposite (Quẻ Thác của Quẻ Thác) must return the original primary hexagram
  const oppositeLines = res.oppositeHexagram.bits
    .split('')
    .map((b) => (b === '1' ? 7 : 8) as 7 | 8);
  const backToPrimary = interpretIChingLines(oppositeLines, 'check');
  assert.equal(backToPrimary.oppositeHexagram.number, res.primaryHexagram.number);

  // Reverse (Quẻ Tống) bits must equal exact reversed binary of primary
  assert.equal(
    res.reverseHexagram.bits,
    res.primaryHexagram.bits.split('').reverse().join('')
  );
});

test('Kinh Dịch Master: castMaiHoaByDateTime is deterministic and produces exactly 1 moving line', () => {
  const fixedDate = new Date('2026-09-10T08:15:00.000Z');
  const r1 = castMaiHoaByDateTime(fixedDate, 7, 'Mai hoa test');
  const r2 = castMaiHoaByDateTime(fixedDate, 7, 'Mai hoa test');
  assert.equal(r1.primaryHexagram.number, r2.primaryHexagram.number);
  assert.deepEqual(r1.movingLineIndices, r2.movingLineIndices);
  assert.equal(r1.movingLineIndices.length, 1);
  assert.ok(r1.method.includes('Mai Hoa Dịch Số'));
});

test('Kinh Dịch Master: tossThreeCoinsOnce returns 3 faces in {2,3} summing to value 6..9', () => {
  for (let i = 0; i < 40; i++) {
    const toss = tossThreeCoinsOnce();
    assert.equal(toss.faces.length, 3);
    let sum = 0;
    for (const f of toss.faces) {
      assert.ok(f === 2 || f === 3);
      sum += f;
    }
    assert.equal(toss.value, sum);
    assert.ok(toss.value >= 6 && toss.value <= 9);
  }
});
