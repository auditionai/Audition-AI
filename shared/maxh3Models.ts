export type MaxH3VideoMode = 'text' | 'image' | 'reference';

export interface MaxH3ModelSpec {
  id: 'minimax-h3-max' | 'minimax-h3-max-turbo' | 'minimax-h3-motion' | 'kling-v3-pro' | 'ltx-2.5-pro' | 'ltx-2.5-fast';
  name: string;
  providerLabel: string;
  tag: string;
  etaLabel: string;
  description: string;
  modes: MaxH3VideoMode[];
  promptMaxChars: number;
  promptOptional?: boolean;
  supportsEndFrame: boolean;
  supportsMiddleFrame?: boolean;
  supportsReferenceFiles: boolean;
  maxReferenceFiles: number;
  maxReferenceImages: number;
  maxReferenceVideos: number;
  maxReferenceAudios: number;
  durationType: 'slider' | 'options';
  durationMin?: number;
  durationMax?: number;
  durationDefault: number | 'auto';
  durationOptions?: Array<number | 'auto'>;
  resolutions: string[];
  defaultResolution?: string;
  fpsOptions?: number[];
  defaultFps?: number;
  aspectRatios: string[];
  defaultAspectRatio: string;
  aspectRatioOnlyInTextMode: boolean;
  aspectRatioModes?: MaxH3VideoMode[];
  promptExpansionModes?: Array<'disabled' | 'balanced' | 'quality'>;
  defaultPromptExpansionMode?: 'disabled' | 'balanced' | 'quality';
  hasAudio: boolean;
  constraintNote?: string;
  defaultVcoinPerVideo: number;
}

export const MAXH3_VIDEO_MODEL_SPECS: MaxH3ModelSpec[] = [
  {
    id: 'minimax-h3-max',
    name: 'MiniMax H3 Max',
    providerLabel: 'MiniMax',
    tag: 'ĐA PHƯƠNG TIỆN',
    etaLabel: '~60 giây',
    description: 'Hình đẹp, có tiếng. Nhận cả ảnh, video, âm thanh mẫu.',
    modes: ['image', 'reference'],
    promptMaxChars: 20000,
    supportsEndFrame: true,
    supportsMiddleFrame: true,
    supportsReferenceFiles: true,
    maxReferenceFiles: 12,
    maxReferenceImages: 9,
    maxReferenceVideos: 3,
    maxReferenceAudios: 3,
    durationType: 'slider',
    durationMin: 1,
    durationMax: 15,
    durationDefault: 5,
    resolutions: ['480P', '768P', '1080P'],
    defaultResolution: '768P',
    aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    defaultAspectRatio: '16:9',
    aspectRatioOnlyInTextMode: true,
    aspectRatioModes: ['reference'],
    promptExpansionModes: ['disabled', 'balanced', 'quality'],
    defaultPromptExpansionMode: 'disabled',
    hasAudio: true,
    defaultVcoinPerVideo: 15,
  },
  {
    id: 'minimax-h3-max-turbo',
    name: 'MiniMax H3 Max Turbo',
    providerLabel: 'MiniMax',
    tag: 'SIÊU NHANH',
    etaLabel: '~20 giây',
    description: 'Nhanh nhất, có tiếng.',
    modes: ['image'],
    promptMaxChars: 20000,
    supportsEndFrame: true,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    durationType: 'slider',
    durationMin: 1,
    durationMax: 15,
    durationDefault: 5,
    resolutions: ['480P', '768P', '1080P'],
    defaultResolution: '768P',
    aspectRatios: [],
    defaultAspectRatio: '',
    aspectRatioOnlyInTextMode: true,
    aspectRatioModes: [],
    promptExpansionModes: ['disabled', 'balanced', 'quality'],
    defaultPromptExpansionMode: 'disabled',
    hasAudio: true,
    defaultVcoinPerVideo: 10,
  },
  {
    id: 'minimax-h3-motion',
    name: 'MiniMax H3 Motion Control',
    providerLabel: 'MiniMax',
    tag: 'MOTION AI',
    etaLabel: '~30 giây',
    description: '1 ảnh nhân vật + 1 video chuyển động 2–15 giây. Tự thay nhân vật & khớp chuyển động, không cần viết prompt dài.',
    modes: ['reference'],
    promptMaxChars: 1500,
    promptOptional: true,
    supportsEndFrame: false,
    supportsMiddleFrame: false,
    supportsReferenceFiles: true,
    maxReferenceFiles: 2,
    maxReferenceImages: 1,
    maxReferenceVideos: 1,
    maxReferenceAudios: 0,
    durationType: 'slider',
    durationMin: 2,
    durationMax: 15,
    durationDefault: 5,
    resolutions: ['480P', '768P', '1080P'],
    defaultResolution: '768P',
    aspectRatios: ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9'],
    defaultAspectRatio: '9:16',
    aspectRatioOnlyInTextMode: false,
    aspectRatioModes: ['reference'],
    promptExpansionModes: ['disabled', 'balanced', 'quality'],
    defaultPromptExpansionMode: 'disabled',
    hasAudio: true,
    defaultVcoinPerVideo: 15,
  },
  {
    id: 'kling-v3-pro',
    name: 'Kling V3 Pro',
    providerLabel: 'Kling',
    tag: 'ĐIỆN ẢNH',
    etaLabel: '~9 phút',
    description: 'Khung ngang, dọc hoặc vuông, có tiếng.',
    modes: ['image'],
    promptMaxChars: 2500,
    supportsEndFrame: true,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    durationType: 'slider',
    durationMin: 3,
    durationMax: 15,
    durationDefault: 5,
    resolutions: [],
    aspectRatios: [],
    defaultAspectRatio: '',
    aspectRatioOnlyInTextMode: true,
    aspectRatioModes: [],
    hasAudio: true,
    defaultVcoinPerVideo: 25,
  },
  {
    id: 'ltx-2.5-pro',
    name: 'LTX 2.5 Pro',
    providerLabel: 'Lightricks',
    tag: 'ỔN ĐỊNH',
    etaLabel: '~1,5 phút',
    description: 'Hình chi tiết, ổn định.',
    modes: ['image'],
    promptMaxChars: 5000,
    supportsEndFrame: false,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    durationType: 'options',
    durationDefault: 6,
    durationOptions: [6, 8, 10, 'auto'],
    resolutions: ['720p', '1080p'],
    defaultResolution: '1080p',
    fpsOptions: [24, 25, 50],
    defaultFps: 25,
    aspectRatios: ['auto', '16:9', '9:16'],
    defaultAspectRatio: 'auto',
    aspectRatioOnlyInTextMode: false,
    aspectRatioModes: ['image'],
    hasAudio: false,
    defaultVcoinPerVideo: 12,
  },
  {
    id: 'ltx-2.5-fast',
    name: 'LTX 2.5 Fast',
    providerLabel: 'Lightricks',
    tag: '4K · 20S',
    etaLabel: '~75 giây',
    description: 'Nét tới 4K, dài tới 20 giây.',
    modes: ['image'],
    promptMaxChars: 5000,
    supportsEndFrame: true,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    durationType: 'options',
    durationDefault: 6,
    durationOptions: [6, 8, 10, 12, 14, 16, 18, 20, 'auto'],
    resolutions: ['720p', '1080p', '1440p', '2160p'],
    defaultResolution: '1080p',
    fpsOptions: [24, 25, 48, 50],
    defaultFps: 25,
    aspectRatios: ['auto', '16:9', '9:16'],
    defaultAspectRatio: 'auto',
    aspectRatioOnlyInTextMode: false,
    aspectRatioModes: ['image'],
    hasAudio: false,
    constraintNote: 'Ở 1440p/2160p hoặc 48/50 fps, video dài tối đa 10 giây.',
    defaultVcoinPerVideo: 15,
  },
];

export const MAXH3_VIDEO_MODEL_IDS = MAXH3_VIDEO_MODEL_SPECS.map((m) => m.id);

export const getMaxH3ModelSpec = (modelId?: string | null): MaxH3ModelSpec => {
  const normalized = String(modelId || '').trim().toLowerCase();
  return MAXH3_VIDEO_MODEL_SPECS.find((m) => m.id === normalized) || MAXH3_VIDEO_MODEL_SPECS[0];
};

export const isMaxH3VideoModel = (modelId?: string | null) => {
  const normalized = String(modelId || '').trim().toLowerCase();
  return MAXH3_VIDEO_MODEL_SPECS.some((m) => m.id === normalized);
};

export const isLtxFastDurationAllowed = (
  duration: number | 'auto',
  resolution?: string,
  fps?: number,
) => {
  if (duration === 'auto') return true;
  const res = String(resolution || '').trim().toLowerCase();
  const isHighResOrHighFps = res === '1440p' || res === '2160p' || Number(fps) === 48 || Number(fps) === 50;
  if (isHighResOrHighFps) {
    return duration <= 10;
  }
  return true;
};

export const buildMaxH3PricingOptionId = (input: {
  modelId: string;
  resolution?: string | null;
}) => {
  const spec = getMaxH3ModelSpec(input.modelId);
  const res = String(input.resolution || spec.defaultResolution || '').trim().toLowerCase();
  return res ? `maxh3-${res}` : 'maxh3-default';
};
