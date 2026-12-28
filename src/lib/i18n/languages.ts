/**
 * Global language metadata & smart locale detection for Thiên Mệnh AI.
 * Keeps strictly verified, 100%-translated locales only (no untranslated placeholders).
 */

import type { Language } from '../types';

export const LANGUAGE_STORAGE_KEY = 'tm_lang';

export interface SupportedLocaleMeta {
  code: Language;
  shortCode: 'VI' | 'EN';
  nativeName: string;
  regionHintVi: string;
  regionHintEn: string;
  htmlLang: string;
}

export const SUPPORTED_LOCALES: readonly SupportedLocaleMeta[] = [
  {
    code: 'vi',
    shortCode: 'VI',
    nativeName: 'Tiếng Việt',
    regionHintVi: 'Mặc định · Việt Nam',
    regionHintEn: 'Vietnamese · Default',
    htmlLang: 'vi',
  },
  {
    code: 'en',
    shortCode: 'EN',
    nativeName: 'English',
    regionHintVi: 'Quốc tế · Toàn cầu',
    regionHintEn: 'International · Global',
    htmlLang: 'en',
  },
] as const;

export function parseLanguageParam(raw: string | null | undefined): Language | null {
  if (!raw || typeof raw !== 'string') return null;
  const norm = raw.trim().toLowerCase();
  if (norm === 'vi' || norm.startsWith('vi-')) return 'vi';
  if (norm === 'en' || norm.startsWith('en-')) return 'en';
  return null;
}

/**
 * Resolution priority:
 * 1. Explicit URL query param `?lang=vi|en` (matches SEO hreflang links)
 * 2. Saved user preference in localStorage (`tm_lang`)
 * 3. Browser `navigator.languages` / `navigator.language`
 * 4. Default `'vi'`
 */
export function detectPreferredLanguage(params?: {
  search?: string;
  saved?: string | null;
  browserLanguages?: readonly string[];
}): Language {
  if (params?.search) {
    try {
      const qs = new URLSearchParams(params.search).get('lang');
      const fromUrl = parseLanguageParam(qs);
      if (fromUrl) return fromUrl;
    } catch {
      // ignore malformed query string
    }
  }

  const fromSaved = parseLanguageParam(params?.saved);
  if (fromSaved) return fromSaved;

  if (params?.browserLanguages && params.browserLanguages.length > 0) {
    for (const candidate of params.browserLanguages) {
      const norm = candidate.trim().toLowerCase();
      if (norm.startsWith('vi')) return 'vi';
      if (norm.startsWith('en')) return 'en';
    }
    return 'en';
  }

  return 'vi';
}

export function getLocaleMeta(lang: Language): SupportedLocaleMeta {
  return SUPPORTED_LOCALES.find((l) => l.code === lang) ?? SUPPORTED_LOCALES[0];
}
