/**
 * Privacy-safe real-time presence & traffic aggregation helper.
 * Tracks only hashed anonymous session IDs (SHA-256 prefix) — zero raw IPs or cookies.
 * Works identically on Node Express and Vercel Serverless with zero fabricated numbers.
 */

import crypto from 'crypto';
import type { Language } from '../src/lib/types';

export const ONLINE_TTL_MS = 90_000; // 90 seconds active window (heartbeat every 25s)
export const VISIT_DEDUPE_WINDOW_MS = 3_000; // prevents React StrictMode double-count on mount

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

const CRAWLER_UA_PATTERN =
  /googlebot|bingbot|gptbot|claudebot|oai-searchbot|yandexbot|duckduckbot|baiduspider|ahrefsbot|semrushbot|applebot|bytespider|petalbot|facebookexternalhit|twitterbot|discordbot|slackbot|slurp|mj12bot|dotbot|perplexitybot|ccbot/i;

export type DeviceKind = 'mobile' | 'desktop' | 'tablet';

export interface ActivePresenceEntry {
  sessionHash: string;
  screen: string;
  device: DeviceKind;
  lang: Language;
  authenticated: boolean;
  lastSeenMs: number;
}

export interface LiveTrafficSnapshot {
  onlineNow: number;
  onlineAuthenticated: number;
  onlineDevices: { mobile: number; desktop: number; tablet: number };
  onlineScreens: { screen: string; count: number }[];
  peakOnlineToday: number;
  todayVisits: number;
  uniqueSessionsToday: number;
  uniqueSessions7d: number;
  totalVisits: number;
  dateKey: string;
  storageScope: 'PERSISTENT_STORE' | 'SERVERLESS_EPHEMERAL';
  updatedAt: string;
}

export interface PublicLiveStats {
  onlineNow: number;
  peakOnlineToday: number;
  todayVisits: number;
  uniqueSessionsToday: number;
  totalVisits: number;
  dateKey: string;
  storageScope: 'PERSISTENT_STORE' | 'SERVERLESS_EPHEMERAL';
  updatedAt: string;
}

export function hashSessionId(sessionId: string): string {
  return crypto
    .createHash('sha256')
    .update(sessionId.slice(0, 128))
    .digest('hex')
    .slice(0, 16);
}

/**
 * Returns YYYY-MM-DD in Vietnam local time (UTC+7) so daily visit resets align with local midnight.
 */
export function getVietnamDateKey(nowMs: number = Date.now()): string {
  return new Date(nowMs + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Identifies automated search/social/AI crawlers so they do not inflate human online counts.
 */
export function isKnownCrawlerUserAgent(userAgent: string | undefined): boolean {
  if (!userAgent) return false;
  return CRAWLER_UA_PATTERN.test(userAgent);
}

export class PresenceTracker {
  private sessions = new Map<string, ActivePresenceEntry>();
  private recentVisits = new Map<string, number>();

  prune(nowMs: number = Date.now()): number {
    let removed = 0;
    for (const [hash, entry] of this.sessions.entries()) {
      if (nowMs - entry.lastSeenMs > ONLINE_TTL_MS) {
        this.sessions.delete(hash);
        removed += 1;
      }
    }
    for (const [key, ts] of this.recentVisits.entries()) {
      if (nowMs - ts > VISIT_DEDUPE_WINDOW_MS * 2) {
        this.recentVisits.delete(key);
      }
    }
    // Cap memory usage defensively
    if (this.sessions.size > 10_000) {
      const sorted = Array.from(this.sessions.values()).sort((a, b) => b.lastSeenMs - a.lastSeenMs);
      this.sessions = new Map(sorted.slice(0, 10_000).map((e) => [e.sessionHash, e]));
    }
    return removed;
  }

  touch(params: {
    sessionHash: string;
    screen: string;
    device: DeviceKind;
    lang: Language;
    authenticated: boolean;
    nowMs?: number;
  }): number {
    const nowMs = params.nowMs ?? Date.now();
    this.prune(nowMs);
    this.sessions.set(params.sessionHash, {
      sessionHash: params.sessionHash,
      screen: params.screen.slice(0, 40),
      device: params.device,
      lang: params.lang,
      authenticated: params.authenticated,
      lastSeenMs: nowMs,
    });
    return this.sessions.size;
  }

  leave(sessionHash: string, nowMs: number = Date.now()): number {
    this.sessions.delete(sessionHash);
    this.prune(nowMs);
    return this.sessions.size;
  }

  /**
   * Returns true if this visit event should increment the visit total (dedupes rapid duplicate mounts).
   */
  shouldCountVisit(params: {
    sessionHash: string;
    screen: string;
    nowMs?: number;
  }): boolean {
    const nowMs = params.nowMs ?? Date.now();
    this.prune(nowMs);
    const key = `${params.sessionHash}:${params.screen.slice(0, 40)}`;
    const prev = this.recentVisits.get(key);
    if (typeof prev === 'number' && nowMs - prev < VISIT_DEDUPE_WINDOW_MS) {
      return false;
    }
    this.recentVisits.set(key, nowMs);
    return true;
  }

  exportEntries(nowMs: number = Date.now()): ActivePresenceEntry[] {
    this.prune(nowMs);
    return Array.from(this.sessions.values());
  }

  hydrateEntries(entries: ActivePresenceEntry[] | undefined, nowMs: number = Date.now()): void {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (
        entry &&
        typeof entry.sessionHash === 'string' &&
        typeof entry.lastSeenMs === 'number' &&
        nowMs - entry.lastSeenMs <= ONLINE_TTL_MS
      ) {
        this.sessions.set(entry.sessionHash, entry);
      }
    }
  }

  getOnlineBreakdown(nowMs: number = Date.now()): {
    onlineNow: number;
    onlineAuthenticated: number;
    onlineDevices: { mobile: number; desktop: number; tablet: number };
    onlineScreens: { screen: string; count: number }[];
  } {
    this.prune(nowMs);
    const onlineDevices = { mobile: 0, desktop: 0, tablet: 0 };
    const screenMap = new Map<string, number>();
    let onlineAuthenticated = 0;

    for (const entry of this.sessions.values()) {
      onlineDevices[entry.device] = (onlineDevices[entry.device] ?? 0) + 1;
      if (entry.authenticated) onlineAuthenticated += 1;
      screenMap.set(entry.screen, (screenMap.get(entry.screen) ?? 0) + 1);
    }

    const onlineScreens = Array.from(screenMap.entries())
      .map(([screen, count]) => ({ screen, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      onlineNow: this.sessions.size,
      onlineAuthenticated,
      onlineDevices,
      onlineScreens,
    };
  }
}

export function formatCompactCount(value: number, lang: Language): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(safe);
}
