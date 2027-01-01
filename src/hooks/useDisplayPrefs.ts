import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_DISPLAY_PREFS,
  DISPLAY_PREFS_EVENT,
  DISPLAY_PREFS_STORAGE_KEY,
  applyDisplayPrefsToDocument,
  cycleTextScale,
  loadDisplayPrefs,
  saveDisplayPrefs,
  type DisplayPreferences,
  type TextScale,
} from '../lib/accessibility/displayPrefs';

/**
 * Synchronizes accessibility display preferences (font scale, high contrast,
 * reduced motion) across header, landing screen, mobile drawer, and settings.
 */
export function useDisplayPrefs() {
  const [prefs, setPrefs] = useState<DisplayPreferences>(() =>
    typeof window !== 'undefined' ? loadDisplayPrefs() : DEFAULT_DISPLAY_PREFS
  );

  useEffect(() => {
    applyDisplayPrefsToDocument(prefs);
  }, [prefs]);

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<DisplayPreferences>).detail;
      if (detail) setPrefs(detail);
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === DISPLAY_PREFS_STORAGE_KEY) {
        setPrefs(loadDisplayPrefs());
      }
    };
    window.addEventListener(DISPLAY_PREFS_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(DISPLAY_PREFS_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<DisplayPreferences>) => {
    const next = saveDisplayPrefs({ ...loadDisplayPrefs(), ...patch });
    setPrefs(next);
  }, []);

  const setTextScale = useCallback(
    (textScale: TextScale) => updatePrefs({ textScale }),
    [updatePrefs]
  );

  const toggleNextTextScale = useCallback(() => {
    const current = loadDisplayPrefs();
    const next = saveDisplayPrefs({ ...current, textScale: cycleTextScale(current.textScale) });
    setPrefs(next);
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(saveDisplayPrefs(DEFAULT_DISPLAY_PREFS));
  }, []);

  return {
    prefs,
    updatePrefs,
    setTextScale,
    toggleNextTextScale,
    resetPrefs,
  };
}
