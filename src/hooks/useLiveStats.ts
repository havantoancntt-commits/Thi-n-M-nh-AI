import { useCallback, useEffect, useState } from 'react';
import {
  fetchPublicLiveStats,
  sendPresenceHeartbeat,
  sendPresenceLeave,
} from '../lib/notifications/pushClient';
import type { Language, PublicLiveStats, ScreenId } from '../lib/types';

const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * Visibility-aware real-time presence & public traffic stats hook.
 * Never fabricates fallback numbers — returns `null` when server stats are unavailable.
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

  const pulse = useCallback(async () => {
    const next = await sendPresenceHeartbeat({ screen, lang, token });
    if (next) {
      setStats(next);
      setLoading(false);
      return;
    }
    if (pollStats) {
      const fallback = await fetchPublicLiveStats();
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
      if (document.visibilityState === 'visible') {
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
  }, [pulse]);

  return { stats, loading, refresh: pulse };
}
