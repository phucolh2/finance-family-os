import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_SEASONAL_PREFS,
  SEASONAL_STORAGE_KEY,
  getSeasonForMonth,
  readSeasonalPreferences,
  resolveActiveSeason,
  writeSeasonalPreferences,
} from './seasonalTheme';

describe('seasonalTheme utilities', () => {
  beforeEach(() => {
    window.localStorage.removeItem(SEASONAL_STORAGE_KEY);
  });

  it('maps calendar months 1..12 to the 4 seasons', () => {
    expect(getSeasonForMonth(1)).toBe('spring');
    expect(getSeasonForMonth(3)).toBe('spring');
    expect(getSeasonForMonth(4)).toBe('summer');
    expect(getSeasonForMonth(6)).toBe('summer');
    expect(getSeasonForMonth(7)).toBe('autumn');
    expect(getSeasonForMonth(9)).toBe('autumn');
    expect(getSeasonForMonth(10)).toBe('winter');
    expect(getSeasonForMonth(12)).toBe('winter');
  });

  it('resolves auto mode using reference date and handles explicit / off modes', () => {
    expect(resolveActiveSeason('auto', new Date(2026, 11, 5))).toBe('winter');
    expect(resolveActiveSeason('auto', new Date(2026, 1, 14))).toBe('spring');
    expect(resolveActiveSeason('autumn', new Date(2026, 11, 5))).toBe('autumn');
    expect(resolveActiveSeason('off', new Date(2026, 11, 5))).toBeNull();
  });

  it('persists valid preferences safely and ignores corrupt storage', () => {
    expect(readSeasonalPreferences()).toEqual(DEFAULT_SEASONAL_PREFS);

    writeSeasonalPreferences({ mode: 'spring', intensity: 'lively', paused: true });
    expect(readSeasonalPreferences()).toEqual({
      mode: 'spring',
      intensity: 'lively',
      paused: true,
    });

    window.localStorage.setItem(SEASONAL_STORAGE_KEY, '{invalid-json');
    expect(readSeasonalPreferences()).toEqual(DEFAULT_SEASONAL_PREFS);
  });
});
