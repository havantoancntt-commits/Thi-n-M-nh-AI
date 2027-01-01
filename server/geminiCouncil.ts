/**
 * Server-side Multi-Agent Destiny Council powered by Gemini API (Interactions API).
 * Strictly calls Gemini ONLY from the server using process.env.GEMINI_API_KEY.
 * Returns structured JSON matching the 7-Agent debate & ODF 5-Layer protocol.
 * Never fabricates AI responses when GEMINI_API_KEY is missing or upstream errors occur.
 */

import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type { CouncilSession } from '../src/lib/types';

export const COUNCIL_MODEL = 'gemini-helium';

/**
 * Resolves the server-side Gemini API key from environment variables.
 * Supports GEMINI_API_KEY (preferred) plus standard Google key aliases,
 * and strips accidental surrounding quotes/whitespace from hosting dashboards.
 */
export function getGeminiApiKey(): string {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
    if (cleaned.length > 0) return cleaned;
  }
  return '';
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 10;
}

const COUNCIL_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    overallStatus: { type: 'string', enum: ['COMPLETED', 'INSUFFICIENT_DATA'] },
    dataQualityNote: { type: 'string' },
    agents: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          agentId: {
            type: 'string',
            enum: [
              'EASTERN_METAPHYSICS',
              'WESTERN_ASTROLOGY',
              'HUMAN_PSYCHOLOGY',
              'DATA_INTELLIGENCE',
              'FORECASTING',
              'CRITICAL_THINKING',
              'SUPREME_SYNTHESIS',
            ],
          },
          agentName: { type: 'string' },
          roleTitle: { type: 'string' },
          status: { type: 'string', enum: ['COMPLETED', 'INSUFFICIENT_DATA'] },
          epistemicClass: {
            type: 'string',
            enum: ['VERIFIED', 'PROBABILISTIC', 'SYMBOLIC', 'HYPOTHESIS', 'UNKNOWN'],
          },
          summary: { type: 'string' },
          arguments: { type: 'array', items: { type: 'string' } },
          evidenceSources: { type: 'array', items: { type: 'string' } },
          assumptions: { type: 'array', items: { type: 'string' } },
          limitations: { type: 'array', items: { type: 'string' } },
          contradictionsFound: { type: 'array', items: { type: 'string' } },
          actionableGuidance: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'agentId',
          'agentName',
          'roleTitle',
          'status',
          'epistemicClass',
          'summary',
          'arguments',
          'evidenceSources',
          'assumptions',
          'limitations',
          'contradictionsFound',
          'actionableGuidance',
        ],
      },
    },
    synthesis: {
      type: 'object',
      properties: {
        coreInsight: { type: 'string' },
        convergences: { type: 'array', items: { type: 'string' } },
        divergences: { type: 'array', items: { type: 'string' } },
        verifiedFacts: { type: 'array', items: { type: 'string' } },
        symbolicThemes: { type: 'array', items: { type: 'string' } },
        hypotheses: { type: 'array', items: { type: 'string' } },
        unknowns: { type: 'array', items: { type: 'string' } },
        recommendedActions: { type: 'array', items: { type: 'string' } },
        ethicsReminder: { type: 'string' },
      },
      required: [
        'coreInsight',
        'convergences',
        'divergences',
        'verifiedFacts',
        'symbolicThemes',
        'hypotheses',
        'unknowns',
        'recommendedActions',
        'ethicsReminder',
      ],
    },
  },
  required: ['overallStatus', 'dataQualityNote', 'agents', 'synthesis'],
} as const;

export async function runLiveGeminiCouncil(params: {
  userId: string;
  question: string;
  domain: string;
  language: 'vi' | 'en';
  contextSnapshot: Record<string, unknown>;
}): Promise<CouncilSession> {
  if (!isGeminiConfigured()) {
    const err = new Error('GEMINI_API_KEY_NOT_CONFIGURED');
    (err as { code?: string }).code = 'GEMINI_API_KEY_NOT_CONFIGURED';
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const langLabel = params.language === 'en' ? 'English' : 'Tiếng Việt';

  const systemInstruction = [
    `You are the Multi-Agent Destiny Council orchestrator for Thiên Mệnh AI (Omni Destiny Intelligence).`,
    `Respond STRICTLY in ${langLabel}. Output valid JSON conforming to the provided schema.`,
    `Generate EXACTLY 7 distinct agent outputs in order:`,
    `1. EASTERN_METAPHYSICS (Tử Vi, Bát Tự, Kinh Dịch - ALWAYS classify as SYMBOLIC)`,
    `2. WESTERN_ASTROLOGY (Tropical Natal Chart & Transits - ALWAYS classify as SYMBOLIC)`,
    `3. HUMAN_PSYCHOLOGY (Big Five, behavior, resilience - HYPOTHESIS unless clinically verified)`,
    `4. DATA_INTELLIGENCE (data quality audit, measurable variables, sample sizes - VERIFIED/UNKNOWN)`,
    `5. FORECASTING (probabilistic scenario framing, uncertainty - PROBABILISTIC; NEVER invent arbitrary percentages without empirical basis)`,
    `6. CRITICAL_THINKING (detects Barnum effect, confirmation bias, missing evidence, contradictions)`,
    `7. SUPREME_SYNTHESIS (integrates clearly separating VERIFIED, PROBABILISTIC, SYMBOLIC, HYPOTHESIS, UNKNOWN)`,
    `Ethics & Legal Compliance rules (NON-NEGOTIABLE, Vietnam Cyber Security Law 2018, PDPL 91/2025/QH15, Decree 147/2024/NĐ-CP, Decree 38/2021/NĐ-CP Art. 14 & Penal Code Art. 320):`,
    `- Frame ALL Eastern/Western metaphysics strictly as cultural reflection and philosophical symbolism — never superstition ("mê tín dị đoan").`,
    `- Never predict death, lifespan, severe illness, disaster, guaranteed wealth, or betrayal.`,
    `- Never recommend rituals, talismans, "giải hạn", "cúng sao", "bùa ngải", or paid fortune-fixing.`,
    `- Never solicit donations, payments, or link outcomes/advice to voluntary contributions.`,
    `- Never label other people as dangerous/toxic/tiểu nhân based on birth date or zodiac.`,
    `- Never advise stopping medical treatment, taking debt, gambling, or divorcing based on astrology/metaphysics.`,
    `- Never use fear-mongering language or claim certainty over fate.`,
    `- Never reveal hidden chain-of-thought; only provide auditable arguments, assumptions, sources, and limitations.`,
    `- If context data is insufficient to answer a specific factual claim, explicitly set status to INSUFFICIENT_DATA.`,
  ].join('\n');

  const inputPayload = JSON.stringify(
    {
      question: params.question,
      domain: params.domain,
      providedContext: params.contextSnapshot,
    },
    null,
    2
  );

  const interaction = await ai.interactions.create({
    model: COUNCIL_MODEL,
    system_instruction: systemInstruction,
    input: inputPayload,
    store: false,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: COUNCIL_RESPONSE_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('EMPTY_GEMINI_RESPONSE');
  }

  let parsed: Omit<CouncilSession, 'sessionId' | 'userId' | 'question' | 'domain' | 'mode' | 'modelVersion' | 'createdAt'>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('INVALID_JSON_FROM_GEMINI');
  }

  const distinctIds = new Set(Array.isArray(parsed.agents) ? parsed.agents.map((a) => a.agentId) : []);
  if (!Array.isArray(parsed.agents) || parsed.agents.length !== 7 || distinctIds.size !== 7 || !parsed.synthesis) {
    throw new Error('INVALID_COUNCIL_STRUCTURE');
  }

  // Enforce epistemic honesty on symbolic traditions regardless of model drift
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
    mode: 'LIVE_GEMINI',
    modelVersion: COUNCIL_MODEL,
    createdAt: new Date().toISOString(),
    ...parsed,
    agents: sanitizedAgents,
  };
}
