/**
 * Public, stateless, read-only Model Context Protocol (MCP) JSON-RPC 2.0 server
 * for Thiên Mệnh AI – Omni Destiny Intelligence.
 *
 * Security guarantees:
 * - Zero database reads/writes; zero private user data access.
 * - Strict input validation via Zod before invoking deterministic engines.
 * - Every symbolic calculation explicitly carries `epistemicClass: "SYMBOLIC"`.
 */

import { z } from 'zod';
import { calculateBatTu } from '../src/lib/calculations/battu';
import { computeDailyPulse } from '../src/lib/calculations/dailyPulse';
import { calculateNumerology } from '../src/lib/calculations/numerology';
import type { BirthProfile } from '../src/lib/types';

export const MCP_PROTOCOL_VERSION = '2025-03-26';
export const MCP_SERVER_INFO = {
  name: 'thien-menh-ai',
  title: 'Thiên Mệnh AI – Omni Destiny Intelligence',
  version: '2.0.0',
  websiteUrl: 'https://thienmenhai.vercel.app/',
  founder: 'Giáo Sư – Prof.TOAN',
};

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const birthDateSchema = z
  .string()
  .regex(isoDateRegex, 'Date must follow YYYY-MM-DD format.')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number);
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'Date must be a valid calendar date between 1900-01-01 and 2100-12-31.');

const dailyPulseInputSchema = z.object({
  date: birthDateSchema.optional(),
  birthDate: birthDateSchema.optional(),
  birthHour: z.number().int().min(0).max(23).optional(),
  timeZoneOffsetHours: z.number().min(-12).max(14).optional(),
});

const batTuInputSchema = z.object({
  birthDate: birthDateSchema,
  birthHour: z.number().int().min(0).max(23).default(9),
  gender: z.enum(['male', 'female']).default('male'),
  timeZoneOffsetHours: z.number().min(-12).max(14).default(7),
});

const numerologyInputSchema = z.object({
  birthDate: birthDateSchema,
  fullName: z.string().trim().max(120).optional(),
  referenceYear: z.number().int().min(1900).max(2100).optional(),
});

export interface PlatformModuleDoc {
  id: string;
  nameVi: string;
  nameEn: string;
  url: string;
  epistemicClass: 'VERIFIED' | 'PROBABILISTIC' | 'SYMBOLIC' | 'HYPOTHESIS';
  summaryVi: string;
  summaryEn: string;
}

export const PUBLIC_PLATFORM_MODULES: PlatformModuleDoc[] = [
  {
    id: 'dashboard',
    nameVi: 'Bản tin & Nhịp ngày 24h',
    nameEn: 'Daily Cosmic Pulse & 24h Briefing',
    url: 'https://thienmenhai.vercel.app/?screen=dashboard',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Dòng năng lượng 12 canh giờ, 2 Giờ Hoàng Đạo, bóc tách điểm 40/35/25 và lịch .ics.',
    summaryEn: '12-branch 24h energy curve, 2 golden windows, transparent 40/35/25 breakdown, and .ics export.',
  },
  {
    id: 'tu-vi',
    nameVi: 'Tử Vi Đẩu Số',
    nameEn: 'Tử Vi (Purple Star Astrology)',
    url: 'https://thienmenhai.vercel.app/?screen=tu-vi',
    epistemicClass: 'SYMBOLIC',
    summaryVi: '12 cung và 14 chính tinh dựa trên chuyển đổi âm lịch có kiểm thử Tết & tháng nhuận.',
    summaryEn: '12 palaces and 14 main stars grounded in leap-month-tested lunar conversion.',
  },
  {
    id: 'bat-tu',
    nameVi: 'Bát Tự Tứ Trụ',
    nameEn: 'Bát Tự (Four Pillars)',
    url: 'https://thienmenhai.vercel.app/?screen=bat-tu',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Tứ Trụ theo đúng tiết khí, Nhật Chủ, cân bằng Ngũ Hành và chu kỳ Đại Vận.',
    summaryEn: 'Solar-term-accurate Four Pillars, Day Master strength, Five Elements, and Đại Vận.',
  },
  {
    id: 'kinh-dich',
    nameVi: 'Kinh Dịch (64 Quẻ)',
    nameEn: 'I Ching (64 King Wen Hexagrams)',
    url: 'https://thienmenhai.vercel.app/?screen=kinh-dich',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Đầy đủ 64 quẻ Văn Vương, hào động và quẻ biến để chiêm nghiệm tình huống.',
    summaryEn: 'All 64 King Wen hexagrams with changing lines and transformed hexagram reflection.',
  },
  {
    id: 'astrology',
    nameVi: 'Chiêm tinh học Phương Tây',
    nameEn: 'Western Tropical Astrology',
    url: 'https://thienmenhai.vercel.app/?screen=astrology',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Mặt Trời, Mặt Trăng, Cung Mọc, kinh độ hành tinh và các cung nhà.',
    summaryEn: 'Sun, Moon, Ascendant, planetary longitudes, and houses.',
  },
  {
    id: 'numerology',
    nameVi: 'Thần số học Pythagoras',
    nameEn: 'Pythagorean Numerology',
    url: 'https://thienmenhai.vercel.app/?screen=numerology',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Chỉ số Đường Đời, Sứ Mệnh, Linh Hồn, Năm Cá Nhân và Ngày Cá Nhân.',
    summaryEn: 'Life Path, Expression, Soul Urge, Personal Year, and Personal Day numbers.',
  },
  {
    id: 'psychology',
    nameVi: 'Tâm lý học Big Five (OCEAN)',
    nameEn: 'Big Five Psychology (OCEAN)',
    url: 'https://thienmenhai.vercel.app/?screen=psychology',
    epistemicClass: 'PROBABILISTIC',
    summaryVi: 'Khảo sát 5 yếu tố tính cách có đảo chiều điểm và kiểm tra độ tin cậy trả lời.',
    summaryEn: 'Reverse-scored five-factor inventory with response-quality checks.',
  },
  {
    id: 'relationships',
    nameVi: 'Tương hợp Synastry',
    nameEn: 'Dual-Chart Synastry',
    url: 'https://thienmenhai.vercel.app/?screen=relationships',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Đối chiếu tương hợp đa hệ thống cho tình cảm, sự nghiệp và hợp tác.',
    summaryEn: 'Cross-system compatibility analysis across partnership, career, and collaboration.',
  },
  {
    id: 'council',
    nameVi: 'Hội đồng 7 AI Agent',
    nameEn: '7-Agent AI Council',
    url: 'https://thienmenhai.vercel.app/?screen=council',
    epistemicClass: 'HYPOTHESIS',
    summaryVi: 'Phản biện đa góc nhìn tách bạch bằng chứng, thiên lệch và biểu tượng.',
    summaryEn: 'Structured multi-specialist debate separating evidence, bias, and symbolism.',
  },
  {
    id: 'timing-radar',
    nameVi: 'Radar Nhịp 12 Tháng',
    nameEn: '12-Month Timing Radar',
    url: 'https://thienmenhai.vercel.app/?screen=timing-radar',
    epistemicClass: 'SYMBOLIC',
    summaryVi: 'Bản đồ nhịp chu kỳ 12 tháng liên tiếp kèm xuất lịch chuẩn RFC 5545.',
    summaryEn: 'Sequential 12-month cycle outlook with RFC 5545 calendar export.',
  },
  {
    id: 'ledger',
    nameVi: 'Sổ cái kiểm chứng SHA-256',
    nameEn: 'Immutable SHA-256 Prediction Ledger',
    url: 'https://thienmenhai.vercel.app/?screen=ledger',
    epistemicClass: 'VERIFIED',
    summaryVi: 'Khóa dự báo bằng băm SHA-256 và đo độ chính xác thực tế bằng Brier Score & ECE.',
    summaryEn: 'Tamper-evident hashed forecasts scored strictly with Brier Score and ECE.',
  },
];

export const MCP_TOOLS = [
  {
    name: 'get_daily_cosmic_pulse',
    description:
      'Compute the deterministic Daily Cosmic Pulse (stem-branch rhythm, 2 golden windows / Giờ Hoàng Đạo, and transparent 40/35/25 score breakdown). Always labeled SYMBOLIC.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Target solar date YYYY-MM-DD (defaults to today).' },
        birthDate: { type: 'string', description: 'Optional solar birth date YYYY-MM-DD for personalization.' },
        birthHour: { type: 'integer', minimum: 0, maximum: 23, description: 'Optional birth hour 0-23.' },
        timeZoneOffsetHours: { type: 'number', minimum: -12, maximum: 14, description: 'Timezone offset (default 7).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_battu_overview',
    description:
      'Calculate deterministic Four Pillars (Bát Tự), Day Master, solar-term month pillar, and Five Elements balance from a solar birth date.',
    inputSchema: {
      type: 'object',
      properties: {
        birthDate: { type: 'string', description: 'Solar birth date YYYY-MM-DD.' },
        birthHour: { type: 'integer', minimum: 0, maximum: 23, description: 'Birth hour 0-23 (default 9).' },
        gender: { type: 'string', enum: ['male', 'female'], description: 'Traditional convention for Đại Vận direction.' },
        timeZoneOffsetHours: { type: 'number', minimum: -12, maximum: 14, description: 'Timezone offset (default 7).' },
      },
      required: ['birthDate'],
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_numerology_signature',
    description:
      'Calculate deterministic Pythagorean Life Path, Expression, Soul Urge, Personal Year, and Personal Day numbers.',
    inputSchema: {
      type: 'object',
      properties: {
        birthDate: { type: 'string', description: 'Solar birth date YYYY-MM-DD.' },
        fullName: { type: 'string', description: 'Optional full name for Expression & Soul Urge numbers.' },
        referenceYear: { type: 'integer', minimum: 1900, maximum: 2100, description: 'Reference year (defaults to current year).' },
      },
      required: ['birthDate'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_platform_modules',
    description:
      'Return the bilingual catalog of public Thiên Mệnh AI ODF intelligence modules, canonical URLs, and epistemic classifications.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'thienmenh://docs/overview',
    name: 'ODF Architecture & Ethics Overview',
    mimeType: 'text/markdown',
    description: 'Overview of Thiên Mệnh AI, the 5-layer ODF epistemic framework, and ethics charter.',
  },
  {
    uri: 'thienmenh://catalog/modules',
    name: 'Public Intelligence Modules Catalog',
    mimeType: 'application/json',
    description: 'Structured bilingual list of core modules with canonical URLs.',
  },
];

export const MCP_PROMPTS = [
  {
    name: 'reflect_daily_rhythm',
    description: 'Generate a calm, practical daily reflection grounded in symbolic rhythm without fatalistic claims.',
    arguments: [
      { name: 'birthDate', description: 'Optional YYYY-MM-DD solar birth date', required: false },
    ],
  },
];

function buildTransientBirthProfile(
  isoDate: string,
  hour: number,
  tz: number,
  fullName = '',
  gender: 'male' | 'female' = 'male'
): BirthProfile {
  const [year, month, day] = isoDate.split('-').map(Number);
  return {
    id: 'mcp-transient',
    userId: 'mcp-public',
    label: 'MCP',
    fullName,
    inputType: 'solar',
    year,
    month,
    day,
    hour,
    minute: 0,
    timeCertainty: 'approximate',
    genderConvention: gender,
    birthPlace: tz === 7 ? 'Vietnam' : `UTC${tz >= 0 ? '+' : ''}${tz}`,
    latitude: tz === 7 ? 10.8231 : 0,
    longitude: tz === 7 ? 106.6297 : tz * 15,
    timezoneOffsetHours: tz,
    timezoneIana: tz === 7 ? 'Asia/Ho_Chi_Minh' : 'UTC',
    currentGoals: [],
    updatedAt: new Date().toISOString(),
  };
}

function parseIsoDateToLocalDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function ok(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id: string | number | null, code: number, message: string, data?: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: data !== undefined ? { code, message, data } : { code, message } };
}

function callTool(name: string, args: unknown): { content: Array<{ type: 'text'; text: string }>; isError?: boolean } {
  if (name === 'list_platform_modules') {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              platform: MCP_SERVER_INFO.title,
              homepage: MCP_SERVER_INFO.websiteUrl,
              founder: MCP_SERVER_INFO.founder,
              modules: PUBLIC_PLATFORM_MODULES,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === 'get_daily_cosmic_pulse') {
    const parsed = dailyPulseInputSchema.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join('; ')}` }],
      };
    }
    const tz = parsed.data.timeZoneOffsetHours ?? 7;
    const targetDate = parsed.data.date ? parseIsoDateToLocalDate(parsed.data.date) : new Date();
    const birth = parsed.data.birthDate
      ? buildTransientBirthProfile(parsed.data.birthDate, parsed.data.birthHour ?? 9, tz)
      : null;
    const batTu = birth ? calculateBatTu(birth, targetDate.getFullYear()) : null;
    const pulse = computeDailyPulse({ date: targetDate, birth, batTu, timeZoneOffsetHours: tz });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              epistemicClass: pulse.epistemicClass,
              personalized: Boolean(birth),
              dateIso: pulse.dateIso,
              lunarDateLabel: pulse.lunarDateLabel,
              solarTerm: pulse.solarTermVi,
              dayPillarCanChi: pulse.dayPillarCanChi,
              dayPillarEn: pulse.dayPillarEn,
              compositeScore: pulse.compositeScore,
              breakdown: {
                eastern: pulse.easternScore,
                western: pulse.westernScore,
                numerology: pulse.numerologyScore,
              },
              mode: pulse.mode,
              headlineVi: pulse.headlineVi,
              headlineEn: pulse.headlineEn,
              goldenWindows: pulse.goldenWindows,
              microActionVi: pulse.microActionVi,
              microActionEn: pulse.microActionEn,
              note: 'For cultural reflection and personal planning — never a deterministic guarantee.',
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === 'calculate_battu_overview') {
    const parsed = batTuInputSchema.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join('; ')}` }],
      };
    }
    const birth = buildTransientBirthProfile(
      parsed.data.birthDate,
      parsed.data.birthHour,
      parsed.data.timeZoneOffsetHours,
      '',
      parsed.data.gender
    );
    const chart = calculateBatTu(birth);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              epistemicClass: chart.epistemicClass,
              solarDateLabel: chart.solarDateLabel,
              solarTermAtBirth: chart.solarTermAtBirth,
              dayMaster: chart.dayMaster,
              pillars: chart.pillars,
              elementDistribution: chart.elementDistribution,
              currentYearPillar: chart.currentYearPillar,
              currentMonthPillar: chart.currentMonthPillar,
              note: 'Traditional symbolic lens computed using solar-term boundaries.',
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === 'calculate_numerology_signature') {
    const parsed = numerologyInputSchema.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join('; ')}` }],
      };
    }
    const birth = buildTransientBirthProfile(parsed.data.birthDate, 9, 7, parsed.data.fullName ?? '');
    const report = calculateNumerology(birth, parsed.data.referenceYear ?? new Date().getFullYear());
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              epistemicClass: report.epistemicClass,
              lifePath: report.lifePath,
              birthdayNumber: report.birthdayNumber,
              expressionNumber: report.expressionNumber,
              soulUrgeNumber: report.soulUrgeNumber,
              personalityNumber: report.personalityNumber,
              personalYear: report.personalYear,
              presentArrows: report.presentArrows,
              missingDigits: report.missingDigits,
              note: 'Deterministic Pythagorean arithmetic labeled SYMBOLIC for reflection.',
            },
            null,
            2
          ),
        },
      ],
    };
  }

  return {
    isError: true,
    content: [{ type: 'text', text: `Unknown tool: ${name}` }],
  };
}

/**
 * Handles a single JSON-RPC 2.0 MCP message and returns a response object,
 * or `null` for notifications (no response required per JSON-RPC 2.0 spec).
 */
export function handleMcpRequest(raw: unknown): JsonRpcResponse | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return rpcError(null, -32600, 'Invalid JSON-RPC request object.');
  }
  const req = raw as JsonRpcRequest;
  const hasId = 'id' in req && req.id !== undefined;
  const id = hasId ? (req.id ?? null) : null;

  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    return rpcError(id, -32600, 'Expected jsonrpc: "2.0" and string method.');
  }

  // Notifications carry no id and expect no reply
  if (req.method === 'notifications/initialized' || (!hasId && req.method.startsWith('notifications/'))) {
    return null;
  }

  switch (req.method) {
    case 'initialize':
      return ok(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: MCP_SERVER_INFO,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false, subscribe: false },
          prompts: { listChanged: false },
        },
        instructions:
          'Public read-only MCP server for Thiên Mệnh AI (Prof.TOAN). All metaphysical outputs carry epistemicClass="SYMBOLIC". Zero private user data is exposed.',
      });

    case 'ping':
      return ok(id, {});

    case 'tools/list':
      return ok(id, { tools: MCP_TOOLS });

    case 'tools/call': {
      const toolName = typeof req.params?.name === 'string' ? req.params.name : '';
      if (!toolName) {
        return rpcError(id, -32602, 'Missing required parameter: params.name');
      }
      return ok(id, callTool(toolName, req.params?.arguments));
    }

    case 'resources/list':
      return ok(id, { resources: MCP_RESOURCES });

    case 'resources/read': {
      const uri = typeof req.params?.uri === 'string' ? req.params.uri : '';
      if (uri === 'thienmenh://docs/overview') {
        return ok(id, {
          contents: [
            {
              uri,
              mimeType: 'text/markdown',
              text:
                '# Thiên Mệnh AI – Omni Destiny Intelligence\n\nFounded by Giáo Sư – Prof.TOAN.\n\nUnites Eastern & Western symbolic systems, Big Five psychology, a 7-Agent AI Council, and an immutable SHA-256 Prediction Ledger under 5 strictly separated epistemic layers (`VERIFIED`, `PROBABILISTIC`, `SYMBOLIC`, `HYPOTHESIS`, `UNKNOWN`).\n\nCanonical URL: https://thienmenhai.vercel.app/',
            },
          ],
        });
      }
      if (uri === 'thienmenh://catalog/modules') {
        return ok(id, {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(PUBLIC_PLATFORM_MODULES, null, 2),
            },
          ],
        });
      }
      return rpcError(id, -32002, `Resource not found: ${uri}`);
    }

    case 'prompts/list':
      return ok(id, { prompts: MCP_PROMPTS });

    case 'prompts/get': {
      const promptName = typeof req.params?.name === 'string' ? req.params.name : '';
      if (promptName !== 'reflect_daily_rhythm') {
        return rpcError(id, -32602, `Unknown prompt: ${promptName}`);
      }
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
      const birthDate = typeof args.birthDate === 'string' ? args.birthDate : '';
      return ok(id, {
        description: 'Calm, practical daily reflection grounded in symbolic rhythm.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: birthDate
                ? `Call get_daily_cosmic_pulse with birthDate="${birthDate}", then write a grounded 3-bullet reflection labeling all metaphysical cues as SYMBOLIC.`
                : 'Call get_daily_cosmic_pulse for today, then write a grounded 3-bullet reflection labeling all metaphysical cues as SYMBOLIC.',
            },
          },
        ],
      });
    }

    default:
      return rpcError(id, -32601, `Method not found: ${req.method}`);
  }
}
