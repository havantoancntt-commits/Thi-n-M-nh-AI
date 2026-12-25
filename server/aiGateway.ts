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
  agentName: z.string(),
  roleTitle: z.string(),
  status: z.enum(['COMPLETED', 'INSUFFICIENT_DATA']),
  epistemicClass: z.enum(['VERIFIED', 'PROBABILISTIC', 'SYMBOLIC', 'HYPOTHESIS', 'UNKNOWN']),
  summary: z.string(),
  arguments: z.array(z.string()),
  evidenceSources: z.array(z.string()),
  assumptions: z.array(z.string()),
  limitations: z.array(z.string()),
  contradictionsFound: z.array(z.string()),
  actionableGuidance: z.array(z.string()),
});

const llmCouncilPayloadSchema = z.object({
  overallStatus: z.enum(['COMPLETED', 'INSUFFICIENT_DATA']),
  dataQualityNote: z.string(),
  agents: z.array(agentSchema).length(7),
  synthesis: z.object({
    coreInsight: z.string(),
    convergences: z.array(z.string()),
    divergences: z.array(z.string()),
    verifiedFacts: z.array(z.string()),
    symbolicThemes: z.array(z.string()),
    hypotheses: z.array(z.string()),
    unknowns: z.array(z.string()),
    recommendedActions: z.array(z.string()),
    ethicsReminder: z.string(),
  }),
});

/** Validates that a configured OpenAI-compatible base URL is public HTTPS (blocks SSRF targets). */
export function isSafeAiBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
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
  const baseUrl = (process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, '');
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
  const baseUrl = (process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, '');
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
  const buildLocal = () => {
    const birth = params.workspace.birthProfile;
    const batTu = birth ? calculateBatTu(birth) : null;
    const tuVi = birth ? calculateTuVi(birth) : null;
    const natal = birth ? calculateNatalChart(birth) : null;
    return runLocalExpertCouncil({
      userId: params.userId,
      question: params.question,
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
  };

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

  // Try configured external provider first; gracefully fall back to local ODF engine on outage/quota
  if (status.providerMode === 'OPENAI_COMPAT') {
    try {
      const session = await runOpenAiCompatCouncil(params);
      return { session, fallbackUsed: false };
    } catch (err) {
      console.error('OpenAI-compatible gateway failed, falling back to local engine:', err);
      if (status.geminiConfigured) {
        try {
          const gemSession = await runLiveGeminiCouncil(params);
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
    const session = await runLiveGeminiCouncil(params);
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
