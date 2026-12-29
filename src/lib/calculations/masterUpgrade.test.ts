import test from 'node:test';
import assert from 'node:assert/strict';
import type { BirthProfile } from '../types';
import { calculateNatalChart } from './astrology';
import { calculateBatTu } from './battu';
import { calculateTuVi } from './tuvi';
import { interpretIChingLines } from './iching';
import { calculateBatTrach, calculateNumerology } from './numerology';
import { computeCrossSystemConvergence } from './convergence';

const SAMPLE_PROFILE: BirthProfile = {
  id: 'bp-test',
  userId: 'u-test',
  label: 'Hồ sơ kiểm thử',
  fullName: 'Nguyen Minh An',
  inputType: 'solar',
  day: 14,
  month: 5,
  year: 1995,
  hour: 9,
  minute: 30,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  birthPlace: 'TP. Hồ Chí Minh',
  latitude: 10.7769,
  longitude: 106.7009,
  genderConvention: 'male',
  timeCertainty: 'exact',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('Western Astrology computes Lunar Nodes, Chart Ruler, Lunar Phase, Retrogrades, and Modalities', () => {
  const chart = calculateNatalChart(SAMPLE_PROFILE, new Date('2026-06-15T12:00:00Z'));
  // Nodes must be exactly 180 degrees apart
  let nodeDiff = Math.abs(chart.northNode.longitude - chart.southNode.longitude);
  if (nodeDiff > 180) nodeDiff = 360 - nodeDiff;
  assert.ok(Math.abs(nodeDiff - 180) < 0.05, `Expected ~180°, got ${nodeDiff}`);

  // Modality counts must sum to 10 planets
  const modSum = chart.modalityBalance.Cardinal + chart.modalityBalance.Fixed + chart.modalityBalance.Mutable;
  assert.equal(modSum, 10);

  // Sun and Moon can never be retrograde
  assert.equal(chart.planets.find((p) => p.id === 'sun')?.isRetrograde, false);
  assert.equal(chart.planets.find((p) => p.id === 'moon')?.isRetrograde, false);

  // Chart ruler matches one of the natal planets
  assert.ok(chart.planets.some((p) => p.id === chart.chartRuler.planetId));

  // Lunar phase illumination bounded 0..100
  assert.ok(chart.lunarPhase.illuminationPct >= 0 && chart.lunarPhase.illuminationPct <= 100);
  assert.ok(chart.lunarPhase.phaseVi.length > 0);
});

test('Bát Tự computes classical interactions, 2 Không Vong branches, and Thần Sát list', () => {
  const bt = calculateBatTu(SAMPLE_PROFILE, 2026);
  assert.equal(bt.khongVongBranches.length, 2);
  assert.notEqual(bt.khongVongBranches[0], bt.khongVongBranches[1]);
  assert.ok(Array.isArray(bt.interactions));
  assert.ok(Array.isArray(bt.thanSat));
  // Total weighted Five Elements should be substantially > 8 (4 stems + 4 branches + seasonal + hidden stems)
  const total = Object.values(bt.elementDistribution).reduce((a, b) => a + b, 0);
  assert.ok(total > 10 && total < 16, `Unexpected total weight: ${total}`);
});

test('Tử Vi Đẩu Số places 14 main stars, 15 auxiliary stars, Vòng Tràng Sinh, Chủ Mệnh/Chủ Thân, and Tam Phương Tứ Chính', () => {
  const tv = calculateTuVi(SAMPLE_PROFILE, 2026);
  const allStars = tv.palaces.flatMap((p) => p.stars);
  const mainCount = allStars.filter((s) => s.group === 'Chính tinh').length;
  const auxNames = new Set(allStars.filter((s) => s.group === 'Phụ tinh').map((s) => s.name));
  assert.equal(mainCount, 14);
  for (const required of ['Lộc Tồn', 'Kình Dương', 'Đà La', 'Thiên Khôi', 'Thiên Việt', 'Thiên Mã', 'Địa Không', 'Địa Kiếp', 'Hồng Loan', 'Thiên Hỷ']) {
    assert.ok(auxNames.has(required), `Missing auxiliary star: ${required}`);
  }
  const uniqueStages = new Set(tv.palaces.map((p) => p.trangSinhStage));
  assert.equal(uniqueStages.size, 12);
  assert.equal(tv.tamPhuongTuChinh.length, 4);
  assert.ok(tv.chuMenhStar.length > 0 && tv.chuThanStar.length > 0);
});

test('I Ching computes trigram Five-Element dynamic and Yin/Yang line balance', () => {
  // Thuần Càn (111111) -> 6 Yang / 0 Yin, Tỷ hòa
  const qian = interpretIChingLines([7, 7, 7, 7, 7, 7], 'Test');
  assert.equal(qian.yangCount, 6);
  assert.equal(qian.yinCount, 0);
  assert.ok(qian.elementDynamic.relation.includes('Tỷ hòa'));

  // Thủy Hỏa Ký Tế (lower Ly=101 Hỏa, upper Khảm=010 Thủy -> Thủy khắc Hỏa -> Ngoại khắc Nội)
  const kyTe = interpretIChingLines([7, 8, 7, 8, 7, 8], 'Test');
  assert.equal(kyTe.yangCount, 3);
  assert.equal(kyTe.yinCount, 3);
  assert.ok(kyTe.elementDynamic.relation.includes('Ngoại khắc Nội'));
});

test('Numerology computes 4 Pinnacles/Challenges, Maturity, Balance, Personal Month/Day, and Karmic Debt', () => {
  const num = calculateNumerology(SAMPLE_PROFILE, 2026, new Date('2026-06-15T00:00:00Z'));
  assert.equal(num.pinnacles.length, 4);
  assert.ok(num.maturityNumber >= 1 && num.maturityNumber <= 33);
  assert.ok(num.balanceNumber >= 1 && num.balanceNumber <= 9);
  assert.ok(num.personalMonth >= 1 && num.personalMonth <= 9);
  assert.ok(num.personalDay >= 1 && num.personalDay <= 9);

  // Person born on day 14 triggers 14/5 karmic debt
  assert.ok(num.karmicDebts.some((d) => d.includes('14/5')));

  // Bát Trạch star guidance differs per star
  const bt = calculateBatTrach(SAMPLE_PROFILE);
  const notes = new Set(bt.favorableDirections.map((d) => d.note));
  assert.equal(notes.size, 4);
});

test('5-System Cross-Validation Convergence Engine fuses 4 or 5 systems cleanly', () => {
  const batTu = calculateBatTu(SAMPLE_PROFILE, 2026);
  const tuVi = calculateTuVi(SAMPLE_PROFILE, 2026);
  const natal = calculateNatalChart(SAMPLE_PROFILE, new Date('2026-06-15T12:00:00Z'));
  const numerology = calculateNumerology(SAMPLE_PROFILE, 2026, new Date('2026-06-15T00:00:00Z'));

  const fourSys = computeCrossSystemConvergence({ batTu, tuVi, natal, numerology, bigFive: null });
  assert.equal(fourSys.activeSystemCount, 4);
  assert.equal(fourSys.axes.length, 5);
  assert.ok(fourSys.convergenceIndex >= 0 && fourSys.convergenceIndex <= 100);
  assert.equal(fourSys.strengthsVi.length, 3);

  const fiveSys = computeCrossSystemConvergence({
    batTu,
    tuVi,
    natal,
    numerology,
    bigFive: { openness: 84, conscientiousness: 76, extraversion: 62, agreeableness: 71, neuroticism: 38, completedAt: '2026-06-01T00:00:00Z', itemCount: 25 },
  });
  assert.equal(fiveSys.activeSystemCount, 5);
  assert.equal(fiveSys.axes[0].drivers.length, 5);
});
