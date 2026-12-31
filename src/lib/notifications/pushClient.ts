/**
 * Client-side Web Push subscription & privacy-safe visit telemetry helpers.
 */

import type { Language, PushSubscriptionPayload, ScreenId } from '../types';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'Notification' in window &&
    'PushManager' in window
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function subscribeBrowserPush(token: string): Promise<{ ok: boolean; error?: string }> {
  if (!isPushSupported()) {
    return { ok: false, error: 'UNSUPPORTED' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, error: 'PERMISSION_DENIED' };
  }

  try {
    const keyRes = await fetch('/api/push/public-key');
    if (!keyRes.ok) return { ok: false, error: 'KEY_FETCH_FAILED' };
    const { publicKey } = (await keyRes.json()) as { publicKey: string };

    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    const sub =
      existing ||
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      }));

    const raw = sub.toJSON();
    if (!raw.endpoint || !raw.keys?.p256dh || !raw.keys?.auth) {
      return { ok: false, error: 'INVALID_SUBSCRIPTION' };
    }

    const payload: PushSubscriptionPayload = {
      endpoint: raw.endpoint,
      expirationTime: raw.expirationTime ?? null,
      keys: {
        p256dh: raw.keys.p256dh,
        auth: raw.keys.auth,
      },
    };

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!saveRes.ok) {
      return { ok: false, error: 'SERVER_SAVE_FAILED' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message || 'SUBSCRIBE_FAILED' };
  }
}

export async function unsubscribeBrowserPush(token: string): Promise<void> {
  let endpoint: string | undefined;
  try {
    if (isPushSupported()) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe();
      }
    }
  } catch {
    // proceed to server cleanup
  }
  await fetch('/api/push/unsubscribe', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ endpoint }),
  }).catch(() => {});
}

export async function showLocalNotificationPreview(title: string, body: string, targetScreen: ScreenId): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') {
    const res = await Notification.requestPermission();
    if (res !== 'granted') return false;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: 'tm-local-preview',
        data: { targetScreen, url: `/?screen=${encodeURIComponent(targetScreen)}` },
      });
      return true;
    }
    new Notification(title, { body, icon: '/pwa-192x192.png' });
    return true;
  } catch {
    return false;
  }
}

// Ephemeral in-memory anonymous session id for privacy-safe analytics (never stored in cookies)
let memSessionId: string | null = null;
function getAnonSessionId(): string {
  if (memSessionId) return memSessionId;
  try {
    const saved =
      window.localStorage.getItem('tm_visitor_sid') ||
      window.sessionStorage.getItem('tm_anon_sid');
    if (saved && /^[a-zA-Z0-9_-]{12,128}$/.test(saved)) {
      memSessionId = saved;
      window.localStorage.setItem('tm_visitor_sid', saved);
      return saved;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem('tm_visitor_sid', generated);
    window.sessionStorage.setItem('tm_anon_sid', generated);
    memSessionId = generated;
    return generated;
  } catch {
    memSessionId = `sid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return memSessionId;
  }
}

function detectDevice(): 'mobile' | 'desktop' | 'tablet' {
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

const CLIENT_VISIT_DEDUPE_MS = 2_000;
let lastVisitTrackAtMs = 0;
let lastTrackedScreen: string | null = null;
let lastTrackedScreenAtMs = 0;

export function getLastVisitTrackAtMs(): number {
  return lastVisitTrackAtMs;
}

export function trackVisitEvent(params: {
  screen: ScreenId;
  lang: Language;
  token?: string | null;
}): void {
  if (typeof window === 'undefined') return;
  if (
    typeof document !== 'undefined' &&
    (document.visibilityState as string) === 'prerender'
  ) {
    return;
  }
  const nowMs = Date.now();
  if (lastTrackedScreen === params.screen && nowMs - lastTrackedScreenAtMs < CLIENT_VISIT_DEDUPE_MS) {
    return;
  }
  lastTrackedScreen = params.screen;
  lastTrackedScreenAtMs = nowMs;
  lastVisitTrackAtMs = nowMs;

  let referrerHost: string | null = null;
  try {
    if (document.referrer) {
      referrerHost = new URL(document.referrer).hostname;
    }
  } catch {
    referrerHost = null;
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.token) {
    headers.Authorization = `Bearer ${params.token}`;
  }
  fetch('/api/telemetry/visit', {
    method: 'POST',
    headers,
    keepalive: true,
    body: JSON.stringify({
      sessionId: getAnonSessionId(),
      screen: params.screen,
      device: detectDevice(),
      lang: params.lang,
      referrerHost,
    }),
  }).catch(() => {});
}

export async function sendPresenceHeartbeat(params: {
  screen: ScreenId;
  lang: Language;
  token?: string | null;
}): Promise<import('../types').PublicLiveStats | null> {
  if (typeof window === 'undefined') return null;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.token) {
      headers.Authorization = `Bearer ${params.token}`;
    }
    const res = await fetch('/api/telemetry/heartbeat', {
      method: 'POST',
      headers,
      keepalive: true,
      body: JSON.stringify({
        sessionId: getAnonSessionId(),
        screen: params.screen,
        device: detectDevice(),
        lang: params.lang,
      }),
    });
    if (!res.ok || res.status === 204) return null;
    const data = (await res.json()) as import('../types').PublicLiveStats;
    if (typeof data?.onlineNow !== 'number' || typeof data?.totalVisits !== 'number') {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function sendPresenceLeave(): void {
  if (typeof window === 'undefined') return;
  const payload = JSON.stringify({ sessionId: getAnonSessionId() });
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
      const queued = navigator.sendBeacon('/api/telemetry/leave', blob);
      if (queued) return;
    }
  } catch {
    // fallback to keepalive fetch
  }
  fetch('/api/telemetry/leave', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: payload,
  }).catch(() => {});
}

export async function fetchPublicLiveStats(): Promise<import('../types').PublicLiveStats | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/stats/live', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as import('../types').PublicLiveStats;
    if (typeof data?.onlineNow !== 'number' || typeof data?.totalVisits !== 'number') {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}
