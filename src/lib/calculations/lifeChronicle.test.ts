import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBatTu } from './battu';
import { calculateNatalChart } from './astrology';
import {
  buildLifeChronicle,
  formatChronicleMarkdown,
  type ChronicleMilestone,
} from './lifeChronicle';
import type { BirthProfile, PredictionRecord } from '../types';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'b-lc1',
  userId: 'u-lc1',
  label: 'Chính',
  fullName: 'Trần Gia Huy',
  inputType: 'solar',
  year: 1990,
  month: 3,
  day: 21,
  hour: 15,
  minute: 0,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'TP. Hồ Chí Minh',
  latitude: 10.7769,
  longitude: 106.7009,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('Life Chronicle builds honest empty stats when zero milestones are pinned', () => {
  const report = buildLifeChronicle({
    birth: SAMPLE_BIRTH,
    batTu: calculateBatTu(SAMPLE_BIRTH),
    natal: calculateNatalChart(SAMPLE_BIRTH),
    milestones: [],
    predictions: [],
    currentYear: 2026,
    futureYears: 10,
  });

  assert.equal(report.birthYear, 1990);
  assert.equal(report.endYear, 2036);
  assert.equal(report.years.length, 47);
  assert.equal(report.stats.totalMilestones, 0);
  assert.equal(report.stats.avgPeakRhythm, null);
  assert.equal(report.stats.avgChallengeRhythm, null);
  assert.ok(report.years.some((y) => y.isCurrentYear && y.year === 2026));
  assert.ok(report.years.some((y) => y.isBirthYear && y.year === 1990));
});

test('Life Chronicle overlays milestones & Ledger predictions accurately and exports Markdown', () => {
  const milestones: ChronicleMilestone[] = [
    {
      id: 'm1',
      year: 2018,
      title: 'Khởi nghiệp dự án đầu tiên',
      category: 'career',
      valence: 'peak',
      note: 'Tăng trưởng ổn định năm đầu.',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'm2',
      year: 2022,
      title: 'Tái cấu trúc & đổi môi trường',
      category: 'relocation',
      valence: 'shift',
      note: 'Chuyển sang làm việc độc lập.',
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ];

  const pred: PredictionRecord = {
    predictionId: 'P-LC-1',
    userId: 'u-lc1',
    predictionCategory: 'career',
    targetEvent: 'Ra mắt sản phẩm toàn cầu',
    successDefinition: '1000 người dùng',
    predictionProbability: 0.72,
    baselineProbability: 0.5,
    forecastHorizonDays: 180,
    targetDueDate: '2027-06-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    lockedAt: '2026-01-01T00:00:00.000Z',
    integrityHash: 'c'.repeat(64),
    modelVersion: 'ODF-v1',
    evidenceSnapshot: '',
    assumptions: [],
    uncertaintyFactors: [],
    verificationMethod: '',
    scenarios: [],
    epistemicClass: 'PROBABILISTIC',
  };

  const report = buildLifeChronicle({
    birth: SAMPLE_BIRTH,
    batTu: calculateBatTu(SAMPLE_BIRTH),
    natal: calculateNatalChart(SAMPLE_BIRTH),
    milestones,
    predictions: [pred],
    currentYear: 2026,
    futureYears: 10,
  });

  assert.equal(report.stats.totalMilestones, 2);
  assert.equal(report.stats.peakCount, 1);
  assert.equal(report.stats.shiftCount, 1);
  assert.ok(typeof report.stats.avgPeakRhythm === 'number');

  const y2018 = report.years.find((y) => y.year === 2018)!;
  const y2027 = report.years.find((y) => y.year === 2027)!;
  assert.equal(y2018.milestones.length, 1);
  assert.equal(y2027.predictions.length, 1);

  const md = formatChronicleMarkdown(report, 'Trần Gia Huy', 'vi');
  assert.ok(md.includes('Khởi nghiệp dự án đầu tiên'));
  assert.ok(md.includes('Ra mắt sản phẩm toàn cầu'));
});
