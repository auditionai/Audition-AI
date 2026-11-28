export type PreviewId = 'preview10';

export type ThreeSceneKind = 'topographic-horizon';

export type MotionPresetKind = 'monolith-precision';

export type AuthTransitionKind = 'shutter-slide';

export interface PreviewThemeMeta {
  id: PreviewId;
  number: number;
  name: string;
  tagline: string;
  mode: 'light' | 'dark';
  layoutKind: 'monolith-os';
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
    name: 'Monolith Studio OS',
    tagline: 'Kiến trúc Carbon tối giản · Chính xác & Độc bản',
    mode: 'dark',
    layoutKind: 'monolith-os',
    threeScene: 'topographic-horizon',
    motionPreset: 'monolith-precision',
    authTransition: 'shutter-slide',
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap',
    fontDisplay: '"Syne", "Plus Jakarta Sans", sans-serif',
    fontBody: '"Plus Jakarta Sans", system-ui, sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    accent: '#FF5C00',
    accentSecondary: '#FFFFFF',
    bgPrimary: '#0A0B0E',
    bgSurface: '#12141A',
    textPrimary: '#F4F4F6',
  },
};

export const PREVIEW_LIST = Object.values(PREVIEW_THEMES);

export function isPreviewId(value: string): value is PreviewId {
  return value === 'preview10';
}
