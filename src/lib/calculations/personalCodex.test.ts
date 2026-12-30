import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBatTu } from './battu';
import { calculateTuVi } from './tuvi';
import { calculateNatalChart } from './astrology';
import { calculateNumerology } from './numerology';
import { buildPersonalCodex, formatCodexMarkdown } from './personalCodex';
import type { BirthProfile, PredictionRecord } from '../types';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'b-1',
  userId: 'u-1',
  label: 'Chính',
  fullName: 'Nguyễn Minh Quân',
  inputType: 'solar',
  year: 1992,
  month: 7,
  day: 14,
  hour: 9,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Hà Nội',
  latitude: 21.0285,
  longitude: 105.8542,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: ['Xây dựng sự nghiệp bền vững'],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeVerifiedPrediction(id: string, prob: number, succeeded: boolean): PredictionRecord {
  return {
    predictionId: id,
    userId: 'u-1',
    predictionCategory: 'career',
    targetEvent: `Sự kiện ${id}`,
    successDefinition: 'Đạt KPI',
    predictionProbability: prob,
    baselineProbability: 0.5,
    forecastHorizonDays: 30,
    targetDueDate: '2026-02-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    lockedAt: '2026-01-01T00:00:00.000Z',
    integrityHash: 'a'.repeat(64),
    modelVersion: 'ODF-v1',
    evidenceSnapshot: 'snap',
    assumptions: ['a'],
    uncertaintyFactors: ['u'],
    verificationMethod: 'check',
    scenarios: [],
    epistemicClass: 'PROBABILISTIC',
    outcome: {
      outcomeId: `o-${id}`,
      predictionId: id,
      status: succeeded ? 'SUCCEEDED' : 'FAILED',
      observedResult: succeeded ? '1' : '0',
      outcomeVerifiedAt: '2026-02-02T00:00:00.000Z',
      verificationMethod: 'check',
      verifierNote: '',
    },
  };
}

test('Personal Codex builds v1.0 foundation charter with all 5 laws when only birth data exists', () => {
  const report = buildPersonalCodex({
    birth: SAMPLE_BIRTH,
    batTu: calculateBatTu(SAMPLE_BIRTH),
    tuVi: calculateTuVi(SAMPLE_BIRTH),
    natal: calculateNatalChart(SAMPLE_BIRTH),
    numerology: calculateNumerology(SAMPLE_BIRTH),
    bigFive: null,
    behavior: null,
    predictions: [],
  });
  assert.equal(report.version, 'v1.0');
  assert.equal(report.laws.length, 5);
  assert.equal(report.completedLayers, 1);
  assert.equal(report.missingLinks.length, 3);
  assert.ok(report.laws.every((l) => l.evidenceVi.length >= 2 && l.directiveVi.length > 10));
});

test('Personal Codex upgrades to v2.0 and flags real overconfidence bias from verified ledger', () => {
  const predictions = [
    makeVerifiedPrediction('P1', 0.9, false),
    makeVerifiedPrediction('P2', 0.85, false),
    makeVerifiedPrediction('P3', 0.8, true),
    makeVerifiedPrediction('P4', 0.9, false),
    makeVerifiedPrediction('P5', 0.85, true),
  ];
  const report = buildPersonalCodex({
    birth: SAMPLE_BIRTH,
    batTu: calculateBatTu(SAMPLE_BIRTH),
    tuVi: calculateTuVi(SAMPLE_BIRTH),
    natal: calculateNatalChart(SAMPLE_BIRTH),
    numerology: calculateNumerology(SAMPLE_BIRTH),
    bigFive: {
      openness: 78,
      conscientiousness: 46,
      extraversion: 60,
      agreeableness: 38,
      neuroticism: 66,
      completedAt: '2026-01-02T00:00:00.000Z',
      itemCount: 50,
    },
    behavior: {
      decisionStyle: 'analytical',
      financialHabit: 'balanced',
      disciplineScore: 7,
      resilienceScore: 8,
      primarySkills: ['Chiến lược'],
      socialBoundaryStyle: 'selective',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    predictions,
  });
  assert.equal(report.version, 'v2.0');
  assert.equal(report.completedLayers, 4);
  assert.equal(report.missingLinks.length, 0);
  assert.ok(report.laws[1].evidenceVi[0].includes('tự tin quá mức'));
  const md = formatCodexMarkdown(report, 'vi');
  assert.ok(md.includes('HIẾN PHÁP CÁ NHÂN SỐNG · v2.0'));
  assert.ok(md.includes('## V.'));
});
