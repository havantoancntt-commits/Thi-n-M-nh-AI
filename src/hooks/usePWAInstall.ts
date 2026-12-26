import { useCallback, useEffect, useState } from 'react';
import {
  detectDevicePlatform,
  shouldShowSmartInstallPrompt,
  type PlatformInfo,
} from '../lib/pwa/pwaCore';
import {
  applyPendingUpdate,
  checkForUpdateNow,
  dismissNeedRefresh,
  dismissOfflineReady,
  getSWStatus,
  subscribeSWStatus,
  type SWStatusState,
} from '../lib/pwa/swBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'tm_pwa_install_dismissed_at';

// Module-level capture ensures beforeinstallprompt is never missed even when
// fired before React finishes hydrating or when switching routes.
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalInstalled = false;
let captureInitialized = false;
const promptListeners = new Set<() => void>();

function readStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function notifyPromptListeners() {
  for (const listener of promptListeners) {
    listener();
  }
}

export function initGlobalInstallPromptCapture(): void {
  if (captureInitialized || typeof window === 'undefined') return;
  captureInitialized = true;
  globalInstalled = readStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    globalInstalled = true;
    globalDeferredPrompt = null;
    try {
      window.localStorage.removeItem(DISMISS_STORAGE_KEY);
    } catch {
      // ignore storage restrictions
    }
    notifyPromptListeners();
  });

  const mql = window.matchMedia?.('(display-mode: standalone)');
  if (mql?.addEventListener) {
    mql.addEventListener('change', (ev) => {
      if (ev.matches) {
        globalInstalled = true;
        globalDeferredPrompt = null;
        notifyPromptListeners();
      }
    });
  }
}

function readDismissedAt(): number | null {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function computePlatformInfo(isInstalled: boolean): PlatformInfo {
  if (typeof navigator === 'undefined') {
    return detectDevicePlatform('', 0, isInstalled);
  }
  return detectDevicePlatform(
    navigator.userAgent || '',
    navigator.maxTouchPoints || 0,
    isInstalled
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => globalDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    globalInstalled || readStandalone()
  );
  const [dismissedAt, setDismissedAt] = useState<number | null>(() =>
    typeof window !== 'undefined' ? readDismissedAt() : null
  );

  useEffect(() => {
    initGlobalInstallPromptCapture();
    const sync = () => {
      setDeferredPrompt(globalDeferredPrompt);
      setIsInstalled(globalInstalled || readStandalone());
    };
    sync();
    promptListeners.add(sync);
    return () => {
      promptListeners.delete(sync);
    };
  }, []);

  const install = useCallback(async () => {
    const promptEvent = globalDeferredPrompt ?? deferredPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        globalInstalled = true;
        globalDeferredPrompt = null;
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    const now = Date.now();
    setDismissedAt(now);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(now));
    } catch {
      // ignore storage errors
    }
  }, []);

  const platformInfo = computePlatformInfo(isInstalled);
  const shouldShowBanner = shouldShowSmartInstallPrompt({
    isInstalled,
    dismissedAtMs: dismissedAt,
    nowMs: Date.now(),
  });

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS: platformInfo.isIOS,
    platformInfo,
    install,
    shouldShowBanner,
    dismissBanner,
  };
}

export function useSWUpdate() {
  const [status, setStatus] = useState<SWStatusState>(() => getSWStatus());

  useEffect(() => {
    return subscribeSWStatus(setStatus);
  }, []);

  return {
    ...status,
    applyUpdate: applyPendingUpdate,
    checkForUpdate: checkForUpdateNow,
    dismissRefresh: dismissNeedRefresh,
    dismissOffline: dismissOfflineReady,
  };
}

export function useConnectionStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const up = () => {
      setIsOnline((prev) => {
        if (!prev) {
          setJustReconnected(true);
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => setJustReconnected(false), 3200);
        }
        return true;
      });
    };
    const down = () => {
      if (timer) clearTimeout(timer);
      setJustReconnected(false);
      setIsOnline(false);
    };
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  return { isOnline, justReconnected };
}

export function useOnlineStatus() {
  return useConnectionStatus().isOnline;
}
