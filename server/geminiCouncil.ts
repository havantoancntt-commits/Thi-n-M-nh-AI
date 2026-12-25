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

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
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
    apiKey: process.env.GEMINI_API_KEY,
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
    `Ethics rules (NON-NEGOTIABLE):`,
    `- Never predict death, lifespan, medical diagnosis, guaranteed wealth, or betrayal.`,
    `- Never label other people as dangerous/toxic based on birth date or zodiac.`,
    `- Never advise stopping medical treatment, taking debt, gambling, or divorcing based on astrology/metaphysics.`,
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

  return {
    sessionId: `CS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    userId: params.userId,
    question: params.question,
    domain: params.domain,
    mode: 'LIVE_GEMINI',
    modelVersion: COUNCIL_MODEL,
    createdAt: new Date().toISOString(),
    ...parsed,
  };
}
