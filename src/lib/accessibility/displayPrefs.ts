/**
 * Pure Accessible Display Preferences & Spoken Briefing Builder.
 * Designed for comfortable reading across all ages (especially older adults)
 * while preserving the calm obsidian & champagne-gold design system.
 */

import type { DailyPulseReport } from '../calculations/dailyPulse';
import { DAILY_MODE_META } from '../calculations/dailyPulse';
import type { Language } from '../types';

export type TextScale = 'normal' | 'large' | 'xlarge';

export interface DisplayPreferences {
  textScale: TextScale;
  highContrast: boolean;
  reduceMotion: boolean;
}

export const DISPLAY_PREFS_STORAGE_KEY = 'tm_display_prefs_v1';
export const DISPLAY_PREFS_EVENT = 'tm:display-prefs-changed';

export const DEFAULT_DISPLAY_PREFS: DisplayPreferences = {
  textScale: 'normal',
  highContrast: false,
  reduceMotion: false,
};

export interface TextScaleMeta {
  id: TextScale;
  badge: string;
  labelVi: string;
  labelEn: string;
  rootPx: number;
  pctLabel: string;
  speechRate: number;
}

export const TEXT_SCALE_ORDER: TextScale[] = ['normal', 'large', 'xlarge'];

export const TEXT_SCALE_META: Record<TextScale, TextScaleMeta> = {
  normal: {
    id: 'normal',
    badge: 'A',
    labelVi: 'Chuẩn',
    labelEn: 'Standard',
    rootPx: 16,
    pctLabel: '100%',
    speechRate: 0.98,
  },
  large: {
    id: 'large',
    badge: 'A+',
    labelVi: 'Lớn',
    labelEn: 'Large',
    rootPx: 18,
    pctLabel: '112%',
    speechRate: 0.9,
  },
  xlarge: {
    id: 'xlarge',
    badge: 'A++',
    labelVi: 'Rất lớn',
    labelEn: 'Extra Large',
    rootPx: 20,
    pctLabel: '125%',
    speechRate: 0.84,
  },
};

export function sanitizeDisplayPrefs(raw: unknown): DisplayPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DISPLAY_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const scale = obj.textScale;
  const textScale: TextScale =
    scale === 'large' || scale === 'xlarge' || scale === 'normal' ? scale : 'normal';
  return {
    textScale,
    highContrast: Boolean(obj.highContrast),
    reduceMotion: Boolean(obj.reduceMotion),
  };
}

export function cycleTextScale(current: TextScale): TextScale {
  const idx = TEXT_SCALE_ORDER.indexOf(current);
  return TEXT_SCALE_ORDER[(idx + 1) % TEXT_SCALE_ORDER.length];
}

export function isDefaultDisplayPrefs(prefs: DisplayPreferences): boolean {
  return (
    prefs.textScale === 'normal' &&
    prefs.highContrast === false &&
    prefs.reduceMotion === false
  );
}

export function loadDisplayPrefs(): DisplayPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_DISPLAY_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DISPLAY_PREFS };
    return sanitizeDisplayPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_DISPLAY_PREFS };
  }
}

export function applyDisplayPrefsToDocument(prefs: DisplayPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-text-scale', prefs.textScale);
  root.setAttribute('data-high-contrast', prefs.highContrast ? 'true' : 'false');
  root.setAttribute('data-reduce-motion', prefs.reduceMotion ? 'true' : 'false');
}

export function saveDisplayPrefs(prefs: DisplayPreferences): DisplayPreferences {
  const clean = sanitizeDisplayPrefs(prefs);
  applyDisplayPrefsToDocument(clean);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DISPLAY_PREFS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
    try {
      window.dispatchEvent(new CustomEvent<DisplayPreferences>(DISPLAY_PREFS_EVENT, { detail: clean }));
    } catch {
      // ignore event dispatch errors in restricted environments
    }
  }
  return clean;
}

/**
 * Formats a warm, plain-language spoken summary of today's Daily Cosmic Pulse
 * optimized for text-to-speech playback (zero markdown or cryptic symbols).
 */
export function buildDailyPulseSpeechText(
  pulse: DailyPulseReport,
  lang: Language,
  ownerName?: string | null
): string {
  const isVi = lang === 'vi';
  const modeMeta = DAILY_MODE_META[pulse.mode];
  const greeting = ownerName?.trim()
    ? isVi
      ? `Xin chào ${ownerName.trim()}.`
      : `Hello ${ownerName.trim()}.`
    : isVi
    ? 'Xin chào bạn.'
    : 'Hello.';

  const g1 = pulse.goldenWindows[0];
  const g2 = pulse.goldenWindows[1];

  if (isVi) {
    const dayInfo =
      pulse.personalDay !== null
        ? `Ngày cá nhân số ${pulse.personalDay}.`
        : `Ngày phổ quát số ${pulse.universalDay}.`;
    const parts = [
      greeting,
      `Hôm nay là ${pulse.weekdayVi}, ngày ${pulse.dayPillarCanChi}, ${pulse.lunarDateLabel}.`,
      `Nhịp năng lượng hôm nay là ${modeMeta.vi}, đạt ${pulse.compositeScore} trên 100 điểm. ${dayInfo}`,
      pulse.headlineVi,
      g1 && g2
        ? `Hai khung giờ Hoàng Đạo tốt nhất hôm nay là giờ ${g1.branchVi} từ ${g1.timeRange.replace('–', ' đến ')}, và giờ ${g2.branchVi} từ ${g2.timeRange.replace('–', ' đến ')}.`
        : '',
      pulse.doItemsVi.length > 0
        ? `Việc nên ưu tiên: ${pulse.doItemsVi.join('. ')}.`
        : '',
      pulse.avoidItemsVi.length > 0
        ? `Việc nên tránh hoặc trì hoãn: ${pulse.avoidItemsVi.join('. ')}.`
        : '',
      `Câu hỏi gợi mở cho hôm nay: ${pulse.reflectionQuestionVi}`,
    ];
    return parts.filter(Boolean).join(' ');
  }

  const dayInfo =
    pulse.personalDay !== null
      ? `Personal Day number ${pulse.personalDay}.`
      : `Universal Day number ${pulse.universalDay}.`;
  const parts = [
    greeting,
    `Today is ${pulse.weekdayEn}, ${pulse.dayPillarEn}.`,
    `Today's rhythm is ${modeMeta.en}, scoring ${pulse.compositeScore} out of 100. ${dayInfo}`,
    pulse.headlineEn,
    g1 && g2
      ? `Your two golden windows today are ${g1.branchEn} hour from ${g1.timeRange.replace('–', ' to ')}, and ${g2.branchEn} hour from ${g2.timeRange.replace('–', ' to ')}.`
      : '',
    pulse.doItemsEn.length > 0 ? `Prioritize: ${pulse.doItemsEn.join('. ')}.` : '',
    pulse.avoidItemsEn.length > 0 ? `Defer: ${pulse.avoidItemsEn.join('. ')}.` : '',
    `Reflection question: ${pulse.reflectionQuestionEn}`,
  ];
  return parts.filter(Boolean).join(' ');
}
