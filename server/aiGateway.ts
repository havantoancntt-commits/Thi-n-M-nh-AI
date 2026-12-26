/**
 * Zero-Lock-In Multi-Provider AI Council Gateway.
 * Supports:
 * 1. OpenAI-compatible providers (OpenAI, DeepSeek, Groq, OpenRouter, Mistral, Together, etc.)
 *    configured via server-side env vars: AI_API_KEY, AI_BASE_URL, AI_MODEL.
 * 2. Google Gemini API (GEMINI_API_KEY) via server/geminiCouncil.ts.
 * 3. Built-in deterministic ODF Expert Engine (LOCAL_EXPERT_ENGINE) — zero API keys, always available.
 *
 * Security:
 * - Never accepts API keys or arbitrary endpoints from client UI.
 * - Enforces HTTPS-only public hosts on AI_BASE_URL to prevent SSRF.
 * - Validates LLM outputs with strict Zod schema and enforces epistemic honesty.
 */

import crypto from 'crypto';
import { z } from 'zod';
import { calculateBatTu } from '../src/lib/calculations/battu';
import { calculateTuVi } from '../src/lib/calculations/tuvi';
import { calculateNatalChart } from '../src/lib/calculations/astrology';
import { evaluatePredictions } from '../src/lib/forecast/metrics';
import {
  LOCAL_EXPERT_MODEL_VERSION,
  runLocalExpertCouncil,
} from '../src/lib/council/localExpertEngine';
import { COUNCIL_MODEL, isGeminiConfigured, runLiveGeminiCouncil } from './geminiCouncil';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  CouncilSession,
  Language,
  PredictionRecord,
} from '../src/lib/types';

export type AiProviderMode = 'GEMINI' | 'OPENAI_COMPAT' | 'LOCAL_ENGINE';

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

const agentSchema = z.object({
  agentId: z.enum([
    'EASTERN_METAPHYSICS',
    'WESTERN_ASTROLOGY',
    'HUMAN_PSYCHOLOGY',
    'DATA_INTELLIGENCE',
    'FORECASTING',
    'CRITICAL_THINKING',
    'SUPREME_SYNTHESIS',
  ]),
  agentName: z.string().min(1).max(160),
  roleTitle: z.string().min(1).max(160),
  status: z.enum(['COMPLETED', 'INSUFFICIENT_DATA']),
  epistemicClass: z.enum(['VERIFIED', 'PROBABILISTIC', 'SYMBOLIC', 'HYPOTHESIS', 'UNKNOWN']),
  summary: z.string().max(1500),
  arguments: z.array(z.string().max(800)).max(10),
  evidenceSources: z.array(z.string().max(300)).max(10),
  assumptions: z.array(z.string().max(400)).max(8),
  limitations: z.array(z.string().max(400)).max(8),
  contradictionsFound: z.array(z.string().max(400)).max(8),
  actionableGuidance: z.array(z.string().max(500)).max(8),
});

const REQUIRED_AGENT_IDS = [
  'EASTERN_METAPHYSICS',
  'WESTERN_ASTROLOGY',
  'HUMAN_PSYCHOLOGY',
  'DATA_INTELLIGENCE',
  'FORECASTING',
  'CRITICAL_THINKING',
  'SUPREME_SYNTHESIS',
] as const;

const llmCouncilPayloadSchema = z.object({
  overallStatus: z.enum(['COMPLETED', 'INSUFFICIENT_DATA']),
  dataQualityNote: z.string().max(1000),
  agents: z
    .array(agentSchema)
    .length(7)
    .refine(
      (arr) => new Set(arr.map((a) => a.agentId)).size === REQUIRED_AGENT_IDS.length,
      { message: 'Agents must contain all 7 distinct specialist IDs.' }
    ),
  synthesis: z.object({
    coreInsight: z.string().max(2000),
    convergences: z.array(z.string().max(500)).max(10),
    divergences: z.array(z.string().max(500)).max(10),
    verifiedFacts: z.array(z.string().max(500)).max(12),
    symbolicThemes: z.array(z.string().max(500)).max(12),
    hypotheses: z.array(z.string().max(500)).max(12),
    unknowns: z.array(z.string().max(500)).max(12),
    recommendedActions: z.array(z.string().max(500)).max(10),
    ethicsReminder: z.string().max(1000),
  }),
});

function normalizeAiBaseUrl(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/+$/, '');
}

/** Validates that a configured OpenAI-compatible base URL is public HTTPS (blocks SSRF targets). */
export function isSafeAiBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(normalizeAiBaseUrl(rawUrl));
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost')
    ) {
      return false;
    }
    // Block pure decimal / hex / octal IPv4 encodings (e.g., 2130706433, 0x7f000001)
    if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return false;
    // Block IPv6 private (fc00::/7), link-local (fe80::/10), unspecified, and IPv4-mapped forms
    if (host.includes(':')) {
      if (/^(fc|fd|fe[89ab]|::ffff:|0*:0*:0*:0*:0*:0*:0*:0*$)/i.test(host)) return false;
    }
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^0\./.test(host)) {
      return false;
    }
    const match172 = /^172\.(\d{1,3})\./.exec(host);
    if (match172 && Number(match172[1]) >= 16 && Number(match172[1]) <= 31) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isOpenAiCompatConfigured(): boolean {
  const key = process.env.AI_API_KEY?.trim();
  if (!key || key.length < 10) return false;
  const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL);
  return isSafeAiBaseUrl(baseUrl);
}

export function getAiGatewayStatus(): {
  providerMode: AiProviderMode;
  providerLabel: string;
  geminiConfigured: boolean;
  openaiCompatConfigured: boolean;
  localEngineAvailable: boolean;
  modelName: string;
} {
  const openaiCompat = isOpenAiCompatConfigured();
  const gemini = isGeminiConfigured();

  if (openaiCompat) {
    const model = process.env.AI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
    let hostLabel = 'OpenAI-Compatible';
    try {
      hostLabel = new URL(process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL).hostname;
    } catch {
      // keep default
    }
    return {
      providerMode: 'OPENAI_COMPAT',
      providerLabel: hostLabel,
      geminiConfigured: gemini,
      openaiCompatConfigured: true,
      localEngineAvailable: true,
      modelName: model,
    };
  }

  if (gemini) {
    return {
      providerMode: 'GEMINI',
      providerLabel: 'Google Gemini',
      geminiConfigured: true,
      openaiCompatConfigured: false,
      localEngineAvailable: true,
      modelName: COUNCIL_MODEL,
    };
  }

  return {
    providerMode: 'LOCAL_ENGINE',
    providerLabel: 'ODF Expert Engine',
    geminiConfigured: false,
    openaiCompatConfigured: false,
    localEngineAvailable: true,
    modelName: LOCAL_EXPERT_MODEL_VERSION,
  };
}

async function runOpenAiCompatCouncil(params: {
  userId: string;
  question: string;
  domain: string;
  language: Language;
  contextSnapshot: Record<string, unknown>;
}): Promise<CouncilSession> {
  const apiKey = process.env.AI_API_KEY!.trim();
  const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL);
  const model = process.env.AI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;

  if (!isSafeAiBaseUrl(baseUrl)) {
    throw new Error('UNSAFE_AI_BASE_URL');
  }

  const langLabel = params.language === 'en' ? 'English' : 'Tiếng Việt';
  const systemPrompt = [
    `You are the Multi-Agent Destiny Council orchestrator for Thiên Mệnh AI (Omni Destiny Intelligence).`,
    `Respond STRICTLY in ${langLabel} as a valid JSON object ONLY (no markdown fences).`,
    `JSON keys: overallStatus ("COMPLETED"|"INSUFFICIENT_DATA"), dataQualityNote (string), agents (array of EXACTLY 7 objects with agentId, agentName, roleTitle, status, epistemicClass, summary, arguments[], evidenceSources[], assumptions[], limitations[], contradictionsFound[], actionableGuidance[]), synthesis ({ coreInsight, convergences[], divergences[], verifiedFacts[], symbolicThemes[], hypotheses[], unknowns[], recommendedActions[], ethicsReminder }).`,
    `Exact 7 agentIds in order: EASTERN_METAPHYSICS (SYMBOLIC), WESTERN_ASTROLOGY (SYMBOLIC), HUMAN_PSYCHOLOGY (HYPOTHESIS), DATA_INTELLIGENCE (VERIFIED|UNKNOWN), FORECASTING (PROBABILISTIC), CRITICAL_THINKING (VERIFIED), SUPREME_SYNTHESIS (PROBABILISTIC).`,
    `Ethics & Vietnam Decree 147/2024: cultural symbolism only, no superstition, no death/disaster/guaranteed wealth predictions, no rituals, no medical/legal/debt advice from metaphysics, never invent fake percentages.`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: JSON.stringify({
              question: params.question,
              domain: params.domain,
              providedContext: params.contextSnapshot,
            }),
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OPENAI_COMPAT_HTTP_${res.status}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) throw new Error('EMPTY_OPENAI_COMPAT_RESPONSE');

    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = llmCouncilPayloadSchema.parse(JSON.parse(cleaned));

    const sanitizedAgents = parsed.agents.map((ag) => {
      if (ag.agentId === 'EASTERN_METAPHYSICS' || ag.agentId === 'WESTERN_ASTROLOGY') {
        return { ...ag, epistemicClass: 'SYMBOLIC' as const };
      }
      return ag;
    });

    return {
      sessionId: `CS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      userId: params.userId,
      question: params.question,
      domain: params.domain,
      mode: 'LIVE_OPENAI_COMPAT',
      modelVersion: model,
      createdAt: new Date().toISOString(),
      ...parsed,
      agents: sanitizedAgents,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runSmartCouncilGateway(params: {
  userId: string;
  question: string;
  domain: string;
  language: Language;
  contextSnapshot: Record<string, unknown>;
  enginePreference: 'auto' | 'local';
  hasExternalAiConsent: boolean;
  workspace: {
    birthProfile: BirthProfile | null;
    bigFive: BigFiveScores | null;
    behavior: BehaviorProfile | null;
    predictions: PredictionRecord[];
  };
}): Promise<{ session: CouncilSession; fallbackUsed: boolean; fallbackReason?: string }> {
  const birth = params.workspace.birthProfile;
  const batTu = birth ? calculateBatTu(birth) : null;
  const tuVi = birth ? calculateTuVi(birth) : null;
  const natal = birth ? calculateNatalChart(birth) : null;
  const evalStats = evaluatePredictions(params.workspace.predictions);

  // Build authoritative server-side context snapshot (never trust arbitrary client context payloads)
  const serverContextSnapshot: Record<string, unknown> = {
    birthProfile: birth
      ? {
          date: `${birth.year}-${String(birth.month).padStart(2, '0')}-${String(birth.day).padStart(2, '0')}`,
          time: `${String(birth.hour).padStart(2, '0')}:${String(birth.minute).padStart(2, '0')}`,
          inputType: birth.inputType,
          timeCertainty: birth.timeCertainty,
          goals: birth.currentGoals.slice(0, 5),
        }
      : 'INSUFFICIENT_DATA',
    batTu: batTu
      ? {
          dayMaster: `${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate})`,
          favorableElements: batTu.dayMaster.favorableElements,
          currentYearPillar: `${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi})`,
          currentMonthPillar: `${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi})`,
          elementDistribution: batTu.elementDistribution,
        }
      : 'INSUFFICIENT_DATA',
    tuVi: tuVi
      ? {
          menhBranch: tuVi.menhBranchName,
          cuc: tuVi.cucName,
          napAm: tuVi.napAm,
          annualLimitBranch: tuVi.annualLimitBranch,
        }
      : 'INSUFFICIENT_DATA',
    westernAstrology: natal
      ? {
          sunSign: natal.sunSign.nameEn,
          moonSign: natal.moonSign.nameEn,
          ascendant: natal.ascendant.sign.nameEn,
          elementBalance: natal.elementBalance,
        }
      : 'INSUFFICIENT_DATA',
    bigFive: params.workspace.bigFive ?? 'INSUFFICIENT_DATA',
    behavior: params.workspace.behavior ?? 'INSUFFICIENT_DATA',
    forecastLedger: {
      totalPredictions: evalStats.totalPredictions,
      verifiedCount: evalStats.verifiedCount,
      brierScore: evalStats.brierScore,
      accuracyAt50: evalStats.accuracyAt50,
    },
  };

  const buildLocal = () =>
    runLocalExpertCouncil({
      userId: params.userId,
      question: params.question.trim(),
      domain: params.domain,
      language: params.language,
      birth,
      batTu,
      tuVi,
      natal,
      bigFive: params.workspace.bigFive,
      behavior: params.workspace.behavior,
      predictions: params.workspace.predictions,
      sessionId: `CS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    });

  if (params.enginePreference === 'local') {
    return { session: buildLocal(), fallbackUsed: false };
  }

  const status = getAiGatewayStatus();
  if (status.providerMode === 'LOCAL_ENGINE' || !params.hasExternalAiConsent) {
    return {
      session: buildLocal(),
      fallbackUsed: false,
      fallbackReason:
        status.providerMode === 'LOCAL_ENGINE' ? undefined : 'NO_EXTERNAL_AI_CONSENT',
    };
  }

  const llmParams = {
    userId: params.userId,
    question: params.question.trim(),
    domain: params.domain,
    language: params.language,
    contextSnapshot: serverContextSnapshot,
  };

  // Try configured external provider first; gracefully fall back to local ODF engine on outage/quota
  if (status.providerMode === 'OPENAI_COMPAT') {
    try {
      const session = await runOpenAiCompatCouncil(llmParams);
      return { session, fallbackUsed: false };
    } catch (err) {
      console.error('OpenAI-compatible gateway failed, falling back to local engine:', err);
      if (status.geminiConfigured) {
        try {
          const gemSession = await runLiveGeminiCouncil(llmParams);
          return { session: gemSession, fallbackUsed: true, fallbackReason: 'PRIMARY_PROVIDER_UNAVAILABLE' };
        } catch (err2) {
          console.error('Gemini fallback also failed:', err2);
        }
      }
      return {
        session: buildLocal(),
        fallbackUsed: true,
        fallbackReason: 'UPSTREAM_LLM_UNAVAILABLE',
      };
    }
  }

  try {
    const session = await runLiveGeminiCouncil(llmParams);
    return { session, fallbackUsed: false };
  } catch (err) {
    console.error('Gemini gateway failed, falling back to local engine:', err);
    return {
      session: buildLocal(),
      fallbackUsed: true,
      fallbackReason: 'UPSTREAM_LLM_UNAVAILABLE',
    };
  }
}
