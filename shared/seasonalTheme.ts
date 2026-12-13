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
  intensity: SeasonalEffectIntensity;
  showTopGarland: boolean;
  showCardCaps: boolean;
  musicByTheme: Partial<Record<SeasonalThemeId, string>>;
  updatedAt?: string;
}

export interface SeasonalUserPrefs {
  effectsEnabled?: boolean;
  decorationsEnabled?: boolean;
  musicEnabled?: boolean;
  musicVolume?: number;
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
    tagline: 'Tuyết rơi · Dải tuyết trắng · Đèn Noel',
    description: 'Hiệu ứng tuyết rơi lấp lánh 60fps, dải tuyết trắng đọng trên khung & nút bấm (phong cách Antigravity), dây đèn Noel & mũ ông già Noel.',
    accentHex: '#38bdf8',
    secondaryHex: '#ef4444',
    previewGradient: 'linear-gradient(135deg, #0b192c 0%, #163a5f 55%, #b91c1c 100%)',
    effectLabel: 'Tuyết rơi mùa đông',
    musicHint: 'Nhạc Giáng Sinh (Jingle Bells / Silent Night)',
  },
  {
    id: 'tet',
    name: 'Tết Nguyên Đán & Năm Mới',
    shortLabel: 'Tết',
    tagline: 'Hoa mai đào · Pháo hoa · Đèn lồng đỏ',
    description: 'Cánh hoa mai vàng & hoa đào hồng bay nhẹ kèm pháo hoa rực rỡ, viền vàng son lễ hội và đèn lồng đỏ chúc mừng năm mới.',
    accentHex: '#f59e0b',
    secondaryHex: '#dc2626',
    previewGradient: 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 55%, #f59e0b 100%)',
    effectLabel: 'Hoa mai đào & Pháo hoa',
    musicHint: 'Nhạc Xuân / Tết rộn ràng',
  },
  {
    id: 'spring',
    name: 'Mùa Xuân Hoa Anh Đào',
    shortLabel: 'Mùa Xuân',
    tagline: 'Cánh hoa Sakura · Nắng xuân dịu nhẹ',
    description: 'Cánh hoa anh đào hồng phấn bay theo làn gió xuân, viền cánh hoa mềm mại trên khung thẻ và cành hoa xuân góc màn hình.',
    accentHex: '#f472b6',
    secondaryHex: '#fbcfe8',
    previewGradient: 'linear-gradient(135deg, #4c1d3d 0%, #be185d 55%, #fbcfe8 100%)',
    effectLabel: 'Hoa anh đào bay',
    musicHint: 'Nhạc Acoustic mùa xuân nhẹ nhàng',
  },
  {
    id: 'summer',
    name: 'Mùa Hè Summer Vibes',
    shortLabel: 'Mùa Hè',
    tagline: 'Nắng biển lấp lánh · Sóng xanh ngọc',
    description: 'Hiệu ứng nắng bokeh & bong bóng biển xanh ngọc bay nhẹ, viền sóng biển rực rỡ và ánh nắng mùa hè tươi mát.',
    accentHex: '#06b6d4',
    secondaryHex: '#facc15',
    previewGradient: 'linear-gradient(135deg, #0c4a6e 0%, #06b6d4 58%, #facc15 100%)',
    effectLabel: 'Bong bóng & Nắng hè',
    musicHint: 'Nhạc Tropical / Chill mùa hè',
  },
  {
    id: 'valentine',
    name: 'Valentine Tình Yêu',
    shortLabel: 'Valentine',
    tagline: 'Trái tim bay · Ánh kim lãng mạn',
    description: 'Trái tim pha lê hồng đỏ & ánh kim lấp lánh bay bổng, viền hồng phấn ngọt ngào dành cho mùa lễ tình nhân.',
    accentHex: '#ec4899',
    secondaryHex: '#fb7185',
    previewGradient: 'linear-gradient(135deg, #500724 0%, #be185d 55%, #fb7185 100%)',
    effectLabel: 'Trái tim & Ánh kim',
    musicHint: 'Nhạc Piano / Lo-fi lãng mạn',
  },
  {
    id: 'autumn',
    name: 'Mùa Thu & Trung Thu',
    shortLabel: 'Mùa Thu',
    tagline: 'Lá phong rơi · Đom đóm · Trăng rằm',
    description: 'Lá phong vàng cam rơi xoay nhẹ cùng đom đóm ấm áp, viền vàng thu dịu mắt và đèn lồng Trung Thu.',
    accentHex: '#ea580c',
    secondaryHex: '#fbbf24',
    previewGradient: 'linear-gradient(135deg, #431407 0%, #c2410c 55%, #fbbf24 100%)',
    effectLabel: 'Lá phong & Đom đóm',
    musicHint: 'Nhạc Thu dịu êm / Trung Thu',
  },
];

export const DEFAULT_SEASONAL_THEME_CONFIG: SeasonalThemeConfig = {
  activeTheme: 'christmas',
  effectsEnabledByDefault: true,
  decorationsEnabledByDefault: true,
  musicEnabledByDefault: false,
  intensity: 'medium',
  showTopGarland: true,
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
    intensity,
    showTopGarland:
      typeof obj.showTopGarland === 'boolean'
        ? obj.showTopGarland
        : DEFAULT_SEASONAL_THEME_CONFIG.showTopGarland,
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
