import { useCallback, useEffect, useState } from 'react';
import {
  APP_PREFS_EVENT,
  APP_PREFS_STORAGE_KEY,
  DEFAULT_APP_PREFS,
  loadAppPrefs,
  saveAppPrefs,
  type PWAAppPreferences,
} from '../lib/pwa/appPrefs';

/**
 * Reactive hook synchronizing durable PWA app preferences across all screens and tabs.
 * Changes persist immediately to localStorage + IndexedDB mirror so closing the app
 * never reverts a user's choice.
 */
export function useAppPrefs() {
  const [prefs, setPrefs] = useState<PWAAppPreferences>(() =>
    typeof window !== 'undefined' ? loadAppPrefs() : DEFAULT_APP_PREFS
  );

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<PWAAppPreferences>).detail;
      if (detail) setPrefs(detail);
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === APP_PREFS_STORAGE_KEY) {
        setPrefs(loadAppPrefs());
      }
    };
    window.addEventListener(APP_PREFS_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(APP_PREFS_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateAppPrefs = useCallback((patch: Partial<PWAAppPreferences>) => {
    setPrefs(saveAppPrefs(patch));
  }, []);

  const resetAppPrefs = useCallback(() => {
    setPrefs(saveAppPrefs(DEFAULT_APP_PREFS));
  }, []);

  return {
    appPrefs: prefs,
    updateAppPrefs,
    resetAppPrefs,
  };
}
