import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchPublicLiveStats,
  getLastVisitTrackAtMs,
  sendPresenceHeartbeat,
  sendPresenceLeave,
  trackVisitEvent,
} from '../lib/notifications/pushClient';
import type { Language, PublicLiveStats, ScreenId } from '../lib/types';

const HEARTBEAT_INTERVAL_MS = 25_000;
const VISIT_SESSION_RESUME_MS = 30 * 60 * 1000; // Matches server 30-min real visit window

/**
 * Visibility-aware real-time presence & public traffic stats hook.
 * - Automatically starts a fresh visit check when an open tab returns after >=30 min idle.
 * - Drops out-of-order responses so displayed metrics never flicker backward.
 * - Never fabricates fallback numbers — returns `null` when server stats are unavailable.
 */
export function useLiveStats({
  screen,
  lang,
  token,
  pollStats = true,
}: {
  screen: ScreenId;
  lang: Language;
  token?: string | null;
  pollStats?: boolean;
}) {
  const [stats, setStats] = useState<PublicLiveStats | null>(null);
  const [loading, setLoading] = useState(pollStats);
  const reqSeqRef = useRef(0);
  const hiddenAtRef = useRef<number | null>(null);

  const pulse = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    const next = await sendPresenceHeartbeat({ screen, lang, token });
    if (seq !== reqSeqRef.current) return;
    if (next) {
      setStats(next);
      setLoading(false);
      return;
    }
    if (pollStats) {
      const fallback = await fetchPublicLiveStats();
      if (seq !== reqSeqRef.current) return;
      if (fallback) setStats(fallback);
    }
    setLoading(false);
  }, [screen, lang, token, pollStats]);

  useEffect(() => {
    let active = true;

    const run = async () => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      await pulse();
    };

    void run();

    const interval = window.setInterval(() => {
      void run();
    }, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === 'visible') {
        const nowMs = Date.now();
        const lastVisit = getLastVisitTrackAtMs();
        const idleSinceHidden = hiddenAtRef.current ? nowMs - hiddenAtRef.current : 0;
        const idleSinceVisit = lastVisit > 0 ? nowMs - lastVisit : 0;
        hiddenAtRef.current = null;
        if (idleSinceHidden >= VISIT_SESSION_RESUME_MS || idleSinceVisit >= VISIT_SESSION_RESUME_MS) {
          trackVisitEvent({ screen, lang, token });
        }
        void run();
      }
    };

    const onPageHide = () => {
      sendPresenceLeave();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [pulse, screen, lang, token]);

  return { stats, loading, refresh: pulse };
}
