import crypto from 'crypto';
import { getMaxH3ApiKey } from './_secrets';
import { getMaxH3ModelSpec, isMaxH3VideoModel, MAXH3_VIDEO_MODEL_SPECS } from '../../shared/maxh3Models';

const MAXH3_BASE = 'https://maxh3.shop';
const MAXH3_TIMEOUT_MS = 60_000;
const MAXH3_UPLOAD_TIMEOUT_MS = 90_000;
const MAXH3_MODELS_TTL_MS = 5 * 60_000;

let modelsCache: { fetchedAt: number; data: any[] } | null = null;

const key = () => getMaxH3ApiKey();
export const isMaxH3Configured = () => Boolean(key());
export { isMaxH3VideoModel };

const assertConfigured = () => {
  if (!key()) {
    throw new Error('MAXH3_NOT_CONFIGURED: Missing MAXH3_API_KEY environment variable');
  }
};

const parseMaxH3Error = async (response: Response) => {
  const body = await response.json().catch(() => ({}));
  const errObj = body?.error;
  const code = errObj?.code ? `[${errObj.code}] ` : '';
  const field = errObj?.field ? ` (${errObj.field})` : '';
  const msg = errObj?.message || body?.message || `${response.status} ${response.statusText}`;
  return `${code}${msg}${field}`.trim();
};

const maxh3Fetch = async (path: string, init: RequestInit = {}, timeoutMs = MAXH3_TIMEOUT_MS) => {
  assertConfigured();
  const response = await fetch(`${MAXH3_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key()}`,
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`MAXH3_ERROR: ${await parseMaxH3Error(response)}`);
  }
  return response;
};

export const fetchMaxH3Models = async (forceRefresh = false) => {
  if (!isMaxH3Configured()) {
    return MAXH3_VIDEO_MODEL_SPECS.map((spec) => ({
      id: spec.id,
      name: spec.name,
      perVideo: null,
      spec,
    }));
  }
  if (!forceRefresh && modelsCache && Date.now() - modelsCache.fetchedAt < MAXH3_MODELS_TTL_MS) {
    return modelsCache.data;
  }
  const response = await maxh3Fetch('/v1/models');
  const json = await response.json().catch(() => ({}));
  const rawList = Array.isArray(json?.models) ? json.models : Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
  modelsCache = { fetchedAt: Date.now(), data: rawList };
  return rawList;
};

const inferExtensionFromMime = (mime: string, fallback = 'bin') => {
  const lower = String(mime || '').toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('quicktime') || lower.includes('mov')) return 'mov';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  return fallback;
};

const inferExtensionFromUrl = (url: string, fallback = 'bin') => {
  try {
    const pathname = new URL(url).pathname;
    const match = /\.([a-z0-9]{2,5})$/i.exec(pathname);
    return match ? match[1].toLowerCase() : fallback;
  } catch {
    return fallback;
  }
};

export const uploadMediaToMaxH3 = async (sourceUrl: string, fallbackBaseName = 'media', fallbackExt = 'jpg') => {
  const trimmed = String(sourceUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('upl_')) return trimmed;
  const relUploadMatch = trimmed.match(/^\/files\/(upl_[a-zA-Z0-9_-]+)$/);
  if (relUploadMatch) return relUploadMatch[1];
  const fullUploadMatch = trimmed.match(/^https:\/\/maxh3\.shop\/files\/(upl_[a-zA-Z0-9_-]+)$/);
  if (fullUploadMatch) return fullUploadMatch[1];

  let buffer: Buffer;
  let contentType = 'application/octet-stream';
  if (trimmed.startsWith('data:')) {
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) throw new Error('MAXH3_ERROR: Invalid data URL media payload');
    contentType = match[1];
    buffer = Buffer.from(match[2], 'base64');
  } else {
    const downloadRes = await fetch(trimmed, { signal: AbortSignal.timeout(45_000) });
    if (!downloadRes.ok) {
      throw new Error(`MAXH3_ERROR: Cannot download reference media (${downloadRes.status})`);
    }
    contentType = downloadRes.headers.get('content-type') || 'application/octet-stream';
    buffer = Buffer.from(await downloadRes.arrayBuffer());
  }

  const ext = inferExtensionFromMime(contentType, inferExtensionFromUrl(trimmed, fallbackExt));
  const filename = `${fallbackBaseName}.${ext}`;
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(buffer)], { type: contentType }), filename);

  const response = await maxh3Fetch('/v1/uploads', { method: 'POST', body: form }, MAXH3_UPLOAD_TIMEOUT_MS);
  const data = await response.json().catch(() => ({}));
  const uploadId = String(data?.id || '').trim();
  if (!uploadId) {
    throw new Error(`MAXH3_ERROR: /v1/uploads did not return file id: ${JSON.stringify(data)}`);
  }
  return uploadId;
};

const toStringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => String(item || '').trim()).filter(Boolean) : [];

export const submitMaxH3Job = async (payload: Record<string, unknown>) => {
  assertConfigured();
  const recipe =
    payload.__recipePayload && typeof payload.__recipePayload === 'object'
      ? (payload.__recipePayload as Record<string, unknown>)
      : payload;

  const modelId = String(payload.model || payload.modelId || recipe.model || recipe.modelId || '').trim().toLowerCase();
  if (!isMaxH3VideoModel(modelId)) {
    throw new Error(`MAXH3_MODEL_UNSUPPORTED: ${modelId || '(empty)'}`);
  }
  const spec = getMaxH3ModelSpec(modelId);
  const rawPrompt = String(payload.prompt || recipe.prompt || '').trim();
  if (!rawPrompt && !spec.promptOptional) {
    throw new Error('MAXH3_ERROR: prompt is required');
  }
  const prompt = rawPrompt
    .replace(/@image(\d+)\b/gi, 'Image $1')
    .replace(/@video(\d+)\b/gi, 'Video $1')
    .replace(/@audio(\d+)\b/gi, 'Audio $1');

  const mode = String(payload.mode || recipe.mode || (modelId === 'minimax-h3-motion' ? 'reference' : '')).trim().toLowerCase() as 'text' | 'image' | 'reference' | '';
  const rawImageUrl = String(payload.image_url || payload.img_url || recipe.keyframeImage || '').trim();
  const rawMiddleImageUrl = String(payload.middle_image_url || recipe.middleFrameImage || '').trim();
  const rawMiddleFrameTime = payload.middle_frame_time ?? recipe.middleFrameTime;
  const rawEndImageUrl = String(payload.end_image_url || recipe.endFrameImage || '').trim();
  const rawRefImages = toStringList(payload.reference_image_urls ?? recipe.referenceImageUrls);
  const rawRefVideos = toStringList(payload.reference_video_urls ?? recipe.referenceVideoUrls);
  const rawRefAudios = toStringList(payload.reference_audio_urls ?? recipe.referenceAudioUrls);

  const body: Record<string, unknown> = {
    model: modelId,
  };
  if (prompt) {
    body.prompt = prompt.slice(0, spec.promptMaxChars);
  }

  if (mode) {
    body.mode = mode;
  }

  const rawDuration = payload.duration ?? recipe.duration;
  if (rawDuration !== undefined && rawDuration !== null && String(rawDuration).trim() !== '') {
    const durStr = String(rawDuration).trim().toLowerCase().replace(/s$/, '');
    body.duration = durStr === 'auto' ? 'auto' : Number(durStr) || durStr;
  }

  const rawResolution = String(payload.resolution || recipe.resolution || '').trim();
  if (rawResolution && spec.resolutions.length > 0) {
    body.resolution = rawResolution;
  }

  const rawFps = payload.fps ?? recipe.fps;
  if (rawFps !== undefined && rawFps !== null && spec.fpsOptions?.length) {
    body.fps = Number(rawFps);
  }

  const rawPromptExpansion = String(
    payload.prompt_expansion_mode || payload.promptExpansionMode || recipe.promptExpansionMode || '',
  ).trim().toLowerCase();
  if (
    spec.promptExpansionModes?.includes(rawPromptExpansion as 'disabled' | 'balanced' | 'quality')
  ) {
    body.prompt_expansion_mode = rawPromptExpansion;
  }

  const rawAspectRatio = String(payload.aspect_ratio || payload.aspectRatio || recipe.aspectRatio || '').trim();
  const allowAspectRatio =
    modelId === 'minimax-h3-max' || modelId === 'minimax-h3-motion'
      ? mode === 'reference' || mode === 'text'
      : !spec.aspectRatioOnlyInTextMode || mode === 'text' || (!rawImageUrl && !rawRefImages.length);
  if (rawAspectRatio && rawAspectRatio.toLowerCase() !== 'auto' && allowAspectRatio) {
    body.aspect_ratio = rawAspectRatio;
  }

  if (mode !== 'text') {
    const isReferenceMode = spec.supportsReferenceFiles && (mode === 'reference' || rawRefImages.length > 0 || rawRefVideos.length > 0 || rawRefAudios.length > 0);
    if (isReferenceMode) {
      const cappedImages = rawRefImages.slice(0, spec.maxReferenceImages);
      const cappedVideos = rawRefVideos.slice(0, spec.maxReferenceVideos);
      const cappedAudios = rawRefAudios.slice(0, spec.maxReferenceAudios);
      if (cappedImages.length + cappedVideos.length + cappedAudios.length === 0) {
        throw new Error('MAXH3_ERROR: Chế độ nhiều ảnh mẫu (reference) cần ít nhất 1 tệp mẫu.');
      }
      if (cappedAudios.length > 0 && cappedImages.length + cappedVideos.length === 0) {
        throw new Error('MAXH3_ERROR: Khi có âm thanh mẫu cần kèm ít nhất 1 ảnh hoặc video mẫu.');
      }
      if (cappedImages.length + cappedVideos.length + cappedAudios.length > spec.maxReferenceFiles) {
        throw new Error(`MAXH3_ERROR: Tổng số tệp mẫu vượt quá giới hạn tối đa ${spec.maxReferenceFiles} tệp.`);
      }
    }
    if (rawImageUrl) {
      body.image_url = await uploadMediaToMaxH3(rawImageUrl, 'start-frame', 'jpg');
    }
    if (rawEndImageUrl && spec.supportsEndFrame) {
      body.end_image_url = await uploadMediaToMaxH3(rawEndImageUrl, 'end-frame', 'jpg');
    }
    if (isReferenceMode) {
      if (rawMiddleImageUrl && spec.supportsMiddleFrame) {
        body.middle_image_url = await uploadMediaToMaxH3(rawMiddleImageUrl, 'middle-frame', 'jpg');
        const midTime = Number(rawMiddleFrameTime);
        const durNum = Number(body.duration);
        if (Number.isFinite(midTime) && midTime > 0 && (!Number.isFinite(durNum) || midTime < durNum)) {
          body.middle_frame_time = midTime;
        }
      }
      if (rawRefImages.length) {
        body.reference_image_urls = await Promise.all(
          rawRefImages.slice(0, spec.maxReferenceImages).map((url, idx) => uploadMediaToMaxH3(url, `ref-image-${idx + 1}`, 'jpg')),
        );
      }
      if (rawRefVideos.length) {
        body.reference_video_urls = await Promise.all(
          rawRefVideos.slice(0, spec.maxReferenceVideos).map((url, idx) => uploadMediaToMaxH3(url, `ref-video-${idx + 1}`, 'mp4')),
        );
      }
      if (rawRefAudios.length) {
        body.reference_audio_urls = await Promise.all(
          rawRefAudios.slice(0, spec.maxReferenceAudios).map((url, idx) => uploadMediaToMaxH3(url, `ref-audio-${idx + 1}`, 'mp3')),
        );
      }
    }
  }

  const idempotencyKey = `audition-${crypto.randomUUID()}`;
  const response = await maxh3Fetch('/v1/videos', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  const jobId = String(data?.id || '').trim();
  if (!jobId) {
    throw new Error(`MAXH3_ERROR: /v1/videos did not return id: ${JSON.stringify(data)}`);
  }

  return {
    jobId,
    provider: 'maxh3' as const,
    providerStartedAt: new Date().toISOString(),
  };
};

export const pollMaxH3Job = async (jobId: string) => {
  const response = await maxh3Fetch(`/v1/videos/${encodeURIComponent(jobId)}`, { method: 'GET' });
  const data = await response.json().catch(() => ({}));
  const status = String(data?.status || '').trim().toLowerCase();

  if (status === 'completed' || status === 'succeeded' || status === 'done') {
    return {
      status: 'completed',
      result: `maxh3://${jobId}`,
      progress: 100,
    };
  }
  if (status === 'failed' || status === 'error' || status === 'cancelled' || status === 'canceled') {
    const errMsg = data?.error?.message || data?.error || data?.message || 'MaxH3 video generation failed';
    return {
      status: 'failed',
      error: typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg),
    };
  }

  return {
    status: 'processing',
    progress: status === 'in_progress' ? 65 : 25,
    queue_position: data?.queue_position,
    eta_seconds: data?.eta_seconds,
  };
};

export const downloadMaxH3VideoContent = async (jobId: string) => {
  const response = await maxh3Fetch(`/v1/videos/${encodeURIComponent(jobId)}/content`, { method: 'GET' }, 120_000);
  const contentType = response.headers.get('content-type') || 'video/mp4';
  const buffer = Buffer.from(await response.arrayBuffer());
  return { buffer, contentType };
};
