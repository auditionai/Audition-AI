import {
  appendLog, claimJob, compactWorkerPayload, enqueueDelayed, envText, isAuthorizedWorkerRequest, isJobId,
  jobState, json, mimeTypeToExtension, notifyTelegramJob, payloadObject, rpc, updateJob,
} from './_queue-shared.js';

const MAXH3_PROVIDERS = new Set(['maxh3_video']);
const MAXH3_BASE = 'https://maxh3.shop';
const MAXH3_POLL_INTERVAL_SECONDS = 5;
const MAXH3_TIMEOUT_MS = 60_000;
const MAXH3_UPLOAD_TIMEOUT_MS = 90_000;

const MAXH3_SPECS = {
  'minimax-h3-max': {
    promptMaxChars: 20000,
    supportsEndFrame: true,
    supportsMiddleFrame: true,
    supportsReferenceFiles: true,
    maxReferenceFiles: 12,
    maxReferenceImages: 9,
    maxReferenceVideos: 3,
    maxReferenceAudios: 3,
    hasResolutions: true,
    hasFps: false,
    aspectRatioOnlyInTextMode: true,
  },
  'minimax-h3-max-turbo': {
    promptMaxChars: 20000,
    supportsEndFrame: true,
    supportsMiddleFrame: false,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    hasResolutions: true,
    hasFps: false,
    aspectRatioOnlyInTextMode: true,
  },
  'minimax-h3-motion': {
    promptMaxChars: 1500,
    promptOptional: true,
    supportsEndFrame: false,
    supportsMiddleFrame: false,
    supportsReferenceFiles: true,
    maxReferenceFiles: 2,
    maxReferenceImages: 1,
    maxReferenceVideos: 1,
    maxReferenceAudios: 0,
    hasResolutions: true,
    hasFps: false,
    aspectRatioOnlyInTextMode: false,
  },
  'kling-v3-pro': {
    promptMaxChars: 2500,
    supportsEndFrame: true,
    supportsMiddleFrame: false,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    hasResolutions: false,
    hasFps: false,
    aspectRatioOnlyInTextMode: true,
  },
  'ltx-2.5-pro': {
    promptMaxChars: 5000,
    supportsEndFrame: false,
    supportsMiddleFrame: false,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    hasResolutions: true,
    hasFps: true,
    aspectRatioOnlyInTextMode: false,
  },
  'ltx-2.5-fast': {
    promptMaxChars: 5000,
    supportsEndFrame: true,
    supportsMiddleFrame: false,
    supportsReferenceFiles: false,
    maxReferenceFiles: 0,
    maxReferenceImages: 0,
    maxReferenceVideos: 0,
    maxReferenceAudios: 0,
    hasResolutions: true,
    hasFps: true,
    aspectRatioOnlyInTextMode: false,
  },
};

const recipePayloadOf = (row) => {
  const payload = payloadObject(row);
  return payload.__recipePayload && typeof payload.__recipePayload === 'object' ? payload.__recipePayload : payload;
};

const modelOf = (row) => {
  const payload = payloadObject(row);
  const recipe = recipePayloadOf(row);
  return String(payload.model || payload.modelId || recipe.model || recipe.modelId || row?.model_used || '').trim().toLowerCase();
};

const isMaxH3Lane = (row, provider) => {
  if (!MAXH3_PROVIDERS.has(provider)) return false;
  const stored = String(row.provider || payloadObject(row).__targetProvider || '').trim().toLowerCase();
  if (stored === 'maxh3' || stored === 'maxh3_video') return true;
  return Boolean(MAXH3_SPECS[modelOf(row)]);
};

const parseMaxH3Error = async (response) => {
  const body = await response.json().catch(() => ({}));
  const errObj = body?.error;
  const code = errObj?.code ? `[${errObj.code}] ` : '';
  const field = errObj?.field ? ` (${errObj.field})` : '';
  const msg = errObj?.message || body?.message || `${response.status} ${response.statusText}`;
  return `${code}${msg}${field}`.trim();
};

const maxh3Fetch = async (env, path, init = {}, timeoutMs = MAXH3_TIMEOUT_MS) => {
  const apiKey = envText(env, 'MAXH3_API_KEY');
  if (!apiKey) throw new Error('MAXH3_NOT_CONFIGURED: Missing MAXH3_API_KEY');
  const response = await fetch(`${MAXH3_BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${apiKey}`, ...(init.headers || {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`MAXH3_ERROR: ${await parseMaxH3Error(response)}`);
  }
  return response;
};

const inferExtFromMime = (mime, fallback = 'bin') => {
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

const inferExtFromUrl = (url, fallback = 'bin') => {
  try {
    const pathname = new URL(url).pathname;
    const match = /\.([a-z0-9]{2,5})$/i.exec(pathname);
    return match ? match[1].toLowerCase() : fallback;
  } catch {
    return fallback;
  }
};

const uploadMediaToMaxH3 = async (env, sourceUrl, fallbackBaseName = 'media', fallbackExt = 'jpg') => {
  const trimmed = String(sourceUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('upl_')) return trimmed;
  const relUploadMatch = trimmed.match(/^\/files\/(upl_[a-zA-Z0-9_-]+)$/);
  if (relUploadMatch) return relUploadMatch[1];
  const fullUploadMatch = trimmed.match(/^https:\/\/maxh3\.shop\/files\/(upl_[a-zA-Z0-9_-]+)$/);
  if (fullUploadMatch) return fullUploadMatch[1];

  let blob;
  let contentType = 'application/octet-stream';
  if (trimmed.startsWith('data:')) {
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) throw new Error('MAXH3_ERROR: Invalid data URL media payload');
    contentType = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    blob = new Blob([bytes], { type: contentType });
  } else {
    const downloadRes = await fetch(trimmed, { signal: AbortSignal.timeout(45_000) });
    if (!downloadRes.ok) throw new Error(`MAXH3_ERROR: Cannot download reference media (${downloadRes.status})`);
    contentType = downloadRes.headers.get('content-type') || 'application/octet-stream';
    blob = new Blob([await downloadRes.arrayBuffer()], { type: contentType });
  }

  const ext = inferExtFromMime(contentType, inferExtFromUrl(trimmed, fallbackExt));
  const form = new FormData();
  form.append('file', blob, `${fallbackBaseName}.${ext}`);
  const response = await maxh3Fetch(env, '/v1/uploads', { method: 'POST', body: form }, MAXH3_UPLOAD_TIMEOUT_MS);
  const data = await response.json().catch(() => ({}));
  const uploadId = String(data?.id || '').trim();
  if (!uploadId) throw new Error(`MAXH3_ERROR: /v1/uploads did not return file id: ${JSON.stringify(data)}`);
  return uploadId;
};

const toStringList = (value) => (Array.isArray(value) ? value.map((item) => String(item || '').trim()).filter(Boolean) : []);

const persistMaxH3VideoToR2 = async (env, row, maxh3JobId, pollData = null) => {
  const publicBase = envText(env, 'R2_PUBLIC_URL').replace(/\/+$/, '');
  if (!env.RESULTS_BUCKET || !publicBase) {
    throw new Error('MAXH3_ERROR: RESULTS_BUCKET and R2_PUBLIC_URL are required to store MaxH3 video');
  }

  const apiKey = envText(env, 'MAXH3_API_KEY');
  if (!apiKey) throw new Error('MAXH3_NOT_CONFIGURED: Missing MAXH3_API_KEY');
  const encodedId = encodeURIComponent(maxh3JobId);

  let response = null;
  if (pollData?.content_url_server2) {
    try {
      const s2 = await fetch(`${MAXH3_BASE}/v1/videos/${encodedId}/content?server=2`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(90_000),
      });
      if (s2.ok) response = s2;
    } catch {
      response = null;
    }
  }

  if (!response) {
    const s1 = await fetch(`${MAXH3_BASE}/v1/videos/${encodedId}/content?server=1`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(120_000),
    });
    if (s1.status === 503) {
      const retryAfter = Math.max(5, Math.min(60, Number(s1.headers.get('Retry-After') || 15)));
      const err = new Error(`MAXH3_STORE_DOWN: Kho video MaxH3 tạm gián đoạn, thử lại sau ${retryAfter}s`);
      err.retryAfterSeconds = retryAfter;
      throw err;
    }
    if (!s1.ok) {
      throw new Error(`MAXH3_ERROR: ${await parseMaxH3Error(s1)}`);
    }
    response = s1;
  }

  const contentType = String(response.headers.get('content-type') || 'video/mp4').split(';', 1)[0].trim();
  const extension = mimeTypeToExtension(contentType, 'video');
  const key = `users/${encodeURIComponent(row.user_id)}/videos/generated/${encodeURIComponent(row.id)}.${extension}`;
  const buffer = await response.arrayBuffer();
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('MAXH3_ERROR: Video content download returned empty body');
  }
  await env.RESULTS_BUCKET.put(key, buffer, { httpMetadata: { contentType } });
  return `${publicBase}/${key}`;
};

const failAndRefund = async (env, row, message) => {
  const failedAt = new Date().toISOString();
  const compacted = compactWorkerPayload(appendLog(payloadObject(row), 'failed', message, 'error'));
  await updateJob(env, row.id, { status: 'failed', finished_at: failedAt, lease_token: null, lease_expires_at: null, error_message: message, queue_payload: compacted });
  await rpc(env, 'refund_generated_job', { p_generated_image_id: row.id, p_reason: `Refund: MaxH3 failed (${message.slice(0, 120)})` });
  await notifyTelegramJob(env, 'failed', row, { errorMessage: message, finishedAt: failedAt }).catch(() => {});
};

const schedulePoll = (env, jobId, provider, delaySeconds = MAXH3_POLL_INTERVAL_SECONDS) =>
  enqueueDelayed(env.MAXH3_JOBS, { jobId, provider, action: 'poll', requestedAt: new Date().toISOString() }, delaySeconds);

const submitMaxH3 = async (env, row, report) => {
  const payload = payloadObject(row);
  const recipe = recipePayloadOf(row);
  const modelId = modelOf(row);
  const spec = MAXH3_SPECS[modelId];
  if (!spec) throw new Error(`MAXH3_MODEL_UNSUPPORTED: ${modelId || '(empty)'}`);

  const rawPrompt = String(payload.prompt || recipe.prompt || row.prompt || '').trim();
  if (!rawPrompt && !spec.promptOptional) throw new Error('MAXH3_ERROR: prompt is required');
  const prompt = rawPrompt
    .replace(/@image(\d+)\b/gi, 'Image $1')
    .replace(/@video(\d+)\b/gi, 'Video $1')
    .replace(/@audio(\d+)\b/gi, 'Audio $1');

  const mode = String(payload.mode || recipe.mode || (modelId === 'minimax-h3-motion' ? 'reference' : '')).trim().toLowerCase();
  const rawImageUrl = String(payload.image_url || payload.img_url || recipe.keyframeImage || '').trim();
  const rawMiddleImageUrl = String(payload.middle_image_url || recipe.middleFrameImage || '').trim();
  const rawMiddleFrameTime = payload.middle_frame_time ?? recipe.middleFrameTime;
  const rawEndImageUrl = String(payload.end_image_url || recipe.endFrameImage || '').trim();
  const rawRefImages = toStringList(payload.reference_image_urls ?? recipe.referenceImageUrls);
  const rawRefVideos = toStringList(payload.reference_video_urls ?? recipe.referenceVideoUrls);
  const rawRefAudios = toStringList(payload.reference_audio_urls ?? recipe.referenceAudioUrls);

  const body = {
    model: modelId,
  };
  if (prompt) body.prompt = prompt.slice(0, spec.promptMaxChars);
  if (mode) body.mode = mode;

  const rawDuration = payload.duration ?? recipe.duration;
  if (rawDuration !== undefined && rawDuration !== null && String(rawDuration).trim() !== '') {
    const durStr = String(rawDuration).trim().toLowerCase().replace(/s$/, '');
    body.duration = durStr === 'auto' ? 'auto' : Number(durStr) || durStr;
  }

  const rawResolution = String(payload.resolution || recipe.resolution || '').trim();
  if (rawResolution && spec.hasResolutions) body.resolution = rawResolution;

  const rawFps = payload.fps ?? recipe.fps;
  if (rawFps !== undefined && rawFps !== null && spec.hasFps) body.fps = Number(rawFps);

  const rawPromptExpansion = String(
    payload.prompt_expansion_mode || payload.promptExpansionMode || recipe.promptExpansionMode || '',
  ).trim().toLowerCase();
  if (
    (modelId === 'minimax-h3-max' || modelId === 'minimax-h3-max-turbo' || modelId === 'minimax-h3-motion') &&
    ['disabled', 'balanced', 'quality'].includes(rawPromptExpansion)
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
    const hasRefs = Boolean(
      rawImageUrl || rawMiddleImageUrl || rawEndImageUrl || rawRefImages.length || rawRefVideos.length || rawRefAudios.length,
    );
    const isReferenceMode = spec.supportsReferenceFiles && (mode === 'reference' || rawRefImages.length || rawRefVideos.length || rawRefAudios.length);
    if (isReferenceMode) {
      const cappedImages = rawRefImages.slice(0, spec.maxReferenceImages);
      const cappedVideos = rawRefVideos.slice(0, spec.maxReferenceVideos);
      const cappedAudios = rawRefAudios.slice(0, spec.maxReferenceAudios);
      if (cappedImages.length + cappedVideos.length + cappedAudios.length === 0) {
        throw new Error('MAXH3_ERROR: Chế độ nhiều ảnh mẫu (reference) cần ít nhất 1 tệp mẫu (ảnh hoặc video).');
      }
      if (cappedAudios.length > 0 && cappedImages.length + cappedVideos.length === 0) {
        throw new Error('MAXH3_ERROR: Khi có âm thanh mẫu cần kèm ít nhất 1 ảnh hoặc video mẫu.');
      }
      if (cappedImages.length + cappedVideos.length + cappedAudios.length > (spec.maxReferenceFiles || 12)) {
        throw new Error(`MAXH3_ERROR: Tổng số tệp mẫu vượt quá giới hạn tối đa ${spec.maxReferenceFiles || 12} tệp.`);
      }
    }
    if (hasRefs) await report('uploading_refs', 'Đang tải tệp tham chiếu sang MaxH3.');
    if (rawImageUrl) body.image_url = await uploadMediaToMaxH3(env, rawImageUrl, 'start-frame', 'jpg');
    if (rawEndImageUrl && spec.supportsEndFrame) body.end_image_url = await uploadMediaToMaxH3(env, rawEndImageUrl, 'end-frame', 'jpg');
    if (isReferenceMode) {
      if (rawMiddleImageUrl && spec.supportsMiddleFrame) {
        body.middle_image_url = await uploadMediaToMaxH3(env, rawMiddleImageUrl, 'middle-frame', 'jpg');
        const midTime = Number(rawMiddleFrameTime);
        const durNum = Number(body.duration);
        if (Number.isFinite(midTime) && midTime > 0 && (!Number.isFinite(durNum) || midTime < durNum)) {
          body.middle_frame_time = midTime;
        }
      }
      if (rawRefImages.length) {
        body.reference_image_urls = await Promise.all(
          rawRefImages.slice(0, spec.maxReferenceImages).map((url, idx) => uploadMediaToMaxH3(env, url, `ref-image-${idx + 1}`, 'jpg')),
        );
      }
      if (rawRefVideos.length) {
        body.reference_video_urls = await Promise.all(
          rawRefVideos.slice(0, spec.maxReferenceVideos).map((url, idx) => uploadMediaToMaxH3(env, url, `ref-video-${idx + 1}`, 'mp4')),
        );
      }
      if (rawRefAudios.length) {
        body.reference_audio_urls = await Promise.all(
          rawRefAudios.slice(0, spec.maxReferenceAudios).map((url, idx) => uploadMediaToMaxH3(env, url, `ref-audio-${idx + 1}`, 'mp3')),
        );
      }
    }
  }

  const refSummary = [
    Array.isArray(body.reference_image_urls) ? `${body.reference_image_urls.length} ảnh` : '',
    Array.isArray(body.reference_video_urls) ? `${body.reference_video_urls.length} video` : '',
    Array.isArray(body.reference_audio_urls) ? `${body.reference_audio_urls.length} audio` : '',
  ].filter(Boolean).join(', ');
  await report('dispatching', `Đang gửi yêu cầu tạo video tới MaxH3 (${modelId}${refSummary ? ` · ${refSummary}` : ''}).`);
  const idempotencyKey = `audition-${String(row.id || crypto.randomUUID()).replace(/[^a-zA-Z0-9_.:-]/g, '')}`.slice(0, 100);
  const response = await maxh3Fetch(env, '/v1/videos', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  const providerJobId = String(data?.id || '').trim();
  if (!providerJobId) throw new Error(`MAXH3_ERROR: /v1/videos did not return id: ${JSON.stringify(data)}`);
  const debugSummary = {
    sent: {
      model: body.model,
      mode: body.mode || null,
      duration: body.duration ?? null,
      resolution: body.resolution || null,
      aspect_ratio: body.aspect_ratio || null,
      prompt_expansion_mode: body.prompt_expansion_mode || null,
      refImageIds: Array.isArray(body.reference_image_urls) ? body.reference_image_urls : [],
      refVideoIds: Array.isArray(body.reference_video_urls) ? body.reference_video_urls : [],
      refAudioIds: Array.isArray(body.reference_audio_urls) ? body.reference_audio_urls : [],
      promptLength: (body.prompt || '').length,
      image1Mentions: ((body.prompt || '').match(/\bImage 1\b/g) || []).length,
      video1Mentions: ((body.prompt || '').match(/\bVideo 1\b/g) || []).length,
    },
    accepted: {
      id: providerJobId,
      mode: data?.mode || null,
      duration: data?.duration ?? null,
      resolution: data?.resolution || null,
      aspect_ratio: data?.aspect_ratio || null,
      prompt_expansion_mode: data?.prompt_expansion_mode || null,
      prompt_compacted: Boolean(data?.prompt_compacted),
      price_credits: data?.price_credits ?? null,
    },
  };
  return { id: providerJobId, debugSummary };
};

const dispatch = async (env, row, provider) => {
  let activePayload = { ...payloadObject(row), __cloudflareWorker: true };
  const report = async (stage, message, level = 'info') => {
    const tagged = message.startsWith('[API MaxH3') ? message : `[API MaxH3 · Worker queue-maxh3] ${message}`;
    activePayload = appendLog(activePayload, stage, tagged, level);
    await updateJob(env, row.id, {
      status: 'processing',
      progress: stage === 'uploading_refs' ? 35 : stage === 'dispatching' ? 55 : 45,
      error_message: null,
      queue_payload: activePayload,
    });
  };
  await report('preparing', 'Bắt đầu kiểm tra payload MaxH3.');
  const submission = await submitMaxH3(env, row, report);
  const submittedPayload = appendLog(
    { ...activePayload, __cloudflareWorker: true, __maxh3Debug: submission.debugSummary },
    'submitted',
    '[API MaxH3 · Worker queue-maxh3] MaxH3 đã nhận job. Đang chờ kết quả.',
    'success',
  );
  await updateJob(env, row.id, {
    status: 'processing',
    progress: 60,
    provider: 'maxh3',
    job_id: submission.id,
    next_poll_at: new Date(Date.now() + MAXH3_POLL_INTERVAL_SECONDS * 1000).toISOString(),
    lease_token: null,
    lease_expires_at: null,
    queue_payload: submittedPayload,
  });
  await schedulePoll(env, row.id, provider);
};

const pollRow = async (env, row, provider) => {
  try {
    const response = await maxh3Fetch(env, `/v1/videos/${encodeURIComponent(row.job_id)}`, { method: 'GET' });
    const data = await response.json().catch(() => ({}));
    const status = String(data?.status || '').trim().toLowerCase();

    if (status === 'completed' || status === 'succeeded' || status === 'done') {
      if (data?.video_deleted === true || data?.video_available === false) {
        await failAndRefund(env, row, 'Video kết quả trên MaxH3 đã hết hạn lưu trữ (410 expired).');
        return 'failed';
      }
      const resultUrl = await persistMaxH3VideoToR2(env, row, row.job_id, data);
      const finishedAt = new Date().toISOString();
      const existingPayload = payloadObject(row);
      const compacted = {
        ...compactWorkerPayload({ queue_payload: appendLog(existingPayload, 'completed', '[API MaxH3 · Worker queue-maxh3] Đã hoàn tất và lưu video vào R2.', 'success') }),
        ...(existingPayload.__maxh3Debug ? { __maxh3Debug: existingPayload.__maxh3Debug } : {}),
      };
      await updateJob(env, row.id, {
        status: 'completed',
        progress: 100,
        image_url: resultUrl,
        finished_at: finishedAt,
        next_poll_at: null,
        lease_token: null,
        lease_expires_at: null,
        error_message: null,
        queue_payload: compacted,
      });
      await notifyTelegramJob(env, 'completed', row, { resultUrl, finishedAt }).catch(() => {});
      return 'completed';
    }

    if (status === 'failed' || status === 'error' || status === 'cancelled' || status === 'canceled') {
      const errMsg = data?.error?.message || data?.error || data?.message || 'MaxH3 video generation failed';
      await failAndRefund(env, row, typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
      return 'failed';
    }

    const nextProgress = status === 'in_progress' ? 75 : 65;
    await updateJob(env, row.id, {
      status: 'processing',
      progress: nextProgress,
      next_poll_at: new Date(Date.now() + MAXH3_POLL_INTERVAL_SECONDS * 1000).toISOString(),
      lease_token: null,
      lease_expires_at: null,
      queue_payload: appendLog(payloadObject(row), 'polling', '[API MaxH3 · Worker queue-maxh3] Đang poll tiến độ MaxH3.'),
    });
    await schedulePoll(env, row.id, provider);
    return 'pending';
  } catch (error) {
    const retrySec = Number(error?.retryAfterSeconds) > 0 ? Number(error.retryAfterSeconds) : 30;
    await updateJob(env, row.id, {
      status: 'processing',
      next_poll_at: new Date(Date.now() + retrySec * 1000).toISOString(),
      lease_token: null,
      lease_expires_at: null,
      error_message: error instanceof Error ? error.message : String(error),
      queue_payload: appendLog(payloadObject(row), 'polling', `Cloudflare Worker poll/tải MaxH3 gặp lỗi tạm thời, thử lại sau ${retrySec}s.`, 'warning'),
    });
    await schedulePoll(env, row.id, provider, retrySec);
    return 'retrying';
  }
};

const processMessage = async (env, message) => {
  const body = message.body && typeof message.body === 'object' ? message.body : {};
  const jobId = String(body.jobId || '').trim();
  const provider = String(body.provider || '').trim().toLowerCase();
  const action = String(body.action || 'dispatch').toLowerCase();
  if (!isJobId(jobId) || !MAXH3_PROVIDERS.has(provider) || !['dispatch', 'poll'].includes(action)) {
    return { ack: true, reason: 'invalid_message' };
  }

  const row = await claimJob(env, jobId, action, provider);
  if (!row) {
    const state = await jobState(env, jobId);
    if (action === 'dispatch' && state?.status === 'queued') {
      await enqueueDelayed(env.MAXH3_JOBS, { jobId, provider, action: 'dispatch', requestedAt: new Date().toISOString() }, 30);
      return { ack: true, reason: 'capacity_rescheduled' };
    }
    if (action === 'poll' && state?.status === 'processing' && state.job_id) {
      const dueAt = Date.parse(state.next_poll_at || '');
      const delaySeconds = Number.isFinite(dueAt) ? Math.max(5, Math.ceil((dueAt - Date.now()) / 1000)) : MAXH3_POLL_INTERVAL_SECONDS;
      await schedulePoll(env, jobId, provider, delaySeconds);
      return { ack: true, reason: 'poll_rescheduled' };
    }
    return { ack: true, reason: 'already_claimed_or_terminal' };
  }

  if (action === 'poll') {
    await pollRow(env, row, provider);
    return { ack: true, reason: 'polled' };
  }

  if (!isMaxH3Lane(row, provider)) {
    console.error(JSON.stringify({ worker: 'queue-maxh3', event: 'wrong_lane', jobId, provider, rowProvider: row.provider }));
    return { ack: true, reason: 'wrong_lane' };
  }

  try {
    await dispatch(env, row, provider);
    return { ack: true, reason: 'dispatched' };
  } catch (error) {
    const messageText = error instanceof Error ? error.message : String(error);
    await failAndRefund(env, row, messageText);
    return { ack: true, reason: 'failed' };
  }
};

export default {
  async fetch(request, env) {
    if (request.method === 'GET') return json({ ok: true, worker: 'auditionai-queue-maxh3' });
    if (request.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);
    if (!isAuthorizedWorkerRequest(request, env)) return json({ error: 'Unauthorized' }, 401);
    const body = await request.json().catch(() => null);
    if (!isJobId(body?.jobId) || !MAXH3_PROVIDERS.has(String(body?.provider || '').toLowerCase())) {
      return json({ error: 'jobId and MaxH3 provider are required' }, 400);
    }
    await env.MAXH3_JOBS.send({ ...body, action: 'dispatch', requestedAt: new Date().toISOString() });
    return json({ accepted: true }, 202);
  },
  async queue(batch, env) {
    await Promise.all(batch.messages.map(async (message) => {
      try {
        const outcome = await processMessage(env, message);
        if (outcome.ack) message.ack();
        else message.retry({ delaySeconds: 30 });
      } catch (error) {
        console.error(JSON.stringify({ worker: 'queue-maxh3', event: 'queue_delivery_failed', error: String(error) }));
        message.retry({ delaySeconds: 30 });
      }
    }));
  },
};
