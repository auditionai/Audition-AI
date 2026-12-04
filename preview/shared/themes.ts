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
    name: 'Audition Studio',
    tagline: 'Chuẩn Trạm Sáng Tạo · Light & Dark Creator Suite',
    mode: 'light',
    layoutKind: 'monolith-os',
    threeScene: 'topographic-horizon',
    motionPreset: 'monolith-precision',
    authTransition: 'shutter-slide',
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700&family=Manrope:wght@600;700;800&display=swap',
    fontDisplay: '"Manrope", "Inter", sans-serif',
    fontBody: '"Inter", system-ui, sans-serif',
    fontMono: '"JetBrains Mono", monospace',
    accent: '#22d3ee',
    accentSecondary: '#076f77',
    bgPrimary: '#eef2f6',
    bgSurface: '#ffffff',
    textPrimary: '#263043',
  },
};

export const PREVIEW_LIST = Object.values(PREVIEW_THEMES);

export function isPreviewId(value: string): value is PreviewId {
  return value === 'preview10';
}
