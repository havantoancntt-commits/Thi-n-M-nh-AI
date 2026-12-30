/**
 * Server-side AI Palmistry (Chỉ Tay Học AI) Analyzer — High-Speed Stateless Edition.
 * Powered strictly by Gemini multimodal Interactions API (store: false — zero biometric retention).
 *
 * Strict Honesty & Legal Compliance (Vietnam Decree 147/2024/NĐ-CP & Decree 13/2023/NĐ-CP):
 * - Never masks missing API keys or upstream failures as fake outputs; throws honest typed errors.
 * - Analyzes ONLY clearly visible creases, mounts, and hand proportions.
 * - Obscured or blurry regions MUST be marked PARTIAL or UNOBSERVABLE (never guessed).
 * - Cultural/symbolic reflection only; ABSOLUTELY NEVER predicts lifespan/death from Life Line,
 *   illness, curses, divorce count, criminality, or guaranteed wealth.
 */

import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getGeminiApiKey, isGeminiConfigured } from './geminiCouncil';
import {
  collectInteractionStream,
  extractInteractionText,
  parseInteractionJson,
  type PhysiognomyProgressEvent,
} from './physiognomy';
import type { PalmHandId, PalmistryAnalysis } from '../src/lib/types';

export const PALMISTRY_MODEL = 'gemini-helium';
export const MAX_PALMISTRY_IMAGES = 2;

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getGeminiClient(): GoogleGenAI {
  const key = getGeminiApiKey();
  if (!cachedAiClient || cachedApiKey !== key) {
    cachedAiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = key;
  }
  return cachedAiClient;
}

export const palmistryRequestSchema = z.object({
  language: z.enum(['vi', 'en']).default('vi'),
  consentAccepted: z.literal(true),
  dominantHand: z.enum(['left', 'right']).default('right'),
  images: z
    .array(
      z.object({
        hand: z.enum(['left', 'right']),
        mimeType: z.string().min(6).max(32),
        dataBase64: z.string().min(100).max(2_200_000),
      })
    )
    .min(1)
    .max(MAX_PALMISTRY_IMAGES)
    .refine(
      (arr) => new Set(arr.map((i) => i.hand)).size === arr.length,
      { message: 'Duplicate palm images for the same hand are not allowed.' }
    ),
  birthContext: z
    .object({
      dayMasterElement: z.string().max(32).optional(),
      weakestElement: z.string().max(32).optional(),
      strongestElement: z.string().max(32).optional(),
      tuViMenhStars: z.string().max(120).optional(),
      lifePath: z.number().int().min(1).max(33).optional(),
    })
    .optional(),
});

const PALMISTRY_JSON_SCHEMA = {
  type: 'object',
  properties: {
    handDetected: { type: 'boolean' },
    imageQualitySummary: { type: 'string' },
    retakeAdvice: { type: 'array', items: { type: 'string' } },
    handArchetype: {
      type: 'object',
      properties: {
        element: { type: 'string', enum: ['Kim', 'Mộc', 'Thủy', 'Hỏa', 'Thổ', 'Chưa đủ dữ liệu'] },
        westernArchetype: { type: 'string' },
        palmShape: { type: 'string' },
        visualEvidence: { type: 'string' },
        classicalInterpretation: { type: 'string' },
      },
      required: ['element', 'westernArchetype', 'palmShape', 'visualEvidence', 'classicalInterpretation'],
    },
    majorLines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: ['life', 'head', 'heart', 'fate'] },
          name: { type: 'string' },
          classicalName: { type: 'string' },
          status: { type: 'string', enum: ['OBSERVED', 'PARTIAL', 'UNOBSERVABLE'] },
          clarityScore: { type: 'number' },
          visualObservation: { type: 'string' },
          symbolicMeaning: { type: 'string' },
          reflectionPrompt: { type: 'string' },
        },
        required: [
          'id',
          'name',
          'classicalName',
          'status',
          'clarityScore',
          'visualObservation',
          'symbolicMeaning',
          'reflectionPrompt',
        ],
      },
    },
    mounts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          mount: { type: 'string' },
          planetOrElement: { type: 'string' },
          location: { type: 'string' },
          status: { type: 'string', enum: ['OBSERVED', 'PARTIAL', 'UNOBSERVABLE'] },
          observation: { type: 'string' },
          symbolicReading: { type: 'string' },
        },
        required: ['mount', 'planetOrElement', 'location', 'status', 'observation', 'symbolicReading'],
      },
    },
    dualHandSynthesis: {
      type: 'object',
      properties: {
        hasBothHands: { type: 'boolean' },
        innateVsAcquired: { type: 'string' },
      },
      required: ['hasBothHands', 'innateVsAcquired'],
    },
    palmDestinyCrossCheck: {
      type: 'object',
      properties: {
        hasBirthContext: { type: 'boolean' },
        alignmentLabel: { type: 'string' },
        synthesis: { type: 'string' },
      },
      required: ['hasBirthContext', 'alignmentLabel', 'synthesis'],
    },
    keyStrengths: { type: 'array', items: { type: 'string' } },
    growthSuggestions: { type: 'array', items: { type: 'string' } },
    limitationsAndHonesty: { type: 'array', items: { type: 'string' } },
    ethicsNote: { type: 'string' },
  },
  required: [
    'handDetected',
    'imageQualitySummary',
    'retakeAdvice',
    'handArchetype',
    'majorLines',
    'mounts',
    'dualHandSynthesis',
    'palmDestinyCrossCheck',
    'keyStrengths',
    'growthSuggestions',
    'limitationsAndHonesty',
    'ethicsNote',
  ],
} as const;

function sanitizeClarity(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function finalizePalmistryAnalysis(
  rawText: string,
  dominantHand: PalmHandId,
  handsReceived: PalmHandId[],
  hasBirth: boolean,
  elapsedMs: number
): PalmistryAnalysis {
  const parsed = parseInteractionJson<
    Omit<
      PalmistryAnalysis,
      'analysisId' | 'modelVersion' | 'epistemicClass' | 'analyzedAt' | 'processingMs'
    >
  >(rawText);
  if (!parsed) {
    throw new Error('INVALID_JSON_FROM_GEMINI');
  }

  if (
    typeof parsed.handDetected !== 'boolean' ||
    !Array.isArray(parsed.majorLines) ||
    !Array.isArray(parsed.mounts)
  ) {
    throw new Error('INVALID_PALMISTRY_STRUCTURE');
  }

  const hasBothHands = handsReceived.includes('left') && handsReceived.includes('right');

  return {
    analysisId: `CT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    modelVersion: PALMISTRY_MODEL,
    epistemicClass: 'SYMBOLIC',
    analyzedAt: new Date().toISOString(),
    processingMs: Math.max(1, Math.round(elapsedMs)),
    handDetected: parsed.handDetected,
    dominantHand,
    handsReceived: [...handsReceived],
    imageQualitySummary: String(parsed.imageQualitySummary || ''),
    retakeAdvice: Array.isArray(parsed.retakeAdvice) ? parsed.retakeAdvice.slice(0, 4) : [],
    handArchetype: parsed.handArchetype,
    majorLines: parsed.majorLines.slice(0, 4).map((line) => ({
      ...line,
      clarityScore: sanitizeClarity(line.clarityScore),
    })),
    mounts: parsed.mounts.slice(0, 8),
    dualHandSynthesis: {
      hasBothHands,
      innateVsAcquired: String(parsed.dualHandSynthesis?.innateVsAcquired || ''),
    },
    palmDestinyCrossCheck: {
      hasBirthContext: hasBirth,
      alignmentLabel: String(parsed.palmDestinyCrossCheck?.alignmentLabel || ''),
      synthesis: String(parsed.palmDestinyCrossCheck?.synthesis || ''),
    },
    keyStrengths: Array.isArray(parsed.keyStrengths) ? parsed.keyStrengths.slice(0, 4) : [],
    growthSuggestions: Array.isArray(parsed.growthSuggestions) ? parsed.growthSuggestions.slice(0, 4) : [],
    limitationsAndHonesty: Array.isArray(parsed.limitationsAndHonesty)
      ? parsed.limitationsAndHonesty.slice(0, 5)
      : [],
    ethicsNote: String(parsed.ethicsNote || ''),
  };
}

export async function runPalmistryAnalysis(params: {
  language: 'vi' | 'en';
  dominantHand: PalmHandId;
  images: Array<{
    hand: PalmHandId;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    cleanBase64: string;
  }>;
  birthContext?: {
    dayMasterElement?: string;
    weakestElement?: string;
    strongestElement?: string;
    tuViMenhStars?: string;
    lifePath?: number;
  };
  onProgress?: (evt: PhysiognomyProgressEvent) => void;
}): Promise<PalmistryAnalysis> {
  if (!isGeminiConfigured()) {
    const err = new Error('GEMINI_API_KEY_NOT_CONFIGURED');
    (err as { code?: string }).code = 'GEMINI_API_KEY_NOT_CONFIGURED';
    throw err;
  }

  const startedAt = Date.now();
  const ai = getGeminiClient();
  const langLabel = params.language === 'en' ? 'English' : 'Tiếng Việt';
  const handsList = params.images.map((i) => i.hand);
  const hasBirth = Boolean(
    params.birthContext &&
      (params.birthContext.dayMasterElement || params.birthContext.tuViMenhStars || params.birthContext.lifePath)
  );

  const systemInstruction = [
    `Classical Eastern & Modern Cultural Palmistry (Tướng Tay / Thủ Tướng Học) analyst for Thiên Mệnh AI. Respond strictly in ${langLabel} as valid JSON matching schema.`,
    `ACCURACY & NO FABRICATION:`,
    `- Describe ONLY clearly visible palm contours, major creases, and mounts in the submitted image(s). Never invent invisible fine marks.`,
    `- Shadow/glare/blur/missing hand -> set status="UNOBSERVABLE" (or "PARTIAL") and state why concisely.`,
    `- If no open human palm is clearly visible -> handDetected=false, explain in imageQualitySummary, provide retakeAdvice, set all statuses="UNOBSERVABLE".`,
    `- Separate visualObservation (objective shape/depth/contrast) from symbolicMeaning/symbolicReading (cultural symbolism) and reflectionPrompt (constructive coaching question).`,
    `BREVITY FOR SPEED & CLARITY: Keep every text field crisp and grounded (1 concise sentence, 12-28 words; zero fluff).`,
    `SECTIONS:`,
    `- handArchetype: element (Kim/Mộc/Thủy/Hỏa/Thổ or "Chưa đủ dữ liệu"), westernArchetype (Earth/Water/Air/Fire/Metal Hand).`,
    `- majorLines (4, ids: life, head, heart, fate): Đường Sinh Đạo (Địa Văn), Đường Trí Đạo (Nhân Văn), Đường Tâm Đạo (Thiên Văn), Đường Định Mệnh (Ngọc Trụ Văn). Rate clarityScore 0..100.`,
    `- mounts (8): Gò Kim Tinh, Gò Mộc Tinh, Gò Thổ Tinh, Gò Thái Dương, Gò Thủy Tinh, Gò Thái Âm, Gò Hỏa Tinh Dương, Gò Địa.`,
    `- dualHandSynthesis: Compare dominant (${params.dominantHand}) hand (acquired/action) vs non-dominant hand (innate/tendencies) if both supplied.`,
    `- palmDestinyCrossCheck: ${hasBirth ? 'Cross-check hand element vs provided birthContext (Tương sinh/Tương hợp/Bổ khuyết).' : 'Set hasBirthContext=false and briefly invite entering birth data.'}`,
    `CULTURAL & LEGAL SCOPE (Vietnam Decree 147/2024/NĐ-CP & Decree 13/2023/NĐ-CP):`,
    `- Keep interpretations strictly cultural, positive, and focused on self-reflection and mindful habits (omit medical, legal, mortality, or deterministic predictions).`,
    `- Remind users that the Life Line represents vitality rhythm and daily habits.`,
  ].join('\n');

  const inputBlocks: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = [];

  for (const img of params.images) {
    inputBlocks.push({
      type: 'text',
      text: `${img.hand === 'right' ? 'RIGHT PALM' : 'LEFT PALM'} (${img.hand === params.dominantHand ? 'DOMINANT' : 'NON-DOMINANT'})`,
    });
    inputBlocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.cleanBase64,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: JSON.stringify({
      dominantHand: params.dominantHand,
      hands: handsList,
      lang: params.language,
      birth: hasBirth ? params.birthContext : null,
    }),
  });

  if (params.onProgress) {
    params.onProgress({ stage: 'scanning_features', charsReceived: 0, elapsedMs: Date.now() - startedAt });
    const stream = await ai.interactions.create({
      model: PALMISTRY_MODEL,
      system_instruction: systemInstruction,
      input: inputBlocks,
      store: false,
      stream: true,
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PALMISTRY_JSON_SCHEMA as unknown as Record<string, unknown>,
      },
    });

    const { text: streamText, completed, streamError } = await collectInteractionStream(stream, startedAt, params.onProgress);
    if (streamText && parseInteractionJson(streamText)) {
      return finalizePalmistryAnalysis(streamText, params.dominantHand, handsList, hasBirth, Date.now() - startedAt);
    }

    if (streamError) {
      if (
        streamError.status === 401 ||
        streamError.status === 403 ||
        streamError.status === 429 ||
        /API_KEY_INVALID|PERMISSION_DENIED|RESOURCE_EXHAUSTED/i.test(streamError.message)
      ) {
        const err = new Error(streamError.message) as Error & { status?: number; code?: string };
        if (streamError.status) err.status = streamError.status;
        if (streamError.code) err.code = streamError.code;
        throw err;
      }
      console.warn('Palmistry stream returned error, retrying non-streaming:', streamError.message);
    } else if (streamText && !completed) {
      console.warn('Palmistry stream truncated mid-JSON, retrying non-streaming');
    }
    params.onProgress({ stage: 'mapping_palaces', charsReceived: 0, elapsedMs: Date.now() - startedAt });
  }

  // Non-streaming JSON call / automatic single retry after transient empty/error stream
  const interaction = await ai.interactions.create({
    model: PALMISTRY_MODEL,
    system_instruction: systemInstruction,
    input: inputBlocks,
    store: false,
    generation_config: {
      thinking_level: params.onProgress ? 'low' : 'minimal',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: PALMISTRY_JSON_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const text = extractInteractionText(interaction);
  if (!text) {
    throw new Error('EMPTY_GEMINI_RESPONSE');
  }

  return finalizePalmistryAnalysis(text, params.dominantHand, handsList, hasBirth, Date.now() - startedAt);
}
