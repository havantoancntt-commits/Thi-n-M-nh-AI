import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { initGlobalInstallPromptCapture } from './hooks/usePWAInstall';
import {
  DEFAULT_UPDATE_CHECK_INTERVAL_MS,
  VISIBILITY_UPDATE_CHECK_INTERVAL_MS,
  isUpdateCheckDue,
} from './lib/pwa/pwaCore';
import {
  attachSWHandlers,
  notifyNeedRefresh,
  notifyOfflineReady,
} from './lib/pwa/swBridge';
import {
  DISPLAY_PREFS_EVENT,
  DISPLAY_PREFS_STORAGE_KEY,
  applyDisplayPrefsToDocument,
  loadDisplayPrefs,
  type DisplayPreferences,
} from './lib/accessibility/displayPrefs';
import {
  APP_PREFS_EVENT,
  NOTIF_PREFS_EVENT,
  SETTINGS_VAULT_RESTORED_EVENT,
  hydrateMissingPrefsFromVault,
  idbMirrorSet,
  loadAppPrefs,
  loadNotifPrefsDraft,
  requestPersistentStorage,
} from './lib/pwa/appPrefs';
import { initClientSecurityGuard } from './lib/security/clientGuard';
import './index.css';

// Verify official deployment origin & register copyright provenance marker
initClientSecurityGuard();

// Apply saved accessibility preferences (text scale, high contrast, motion) before first paint
applyDisplayPrefsToDocument(loadDisplayPrefs());

// Keep IndexedDB mirror fresh whenever display preferences change (zero circular imports)
window.addEventListener(DISPLAY_PREFS_EVENT, (ev) => {
  const detail = (ev as CustomEvent<DisplayPreferences>).detail;
  if (detail) {
    void idbMirrorSet(DISPLAY_PREFS_STORAGE_KEY, JSON.stringify(detail));
  }
});

// Capture native beforeinstallprompt immediately before React mounts so it is never missed
initGlobalInstallPromptCapture();

// Mount React immediately for the fastest possible First Contentful Paint
createRoot(document.getElementById('root')!).render(<App />);
window.dispatchEvent(new Event('tm:mounted'));

// Defer non-critical background hydration until after the first paint settles
const scheduleAfterPaint = (cb: () => void, fallbackMs = 120) => {
  const idle = (
    window as unknown as {
      requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (idle) {
    idle(cb, { timeout: 1500 });
  } else {
    window.setTimeout(cb, fallbackMs);
  }
};

scheduleAfterPaint(() => {
  // Recover any preferences dropped by browser eviction from durable IndexedDB mirror
  void hydrateMissingPrefsFromVault().then((res) => {
    if (res.displayRestored) {
      const recoveredDisplay = loadDisplayPrefs();
      applyDisplayPrefsToDocument(recoveredDisplay);
      window.dispatchEvent(
        new CustomEvent<DisplayPreferences>(DISPLAY_PREFS_EVENT, { detail: recoveredDisplay })
      );
    }
    if (res.appPrefsRestored) {
      window.dispatchEvent(new CustomEvent(APP_PREFS_EVENT, { detail: loadAppPrefs() }));
    }
    if (res.notifPrefsRestored) {
      const recoveredNotifs = loadNotifPrefsDraft();
      if (recoveredNotifs) {
        window.dispatchEvent(new CustomEvent(NOTIF_PREFS_EVENT, { detail: recoveredNotifs }));
      }
    }
    if (res.langRestored && typeof document !== 'undefined') {
      document.documentElement.lang = res.langRestored;
    }
    window.dispatchEvent(new CustomEvent(SETTINGS_VAULT_RESTORED_EVENT, { detail: res }));
  });

  // In installed standalone PWA mode, quietly request OS persistent storage protection
  const isRunningStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  if (isRunningStandalone) {
    void requestPersistentStorage();
  }
}, 80);

// Defer Service Worker registration until after window load + idle so SW install never
// competes with critical JS/CSS fetches during cold PWA startup on mobile connections.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const startSW = () => {
    let lastCheckedAt = Date.now();
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        notifyNeedRefresh();
      },
      onOfflineReady() {
        notifyOfflineReady();
      },
      onRegisteredSW(_swUrl, registration) {
        attachSWHandlers({ registration: registration ?? null, updateSW });
        if (!registration) return;

        const safeCheck = (minIntervalMs: number) => {
          if (!loadAppPrefs().autoCheckUpdates) return;
          const now = Date.now();
          if (!isUpdateCheckDue({ lastCheckedAtMs: lastCheckedAt, nowMs: now, minIntervalMs })) {
            return;
          }
          lastCheckedAt = now;
          registration.update().catch(() => {});
        };

        // 1. Periodic check every 20 minutes while app stays open
        window.setInterval(
          () => safeCheck(DEFAULT_UPDATE_CHECK_INTERVAL_MS),
          DEFAULT_UPDATE_CHECK_INTERVAL_MS
        );

        // 2. When user unlocks phone or switches back to the app after >= 5 minutes
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            safeCheck(VISIBILITY_UPDATE_CHECK_INTERVAL_MS);
          }
        });

        // 3. When connectivity returns after being offline
        window.addEventListener('online', () => {
          safeCheck(VISIBILITY_UPDATE_CHECK_INTERVAL_MS);
        });
      },
    });
  };

  if (document.readyState === 'complete') {
    scheduleAfterPaint(startSW, 600);
  } else {
    window.addEventListener(
      'load',
      () => {
        scheduleAfterPaint(startSW, 600);
      },
      { once: true }
    );
  }
}
