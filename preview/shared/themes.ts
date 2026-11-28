export type PreviewId = 'preview10';

export type ThreeSceneKind = 'iridescent-pearl-cosmos';

export type MotionPresetKind = 'pearl-elastic';

export type AuthTransitionKind = 'prism-refract';

export interface PreviewThemeMeta {
  id: PreviewId;
  number: number;
  name: string;
  tagline: string;
  mode: 'light' | 'dark';
  layoutKind: 'pearl-island';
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
  preview10: {
    id: 'preview10',
    number: 10,
    name: 'Iridescent Pearl 3D Studio',
    tagline: 'Ngọc trai ánh sắc 3D · Đẳng cấp tương lai & Trải rộng toàn màn hình',
    mode: 'light',
    layoutKind: 'pearl-island',
    threeScene: 'iridescent-pearl-cosmos',
    motionPreset: 'pearl-elastic',
    authTransition: 'prism-refract',
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Nunito+Sans:wght@400;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap',
    fontDisplay: '"Sora", system-ui, sans-serif',
    fontBody: '"Nunito Sans", system-ui, sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    accent: '#6366F1',
    accentSecondary: '#EC4899',
    bgPrimary: '#F4F7FC',
    bgSurface: 'rgba(255, 255, 255, 0.86)',
    textPrimary: '#0F172A',
  },
};

export const PREVIEW_LIST = Object.values(PREVIEW_THEMES);

export function isPreviewId(value: string): value is PreviewId {
  return value === 'preview10';
}
