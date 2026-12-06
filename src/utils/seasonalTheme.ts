export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonMode = 'auto' | SeasonId | 'off';
export type SeasonIntensity = 'subtle' | 'lively' | 'festive';

export interface SeasonalPreferences {
  mode: SeasonMode;
  intensity: SeasonIntensity;
  paused: boolean;
  pointerMagic: boolean;
}

export interface SeasonMeta {
  id: SeasonId;
  name: string;
  shortLabel: string;
  emoji: string;
  effectTitle: string;
  festivalName: string;
  monthsLabel: string;
  poeticLine: string;
  description: string;
  particlePalette: readonly string[];
  accentPalette: readonly string[];
  auroraGradient: string;
  buttonClassName: string;
  badgeClassName: string;
  heroSurfaceClass: string;
}

export const SEASONAL_STORAGE_KEY = 'family_os_seasonal_prefs';
export const SEASONAL_CHANGE_EVENT = 'family-os:season-change';
export const SEASONAL_BURST_EVENT = 'family-os:season-burst';

export const DEFAULT_SEASONAL_PREFS: SeasonalPreferences = {
  mode: 'auto',
  intensity: 'lively',
  paused: false,
  pointerMagic: true,
};

export const SEASON_METADATA: Record<SeasonId, SeasonMeta> = {
  spring: {
    id: 'spring',
    name: 'Mùa Xuân',
    shortLabel: 'Xuân',
    emoji: '🌸',
    effectTitle: 'Hoa Đào, Mai Vàng & Lì Xì',
    festivalName: 'Tân Niên Sum Vầy',
    monthsLabel: 'T1 – T3',
    poeticLine: 'Xuân sang gieo mầm thịnh vượng & yêu thương',
    description: 'Cánh hoa đào hồng phớt, hoa mai vàng may mắn và nhũ lộc xuân khẽ bay theo gió.',
    particlePalette: ['#fb7185', '#fda4af', '#f472b6', '#fbbf24'],
    accentPalette: ['#f43f5e', '#f59e0b', '#ec4899'],
    auroraGradient: 'from-rose-200/45 via-amber-100/35 to-emerald-200/35',
    buttonClassName: 'bg-rose-50/95 hover:bg-rose-100/90 border-rose-200/85 text-rose-900',
    badgeClassName: 'bg-rose-100/90 text-rose-800 border-rose-200',
    heroSurfaceClass: 'border-rose-200/75 from-rose-50/85 via-amber-50/65 to-pink-50/75 hover:border-rose-300/85',
  },
  summer: {
    id: 'summer',
    name: 'Mùa Hè',
    shortLabel: 'Hè',
    emoji: '✨',
    effectTitle: 'Đom Đóm & Nắng Cực Quang',
    festivalName: 'Hè Rực Rỡ 2027',
    monthsLabel: 'T4 – T6',
    poeticLine: 'Nắng ấm soi sáng từng mục tiêu gia đình',
    description: 'Đom đóm phát sáng kéo vệt mềm, tinh thể lăng kính và ánh nắng vàng ấm bay bổng.',
    particlePalette: ['#f59e0b', '#fbbf24', '#2dd4bf', '#38bdf8'],
    accentPalette: ['#f59e0b', '#14b8a6', '#0ea5e9'],
    auroraGradient: 'from-amber-200/45 via-teal-200/35 to-sky-200/40',
    buttonClassName: 'bg-amber-50/95 hover:bg-amber-100/90 border-amber-200/85 text-amber-900',
    badgeClassName: 'bg-amber-100/90 text-amber-800 border-amber-200',
    heroSurfaceClass: 'border-amber-200/75 from-amber-50/85 via-teal-50/55 to-sky-50/75 hover:border-amber-300/85',
  },
  autumn: {
    id: 'autumn',
    name: 'Mùa Thu',
    shortLabel: 'Thu',
    emoji: '🍂',
    effectTitle: 'Lá Phong Đỏ & Trăng Thu',
    festivalName: 'Thu Vàng Đoàn Viên',
    monthsLabel: 'T7 – T9',
    poeticLine: 'Thu êm ả gom nhặt bình yên & thành quả',
    description: 'Lá phong đỏ cam, lá ngân hạnh vàng óng và bụi trăng thu chao liệng dịu êm.',
    particlePalette: ['#d97706', '#ea580c', '#f59e0b', '#e11d48'],
    accentPalette: ['#ea580c', '#d97706', '#f43f5e'],
    auroraGradient: 'from-amber-200/45 via-orange-200/35 to-rose-200/35',
    buttonClassName: 'bg-orange-50/95 hover:bg-orange-100/90 border-orange-200/85 text-orange-900',
    badgeClassName: 'bg-orange-100/90 text-orange-800 border-orange-200',
    heroSurfaceClass: 'border-orange-200/75 from-orange-50/85 via-amber-50/65 to-rose-50/70 hover:border-orange-300/85',
  },
  winter: {
    id: 'winter',
    name: 'Mùa Đông',
    shortLabel: 'Đông',
    emoji: '❄️',
    effectTitle: 'Tuyết Pha Lê & Cực Quang',
    festivalName: 'Đông An Lành · Giáng Sinh',
    monthsLabel: 'T10 – T12',
    poeticLine: 'Ngoài trời tuyết khẽ rơi, trong nhà tổ ấm luôn rạng ngời',
    description: 'Tuyết xanh băng mịn đa tầng kết hợp hoa tuyết pha lê 6 cánh, cực quang phương Bắc & tia chạm lấp lánh.',
    particlePalette: ['#60a5fa', '#7dd3fc', '#93c5fd', '#38bdf8'],
    accentPalette: ['#60a5fa', '#818cf8', '#fbbf24'],
    auroraGradient: 'from-sky-200/50 via-indigo-200/38 to-amber-100/40',
    buttonClassName: 'bg-sky-50/95 hover:bg-sky-100/90 border-sky-200/85 text-sky-900',
    badgeClassName: 'bg-sky-100/90 text-sky-800 border-sky-200',
    heroSurfaceClass: 'border-sky-200/75 from-sky-50/80 via-indigo-50/55 to-amber-50/75 hover:border-sky-300/85',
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
 * Computes a warm seasonal milestone highlight line anchored on the current calendar date.
 */
export function getSeasonalHolidayMoment(
  season: SeasonId,
  referenceDate: Date = new Date()
): string {
  const month = referenceDate.getMonth() + 1;
  const day = referenceDate.getDate();

  if (season === 'winter') {
    if (month === 12) {
      if (day < 25) {
        return `🎄 Còn ${String(25 - day)} ngày tới Giáng Sinh An Lành`;
      }
      if (day === 25) {
        return '🎄 Giáng Sinh An Lành & Ấm Áp bên gia đình!';
      }
      return `🎆 Còn ${String(32 - day)} ngày đón Năm Mới ${String(referenceDate.getFullYear() + 1)}`;
    }
    return '❄️ Đông sang dịu mát · Giữ tổ ấm đủ đầy';
  }

  if (season === 'spring') {
    if (month === 1 && day === 1) return '🎆 Chúc mừng Năm Mới an khang & hạnh phúc!';
    if (month === 2 && day <= 14) {
      return day === 14
        ? '💝 Chúc mừng Lễ Tình Nhân ngọt ngào!'
        : `💝 Còn ${String(14 - day)} ngày tới Valentine 14/2`;
    }
    if (month === 3 && day <= 8) {
      return day === 8
        ? '💐 Chúc mừng Ngày Quốc tế Phụ nữ 8/3!'
        : `💐 Còn ${String(8 - day)} ngày tới 8/3 tri ân`;
    }
    return '🌸 Xuân tràn sức sống · Khởi đầu thịnh vượng';
  }

  if (season === 'summer') {
    if (month === 6 && day <= 28) {
      return day === 28
        ? '🏠 Chúc mừng Ngày Gia Đình Việt Nam 28/6!'
        : `🏠 Còn ${String(28 - day)} ngày tới Ngày Gia Đình VN`;
    }
    return '✨ Hè rực rỡ năng lượng & những chuyến đi vui';
  }

  if (month === 9 && day <= 2) {
    return '🇻🇳 Đón kỳ nghỉ Lễ Quốc Khánh 2/9 an vui';
  }
  return '🍂 Thu dịu êm · Trân trọng từng khoảnh khắc sum vầy';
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

/**
 * Dispatches an on-demand seasonal particle celebration burst across the viewport overlay.
 */
export function triggerSeasonalShower(origin?: { x: number; y: number }): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(SEASONAL_BURST_EVENT, {
      detail: origin ? { x: origin.x, y: origin.y } : undefined,
    })
  );
}

const VALID_MODES = new Set<SeasonMode>(['auto', 'spring', 'summer', 'autumn', 'winter', 'off']);
const VALID_INTENSITIES = new Set<SeasonIntensity>(['subtle', 'lively', 'festive']);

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
      pointerMagic:
        typeof parsed.pointerMagic === 'boolean'
          ? parsed.pointerMagic
          : DEFAULT_SEASONAL_PREFS.pointerMagic,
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
    pointerMagic:
      typeof patch.pointerMagic === 'boolean' ? patch.pointerMagic : current.pointerMagic,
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
