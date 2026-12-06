import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  SEASONAL_CHANGE_EVENT,
  getSeasonForMonth,
  readSeasonalPreferences,
  resolveActiveSeason,
  writeSeasonalPreferences,
  type SeasonalPreferences,
  type SeasonId,
  type SeasonIntensity,
  type SeasonMode,
} from '../utils/seasonalTheme';

export interface UseSeasonalThemeResult {
  prefs: SeasonalPreferences;
  autoSeason: SeasonId;
  activeSeason: SeasonId | null;
  reducedMotion: boolean;
  setMode: (mode: SeasonMode) => void;
  setIntensity: (intensity: SeasonIntensity) => void;
  togglePaused: () => void;
  togglePointerMagic: () => void;
}

const getReducedMotionPreference = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useSeasonalTheme(): UseSeasonalThemeResult {
  const [prefs, setPrefs] = useState<SeasonalPreferences>(() => readSeasonalPreferences());

  const [reducedMotion, setReducedMotion] = useState<boolean>(getReducedMotionPreference);

  useEffect(() => {
    const syncPrefs = () => {
      setPrefs(readSeasonalPreferences());
    };
    const handleCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent<SeasonalPreferences | undefined>).detail;
      if (detail) setPrefs(detail);
      else syncPrefs();
    };

    window.addEventListener(SEASONAL_CHANGE_EVENT, handleCustomEvent);
    window.addEventListener('storage', syncPrefs);

    let mql: MediaQueryList | null = null;
    const handleMotionChange = () => {
      setReducedMotion(getReducedMotionPreference());
    };
    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleMotionChange);
      }
    }

    return () => {
      window.removeEventListener(SEASONAL_CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener('storage', syncPrefs);
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleMotionChange);
      }
    };
  }, []);

  const autoSeason = useMemo(() => getSeasonForMonth(new Date().getMonth() + 1), []);
  const activeSeason = useMemo(() => resolveActiveSeason(prefs.mode), [prefs.mode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeSeason) {
      document.documentElement.setAttribute('data-season', activeSeason);
    } else {
      document.documentElement.removeAttribute('data-season');
    }
  }, [activeSeason]);

  const setMode = useCallback((mode: SeasonMode) => {
    const next = writeSeasonalPreferences({ mode, paused: false });
    setPrefs(next);
  }, []);

  const setIntensity = useCallback((intensity: SeasonIntensity) => {
    const next = writeSeasonalPreferences({ intensity });
    setPrefs(next);
  }, []);

  const togglePaused = useCallback(() => {
    const current = readSeasonalPreferences();
    const next = writeSeasonalPreferences({ paused: !current.paused });
    setPrefs(next);
  }, []);

  const togglePointerMagic = useCallback(() => {
    const current = readSeasonalPreferences();
    const next = writeSeasonalPreferences({ pointerMagic: !current.pointerMagic });
    setPrefs(next);
  }, []);

  return {
    prefs,
    autoSeason,
    activeSeason,
    reducedMotion,
    setMode,
    setIntensity,
    togglePaused,
    togglePointerMagic,
  };
}
