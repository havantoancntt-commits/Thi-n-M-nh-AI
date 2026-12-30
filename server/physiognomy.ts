/**
 * Server-side AI Physiognomy (Nhân Tướng Học AI) Analyzer — High-Speed Edition.
 * Powered strictly by Gemini multimodal Interactions API (store: false — zero biometric retention).
 *
 * Optimizations:
 * - Singleton GoogleGenAI client keeps HTTP/TLS connections warm across requests.
 * - thinking_level: 'minimal' on gemini-helium cuts TTFT & total latency dramatically.
 * - Optional SSE streaming (`onProgress`) pushes real incremental stage/progress events.
 * - Concise, high-signal structured JSON schema keeps output crisp and fast.
 *
 * Anti-fabrication & Legal Compliance (Decree 147/2024/NĐ-CP & Decree 13/2023/NĐ-CP):
 * - Analyzes ONLY clearly visible traits in submitted photo(s).
 * - Obscured or missing regions MUST be flagged PARTIAL or UNOBSERVABLE (never guessed).
 * - Cultural/symbolic framing only; never predicts lifespan, illness, curses, criminality, or guaranteed wealth.
 */

import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getGeminiApiKey, isGeminiConfigured } from './geminiCouncil';
import type { PhysiognomyAnalysis, PhysiognomyAngleInput } from '../src/lib/types';

export const PHYSIOGNOMY_MODEL = 'gemini-helium';
export const MAX_PHYSIOGNOMY_IMAGES = 3;
export const MAX_IMAGE_BYTES = 1_500_000; // 1.5 MB decoded per image

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Keep-alive singleton client so repeated analyses avoid recreating SDK instances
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

/** Validates raw file signature bytes (magic bytes) to prevent disguised uploads. */
export function verifyImageMagicBytes(buffer: Buffer, declaredMime: string): boolean {
  if (!buffer || buffer.length < 12) return false;
  const mime = declaredMime.toLowerCase();
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mime === 'image/webp') {
    return (
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    );
  }
  return false;
}

/** Strips optional data URI prefix and validates base64 + magic bytes strictly. */
export function decodeAndValidatePortrait(input: {
  angle: string;
  mimeType: string;
  dataBase64: string;
}):
  | { ok: true; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; cleanBase64: string; byteLength: number }
  | { ok: false; code: string; message: string } {
  const mime =
    input.mimeType.trim().toLowerCase() === 'image/jpg' ? 'image/jpeg' : input.mimeType.trim().toLowerCase();
  if (!ALLOWED_MIMES.has(mime)) {
    return { ok: false, code: 'UNSUPPORTED_MIME', message: 'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.' };
  }

  let raw = input.dataBase64.trim();
  const dataUrlMatch = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (dataUrlMatch) {
    raw = dataUrlMatch[2];
  }
  const cleanBase64 = raw.replace(/\s+/g, '');
  if (!cleanBase64 || cleanBase64.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    return { ok: false, code: 'INVALID_BASE64', message: 'Dữ liệu ảnh không hợp lệ.' };
  }

  const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    return { ok: false, code: 'IMAGE_TOO_LARGE', message: 'Mỗi ảnh tối đa 1.5MB sau khi nén.' };
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { ok: false, code: 'IMAGE_TOO_LARGE', message: 'Mỗi ảnh tối đa 1.5MB sau khi nén.' };
  }
  if (!verifyImageMagicBytes(buffer, mime)) {
    return { ok: false, code: 'INVALID_IMAGE_SIGNATURE', message: 'Tệp tải lên không đúng định dạng ảnh thực tế.' };
  }

  return {
    ok: true,
    mimeType: mime as 'image/jpeg' | 'image/png' | 'image/webp',
    cleanBase64,
    byteLength: buffer.length,
  };
}

export const physiognomyRequestSchema = z.object({
  language: z.enum(['vi', 'en']).default('vi'),
  consentAccepted: z.literal(true),
  images: z
    .array(
      z.object({
        angle: z.enum(['front', 'left45', 'right45']),
        mimeType: z.string().min(6).max(32),
        dataBase64: z.string().min(100).max(2_200_000),
      })
    )
    .min(1)
    .max(MAX_PHYSIOGNOMY_IMAGES)
    .refine(
      (arr) => new Set(arr.map((i) => i.angle)).size === arr.length,
      { message: 'Duplicate capture angles are not allowed.' }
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

const PHYSIOGNOMY_JSON_SCHEMA = {
  type: 'object',
  properties: {
    faceDetected: { type: 'boolean' },
    imageQualitySummary: { type: 'string' },
    anglesReceived: { type: 'array', items: { type: 'string' } },
    retakeAdvice: { type: 'array', items: { type: 'string' } },
    elementArchetype: {
      type: 'object',
      properties: {
        primaryElement: { type: 'string', enum: ['Kim', 'Mộc', 'Thủy', 'Hỏa', 'Thổ', 'Chưa đủ dữ liệu'] },
        secondaryElement: { type: 'string' },
        faceShape: { type: 'string' },
        visualEvidence: { type: 'string' },
        classicalInterpretation: { type: 'string' },
      },
      required: ['primaryElement', 'secondaryElement', 'faceShape', 'visualEvidence', 'classicalInterpretation'],
    },
    tamDinh: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          zone: { type: 'string', enum: ['Thượng Đình', 'Trung Đình', 'Hạ Đình'] },
          span: { type: 'string' },
          status: { type: 'string', enum: ['OBSERVED', 'PARTIAL', 'UNOBSERVABLE'] },
          visualObservation: { type: 'string' },
          symbolicMeaning: { type: 'string' },
          proportionNote: { type: 'string' },
        },
        required: ['zone', 'span', 'status', 'visualObservation', 'symbolicMeaning', 'proportionNote'],
      },
    },
    nguQuan: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          organ: { type: 'string' },
          classicalName: { type: 'string' },
          status: { type: 'string', enum: ['OBSERVED', 'PARTIAL', 'UNOBSERVABLE'] },
          visualObservation: { type: 'string' },
          classicalMeaning: { type: 'string' },
          temperamentReflection: { type: 'string' },
        },
        required: [
          'organ',
          'classicalName',
          'status',
          'visualObservation',
          'classicalMeaning',
          'temperamentReflection',
        ],
      },
    },
    twelvePalaces: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          palace: { type: 'string' },
          area: { type: 'string' },
          status: { type: 'string', enum: ['OBSERVED', 'PARTIAL', 'UNOBSERVABLE'] },
          observation: { type: 'string' },
          symbolicReading: { type: 'string' },
        },
        required: ['palace', 'area', 'status', 'observation', 'symbolicReading'],
      },
    },
    tuongMenhCrossCheck: {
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
    'faceDetected',
    'imageQualitySummary',
    'anglesReceived',
    'retakeAdvice',
    'elementArchetype',
    'tamDinh',
    'nguQuan',
    'twelvePalaces',
    'tuongMenhCrossCheck',
    'keyStrengths',
    'growthSuggestions',
    'limitationsAndHonesty',
    'ethicsNote',
  ],
} as const;

export type PhysiognomyProgressEvent = {
  stage: 'validating' | 'scanning_features' | 'mapping_palaces' | 'cross_checking';
  charsReceived: number;
  elapsedMs: number;
};

/** Maps raw streamed JSON buffer characters into honest stage milestones without guessing content. */
export function inferStreamStage(charsReceived: number): PhysiognomyProgressEvent['stage'] {
  if (charsReceived < 280) return 'scanning_features';
  if (charsReceived < 1500) return 'mapping_palaces';
  return 'cross_checking';
}

/** Extracts text from an Interactions API result across output_text and trailing model_output steps. */
export function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: unknown;
    steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (!Array.isArray(obj.steps)) return '';
  const chunks: string[] = [];
  for (let i = obj.steps.length - 1; i >= 0; i--) {
    const step = obj.steps[i];
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      const part = step.content
        .filter((c) => c?.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('');
      if (part) chunks.unshift(part);
    } else if (chunks.length > 0) {
      break;
    }
  }
  return chunks.join('').trim();
}

/** Strips optional markdown code fences and parses JSON safely. */
export function parseInteractionJson<T>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/**
 * Consumes an Interactions API SSE stream reliably:
 * - Accumulates step.delta text chunks and emits throttled progress updates.
 * - Captures fallback text from interaction.completed if deltas were absent.
 * - Tracks `completed` so truncated streams can trigger a clean non-streaming retry.
 * - Surfaces explicit stream error events instead of swallowing them as EMPTY_GEMINI_RESPONSE.
 */
export async function collectInteractionStream(
  stream: AsyncIterable<unknown>,
  startedAt: number,
  onProgress?: (evt: PhysiognomyProgressEvent) => void
): Promise<{
  text: string;
  completed: boolean;
  streamError: { code?: string; status?: number; message: string } | null;
}> {
  let accumulated = '';
  let completedText = '';
  let completed = false;
  let lastEmit = 0;
  let streamError: { code?: string; status?: number; message: string } | null = null;

  for await (const rawEvent of stream) {
    const event = rawEvent as {
      event_type?: string;
      delta?: { type?: string; text?: string };
      interaction?: unknown;
      error?: { code?: string | number; status?: string | number; message?: string };
      message?: string;
    };

    if (event.event_type === 'error') {
      const rawCode = event.error?.code ?? event.error?.status;
      const numericStatus =
        typeof rawCode === 'number'
          ? rawCode
          : typeof rawCode === 'string' && /^\d{3}$/.test(rawCode)
          ? Number(rawCode)
          : undefined;
      streamError = {
        code: typeof rawCode === 'string' ? rawCode : undefined,
        status: numericStatus,
        message: String(event.error?.message || event.message || 'GEMINI_STREAM_ERROR'),
      };
      break;
    }

    if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
      accumulated += event.delta.text;
      const now = Date.now();
      if (onProgress && now - lastEmit >= 160) {
        lastEmit = now;
        onProgress({
          stage: inferStreamStage(accumulated.length),
          charsReceived: accumulated.length,
          elapsedMs: now - startedAt,
        });
      }
    } else if (event.event_type === 'interaction.completed') {
      completed = true;
      if (event.interaction) {
        const fallback = extractInteractionText(event.interaction);
        if (fallback) completedText = fallback;
      }
    }
  }

  return {
    text: (accumulated.trim() || completedText).trim(),
    completed,
    streamError,
  };
}

function finalizeAnalysis(
  rawText: string,
  angleList: string[],
  hasBirth: boolean,
  elapsedMs: number
): PhysiognomyAnalysis {
  const parsed = parseInteractionJson<
    Omit<PhysiognomyAnalysis, 'analysisId' | 'modelVersion' | 'epistemicClass' | 'analyzedAt' | 'processingMs'>
  >(rawText);
  if (!parsed) {
    throw new Error('INVALID_JSON_FROM_GEMINI');
  }

  if (
    typeof parsed.faceDetected !== 'boolean' ||
    !Array.isArray(parsed.tamDinh) ||
    !Array.isArray(parsed.nguQuan)
  ) {
    throw new Error('INVALID_PHYSIOGNOMY_STRUCTURE');
  }

  return {
    analysisId: `NT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    modelVersion: PHYSIOGNOMY_MODEL,
    epistemicClass: 'SYMBOLIC',
    analyzedAt: new Date().toISOString(),
    processingMs: Math.max(1, Math.round(elapsedMs)),
    faceDetected: parsed.faceDetected,
    imageQualitySummary: String(parsed.imageQualitySummary || ''),
    anglesReceived: angleList,
    retakeAdvice: Array.isArray(parsed.retakeAdvice) ? parsed.retakeAdvice.slice(0, 4) : [],
    elementArchetype: parsed.elementArchetype,
    tamDinh: parsed.tamDinh.slice(0, 3),
    nguQuan: parsed.nguQuan.slice(0, 5),
    twelvePalaces: Array.isArray(parsed.twelvePalaces) ? parsed.twelvePalaces.slice(0, 12) : [],
    tuongMenhCrossCheck: {
      hasBirthContext: hasBirth,
      alignmentLabel: String(parsed.tuongMenhCrossCheck?.alignmentLabel || ''),
      synthesis: String(parsed.tuongMenhCrossCheck?.synthesis || ''),
    },
    keyStrengths: Array.isArray(parsed.keyStrengths) ? parsed.keyStrengths.slice(0, 4) : [],
    growthSuggestions: Array.isArray(parsed.growthSuggestions) ? parsed.growthSuggestions.slice(0, 4) : [],
    limitationsAndHonesty: Array.isArray(parsed.limitationsAndHonesty)
      ? parsed.limitationsAndHonesty.slice(0, 5)
      : [],
    ethicsNote: String(parsed.ethicsNote || ''),
  };
}

export async function runPhysiognomyAnalysis(params: {
  language: 'vi' | 'en';
  images: Array<{
    angle: PhysiognomyAngleInput['angle'];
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
}): Promise<PhysiognomyAnalysis> {
  if (!isGeminiConfigured()) {
    const err = new Error('GEMINI_API_KEY_NOT_CONFIGURED');
    (err as { code?: string }).code = 'GEMINI_API_KEY_NOT_CONFIGURED';
    throw err;
  }

  const startedAt = Date.now();
  const ai = getGeminiClient();
  const langLabel = params.language === 'en' ? 'English' : 'Tiếng Việt';
  const angleList = params.images.map((i) => i.angle);
  const hasBirth = Boolean(
    params.birthContext &&
      (params.birthContext.dayMasterElement || params.birthContext.tuViMenhStars || params.birthContext.lifePath)
  );

  // Tight, high-signal prompt yields faster generation AND sharper, zero-fluff reading
  const systemInstruction = [
    `Classical Eastern Physiognomy analyst (Ma Y & Liễu Trang Thần Tướng) for Thiên Mệnh AI. Respond strictly in ${langLabel} as valid JSON matching schema.`,
    `ACCURACY & NO FABRICATION:`,
    `- Describe ONLY clearly visible contours, ratios, and features in the image(s). Never guess hidden areas.`,
    `- Hair/glasses/shadow/missing side angle -> set status="UNOBSERVABLE" (or "PARTIAL") and state why concisely.`,
    `- If no clear human face is visible -> faceDetected=false, explain in imageQualitySummary, list retakeAdvice, all statuses="UNOBSERVABLE".`,
    `- Separate visualObservation (objective shape) from classicalMeaning/symbolicReading (cultural symbolism). No fake mm measurements or fortune %.`,
    `BREVITY FOR SPEED & CLARITY: Keep every text field crisp and punchy (1 concise sentence max, 12-28 words; zero repetition).`,
    `SECTIONS: tamDinh (3: Thượng Đình, Trung Đình, Hạ Đình), nguQuan (5: Tai/Thính Quan, Lông mày/Bảo Thọ Quan, Mắt/Giám Sát Quan, Mũi/Thẩm Biện Quan, Miệng/Xuất Nạp Quan), twelvePalaces (12 classical palaces), elementArchetype (Kim/Mộc/Thủy/Hỏa/Thổ or "Chưa đủ dữ liệu"), keyStrengths (3), growthSuggestions (3), limitationsAndHonesty (2-3).`,
    `tuongMenhCrossCheck: ${hasBirth ? 'Compare outer facial element vs provided birthContext (Tương sinh/Tương hợp/Bổ khuyết).' : 'Set hasBirthContext=false and briefly invite entering birth data.'}`,
    `ETHICS (Decree 147/2024 & 13/2023): Cultural reflection only; never predict lifespan, illness, curses, criminality, or guaranteed wealth; avoid body-shaming.`,
  ].join('\n');

  const inputBlocks: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = [];

  for (const img of params.images) {
    inputBlocks.push({
      type: 'text',
      text: img.angle === 'front' ? 'FRONT 0°' : img.angle === 'left45' ? 'LEFT ~45°' : 'RIGHT ~45°',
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
      angles: angleList,
      lang: params.language,
      birth: hasBirth ? params.birthContext : null,
    }),
  });

  // Streaming path when caller passes onProgress (SSE) with 1x non-streaming retry on empty/transient stream error
  if (params.onProgress) {
    params.onProgress({ stage: 'scanning_features', charsReceived: 0, elapsedMs: Date.now() - startedAt });
    const stream = await ai.interactions.create({
      model: PHYSIOGNOMY_MODEL,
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
        schema: PHYSIOGNOMY_JSON_SCHEMA as unknown as Record<string, unknown>,
      },
    });

    const { text: streamText, completed, streamError } = await collectInteractionStream(stream, startedAt, params.onProgress);
    if (streamText && parseInteractionJson(streamText)) {
      return finalizeAnalysis(streamText, angleList, hasBirth, Date.now() - startedAt);
    }

    if (streamError) {
      // Do not retry auth/quota errors blindly — surface them cleanly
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
      console.warn('Physiognomy stream returned error, retrying non-streaming:', streamError.message);
    } else if (streamText && !completed) {
      console.warn('Physiognomy stream truncated mid-JSON, retrying non-streaming');
    }
    params.onProgress({ stage: 'mapping_palaces', charsReceived: 0, elapsedMs: Date.now() - startedAt });
  }

  // Non-streaming JSON call / automatic fallback retry after empty stream
  const interaction = await ai.interactions.create({
    model: PHYSIOGNOMY_MODEL,
    system_instruction: systemInstruction,
    input: inputBlocks,
    store: false,
    generation_config: {
      thinking_level: params.onProgress ? 'low' : 'minimal',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: PHYSIOGNOMY_JSON_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const text = extractInteractionText(interaction);
  if (!text) {
    throw new Error('EMPTY_GEMINI_RESPONSE');
  }

  return finalizeAnalysis(text, angleList, hasBirth, Date.now() - startedAt);
}
