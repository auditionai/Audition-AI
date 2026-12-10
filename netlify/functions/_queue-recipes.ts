import {
  buildImageProviderPrompt,
  buildImageRoleContractText,
  getProviderPromptMaxLength,
  getImageDirectorSources,
  getEffectiveImageGenerationResolution,
  getImageRenderReferenceEntries,
  getImageRenderReferenceSources,
  isProImageGenerationModel,
  resolveReferenceMentionsForImagePrompt,
  resolveReferenceMentionsForVideoPrompt,
  trimProviderPromptForServer,
} from '../../shared/queueRecipes';
import { getTstApiKey as getSecretTstApiKey } from './_secrets';
import {
  type ImageGenerateRecipePayload,
  type QueueVertexDiagnosticEntry,
  type QueueRecipePayload,
} from '../../shared/queueRecipes';
import {
  rewriteUserPromptToFitLimit,
  synthesizeStrictImagePrompt,
} from './_grok-director';
import { analyzeImageGenerationVision } from './_grok-image-vision';
import { CLAUDE_MODEL } from './_grok';
import { GPT_IMAGE_25_REFERENCE_LOCK_PROMPT } from '../../shared/imagePromptDefaults';

const TST_API_BASE = 'https://api.tramsangtao.com/v1';
const TST_UPLOAD_STATUS_POLL_INTERVAL_MS = 2_000;
const TST_UPLOAD_STATUS_TIMEOUT_MS = 240_000;
export const TST_PROMPT_MAX_CHARACTERS = 10_000;
const PROMPT_REWRITE_SAFETY_MARGIN = 400;
const MIN_USER_PROMPT_REWRITE_CHARACTERS = 180;
const MAX_PROMPT_REWRITE_ATTEMPTS = 3;
const VERTEX_SYNTH_BYPASS_PROMPT_LENGTH = 700;
const VERTEX_SYNTH_BYPASS_NEGATIVE_LENGTH = 450;
const VERTEX_SYNTH_BYPASS_ROLE_CONTRACT_LENGTH = 2200;
const VERTEX_SYNTH_BYPASS_REFERENCE_COUNT = 4;

const cleanBase64 = (value: string) => value.replace(/^data:[^;]+;base64,/, '');
const isHttpUrl = (value: unknown) => /^https?:\/\//i.test(String(value || '').trim());

const mimeTypeToFileExtension = (mimeType: string, kind: 'image' | 'video') => {
  const normalized = String(mimeType || '').split(';', 1)[0].trim().toLowerCase();
  const overrides: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'video/quicktime': 'mov',
    'video/x-m4v': 'm4v',
  };
  return overrides[normalized] || normalized.split('/')[1] || (kind === 'video' ? 'mp4' : 'jpg');
};

const getTstApiKey = () => {
  const apiKey = getSecretTstApiKey();
  if (!apiKey) {
    throw new Error('Missing TST_API_KEY environment variable');
  }
  return apiKey;
};

const parseErrorMessage = async (response: Response) => {
  try {
    const data = await response.json();
    const detail = data?.error || data?.detail?.error?.message || data?.detail || data?.message;
    return typeof detail === 'string'
      ? detail
      : detail
        ? JSON.stringify(detail)
        : `${response.status} ${response.statusText}`;
  } catch {
    return `${response.status} ${response.statusText}`;
  }
};

const normalizeSourceToBlob = async (
  input: string,
  kind: 'image' | 'video',
  fallbackMimeType = kind === 'video' ? 'video/mp4' : 'image/jpeg',
) => {
  if (input.startsWith('http')) {
    const response = await fetch(input, { signal: AbortSignal.timeout(kind === 'video' ? 180000 : 120000) });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${kind} source: ${await parseErrorMessage(response)}`);
    }

    const blob = await response.blob();
    return {
      blob,
      mimeType: blob.type || fallbackMimeType,
      filename: `${kind === 'video' ? 'motion' : 'image'}.${mimeTypeToFileExtension(blob.type || fallbackMimeType, kind)}`,
    };
  }

  let mimeType = fallbackMimeType;
  let normalized = input;

  if (input.startsWith('data:')) {
    const [header, body] = input.split(',', 2);
    normalized = body || '';
    mimeType = header.match(/^data:(.*?);base64$/)?.[1] || fallbackMimeType;
  } else {
    normalized = cleanBase64(input);
  }

  const blob = new Blob([Buffer.from(normalized, 'base64')], { type: mimeType });
  const extension = mimeTypeToFileExtension(mimeType, kind);

  return {
    blob,
    mimeType,
    filename: `${kind}.${extension}`,
  };
};

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const extractUploadedMediaUrl = (data: any) => {
  const value = data?.url || data?.data?.url || data?.result?.url;
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim()) ? value.trim() : '';
};

const uploadMediaFromUrlToTst = async (sourceUrl: string, kind: 'image' | 'video') => {
  const apiKey = getTstApiKey();
  const response = await fetch(`${TST_API_BASE}/files/upload-url`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url: sourceUrl, type: kind }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  let data = await response.json();
  const immediateUrl = extractUploadedMediaUrl(data);
  if (immediateUrl) return immediateUrl;

  const uploadId = String(data?.upload_id || data?.id || '').trim();
  if (!uploadId) {
    throw new Error(`Upload-from-URL response missing upload_id: ${JSON.stringify(data)}`);
  }

  const deadline = Date.now() + TST_UPLOAD_STATUS_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(TST_UPLOAD_STATUS_POLL_INTERVAL_MS);
    const statusResponse = await fetch(
      `${TST_API_BASE}/files/upload/${encodeURIComponent(uploadId)}/status`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!statusResponse.ok) {
      throw new Error(await parseErrorMessage(statusResponse));
    }

    data = await statusResponse.json();
    const status = String(data?.status || '').trim().toLowerCase();
    const uploadedUrl = extractUploadedMediaUrl(data);
    if ((status === 'ready' || status === 'completed') && uploadedUrl) {
      return uploadedUrl;
    }
    if (status === 'failed' || status === 'error') {
      throw new Error(String(data?.error || data?.message || `TST ${kind} upload failed`));
    }
  }

  throw new Error(`TST ${kind} upload timed out after ${TST_UPLOAD_STATUS_TIMEOUT_MS / 1000}s`);
};

const uploadMediaToTst = async (
  input: string,
  kind: 'image' | 'video',
  fallbackMimeType?: string,
) => {
  if (isHttpUrl(input)) {
    try {
      return await uploadMediaFromUrlToTst(input.trim(), kind);
    } catch (error) {
      console.warn(`[queue-recipes] TST upload-from-URL failed for ${kind}; falling back to multipart upload.`, error);
    }
  }

  const apiKey = getTstApiKey();
  const { blob, filename } = await normalizeSourceToBlob(input, kind, fallbackMimeType);
  const formData = new FormData();
  formData.append('file', blob, filename);

  const response = await fetch(
    kind === 'video' ? `${TST_API_BASE}/files/upload/video` : `${TST_API_BASE}/files/upload/image`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
      signal: AbortSignal.timeout(kind === 'video' ? 240000 : 180000),
    },
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  const data = await response.json();
  const url = extractUploadedMediaUrl(data);
  if (!url) {
    throw new Error(`Upload response missing URL: ${JSON.stringify(data)}`);
  }

  return String(url);
};

export const uploadImageToTst = async (input: string) => uploadMediaToTst(input, 'image');
export const uploadVideoToTst = async (input: string, fallbackMimeType?: string) =>
  uploadMediaToTst(input, 'video', fallbackMimeType);

const assertTstUploadedMediaReady = async (url: string, kind: 'image' | 'video') => {
  const response = await fetch(url, {
    headers: { Range: 'bytes=0-0' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok && response.status !== 206) {
    throw new Error(`TST ${kind} upload URL is not readable (${response.status}): ${url}`);
  }

  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  if (contentType && !contentType.startsWith(`${kind}/`)) {
    throw new Error(`TST ${kind} upload returned unexpected MIME type "${contentType}": ${url}`);
  }
};

const isRecoverablePromptSynthesisError = (error: unknown) => {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error || '').toLowerCase();
  const isLegacyOrGenericVertexPromptFailure =
    message.includes('all vertex ai credentials failed for image prompt synthesis') ||
    message.includes('vertex ai did not return a synthesized image prompt') ||
    (message.includes('vertex ai') && message.includes('prompt synthesis')) ||
    (message.includes('vertex ai') && message.includes('synthesized image prompt'));

  return (
    message.includes('resource has been exhausted') ||
    message.includes('quota') ||
    message.includes('rate limit') ||
    message.includes('429') ||
    message.includes('overloaded') ||
    message.includes('deadline exceeded') ||
    message.includes('failed to initialize vertex ai credentials') ||
    message.includes('vertex ai returned no prompt text for image prompt synthesis') ||
    message.includes('vertex ai returned an empty prompt synthesis payload') ||
    message.includes('vertex ai did not return a valid json object for prompt synthesis') ||
    message.includes('vertex ai prompt synthesis json must be an object') ||
    isLegacyOrGenericVertexPromptFailure
  );
};

const buildFallbackSynthesizedPrompt = (payload: ImageGenerateRecipePayload) => {
  const isProModel = isProImageGenerationModel(payload.modelId);
  const combinedPrompt = payload.prompt?.trim() || '';
  const systemPromptPrefix = payload.systemPromptPrefix?.trim() || '';
  const userPrompt = payload.userPromptInput?.trim() || combinedPrompt;
  const stylePrompt = (payload.stylePrompt?.trim() || '').slice(0, 900);
  const hasSample = Boolean(payload.sampleImage);
  const characterCount = Math.max(1, Math.floor(Number(payload.characterCount || 0)) || (payload.characterReferenceGroups?.length || 0) || 1);
  return JSON.stringify({
    language: 'en',
    system_prompt_en: systemPromptPrefix,
    user_prompt_en: userPrompt,
    merged_prompt_en: combinedPrompt || `${systemPromptPrefix} ${userPrompt}`.trim() || 'Generate the image using the provided references exactly.',
    character_count: characterCount,
    identity_rules: [
      `Render exactly ${characterCount} character(s). Never add or remove subjects.`,
      'Each uploaded character slot is mandatory and must appear exactly once.',
      'Character references define identity only: face, hair, body structure, skin tone, outfit, shoes, accessories, and gender.',
      'If multiple reference images belong to the same character slot, they describe the same subject and must be merged into one identity.',
    ],
    face_lock_rules: [
      'If face-lock references are present, they are the highest-priority source for the final face.',
      'Never let sample, style, or body references override the final facial identity.',
    ],
    composition_rules: [
      hasSample
        ? 'Sample image controls pose, framing, camera angle, spacing, and background only.'
        : 'No sample image is present, so composition must come from the merged prompt text.',
      hasSample
        ? 'Never copy facial identity, outfit identity, or realism from the sample image.'
        : 'Do not default to a plain black standing portrait unless explicitly requested.',
      hasSample
        ? 'Treat the sample as a structural composition guide only. Preserve pose intent, but repair ambiguous or broken limbs into one natural coherent body.'
        : 'Keep anatomy natural and composition driven by the merged prompt text.',
    ],
    scene_rules: combinedPrompt ? [combinedPrompt] : ['Generate the image using the provided references exactly.'],
    style_rules: stylePrompt ? [stylePrompt] : [],
    camera_rules: hasSample
      ? ['Match the sample composition closely, including pose, framing, and contact points, but repair any ambiguous limb geometry into natural anatomy.']
      : ['Infer camera and framing from the merged prompt text.'],
    must_keep: [
      'Stylized 3D game-avatar topology.',
      'One-to-one slot preservation.',
    ],
    must_avoid: [
      'Extra characters.',
      'Identity blending.',
      'Split-screen or collage layouts.',
      'Photorealistic humanization.',
    ],
    negative_constraints_en: (payload.negativePrompt || '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  });
};

type VertexPromptPreparationOptions = {
  onVertexDiagnostic?: (entry: QueueVertexDiagnosticEntry) => Promise<void> | void;
};

const shouldBypassVertexPromptSynthesis = (payload: ImageGenerateRecipePayload) => {
  const mergedPromptLength = String(payload.prompt || '').trim().length;
  const negativePromptLength = String(payload.negativePrompt || '').trim().length;
  const roleContractLength = buildImageRoleContractText(payload).length;
  const referenceCount = getImageDirectorSources(payload).length;
  const stylePromptLength = String(payload.stylePrompt || '').trim().length;
  const estimatedSynthesisInputLength =
    mergedPromptLength + negativePromptLength + roleContractLength + stylePromptLength;

  const reasons: string[] = [];
  if (estimatedSynthesisInputLength >= 9500) reasons.push(`estimated_input_length=${estimatedSynthesisInputLength}`);
  if (referenceCount >= 12) reasons.push(`reference_count=${referenceCount}`);

  return {
    bypass: reasons.length > 0,
    reasons,
    mergedPromptLength,
    negativePromptLength,
    roleContractLength,
    referenceCount,
    estimatedSynthesisInputLength,
  };
};

export const synthesizeImageGeneratePrompt = async (
  payload: ImageGenerateRecipePayload,
  options?: VertexPromptPreparationOptions,
) => {
  const bypassDecision = shouldBypassVertexPromptSynthesis(payload);
  if (bypassDecision.bypass) {
    if (options?.onVertexDiagnostic) {
      await options.onVertexDiagnostic({
        at: new Date().toISOString(),
        task: 'image_prompt_synthesis',
        status: 'warning',
        model: CLAUDE_MODEL,
        message: `Skipped Claude prompt synthesis and used the local JSON prompt builder. Reasons: ${bypassDecision.reasons.join(', ')}`,
      });
    }
    return buildFallbackSynthesizedPrompt(payload);
  }

  try {
    return await synthesizeStrictImagePrompt(payload, {
      onDiagnostic: options?.onVertexDiagnostic,
    });
  } catch (error) {
    if (!isRecoverablePromptSynthesisError(error)) {
      throw error;
    }

    if (options?.onVertexDiagnostic) {
      await options.onVertexDiagnostic({
        at: new Date().toISOString(),
        task: 'image_prompt_synthesis',
        status: 'warning',
        model: CLAUDE_MODEL,
        message: `Claude prompt synthesis fell back to the local JSON prompt builder. Original error: ${
          error instanceof Error ? error.message : String(error || 'Unknown error')
        }`,
      });
    }

    console.warn('[queue-recipes] Claude prompt synthesis unavailable, falling back to base prompt:', error);
    return buildFallbackSynthesizedPrompt(payload);
  }
};

export const buildImageGenerateProviderPayload = (
  payload: ImageGenerateRecipePayload,
  uploadedUrls: string[],
  synthesizedPrompt: string,
  providerPromptOverride?: string,
) => {
  const expectedRenderEntries = getImageRenderReferenceEntries(payload);
  if (expectedRenderEntries.length > 0 && uploadedUrls.length !== expectedRenderEntries.length) {
    throw new Error(
      `CRITICAL FAILURE: Expected ${expectedRenderEntries.length} uploaded render references but received ${uploadedUrls.length}. Required refs: ${expectedRenderEntries
        .map((entry) => entry.indexLabel)
        .join(', ')}`,
    );
  }

  const effectiveResolution = getEffectiveImageGenerationResolution(
    payload.modelId,
    payload.speed,
    payload.resolution,
  );

  const providerPayload: Record<string, unknown> = {
    prompt: trimProviderPromptForServer(
      providerPromptOverride || buildImageProviderPrompt(synthesizedPrompt, payload, payload.negativePrompt),
      payload.serverId,
    ),
    model: payload.modelId,
  };

  if (uploadedUrls.length > 0) providerPayload.img_url = uploadedUrls;
  if (effectiveResolution) providerPayload.resolution = effectiveResolution.toLowerCase();
  if (payload.aspectRatio) providerPayload.aspect_ratio = payload.aspectRatio;
  if (payload.quality) providerPayload.quality = payload.quality;
  if (payload.speed) providerPayload.speed = payload.speed;
  if (payload.serverId) providerPayload.server_id = payload.serverId;
  if (payload.providerMode) providerPayload.provider_mode = payload.providerMode;

  return providerPayload;
};

const normalizePromptWhitespace = (value?: string | null) => String(value || '').replace(/\s+/g, ' ').trim();

const normalizeModelId = (value?: string | null) => String(value || '').trim().toLowerCase();

const isGptImageModel = (modelId?: string | null) => ['image-gpt-2', 'gpt-image-2', 'image-gpt-2.5-flare', 'image-gpt-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'image-gpt-2.6-flare', 'image-gpt-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'].includes(normalizeModelId(modelId));

const combineImageGeneratePrompt = (systemPromptPrefix: string, userPromptInput: string) =>
  `${systemPromptPrefix}${userPromptInput}`.trim();

const prepareDirectPromptWithinLimit = async (
  prompt: string,
  pipelineLabel: string,
  serverId?: string | null,
) => {
  const normalizedPrompt = normalizePromptWhitespace(prompt);
  const promptMaxCharacters = getProviderPromptMaxLength(serverId);
  if (!normalizedPrompt) {
    return '';
  }

  if (normalizedPrompt.length <= promptMaxCharacters) {
    return normalizedPrompt;
  }

  let sourcePromptForRewrite = normalizedPrompt;

  for (let attempt = 1; attempt <= MAX_PROMPT_REWRITE_ATTEMPTS; attempt += 1) {
    const overflow = sourcePromptForRewrite.length - promptMaxCharacters;
    const targetCharacters = Math.max(
      MIN_USER_PROMPT_REWRITE_CHARACTERS,
      sourcePromptForRewrite.length - overflow - PROMPT_REWRITE_SAFETY_MARGIN,
    );
    const rewrittenPrompt = normalizePromptWhitespace(
      await rewriteUserPromptToFitLimit(normalizedPrompt, targetCharacters, pipelineLabel),
    );

    if (!rewrittenPrompt) {
      break;
    }

    if (rewrittenPrompt.length <= promptMaxCharacters) {
      return rewrittenPrompt;
    }

    sourcePromptForRewrite = rewrittenPrompt;
  }

  return trimProviderPromptForServer(sourcePromptForRewrite || normalizedPrompt, serverId);
};

export type ImageGeneratePromptPreparation = {
  optimizedPayload: ImageGenerateRecipePayload;
  synthesizedPrompt: string;
  providerPrompt: string;
};

const synthesizeImageGeneratePromptWithLastResortFallback = async (
  payload: ImageGenerateRecipePayload,
  options?: VertexPromptPreparationOptions,
) => {
  try {
    return await synthesizeImageGeneratePrompt(payload, options);
  } catch (error) {
    if (options?.onVertexDiagnostic) {
      await options.onVertexDiagnostic({
        at: new Date().toISOString(),
        task: 'image_prompt_synthesis',
        status: 'warning',
        model: CLAUDE_MODEL,
        message: `Claude prompt synthesis hit the last-resort local JSON fallback. Original error: ${
          error instanceof Error ? error.message : String(error || 'Unknown error')
        }`,
      });
    }

    return buildFallbackSynthesizedPrompt(payload);
  }
};

export const prepareImageGeneratePromptWithinLimit = async (
  payload: ImageGenerateRecipePayload,
  options?: VertexPromptPreparationOptions,
): Promise<ImageGeneratePromptPreparation> => {
  let workingPayload: ImageGenerateRecipePayload = { ...payload };
  const promptMaxCharacters = getProviderPromptMaxLength(workingPayload.serverId);
  if (
    !workingPayload.visionAnalysis &&
    getImageDirectorSources(workingPayload).length > 0
  ) {
    try {
      const visionAnalysis = await analyzeImageGenerationVision(workingPayload, {
        onDiagnostic: options?.onVertexDiagnostic,
      });
      if (
        (visionAnalysis.characters || []).length > 0 ||
        visionAnalysis.sample ||
        visionAnalysis.style
      ) {
        workingPayload = {
          ...workingPayload,
          visionAnalysis,
        };
      }
    } catch (error) {
      if (options?.onVertexDiagnostic) {
        await options.onVertexDiagnostic({
          at: new Date().toISOString(),
          task: 'image_reference_analysis',
          status: 'warning',
        model: CLAUDE_MODEL,
        message: `Claude vision analysis fell back to rule-based prompting only. Original error: ${
            error instanceof Error ? error.message : String(error || 'Unknown error')
          }`,
        });
      }
    }
  }
  let synthesizedPrompt = workingPayload.prompt?.trim() || '';
  let providerPrompt = buildImageProviderPrompt(synthesizedPrompt, workingPayload, workingPayload.negativePrompt);

  providerPrompt = trimProviderPromptForServer(providerPrompt, workingPayload.serverId);

  if (providerPrompt.length <= promptMaxCharacters) {
    return {
      optimizedPayload: workingPayload,
      synthesizedPrompt,
      providerPrompt,
    };
  }

  const originalUserPromptInput = normalizePromptWhitespace(workingPayload.userPromptInput || workingPayload.prompt);
  const systemPromptPrefix = typeof workingPayload.systemPromptPrefix === 'string'
    ? workingPayload.systemPromptPrefix
    : '';

  if (!originalUserPromptInput) {
    throw new Error(`Provider prompt vuot ${promptMaxCharacters} ky tu va khong co noi dung prompt nguoi dung de rut gon.`);
  }

  let sourcePromptForRewrite = originalUserPromptInput;

  for (let attempt = 1; attempt <= MAX_PROMPT_REWRITE_ATTEMPTS; attempt += 1) {
    const overflow = providerPrompt.length - promptMaxCharacters;
    const targetCharacters = Math.max(
      MIN_USER_PROMPT_REWRITE_CHARACTERS,
      sourcePromptForRewrite.length - overflow - PROMPT_REWRITE_SAFETY_MARGIN,
    );
    const rewrittenPrompt = normalizePromptWhitespace(
      await rewriteUserPromptToFitLimit(
        originalUserPromptInput,
        targetCharacters,
        'image generation',
        options?.onVertexDiagnostic,
      ),
    );

    if (!rewrittenPrompt) {
      break;
    }

    workingPayload = {
      ...workingPayload,
      prompt: combineImageGeneratePrompt(systemPromptPrefix, rewrittenPrompt),
      userPromptInput: rewrittenPrompt,
      systemPromptPrefix,
    };
    synthesizedPrompt = workingPayload.prompt?.trim() || '';
    providerPrompt = buildImageProviderPrompt(synthesizedPrompt, workingPayload, workingPayload.negativePrompt);
    providerPrompt = trimProviderPromptForServer(providerPrompt, workingPayload.serverId);

    if (providerPrompt.length <= promptMaxCharacters) {
      return {
        optimizedPayload: workingPayload,
        synthesizedPrompt,
        providerPrompt,
      };
    }

    sourcePromptForRewrite = rewrittenPrompt;
  }

  throw new Error(
    `Tong prompt gui sang provider van vuot ${promptMaxCharacters} ky tu sau khi rut gon. Vui long rut ngan prompt va thu lai.`,
  );
};

const prepareProviderPayloadFromQueueRecipe = async (
  payload: QueueRecipePayload,
  options: { uploadReferencesToTst: boolean },
): Promise<Record<string, unknown>> => {
  const uploadReferencesToTst = options.uploadReferencesToTst;
  switch (payload.recipeType) {
    case 'image_generate_recipe_v1': {
      const structuredPayload = payload as ImageGenerateRecipePayload;
      const directorSources = getImageDirectorSources(structuredPayload);
      const renderSources = getImageRenderReferenceSources(structuredPayload);
      const fallbackSources = payload.referenceImages || [];
      const uploadSources = renderSources.length > 0 ? renderSources : fallbackSources;

      if (uploadSources.length === 0) {
        throw new Error('CRITICAL FAILURE: No valid image references were prepared for the generation payload.');
      }

      const uploadedUrls = uploadReferencesToTst
        ? await Promise.all(
            uploadSources
              .filter((value): value is string => Boolean(value))
              .map((source) => uploadImageToTst(source)),
          )
        : uploadSources.filter((value): value is string => Boolean(value));
      const promptPreparation = directorSources.length > 0
        ? await prepareImageGeneratePromptWithinLimit(structuredPayload)
        : {
            optimizedPayload: structuredPayload,
            synthesizedPrompt: payload.prompt,
            providerPrompt: payload.prompt,
          };

      return buildImageGenerateProviderPayload(
        promptPreparation.optimizedPayload,
        uploadedUrls,
        promptPreparation.synthesizedPrompt,
        promptPreparation.providerPrompt,
      );
    }

    case 'prompt_image_generate_recipe_v1': {
      const rawUserPrompt = String(payload.prompt || '');
      const isGptImageVariant = ['image-gpt-2.5-flare', 'image-gpt-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'image-gpt-2.6-flare', 'image-gpt-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'].includes(normalizeModelId(payload.modelId));
      const userPrompt = isGptImageVariant && !rawUserPrompt.trimStart().startsWith(GPT_IMAGE_25_REFERENCE_LOCK_PROMPT)
        ? `${GPT_IMAGE_25_REFERENCE_LOCK_PROMPT} ${rawUserPrompt}`.trim()
        : rawUserPrompt;
      if (!userPrompt.trim()) {
        throw new Error('Prompt tạo ảnh không được để trống.');
      }
      if (userPrompt.length > TST_PROMPT_MAX_CHARACTERS) {
        throw new Error(`Prompt tạo ảnh vượt quá giới hạn ${TST_PROMPT_MAX_CHARACTERS} ký tự.`);
      }
      const isUserOnlyPrompt = payload.promptMode === 'user_only' || isGptImageModel(payload.modelId);
      const providerPrompt = isUserOnlyPrompt
        ? userPrompt
        : await prepareDirectPromptWithinLimit(
            [
              String(payload.systemPromptPrefix || '').trim(),
              userPrompt,
              payload.negativePrompt ? `Negative prompt: ${payload.negativePrompt}` : '',
            ].filter(Boolean).join('\n\n'),
            'prompt image generation',
            payload.serverId,
          );
      const referenceImages = Array.isArray(payload.referenceImages)
        ? payload.referenceImages
            .filter((value): value is string => Boolean(value))
            .slice(0, uploadReferencesToTst ? (isUserOnlyPrompt ? 5 : 4) : 8)
        : [];
      const uploadedUrls = uploadReferencesToTst
        ? await Promise.all(referenceImages.map((source) => uploadImageToTst(source)))
        : referenceImages;
      const providerPayload: Record<string, unknown> = {
        prompt: providerPrompt,
        model: payload.modelId,
      };

      if (uploadedUrls.length > 0) providerPayload.img_url = uploadedUrls.length === 1 ? uploadedUrls[0] : uploadedUrls;
      if (payload.resolution) {
        providerPayload.resolution = getEffectiveImageGenerationResolution(
          payload.modelId,
          payload.speed,
          payload.resolution,
        )?.toLowerCase() || payload.resolution.toLowerCase();
      }
      if (payload.aspectRatio) providerPayload.aspect_ratio = payload.aspectRatio;
      if (payload.quality) providerPayload.quality = payload.quality;
      if (payload.speed) providerPayload.speed = payload.speed;
      if (payload.serverId) providerPayload.server_id = payload.serverId;
      if (payload.providerMode) providerPayload.provider_mode = payload.providerMode;

      return providerPayload;
    }

    case 'image_edit_recipe_v1': {
      const providerPrompt = await prepareDirectPromptWithinLimit(payload.prompt, 'image editing', payload.serverId);
      const uploadedUrl = await uploadImageToTst(payload.sourceImage);
      const providerPayload: Record<string, unknown> = {
        prompt: providerPrompt,
        model: payload.modelId,
        img_url: uploadedUrl,
      };

      if (payload.resolution) providerPayload.resolution = payload.resolution.toLowerCase();
      if (payload.aspectRatio) providerPayload.aspect_ratio = payload.aspectRatio;
      if (payload.speed) providerPayload.speed = payload.speed;
      if (payload.serverId) providerPayload.server_id = payload.serverId;
      if (payload.providerMode) providerPayload.provider_mode = payload.providerMode;

      return providerPayload;
    }

    case 'video_generate_recipe_v1': {
      const isMaxH3 = payload.provider === 'maxh3';
      let providerPrompt: string;
      if (isMaxH3) {
        // MaxH3 (especially MiniMax H3 Max reference mode) supports up to 20,000 chars natively
        // and expects clean "Image 1", "Image 2", "Video 1", "Audio 1" references directly —
        // do NOT wrap with TST keyframe mapping or truncate/rewrite via TST prompt limiter.
        const rawMaxH3Prompt = String(payload.prompt || '').trim() || 'Create a cinematic video';
        providerPrompt = rawMaxH3Prompt
          .replace(/@image(\d+)\b/gi, 'Image $1')
          .replace(/@video(\d+)\b/gi, 'Video $1')
          .replace(/@audio(\d+)\b/gi, 'Audio $1')
          .slice(0, 20000);
      } else {
        const resolvedVideoPrompt = resolveReferenceMentionsForVideoPrompt(
          payload.prompt || 'Create a cinematic video',
          { mode: 'video', hasCharacterImage: Boolean(payload.keyframeImage) },
        );
        providerPrompt = await prepareDirectPromptWithinLimit(
          resolvedVideoPrompt || 'Create a cinematic video',
          'video generation',
        );
      }
      const providerPayload: Record<string, unknown> = {
        prompt: providerPrompt,
        model: payload.modelId,
        duration: payload.duration,
      };

      if (isMaxH3) providerPayload.provider = 'maxh3';
      if (payload.mode) providerPayload.mode = payload.mode;
      if (payload.resolution) providerPayload.resolution = isMaxH3 ? payload.resolution : payload.resolution.toLowerCase();
      if (payload.fps) providerPayload.fps = payload.fps;
      if (payload.aspectRatio) providerPayload.aspect_ratio = payload.aspectRatio;
      if (payload.promptExpansionMode) providerPayload.prompt_expansion_mode = payload.promptExpansionMode;
      if (payload.speed) providerPayload.speed = payload.speed;
      if (payload.serverId) providerPayload.server_id = payload.serverId;
      if (payload.providerMode) providerPayload.provider_mode = payload.providerMode;
      if (typeof payload.audio === 'boolean') providerPayload.audio = payload.audio;
      if (payload.referenceImageUrls?.length) providerPayload.reference_image_urls = payload.referenceImageUrls;
      if (payload.referenceVideoUrls?.length) providerPayload.reference_video_urls = payload.referenceVideoUrls;
      if (payload.referenceAudioUrls?.length) providerPayload.reference_audio_urls = payload.referenceAudioUrls;
      if (payload.keyframeImage) {
        const keyframeUrl = isMaxH3 || !uploadReferencesToTst || isHttpUrl(payload.keyframeImage)
          ? String(payload.keyframeImage).trim()
          : await uploadImageToTst(payload.keyframeImage);
        providerPayload.img_url = keyframeUrl;
        providerPayload.image_url = keyframeUrl;
        if (payload.endFrameImage) {
          const endFrameUrl = isMaxH3 || !uploadReferencesToTst || isHttpUrl(payload.endFrameImage)
            ? String(payload.endFrameImage).trim()
            : await uploadImageToTst(payload.endFrameImage);
          providerPayload.end_image_url = endFrameUrl;
          providerPayload.image_urls = [keyframeUrl, endFrameUrl];
        }
        if (!isMaxH3 && payload.modelId === 'kling-2.5-turbo') {
          providerPayload.mode = 'i2v';
        }
      } else if (isMaxH3 && payload.endFrameImage) {
        providerPayload.end_image_url = String(payload.endFrameImage).trim();
      }

      return providerPayload;
    }

    case 'motion_generate_recipe_v1': {
      const resolvedMotionPrompt = payload.prompt?.trim()
        ? resolveReferenceMentionsForVideoPrompt(payload.prompt, {
            mode: 'motion',
            hasCharacterImage: Boolean(payload.characterImage),
            hasMotionVideo: Boolean(payload.motionVideoDataUrl),
          })
        : '';
      const providerPrompt = resolvedMotionPrompt
        ? await prepareDirectPromptWithinLimit(resolvedMotionPrompt, 'motion generation')
        : '';
      const [characterImageUrl, motionVideoUrl] = await Promise.all([
        uploadImageToTst(payload.characterImage),
        uploadVideoToTst(payload.motionVideoDataUrl),
      ]);
      await Promise.all([
        assertTstUploadedMediaReady(characterImageUrl, 'image'),
        assertTstUploadedMediaReady(motionVideoUrl, 'video'),
      ]);

      const providerPayload: Record<string, unknown> = {
        model: payload.modelId,
        mode: String(payload.resolution || '').trim().toLowerCase() === '1080p' ? 'pro' : 'std',
        background_source: 'input_image',
        count: 1,
        character_image_url: characterImageUrl,
        motion_video_url: motionVideoUrl,
      };

      if (providerPrompt) providerPayload.prompt = providerPrompt;
      if (payload.serverId) providerPayload.server_id = payload.serverId;
      if (typeof payload.motionVideoDurationSeconds === 'number' && Number.isFinite(payload.motionVideoDurationSeconds)) {
        providerPayload.duration = payload.motionVideoDurationSeconds;
      }

      return providerPayload;
    }

    default:
      return payload;
  }
};

// Keep provider preparation entry points explicit. TST owns its upload flow;
// Gommo keeps the application's original HTTP media URLs and lets its adapter
// serialize them as subjects/images according to the Gommo contract.
export const prepareTstProviderPayloadFromQueueRecipe = (payload: QueueRecipePayload) =>
  prepareProviderPayloadFromQueueRecipe(payload, { uploadReferencesToTst: true });

// GPTi2 accepts the original HTTPS reference URLs and user prompt directly.
// Do not run the TST/Vertex director preparation path for this provider.
export const prepareGpti2ProviderPayloadFromQueueRecipe = (payload: QueueRecipePayload) => {
  if (payload.recipeType === 'image_generate_recipe_v1') {
    const imagePayload = payload as ImageGenerateRecipePayload;
    const references = getImageRenderReferenceSources(imagePayload);
    return Promise.resolve({
      model: imagePayload.modelId,
      prompt: resolveReferenceMentionsForImagePrompt(
        String(imagePayload.userPromptInput || imagePayload.prompt || '').trim(),
        imagePayload,
      ),
      img_url: references,
      resolution: imagePayload.resolution?.toLowerCase(),
      aspect_ratio: imagePayload.aspectRatio,
      quality: imagePayload.quality,
      speed: imagePayload.speed,
    });
  }
  if (payload.recipeType === 'prompt_image_generate_recipe_v1') {
    return Promise.resolve({
      model: payload.modelId,
      prompt: String(payload.prompt || '').trim(),
      img_url: (payload.referenceImages || []).filter(Boolean),
      resolution: payload.resolution?.toLowerCase(),
      aspect_ratio: payload.aspectRatio,
      quality: payload.quality,
      speed: payload.speed,
    });
  }
  throw new Error(`GPTI2_UNSUPPORTED_RECIPE: ${payload.recipeType}`);
};

export const prepareGommoProviderPayloadFromQueueRecipe = (payload: QueueRecipePayload) => {
  if (payload.recipeType === 'motion_generate_recipe_v1') {
    const resolvedMotionPrompt = payload.prompt?.trim()
      ? resolveReferenceMentionsForVideoPrompt(payload.prompt, {
          mode: 'motion',
          hasCharacterImage: Boolean(payload.characterImage),
          hasMotionVideo: Boolean(payload.motionVideoDataUrl),
        })
      : '';
    return Promise.resolve({
      model: payload.modelId,
      prompt: resolvedMotionPrompt,
      resolution: payload.resolution?.toLowerCase(),
      provider_mode: payload.providerMode,
      config_key: payload.pricingOptionId,
      duration: payload.motionVideoDurationSeconds,
      background_source: payload.backgroundSource || 'input_image',
      character_image_url: payload.characterImage,
      motion_video_url: payload.motionVideoDataUrl,
    });
  }
  if (!['image_generate_recipe_v1', 'prompt_image_generate_recipe_v1', 'video_generate_recipe_v1'].includes(payload.recipeType)) {
    throw new Error(`GOMMO_UNSUPPORTED_RECIPE: ${payload.recipeType}`);
  }
  return prepareProviderPayloadFromQueueRecipe(payload, { uploadReferencesToTst: false });
};
