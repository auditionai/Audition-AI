import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { ImageEditRecipePayload, QueueProcessingStage, QueueProgressLogEntry } from '../../shared/queueRecipes';
import { REMOVE_BACKGROUND_CHARACTER_LOCK_PROMPT, SHARPEN_UPSCALE_CHARACTER_LOCK_PROMPT } from '../../shared/imageEditPrompts';
import { DIRECT_IMAGE_EDIT_QUEUE_KIND } from '../../shared/queueKinds';
import { getServiceRoleClient } from './_supabase';
import { runGpti2DirectImageEdit } from './_nano-banana-image-edit';
import { compactTerminalQueuePayload } from './_queue-payload-retention';

const DIRECT_EDIT_LEASE_MS = 10 * 60 * 1000;

type DirectEditJobRow = {
  id: string;
  user_id: string;
  status: string | null;
  queue_kind: string | null;
  queue_payload: ImageEditRecipePayload | null;
  cost_vcoin: number | null;
  tool_id: string | null;
  tool_name: string | null;
  image_url: string | null;
  error_message: string | null;
  processing_started_at: string | null;
  updated_at: string | null;
  lease_token: string | null;
  lease_expires_at: string | null;
  attempt_count: number | null;
};

const getEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = process.env[key];
    if (value) return value;
  }
  return '';
};

const R2_ENDPOINT = getEnv('R2_ENDPOINT', 'VITE_R2_ENDPOINT');
const R2_ACCESS_KEY_ID = getEnv('R2_ACCESS_KEY_ID', 'VITE_R2_ACCESS_KEY_ID');
const R2_SECRET_ACCESS_KEY = getEnv('R2_SECRET_ACCESS_KEY', 'VITE_R2_SECRET_ACCESS_KEY');
const R2_BUCKET_NAME = getEnv('R2_BUCKET_NAME', 'VITE_R2_BUCKET_NAME');
const R2_PUBLIC_URL = getEnv('R2_PUBLIC_URL', 'VITE_R2_PUBLIC_URL');

const r2Client =
  R2_ENDPOINT && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY
    ? new S3Client({
        region: 'auto',
        endpoint: R2_ENDPOINT,
        credentials: {
          accessKeyId: R2_ACCESS_KEY_ID,
          secretAccessKey: R2_SECRET_ACCESS_KEY,
        },
      })
    : null;

const buildQueueLog = (
  stage: QueueProcessingStage,
  message: string,
  level: QueueProgressLogEntry['level'] = 'info',
): QueueProgressLogEntry => ({
  at: new Date().toISOString(),
  stage,
  level,
  message,
});

const appendQueueLog = (
  payload: ImageEditRecipePayload,
  stage: QueueProcessingStage,
  message: string,
  level: QueueProgressLogEntry['level'] = 'info',
): ImageEditRecipePayload => ({
  ...payload,
  __stage: stage,
  __logs: [...(((payload as any).__logs as QueueProgressLogEntry[] | undefined) || []), buildQueueLog(stage, message, level)],
} as ImageEditRecipePayload);

const parseDataUrl = (value: string) => {
  const match = value.match(/^data:(.*?);base64,(.*)$/);
  if (!match) {
    throw new Error('Invalid image payload returned by editor');
  }

  return {
    mimeType: match[1] || 'image/png',
    buffer: Buffer.from(match[2] || '', 'base64'),
  };
};

const downloadEditedImage = async (value: string) => {
  const response = await fetch(value, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    throw new Error(`Unable to download edited image (${response.status})`);
  }

  const mimeType = response.headers.get('content-type')?.split(';', 1)[0]?.trim() || 'image/png';
  if (!mimeType.startsWith('image/')) {
    throw new Error('Editor returned a non-image result');
  }

  return {
    mimeType,
    buffer: Buffer.from(await response.arrayBuffer()),
  };
};

const mimeTypeToExtension = (mimeType: string) => {
  if (mimeType.includes('jpeg')) return 'jpg';
  if (mimeType.includes('webp')) return 'webp';
  return 'png';
};

const uploadEditedImage = async (userId: string, imageId: string, assetDataUrl: string) => {
  const isRemoteImage = /^https?:\/\//i.test(assetDataUrl);
  if (!r2Client || !R2_BUCKET_NAME || !R2_PUBLIC_URL) {
    return assetDataUrl;
  }

  const { mimeType, buffer } = isRemoteImage
    ? await downloadEditedImage(assetDataUrl)
    : parseDataUrl(assetDataUrl);

  if (buffer.length === 0) {
    throw new Error('Editor returned an empty image result');
  }
  const extension = mimeTypeToExtension(mimeType);
  const key = `edited/${userId}/${imageId}.${extension}`;

  await r2Client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    }),
  );

  return `${R2_PUBLIC_URL}/${key}`;
};

const extractErrorMessage = (error: unknown) => {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  return 'Direct image edit failed';
};

const loadDirectEditJob = async (jobId: string): Promise<DirectEditJobRow | null> => {
  const admin = getServiceRoleClient();
  const { data, error } = await admin
    .from('generated_images')
    .select(
      'id, user_id, status, queue_kind, queue_payload, cost_vcoin, tool_id, tool_name, image_url, error_message, processing_started_at, updated_at, lease_token, lease_expires_at, attempt_count',
    )
    .eq('id', jobId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as DirectEditJobRow | null) || null;
};

const refundCharge = async (jobId: string, reason: string) => {
  const admin = getServiceRoleClient();
  const { error } = await admin.rpc('refund_generated_job', {
    p_generated_image_id: jobId,
    p_reason: reason,
  });

  if (error) {
    console.warn('[direct-image-edit-background] Refund failed:', error);
  }
};

const updateJob = async (jobId: string, patch: Record<string, unknown>) => {
  const admin = getServiceRoleClient();
  const { error } = await admin
    .from('generated_images')
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId);

  if (error) {
    throw error;
  }
};

const tryClaimJob = async (job: DirectEditJobRow, leaseToken: string) => {
  const admin = getServiceRoleClient();
  const now = Date.now();
  const leaseExpiryMs = job.lease_expires_at ? Date.parse(job.lease_expires_at) : 0;
  const hasActiveLease =
    job.status === 'processing' &&
    job.lease_token &&
    job.lease_token !== leaseToken &&
    Number.isFinite(leaseExpiryMs) &&
    leaseExpiryMs > now;

  if (job.status === 'completed' || job.status === 'failed') {
    return { claimed: false, payload: job.queue_payload, reason: 'terminal' as const };
  }

  if (!job.queue_payload || job.queue_payload.recipeType !== 'image_edit_recipe_v1') {
    return { claimed: false, payload: job.queue_payload, reason: 'invalid_payload' as const };
  }

  if (hasActiveLease) {
    return { claimed: false, payload: job.queue_payload, reason: 'lease_active' as const };
  }

  const payload = appendQueueLog(
    job.queue_payload,
    'preparing',
    'Bat dau xu ly anh truc tiep tren background worker.',
  );
  const nowIso = new Date().toISOString();
  const leaseExpiresAt = new Date(Date.now() + DIRECT_EDIT_LEASE_MS).toISOString();

  const { data: claimedRows, error: claimError } = await admin
    .from('generated_images')
    .update({
      status: 'processing',
      progress: 10,
      processing_started_at: job.processing_started_at || nowIso,
      lease_token: leaseToken,
      lease_expires_at: leaseExpiresAt,
      attempt_count: Number(job.attempt_count || 0) + 1,
      queue_payload: payload,
      error_message: null,
      last_error_at: null,
      finished_at: null,
      updated_at: nowIso,
    })
    .eq('id', job.id)
    .eq('queue_kind', DIRECT_IMAGE_EDIT_QUEUE_KIND)
    .in('status', ['queued', 'processing'])
    .or(`lease_token.is.null,lease_expires_at.is.null,lease_expires_at.lt.${nowIso}`)
    .select('id');

  if (claimError) {
    throw claimError;
  }

  if (!Array.isArray(claimedRows) || claimedRows.length === 0) {
    return { claimed: false, payload: job.queue_payload, reason: 'lease_active' as const };
  }

  return { claimed: true, payload, reason: null };
};

export const processDirectImageEditJob = async (jobId: string) => {
  const job = await loadDirectEditJob(jobId);
  if (!job) {
    return { status: 'skipped' as const, reason: 'not_found' };
  }

  if (job.queue_kind !== DIRECT_IMAGE_EDIT_QUEUE_KIND) {
    return { status: 'skipped' as const, reason: 'wrong_queue_kind' };
  }

  const leaseToken = randomUUID();
  const claim = await tryClaimJob(job, leaseToken);

  if (!claim.claimed) {
    if (claim.reason === 'invalid_payload') {
      await updateJob(job.id, {
        status: 'failed',
        progress: 100,
        error_message: 'Invalid direct image edit payload',
        queue_payload: job.queue_payload && job.queue_payload.recipeType === 'image_edit_recipe_v1'
          ? appendQueueLog(job.queue_payload, 'failed', 'Payload sua anh khong hop le.', 'error')
          : job.queue_payload,
        finished_at: new Date().toISOString(),
        lease_token: null,
        lease_expires_at: null,
        last_error_at: new Date().toISOString(),
      });
      if (Number(job.cost_vcoin || 0) > 0) {
        await refundCharge(job.id, `Refund: ${(job.tool_name || 'Direct image edit').trim()} failed`);
      }
      return { status: 'failed' as const, reason: 'invalid_payload' };
    }

    return { status: 'skipped' as const, reason: claim.reason };
  }

  let runtimePayload = claim.payload;
  const resolvedEditModelId = String(runtimePayload.modelId || '').trim() || 'gpt-image-2.5-flare';

  if (job.tool_id === 'sharpen_upscale') {
    runtimePayload = {
      ...runtimePayload,
      modelId: resolvedEditModelId,
      prompt: SHARPEN_UPSCALE_CHARACTER_LOCK_PROMPT,
    };
  } else if (job.tool_id === 'remove_bg_pro') {
    runtimePayload = {
      ...runtimePayload,
      modelId: resolvedEditModelId,
      prompt: REMOVE_BACKGROUND_CHARACTER_LOCK_PROMPT,
    };
  } else {
    runtimePayload = { ...runtimePayload, modelId: resolvedEditModelId };
  }

  try {
    runtimePayload = appendQueueLog(runtimePayload, 'dispatching', `Dang goi GPTi2 (${resolvedEditModelId}) de xu ly anh.`);
    await updateJob(job.id, {
      progress: 35,
      queue_payload: runtimePayload,
      lease_token: leaseToken,
      lease_expires_at: new Date(Date.now() + DIRECT_EDIT_LEASE_MS).toISOString(),
    });

    const assetDataUrl = await runGpti2DirectImageEdit({
      sourceImage: runtimePayload.sourceImage,
      instruction: runtimePayload.prompt,
      modelId: runtimePayload.modelId,
      mimeType: runtimePayload.mimeType,
      resolution: runtimePayload.resolution,
      aspectRatio: runtimePayload.aspectRatio,
    });

    runtimePayload = appendQueueLog(runtimePayload, 'verifying_output', 'Dang luu anh da xu ly.');
    await updateJob(job.id, {
      progress: 80,
      queue_payload: runtimePayload,
      lease_token: leaseToken,
      lease_expires_at: new Date(Date.now() + DIRECT_EDIT_LEASE_MS).toISOString(),
    });

    const imageUrl = await uploadEditedImage(job.user_id, job.id, assetDataUrl);
    runtimePayload = appendQueueLog(runtimePayload, 'completed', 'Xu ly anh thanh cong.', 'success');

    await updateJob(job.id, {
      status: 'completed',
      progress: 100,
      image_url: imageUrl,
      error_message: null,
      queue_payload: compactTerminalQueuePayload(runtimePayload),
      finished_at: new Date().toISOString(),
      lease_token: null,
      lease_expires_at: null,
      last_error_at: null,
    });

    return { status: 'completed' as const, imageUrl };
  } catch (error) {
    const message = extractErrorMessage(error);
    runtimePayload = appendQueueLog(runtimePayload, 'failed', message, 'error');

    await updateJob(job.id, {
      status: 'failed',
      progress: 100,
      error_message: message,
      queue_payload: runtimePayload,
      finished_at: new Date().toISOString(),
      lease_token: null,
      lease_expires_at: null,
      last_error_at: new Date().toISOString(),
    });

    if (Number(job.cost_vcoin || 0) > 0) {
      await refundCharge(job.id, `Refund: ${(job.tool_name || 'Direct image edit').trim()} failed`);
    }

    throw error;
  }
};
