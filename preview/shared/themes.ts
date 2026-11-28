export type PreviewId =
  | 'preview1'
  | 'preview2'
  | 'preview3'
  | 'preview4'
  | 'preview5'
  | 'preview6'
  | 'preview7'
  | 'preview8'
  | 'preview9'
  | 'preview10';

export type ThreeSceneKind =
  | 'wireframe-sculpture'
  | 'spatial-particles'
  | 'holo-prism'
  | 'wireframe-terrain'
  | 'velvet-gold-wave'
  | 'bioluminescent-caustics'
  | 'crt-vector-grid'
  | 'nordic-clay-spheres'
  | 'bauhaus-primitives'
  | 'iridescent-torus-knot';

export type MotionPresetKind =
  | 'brutalist-snap'
  | 'spatial-parallax'
  | 'arcade-beat'
  | 'mechanical-detent'
  | 'silk-curtain'
  | 'ocean-sine'
  | 'crt-scan'
  | 'nordic-spring'
  | 'bauhaus-lock'
  | 'pearl-elastic';

export type AuthTransitionKind =
  | 'page-turn'
  | 'depth-zoom'
  | 'cartridge-swap'
  | 'aperture-slide'
  | 'curtain-crossfade'
  | 'liquid-morph'
  | 'terminal-boot'
  | 'card-flip'
  | 'geometric-split'
  | 'prism-refract';

export interface PreviewThemeMeta {
  id: PreviewId;
  number: number;
  name: string;
  tagline: string;
  mode: 'light' | 'dark';
  layoutKind:
    | 'editorial-rail'
    | 'spatial-dock'
    | 'arcade-deck'
    | 'swiss-grid'
    | 'atelier-split'
    | 'fluid-wave'
    | 'terminal-hud'
    | 'nordic-bento'
    | 'bauhaus-blocks'
    | 'pearl-island';
  threeScene: ThreeSceneKind;
  motionPreset: MotionPresetKind;
  authTransition: AuthTransitionKind;
  fontsUrl: string;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  accent: string;
  accentSecondary: string;
  bgPrimary: string;
  bgSurface: string;
  textPrimary: string;
}

export const PREVIEW_THEMES: Record<PreviewId, PreviewThemeMeta> = {
  preview1: {
    id: 'preview1',
    number: 1,
    name: 'Editorial Neo-Brutalist Print',
    tagline: 'Tạp chí nghệ thuật đương đại · Mực đen trên giấy ngà',
    mode: 'light',
    layoutKind: 'editorial-rail',
    threeScene: 'wireframe-sculpture',
    motionPreset: 'brutalist-snap',
    authTransition: 'page-turn',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Space+Grotesk:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap',
    fontDisplay: '"Instrument Serif", Georgia, serif',
    fontBody: '"Space Grotesk", system-ui, sans-serif',
    fontMono: '"Space Mono", monospace',
    accent: '#E63946',
    accentSecondary: '#111111',
    bgPrimary: '#F5F2EB',
    bgSurface: '#FFFDF8',
    textPrimary: '#111111',
  },
  preview2: {
    id: 'preview2',
    number: 2,
    name: 'Obsidian Spatial Glass',
    tagline: 'Studio không gian đa lớp · Kính mờ & ánh sáng lạnh',
    mode: 'dark',
    layoutKind: 'spatial-dock',
    threeScene: 'spatial-particles',
    motionPreset: 'spatial-parallax',
    authTransition: 'depth-zoom',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap',
    fontDisplay: '"Plus Jakarta Sans", system-ui, sans-serif',
    fontBody: '"Plus Jakarta Sans", system-ui, sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    accent: '#7DD3FC',
    accentSecondary: '#A78BFA',
    bgPrimary: '#090B10',
    bgSurface: 'rgba(20, 24, 36, 0.68)',
    textPrimary: '#F1F5F9',
  },
  preview3: {
    id: 'preview3',
    number: 3,
    name: 'Tokyo Y2K Rhythm Arcade',
    tagline: 'Sàn diễn nhịp điệu Tokyo · Module vát góc & Cobalt Lime',
    mode: 'light',
    layoutKind: 'arcade-deck',
    threeScene: 'holo-prism',
    motionPreset: 'arcade-beat',
    authTransition: 'cartridge-swap',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=JetBrains+Mono:wght@400;600;700&family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap',
    fontDisplay: '"Syne", "Be Vietnam Pro", sans-serif',
    fontBody: '"Be Vietnam Pro", system-ui, sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    accent: '#2563EB',
    accentSecondary: '#84CC16',
    bgPrimary: '#EEF2F6',
    bgSurface: '#FFFFFF',
    textPrimary: '#0F172A',
  },
  preview4: {
    id: 'preview4',
    number: 4,
    name: 'Swiss Precision Hardware',
    tagline: 'Thiết bị kỹ thuật Thụy Sĩ · Lưới 1px & Cam tín hiệu',
    mode: 'light',
    layoutKind: 'swiss-grid',
    threeScene: 'wireframe-terrain',
    motionPreset: 'mechanical-detent',
    authTransition: 'aperture-slide',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap',
    fontDisplay: '"Inter", system-ui, sans-serif',
    fontBody: '"Inter", system-ui, sans-serif',
    fontMono: '"IBM Plex Mono", monospace',
    accent: '#FF4F00',
    accentSecondary: '#1C1C1C',
    bgPrimary: '#ECECE9',
    bgSurface: '#F7F7F5',
    textPrimary: '#1C1C1C',
  },
  preview5: {
    id: 'preview5',
    number: 5,
    name: 'Velvet Atelier',
    tagline: 'Nhà mốt thời trang cao cấp · Espresso & Vàng Champagne',
    mode: 'dark',
    layoutKind: 'atelier-split',
    threeScene: 'velvet-gold-wave',
    motionPreset: 'silk-curtain',
    authTransition: 'curtain-crossfade',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Manrope:wght@400;500;600;700&display=swap',
    fontDisplay: '"Cormorant Garamond", Georgia, serif',
    fontBody: '"Manrope", system-ui, sans-serif',
    fontMono: '"Manrope", monospace',
    accent: '#D4AF37',
    accentSecondary: '#E7D4B5',
    bgPrimary: '#14100E',
    bgSurface: '#1D1714',
    textPrimary: '#FAF6F0',
  },
  preview6: {
    id: 'preview6',
    number: 6,
    name: 'Bioluminescent Deep Sea',
    tagline: 'Đại dương phát quang · Dòng chảy hữu cơ & Bạc hà',
    mode: 'dark',
    layoutKind: 'fluid-wave',
    threeScene: 'bioluminescent-caustics',
    motionPreset: 'ocean-sine',
    authTransition: 'liquid-morph',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=DM+Sans:wght@400;500;700&display=swap',
    fontDisplay: '"Outfit", system-ui, sans-serif',
    fontBody: '"DM Sans", system-ui, sans-serif',
    fontMono: '"Outfit", monospace',
    accent: '#2DD4BF',
    accentSecondary: '#FB7185',
    bgPrimary: '#041418',
    bgSurface: '#082026',
    textPrimary: '#E6FFFA',
  },
  preview7: {
    id: 'preview7',
    number: 7,
    name: 'Retro-Futuristic CRT Terminal',
    tagline: 'Trạm chỉ huy Phosphor · Scanline & Hổ phách',
    mode: 'dark',
    layoutKind: 'terminal-hud',
    threeScene: 'crt-vector-grid',
    motionPreset: 'crt-scan',
    authTransition: 'terminal-boot',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Space+Mono:wght@400;700&display=swap',
    fontDisplay: '"Chakra Petch", monospace',
    fontBody: '"Space Mono", monospace',
    fontMono: '"Space Mono", monospace',
    accent: '#FFB000',
    accentSecondary: '#33FF66',
    bgPrimary: '#0A0E0C',
    bgSurface: '#101713',
    textPrimary: '#E8F5E9',
  },
  preview8: {
    id: 'preview8',
    number: 8,
    name: 'Nordic Daylight Clay',
    tagline: 'Bắc Âu ban ngày · Đất nung, Xô thơm & Khoảng thở',
    mode: 'light',
    layoutKind: 'nordic-bento',
    threeScene: 'nordic-clay-spheres',
    motionPreset: 'nordic-spring',
    authTransition: 'card-flip',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
    fontDisplay: '"DM Serif Display", Georgia, serif',
    fontBody: '"Plus Jakarta Sans", system-ui, sans-serif',
    fontMono: '"Plus Jakarta Sans", monospace',
    accent: '#C86D51',
    accentSecondary: '#5F7A61',
    bgPrimary: '#F7F5F0',
    bgSurface: '#FFFFFF',
    textPrimary: '#23201C',
  },
  preview9: {
    id: 'preview9',
    number: 9,
    name: 'Kinetic Bauhaus Constructivism',
    tagline: 'Hình học kiến tạo · Color-Block Đỏ, Lam, Vàng',
    mode: 'light',
    layoutKind: 'bauhaus-blocks',
    threeScene: 'bauhaus-primitives',
    motionPreset: 'bauhaus-lock',
    authTransition: 'geometric-split',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Work+Sans:wght@400;500;600;700&display=swap',
    fontDisplay: '"Archivo Black", sans-serif',
    fontBody: '"Work Sans", system-ui, sans-serif',
    fontMono: '"Work Sans", monospace',
    accent: '#D62828',
    accentSecondary: '#003049',
    bgPrimary: '#F4F1EA',
    bgSurface: '#FFFFFF',
    textPrimary: '#141414',
  },
  preview10: {
    id: 'preview10',
    number: 10,
    name: 'Iridescent Pearl Future-Pop',
    tagline: 'Ngọc trai ánh sắc · Đảo nổi thanh lịch & Khúc xạ',
    mode: 'light',
    layoutKind: 'pearl-island',
    threeScene: 'iridescent-torus-knot',
    motionPreset: 'pearl-elastic',
    authTransition: 'prism-refract',
    fontsUrl: 'https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Nunito+Sans:wght@400;600;700&display=swap',
    fontDisplay: '"Sora", system-ui, sans-serif',
    fontBody: '"Nunito Sans", system-ui, sans-serif',
    fontMono: '"Sora", monospace',
    accent: '#6366F1',
    accentSecondary: '#EC4899',
    bgPrimary: '#F8FAFC',
    bgSurface: '#FFFFFF',
    textPrimary: '#0F172A',
  },
};

export const PREVIEW_LIST = Object.values(PREVIEW_THEMES);

export function isPreviewId(value: string): value is PreviewId {
  return value in PREVIEW_THEMES;
}
