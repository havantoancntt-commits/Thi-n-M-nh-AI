/**
 * Non-intrusive client origin integrity & copyright provenance guard for Thiên Mệnh AI.
 * Protects intellectual property (Giáo Sư – Prof.TOAN) without degrading readability,
 * text selection, keyboard accessibility, or mobile/in-app browser compatibility.
 */

export const COPYRIGHT_OWNER = 'Giáo Sư – Prof.TOAN';
export const OWNERSHIP_WATERMARK_ID = 'TM-ODF-PROF-TOAN-2026';

export type OriginTrustMode = 'OFFICIAL_PROD' | 'PREVIEW_OR_DEV' | 'UNVERIFIED_CLONE';

export interface OriginIntegrityReport {
  trusted: boolean;
  mode: OriginTrustMode;
  watermarkId: string;
  hostname: string;
}

const TRUSTED_EXACT_HOSTS = new Set([
  'thienmenhai.vercel.app',
  'localhost',
  '127.0.0.1',
  '::1',
]);

const TRUSTED_SUFFIX_HOSTS = [
  '.run.app',
  '.vercel.app',
  '.googleusercontent.com',
  '.aistudio.google.com',
];

/**
 * Evaluates whether the running hostname matches an official deployment or preview host.
 */
export function evaluateOriginIntegrity(hostname: string): OriginIntegrityReport {
  const normalized = (hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!normalized) {
    return {
      trusted: false,
      mode: 'UNVERIFIED_CLONE',
      watermarkId: OWNERSHIP_WATERMARK_ID,
      hostname: '',
    };
  }
  if (normalized === 'thienmenhai.vercel.app') {
    return {
      trusted: true,
      mode: 'OFFICIAL_PROD',
      watermarkId: OWNERSHIP_WATERMARK_ID,
      hostname: normalized,
    };
  }
  if (
    TRUSTED_EXACT_HOSTS.has(normalized) ||
    TRUSTED_SUFFIX_HOSTS.some((suffix) => normalized.endsWith(suffix))
  ) {
    return {
      trusted: true,
      mode: 'PREVIEW_OR_DEV',
      watermarkId: OWNERSHIP_WATERMARK_ID,
      hostname: normalized,
    };
  }
  return {
    trusted: false,
    mode: 'UNVERIFIED_CLONE',
    watermarkId: OWNERSHIP_WATERMARK_ID,
    hostname: normalized,
  };
}

/**
 * Encodes a subtle zero-width attribution marker representing the ownership watermark ID
 * so exported or copied proprietary reports carry verifiable provenance.
 */
export function encodeZeroWidthSignature(label: string = OWNERSHIP_WATERMARK_ID): string {
  const bytes = Array.from(label.slice(0, 32)).map((ch) => ch.charCodeAt(0) & 0xff);
  const bits = bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  return `\u2060${bits.replace(/0/g, '\u200B').replace(/1/g, '\u200C')}\u2060`;
}

/**
 * Decodes a zero-width attribution marker back into its provenance string for verification.
 */
export function decodeZeroWidthSignature(text: string): string | null {
  const match = /\u2060([\u200B\u200C]+)\u2060/.exec(text);
  if (!match || !match[1] || match[1].length % 8 !== 0) return null;
  const bits = match[1].replace(/\u200B/g, '0').replace(/\u200C/g, '1');
  let out = '';
  for (let i = 0; i < bits.length; i += 8) {
    const code = Number.parseInt(bits.slice(i, i + 8), 2);
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out || null;
}

export function attachOwnershipAttribution(text: string): string {
  return `${text}${encodeZeroWidthSignature(OWNERSHIP_WATERMARK_ID)}`;
}

/**
 * Initializes lightweight client-side copyright protection & origin verification.
 * Intentionally avoids breaking user accessibility (copy/paste, zoom, screen readers)
 * or triggering intrusive DevTools freeze loops.
 */
export function initClientSecurityGuard(): OriginIntegrityReport {
  if (typeof window === 'undefined') {
    return evaluateOriginIntegrity('');
  }
  const report = evaluateOriginIntegrity(window.location.hostname);

  // Publish non-writable provenance metadata marker on documentElement for origin checks
  try {
    document.documentElement.setAttribute('data-tm-origin', report.mode);
  } catch {
    // ignore
  }

  // Informational brand copyright notice in developer console
  if (import.meta.env.PROD) {
    try {
      const styleTitle = 'color:#D4AF37;font-size:16px;font-weight:700;';
      const styleBody = 'color:#CBD5E1;font-size:12px;';
      console.info(
        '%cThiên Mệnh AI – Omni Destiny Intelligence\n%cBản quyền thuộc %s · Mã định danh: %s\nNghiêm cấm sao chép, dịch ngược hoặc phân phối lại trái phép.',
        styleTitle,
        styleBody,
        COPYRIGHT_OWNER,
        OWNERSHIP_WATERMARK_ID
      );
    } catch {
      // ignore
    }
  }

  return report;
}
