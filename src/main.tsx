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
  applyDisplayPrefsToDocument,
  loadDisplayPrefs,
} from './lib/accessibility/displayPrefs';
import { initClientSecurityGuard } from './lib/security/clientGuard';
import './index.css';

// Verify official deployment origin & register copyright provenance marker
initClientSecurityGuard();

// Apply saved accessibility preferences (text scale, high contrast, motion) before first paint
applyDisplayPrefsToDocument(loadDisplayPrefs());

// Capture native beforeinstallprompt immediately before React mounts so it is never missed
initGlobalInstallPromptCapture();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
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
        const now = Date.now();
        if (!isUpdateCheckDue({ lastCheckedAtMs: lastCheckedAt, nowMs: now, minIntervalMs })) {
          return;
        }
        lastCheckedAt = now;
        registration.update().catch(() => {});
      };

      // Smart automatic background update checks:
      // 1. Periodic check every 20 minutes while app stays open
      window.setInterval(() => safeCheck(DEFAULT_UPDATE_CHECK_INTERVAL_MS), DEFAULT_UPDATE_CHECK_INTERVAL_MS);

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
}

createRoot(document.getElementById('root')!).render(<App />);
