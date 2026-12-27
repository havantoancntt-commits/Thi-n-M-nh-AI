/**
 * IndexNow integration for instant URL indexing notifications to
 * Bing, DuckDuckGo, ChatGPT Search, Naver, Seznam, and Yandex.
 *
 * Note: An IndexNow key is intentionally public (verified via GET /{key}.txt on the host).
 */

export const DEFAULT_INDEXNOW_HOST = 'thienmenhai.vercel.app';
export const DEFAULT_INDEXNOW_KEY = 'c7e4a9b2f1064d8e9a3c5b7d2e8f4a61';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/IndexNow';

export const CORE_INDEXNOW_URLS: string[] = [
  'https://thienmenhai.vercel.app/',
  'https://thienmenhai.vercel.app/cam-nang/',
  'https://thienmenhai.vercel.app/cam-nang/tu-vi-dau-so/',
  'https://thienmenhai.vercel.app/cam-nang/bat-tu-tu-tru/',
  'https://thienmenhai.vercel.app/cam-nang/kinh-dich-64-que/',
  'https://thienmenhai.vercel.app/cam-nang/than-so-hoc-pythagoras/',
  'https://thienmenhai.vercel.app/cam-nang/chiem-tinh-va-big-five/',
  'https://thienmenhai.vercel.app/cam-nang/du-bao-xac-suat-sha-256/',
  'https://thienmenhai.vercel.app/?screen=dashboard',
  'https://thienmenhai.vercel.app/?screen=synthesis',
  'https://thienmenhai.vercel.app/?screen=tu-vi',
  'https://thienmenhai.vercel.app/?screen=bat-tu',
  'https://thienmenhai.vercel.app/?screen=kinh-dich',
  'https://thienmenhai.vercel.app/?screen=astrology',
  'https://thienmenhai.vercel.app/?screen=numerology',
  'https://thienmenhai.vercel.app/?screen=psychology',
  'https://thienmenhai.vercel.app/?screen=relationships',
  'https://thienmenhai.vercel.app/?screen=council',
  'https://thienmenhai.vercel.app/?screen=timing-radar',
  'https://thienmenhai.vercel.app/?screen=ledger',
  'https://thienmenhai.vercel.app/?screen=calibration',
];

export function resolveIndexNowConfig(): { host: string; key: string; keyLocation: string } {
  const host = (process.env.INDEXNOW_HOST?.trim() || DEFAULT_INDEXNOW_HOST).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const envKey = process.env.INDEXNOW_KEY?.trim();
  const key = envKey && /^[a-f0-9-]{8,128}$/i.test(envKey) ? envKey : DEFAULT_INDEXNOW_KEY;
  return {
    host,
    key,
    keyLocation: `https://${host}/${key}.txt`,
  };
}

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

/**
 * Validates, deduplicates, and filters URLs to strictly match the verified host over HTTPS.
 */
export function buildIndexNowPayload({
  host,
  key,
  keyLocation,
  urlList,
}: {
  host: string;
  key: string;
  keyLocation?: string;
  urlList: string[];
}): IndexNowPayload {
  const normalizedHost = host.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const unique = new Set<string>();
  for (const raw of urlList) {
    if (typeof raw !== 'string') continue;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== 'https:') continue;
      if (parsed.hostname.toLowerCase() !== normalizedHost) continue;
      unique.add(parsed.toString());
    } catch {
      // skip invalid URLs safely
    }
    if (unique.size >= 10_000) break;
  }

  return {
    host: normalizedHost,
    key: key.trim(),
    keyLocation: keyLocation || `https://${normalizedHost}/${key.trim()}.txt`,
    urlList: Array.from(unique),
  };
}

export interface IndexNowSubmitResult {
  ok: boolean;
  status: number;
  submittedCount: number;
  host: string;
  keyLocation: string;
  message: string;
}

export async function submitIndexNow(customUrls?: string[]): Promise<IndexNowSubmitResult> {
  const { host, key, keyLocation } = resolveIndexNowConfig();
  const payload = buildIndexNowPayload({
    host,
    key,
    keyLocation,
    urlList: customUrls && customUrls.length > 0 ? customUrls : CORE_INDEXNOW_URLS,
  });

  if (payload.urlList.length === 0) {
    return {
      ok: false,
      status: 400,
      submittedCount: 0,
      host,
      keyLocation,
      message: 'Không có URL hợp lệ thuộc tên miền đã xác minh để gửi IndexNow.',
    };
  }

  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    // IndexNow returns 200 (OK) or 202 (Accepted - key pending validation) on success
    const ok = res.status === 200 || res.status === 202;
    return {
      ok,
      status: res.status,
      submittedCount: payload.urlList.length,
      host,
      keyLocation,
      message: ok
        ? `Đã gửi thành công ${payload.urlList.length} URL tới IndexNow (Bing / DuckDuckGo / ChatGPT Search).`
        : `IndexNow trả về mã ${res.status}. Hãy đảm bảo tệp ${keyLocation} truy cập được công khai.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      submittedCount: 0,
      host,
      keyLocation,
      message: `Không thể kết nối IndexNow: ${(err as Error).message}`,
    };
  }
}
