import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBatTu } from './battu';
import { buildLedgerPayloadFromBiasCourt, runBiasCourtTrial } from './biasCourt';
import type { BirthProfile, PredictionRecord } from '../types';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'b-3',
  userId: 'u-3',
  label: 'Chính',
  fullName: 'Lê Thu Hà',
  inputType: 'solar',
  year: 1995,
  month: 11,
  day: 8,
  hour: 10,
  minute: 15,
  timeCertainty: 'exact',
  genderConvention: 'female',
  birthPlace: 'Đà Nẵng',
  latitude: 16.0544,
  longitude: 108.2022,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('Bias Court produces deterministic hexagram audit, haircut, Kill-Switch, and 48h locks', () => {
  const batTu = calculateBatTu(SAMPLE_BIRTH);
  const baseInput = {
    title: 'Mở rộng chi nhánh sản phẩm mới tại TP.HCM',
    category: 'project' as const,
    horizonDays: 90,
    selfConfidencePct: 85,
    exposure: 'high' as const,
    thesis: 'Đã có khách hàng hỏi mua thử nhưng chưa ký hợp đồng trả tiền.',
  };

  const c1 = runBiasCourtTrial({
    input: baseInput,
    batTu,
    bigFive: {
      openness: 75,
      conscientiousness: 48,
      extraversion: 62,
      agreeableness: 55,
      neuroticism: 66,
      completedAt: '2026-01-01T00:00:00.000Z',
      itemCount: 50,
    },
    behavior: null,
    predictions: [],
    nowIso: '2026-05-10T08:00:00.000Z',
  });
  const c2 = runBiasCourtTrial({
    input: baseInput,
    batTu,
    bigFive: null,
    behavior: null,
    predictions: [],
    nowIso: '2026-05-10T08:00:00.000Z',
  });

  assert.equal(c1.hexagram.primaryHexagram.number, c2.hexagram.primaryHexagram.number);
  assert.ok(c1.adjustedProbabilityPct < baseInput.selfConfidencePct);
  assert.ok(c1.adjustedProbabilityPct < c2.adjustedProbabilityPct); // extra psy blind-spot penalty
  assert.equal(c1.riskLocks48hVi.length, 3);
  assert.ok(c1.killSwitchVi.includes('BẮT BUỘC'));
  assert.ok(c1.primaryFailureModeVi.includes('Mở rộng chi nhánh'));

  const payload = buildLedgerPayloadFromBiasCourt(c1);
  const shareSum = payload.scenarios.reduce((acc, s) => acc + s.probabilityShare, 0);
  assert.equal(shareSum, 100);
  assert.equal(payload.predictionProbability, Number((c1.adjustedProbabilityPct / 100).toFixed(2)));
});

test('Bias Court confronts verified ledger overconfidence bias directly', () => {
  const overconfidentPreds: PredictionRecord[] = [0.9, 0.85, 0.8].map((p, idx) => ({
    predictionId: `OC-${idx}`,
    userId: 'u-3',
    predictionCategory: 'finance',
    targetEvent: `Bet ${idx}`,
    successDefinition: 'win',
    predictionProbability: p,
    baselineProbability: 0.5,
    forecastHorizonDays: 30,
    targetDueDate: '2026-02-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    lockedAt: '2026-01-01T00:00:00.000Z',
    integrityHash: 'b'.repeat(64),
    modelVersion: 'ODF-v1',
    evidenceSnapshot: '',
    assumptions: [],
    uncertaintyFactors: [],
    verificationMethod: 'check',
    scenarios: [],
    epistemicClass: 'PROBABILISTIC',
    outcome: {
      outcomeId: `O-${idx}`,
      predictionId: `OC-${idx}`,
      status: idx === 2 ? 'SUCCEEDED' : 'FAILED',
      observedResult: idx === 2 ? '1' : '0',
      outcomeVerifiedAt: '2026-02-02T00:00:00.000Z',
      verificationMethod: 'check',
      verifierNote: '',
    },
  }));

  const trial = runBiasCourtTrial({
    input: {
      title: 'Tăng gấp đôi vốn đầu tư tháng này',
      category: 'finance',
      horizonDays: 60,
      selfConfidencePct: 80,
      exposure: 'high',
      thesis: 'Thị trường đang lên mạnh và bạn bè cũng đang thắng lớn gần đây.',
    },
    batTu: calculateBatTu(SAMPLE_BIRTH),
    bigFive: null,
    behavior: {
      decisionStyle: 'intuitive',
      financialHabit: 'opportunistic',
      disciplineScore: 5,
      resilienceScore: 6,
      primarySkills: [],
      socialBoundaryStyle: 'open',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    predictions: overconfidentPreds,
    nowIso: '2026-05-10T08:00:00.000Z',
  });

  assert.ok(trial.crossExamNotes.some((n) => n.findingVi.includes('tự tin cao hơn thực tế')));
  assert.ok(trial.confidencePenaltyPct >= 25);
});
