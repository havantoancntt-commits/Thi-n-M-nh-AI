/**
 * Server-side Web Push (VAPID) delivery service for Thiên Mệnh AI.
 * Reads persistent VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY from process.env;
 * when unset in preview environments, creates an ephemeral in-memory pair
 * (never hardcoded keys, never persisted to source control).
 */

import * as webPush from 'web-push';
import { isValidPushEndpointUrl } from '../src/lib/notifications/smartEngine';
import type { PushSubscriptionPayload, ScreenId } from '../src/lib/types';

let vapidConfig: { publicKey: string; privateKey: string; subject: string; mode: 'env' | 'ephemeral' } | null = null;

const DEFAULT_VAPID_SUBJECT = 'mailto:prof.toan@gmail.com';

export function normalizeVapidSubject(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return DEFAULT_VAPID_SUBJECT;
  if (trimmed.startsWith('mailto:') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }
  return DEFAULT_VAPID_SUBJECT;
}

function ensureVapid() {
  if (vapidConfig) return vapidConfig;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);

  if (envPub && envPriv) {
    vapidConfig = { publicKey: envPub, privateKey: envPriv, subject, mode: 'env' };
  } else {
    const generated = webPush.generateVAPIDKeys();
    vapidConfig = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject,
      mode: 'ephemeral',
    };
  }
  webPush.setVapidDetails(vapidConfig.subject, vapidConfig.publicKey, vapidConfig.privateKey);
  return vapidConfig;
}

export function getVapidPublicInfo(): { publicKey: string; mode: 'env' | 'ephemeral' } {
  const cfg = ensureVapid();
  return { publicKey: cfg.publicKey, mode: cfg.mode };
}

export async function sendWebPushMessage(
  subscription: PushSubscriptionPayload,
  payload: {
    title: string;
    body: string;
    tag: string;
    targetScreen: ScreenId;
  }
): Promise<{ ok: boolean; expired?: boolean; error?: string }> {
  if (!isValidPushEndpointUrl(subscription.endpoint)) {
    return { ok: false, error: 'INVALID_ENDPOINT' };
  }
  ensureVapid();
  try {
    await webPush.sendNotification(
      {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime ?? null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
      },
      JSON.stringify({
        title: payload.title.slice(0, 120),
        body: payload.body.slice(0, 320),
        tag: payload.tag.slice(0, 80),
        targetScreen: payload.targetScreen,
      }),
      { TTL: 86_400 }
    );
    return { ok: true };
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode;
    if (statusCode === 404 || statusCode === 410) {
      return { ok: false, expired: true, error: `HTTP_${statusCode}` };
    }
    return { ok: false, error: (err as Error).message || 'PUSH_FAILED' };
  }
}
