import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBatTu } from '../calculations/battu';
import { calculateTuVi } from '../calculations/tuvi';
import { calculateNatalChart } from '../calculations/astrology';
import type { BirthProfile } from '../types';
import { runLocalExpertCouncil } from './localExpertEngine';
import { isSafeAiBaseUrl } from '../../../server/aiGateway';

const SAMPLE_BIRTH: BirthProfile = {
  id: 'bp-test',
  userId: 'u-test',
  label: 'Test',
  fullName: 'Nguyen Van A',
  inputType: 'solar',
  year: 1990,
  month: 6,
  day: 15,
  hour: 9,
  minute: 30,
  timeCertainty: 'exact',
  genderConvention: 'male',
  birthPlace: 'Ho Chi Minh City',
  latitude: 10.7769,
  longitude: 106.7009,
  timezoneOffsetHours: 7,
  timezoneIana: 'Asia/Ho_Chi_Minh',
  currentGoals: ['Build 6-month emergency fund'],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('runLocalExpertCouncil returns honest INSUFFICIENT_DATA when context is empty', () => {
  const session = runLocalExpertCouncil({
    userId: 'u1',
    question: 'Should I switch roles this year?',
    domain: 'Sự nghiệp & Tài chính',
    language: 'vi',
    birth: null,
    batTu: null,
    tuVi: null,
    natal: null,
    bigFive: null,
    behavior: null,
    predictions: [],
  });
  assert.equal(session.mode, 'LOCAL_EXPERT_ENGINE');
  assert.equal(session.agents.length, 7);
  assert.equal(session.overallStatus, 'INSUFFICIENT_DATA');
  assert.equal(session.agents.find((a) => a.agentId === 'EASTERN_METAPHYSICS')?.status, 'INSUFFICIENT_DATA');
  assert.equal(session.agents.find((a) => a.agentId === 'WESTERN_ASTROLOGY')?.status, 'INSUFFICIENT_DATA');
  assert.equal(session.agents.find((a) => a.agentId === 'HUMAN_PSYCHOLOGY')?.status, 'INSUFFICIENT_DATA');
});

test('runLocalExpertCouncil grounds 7 agents in real calculated charts and enforces SYMBOLIC', () => {
  const batTu = calculateBatTu(SAMPLE_BIRTH);
  const tuVi = calculateTuVi(SAMPLE_BIRTH);
  const natal = calculateNatalChart(SAMPLE_BIRTH);
  const session = runLocalExpertCouncil({
    userId: 'u2',
    question: 'Ưu tiên học chuyên môn sâu hay quản lý năm nay?',
    domain: 'Sự nghiệp & Tài chính',
    language: 'vi',
    birth: SAMPLE_BIRTH,
    batTu,
    tuVi,
    natal,
    bigFive: {
      openness: 75,
      conscientiousness: 80,
      extraversion: 45,
      agreeableness: 60,
      neuroticism: 35,
      itemCount: 15,
      completedAt: '2026-01-01T00:00:00.000Z',
    },
    behavior: null,
    predictions: [],
  });
  assert.equal(session.mode, 'LOCAL_EXPERT_ENGINE');
  assert.equal(session.agents.length, 7);
  assert.equal(session.overallStatus, 'COMPLETED');
  assert.equal(session.agents.find((a) => a.agentId === 'EASTERN_METAPHYSICS')?.epistemicClass, 'SYMBOLIC');
  assert.equal(session.agents.find((a) => a.agentId === 'WESTERN_ASTROLOGY')?.epistemicClass, 'SYMBOLIC');
  assert.ok(session.agents[0].summary.includes(batTu.dayMaster.stemName));
  assert.ok(session.synthesis.recommendedActions.some((a) => a.includes('Build 6-month emergency fund')));
});

test('isSafeAiBaseUrl blocks SSRF targets and accepts standard HTTPS LLM endpoints', () => {
  assert.equal(isSafeAiBaseUrl('https://api.openai.com/v1'), true);
  assert.equal(isSafeAiBaseUrl('https://api.deepseek.com/v1'), true);
  assert.equal(isSafeAiBaseUrl('https://openrouter.ai/api/v1'), true);
  assert.equal(isSafeAiBaseUrl('https://api.groq.com/openai/v1'), true);
  assert.equal(isSafeAiBaseUrl('https://api.openai.com/v1/chat/completions'), true);

  assert.equal(isSafeAiBaseUrl('http://api.openai.com/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://localhost:8080/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://127.0.0.1/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeAiBaseUrl('https://10.0.0.1/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://192.168.1.5/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://172.16.0.1/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://user:pass@api.openai.com/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://[::1]/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://[fd00::1]/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://[fe80::1]/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://[::ffff:127.0.0.1]/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://2130706433/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://0x7f000001/v1'), false);
  assert.equal(isSafeAiBaseUrl('https://metadata.google.internal/v1'), false);
});
