import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_SEASONAL_PREFS,
  SEASONAL_STORAGE_KEY,
  getSeasonForMonth,
  getSeasonalHolidayMoment,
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
    expect(resolveActiveSeason('auto', new Date(2026, 11, 6))).toBe('winter');
    expect(resolveActiveSeason('auto', new Date(2026, 1, 14))).toBe('spring');
    expect(resolveActiveSeason('autumn', new Date(2026, 11, 6))).toBe('autumn');
    expect(resolveActiveSeason('off', new Date(2026, 11, 6))).toBeNull();
  });

  it('computes meaningful seasonal family milestone captions', () => {
    expect(getSeasonalHolidayMoment('winter', new Date(2026, 11, 6))).toContain('19 ngày tới Giáng Sinh');
    expect(getSeasonalHolidayMoment('winter', new Date(2026, 11, 25))).toContain('Giáng Sinh An Lành');
    expect(getSeasonalHolidayMoment('spring', new Date(2026, 2, 8))).toContain('8/3');
    expect(getSeasonalHolidayMoment('summer', new Date(2026, 5, 28))).toContain('Ngày Gia Đình Việt Nam');
  });

  it('persists valid preferences safely including festive tier and pointerMagic', () => {
    expect(DEFAULT_SEASONAL_PREFS.mode).toBe('off');
    expect(readSeasonalPreferences()).toEqual(DEFAULT_SEASONAL_PREFS);

    writeSeasonalPreferences({
      mode: 'spring',
      intensity: 'festive',
      paused: true,
      pointerMagic: false,
    });
    expect(readSeasonalPreferences()).toEqual({
      mode: 'spring',
      intensity: 'festive',
      paused: true,
      pointerMagic: false,
    });

    window.localStorage.setItem(SEASONAL_STORAGE_KEY, '{invalid-json');
    expect(readSeasonalPreferences()).toEqual(DEFAULT_SEASONAL_PREFS);
  });
});
