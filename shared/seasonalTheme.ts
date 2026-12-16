export type SeasonalThemeId =
  | 'none'
  | 'christmas'
  | 'tet'
  | 'spring'
  | 'summer'
  | 'valentine'
  | 'autumn';

export type SeasonalEffectIntensity = 'light' | 'medium' | 'festive';

export interface SeasonalThemeConfig {
  activeTheme: SeasonalThemeId;
  effectsEnabledByDefault: boolean;
  decorationsEnabledByDefault: boolean;
  musicEnabledByDefault: boolean;
  /** Default background music volume (0.05 - 1.0) synced from Admin */
  musicVolume: number;
  intensity: SeasonalEffectIntensity;
  /** Fall / float speed multiplier (0.4 = very slow, 1.0 = normal, 2.0 = brisk) */
  speed: number;
  showCardCaps: boolean;
  musicByTheme: Partial<Record<SeasonalThemeId, string>>;
  updatedAt?: string;
}

export interface SeasonalUserPrefs {
  effectsEnabled?: boolean;
  decorationsEnabled?: boolean;
  musicEnabled?: boolean;
  musicVolume?: number;
  /** Optional user override for effect speed (0.4 - 2.0) */
  speed?: number;
  /** Tracks which Admin config.updatedAt these user overrides belonged to */
  configVersion?: string;
}

export interface SeasonalThemeMeta {
  id: SeasonalThemeId;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accentHex: string;
  secondaryHex: string;
  previewGradient: string;
  effectLabel: string;
  musicHint: string;
}

export const SEASONAL_THEME_EVENT = 'auditionai:seasonal-theme-updated';
export const SEASONAL_USER_PREFS_EVENT = 'auditionai:seasonal-user-prefs-updated';
export const SEASONAL_CONFIG_CACHE_KEY = 'auditionai:seasonal-theme-config-v1';
export const SEASONAL_USER_PREFS_KEY = 'auditionai:seasonal-user-prefs-v1';

export const SEASONAL_THEMES: SeasonalThemeMeta[] = [
  {
    id: 'none',
    name: 'Mặc định (Gốc)',
    shortLabel: 'Mặc định',
    tagline: 'Giao diện tiêu chuẩn',
    description: 'Tắt toàn bộ hiệu ứng lễ hội, giữ giao diện Audition AI nguyên bản.',
    accentHex: '#0ea5ad',
    secondaryHex: '#22d3ee',
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0ea5ad 100%)',
    effectLabel: 'Không hiệu ứng',
    musicHint: 'Không phát nhạc nền',
  },
  {
    id: 'christmas',
    name: 'Giáng Sinh & Mùa Đông',
    shortLabel: 'Noel',
    tagline: 'Tuyết rơi 3D · Dải tuyết bo góc · Ông già Noel & Mũ Noel',
    description: 'Tuyết rơi đa lớp sắc nét cả trên nền sáng & tối, dải tuyết 3D ôm sát viền bo góc khung, Ông già Noel & Tuần lộc trên thẻ lớn, Mũ Noel 3D trên nút bấm.',
    accentHex: '#0ea5e9',
    secondaryHex: '#ef4444',
    previewGradient: 'linear-gradient(135deg, #0c2340 0%, #0284c7 55%, #dc2626 100%)',
    effectLabel: 'Tuyết rơi mùa đông',
    musicHint: 'Nhạc Giáng Sinh (Jingle Bells / Silent Night)',
  },
  {
    id: 'tet',
    name: 'Tết Nguyên Đán & Năm Mới',
    shortLabel: 'Tết',
    tagline: 'Hoa mai đào 3D · Pháo hoa · Lồng đèn & Bao lì xì',
    description: 'Hoa mai vàng & hoa đào hồng 5 cánh kết hợp pháo hoa bung sáng, viền vàng son 3D, Đèn lồng đỏ trên thẻ lớn và Bao lì xì 3D trên nút bấm.',
    accentHex: '#f59e0b',
    secondaryHex: '#dc2626',
    previewGradient: 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #f59e0b 100%)',
    effectLabel: 'Hoa mai đào & Pháo hoa',
    musicHint: 'Nhạc Xuân / Tết rộn ràng',
  },
  {
    id: 'spring',
    name: 'Mùa Xuân Hoa Anh Đào',
    shortLabel: 'Mùa Xuân',
    tagline: 'Hoa Sakura 3D · Bướm xuân · Viền cánh hoa hồng',
    description: 'Cánh hoa anh đào 3D bay theo gió xuân, bướm xuân hồng tím đậu trên khung lớn và bông Sakura 3D trên các nút bấm chính.',
    accentHex: '#ec4899',
    secondaryHex: '#fbcfe8',
    previewGradient: 'linear-gradient(135deg, #831843 0%, #ec4899 58%, #fbcfe8 100%)',
    effectLabel: 'Hoa anh đào bay',
    musicHint: 'Nhạc Acoustic mùa xuân nhẹ nhàng',
  },
  {
    id: 'summer',
    name: 'Mùa Hè Summer Vibes',
    shortLabel: 'Mùa Hè',
    tagline: 'Bong bóng biển 3D · Mặt trời kính mát · Sóng ngọc',
    description: 'Bong bóng biển lấp lánh & ánh nắng hè, viền sóng biển xanh ngọc 3D, Mặt trời đeo kính mát trên thẻ lớn và icon nắng vàng trên nút bấm.',
    accentHex: '#06b6d4',
    secondaryHex: '#facc15',
    previewGradient: 'linear-gradient(135deg, #0369a1 0%, #06b6d4 56%, #facc15 100%)',
    effectLabel: 'Bong bóng & Nắng hè',
    musicHint: 'Nhạc Tropical / Chill mùa hè',
  },
  {
    id: 'valentine',
    name: 'Valentine Tình Yêu',
    shortLabel: 'Valentine',
    tagline: 'Trái tim pha lê 3D · Thư tình · Ánh kim lãng mạn',
    description: 'Trái tim pha lê 3D hồng đỏ & ánh kim bay bổng, viền hồng ngọc trên khung, phong thư tình trên thẻ lớn và trái tim 3D trên nút bấm.',
    accentHex: '#e11d48',
    secondaryHex: '#f472b6',
    previewGradient: 'linear-gradient(135deg, #881337 0%, #e11d48 56%, #f9a8d4 100%)',
    effectLabel: 'Trái tim 3D & Ánh kim',
    musicHint: 'Nhạc Piano / Lo-fi lãng mạn',
  },
  {
    id: 'autumn',
    name: 'Mùa Thu & Trung Thu',
    shortLabel: 'Mùa Thu',
    tagline: 'Lá phong 3D · Đom đóm · Trăng rằm & Đèn lồng',
    description: 'Lá phong vàng cam 3D xoay nhẹ cùng đom đóm ấm áp, trăng rằm & đèn lồng Trung Thu trên thẻ lớn và lá phong 3D trên nút bấm.',
    accentHex: '#ea580c',
    secondaryHex: '#fbbf24',
    previewGradient: 'linear-gradient(135deg, #7c2d12 0%, #ea580c 55%, #fbbf24 100%)',
    effectLabel: 'Lá phong & Đom đóm',
    musicHint: 'Nhạc Thu dịu êm / Trung Thu',
  },
];

export const clampSeasonalSpeed = (raw: unknown): number => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 1;
  return Math.max(0.4, Math.min(2.0, Math.round(n * 10) / 10));
};

export const clampSeasonalVolume = (raw: unknown): number => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0.35;
  return Math.max(0.05, Math.min(1.0, Math.round(n * 100) / 100));
};

export const DEFAULT_SEASONAL_THEME_CONFIG: SeasonalThemeConfig = {
  activeTheme: 'christmas',
  effectsEnabledByDefault: true,
  decorationsEnabledByDefault: true,
  musicEnabledByDefault: false,
  musicVolume: 0.35,
  intensity: 'medium',
  speed: 1.0,
  showCardCaps: true,
  musicByTheme: {},
};

const VALID_THEME_IDS = new Set<SeasonalThemeId>(SEASONAL_THEMES.map((t) => t.id));

export const normalizeSeasonalThemeConfig = (raw: unknown): SeasonalThemeConfig => {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SEASONAL_THEME_CONFIG };
  const obj = raw as Record<string, unknown>;
  const rawTheme = String(obj.activeTheme || '').trim() as SeasonalThemeId;
  const activeTheme: SeasonalThemeId = VALID_THEME_IDS.has(rawTheme)
    ? rawTheme
    : DEFAULT_SEASONAL_THEME_CONFIG.activeTheme;

  const rawIntensity = String(obj.intensity || '').trim() as SeasonalEffectIntensity;
  const intensity: SeasonalEffectIntensity =
    rawIntensity === 'light' || rawIntensity === 'medium' || rawIntensity === 'festive'
      ? rawIntensity
      : DEFAULT_SEASONAL_THEME_CONFIG.intensity;

  const musicByTheme: Partial<Record<SeasonalThemeId, string>> = {};
  if (obj.musicByTheme && typeof obj.musicByTheme === 'object') {
    for (const [k, v] of Object.entries(obj.musicByTheme as Record<string, unknown>)) {
      if (VALID_THEME_IDS.has(k as SeasonalThemeId) && typeof v === 'string' && v.trim()) {
        musicByTheme[k as SeasonalThemeId] = v.trim();
      }
    }
  }

  return {
    activeTheme,
    effectsEnabledByDefault:
      typeof obj.effectsEnabledByDefault === 'boolean'
        ? obj.effectsEnabledByDefault
        : DEFAULT_SEASONAL_THEME_CONFIG.effectsEnabledByDefault,
    decorationsEnabledByDefault:
      typeof obj.decorationsEnabledByDefault === 'boolean'
        ? obj.decorationsEnabledByDefault
        : DEFAULT_SEASONAL_THEME_CONFIG.decorationsEnabledByDefault,
    musicEnabledByDefault:
      typeof obj.musicEnabledByDefault === 'boolean'
        ? obj.musicEnabledByDefault
        : DEFAULT_SEASONAL_THEME_CONFIG.musicEnabledByDefault,
    musicVolume: clampSeasonalVolume(obj.musicVolume ?? DEFAULT_SEASONAL_THEME_CONFIG.musicVolume),
    intensity,
    speed: clampSeasonalSpeed(obj.speed ?? DEFAULT_SEASONAL_THEME_CONFIG.speed),
    showCardCaps:
      typeof obj.showCardCaps === 'boolean'
        ? obj.showCardCaps
        : DEFAULT_SEASONAL_THEME_CONFIG.showCardCaps,
    musicByTheme,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };
};

export const getSeasonalThemeMeta = (id: SeasonalThemeId): SeasonalThemeMeta =>
  SEASONAL_THEMES.find((t) => t.id === id) || SEASONAL_THEMES[0];

export const loadCachedSeasonalConfig = (): SeasonalThemeConfig => {
  if (typeof window === 'undefined') return { ...DEFAULT_SEASONAL_THEME_CONFIG };
  try {
    const raw = window.localStorage.getItem(SEASONAL_CONFIG_CACHE_KEY);
    if (!raw) return { ...DEFAULT_SEASONAL_THEME_CONFIG };
    return normalizeSeasonalThemeConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SEASONAL_THEME_CONFIG };
  }
};

export const saveCachedSeasonalConfig = (config: SeasonalThemeConfig) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEASONAL_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
};

export const loadSeasonalUserPrefs = (): SeasonalUserPrefs => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEASONAL_USER_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SeasonalUserPrefs) : {};
  } catch {
    return {};
  }
};

export const saveSeasonalUserPrefs = (prefs: SeasonalUserPrefs) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEASONAL_USER_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(SEASONAL_USER_PREFS_EVENT, { detail: prefs }));
  } catch {
    // ignore
  }
};

export const broadcastSeasonalThemeUpdate = (config: SeasonalThemeConfig) => {
  saveCachedSeasonalConfig(config);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SEASONAL_THEME_EVENT, { detail: config }));
  }
};
