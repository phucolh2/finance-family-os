export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonMode = 'auto' | SeasonId | 'off';
export type SeasonIntensity = 'subtle' | 'lively';

export interface SeasonalPreferences {
  mode: SeasonMode;
  intensity: SeasonIntensity;
  paused: boolean;
}

export interface SeasonMeta {
  id: SeasonId;
  name: string;
  shortLabel: string;
  emoji: string;
  effectTitle: string;
  monthsLabel: string;
  description: string;
  particlePalette: readonly string[];
  buttonClassName: string;
  badgeClassName: string;
}

export const SEASONAL_STORAGE_KEY = 'family_os_seasonal_prefs';
export const SEASONAL_CHANGE_EVENT = 'family-os:season-change';

export const DEFAULT_SEASONAL_PREFS: SeasonalPreferences = {
  mode: 'auto',
  intensity: 'subtle',
  paused: false,
};

export const SEASON_METADATA: Record<SeasonId, SeasonMeta> = {
  spring: {
    id: 'spring',
    name: 'Mùa Xuân',
    shortLabel: 'Xuân',
    emoji: '🌸',
    effectTitle: 'Hoa Đào & Mai Tết',
    monthsLabel: 'T1 – T3',
    description: 'Cánh hoa đào hồng phớt và hoa mai vàng may mắn xoay nhẹ trong làn gió xuân.',
    particlePalette: ['#fb7185', '#fda4af', '#f472b6', '#fbbf24'],
    buttonClassName: 'bg-rose-50/95 hover:bg-rose-100/90 border-rose-200/85 text-rose-900',
    badgeClassName: 'bg-rose-100/90 text-rose-800 border-rose-200',
  },
  summer: {
    id: 'summer',
    name: 'Mùa Hè',
    shortLabel: 'Hè',
    emoji: '✨',
    effectTitle: 'Đom Đóm & Nắng Mai',
    monthsLabel: 'T4 – T6',
    description: 'Ánh nắng vàng ấm và đom đóm ngọc lam bay bổng dịu dàng theo phong cách 2027.',
    particlePalette: ['#f59e0b', '#fbbf24', '#2dd4bf', '#38bdf8'],
    buttonClassName: 'bg-amber-50/95 hover:bg-amber-100/90 border-amber-200/85 text-amber-900',
    badgeClassName: 'bg-amber-100/90 text-amber-800 border-amber-200',
  },
  autumn: {
    id: 'autumn',
    name: 'Mùa Thu',
    shortLabel: 'Thu',
    emoji: '🍂',
    effectTitle: 'Lá Vàng Mùa Thu',
    monthsLabel: 'T7 – T9',
    description: 'Lá thu hổ phách và phong đỏ chao liệng êm ái, mang lại cảm giác an nhiên ấm áp.',
    particlePalette: ['#d97706', '#ea580c', '#f59e0b', '#e11d48'],
    buttonClassName: 'bg-orange-50/95 hover:bg-orange-100/90 border-orange-200/85 text-orange-900',
    badgeClassName: 'bg-orange-100/90 text-orange-800 border-orange-200',
  },
  winter: {
    id: 'winter',
    name: 'Mùa Đông',
    shortLabel: 'Đông',
    emoji: '❄️',
    effectTitle: 'Tuyết Rơi An Lành',
    monthsLabel: 'T10 – T12',
    description: 'Bông tuyết xanh băng mịn rơi khẽ trên nền sáng ấm áp, giữ nguyên độ rõ nét cho số liệu.',
    particlePalette: ['#60a5fa', '#7dd3fc', '#93c5fd', '#38bdf8'],
    buttonClassName: 'bg-sky-50/95 hover:bg-sky-100/90 border-sky-200/85 text-sky-900',
    badgeClassName: 'bg-sky-100/90 text-sky-800 border-sky-200',
  },
};

export const SEASON_ORDER: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

/**
 * Resolves calendar month (1..12) to the matching seasonal theme.
 */
export function getSeasonForMonth(month: number): SeasonId {
  if (month >= 1 && month <= 3) return 'spring';
  if (month >= 4 && month <= 6) return 'summer';
  if (month >= 7 && month <= 9) return 'autumn';
  return 'winter';
}

/**
 * Resolves user's selected mode (`auto`, specific season, or `off`) into the active `SeasonId` or `null`.
 */
export function resolveActiveSeason(
  mode: SeasonMode,
  referenceDate: Date = new Date()
): SeasonId | null {
  if (mode === 'off') return null;
  if (mode === 'auto') {
    return getSeasonForMonth(referenceDate.getMonth() + 1);
  }
  return mode;
}

const VALID_MODES = new Set<SeasonMode>(['auto', 'spring', 'summer', 'autumn', 'winter', 'off']);
const VALID_INTENSITIES = new Set<SeasonIntensity>(['subtle', 'lively']);

export function readSeasonalPreferences(): SeasonalPreferences {
  if (typeof window === 'undefined') return DEFAULT_SEASONAL_PREFS;
  try {
    const raw = window.localStorage.getItem(SEASONAL_STORAGE_KEY);
    if (!raw) return DEFAULT_SEASONAL_PREFS;
    const parsed = JSON.parse(raw) as Partial<SeasonalPreferences>;
    return {
      mode: parsed.mode && VALID_MODES.has(parsed.mode) ? parsed.mode : DEFAULT_SEASONAL_PREFS.mode,
      intensity:
        parsed.intensity && VALID_INTENSITIES.has(parsed.intensity)
          ? parsed.intensity
          : DEFAULT_SEASONAL_PREFS.intensity,
      paused: Boolean(parsed.paused),
    };
  } catch {
    return DEFAULT_SEASONAL_PREFS;
  }
}

export function writeSeasonalPreferences(
  patch: Partial<SeasonalPreferences>
): SeasonalPreferences {
  const current = readSeasonalPreferences();
  const next: SeasonalPreferences = {
    mode: patch.mode && VALID_MODES.has(patch.mode) ? patch.mode : current.mode,
    intensity:
      patch.intensity && VALID_INTENSITIES.has(patch.intensity)
        ? patch.intensity
        : current.intensity,
    paused: typeof patch.paused === 'boolean' ? patch.paused : current.paused,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SEASONAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / restricted browsing errors
    }
    window.dispatchEvent(new CustomEvent(SEASONAL_CHANGE_EVENT, { detail: next }));
  }
  return next;
}
