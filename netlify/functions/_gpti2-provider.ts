
import sharp from 'sharp';

const GPTI2_BASE = 'https://gpti2.store/v1';
// GPT Image 2.5/2.6 are synchronous and Sunburst is explicitly the slower model.
// Keep the full provider window; retrying a timed-out synchronous request is
// unsafe because the provider may have accepted it before the response was lost.
const GPTI2_TIMEOUT_MS = 295_000;
const GPTI2_REFERENCE_TIMEOUT_MS = 30_000;
const MODEL_ALIASES: Record<string, string> = { 'image-gpt-2': 'gpt-image-2', 'nano-banana-2.1': 'nano-banana-2' };
const ALLOWED_MODELS = new Set(['gpt-image-2', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst', 'nano-banana-2', 'nano-banana-3', 'nano-banana-pro']);
const NANO_ASPECT_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3']);
const MAX_NANO_REFERENCE_IMAGES = 8;
const NANO_OUTPUT_RESOLUTION = '2K';

import { getGpti2ApiKey } from './_secrets';

const key = () => getGpti2ApiKey();
const normalize = (value: unknown) => String(value || '').trim().toLowerCase();
const assertConfigured = () => { if (!key()) throw new Error('GPTI2_NOT_CONFIGURED: Missing GPTI2_API_KEY environment variable'); };
const parseError = async (response: Response) => {
  const body = await response.json().catch(() => ({}));
  const detail = body?.error?.message || body?.error || body?.message || `${response.status} ${response.statusText}`;
  return typeof detail === 'string' ? detail : JSON.stringify(detail);
};
const request = async (path: string, init: RequestInit = {}) => {
  assertConfigured();
  const startedAt = Date.now();
  console.log('[gpti2] HTTP request started', { path, method: init.method || 'GET' });
  let response: Response;
  try {
    response = await fetch(`${GPTI2_BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${key()}`, ...(init.headers || {}) },
      signal: AbortSignal.timeout(GPTI2_TIMEOUT_MS),
    });
  } catch (error) {
    console.error('[gpti2] HTTP request failed before response', {
      path,
      elapsedMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
  console.log('[gpti2] HTTP response received', { path, status: response.status, elapsedMs: Date.now() - startedAt });
  if (!response.ok) throw new Error(`GPTI2_ERROR: ${await parseError(response)}`);
  return response.json();
};

const recipe = (payload: Record<string, unknown>) =>
  payload.__recipePayload && typeof payload.__recipePayload === 'object'
    ? payload.__recipePayload as Record<string, unknown>
    : payload;
const modelOf = (payload: Record<string, unknown>) => {
  const requestedModel = normalize(payload.model || payload.modelId || recipe(payload).model || recipe(payload).modelId);
  const model = MODEL_ALIASES[requestedModel]
    || ({ 'image-gpt-2.5-flare': 'gpt-image-2.5-flare', 'image-gpt-2.5-sunburst': 'gpt-image-2.5-sunburst', 'image-gpt-2.6-flare': 'gpt-image-2.6-flare', 'image-gpt-2.6-sunburst': 'gpt-image-2.6-sunburst' } as Record<string, string>)[requestedModel]
    || requestedModel;
  if (!ALLOWED_MODELS.has(model)) throw new Error(`GPTI2_MODEL_UNSUPPORTED: ${model || '(empty)'}`);
  return model;
};
const promptOf = (payload: Record<string, unknown>) => String(payload.prompt || payload.userPromptInput || recipe(payload).prompt || '').trim();
const sourcesOf = (payload: Record<string, unknown>) => {
  const r = recipe(payload);
  const values = r.imageUrls || r.inputUrls || r.image_urls || payload.image_urls || payload.img_url || payload.image_url;
  return (Array.isArray(values) ? values : values ? [values] : []).map((v) => String(v || '').trim()).filter((v) => /^https?:\/\//i.test(v));
};
const qualityOf = (payload: Record<string, unknown>) => String(payload.quality || payload.speed || recipe(payload).quality || 'low');
const ratioOf = (payload: Record<string, unknown>) => String(
  payload.aspect_ratio || payload.aspectRatio || recipe(payload).aspect_ratio || recipe(payload).aspectRatio || '1:1',
);
const SIZE_BY_RESOLUTION_AND_RATIO: Record<string, Record<string, string>> = {
  '1K': {
    '1:1': '1024x1024', '16:9': '1280x720', '9:16': '720x1280', '4:3': '1024x768',
    '3:4': '768x1024', '3:2': '1536x1024', '2:3': '1024x1536', '21:9': '1280x544',
  },
  '2K': {
    '1:1': '1536x1536', '16:9': '2560x1440', '9:16': '1440x2560', '4:3': '2048x1536',
    '3:4': '1536x2048', '3:2': '2400x1600', '2:3': '1600x2400', '21:9': '2560x1088',
  },
  '4K': {
    '1:1': '2048x2048', '16:9': '3840x2160', '9:16': '2160x3840', '4:3': '3200x2400',
    '3:4': '2400x3200', '3:2': '3360x2240', '2:3': '2240x3360', '21:9': '3840x1632',
  },
};
const sizeOf = (payload: Record<string, unknown>) => {
  const value = String(payload.size || payload.resolution || recipe(payload).size || '1K').trim().toUpperCase();
  return SIZE_BY_RESOLUTION_AND_RATIO[value]?.[ratioOf(payload)] || value;
};

export const assertGpti2ImagePlan = (payload: Record<string, unknown>) => {
  const model = modelOf(payload);
  const aspectRatio = ratioOf(payload);
  if (model.startsWith('nano-banana')) {
    if (!NANO_ASPECT_RATIOS.has(aspectRatio)) throw new Error(`GPTI2_NANO_ASPECT_RATIO_UNSUPPORTED: ${aspectRatio}`);
    return { model, resolution: NANO_OUTPUT_RESOLUTION, quality: null, aspectRatio };
  }
  const resolution = String(payload.size || payload.resolution || recipe(payload).size || '1K').trim().toUpperCase();
  const quality = qualityOf(payload).trim().toLowerCase();
  if (!SIZE_BY_RESOLUTION_AND_RATIO[resolution]?.[aspectRatio]) throw new Error(`GPTI2_RESOLUTION_OR_ASPECT_RATIO_UNSUPPORTED: ${resolution} ${aspectRatio}`);
  if (!['low', 'medium', 'high'].includes(quality)) throw new Error(`GPTI2_QUALITY_UNSUPPORTED: ${quality}`);
  return { model, resolution, quality, aspectRatio };
};

const dataUrl = (value: unknown) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  // GPTi2 returns either b64_json or a temporary HTTPS result URL. Only the
  // former may be wrapped as a data URL; corrupting the latter prevents R2
  // from downloading and publishing an otherwise successful provider result.
  if (raw.startsWith('data:') || /^https?:\/\//i.test(raw)) return raw;
  return `data:image/png;base64,${raw}`;
};
const extractUrl = (data: any) => {
  const preferredKeys = ['b64_json', 'image_url', 'imageUrl', 'result_url', 'resultUrl', 'output_url', 'outputUrl', 'url', 'result', 'output', 'image'];
  const visit = (value: unknown, depth = 0): string => {
    if (depth > 6 || value == null) return '';
    if (typeof value === 'string') {
      const normalized = value.trim();
      if (/^https?:\/\//i.test(normalized) || normalized.startsWith('data:image/') || /^[A-Za-z0-9+/=\r\n]{128,}$/.test(normalized)) {
        return dataUrl(normalized);
      }
      return '';
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = visit(item, depth + 1);
        if (found) return found;
      }
      return '';
    }
    if (typeof value !== 'object') return '';
    const object = value as Record<string, unknown>;
    for (const key of preferredKeys) {
      const found = visit(object[key], depth + 1);
      if (found) return found;
    }
    for (const [key, child] of Object.entries(object)) {
      if (/prompt|status|message|error|model|usage|id/i.test(key)) continue;
      const found = visit(child, depth + 1);
      if (found) return found;
    }
    return '';
  };
  return visit(data);
};

const normalizeReferenceImage = async (source: string, index: number) => {
  const startedAt = Date.now();
  let response: Response;
  try {
    response = await fetch(source, { signal: AbortSignal.timeout(GPTI2_REFERENCE_TIMEOUT_MS) });
  } catch (error) {
    throw new Error(`GPTI2_ERROR: Reference image ${index + 1} download timed out or failed after ${Date.now() - startedAt}ms.`);
  }
  if (!response.ok) throw new Error(`GPTI2_ERROR: Cannot download reference image ${index + 1}`);

  const input = Buffer.from(await response.arrayBuffer());
  try {
    const image = sharp(input, { failOn: 'error' });
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height) throw new Error('missing dimensions');

    const normalized = image
      .rotate()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true });
    if (metadata.hasAlpha) {
      return {
        blob: new Blob([await normalized.png({ compressionLevel: 9 }).toBuffer()], { type: 'image/png' }),
        filename: `reference-${index + 1}.png`,
      };
    }
    return {
      blob: new Blob([await normalized.jpeg({ quality: 90, mozjpeg: true }).toBuffer()], { type: 'image/jpeg' }),
      filename: `reference-${index + 1}.jpg`,
    };
  } catch {
    throw new Error(`GPTI2_ERROR: Reference image #${index + 1} could not be decoded or normalized.`);
  }
};

const buildNanoRequest = (prompt: string, model: string, aspectRatio: string) => ({
  request: { prompt, model, aspect_ratio: aspectRatio },
  // Nano Banana always renders at 2K. The UI resolution stays selectable for
  // consistency, but must never be forwarded as size/resolution/quality.
  outputResolution: NANO_OUTPUT_RESOLUTION,
});

export const isGpti2Configured = () => Boolean(key());
export const isGpti2Model = (modelId: unknown) => ALLOWED_MODELS.has(MODEL_ALIASES[normalize(modelId)] || normalize(modelId));

export const submitGpti2Job = async (queueKind: string, payload: Record<string, unknown>) => {
  const plan = assertGpti2ImagePlan(payload);
  const model = plan.model;
  const prompt = promptOf(payload);
  if (!prompt) throw new Error('GPTI2_ERROR: prompt is required');
  const sources = sourcesOf(payload);
  if (model.startsWith('nano-banana')) {
    const aspectRatio = ratioOf(payload);
    if (!NANO_ASPECT_RATIOS.has(aspectRatio)) {
      throw new Error(`GPTI2_NANO_ASPECT_RATIO_UNSUPPORTED: ${aspectRatio}`);
    }
    if (sources.length > MAX_NANO_REFERENCE_IMAGES) {
      throw new Error(`GPTI2_NANO_TOO_MANY_REFERENCES: maximum is ${MAX_NANO_REFERENCE_IMAGES}`);
    }
    const nanoRequest = buildNanoRequest(prompt.slice(0, 4000), model, aspectRatio);
    let init: RequestInit;
    if (sources.length) {
      const form = new FormData(); form.set('prompt', nanoRequest.request.prompt); form.set('model', nanoRequest.request.model); form.set('aspect_ratio', nanoRequest.request.aspect_ratio);
      for (const [index, source] of sources.entries()) {
        const normalized = await normalizeReferenceImage(source, index);
        form.append('image', normalized.blob, normalized.filename);
      }
      init = { method: 'POST', body: form };
    } else {
      init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nanoRequest.request) };
    }
    const data = await request(sources.length ? '/images/nano/edits' : '/images/nano/generations', init);
    const id = String(data?.id || '').trim();
    if (!id) throw new Error('GPTI2_ERROR: Nano endpoint did not return job id');
    return { jobId: id, provider: 'gpti2' as const, providerStartedAt: new Date().toISOString() };
  }
  if (sources.length) {
    const form = new FormData();
    form.set('prompt', prompt); form.set('model', model); form.set('size', sizeOf(payload)); form.set('quality', qualityOf(payload));
    for (const [index, source] of sources.entries()) {
      const normalized = await normalizeReferenceImage(source, index);
      form.append('image[]', normalized.blob, normalized.filename);
    }
    const data = await request('/images/edits', { method: 'POST', body: form });
    const result = extractUrl(data);
    if (!result) throw new Error('GPTI2_ERROR: edit endpoint returned no image');
    return { jobId: 'inline', inlineResult: result, provider: 'gpti2' as const, providerStartedAt: new Date().toISOString() };
  }
  const data = await request('/images/generations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, size: sizeOf(payload), quality: qualityOf(payload), n: 1 }),
  });
  const result = extractUrl(data);
  if (!result) throw new Error('GPTI2_ERROR: generation endpoint returned no image');
  return { jobId: 'inline', inlineResult: result, provider: 'gpti2' as const, providerStartedAt: new Date().toISOString() };
};

export const pollGpti2Job = async (jobId: string, inlineResult?: string) => {
  if (inlineResult) return { status: 'completed', result: inlineResult };
  const data = await request(`/images/nano/${encodeURIComponent(jobId)}`);
  const status = normalize(data?.status);
  const result = data?.data?.[0]?.url || data?.data?.[0]?.taiUrl || data?.data?.[0]?.b64_json;
  if (['succeeded', 'success', 'completed', 'done'].includes(status) && result) return { status: 'completed', result: dataUrl(result), progress: 100 };
  if (['failed', 'error', 'cancelled', 'canceled', 'interrupted'].includes(status)) return { status: 'failed', error: data?.error || 'GPTi2 job failed' };
  return { status: 'processing', progress: status === 'running' ? 70 : 40 };
};

export const cancelGpti2Job = async () => false;

// Direct editor jobs share the GPTi2 queue provider and always use GPT Image 2
// so source-image edits follow the synchronous GPTi2 image-edit contract.
export const runGpti2ImageEdit = async (params: {
  sourceImage: string;
  instruction: string;
  modelId?: string;
  aspectRatio?: string;
}) => {
  if (!/^https?:\/\//i.test(params.sourceImage)) {
    throw new Error('GPTI2_ERROR: Direct image editing requires an uploaded HTTPS source image.');
  }
  const submission = await submitGpti2Job('image_generate', {
    model: params.modelId || 'gpt-image-2.5-flare',
    prompt: params.instruction,
    image_urls: [params.sourceImage],
    aspect_ratio: params.aspectRatio || '1:1',
  });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const state = await pollGpti2Job(submission.jobId, submission.inlineResult);
    if (state.status === 'completed' && state.result) return state.result;
    if (state.status === 'failed') throw new Error(`GPTI2_ERROR: ${state.error || 'GPT Image 2 edit failed'}`);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error('GPTI2_ERROR: GPT Image 2 edit timed out.');
};
