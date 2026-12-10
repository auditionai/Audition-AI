import { isMaxH3VideoModel } from './maxh3Models';

export type GenerationProviderRouteKey =
  | 'image_single'
  | 'image_couple'
  | 'image_group_3'
  | 'image_group_4'
  | 'image_group_5'
  | 'image_group_6'
  | 'image_group_7'
  | 'image_group_8'
  | 'image_prompt'
  | 'magic_editor_pro'
  | 'remove_bg_pro'
  | 'sharpen_upscale'
  | 'video_generation'
  | 'video_maxh3'
  | 'motion_control';

export const GENERATION_PROVIDER_ROUTE_OPTIONS: Array<{
  key: GenerationProviderRouteKey;
  label: string;
  description: string;
}> = [
  { key: 'image_single', label: 'Tạo ảnh đơn', description: 'Một nhân vật trong công cụ tạo ảnh Audition.' },
  { key: 'image_couple', label: 'Tạo ảnh đôi', description: 'Hai nhân vật trong công cụ tạo ảnh Audition.' },
  { key: 'image_group_3', label: 'Tạo ảnh nhóm 3', description: 'Ba nhân vật.' },
  { key: 'image_group_4', label: 'Tạo ảnh nhóm 4', description: 'Bốn nhân vật.' },
  { key: 'image_group_5', label: 'Tạo ảnh nhóm 5', description: 'Năm nhân vật.' },
  { key: 'image_group_6', label: 'Tạo ảnh nhóm 6', description: 'Sáu nhân vật; dùng nguồn đã cấu hình.' },
  { key: 'image_group_7', label: 'Tạo ảnh nhóm 7', description: 'Bảy nhân vật; dùng nguồn đã cấu hình.' },
  { key: 'image_group_8', label: 'Tạo ảnh nhóm 8', description: 'Tám nhân vật, không dùng ảnh mẫu; dùng nguồn đã cấu hình.' },
  { key: 'image_prompt', label: 'Tạo ảnh bằng prompt', description: 'Công cụ tạo ảnh prompt độc lập.' },
  { key: 'magic_editor_pro', label: 'Chỉnh sửa ảnh', description: 'Chỉnh sửa ảnh theo prompt, giữ nguyên nhân vật và chi tiết.' },
  { key: 'remove_bg_pro', label: 'Tách nền', description: 'Tách chủ thể khỏi phông nền, giữ biên viền và chi tiết.' },
  { key: 'sharpen_upscale', label: 'Làm nét / nâng cấp', description: 'Khôi phục chi tiết, khử nhiễu và nâng cấp ảnh.' },
  { key: 'video_generation', label: 'Tạo video (TST)', description: 'Các model text/image-to-video qua API TST.' },
  { key: 'video_maxh3', label: 'Tạo video (MaxH3)', description: 'MiniMax H3 Max/Turbo, Kling V3 Pro, LTX 2.5 qua API MaxH3.' },
  { key: 'motion_control', label: 'Motion Control', description: 'Điều khiển chuyển động bằng video mẫu (MiniMax H3 Max & TST).' },
];

export const DEFAULT_PROVIDER_BY_FEATURE: Partial<Record<GenerationProviderRouteKey, 'gpti2' | 'tst' | 'maxh3'>> = {
  image_single: 'gpti2',
  image_couple: 'gpti2',
  image_group_3: 'gpti2',
  image_group_4: 'gpti2',
  image_group_5: 'gpti2',
  image_group_6: 'gpti2',
  image_group_7: 'gpti2',
  image_group_8: 'gpti2',
  image_prompt: 'gpti2',
  magic_editor_pro: 'gpti2',
  remove_bg_pro: 'gpti2',
  sharpen_upscale: 'gpti2',
  video_generation: 'tst',
  video_maxh3: 'maxh3',
  motion_control: 'maxh3',
};

export const DEFAULT_ALLOWED_MODELS_BY_FEATURE: Partial<Record<GenerationProviderRouteKey, string[]>> = {
  image_group_6: ['gpt-image-2.5-flare'],
  image_group_7: ['gpt-image-2.5-flare'],
  image_group_8: ['gpt-image-2.5-flare'],
  magic_editor_pro: ['gpt-image-2.5-flare'],
  remove_bg_pro: ['gpt-image-2.5-flare'],
  sharpen_upscale: ['gpt-image-2.5-flare'],
};

export const GPTI2_IMAGE_MODELS = ['image-gpt-2.5-flare', 'image-gpt-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'image-gpt-2.6-flare', 'image-gpt-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst', 'nano-banana-2.1', 'nano-banana-3', 'nano-banana-pro'];

/** Stable model key shared by Admin/UI; providers translate this to their own slug. */
export const canonicalGenerationModelId = (value: unknown) => {
  const modelId = String(value || '').trim().toLowerCase();
  if (modelId === 'image-gpt-2.5-flare' || modelId === 'gpt-image-2.5-flare') return 'gpt-image-2.5-flare';
  if (modelId === 'image-gpt-2.5-sunburst' || modelId === 'gpt-image-2.5-sunburst') return 'gpt-image-2.5-sunburst';
  if (modelId === 'image-gpt-2.6-flare' || modelId === 'gpt-image-2.6-flare') return 'gpt-image-2.6-flare';
  if (modelId === 'image-gpt-2.6-sunburst' || modelId === 'gpt-image-2.6-sunburst') return 'gpt-image-2.6-sunburst';
  if (modelId === 'nano-banana-2' || modelId === 'nano-banana-2.1') return 'nano-banana-2.1';
  return modelId;
};
export const VEO3_VIDEO_MODELS = ['veo3.1-fast', 'veo3.1-lite', 'veo3.1-omni', 'veo3.1-quality'];

const normalize = (value: unknown) => String(value || '').trim().toLowerCase();

export const getAllowedModelsForFeature = (
  config: { allowedModelsByFeature?: Record<string, string[]> } | null | undefined,
  featureKey: GenerationProviderRouteKey | null | undefined,
): string[] | null => {
  if (!featureKey) return null;
  const explicit = config?.allowedModelsByFeature?.[featureKey];
  if (Array.isArray(explicit)) {
    if (explicit.some((modelId) => normalize(modelId) === '*')) return null;
    return Array.from(new Set(explicit.map(canonicalGenerationModelId).filter(Boolean)));
  }
  const source = DEFAULT_ALLOWED_MODELS_BY_FEATURE[featureKey];
  if (!source?.length) return null;
  return Array.from(new Set(source.map(canonicalGenerationModelId).filter(Boolean)));
};

export const isModelAllowedForFeature = (
  config: { allowedModelsByFeature?: Record<string, string[]> } | null | undefined,
  featureKey: GenerationProviderRouteKey | null | undefined,
  modelId: unknown,
) => {
  const allowed = getAllowedModelsForFeature(config, featureKey);
  return !allowed || allowed.includes(canonicalGenerationModelId(modelId));
};

export type VideoInterfaceId = 'tst' | 'maxh3';

export const getVisibleVideoInterfaces = (
  config?: { visibleVideoInterfaces?: unknown } | null,
): VideoInterfaceId[] => {
  const raw = config?.visibleVideoInterfaces;
  if (Array.isArray(raw)) {
    const filtered = raw.filter((v): v is VideoInterfaceId => v === 'tst' || v === 'maxh3');
    if (filtered.length > 0) return Array.from(new Set(filtered));
  }
  return ['tst', 'maxh3'];
};

export const getImageProviderRouteKey = (characterCount: number): GenerationProviderRouteKey => {
  const count = Math.max(1, Math.min(8, Math.floor(Number(characterCount) || 1)));
  if (count === 1) return 'image_single';
  if (count === 2) return 'image_couple';
  return `image_group_${count}` as GenerationProviderRouteKey;
};

export const inferGenerationProviderRouteKey = (input: {
  queueKind?: unknown;
  toolId?: unknown;
  queuePayload?: Record<string, unknown> | null;
}): GenerationProviderRouteKey | null => {
  const queueKind = normalize(input.queueKind);
  const payload = input.queuePayload || {};
  const recipe = payload.__recipePayload && typeof payload.__recipePayload === 'object'
    ? payload.__recipePayload as Record<string, unknown>
    : payload;
  const recipeType = normalize(recipe.recipeType);
  const toolId = normalize(input.toolId);
  if (toolId === 'magic_editor_pro' || toolId === 'remove_bg_pro' || toolId === 'sharpen_upscale') {
    return toolId as GenerationProviderRouteKey;
  }
  if (queueKind === 'image_edit_direct' || recipeType === 'image_edit_recipe_v1') return null;
  if (toolId === 'motion_control_gen' || queueKind === 'motion_generate' || recipeType === 'motion_generate_recipe_v1') return 'motion_control';
  if (queueKind === 'video_generate' || recipeType === 'video_generate_recipe_v1') {
    const providerHint = normalize(recipe.provider || payload.provider || payload.__targetProvider);
    const modelHint = normalize(recipe.model || payload.model || payload.modelId);
    if (toolId === 'video_maxh3_gen' || providerHint === 'maxh3' || isMaxH3VideoModel(modelHint)) {
      return 'video_maxh3';
    }
    return 'video_generation';
  }
  if (recipeType === 'prompt_image_generate_recipe_v1') return 'image_prompt';
  if (queueKind !== 'image_generate' && recipeType !== 'image_generate_recipe_v1') return null;

  const explicitCount = Math.floor(Number(recipe.characterCount || 0));
  if (explicitCount > 0) return getImageProviderRouteKey(explicitCount);
  if (toolId.includes('couple')) return 'image_couple';
  const groupMatch = toolId.match(/group[_-]?(\d+)/);
  if (groupMatch) return getImageProviderRouteKey(Number(groupMatch[1]));
  return 'image_single';
};
