import { randomUUID } from 'node:crypto';
import { getServiceRoleClient } from './_supabase';
import { fireTelegramJobNotification } from './_telegram-notify';
import {
  getTstProviderModels,
  getTstProviderPricing,
  validateQueuePayloadAgainstLiveCatalog,
} from './_tst-live-catalog';
import { getServerAvailabilityConfig, isServerAllowedBySnapshot } from './_server-availability';
import { getTstGeneratePath } from './_tst-generate-endpoints';
import { normalizeTstOutboundPayload } from './_tst-payload-normalizer';
import {
  buildImageGenerateProviderPayload,
  prepareGpti2ProviderPayloadFromQueueRecipe,
  prepareImageGeneratePromptWithinLimit,
  prepareGommoProviderPayloadFromQueueRecipe,
  prepareTstProviderPayloadFromQueueRecipe,
  TST_PROMPT_MAX_CHARACTERS,
  uploadImageToTst,
} from './_queue-recipes';
import { runGpti2DirectImageEdit } from './_nano-banana-image-edit';
import {
  buildImageProviderPrompt,
  getImageCharacterReferenceGroups,
  getImageDirectorSources,
  validateImageGenerateReferenceIntegrity,
  getImageRenderReferenceSources,
  getRecipeValidationPayload,
  isQueueRecipePayload,
  trimProviderPromptForServer,
  type QueueProcessingStage,
  type QueueProgressLogEntry,
  type QueueNotificationMediaEntry,
  type QueueVertexDiagnosticEntry,
  type ImageEditRecipePayload,
  type ImageGenerateRecipePayload,
  type MotionGenerateRecipePayload,
  type PromptImageGenerateRecipePayload,
  type QueueRecipePayload,
  type VideoGenerateRecipePayload,
} from '../../shared/queueRecipes';
import { isTerminalRescueFailureMessage, normalizeQueueErrorMessage } from '../../shared/queueErrorClassifier';
import { repairVietnameseMojibake } from '../../shared/queueLogText';
import { clearFailedRescueMeta, hasFailedRescueFinalized, hasManualStopFlag } from '../../shared/queueRescueState';
import { SYSTEM_QUEUE_KINDS } from '../../shared/queueKinds';
import { compactTerminalQueuePayload } from './_queue-payload-retention';
import { persistBufferResultToR2, persistProviderResultToR2 } from './_r2-result-storage';
import { downloadMaxH3VideoContent, isMaxH3Configured, isMaxH3VideoModel, pollMaxH3Job, submitMaxH3Job } from './_maxh3-provider';
import {
  canUseGommoForPayload,
  isGommoConfigured,
  pollGommoJob,
  submitGommoJob,
} from './_disabled-provider';
import { assertGpti2ImagePlan, isGpti2Configured, isGpti2Model, pollGpti2Job, submitGpti2Job } from './_gpti2-provider';
import { DEFAULT_PROVIDER_BY_FEATURE, type GenerationProviderRouteKey } from '../../shared/providerRouting';
import {
  extractProviderResultUrl,
  isResultUrlCompatibleWithAssetType,
} from '../../shared/providerResultUrl';
import { getTstApiKey } from './_secrets';

type QueueJobRow = {
  id: string;
  user_id: string;
  asset_type: 'image' | 'video';
  queue_kind: string;
  queue_payload: Record<string, unknown> | null;
  prompt: string;
  tool_id: string | null;
  tool_name: string | null;
  model_used: string | null;
  cost_vcoin: number | null;
  job_id?: string | null;
  error_message?: string | null;
  image_url?: string | null;
  created_at?: string | null;
  processing_started_at?: string | null;
};

type QueueWorkerSummary = {
  claimedForDispatch: number;
  submitted: number;
  claimedForPoll: number;
  completed: number;
  failed: number;
  requeued: number;
};

export type QueueWorkerLane = 'all' | 'dispatch' | 'poll';

export type QueueWorkerOptions = {
  lane?: QueueWorkerLane;
};

type PreparedQueueDispatchResult =
  | {
      type: 'requeue';
    }
  | {
      type: 'prepared';
      providerPayload: Record<string, unknown>;
      storedPayload: Record<string, unknown>;
    };

type GenerationProvider = 'tst' | 'gommo' | 'gpti2' | 'maxh3';

type ProviderSubmission = {
  jobId: string;
  provider: GenerationProvider;
  providerCost?: number | null;
  mappedModelId?: string | null;
  providerStartedAt?: string | null;
  inlineResult?: string | null;
};

const getNormalizedProviderJobId = (job: Pick<QueueJobRow, 'job_id'>) => {
  const providerJobId = typeof job.job_id === 'string' ? job.job_id.trim() : '';
  return providerJobId || null;
};

const getQueueWorkerLogJob = (job: QueueJobRow) => ({
  jobId: job.id,
  providerJobId: getNormalizedProviderJobId(job),
  queueKind: job.queue_kind,
  assetType: job.asset_type,
});

const logQueueWorkerEvent = (message: string, details: Record<string, unknown>) => {
  console.log(`[queue-worker] ${message}`, details);
};

const logClaimedJobs = (phase: 'dispatch' | 'poll', jobs: QueueJobRow[]) => {
  if (!jobs.length) {
    return;
  }

  logQueueWorkerEvent(`Claimed ${phase} jobs.`, {
    count: jobs.length,
    jobs: jobs.map((job) => getQueueWorkerLogJob(job)),
  });
};

const normalizeQueueWorkerLane = (lane?: string | null): QueueWorkerLane => {
  if (lane === 'dispatch' || lane === 'poll') {
    return lane;
  }

  return 'all';
};

const parsePositiveIntEnv = (name: string, fallback: number, minimum = 1) => {
  const raw = Number.parseInt(String(process.env[name] || '').trim(), 10);
  if (!Number.isFinite(raw) || raw < minimum) {
    return fallback;
  }

  return raw;
};

const activeWorkerRuns = new Map<QueueWorkerLane, Promise<QueueWorkerSummary>>();
let lastStalePollingRecoveryAt = 0;
let lastStalePreparingRecoveryAt = 0;
let lastFailedRescueScanAt = 0;
const MAINTENANCE_SCAN_INTERVAL_MS = 60_000;

const TST_API_KEY = getTstApiKey() || '';
const TST_API_BASE = 'https://api.tramsangtao.com/v1';
const GENERATION_PROVIDER_DEFAULT: GenerationProvider =
  String(process.env.GENERATION_PROVIDER_DEFAULT || 'tst').trim().toLowerCase() === 'gommo' ? 'gommo' : 'tst';
// Providers are asynchronous; polling every 5s creates queue traffic without
// improving completion latency. Keep a bounded, configurable cadence.
const POLL_INTERVAL_SECONDS = parsePositiveIntEnv('QUEUE_POLL_INTERVAL_SECONDS', 15, 10);
const VIDEO_POLL_INTERVAL_SECONDS = parsePositiveIntEnv('QUEUE_VIDEO_POLL_INTERVAL_SECONDS', 60);
const PROVIDER_FAILURE_GRACE_SECONDS = parsePositiveIntEnv('QUEUE_PROVIDER_FAILURE_GRACE_SECONDS', 90, 5);
const MAX_DISPATCH_RETRIES = 6;
const MAX_POLL_FAILURES = 8;
const MAX_PROCESSING_AGE_MS = 30 * 60 * 1000;
const MAX_VIDEO_PROCESSING_AGE_MS = Number.POSITIVE_INFINITY;
const MAX_SINGLE_IMAGE_PROCESSING_AGE_MS = 30 * 60 * 1000;
const MAX_COUPLE_IMAGE_PROCESSING_AGE_MS = 30 * 60 * 1000;
const MAX_GROUP3_IMAGE_PROCESSING_AGE_MS = 30 * 60 * 1000;
const MAX_GROUP4_IMAGE_PROCESSING_AGE_MS = 30 * 60 * 1000;
const FAILED_RESULT_RESCUE_SCAN_LIMIT = 10;
const FAILED_RESULT_RESCUE_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const FAILED_RESULT_RESCUE_MAX_ATTEMPTS = 8;
const PROVIDER_PROCESSING_TIMEOUT_FLAG = '__providerProcessingTimedOut';
const PROVIDER_LOST_JOB_CONFIRMATION_POLLS = 3;
const PROVIDER_LOST_JOB_CONFIRMATION_INTERVAL_SECONDS = 60;
const SINGLE_AND_COUPLE_PREPARE_TIMEOUT_MS = 10 * 60 * 1000;
const GROUP_OF_THREE_PREPARE_TIMEOUT_MS = 15 * 60 * 1000;
const GROUP_OF_FOUR_PREPARE_TIMEOUT_MS = 20 * 60 * 1000;
const IMAGE_REFERENCE_UPLOAD_CHUNK_SIZE = 2;
const DISPATCH_CLAIM_LIMIT = parsePositiveIntEnv('QUEUE_DISPATCH_CLAIM_LIMIT', 6);
const POLL_CLAIM_LIMIT = parsePositiveIntEnv('QUEUE_POLL_CLAIM_LIMIT', 6);
const DISPATCH_CONCURRENCY_LIMIT = parsePositiveIntEnv('QUEUE_DISPATCH_CONCURRENCY_LIMIT', 3);
const POLL_CONCURRENCY_LIMIT = parsePositiveIntEnv('QUEUE_POLL_CONCURRENCY_LIMIT', 6);
const WORKER_TICK_BUDGET_MS = 8_000;
const MAX_QUEUE_LOG_ENTRIES = 80;
const MAX_VERTEX_DIAGNOSTIC_ENTRIES = 24;
const ORPHAN_CLAIM_GRACE_MS = 30_000;
const AMBIGUOUS_DISPATCH_RECOVERY_GRACE_MS = 3 * 60 * 1000;
const LEASE_HEARTBEAT_INTERVAL_MS = 30_000;
const DISPATCH_LEASE_SECONDS = parsePositiveIntEnv('QUEUE_DISPATCH_LEASE_SECONDS', 300, 30);
const DISPATCH_CLAIM_LEASE_SECONDS = parsePositiveIntEnv('QUEUE_DISPATCH_CLAIM_LEASE_SECONDS', 60, 30);
// GPTi2's /images/edits endpoint is synchronous. GPT Image 2.5 can spend
// several minutes rendering before it returns the completed asset, so a
// normal short dispatch lease lets the stale-job guard refund a live request.
const GPTI2_SYNC_DISPATCH_LEASE_SECONDS = parsePositiveIntEnv('QUEUE_GPTI2_SYNC_DISPATCH_LEASE_SECONDS', 10 * 60, 300);
const PROVIDER_DISPATCH_TIMEOUT_MS = parsePositiveIntEnv('QUEUE_PROVIDER_DISPATCH_TIMEOUT_MS', 45_000, 5_000);
const LIVE_CATALOG_VALIDATION_TIMEOUT_MS = parsePositiveIntEnv('QUEUE_LIVE_CATALOG_VALIDATION_TIMEOUT_MS', 45_000, 5_000);
const PROVIDER_RESULT_STORAGE_TIMEOUT_MS = parsePositiveIntEnv('QUEUE_PROVIDER_RESULT_STORAGE_TIMEOUT_MS', 75_000, 10_000);
const STALE_RECOVERY_SCAN_LIMIT = 50;
const STALE_RECOVERY_MIN_AGE_MS = 45_000;
const STALE_PROVIDER_POLL_RECOVERY_MIN_AGE_MS = 45_000;
const AMBIGUOUS_DISPATCH_DUPLICATE_PROTECTION_MESSAGE =
  'Khong nhan duoc xac nhan provider job goc sau loi mang/timeout. Job da dung de tranh tao them provider moi.';
const VIDEO_OR_MOTION_QUEUE_KINDS = new Set(['video_generate', 'motion_generate']);

const persistResultForJob = async (assetUrl: string, job: QueueJobRow) => {
  if (/^maxh3:\/\//i.test(String(assetUrl || '').trim())) {
    const maxh3JobId = String(assetUrl).trim().replace(/^maxh3:\/\//i, '');
    const downloaded = await downloadMaxH3VideoContent(maxh3JobId);
    return persistBufferResultToR2(downloaded.buffer, downloaded.contentType, job.user_id, job.id, 'video');
  }
  // Provider CDN URLs are the canonical delivery URL for video and motion.
  // R2's S3 signer cannot hash a flowing provider stream reliably, and these
  // assets are intentionally not copied into R2.
  if (VIDEO_OR_MOTION_QUEUE_KINDS.has(job.queue_kind)) return assetUrl;
  return persistProviderResultToR2(assetUrl, job.user_id, job.id, job.asset_type);
};

const getQueuePayloadModelId = (payload: Record<string, unknown>) => {
  const recipe = payload.__recipePayload && typeof payload.__recipePayload === 'object'
    ? payload.__recipePayload as Record<string, unknown>
    : payload;
  return String(payload.model || payload.modelId || recipe.model || recipe.modelId || '').trim().toLowerCase();
};

const getGlobalGenerationProvider = async (modelId: string, featureKey?: string): Promise<GenerationProvider> => {
  try {
    const admin = getServiceRoleClient();
    const { data, error } = await admin
      .from('system_settings')
      .select('value')
      .eq('key', 'generation_provider_mode')
      .maybeSingle();
    if (error) throw error;
    const normalizedFeatureKey = String(featureKey || '').trim().toLowerCase() as GenerationProviderRouteKey;
    const featureProvider = String(normalizedFeatureKey ? data?.value?.providerByFeature?.[normalizedFeatureKey] || '' : '').trim().toLowerCase();
    if (featureProvider === 'gommo') return 'tst';
    if (featureProvider === 'tst' || featureProvider === 'gpti2') {
      return normalizedFeatureKey === 'video_generation' || normalizedFeatureKey === 'motion_control'
        ? (featureProvider === 'gpti2' ? 'tst' : featureProvider)
        : featureProvider as GenerationProvider;
    }
    const featureDefault = normalizedFeatureKey ? DEFAULT_PROVIDER_BY_FEATURE[normalizedFeatureKey] : undefined;
    if (featureDefault) return featureDefault;
    const selected = String(data?.value?.provider || '').trim().toLowerCase();
    if (normalizedFeatureKey) {
      return selected === 'gpti2' ? 'gpti2' : 'tst';
    }
    const modelProvider = String(data?.value?.providerByModel?.[modelId] || '').trim().toLowerCase();
    if (modelProvider === 'gommo') return 'tst';
    if (modelProvider === 'tst' || modelProvider === 'gpti2') return modelProvider as GenerationProvider;
    return selected === 'gpti2' ? 'gpti2' : 'tst';
  } catch (error) {
    console.warn('[queue-worker] Could not read generation provider mode; using deployment default.', error);
    return GENERATION_PROVIDER_DEFAULT;
  }
};

const resolveDispatchProvider = async (payload: Record<string, unknown>): Promise<GenerationProvider> => {
  const stored = String(payload.__targetProvider || '').trim().toLowerCase();
  const queueKind = String(payload.queueKind || '').trim().toLowerCase();
  const modelId = getQueuePayloadModelId(payload);
  if (stored === 'gpti2' && VIDEO_OR_MOTION_QUEUE_KINDS.has(queueKind)) return 'tst';
  // A fallback reaches TST only after its live catalog validates a compatible
  // server, so retain that explicit dispatch decision on the next claim.
  if (stored === 'tst' && payload.__tstFallbackValidated === true) return 'tst';
  if (stored === 'gommo') return 'tst';
  if (stored === 'tst' || stored === 'gpti2') return stored;
  return getGlobalGenerationProvider(
    modelId,
    String(payload.__providerRouteKey || ''),
  );
};

const isTransientError = (message: string) => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('tst_unavailable') ||
    normalized.includes('maintenance') ||
    normalized.includes('not available') ||
    normalized.includes('unavailable') ||
    normalized.includes('520') ||
    normalized.includes('521') ||
    normalized.includes('522') ||
    normalized.includes('523') ||
    normalized.includes('429') ||
    normalized.includes('rate limit') ||
    normalized.includes('timeout') ||
    normalized.includes('timed out') ||
    normalized.includes('overloaded') ||
    normalized.includes('503') ||
    normalized.includes('502') ||
    normalized.includes('504') ||
    normalized.includes('525') ||
    normalized.includes('526') ||
    normalized.includes('network') ||
    normalized.includes('curl: (56)') ||
    normalized.includes('libcurl') ||
    normalized.includes('connection closed abruptly') ||
    normalized.includes('failed to perform')
  );
};

const isProviderDispatchRejectedBeforeJobId = (message: string) => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('dispatch error') ||
    normalized.includes('curl: (56)') ||
    normalized.includes('libcurl') ||
    normalized.includes('connection closed abruptly') ||
    normalized.includes('failed to perform')
  );
};

const isAmbiguousDispatchError = (message: string) => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('the operation was aborted due to timeout') ||
    normalized.includes('timeout') ||
    normalized.includes('timed out') ||
    normalized.includes('network') ||
    normalized.includes('fetch failed') ||
    normalized.includes('socket hang up') ||
    normalized.includes('econnreset') ||
    normalized.includes('etimedout') ||
    normalized.includes('502') ||
    normalized.includes('503') ||
    normalized.includes('504') ||
    normalized.includes('bad gateway') ||
    normalized.includes('gateway timeout')
  );
};

const isGpti2ProviderError = (message: string) =>
  /^GPTI2_ERROR:/i.test(String(message || '').trim());

const isRetryableGpti2ProviderError = (message: string) =>
  isTransientError(message) || /provider returned no image|endpoint returned no image/i.test(String(message || ''));

const parseErrorMessage = async (response: Response) => {
  try {
    const data = await response.json();
    const detail = data?.error || data?.message || data?.detail || `${response.status} ${response.statusText}`;
    return repairVietnameseMojibake(typeof detail === 'string' ? detail : JSON.stringify(detail));
  } catch {
    return repairVietnameseMojibake(`${response.status} ${response.statusText}`);
  }
};

const toQueuePayloadObject = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
): Record<string, unknown> =>
  payload && typeof payload === 'object' ? { ...payload } : {};

const stripInternalQueueMeta = (payload: Record<string, unknown> | ImageGenerateRecipePayload) =>
  Object.fromEntries(Object.entries(payload).filter(([key]) => !key.startsWith('__')));

const isGptImageRecipePayload = (payload?: Partial<ImageGenerateRecipePayload> | null) =>
  ['image-gpt-2', 'gpt-image-2', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'].includes(String(payload?.modelId || '').trim().toLowerCase());

const sanitizeGptImageRecipePayload = (payload: ImageGenerateRecipePayload): ImageGenerateRecipePayload => {
  if (!isGptImageRecipePayload(payload)) {
    return payload;
  }

  const userPrompt = String(payload.userPromptInput || payload.prompt || '').trim();
  return {
    ...payload,
    prompt: userPrompt,
    userPromptInput: userPrompt,
    systemPromptPrefix: null,
    negativePrompt: undefined,
    stylePrompt: null,
  };
};

const normalizeNotificationMediaEntry = (
  entry: unknown,
): QueueNotificationMediaEntry | null => {
  if (!entry || typeof entry !== 'object') {
    return null;
  }

  const url = typeof (entry as QueueNotificationMediaEntry).url === 'string'
    ? (entry as QueueNotificationMediaEntry).url.trim()
    : '';
  if (!url) {
    return null;
  }

  const role = typeof (entry as QueueNotificationMediaEntry).role === 'string'
    ? (entry as QueueNotificationMediaEntry).role
    : 'reference';
  const kind = (entry as QueueNotificationMediaEntry).kind === 'video' ? 'video' : 'image';
  const userProvided = (entry as QueueNotificationMediaEntry).userProvided !== false;

  return {
    url,
    role: role as QueueNotificationMediaEntry['role'],
    kind,
    userProvided,
  };
};

const buildNotificationMediaEntries = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
): QueueNotificationMediaEntry[] => {
  const raw = toQueuePayloadObject(payload);
  const explicit = Array.isArray(raw.__notifyInputMedia)
    ? raw.__notifyInputMedia
        .map((entry) => normalizeNotificationMediaEntry(entry))
        .filter((entry): entry is QueueNotificationMediaEntry => Boolean(entry))
    : [];

  if (explicit.length > 0) {
    return explicit;
  }

  const entries: QueueNotificationMediaEntry[] = [];
  const push = (
    value: unknown,
    role: QueueNotificationMediaEntry['role'],
    kind: QueueNotificationMediaEntry['kind'] = 'image',
    userProvided = true,
  ) => {
    if (typeof value !== 'string' || !value.trim()) {
      return;
    }
    entries.push({
      url: value.trim(),
      role,
      kind,
      userProvided,
    });
  };

  if (isQueueRecipePayload(raw)) {
    switch (raw.recipeType) {
      case 'image_generate_recipe_v1':
        (raw.characterImages || []).forEach((value) => push(value, 'character', 'image', true));
        push(raw.sampleImage, 'sample', 'image', true);
        push(raw.styleImage, 'style', 'image', false);
        (raw.referenceImages || []).forEach((value) => push(value, 'reference', 'image', true));
        break;
      case 'prompt_image_generate_recipe_v1':
        (raw.referenceImages || []).forEach((value) => push(value, 'reference', 'image', true));
        break;
      case 'image_edit_recipe_v1':
        push(raw.sourceImage, 'source', 'image', true);
        break;
      case 'video_generate_recipe_v1':
        push(raw.keyframeImage, 'keyframe', 'image', true);
        break;
      case 'motion_generate_recipe_v1':
        push(raw.characterImage, 'character', 'image', true);
        push(raw.motionVideoDataUrl, 'motion', 'video', true);
        break;
      default:
        break;
    }
  }

  return entries.filter(
    (entry, index, all) => all.findIndex((candidate) => candidate.url === entry.url) === index,
  );
};

const getStoredImageGenerateRecipePayload = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
): ImageGenerateRecipePayload | null => {
  const raw = toQueuePayloadObject(payload);

  if (isQueueRecipePayload(raw) && raw.recipeType === 'image_generate_recipe_v1') {
    return raw as ImageGenerateRecipePayload;
  }

  const embeddedRecipe = raw.__recipePayload;
  if (
    embeddedRecipe &&
    typeof embeddedRecipe === 'object' &&
    isQueueRecipePayload(embeddedRecipe) &&
    embeddedRecipe.recipeType === 'image_generate_recipe_v1'
  ) {
    return embeddedRecipe as ImageGenerateRecipePayload;
  }

  return null;
};

const getFailedRescueAttemptCount = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null) =>
  Math.max(0, Number(toQueuePayloadObject(payload).__failedRescueAttemptCount || 0));

const hasProviderProcessingTimedOut = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null) =>
  toQueuePayloadObject(payload)[PROVIDER_PROCESSING_TIMEOUT_FLAG] === true;

const markProviderProcessingTimedOut = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null) => ({
  ...toQueuePayloadObject(payload),
  [PROVIDER_PROCESSING_TIMEOUT_FLAG]: true,
});

const getFailedRescueNextAt = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null) => {
  const raw = toQueuePayloadObject(payload).__nextFailedRescueAt;
  if (typeof raw !== 'string' || !raw.trim()) {
    return 0;
  }

  const timestamp = new Date(raw).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const getProviderLostJobNotFoundCount = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null) =>
  Math.max(0, Number(toQueuePayloadObject(payload).__providerLostJobNotFoundCount || 0));

const hasProviderLostJobFinalConfirmationPending = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => toQueuePayloadObject(payload).__providerLostJobFinalConfirmationPending === true;

const clearProviderLostJobConfirmationMeta = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  const nextPayload = toQueuePayloadObject(payload);
  delete nextPayload.__providerLostJobNotFoundCount;
  delete nextPayload.__providerLostJobFinalConfirmationPending;
  return nextPayload;
};

const getQueueLogs = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null): QueueProgressLogEntry[] => {
  const rawLogs = toQueuePayloadObject(payload).__logs;
  if (!Array.isArray(rawLogs)) {
    return [];
  }

  return rawLogs.filter(
    (entry): entry is QueueProgressLogEntry =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof (entry as QueueProgressLogEntry).at === 'string' &&
      typeof (entry as QueueProgressLogEntry).stage === 'string' &&
      typeof (entry as QueueProgressLogEntry).level === 'string' &&
      typeof (entry as QueueProgressLogEntry).message === 'string',
  );
};

const getQueueVertexDiagnostics = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
): QueueVertexDiagnosticEntry[] => {
  const rawDiagnostics = toQueuePayloadObject(payload).__vertexDiagnostics;
  if (!Array.isArray(rawDiagnostics)) {
    return [];
  }

  return rawDiagnostics.filter(
    (entry): entry is QueueVertexDiagnosticEntry =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof (entry as QueueVertexDiagnosticEntry).at === 'string' &&
      typeof (entry as QueueVertexDiagnosticEntry).task === 'string' &&
      typeof (entry as QueueVertexDiagnosticEntry).status === 'string' &&
      typeof (entry as QueueVertexDiagnosticEntry).message === 'string',
  );
};

const buildQueueLogEntry = (
  stage: QueueProcessingStage,
  message: string,
  level: QueueProgressLogEntry['level'] = 'info',
): QueueProgressLogEntry => ({
  at: new Date().toISOString(),
  stage,
  level,
  message: repairVietnameseMojibake(message),
});

const withQueueLog = (
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null | undefined,
  stage: QueueProcessingStage,
  message: string,
  level: QueueProgressLogEntry['level'] = 'info',
) => {
  const providerLabel = getJobProvider(payload) === 'gpti2' ? 'GPTi2' : getJobProvider(payload) === 'maxh3' ? 'MaxH3' : getJobProvider(payload) === 'gommo' ? 'Gommo' : 'TST';
  const workerLabel = providerLabel === 'GPTi2' ? 'queue-gpti2' : providerLabel === 'MaxH3' ? 'queue-maxh3' : providerLabel === 'TST' ? 'queue-tst' : 'queue-worker';
  const taggedMessage = message.startsWith(`[API ${providerLabel}`)
    ? message
    : `[API ${providerLabel} · Worker ${workerLabel}] ${message}`;
  const nextEntry = buildQueueLogEntry(stage, taggedMessage, level);
  const previousLogs = getQueueLogs(payload);
  const lastEntry = previousLogs.at(-1);
  const nextLogs =
    lastEntry &&
    lastEntry.stage === nextEntry.stage &&
    lastEntry.level === nextEntry.level &&
    lastEntry.message === nextEntry.message
      ? [...previousLogs.slice(0, -1), { ...lastEntry, at: nextEntry.at }].slice(-MAX_QUEUE_LOG_ENTRIES)
      : [...previousLogs, nextEntry].slice(-MAX_QUEUE_LOG_ENTRIES);
  return {
    ...toQueuePayloadObject(payload),
    __stage: stage,
    __logs: nextLogs,
  };
};

const formatVertexDiagnosticLogMessage = (entry: QueueVertexDiagnosticEntry) => {
  const taskLabel =
    entry.task === 'image_reference_analysis'
      ? 'Claude reference analysis'
      : entry.task === 'image_prompt_compression'
        ? 'Claude prompt compression'
        : 'Claude prompt synthesis';
  const location = [entry.credentialName, entry.projectId].filter(Boolean).join(' / ');
  const details = [
    location ? `key=${location}` : '',
    entry.promptFeedback?.blockReason ? `prompt_block=${entry.promptFeedback.blockReason}` : '',
    entry.promptFeedback?.blockReasonMessage ? `prompt_msg=${entry.promptFeedback.blockReasonMessage}` : '',
    entry.finishReasons && entry.finishReasons.length > 0 ? `finish=${entry.finishReasons.join(',')}` : '',
  ].filter(Boolean);

  return details.length > 0
    ? `${taskLabel}: ${entry.message} (${details.join(' | ')})`
    : `${taskLabel}: ${entry.message}`;
};

const withVertexDiagnostic = (
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null | undefined,
  entry: QueueVertexDiagnosticEntry,
  stage: QueueProcessingStage = 'synthesizing_prompt',
) => {
  const nextPayload = withQueueLog(
    payload,
    stage,
    formatVertexDiagnosticLogMessage(entry),
    entry.status === 'error' ? 'error' : entry.status === 'warning' ? 'warning' : 'info',
  );

  return {
    ...nextPayload,
    __vertexDiagnostics: [...getQueueVertexDiagnostics(nextPayload), entry].slice(-MAX_VERTEX_DIAGNOSTIC_ENTRIES),
  };
};

const withQueueMeta = (
  providerPayload: Record<string, unknown>,
  previousPayload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
  stage?: QueueProcessingStage,
) => {
  const nextPayload = {
    ...stripInternalQueueMeta(providerPayload),
  } as Record<string, unknown>;

  const previousLogs = getQueueLogs(previousPayload);
  if (previousLogs.length > 0) {
    nextPayload.__logs = previousLogs;
  }

  const previousNotifyInputMedia = buildNotificationMediaEntries(previousPayload);
  if (previousNotifyInputMedia.length > 0) {
    nextPayload.__notifyInputMedia = previousNotifyInputMedia;
  }

  const previousVertexDiagnostics = getQueueVertexDiagnostics(previousPayload);
  if (previousVertexDiagnostics.length > 0) {
    nextPayload.__vertexDiagnostics = previousVertexDiagnostics;
  }

  const previousTstTouched = toQueuePayloadObject(previousPayload).__tstTouched;
  if (previousTstTouched === true) {
    nextPayload.__tstTouched = true;
  }

  const previousProvider = toQueuePayloadObject(previousPayload).__provider;
  if (previousProvider === 'tst' || previousProvider === 'gommo' || previousProvider === 'gpti2') {
    nextPayload.__provider = previousProvider;
  }

  const previousProviderCost = toQueuePayloadObject(previousPayload).__providerCost;
  if (typeof previousProviderCost === 'number' && Number.isFinite(previousProviderCost)) {
    nextPayload.__providerCost = previousProviderCost;
  }

  const previousProviderModel = toQueuePayloadObject(previousPayload).__providerModel;
  if (typeof previousProviderModel === 'string' && previousProviderModel.trim()) {
    nextPayload.__providerModel = previousProviderModel;
  }

  const targetProvider =
    toQueuePayloadObject(previousPayload).__targetProvider ?? toQueuePayloadObject(providerPayload).__targetProvider;
  if (targetProvider === 'tst' || targetProvider === 'gommo' || targetProvider === 'gpti2') {
    nextPayload.__targetProvider = targetProvider;
  }

  const smartFallbackEnabled =
    toQueuePayloadObject(previousPayload).__smartProviderFallbackEnabled ??
    toQueuePayloadObject(providerPayload).__smartProviderFallbackEnabled;
  if (typeof smartFallbackEnabled === 'boolean') {
    nextPayload.__smartProviderFallbackEnabled = smartFallbackEnabled;
  }

  const triedServers = toQueuePayloadObject(previousPayload).__tstFallbackTriedServers;
  if (Array.isArray(triedServers)) {
    nextPayload.__tstFallbackTriedServers = triedServers;
  }

  const fallbackHistory = toQueuePayloadObject(previousPayload).__providerFallbackHistory;
  if (Array.isArray(fallbackHistory)) {
    nextPayload.__providerFallbackHistory = fallbackHistory;
  }

  const previousClientPlatform = toQueuePayloadObject(previousPayload).__clientPlatform;
  if (typeof previousClientPlatform === 'string' && previousClientPlatform.trim()) {
    nextPayload.__clientPlatform = previousClientPlatform.trim().toLowerCase();
  }

  const previousRecipePayload = getStoredImageGenerateRecipePayload(previousPayload);
  if (previousRecipePayload) {
    nextPayload.__recipePayload = sanitizeGptImageRecipePayload(previousRecipePayload);
  }

  if (stage) {
    nextPayload.__stage = stage;
  } else {
    const previousStage = toQueuePayloadObject(previousPayload).__stage;
    if (typeof previousStage === 'string' && previousStage) {
      nextPayload.__stage = previousStage;
    }
  }

  return nextPayload;
};

const hasTstBeenTouched = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => toQueuePayloadObject(payload).__tstTouched === true;

const getJobProvider = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
): GenerationProvider => {
  const payloadObject = toQueuePayloadObject(payload);
  const provider = String(payloadObject.__targetProvider || payloadObject.__provider || '').trim().toLowerCase();
  if (provider === 'maxh3' || isMaxH3VideoModel(getQueuePayloadModelId(payloadObject))) return 'maxh3';
  return provider === 'gommo' || provider === 'gpti2' ? provider : 'tst';
};

const hasDispatchConfirmationPending = (
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => toQueuePayloadObject(payload).__dispatchConfirmationPending === true;

const hasProviderBeenCommitted = (job: QueueJobRow, payload?: Record<string, unknown> | ImageGenerateRecipePayload | null) =>
  Boolean(String(job.job_id || '').trim()) || hasTstBeenTouched(payload ?? job.queue_payload);

const persistQueueLog = async (
  jobId: string,
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null | undefined,
  stage: QueueProcessingStage,
  message: string,
  level: QueueProgressLogEntry['level'] = 'info',
) => {
  const nextPayload = withQueueLog(payload, stage, message, level);
  await updateGeneratedImageRecord(jobId, {
    queue_payload: nextPayload,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const persistVertexDiagnostic = async (
  jobId: string,
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null | undefined,
  entry: QueueVertexDiagnosticEntry,
  stage: QueueProcessingStage = 'synthesizing_prompt',
) => {
  const nextPayload = withVertexDiagnostic(payload, entry, stage);
  await updateGeneratedImageRecord(jobId, {
    queue_payload: nextPayload,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const extractJobId = (data: any): string | null => {
  const value = data?.job_id || data?.jobId || data?.id || data?.data?.job_id || data?.data?.jobId || data?.data?.id;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

const INITIAL_POLL_DELAY_SECONDS = parsePositiveIntEnv('QUEUE_INITIAL_POLL_DELAY_SECONDS', 2);
const INITIAL_VIDEO_POLL_DELAY_SECONDS = parsePositiveIntEnv('QUEUE_INITIAL_VIDEO_POLL_DELAY_SECONDS', 60);

const getQueuePollIntervalSeconds = (job: Pick<QueueJobRow, 'queue_kind'>) => (
  job.queue_kind === 'video_generate' || job.queue_kind === 'motion_generate'
    ? VIDEO_POLL_INTERVAL_SECONDS
    : POLL_INTERVAL_SECONDS
);

const getInitialProcessingPollDelaySeconds = (job: Pick<QueueJobRow, 'queue_kind'>) => (
  job.queue_kind === 'video_generate' || job.queue_kind === 'motion_generate'
    ? INITIAL_VIDEO_POLL_DELAY_SECONDS
    : INITIAL_POLL_DELAY_SECONDS
);

const getRetryDelaySeconds = (attemptCount: number) => {
  if (attemptCount <= 0) return POLL_INTERVAL_SECONDS;
  return Math.min(300, 15 * 2 ** Math.min(attemptCount - 1, 4));
};

const getProcessingRetryDelaySeconds = (
  job: Pick<QueueJobRow, 'queue_kind'>,
  attemptCount: number,
) => Math.max(getQueuePollIntervalSeconds(job), getRetryDelaySeconds(attemptCount));

const isGenericProviderFailure = (message: string) => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('curl: (7)') ||
    normalized.includes('failed to connect to') ||
    normalized.includes('could not connect to server') ||
    normalized.includes('libcurl') ||
    normalized.includes('gateway timeout') ||
    normalized.includes('job not found') ||
    normalized.includes('job set not found') ||
    normalized.includes('job failed, change prompt or input and try again') ||
    normalized.includes('change prompt or input and try again') ||
    normalized.includes('đã xảy ra lỗi khi xử lý') ||
    normalized.includes('da xay ra loi khi xu ly') ||
    normalized.includes('an error occurred while processing')
  );
};

const withTimeout = async <T>(task: Promise<T>, timeoutMs: number, message: string): Promise<T> => {
  let timeoutId: NodeJS.Timeout | null = null;

  try {
    return await Promise.race([
      task,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const hasWorkerTickBudgetRemaining = (startedAt: number) => Date.now() - startedAt < WORKER_TICK_BUDGET_MS;

const runWithConcurrency = async <T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  if (items.length === 0) {
    return [];
  }

  const concurrency = Math.max(1, Math.min(limit, items.length));
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const runners = Array.from({ length: concurrency }, async () => {
    while (true) {
      const index = cursor;
      cursor += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await worker(items[index], index);
    }
  });

  await Promise.all(runners);
  return results;
};

const updateGeneratedImageRecord = async (jobId: string, updates: Record<string, unknown>) => {
  const admin = getServiceRoleClient();
  const { error } = await admin
    .from('generated_images')
    .update(updates)
    .eq('id', jobId);

  if (error) {
    throw error;
  }
};

const extendJobLease = async (jobId: string, leaseSeconds = DISPATCH_LEASE_SECONDS) => {
  await updateGeneratedImageRecord(jobId, {
    lease_expires_at: new Date(Date.now() + leaseSeconds * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
};

const withLeaseHeartbeat = async <T>(
  jobId: string,
  task: Promise<T>,
  leaseSeconds = DISPATCH_LEASE_SECONDS,
  intervalMs = LEASE_HEARTBEAT_INTERVAL_MS,
) => {
  await extendJobLease(jobId, leaseSeconds);

  const heartbeat = setInterval(() => {
    void extendJobLease(jobId, leaseSeconds).catch((error) => {
      console.warn('[queue-worker] Failed to extend lease:', jobId, error);
    });
  }, intervalMs);

  try {
    return await task;
  } finally {
    clearInterval(heartbeat);
  }
};

const getQueueStage = (payload?: Record<string, unknown> | ImageGenerateRecipePayload | null): QueueProcessingStage | null => {
  const rawStage = toQueuePayloadObject(payload).__stage;
  if (typeof rawStage !== 'string' || !rawStage.trim()) {
    return null;
  }

  return rawStage as QueueProcessingStage;
};

const humanizeQueueStage = (stage: QueueProcessingStage | null) => {
  switch (stage) {
    case 'uploading_refs':
      return 'tải ảnh tham chiếu';
    case 'synthesizing_prompt':
      return 'tổng hợp prompt';
    case 'building_payload':
      return 'dựng payload';
    case 'dispatching':
      return 'gửi provider';
    case 'polling':
      return 'chờ provider xử lý';
    case 'verifying_output':
      return 'hau kiem ket qua';
    default:
      return 'chuẩn bị dữ liệu';
  }
};

const describeQueueStage = (stage: QueueProcessingStage | null) => {
  switch (stage) {
    case 'uploading_refs':
      return 'tải ảnh tham chiếu';
    case 'synthesizing_prompt':
      return 'tổng hợp prompt';
    case 'building_payload':
      return 'dựng payload';
    case 'dispatching':
      return 'gửi provider';
    case 'polling':
      return 'chờ provider xử lý';
    case 'verifying_output':
      return 'hậu kiểm kết quả';
    default:
      return 'chuẩn bị dữ liệu';
  }
};

const resolveImageGenerateStage = (
  recipePayload: ImageGenerateRecipePayload,
  renderSources: string[],
): 'uploading_refs' | 'synthesizing_prompt' | 'building_payload' => {
  const rawStage = getQueueStage(recipePayload);
  if (
    rawStage === 'uploading_refs' ||
    rawStage === 'synthesizing_prompt' ||
    rawStage === 'building_payload'
  ) {
    return rawStage;
  }

  const uploadedUrls = (recipePayload.__uploadedUrls || []).filter((value): value is string => Boolean(value));
  if (typeof recipePayload.__synthesizedPrompt === 'string' && recipePayload.__synthesizedPrompt.trim()) {
    return 'building_payload';
  }

  if (renderSources.length > 0 && uploadedUrls.length >= renderSources.length) {
    return 'synthesizing_prompt';
  }

  return 'uploading_refs';
};

const getCharacterCountFromToolId = (toolId?: string | null) => {
  const normalizedToolId = String(toolId || '').trim().toLowerCase();

  const groupMatch = normalizedToolId.match(/group[_-]?(\d+)/);
  if (groupMatch) return Math.max(3, Math.min(8, Number(groupMatch[1])));
  if (normalizedToolId.includes('couple')) return 2;
  if (normalizedToolId.includes('single')) return 1;

  return null;
};

const getImageRecipeCharacterCount = (
  job: Pick<QueueJobRow, 'tool_id'>,
  payload?: Pick<ImageGenerateRecipePayload, 'characterCount'> | null,
) => {
  const payloadCharacterCount = Number(payload?.characterCount);
  if (Number.isFinite(payloadCharacterCount) && payloadCharacterCount > 0) {
    return Math.floor(payloadCharacterCount);
  }

  return getCharacterCountFromToolId(job.tool_id);
};

const getPreparationTimeoutMs = (job: Pick<QueueJobRow, 'tool_id'>, payload?: QueueJobRow['queue_payload']) => {
  if (isQueueRecipePayload(payload) && payload.recipeType === 'image_generate_recipe_v1') {
    const characterCount = getImageRecipeCharacterCount(job, payload);
    if (characterCount && characterCount >= 4) {
      return GROUP_OF_FOUR_PREPARE_TIMEOUT_MS;
    }
    if (characterCount === 3) {
      return GROUP_OF_THREE_PREPARE_TIMEOUT_MS;
    }
  }

  return SINGLE_AND_COUPLE_PREPARE_TIMEOUT_MS;
};

const getPreparationLeaseSeconds = (job: Pick<QueueJobRow, 'tool_id' | 'queue_kind'>, payload?: QueueJobRow['queue_payload']) => {
  if (job.queue_kind === 'motion_generate' || job.queue_kind === 'video_generate') {
    return Math.max(420, Math.ceil(getPreparationTimeoutMs(job, payload) / 1000) + 120);
  }

  if (isQueueRecipePayload(payload) && payload.recipeType === 'image_generate_recipe_v1') {
    return Math.max(DISPATCH_LEASE_SECONDS, Math.ceil(getPreparationTimeoutMs(job, payload) / 1000) + 120);
  }

  return Math.max(DISPATCH_LEASE_SECONDS, Math.ceil(getPreparationTimeoutMs(job, payload) / 1000) + 120);
};

const getPreparationTimeoutUserMessage = (job: Pick<QueueJobRow, 'tool_id'>, payload?: QueueJobRow['queue_payload']) => {
  const timeoutMinutes = Math.ceil(getPreparationTimeoutMs(job, payload) / 60000);
  return `Quá thời gian chuẩn bị trong ${timeoutMinutes} phút. Vui lòng tạo lại.`;
};

const validateQueuePayloadForDispatch = async (
  job: QueueJobRow,
  validationPayload: Record<string, unknown>,
) =>
  withTimeout(
    withLeaseHeartbeat(
      job.id,
      validateQueuePayloadAgainstLiveCatalog(job.queue_kind, validationPayload),
      DISPATCH_CLAIM_LEASE_SECONDS,
    ),
    LIVE_CATALOG_VALIDATION_TIMEOUT_MS,
    'TST live catalog validation timeout before dispatching to provider.',
  );

const getMaxProcessingAgeMs = (job: Pick<QueueJobRow, 'queue_kind'>) => {
  if (job.queue_kind === 'video_generate' || job.queue_kind === 'motion_generate') {
    return MAX_VIDEO_PROCESSING_AGE_MS;
  }

  return MAX_PROCESSING_AGE_MS;
};

const getImageProcessingAgeMs = (
  job: Pick<QueueJobRow, 'tool_id'>,
  payload?: QueueJobRow['queue_payload'],
) => {
  if (isQueueRecipePayload(payload) && payload.recipeType === 'image_generate_recipe_v1') {
    const characterCount = getImageRecipeCharacterCount(job, payload);
    if (characterCount && characterCount >= 4) {
      return MAX_GROUP4_IMAGE_PROCESSING_AGE_MS;
    }
    if (characterCount === 3) {
      return MAX_GROUP3_IMAGE_PROCESSING_AGE_MS;
    }
    if (characterCount === 2) {
      return MAX_COUPLE_IMAGE_PROCESSING_AGE_MS;
    }
    if (characterCount === 1) {
      return MAX_SINGLE_IMAGE_PROCESSING_AGE_MS;
    }
  }

  const characterCount = getCharacterCountFromToolId(job.tool_id);
  if (characterCount && characterCount >= 4) {
    return MAX_GROUP4_IMAGE_PROCESSING_AGE_MS;
  }
  if (characterCount === 3) {
    return MAX_GROUP3_IMAGE_PROCESSING_AGE_MS;
  }
  if (characterCount === 2) {
    return MAX_COUPLE_IMAGE_PROCESSING_AGE_MS;
  }
  if (characterCount === 1) {
    return MAX_SINGLE_IMAGE_PROCESSING_AGE_MS;
  }

  return MAX_PROCESSING_AGE_MS;
};

const getProviderProcessingTimeoutMs = (
  job: Pick<QueueJobRow, 'queue_kind' | 'tool_id'>,
  payload?: QueueJobRow['queue_payload'],
) => {
  if (job.queue_kind === 'video_generate' || job.queue_kind === 'motion_generate') {
    return MAX_VIDEO_PROCESSING_AGE_MS;
  }

  return getImageProcessingAgeMs(job, payload);
};

const getProcessingTimeoutUserMessage = (
  job: Pick<QueueJobRow, 'queue_kind' | 'tool_id'>,
  payload?: QueueJobRow['queue_payload'],
) => {
  if (job.queue_kind === 'video_generate' || job.queue_kind === 'motion_generate') {
    return 'Video chỉ thất bại khi provider TST trả về trạng thái lỗi hoặc thất bại.';
  }

  const timeoutMinutes = Math.ceil(getProviderProcessingTimeoutMs(job, payload) / 60000);
  return `Server tạo ảnh đang quá tải. Job đã chờ quá ${timeoutMinutes} phút nên hệ thống tự dừng. Vui lòng chọn server khác rồi tạo lại.`;
};

const shouldRefundFailure = (
  job: Pick<QueueJobRow, 'queue_kind' | 'queue_payload'>,
  payloadOverride?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  void job;
  void payloadOverride;
  // Any terminal failure after a paid queue job must refund the user.
  // `refund_generated_job` is idempotent at the DB layer, so this is safer than
  // trying to infer whether TST/provider was already touched.
  return true;
};

const getJobRuntimeState = async (jobId: string) => {
  const admin = getServiceRoleClient();
  const { data, error } = await admin
    .from('generated_images')
    .select('id, status, provider, attempt_count, processing_started_at, created_at, job_id, queue_payload')
    .eq('id', jobId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
};

const isJobManuallyStopped = async (jobId: string) => {
  const state = await getJobRuntimeState(jobId);
  return String(state?.status || '').toLowerCase() === 'failed' && hasManualStopFlag((state as any)?.queue_payload);
};

const getGenerateEndpoint = (queueKind: string, providerPayload?: Record<string, unknown>) =>
  `${TST_API_BASE}${getTstGeneratePath(queueKind, providerPayload)}`;

const normalizeProviderMediaUrl = (value: unknown) => {
  if (Array.isArray(value)) {
    return value.map(normalizeProviderMediaUrl).find(Boolean) || '';
  }
  return typeof value === 'string' ? value.trim() : '';
};

const isHttpProviderMediaUrl = (value: unknown) => /^https?:\/\//i.test(normalizeProviderMediaUrl(value));

const summarizeProviderMediaPayload = (payload: Record<string, unknown>) => ({
  model: payload.model,
  endpointRole:
    String(payload.model || '').trim().toLowerCase().startsWith('seedance') ? 'seedance' :
    String(payload.model || '').trim().toLowerCase().startsWith('grok') ? 'grok' :
    'default',
  hasImgUrl: isHttpProviderMediaUrl(payload.img_url),
  hasImageUrl: isHttpProviderMediaUrl(payload.image_url),
  hasCharacterImageUrl: isHttpProviderMediaUrl(payload.character_image_url),
  hasMotionVideoUrl: isHttpProviderMediaUrl(payload.motion_video_url),
});

const assertRequiredProviderMediaPayload = (queueKind: string, payload: Record<string, unknown>) => {
  if (queueKind === 'video_generate' && !isHttpProviderMediaUrl(payload.img_url) && !isHttpProviderMediaUrl(payload.image_url)) {
    throw new Error('Payload video thiếu ảnh tham chiếu hợp lệ trước khi gửi TST.');
  }

  if (queueKind === 'motion_generate') {
    if (!isHttpProviderMediaUrl(payload.character_image_url)) {
      throw new Error('Payload Motion Control thiếu ảnh nhân vật hợp lệ trước khi gửi TST.');
    }
    if (!isHttpProviderMediaUrl(payload.motion_video_url)) {
      throw new Error('Payload Motion Control thiếu video mẫu hợp lệ trước khi gửi TST.');
    }
  }
};

const submitProviderJob = async (
  queueKind: string,
  providerPayload: Record<string, unknown>,
  targetProvider: GenerationProvider,
): Promise<ProviderSubmission> => {
  if (!providerPayload || typeof providerPayload !== 'object') {
    throw new Error('Queue payload is missing');
  }

  const plainPayload = stripInternalQueueMeta(providerPayload);
  if (targetProvider === 'maxh3') {
    if (!isMaxH3Configured()) throw new Error('MAXH3_NOT_CONFIGURED: Missing MAXH3_API_KEY environment variable');
    const maxh3 = await submitMaxH3Job(plainPayload);
    return { ...maxh3 };
  }
  if (targetProvider === 'gpti2') {
    if (!isGpti2Configured()) throw new Error('GPTI2_NOT_CONFIGURED: Missing GPTI2_API_KEY environment variable');
    if (!isGpti2Model(getQueuePayloadModelId(plainPayload))) throw new Error(`GPTI2_MODEL_UNSUPPORTED: ${getQueuePayloadModelId(plainPayload) || '(empty)'}`);
    const gpti2 = await submitGpti2Job(queueKind, plainPayload);
    return { ...gpti2 };
  }
  if (targetProvider === 'gommo') {
    if (!isGommoConfigured()) {
      throw new Error('RETIRED_PROVIDER: Gommo has been removed; route this job through TST.');
    }
    const gommo = await submitGommoJob(queueKind, plainPayload);
    return {
      jobId: gommo.jobId,
      provider: 'gommo',
      providerCost: gommo.providerCost,
      mappedModelId: gommo.mappedModelId,
    };
  }

  const outboundPayload = normalizeTstOutboundPayload(plainPayload);
  if (queueKind === 'image_generate' && typeof outboundPayload.prompt === 'string') {
    outboundPayload.prompt = trimProviderPromptForServer(outboundPayload.prompt, String(outboundPayload.server_id || ''));
  }
  assertRequiredProviderMediaPayload(queueKind, outboundPayload);

  if (!TST_API_KEY) {
    throw new Error('Missing TST_API_KEY environment variable');
  }

  logQueueWorkerEvent('Dispatching provider payload.', {
    queueKind,
    endpoint: getGenerateEndpoint(queueKind, outboundPayload),
    media: summarizeProviderMediaPayload(outboundPayload),
  });

  const response = await fetch(getGenerateEndpoint(queueKind, outboundPayload), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TST_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(outboundPayload),
    signal: AbortSignal.timeout(PROVIDER_DISPATCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  const data = await response.json();
  const providerJobId = extractJobId(data);
  if (!providerJobId) {
    throw new Error(`Provider did not return job_id: ${JSON.stringify(data)}`);
  }

  return { jobId: providerJobId, provider: 'tst' };
};

const applyLivePricingConfigToPayload = (
  queueKind: string,
  providerPayload: Record<string, unknown>,
  validationResult?: { modelId?: string; pricingMatch?: { config_key?: string } | null } | null,
) => {
  const configKey = String(validationResult?.pricingMatch?.config_key || '').trim();
  const modelId = String(validationResult?.modelId || '').trim();
  if (!configKey && !modelId) {
    return providerPayload;
  }

  if (String(providerPayload.config_key || '').trim() === configKey && (!modelId || String(providerPayload.model || '').trim() === modelId)) {
    return providerPayload;
  }

  return {
    ...providerPayload,
    ...(configKey ? { config_key: configKey } : {}),
    ...(modelId ? { model: modelId } : {}),
  };
};

const pollProviderJob = async (
  providerJobId: string,
  queueKind: string,
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  if (getJobProvider(payload) === 'maxh3') return pollMaxH3Job(providerJobId);
  if (getJobProvider(payload) === 'gpti2') return pollGpti2Job(providerJobId, String(toQueuePayloadObject(payload).__gpti2InlineResult || '') || undefined);
  if (getJobProvider(payload) === 'gommo') {
    return pollGommoJob(queueKind, providerJobId);
  }
  if (!TST_API_KEY) {
    throw new Error('Missing TST_API_KEY environment variable');
  }

  const response = await fetch(`${TST_API_BASE}/jobs/${encodeURIComponent(providerJobId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${TST_API_KEY}`,
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return response.json();
};

const cancelProviderJobBestEffort = async (
  providerJobId?: string | null,
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  if (getJobProvider(payload) === 'maxh3') return false;
  if (getJobProvider(payload) === 'gpti2') return false;
  const normalizedJobId = String(providerJobId || '').trim();
  if (getJobProvider(payload) === 'gommo') {
    return false;
  }
  if (!normalizedJobId || !TST_API_KEY) {
    return false;
  }

  try {
    const response = await fetch(`${TST_API_BASE}/jobs/${encodeURIComponent(normalizedJobId)}/cancel`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TST_API_KEY}`,
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn('[queue-worker] Provider cancel failed:', normalizedJobId, await parseErrorMessage(response));
      return false;
    }

    return true;
  } catch (error) {
    console.warn('[queue-worker] Provider cancel request errored:', normalizedJobId, error);
    return false;
  }
};

const releaseLease = async (jobId: string) => {
  await updateGeneratedImageRecord(jobId, {
    lease_token: null,
    lease_expires_at: null,
    updated_at: new Date().toISOString(),
  });
};

const markFailed = async (
  job: QueueJobRow,
  errorMessage: string,
  options?: {
    refund?: boolean;
    payloadOverride?: Record<string, unknown> | ImageGenerateRecipePayload | null;
  },
) => {
  const admin = getServiceRoleClient();
  const shouldRefund = options?.refund !== false;
  const basePayload = options?.payloadOverride ?? job.queue_payload;
  const nextPayload = withQueueLog(basePayload, 'failed', errorMessage, 'error');
  const finishedAt = new Date().toISOString();
  await updateGeneratedImageRecord(job.id, {
    status: 'failed',
    error_message: errorMessage,
    queue_payload: nextPayload,
    progress: 0,
    finished_at: finishedAt,
    lease_token: null,
    lease_expires_at: null,
    next_poll_at: null,
    last_error_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  if (shouldRefund) {
    await admin.rpc('refund_generated_job', {
      p_generated_image_id: job.id,
      p_reason: `Refund: ${job.tool_name || job.queue_kind} failed`,
    });
  }

  fireTelegramJobNotification('failed', {
    id: job.id,
    userId: job.user_id,
    providerJobId: job.job_id || null,
    prompt: job.prompt,
    assetType: job.asset_type,
    toolId: job.tool_id,
    toolName: job.tool_name,
    engine: job.model_used,
    queueKind: job.queue_kind,
    costVcoin: job.cost_vcoin,
    errorMessage,
    finishedAt,
    queuePayload: nextPayload,
  });
};

const markFailedRespectingRefundPolicy = async (
  job: QueueJobRow,
  errorMessage: string,
  payloadOverride?: Record<string, unknown> | ImageGenerateRecipePayload | null,
  options?: { providerProcessingTimedOut?: boolean },
) => {
  const latestRuntimeState = await getJobRuntimeState(job.id).catch(() => null);
  const latestPayload =
    payloadOverride ??
    (latestRuntimeState?.queue_payload && typeof latestRuntimeState.queue_payload === 'object'
      ? latestRuntimeState.queue_payload as Record<string, unknown>
      : job.queue_payload);

  const terminalPayload = options?.providerProcessingTimedOut
    ? markProviderProcessingTimedOut(latestPayload)
    : latestPayload;

  return markFailed(job, errorMessage, {
    refund: shouldRefundFailure(job, latestPayload),
    payloadOverride: terminalPayload,
  });
};

const requeueJob = async (job: QueueJobRow, errorMessage: string) => {
  const admin = getServiceRoleClient();
  const state = await getJobRuntimeState(job.id);
  const nextAttemptCount = Number(state?.attempt_count || 0) + 1;
  const currentPayload =
    state?.queue_payload && typeof state.queue_payload === 'object'
      ? (state.queue_payload as Record<string, unknown>)
      : job.queue_payload;

  const providerDispatchFailedBeforeJobId =
    (job.queue_kind === 'video_generate' || job.queue_kind === 'motion_generate') &&
    !String(job.job_id || '').trim() &&
    isProviderDispatchRejectedBeforeJobId(errorMessage);

  if (hasProviderBeenCommitted(job, currentPayload) && !providerDispatchFailedBeforeJobId) {
    await markFailedRespectingRefundPolicy(
      {
        ...job,
        queue_payload: currentPayload || job.queue_payload,
      },
      errorMessage,
      currentPayload,
    );
    return 'failed';
  }

  if (nextAttemptCount >= MAX_DISPATCH_RETRIES) {
    await markFailedRespectingRefundPolicy(job, errorMessage);
    return 'failed';
  }

  const nextPollAt = new Date(Date.now() + getRetryDelaySeconds(nextAttemptCount) * 1000).toISOString();
  const restoredRecipePayload = getStoredImageGenerateRecipePayload(currentPayload);
  const requeuePayload =
    job.queue_kind === 'image_generate' && restoredRecipePayload
      ? restoredRecipePayload
      : {
          ...toQueuePayloadObject(currentPayload),
          ...(providerDispatchFailedBeforeJobId
            ? {
                __tstTouched: false,
                __dispatchConfirmationPending: false,
                __lastDispatchError: errorMessage,
              }
            : {}),
        };

  await updateGeneratedImageRecord(job.id, {
    status: 'queued',
    job_id: null,
    finished_at: null,
    processing_started_at: null,
    error_message: errorMessage,
    queue_payload: withQueueLog(requeuePayload, 'queued', `Tam hoan va xep lai hang doi: ${errorMessage}`, 'warning'),
    lease_token: null,
    lease_expires_at: null,
    next_poll_at: nextPollAt,
    attempt_count: nextAttemptCount,
    last_error_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  return 'requeued';
};

const requeueStalePreDispatchJob = async (job: QueueJobRow, errorMessage: string) => {
  const state = await getJobRuntimeState(job.id);
  const currentPayload =
    state?.queue_payload && typeof state.queue_payload === 'object'
      ? (state.queue_payload as Record<string, unknown>)
      : job.queue_payload;
  const restoredRecipePayload = getStoredImageGenerateRecipePayload(currentPayload);
  const requeuePayload =
    job.queue_kind === 'image_generate' && restoredRecipePayload
      ? restoredRecipePayload
      : toQueuePayloadObject(currentPayload);

  await updateGeneratedImageRecord(job.id, {
    status: 'queued',
    job_id: null,
    finished_at: null,
    processing_started_at: null,
    error_message: errorMessage,
    queue_payload: withQueueLog(
      requeuePayload,
      'queued',
      `Worker bị mất nhịp trước khi provider nhận job. Đưa lại vào hàng đợi mà không tính là retry lỗi của user: ${errorMessage}`,
      'warning',
    ),
    lease_token: null,
    lease_expires_at: null,
    next_poll_at: new Date().toISOString(),
    last_error_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  return 'requeued';
};

const updatePreProviderStage = async (jobId: string, progress: number) => {
  await updateGeneratedImageRecord(jobId, {
    status: 'processing',
    progress,
    error_message: null,
    next_poll_at: null,
    updated_at: new Date().toISOString(),
  });
};

const markPreparing = async (job: QueueJobRow) => {
  const previousStage = getQueueStage(job.queue_payload);
  const resumeStage =
    isQueueRecipePayload(job.queue_payload) && previousStage && previousStage !== 'queued'
      ? previousStage
      : 'preparing';
  const nextPayload = withQueueLog(
    job.queue_payload,
    resumeStage,
    resumeStage === 'preparing'
      ? 'Worker đã nhận job. Bắt đầu chuẩn bị.'
      : `Worker đã nhận job. Tiếp tục ở bước ${describeQueueStage(resumeStage)}.`,
  );
  await updateGeneratedImageRecord(job.id, {
    status: 'processing',
    progress: 5,
    error_message: null,
    queue_payload: nextPayload,
    processing_started_at: new Date().toISOString(),
    next_poll_at: null,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const markTstTouched = async (
  jobId: string,
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null | undefined,
  message: string,
) => {
  const nextPayload = withQueueLog(
    {
      ...toQueuePayloadObject(payload),
      __tstTouched: true,
    },
    'building_payload',
    message,
  );

  await updateGeneratedImageRecord(jobId, {
    queue_payload: nextPayload,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const prepareVideoInputsForDirectTstDispatch = async (
  _job: QueueJobRow,
  payload: VideoGenerateRecipePayload | MotionGenerateRecipePayload,
) => {
  if (payload.recipeType === 'video_generate_recipe_v1') {
    if (!payload.keyframeImage) {
      throw new Error('Payload video thiếu ảnh keyframe trước khi gửi TST.');
    }

    return {
      successMessage: 'Đang dựng payload video và gửi trực tiếp sang TST.',
    };
  }

  if (!payload.characterImage) {
    throw new Error('Payload Motion Control thiếu ảnh nhân vật trước khi gửi TST.');
  }

  if (!payload.motionVideoDataUrl) {
    throw new Error('Payload Motion Control thiếu video mẫu trước khi gửi TST.');
  }

  return {
    successMessage: 'Đang dựng payload Motion Control và gửi trực tiếp sang TST.',
  };
};

const markPreparedForDispatch = async (jobId: string) => {
  return markQueuedStage(jobId, 55);
};

const markQueuedStage = async (jobId: string, progress: number) => {
  await updateGeneratedImageRecord(jobId, {
    status: 'queued',
    progress,
    error_message: null,
    processing_started_at: null,
    next_poll_at: new Date().toISOString(),
    lease_token: null,
    lease_expires_at: null,
    updated_at: new Date().toISOString(),
  });
};

const markSubmittingPreparedPayloadWithOwnership = async (
  jobId: string,
  payload: Record<string, unknown> | null | undefined,
  dispatchAttemptId: string,
  targetProvider: GenerationProvider,
) => {
  const nextPayload = withQueueLog(
    {
      ...toQueuePayloadObject(payload),
      __tstTouched: true,
      __dispatchConfirmationPending: true,
      __dispatchAttemptId: dispatchAttemptId,
      ...(targetProvider === 'gpti2'
        ? { __gpti2SynchronousDispatchStartedAt: new Date().toISOString() }
        : {}),
    },
    'dispatching',
    `Đang gửi yêu cầu tới ${targetProvider === 'gpti2' ? 'API 1 · GPTi2' : targetProvider === 'tst' ? 'API 2 · TST' : 'API 3 · Gommo'}.`,
  );
  await updateGeneratedImageRecord(jobId, {
    status: 'processing',
    progress: 50,
    error_message: null,
    queue_payload: nextPayload,
    next_poll_at: null,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const confirmDispatchAttemptOwnership = async (jobId: string, dispatchAttemptId: string) => {
  const admin = getServiceRoleClient();
  const { data, error } = await admin
    .from('generated_images')
    .select('status, job_id, queue_payload')
    .eq('id', jobId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return false;
  }

  const currentStatus = String((data as any).status || '').toLowerCase();
  const providerJobId = String((data as any).job_id || '').trim();
  const payload =
    (data as any).queue_payload && typeof (data as any).queue_payload === 'object'
      ? ((data as any).queue_payload as Record<string, unknown>)
      : null;
  const currentAttemptId =
    payload && typeof payload.__dispatchAttemptId === 'string'
      ? String(payload.__dispatchAttemptId)
      : '';

  if (providerJobId || currentStatus === 'completed' || currentStatus === 'failed') {
    return false;
  }

  return currentAttemptId === dispatchAttemptId;
};

const markDispatchAwaitingProviderConfirmation = async (
  job: QueueJobRow,
  errorMessage: string,
  payload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  const nextPayload = withQueueLog(
    {
      ...toQueuePayloadObject(payload ?? job.queue_payload),
      __tstTouched: true,
      __dispatchConfirmationPending: true,
      __lastDispatchError: errorMessage,
    },
    'dispatching',
    `Khong tu dong gui lai lenh de tranh trung job. Dang cho xac nhan provider sau loi mang/timeout: ${errorMessage}`,
    'warning',
  );

  await updateGeneratedImageRecord(job.id, {
    status: 'processing',
    progress: 55,
    error_message: null,
    queue_payload: nextPayload,
    job_id: null,
    next_poll_at: null,
    lease_token: null,
    lease_expires_at: null,
    last_error_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
};

const shouldSkipDispatch = async (job: QueueJobRow) => {
  const state = await getJobRuntimeState(job.id);
  if (!state) {
    return true;
  }

  const currentStatus = String(state.status || '').toLowerCase();
  const providerJobId = typeof state.job_id === 'string' ? state.job_id.trim() : '';

  if (providerJobId) {
    return true;
  }

  if (currentStatus === 'completed' || currentStatus === 'failed') {
    return true;
  }

  return false;
};

const withProviderSubmission = (
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null | undefined,
  submission: ProviderSubmission,
) => ({
  ...toQueuePayloadObject(payload),
  __provider: submission.provider,
  __providerCost: submission.providerCost ?? undefined,
  __providerModel: submission.mappedModelId ?? undefined,
  __providerStartedAt: submission.providerStartedAt || new Date().toISOString(),
  __gpti2InlineResult: submission.inlineResult || undefined,
});

const markSubmittedWithOwnership = async (
  job: QueueJobRow,
  submission: ProviderSubmission,
  dispatchAttemptId: string,
) => {
  const providerLabel = submission.provider === 'gommo' ? 'Gommo' : submission.provider === 'gpti2' ? 'GPTi2' : 'TST';
  const nextPayload = withQueueLog(
    {
      ...withProviderSubmission(job.queue_payload, submission),
      __dispatchConfirmationPending: false,
      __dispatchAttemptId: null,
    },
    'submitted',
    `${providerLabel} đã nhận job: ${submission.jobId}.`,
    'success',
  );

  const admin = getServiceRoleClient();
  const { data, error } = await admin
    .from('generated_images')
    .update({
      status: 'processing',
      provider: submission.provider,
      job_id: submission.jobId,
      queue_payload: nextPayload,
      progress: 60,
      error_message: null,
      processing_started_at: submission.providerStartedAt || new Date().toISOString(),
      next_poll_at: new Date(Date.now() + getInitialProcessingPollDelaySeconds(job) * 1000).toISOString(),
      lease_token: null,
      lease_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id)
    .eq('status', 'processing')
    .is('job_id', null)
    .contains('queue_payload', { __dispatchAttemptId: dispatchAttemptId })
    .select('id')
    .maybeSingle();

  if (error) throw error;
  return data?.id ? nextPayload : null;
};

const persistPreparedPayload = async (
  jobId: string,
  providerPayload: Record<string, unknown>,
  previousPayload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  const storedPayload = withQueueMeta(providerPayload, previousPayload, 'dispatching');
  await updateGeneratedImageRecord(jobId, {
    queue_payload: storedPayload,
    updated_at: new Date().toISOString(),
  });

  return storedPayload;
};

const persistRecipePayload = async (jobId: string, recipePayload: ImageGenerateRecipePayload) => {
  await updateGeneratedImageRecord(jobId, {
    queue_payload: recipePayload,
    updated_at: new Date().toISOString(),
  });

  return recipePayload;
};

const queueRecipeStageTransition = async (
  jobId: string,
  recipePayload: ImageGenerateRecipePayload,
  stage: 'uploading_refs' | 'synthesizing_prompt' | 'building_payload',
  message: string,
  progress: number,
  level: QueueProgressLogEntry['level'] = 'info',
) => {
  const nextPayload = withQueueLog(recipePayload, stage, message, level) as ImageGenerateRecipePayload;
  await updateGeneratedImageRecord(jobId, {
    status: 'queued',
    progress,
    error_message: null,
    queue_payload: nextPayload,
    processing_started_at: null,
    next_poll_at: new Date().toISOString(),
    lease_token: null,
    lease_expires_at: null,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const persistActiveRecipeStageTransition = async (
  jobId: string,
  recipePayload: ImageGenerateRecipePayload,
  stage: 'uploading_refs' | 'synthesizing_prompt' | 'building_payload',
  message: string,
  progress: number,
  level: QueueProgressLogEntry['level'] = 'info',
) => {
  const nextPayload = withQueueLog(recipePayload, stage, message, level) as ImageGenerateRecipePayload;
  await updateGeneratedImageRecord(jobId, {
    status: 'processing',
    progress,
    error_message: null,
    queue_payload: nextPayload,
    next_poll_at: null,
    updated_at: new Date().toISOString(),
  });

  return nextPayload;
};

const markRecipePreparedForDispatch = async (
  jobId: string,
  providerPayload: Record<string, unknown>,
  previousPayload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  const storedPayload = withQueueLog(
    withQueueMeta(providerPayload, previousPayload, 'dispatching'),
    'dispatching',
    'Payload đã sẵn sàng. Chờ gửi provider.',
    'success',
  );

  await updateGeneratedImageRecord(jobId, {
    status: 'queued',
    progress: 55,
    error_message: null,
    queue_payload: storedPayload,
    processing_started_at: null,
    next_poll_at: new Date().toISOString(),
    lease_token: null,
    lease_expires_at: null,
    updated_at: new Date().toISOString(),
  });

  return storedPayload;
};

const persistRecipePreparedForImmediateDispatch = async (
  jobId: string,
  providerPayload: Record<string, unknown>,
  previousPayload?: Record<string, unknown> | ImageGenerateRecipePayload | null,
) => {
  const storedPayload = withQueueLog(
    withQueueMeta(providerPayload, previousPayload, 'dispatching'),
    'dispatching',
    'Payload da san sang. Dang giu lease de gui provider ngay.',
    'success',
  );

  await updateGeneratedImageRecord(jobId, {
    status: 'processing',
    progress: 55,
    error_message: null,
    queue_payload: storedPayload,
    next_poll_at: null,
    updated_at: new Date().toISOString(),
  });

  return storedPayload;
};

const prepareImageRecipeInStages = async (
  job: QueueJobRow,
  recipePayload: ImageGenerateRecipePayload,
): Promise<PreparedQueueDispatchResult> => {
  validateImageGenerateReferenceIntegrity(recipePayload);
  const renderSources =
    (recipePayload.__uploadSources || []).filter((value): value is string => Boolean(value)).length > 0
      ? (recipePayload.__uploadSources || []).filter((value): value is string => Boolean(value))
      : getImageRenderReferenceSources(recipePayload);
  const directorSources =
    (recipePayload.__directorSources || []).filter((value): value is string => Boolean(value)).length > 0
      ? (recipePayload.__directorSources || []).filter((value): value is string => Boolean(value))
      : getImageDirectorSources(recipePayload);

  if (renderSources.length === 0) {
    throw new Error('CRITICAL FAILURE: No valid image references were prepared for the generation payload.');
  }

  const currentStage = resolveImageGenerateStage(recipePayload, renderSources);
  const uploadedUrls = [...(recipePayload.__uploadedUrls || [])];

  if (currentStage === 'uploading_refs') {
    const uploadCursor = Math.max(0, Number(recipePayload.__uploadCursor || uploadedUrls.length || 0));
    const chunk = renderSources.slice(uploadCursor, uploadCursor + IMAGE_REFERENCE_UPLOAD_CHUNK_SIZE);

    if (chunk.length > 0) {
      recipePayload = await persistQueueLog(
        job.id,
        recipePayload,
        'uploading_refs',
        `Đang tải ${chunk.length} ảnh tham chiếu (${uploadCursor + 1}-${uploadCursor + chunk.length}/${renderSources.length}).`,
      ) as ImageGenerateRecipePayload;

      for (let index = 0; index < chunk.length; index += 1) {
        const source = chunk[index];
        const absoluteIndex = uploadCursor + index;
        const uploadedUrl = await uploadImageToTst(source);
        uploadedUrls.push(uploadedUrl);

        recipePayload = await persistRecipePayload(job.id, {
          ...recipePayload,
          __stage: 'uploading_refs',
          __uploadSources: renderSources,
          __directorSources: directorSources,
          __uploadCursor: absoluteIndex + 1,
          __uploadedUrls: [...uploadedUrls],
        });

        recipePayload = await persistQueueLog(
          job.id,
          recipePayload,
          'uploading_refs',
          `Đã tải ${absoluteIndex + 1}/${renderSources.length} ảnh tham chiếu.`,
          'success',
        ) as ImageGenerateRecipePayload;
      }
    }

    const nextCursor = uploadCursor + chunk.length;
    const hasMoreUploads = nextCursor < renderSources.length;
    const nextPayload: ImageGenerateRecipePayload = {
      ...recipePayload,
      __stage: hasMoreUploads ? 'uploading_refs' : 'synthesizing_prompt',
      __uploadSources: renderSources,
      __directorSources: directorSources,
      __uploadCursor: nextCursor,
      __uploadedUrls: uploadedUrls,
    };

    recipePayload = await persistActiveRecipeStageTransition(
      job.id,
      nextPayload,
      hasMoreUploads ? 'uploading_refs' : 'synthesizing_prompt',
      hasMoreUploads
        ? `Đã tải ${nextCursor}/${renderSources.length} ảnh tham chiếu.`
        : `Đã tải xong ${uploadedUrls.length}/${renderSources.length} ảnh tham chiếu. Chuyển sang tổng hợp prompt.`,
      hasMoreUploads ? Math.min(35, 20 + Math.round((nextCursor / renderSources.length) * 15)) : 40,
      hasMoreUploads ? 'info' : 'success',
    ) as ImageGenerateRecipePayload;
    return prepareImageRecipeInStages(job, recipePayload);
  }

  if (currentStage === 'synthesizing_prompt') {
    recipePayload = await persistQueueLog(
      job.id,
      recipePayload,
      'synthesizing_prompt',
      `Đang phân tích ${directorSources.length} ảnh để tổng hợp prompt.`,
    ) as ImageGenerateRecipePayload;
    let promptPayloadWithDiagnostics = recipePayload;
    const promptPreparation = await prepareImageGeneratePromptWithinLimit(recipePayload, {
      onVertexDiagnostic: async (entry) => {
        promptPayloadWithDiagnostics = await persistVertexDiagnostic(
          job.id,
          promptPayloadWithDiagnostics,
          entry,
          'synthesizing_prompt',
        ) as ImageGenerateRecipePayload;
      },
    });
    const nextPayload: ImageGenerateRecipePayload = {
      ...promptPreparation.optimizedPayload,
      __logs: getQueueLogs(promptPayloadWithDiagnostics),
      __vertexDiagnostics: getQueueVertexDiagnostics(promptPayloadWithDiagnostics),
      __synthesizedPrompt: promptPreparation.synthesizedPrompt,
      __stage: 'building_payload',
      __uploadSources: renderSources,
      __directorSources: directorSources,
      __uploadedUrls: uploadedUrls,
    };

    recipePayload = await persistActiveRecipeStageTransition(
      job.id,
      nextPayload,
      'building_payload',
      'Đã tổng hợp prompt. Đang dựng payload.',
      45,
      'success',
    ) as ImageGenerateRecipePayload;
    return prepareImageRecipeInStages(job, recipePayload);
  }

  recipePayload = await persistQueueLog(
    job.id,
    recipePayload,
    'building_payload',
    'Đang dựng và kiểm tra payload cuối.',
  ) as ImageGenerateRecipePayload;
  const existingSynthesizedPrompt = recipePayload.__synthesizedPrompt?.trim();
  const existingProviderPrompt =
    existingSynthesizedPrompt
      ? buildImageProviderPrompt(existingSynthesizedPrompt, recipePayload, recipePayload.negativePrompt)
      : '';
  const promptPreparation =
    existingSynthesizedPrompt && existingProviderPrompt.length <= TST_PROMPT_MAX_CHARACTERS
      ? {
          optimizedPayload: recipePayload,
          synthesizedPrompt: existingSynthesizedPrompt,
          providerPrompt: existingProviderPrompt,
        }
      : await (async () => {
          let promptPayloadWithDiagnostics = recipePayload;
          const prepared = await prepareImageGeneratePromptWithinLimit(recipePayload, {
            onVertexDiagnostic: async (entry) => {
              promptPayloadWithDiagnostics = await persistVertexDiagnostic(
                job.id,
                promptPayloadWithDiagnostics,
                entry,
                'building_payload',
              ) as ImageGenerateRecipePayload;
            },
          });
          recipePayload = {
            ...recipePayload,
            __logs: getQueueLogs(promptPayloadWithDiagnostics),
            __vertexDiagnostics: getQueueVertexDiagnostics(promptPayloadWithDiagnostics),
          };
          return prepared;
        })();
  const providerPayload = buildImageGenerateProviderPayload(
    promptPreparation.optimizedPayload,
    uploadedUrls,
    promptPreparation.synthesizedPrompt,
    promptPreparation.providerPrompt,
  );

  // GPTi2 has its own model/pricing catalog and must never be validated against
  // the TST live catalog (which rejects `server_id: gpti2`). This staged recipe
  // is normally TST-only, but keep the guard here for retries/legacy payloads.
  const isGpti2Job = getJobProvider(recipePayload) === 'gpti2' || getJobProvider(recipePayload) === 'maxh3'
    || String(toQueuePayloadObject(recipePayload).__targetProvider || '').trim().toLowerCase() === 'gpti2'
    || String(toQueuePayloadObject(providerPayload).__targetProvider || '').trim().toLowerCase() === 'gpti2';
  const validatedProviderPayload = isGpti2Job
    ? providerPayload
    : applyLivePricingConfigToPayload(
        job.queue_kind,
        providerPayload,
        await validateQueuePayloadForDispatch(job, stripInternalQueueMeta(providerPayload)),
      );
  const storedPayload = await persistRecipePreparedForImmediateDispatch(job.id, validatedProviderPayload, promptPreparation.optimizedPayload);

  return { type: 'prepared', providerPayload: validatedProviderPayload, storedPayload };
};

const markCompletedWithAssetUrl = async (job: QueueJobRow, assetUrl: string) => {
  const r2ResultUrl = await persistResultForJob(assetUrl, job);
  const admin = getServiceRoleClient();
  const nextPayload = withQueueLog(job.queue_payload, 'completed', 'Đã hoàn thành và nhận kết quả.', 'success');
  await admin
    .from('generated_images')
    .update({
      status: 'completed',
      image_url: r2ResultUrl,
      queue_payload: compactTerminalQueuePayload(nextPayload),
      progress: 100,
      error_message: null,
      attempt_count: 0,
      finished_at: new Date().toISOString(),
      next_poll_at: null,
      lease_token: null,
      lease_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);

  return { nextPayload, r2ResultUrl };
};

const completePolledJobWithResultUrl = async (
  job: QueueJobRow,
  resultUrl: string,
  options?: {
    completionMessage?: string;
    completionLevel?: QueueProgressLogEntry['level'];
  },
) => {
  if (!isResultUrlCompatibleWithAssetType(resultUrl, job.asset_type)) {
    throw new Error(`Provider returned a ${job.asset_type === 'video' ? 'non-video' : 'non-image'} result URL.`);
  }

  const r2ResultUrl = await withTimeout(
    withLeaseHeartbeat(
      job.id,
      persistResultForJob(resultUrl, job),
      DISPATCH_LEASE_SECONDS,
    ),
    PROVIDER_RESULT_STORAGE_TIMEOUT_MS,
    'Timed out while saving the provider result to R2.',
  );

  if (await isJobManuallyStopped(job.id)) {
    await releaseLease(job.id);
    return 'failed' as const;
  }

  const latestRuntimeState = await getJobRuntimeState(job.id).catch(() => null);
  if (
    String(latestRuntimeState?.status || '').toLowerCase() === 'failed' &&
    hasFailedRescueFinalized(
      latestRuntimeState?.queue_payload && typeof latestRuntimeState.queue_payload === 'object'
        ? latestRuntimeState.queue_payload as Record<string, unknown>
        : null,
    )
  ) {
    await releaseLease(job.id);
    return 'failed' as const;
  }

  const admin = getServiceRoleClient();
  const completionPayload = clearProviderLostJobConfirmationMeta(job.queue_payload);
  const terminalPayload = withQueueLog(
    completionPayload,
    'completed',
    options?.completionMessage || 'Provider da hoan tat. Da luu ket qua.',
    options?.completionLevel || 'success',
  );

  await admin
    .from('generated_images')
    .update({
      status: 'completed',
      image_url: r2ResultUrl,
      queue_payload: compactTerminalQueuePayload(terminalPayload),
      progress: 100,
      error_message: null,
      attempt_count: 0,
      finished_at: new Date().toISOString(),
      next_poll_at: null,
      lease_token: null,
      lease_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);

  logQueueWorkerEvent('Persisted provider result URL to generated job.', {
    ...getQueueWorkerLogJob(job),
    resultUrl: r2ResultUrl,
  });

  fireTelegramJobNotification('completed', {
    id: job.id,
    userId: job.user_id,
    providerJobId: job.job_id || null,
    prompt: job.prompt,
    assetType: job.asset_type,
    toolId: job.tool_id,
    toolName: job.tool_name,
    engine: job.model_used,
    queueKind: job.queue_kind,
    costVcoin: job.cost_vcoin,
    resultUrl: r2ResultUrl,
    finishedAt: new Date().toISOString(),
    queuePayload: terminalPayload,
  });
  return 'completed' as const;
};

const getFailedRescueDelaySeconds = (attemptCount: number) => {
  if (attemptCount <= 0) return 30;
  return Math.min(60 * 60, 60 * 2 ** Math.min(attemptCount - 1, 5));
};

const scheduleFailedJobRescueRetry = async (
  job: QueueJobRow,
  message: string,
  attemptCount: number,
) => {
  const nextAttempt = attemptCount + 1;
  const nextRetryAt = new Date(Date.now() + getFailedRescueDelaySeconds(nextAttempt) * 1000).toISOString();
  const nextPayload = withQueueLog(
    {
      ...toQueuePayloadObject(job.queue_payload),
      __failedRescueAttemptCount: nextAttempt,
      __nextFailedRescueAt: nextRetryAt,
      __failedRescueFinalized: false,
    },
    'failed',
    `Rescue TST chưa tìm thấy kết quả hợp lệ. Sẽ thử lại sau: ${message}`,
    'warning',
  );

  await updateGeneratedImageRecord(job.id, {
    status: 'failed',
    error_message: job.error_message || message,
    queue_payload: nextPayload,
    updated_at: new Date().toISOString(),
  });
};

const finalizeFailedRescue = async (
  job: QueueJobRow,
  message: string,
) => {
  const normalizedMessage = normalizeQueueErrorMessage(message);
  const nextPayload = withQueueLog(
    clearFailedRescueMeta(toQueuePayloadObject(job.queue_payload)),
    'failed',
    normalizedMessage,
    'warning',
  );

  await updateGeneratedImageRecord(job.id, {
    status: 'failed',
    error_message: normalizedMessage,
    queue_payload: nextPayload,
    updated_at: new Date().toISOString(),
  });
};

const reviveFailedJobToProcessing = async (
  job: QueueJobRow,
  providerData: any,
) => {
  const providerProgress = typeof providerData?.progress === 'number' ? providerData.progress : 0;
  const progress = Math.max(60, providerProgress);
  const resumedAt = new Date().toISOString();
  const nextPayload = withQueueLog(
    {
      ...toQueuePayloadObject(job.queue_payload),
      __failedRescueAttemptCount: 0,
      __nextFailedRescueAt: null,
      __failedRescueFinalized: false,
    },
    'polling',
    'Rescue TST: provider vẫn đang xử lý. Chuyển job trở lại trạng thái processing.',
    'warning',
  );

  await updateGeneratedImageRecord(job.id, {
    status: 'processing',
    progress,
    error_message: null,
    queue_payload: nextPayload,
    finished_at: null,
    // Preserve the original deadline. Resetting this timestamp turns a timed-out
    // provider job into an unbounded fail -> rescue -> processing loop.
    processing_started_at: job.processing_started_at || job.created_at || resumedAt,
    next_poll_at: new Date(Date.now() + getQueuePollIntervalSeconds(job) * 1000).toISOString(),
    lease_token: null,
    lease_expires_at: null,
    last_error_at: null,
    updated_at: new Date().toISOString(),
  });
};

const rescueFailedJobsWithProviderResults = async () => {
  const admin = getServiceRoleClient();
  const lookbackIso = new Date(Date.now() - FAILED_RESULT_RESCUE_LOOKBACK_MS).toISOString();
  const now = Date.now();
  const { data, error } = await admin
    .from('generated_images')
    .select('id, user_id, asset_type, queue_kind, queue_payload, prompt, tool_id, tool_name, model_used, cost_vcoin, job_id, status, error_message, created_at, updated_at, finished_at, processing_started_at, next_poll_at, attempt_count, image_url')
    .eq('status', 'failed')
    .in('queue_kind', SYSTEM_QUEUE_KINDS)
    .not('job_id', 'is', null)
    .gte('created_at', lookbackIso)
    .order('updated_at', { ascending: true })
    .limit(FAILED_RESULT_RESCUE_SCAN_LIMIT * 4);

  if (error) {
    throw error;
  }

  let rescued = 0;
  const candidates = ((data || []) as any[])
    .filter((job) => !String(job?.image_url || '').trim())
    .filter((job) => !hasFailedRescueFinalized(job?.queue_payload))
    .filter((job) => !hasManualStopFlag(job?.queue_payload))
    .filter((job) => getFailedRescueAttemptCount(job?.queue_payload) < FAILED_RESULT_RESCUE_MAX_ATTEMPTS)
    .filter((job) => {
      const nextAt = getFailedRescueNextAt(job?.queue_payload);
      return !nextAt || nextAt <= now;
    })
    .slice(0, FAILED_RESULT_RESCUE_SCAN_LIMIT);

  for (const job of candidates as QueueJobRow[]) {
    try {
      const providerData = await pollProviderJob(String(job.job_id || ''), job.queue_kind, job.queue_payload);
      const providerStatus = String(providerData?.status || '').toLowerCase();
      const resultUrl = extractProviderResultUrl(providerData, job.asset_type);

      if (resultUrl) {
        const state = await completePolledJobWithResultUrl(job, resultUrl, {
          completionMessage:
            providerStatus === 'failed' || providerStatus === 'error' || providerStatus === 'cancelled' || providerStatus === 'canceled'
              ? `Rescue TST: provider từng báo lỗi nhưng vẫn trả về kết quả hợp lệ. Đã tự động lưu kết quả.`
              : 'Rescue TST: đã tìm lại kết quả hợp lệ và đồng bộ thành công.',
          completionLevel: 'warning',
        });
        if (state === 'completed') {
          rescued += 1;
        }
        continue;
      }

      if (hasProviderProcessingTimedOut(job.queue_payload)) {
        await finalizeFailedRescue(
          job,
          'Provider van dang xu ly sau thoi han toi da; khong khoi phuc job de tranh vong lap vo han.',
        );
        continue;
      }

      if (providerStatus === 'processing' || providerStatus === 'queued' || providerStatus === 'pending' || providerStatus === 'submitted') {
        await reviveFailedJobToProcessing(job, providerData);
        rescued += 1;
        continue;
      }

      if (
        providerStatus === 'failed' ||
        providerStatus === 'error' ||
        providerStatus === 'cancelled' ||
        providerStatus === 'canceled'
      ) {
        await finalizeFailedRescue(
          job,
          String(providerData?.error || providerData?.message || 'Provider job failed'),
        );
        continue;
      }

      if (isTerminalRescueFailureMessage(String(providerData?.error || providerData?.message || providerStatus || ''))) {
        await finalizeFailedRescue(
          job,
          String(providerData?.error || providerData?.message || providerStatus || 'Job not found from provider'),
        );
        continue;
      }

      await scheduleFailedJobRescueRetry(
        job,
        String(providerData?.error || providerData?.message || providerStatus || 'Không có kết quả từ provider'),
        getFailedRescueAttemptCount(job.queue_payload),
      );
    } catch (error: any) {
      if (isTerminalRescueFailureMessage(String(error?.message || ''))) {
        await finalizeFailedRescue(job, String(error?.message || 'Job not found from provider'));
        continue;
      }
      await scheduleFailedJobRescueRetry(
        job,
        String(error?.message || 'Queue rescue poll failed'),
        getFailedRescueAttemptCount(job.queue_payload),
      );
    }
  }

  return rescued;
};

const TST_FALLBACK_SERVER_PRIORITY = ['fast', 'vip1', 'vip2', 'vip3', 'cheap', 'default'];
const MAX_PROVIDER_FALLBACK_HISTORY = 16;

const normalizeFallbackServerId = (value: unknown) => String(value || '').trim().toLowerCase();

export const sortTstFallbackServers = (serverIds: string[]) => [...serverIds].sort((left, right) => {
  const leftRank = TST_FALLBACK_SERVER_PRIORITY.indexOf(left);
  const rightRank = TST_FALLBACK_SERVER_PRIORITY.indexOf(right);
  const normalizedLeftRank = leftRank < 0 ? TST_FALLBACK_SERVER_PRIORITY.length : leftRank;
  const normalizedRightRank = rightRank < 0 ? TST_FALLBACK_SERVER_PRIORITY.length : rightRank;
  return normalizedLeftRank - normalizedRightRank || left.localeCompare(right);
});

const getFallbackPayloadIdentity = (payload: Record<string, unknown>) => {
  const recipe = payload.__recipePayload && typeof payload.__recipePayload === 'object'
    ? payload.__recipePayload as Record<string, unknown>
    : {};
  return {
    // Provider preparation may replace `model` with a Gommo provider id. The
    // embedded Audition recipe is the canonical id needed by TST fallback.
    modelId: String(recipe.modelId || recipe.model || payload.modelId || payload.model || '').trim().toLowerCase(),
    serverId: normalizeFallbackServerId(payload.server_id || payload.serverId || recipe.serverId),
    speed: String(payload.speed || recipe.speed || '').trim().toLowerCase(),
  };
};

const withFallbackServer = (payload: Record<string, unknown>, serverId: string) => {
  const nextPayload: Record<string, unknown> = { ...payload, server_id: serverId };
  if (payload.__recipePayload && typeof payload.__recipePayload === 'object') {
    nextPayload.__recipePayload = {
      ...(payload.__recipePayload as Record<string, unknown>),
      serverId,
    };
  }
  return nextPayload;
};

const getNextTstFallbackServer = async (
  payload: Record<string, unknown>,
  triedServers: string[],
) => {
  const { modelId, speed } = getFallbackPayloadIdentity(payload);
  if (!modelId) return null;

  const [models, pricing, availability] = await Promise.all([
    getTstProviderModels(),
    getTstProviderPricing(),
    getServerAvailabilityConfig(),
  ]);
  const model = models.find((entry) => String(entry.model || '').trim().toLowerCase() === modelId);
  const availableServers = new Set<string>();
  for (const serverId of model?.servers || []) {
    const normalized = normalizeFallbackServerId(serverId);
    if (normalized) availableServers.add(normalized);
  }
  for (const entry of pricing) {
    if (String(entry.model || '').trim().toLowerCase() !== modelId) continue;
    const normalized = normalizeFallbackServerId(entry.server);
    if (normalized) availableServers.add(normalized);
  }

  const tried = new Set(triedServers.map(normalizeFallbackServerId).filter(Boolean));
  const candidates = sortTstFallbackServers(
    [...availableServers]
      .filter((serverId) => !tried.has(serverId) && isServerAllowedBySnapshot(availability, modelId, serverId, speed)),
  );

  for (const serverId of candidates) {
    try {
      const validation = await validateQueuePayloadAgainstLiveCatalog('image_generate', withFallbackServer(payload, serverId));
      return {
        serverId,
        pricingOptionId: String(validation.pricingMatch?.config_key || ''),
        providerCredits: Number(validation.pricingMatch?.credits || 0),
      };
    } catch (error) {
      console.warn('[queue-worker] Skipping invalid TST fallback server.', {
        modelId,
        serverId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return null;
};

const trySmartImageProviderFallback = async (
  job: QueueJobRow,
  failureMessage: string,
  runtimeState?: any,
) => {
  const payload = toQueuePayloadObject(runtimeState?.queue_payload || job.queue_payload);
  const runtimeProvider = String(runtimeState?.provider || '').trim().toLowerCase();
  const sourceProvider: GenerationProvider = runtimeProvider === 'gpti2' || runtimeProvider === 'gommo' || runtimeProvider === 'tst'
    ? runtimeProvider
    : getJobProvider(payload);
  if (
    !['image_generate', 'video_generate', 'motion_generate'].includes(String(job.queue_kind || '').trim().toLowerCase()) ||
    payload.__smartProviderFallbackEnabled === false ||
    (sourceProvider !== 'tst' && sourceProvider !== 'gommo' && sourceProvider !== 'gpti2') ||
    (payload.__targetProvider && String(payload.__targetProvider).trim().toLowerCase() !== sourceProvider)
  ) {
    return false;
  }

  const identity = getFallbackPayloadIdentity(payload);
  const triedServers = Array.from(new Set([
    ...(Array.isArray(payload.__tstFallbackTriedServers)
      ? payload.__tstFallbackTriedServers.map(normalizeFallbackServerId)
      : []),
    ...(sourceProvider === 'tst' ? [identity.serverId] : []),
  ].filter(Boolean)));
  const nextTstServer = job.queue_kind === 'image_generate' ? await getNextTstFallbackServer(payload, triedServers).catch((error) => {
    console.warn('[queue-worker] TST fallback catalog is unavailable; checking Gommo.', {
      modelId: identity.modelId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }) : null;
  const priority = Array.isArray(payload.__providerPriority)
    ? payload.__providerPriority.filter((provider): provider is GenerationProvider =>
      provider === 'tst' || provider === 'gommo' || (provider === 'gpti2' && job.queue_kind === 'image_generate'))
    : [];
  const historyProviders = new Set((Array.isArray(payload.__providerFallbackHistory) ? payload.__providerFallbackHistory : [])
    .flatMap((entry: any) => [entry?.fromProvider, entry?.toProvider]).filter(Boolean));
  const nextConfiguredProvider = priority.find((provider) => provider !== sourceProvider && !historyProviders.has(provider));
  const providerOrderedTstServer = priority.length > 0 && nextConfiguredProvider !== 'tst' ? null : nextTstServer;
  const configuredTstUnavailable = nextConfiguredProvider === 'tst' && !providerOrderedTstServer;
  const canFallbackToGpti2 =
    job.queue_kind === 'image_generate' &&
    sourceProvider !== 'gpti2' &&
    nextConfiguredProvider === 'gpti2' &&
    isGpti2Model(identity.modelId);
  const canFallbackToGommo = sourceProvider !== 'gommo' && !providerOrderedTstServer && (!nextConfiguredProvider || nextConfiguredProvider === 'gommo' || configuredTstUnavailable) && isGommoConfigured() && await canUseGommoForPayload(
    job.queue_kind,
    { ...payload, model: identity.modelId },
  ).catch(() => false);

  if (!providerOrderedTstServer && !canFallbackToGpti2 && !canFallbackToGommo) {
    return false;
  }

  const targetProvider: GenerationProvider = providerOrderedTstServer ? 'tst' : canFallbackToGpti2 ? 'gpti2' : 'gommo';
  const fallbackPayload = providerOrderedTstServer
    ? withFallbackServer(payload, providerOrderedTstServer.serverId)
    : { ...payload };
  const history = Array.isArray(payload.__providerFallbackHistory)
    ? payload.__providerFallbackHistory.filter((entry) => entry && typeof entry === 'object')
    : [];
  const nextPayload: Record<string, unknown> = {
    ...fallbackPayload,
    __targetProvider: targetProvider,
    __tstFallbackValidated: targetProvider === 'tst',
    __smartProviderFallbackEnabled: true,
    __tstFallbackTriedServers: triedServers,
    __fallbackProviderPlan: providerOrderedTstServer ? {
      ...(payload.__providerPlan && typeof payload.__providerPlan === 'object' ? payload.__providerPlan : {}),
      provider: 'tst',
      serverId: providerOrderedTstServer.serverId,
      pricingOptionId: providerOrderedTstServer.pricingOptionId,
      providerCredits: providerOrderedTstServer.providerCredits,
    } : undefined,
    __providerFallbackHistory: [
      ...history,
      {
        at: new Date().toISOString(),
        fromProvider: sourceProvider,
        fromServer: sourceProvider === 'tst' ? identity.serverId || null : null,
        toProvider: targetProvider,
        toServer: providerOrderedTstServer?.serverId || null,
        providerJobId: job.job_id || null,
        reason: String(failureMessage || 'TST provider job failed').slice(0, 1_000),
      },
    ].slice(-MAX_PROVIDER_FALLBACK_HISTORY),
    __stage: 'queued',
    __tstTouched: false,
  };
  delete nextPayload.__provider;
  delete nextPayload.__providerCost;
  delete nextPayload.__providerModel;
  delete nextPayload.__dispatchAttemptId;
  delete nextPayload.__dispatchConfirmationPending;
  delete nextPayload.__lastDispatchError;
  delete nextPayload.__providerLostJobNotFoundCount;
  delete nextPayload.__providerLostJobFinalConfirmationPending;

  const fallbackDescription = nextTstServer
    ? `${sourceProvider === 'gommo' ? 'Gommo' : 'TST'} xác nhận job thất bại; tự động thử lại bằng API 1, server ${nextTstServer.serverId.toUpperCase()} của cùng model.`
    : 'Tất cả server TST khả dụng của model đã thất bại; tự động chuyển job sang Gommo.';
  const queuedPayload = withQueueLog(nextPayload, 'queued', fallbackDescription, 'warning');
  const admin = getServiceRoleClient();
  let updateQuery = admin
    .from('generated_images')
    .update({
      status: 'queued',
      provider: targetProvider,
      job_id: null,
      queue_payload: queuedPayload,
      progress: 5,
      error_message: null,
      attempt_count: 0,
      processing_started_at: null,
      finished_at: null,
      next_poll_at: new Date().toISOString(),
      lease_token: null,
      lease_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id)
    .eq('status', 'processing');
  updateQuery = job.job_id
    ? updateQuery.eq('job_id', String(job.job_id))
    : updateQuery.is('job_id', null);
  const { data, error } = await updateQuery.select('id').maybeSingle();
  if (error) throw error;
  if (!data?.id) {
    logQueueWorkerEvent('Skipped smart fallback because job state changed.', getQueueWorkerLogJob(job));
    return true;
  }

  logQueueWorkerEvent('Smart provider fallback queued.', {
    ...getQueueWorkerLogJob(job),
    modelId: identity.modelId,
    fromServer: identity.serverId || null,
    toProvider: targetProvider,
    toServer: nextTstServer?.serverId || null,
    triedServers,
  });
  return true;
};

const markPolledState = async (job: QueueJobRow, providerData: any) => {
  if (await isJobManuallyStopped(job.id)) {
    await releaseLease(job.id);
    return 'failed';
  }

  const admin = getServiceRoleClient();
  const providerStatus = String(providerData?.status || '').toLowerCase();
  const providerProgress = typeof providerData?.progress === 'number' ? providerData.progress : 0;
  const progress = Math.max(60, providerProgress);
  const currentState = await getJobRuntimeState(job.id);
  const startedAt = currentState?.processing_started_at || currentState?.created_at || new Date().toISOString();
  const processingAgeMs = Date.now() - new Date(startedAt).getTime();

  if (providerStatus === 'completed') {
    const resultUrl = extractProviderResultUrl(providerData, job.asset_type);
    if (!resultUrl) {
      throw new Error(`Job completed but no result URL returned: ${JSON.stringify(providerData)}`);
    }
    return completePolledJobWithResultUrl(job, resultUrl);
  }

  if (providerStatus === 'failed' || providerStatus === 'error' || providerStatus === 'cancelled' || providerStatus === 'canceled') {
    const failureMessage = providerData?.error || providerData?.message || 'Provider job failed';
    const resultUrl = extractProviderResultUrl(providerData, job.asset_type);
    if (resultUrl) {
      return completePolledJobWithResultUrl(job, resultUrl, {
        completionMessage: `Provider báo "${failureMessage}" nhưng vẫn trả về kết quả hợp lệ. Đã lưu kết quả thay vì đánh thất bại.`,
        completionLevel: 'warning',
      });
    }
    if (isTerminalRescueFailureMessage(String(failureMessage))) {
      return handleLostProviderJobSignal(job, String(failureMessage), currentState);
    }
    const nextAttemptCount = Number(currentState?.attempt_count || 0) + 1;
    if (
      isGenericProviderFailure(String(failureMessage)) &&
      nextAttemptCount < MAX_POLL_FAILURES &&
      processingAgeMs < PROVIDER_FAILURE_GRACE_SECONDS * 1000
    ) {
      await requeueProviderSoftFailure(job, String(failureMessage), nextAttemptCount, providerStatus);
      return 'requeued';
    }
    if (await trySmartImageProviderFallback(job, String(failureMessage), currentState)) {
      return 'requeued';
    }
    if (await isJobManuallyStopped(job.id)) {
      await releaseLease(job.id);
      return 'failed';
    }
    await markFailedRespectingRefundPolicy(job, failureMessage);
    return 'failed';
  }

  if (processingAgeMs >= getProviderProcessingTimeoutMs(job, job.queue_payload)) {
    await cancelProviderJobBestEffort(job.job_id, job.queue_payload);
    if (await trySmartImageProviderFallback(job, 'Provider processing exceeded 30 minute limit.', currentState)) return 'requeued';
    await markFailedRespectingRefundPolicy(
      job,
      getProcessingTimeoutUserMessage(job, job.queue_payload),
      undefined,
      { providerProcessingTimedOut: true },
    );
    return 'failed';
  }

  await admin
    .from('generated_images')
    .update({
      status: 'processing',
      queue_payload: withQueueLog(
        clearProviderLostJobConfirmationMeta(job.queue_payload),
        'polling',
        `Provider đang xử lý${providerProgress > 0 ? ` (${providerProgress}%)` : ''}.`,
      ),
      progress,
      error_message: null,
      next_poll_at: new Date(Date.now() + getQueuePollIntervalSeconds(job) * 1000).toISOString(),
      lease_token: null,
      lease_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);

  return 'processing';
};

const handlePollFailure = async (job: QueueJobRow, errorMessage: string) => {
  if (await isJobManuallyStopped(job.id)) {
    await releaseLease(job.id);
    return 'failed';
  }

  const admin = getServiceRoleClient();
  const state = await getJobRuntimeState(job.id);
  const nextAttemptCount = Number(state?.attempt_count || 0) + 1;
  const startedAt = state?.processing_started_at || state?.created_at || new Date().toISOString();
  const processingAgeMs = Date.now() - new Date(startedAt).getTime();
  const isTerminalPollFailure = isTerminalRescueFailureMessage(errorMessage);

  if (isTerminalPollFailure) {
    return handleLostProviderJobSignal(job, errorMessage, state);
  }

  if (
    isTerminalPollFailure ||
    nextAttemptCount >= MAX_POLL_FAILURES ||
    processingAgeMs >= getProviderProcessingTimeoutMs(job, job.queue_payload)
  ) {
    if (processingAgeMs >= getProviderProcessingTimeoutMs(job, job.queue_payload)
      && await trySmartImageProviderFallback(job, errorMessage, state)) return 'requeued';
    const finalMessage =
      isTerminalPollFailure
        ? errorMessage
        : processingAgeMs >= getProviderProcessingTimeoutMs(job, job.queue_payload)
        ? getProcessingTimeoutUserMessage(job, job.queue_payload)
        : errorMessage;
    if (processingAgeMs >= getProviderProcessingTimeoutMs(job, job.queue_payload)) {
      await cancelProviderJobBestEffort(job.job_id, job.queue_payload);
    }
    await markFailedRespectingRefundPolicy(
      job,
      finalMessage,
      undefined,
      { providerProcessingTimedOut: processingAgeMs >= getProviderProcessingTimeoutMs(job, job.queue_payload) },
    );
    return 'failed';
  }

  job.queue_payload = clearProviderLostJobConfirmationMeta(job.queue_payload);

  await admin
    .from('generated_images')
    .update({
      status: 'processing',
      error_message: errorMessage,
      queue_payload: withQueueLog(job.queue_payload, 'polling', `Lỗi khi hỏi provider, sẽ thử lại: ${errorMessage}`, 'warning'),
      attempt_count: nextAttemptCount,
      next_poll_at: new Date(Date.now() + getProcessingRetryDelaySeconds(job, nextAttemptCount) * 1000).toISOString(),
      lease_token: null,
      lease_expires_at: null,
      last_error_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);

  return 'requeued';
};

const requeueProviderSoftFailure = async (
  job: QueueJobRow,
  errorMessage: string,
  nextAttemptCount: number,
  providerStatus: string,
) => {
  const admin = getServiceRoleClient();
  job.queue_payload = clearProviderLostJobConfirmationMeta(job.queue_payload);
  await admin
    .from('generated_images')
    .update({
      status: 'processing',
      error_message: errorMessage,
      queue_payload: withQueueLog(
        job.queue_payload,
        'polling',
        `Provider tra ve trang thai ${providerStatus || 'failed'} tam thoi. Se thu poll lai: ${errorMessage}`,
        'warning',
      ),
      attempt_count: nextAttemptCount,
      next_poll_at: new Date(Date.now() + getProcessingRetryDelaySeconds(job, nextAttemptCount) * 1000).toISOString(),
      lease_token: null,
      lease_expires_at: null,
      last_error_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);
};

const scheduleLostProviderJobConfirmation = async (
  job: QueueJobRow,
  payload: Record<string, unknown> | ImageGenerateRecipePayload | null,
  errorMessage: string,
  nextAttemptCount: number,
  nextNotFoundCount: number,
  finalConfirmationPending: boolean,
) => {
  const nowIso = new Date().toISOString();
  const nextPollAtIso = new Date(Date.now() + PROVIDER_LOST_JOB_CONFIRMATION_INTERVAL_SECONDS * 1000).toISOString();
  const warningMessage =
    finalConfirmationPending
      ? `Provider tra ve "job set not found" ${PROVIDER_LOST_JOB_CONFIRMATION_POLLS} lan lien tiep. Se doi ${PROVIDER_LOST_JOB_CONFIRMATION_INTERVAL_SECONDS}s va xac minh lan cuoi truoc khi danh dau that bai.`
      : `Provider tra ve "job set not found" (${nextNotFoundCount}/${PROVIDER_LOST_JOB_CONFIRMATION_POLLS}). Se poll lai sau ${PROVIDER_LOST_JOB_CONFIRMATION_INTERVAL_SECONDS}s de tranh tao trung provider job.`;

  await updateGeneratedImageRecord(job.id, {
    status: 'processing',
    error_message: errorMessage,
    queue_payload: withQueueLog(
      {
        ...clearProviderLostJobConfirmationMeta(payload),
        __providerLostJobNotFoundCount: nextNotFoundCount,
        __providerLostJobFinalConfirmationPending: finalConfirmationPending,
      },
      'polling',
      warningMessage,
      'warning',
    ),
    attempt_count: nextAttemptCount,
    next_poll_at: nextPollAtIso,
    lease_token: null,
    lease_expires_at: null,
    last_error_at: nowIso,
    updated_at: nowIso,
  });

  logQueueWorkerEvent('Scheduled provider lost-job confirmation poll.', {
    ...getQueueWorkerLogJob(job),
    providerJobId: job.job_id || null,
    nextNotFoundCount,
    finalConfirmationPending,
    nextPollAt: nextPollAtIso,
    reason: errorMessage,
  });
};

const buildProviderLostJobFinalFailureMessage = (errorMessage: string) =>
  `Provider van tra ve "${errorMessage}" sau ${PROVIDER_LOST_JOB_CONFIRMATION_POLLS} lan poll lien tiep va 1 lan xac minh cuoi. Job duoc danh dau that bai de tranh tao them provider job moi.`;

const handleLostProviderJobSignal = async (
  job: QueueJobRow,
  errorMessage: string,
  currentState?: Awaited<ReturnType<typeof getJobRuntimeState>> | null,
) => {
  if (job.queue_kind !== 'image_generate') {
    await markFailedRespectingRefundPolicy(job, errorMessage);
    return 'failed';
  }

  const state = currentState ?? await getJobRuntimeState(job.id);
  const currentPayload =
    state?.queue_payload && typeof state.queue_payload === 'object'
      ? (state.queue_payload as Record<string, unknown>)
      : job.queue_payload;
  const nextAttemptCount = Number(state?.attempt_count || 0) + 1;
  const nextNotFoundCount = getProviderLostJobNotFoundCount(currentPayload) + 1;
  const finalConfirmationPending = hasProviderLostJobFinalConfirmationPending(currentPayload);

  if (!finalConfirmationPending) {
    await scheduleLostProviderJobConfirmation(
      job,
      currentPayload,
      errorMessage,
      nextAttemptCount,
      nextNotFoundCount,
      nextNotFoundCount >= PROVIDER_LOST_JOB_CONFIRMATION_POLLS,
    );
    return 'requeued';
  }

  await markFailedRespectingRefundPolicy(job, buildProviderLostJobFinalFailureMessage(errorMessage));
  return 'failed';
};

const recoverStalePreparingJobs = async () => {
  const admin = getServiceRoleClient();
  const nowIso = new Date().toISOString();
  const staleBeforeIso = new Date(Date.now() - STALE_RECOVERY_MIN_AGE_MS).toISOString();
  const { data, error } = await admin
    .from('generated_images')
    .select('id, user_id, asset_type, queue_kind, queue_payload, prompt, tool_id, tool_name, model_used, cost_vcoin, processing_started_at, created_at, updated_at, lease_expires_at, status')
    .in('status', ['processing', 'queued'])
    .in('queue_kind', SYSTEM_QUEUE_KINDS)
    .is('job_id', null)
    .lt('updated_at', staleBeforeIso)
    .order('updated_at', { ascending: true })
    .limit(STALE_RECOVERY_SCAN_LIMIT);

  if (error) {
    throw error;
  }

  let recovered = 0;
  for (const job of ((data || []) as QueueJobRow[])) {
    const startedAt = (job as any).processing_started_at || (job as any).created_at || nowIso;
    const ageMs = Date.now() - new Date(startedAt).getTime();
    const updatedAgeMs = Date.now() - new Date((job as any).updated_at || startedAt).getTime();
    const leaseExpired =
      !(job as any).lease_expires_at || String((job as any).lease_expires_at) < nowIso;
    const currentStatus = String((job as any).status || '').toLowerCase();
    const payload = job.queue_payload || {};
    const recipeStage =
      payload && typeof payload === 'object' && typeof (payload as any).__stage === 'string'
        ? String((payload as any).__stage)
        : '';
    const isRecipePayload = isQueueRecipePayload(payload);
    const isStagedRecipe =
      isRecipePayload && ['uploading_refs', 'synthesizing_prompt', 'building_payload'].includes(recipeStage);
    const missingProviderJobId = !String((job as any).job_id || '').trim();
    const dispatchConfirmationPending = hasDispatchConfirmationPending(payload);
    const providerDispatchWasAttempted = hasTstBeenTouched(payload);
    const logCount = getQueueLogs(payload).length;
    const isOrphanedClaim =
      currentStatus === 'processing' &&
      isRecipePayload &&
      !isStagedRecipe &&
      !recipeStage.startsWith('submitted') &&
      !recipeStage.startsWith('dispatching') &&
      missingProviderJobId &&
      ageMs >= ORPHAN_CLAIM_GRACE_MS &&
      logCount <= 1;
    const isAbandonedPreDispatchStage =
      currentStatus === 'processing' &&
      isRecipePayload &&
      missingProviderJobId &&
      isStagedRecipe &&
      (leaseExpired || updatedAgeMs >= 90_000) &&
      ageMs >= ORPHAN_CLAIM_GRACE_MS;
    const isWaitingForAmbiguousDispatchConfirmation =
      currentStatus === 'processing' &&
      missingProviderJobId &&
      recipeStage.startsWith('dispatching') &&
      dispatchConfirmationPending &&
      updatedAgeMs < AMBIGUOUS_DISPATCH_RECOVERY_GRACE_MS;
    const isAwaitingAmbiguousDispatchConfirmation =
      currentStatus === 'processing' &&
      missingProviderJobId &&
      recipeStage.startsWith('dispatching') &&
      dispatchConfirmationPending &&
      updatedAgeMs >= AMBIGUOUS_DISPATCH_RECOVERY_GRACE_MS;

    if (isOrphanedClaim) {
      const resetPayload = withQueueLog(
        payload,
        'queued',
        'Phát hiện job bị claim sớm. Đưa lại vào hàng đợi.',
        'warning',
      );
      await admin
        .from('generated_images')
        .update({
          status: 'queued',
          progress: 0,
          queue_payload: resetPayload,
          processing_started_at: null,
          lease_token: null,
          lease_expires_at: null,
          next_poll_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      recovered += 1;
      continue;
    }

    if (isAbandonedPreDispatchStage) {
      const resumedStage =
        payload.recipeType === 'image_generate_recipe_v1'
          ? resolveImageGenerateStage(
              payload,
              getImageRenderReferenceSources(payload),
            )
          : (getQueueStage(payload) || 'queued');
      const resetPayload = withQueueLog(
        {
          ...payload,
          __stage: resumedStage,
        },
        resumedStage,
        `Worker mất lease ở bước ${describeQueueStage(resumedStage)}. Đưa job lại vào hàng đợi.`,
        'warning',
      );
      await updateGeneratedImageRecord(job.id, {
        status: 'queued',
        progress: Math.max(5, Number((job as any).progress || 0)),
        queue_payload: resetPayload,
        error_message: null,
        job_id: null,
        lease_token: null,
        lease_expires_at: null,
        next_poll_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      recovered += 1;
      continue;
    }

    if (isWaitingForAmbiguousDispatchConfirmation) {
      continue;
    }

    if (isAwaitingAmbiguousDispatchConfirmation) {
      await markFailedRespectingRefundPolicy(
        job,
        AMBIGUOUS_DISPATCH_DUPLICATE_PROTECTION_MESSAGE,
      );
      continue;
    }

    if (!leaseExpired) {
      continue;
    }

    if (currentStatus === 'processing' && !isRecipePayload) {
      if (missingProviderJobId && providerDispatchWasAttempted && recipeStage.startsWith('dispatching')) {
        await markFailedRespectingRefundPolicy(job, AMBIGUOUS_DISPATCH_DUPLICATE_PROTECTION_MESSAGE);
        continue;
      }

      await markPreparedForDispatch(job.id);
      recovered += 1;
      continue;
    }

    if (currentStatus === 'processing' && isRecipePayload) {
      const result = await requeueStalePreDispatchJob(job, 'Worker preparation lease expired before dispatching to provider.');
      if (result === 'requeued') recovered += 1;
      continue;
    }

    if (currentStatus === 'queued' && isStagedRecipe) {
      recovered += 1;
    }
  }

  return recovered;
};

const recoverStaleProviderPollingJobs = async () => {
  const admin = getServiceRoleClient();
  const nowIso = new Date().toISOString();
  const staleBeforeIso = new Date(Date.now() - STALE_PROVIDER_POLL_RECOVERY_MIN_AGE_MS).toISOString();
  const { data, error } = await admin
    .from('generated_images')
    .select('id, user_id, asset_type, queue_kind, queue_payload, prompt, tool_id, tool_name, model_used, cost_vcoin, job_id, status, updated_at, lease_expires_at, next_poll_at')
    .eq('status', 'processing')
    .in('queue_kind', SYSTEM_QUEUE_KINDS)
    .not('job_id', 'is', null)
    .lt('updated_at', staleBeforeIso)
    .order('updated_at', { ascending: true })
    .limit(STALE_RECOVERY_SCAN_LIMIT);

  if (error) {
    throw error;
  }

  let recovered = 0;
  for (const job of ((data || []) as QueueJobRow[])) {
    const payload = job.queue_payload || {};
    const stage = getQueueStage(payload);
    const leaseExpired =
      !(job as any).lease_expires_at || String((job as any).lease_expires_at) < nowIso;
    const nextPollAt = typeof (job as any).next_poll_at === 'string' ? String((job as any).next_poll_at) : '';
    const pollDue = !nextPollAt || nextPollAt <= nowIso;

    if (!leaseExpired || !pollDue) {
      continue;
    }

    if (
      stage !== 'submitted' &&
      stage !== 'polling' &&
      stage !== 'dispatching'
    ) {
      continue;
    }

    const nextPayload = withQueueLog(
      payload,
      'polling',
      'Phat hien job dang cho provider bi mat nhip. Yeu cau poll lai ngay.',
      'warning',
    );

    await updateGeneratedImageRecord(job.id, {
      status: 'processing',
      queue_payload: nextPayload,
      error_message: null,
      lease_token: null,
      lease_expires_at: null,
      next_poll_at: nowIso,
      updated_at: nowIso,
    });
    recovered += 1;
  }

  return recovered;
};

const processDispatchJob = async (job: QueueJobRow, workerStartedAt: number): Promise<Partial<QueueWorkerSummary>> => {
  if (!hasWorkerTickBudgetRemaining(workerStartedAt)) {
    await releaseLease(job.id);
    logQueueWorkerEvent(
      'Released claimed dispatch job because worker tick budget was exhausted before processing.',
      getQueueWorkerLogJob(job),
    );
    return {};
  }

  let providerPayloadForSubmit: Record<string, unknown> | null = null;
  let providerDispatchStarted = false;
  let dispatchAttemptId: string | null = null;
  let targetProvider: GenerationProvider | null = null;

  try {
    if (await shouldSkipDispatch(job)) {
      await releaseLease(job.id);
      return {};
    }

    const currentPayload = job.queue_payload || {};
    const preparationTimeoutMs = getPreparationTimeoutMs(job, currentPayload);
    const preparationLeaseSeconds = getPreparationLeaseSeconds(job, currentPayload);
    let submitPayload: Record<string, unknown> = currentPayload;
    let submitValidationResult: { pricingMatch?: { config_key?: string } | null } | null = null;

    if (isQueueRecipePayload(currentPayload)) {
      job.queue_payload = await markPreparing(job);
    }

    if (isQueueRecipePayload(currentPayload) && currentPayload.recipeType === 'image_edit_recipe_v1'
      && String(currentPayload.__targetProvider || '').trim().toLowerCase() !== 'gpti2') {
      const editPayload = (job.queue_payload || currentPayload) as unknown as ImageEditRecipePayload;
      await updatePreProviderStage(job.id, 20);
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload || currentPayload,
        'preparing',
        'Äang gá»­i yÃªu cáº§u chá»‰nh sá»­a áº£nh.',
      );
      const resultUrl = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          runGpti2DirectImageEdit({
            sourceImage: editPayload.sourceImage,
            instruction: editPayload.prompt,
            modelId: editPayload.modelId,
            mimeType: editPayload.mimeType,
            resolution: editPayload.resolution,
            aspectRatio: editPayload.aspectRatio,
          }),
        ),
        preparationTimeoutMs,
        'Queue preparation timed out before image edit dispatch.',
      );

      const inlineCompletion = await markCompletedWithAssetUrl(job, resultUrl);
      job.queue_payload = inlineCompletion.nextPayload;
      fireTelegramJobNotification('completed', {
        id: job.id,
        userId: job.user_id,
        providerJobId: job.job_id || null,
        prompt: job.prompt,
        assetType: job.asset_type,
        toolId: job.tool_id,
        toolName: job.tool_name,
        engine: job.model_used,
        queueKind: job.queue_kind,
        costVcoin: job.cost_vcoin,
        resultUrl: inlineCompletion.r2ResultUrl,
        finishedAt: new Date().toISOString(),
        queuePayload: job.queue_payload,
      });
      logQueueWorkerEvent('Completed inline image edit job.', getQueueWorkerLogJob(job));
      return { completed: 1 };
    }

    targetProvider = await resolveDispatchProvider(currentPayload);
    job.queue_payload = {
      ...(job.queue_payload || currentPayload),
      __targetProvider: targetProvider,
    };

    if (targetProvider === 'tst') {
      const validationPayload = isQueueRecipePayload(currentPayload)
        ? getRecipeValidationPayload(currentPayload)
        : stripInternalQueueMeta(currentPayload);
      submitValidationResult = await validateQueuePayloadForDispatch(job, validationPayload);
    }

    if (targetProvider === 'gommo' && isQueueRecipePayload(currentPayload)) {
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload,
        'building_payload',
        'Đang chuẩn bị payload để gửi trực tiếp sang Gommo.',
      );
      submitPayload = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          prepareGommoProviderPayloadFromQueueRecipe(currentPayload),
          preparationLeaseSeconds,
        ),
        preparationTimeoutMs,
        'Queue preparation timed out before dispatching to provider.',
      );
      job.queue_payload = await persistPreparedPayload(job.id, submitPayload, job.queue_payload);
    }

    if (
      targetProvider === 'tst' &&
      isQueueRecipePayload(currentPayload) &&
      currentPayload.recipeType === 'image_generate_recipe_v1'
    ) {
      await updatePreProviderStage(job.id, 20);
      const stagedResult = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          prepareImageRecipeInStages(job, (job.queue_payload || currentPayload) as unknown as ImageGenerateRecipePayload),
          preparationLeaseSeconds,
        ),
        preparationTimeoutMs,
        'Queue preparation timed out before dispatching to provider.',
      );

      if (stagedResult.type === 'requeue') {
        return { requeued: 1 };
      }

      submitPayload = stagedResult.providerPayload;
      submitValidationResult = { pricingMatch: { config_key: String(stagedResult.providerPayload.config_key || '') || undefined } };
      job.queue_payload = stagedResult.storedPayload;
    }

    if (
      targetProvider === 'gpti2' &&
      isQueueRecipePayload(currentPayload) &&
      (currentPayload.recipeType === 'image_generate_recipe_v1' || currentPayload.recipeType === 'prompt_image_generate_recipe_v1')
    ) {
      submitPayload = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          prepareGpti2ProviderPayloadFromQueueRecipe(currentPayload),
          preparationLeaseSeconds,
        ),
        preparationTimeoutMs,
        'GPTi2 payload preparation timed out before dispatching to provider.',
      );
      assertGpti2ImagePlan(submitPayload);
      job.queue_payload = await persistPreparedPayload(job.id, submitPayload, job.queue_payload || currentPayload);
    }

    if (targetProvider === 'tst' && isQueueRecipePayload(currentPayload) && currentPayload.recipeType === 'prompt_image_generate_recipe_v1') {
      await updatePreProviderStage(job.id, 20);
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload || currentPayload,
        'building_payload',
        'Đang chuẩn bị payload tạo ảnh AI thuần prompt.',
      );
      job.queue_payload = await markTstTouched(
        job.id,
        job.queue_payload,
        'Đã bắt đầu chuẩn bị payload và gửi dữ liệu lên hệ thống TST.',
      );
      const providerPayload = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          prepareTstProviderPayloadFromQueueRecipe((job.queue_payload || currentPayload) as unknown as PromptImageGenerateRecipePayload),
          preparationLeaseSeconds,
        ),
        preparationTimeoutMs,
        'Queue preparation timed out before dispatching to provider.',
      );
      const preparedValidationResult = await validateQueuePayloadForDispatch(job, providerPayload);
      const validatedProviderPayload = applyLivePricingConfigToPayload(
        job.queue_kind,
        providerPayload,
        preparedValidationResult,
      );
      job.queue_payload = await persistPreparedPayload(job.id, validatedProviderPayload, job.queue_payload || currentPayload);
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload,
        'dispatching',
        'Payload đã sẵn sàng. Chờ gửi provider.',
        'success',
      );
      await markPreparedForDispatch(job.id);
      return { requeued: 1 };
    }

    if (
      targetProvider === 'tst' &&
      isQueueRecipePayload(currentPayload) &&
      (currentPayload.recipeType === 'video_generate_recipe_v1' || currentPayload.recipeType === 'motion_generate_recipe_v1')
    ) {
      await updatePreProviderStage(job.id, 20);
      const reviewStartMessage =
        currentPayload.recipeType === 'video_generate_recipe_v1'
          ? 'Đang dựng payload video và gửi dữ liệu trực tiếp lên TST.'
          : 'Đang dựng payload Motion Control và gửi dữ liệu trực tiếp lên TST.';
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload || currentPayload,
        'preparing',
        reviewStartMessage,
      );
      const reviewResult = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          prepareVideoInputsForDirectTstDispatch(
            job,
            currentPayload as VideoGenerateRecipePayload | MotionGenerateRecipePayload,
          ),
          preparationLeaseSeconds,
        ),
        preparationTimeoutMs,
        'Queue preparation timed out before dispatching to provider.',
      );
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload,
        'preparing',
        reviewResult.successMessage,
        'success',
      );
      job.queue_payload = await markTstTouched(
        job.id,
        job.queue_payload,
        'Đã bắt đầu chuẩn bị payload và gửi dữ liệu lên hệ thống TST.',
      );
      if (currentPayload.recipeType === 'video_generate_recipe_v1') {
        job.queue_payload = await persistQueueLog(
          job.id,
          job.queue_payload,
          'building_payload',
          'Äang chuáº©n bá»‹ payload video.',
        );
      } else if (currentPayload.recipeType === 'motion_generate_recipe_v1') {
        job.queue_payload = await persistQueueLog(
          job.id,
          job.queue_payload,
          'building_payload',
          'Äang chuáº©n bá»‹ payload motion.',
        );
      }
      const providerPayload = await withTimeout(
        withLeaseHeartbeat(
          job.id,
          prepareTstProviderPayloadFromQueueRecipe((job.queue_payload || currentPayload) as typeof currentPayload),
          preparationLeaseSeconds,
        ),
        preparationTimeoutMs,
        'Queue preparation timed out before dispatching to provider.',
      );
      const preparedValidationResult = await validateQueuePayloadForDispatch(job, providerPayload);
      const validatedProviderPayload = applyLivePricingConfigToPayload(
        job.queue_kind,
        providerPayload,
        preparedValidationResult,
      );
      job.queue_payload = await persistPreparedPayload(job.id, validatedProviderPayload, job.queue_payload || currentPayload);
      job.queue_payload = await persistQueueLog(
        job.id,
        job.queue_payload,
        'dispatching',
        'Payload Ä‘Ã£ sáºµn sÃ ng. Chá» gá»­i provider.',
        'success',
      );
      await markPreparedForDispatch(job.id);
      return { requeued: 1 };
    }

    providerPayloadForSubmit = applyLivePricingConfigToPayload(
      job.queue_kind,
      submitPayload,
      submitValidationResult,
    );
    if (providerPayloadForSubmit !== submitPayload) {
      job.queue_payload = await persistPreparedPayload(job.id, providerPayloadForSubmit, job.queue_payload || currentPayload);
    }

    if (await isJobManuallyStopped(job.id)) {
      await releaseLease(job.id);
      return {};
    }

    dispatchAttemptId = randomUUID();
    job.queue_payload = await markSubmittingPreparedPayloadWithOwnership(
      job.id,
      job.queue_payload,
      dispatchAttemptId,
      targetProvider,
    );
    if (!(await confirmDispatchAttemptOwnership(job.id, dispatchAttemptId))) {
      await releaseLease(job.id);
      return {};
    }
    providerDispatchStarted = true;
    const providerSubmission = await withLeaseHeartbeat(
      job.id,
      submitProviderJob(job.queue_kind, providerPayloadForSubmit, targetProvider),
      targetProvider === 'gpti2' ? GPTI2_SYNC_DISPATCH_LEASE_SECONDS : DISPATCH_CLAIM_LEASE_SECONDS,
    );

    // GPTi2 generation/edit endpoints are synchronous. Their response is the
    // final image, not a provider job that can be polled. Persist it directly
    // instead of writing a potentially multi-megabyte base64 data URL into
    // queue_payload and creating a synthetic `inline` poll job.
    if (providerSubmission.inlineResult) {
      const completion = await completePolledJobWithResultUrl(
        job,
        providerSubmission.inlineResult,
        {
          completionMessage: 'GPTi2 da tao xong anh. Da luu ket qua.',
          completionLevel: 'success',
        },
      );
      if (completion === 'completed') {
        logQueueWorkerEvent('Completed synchronous GPTi2 job.', getQueueWorkerLogJob(job));
        return { completed: 1 };
      }
      return { failed: 1 };
    }

    const submittedPayload = await markSubmittedWithOwnership(job, providerSubmission, dispatchAttemptId);
    if (!submittedPayload) {
      await cancelProviderJobBestEffort(providerSubmission.jobId, {
        ...toQueuePayloadObject(job.queue_payload),
        __provider: providerSubmission.provider,
      });
      logQueueWorkerEvent('Discarded provider submission because dispatch ownership was lost.', {
        ...getQueueWorkerLogJob(job),
        provider: providerSubmission.provider,
        submittedProviderJobId: providerSubmission.jobId,
      });
      return {};
    }
    job.queue_payload = submittedPayload;
    logQueueWorkerEvent('Submitted job to provider.', {
      ...getQueueWorkerLogJob(job),
      providerJobId: providerSubmission.jobId,
      provider: providerSubmission.provider,
    });
    return { submitted: 1 };
  } catch (error: any) {
    const message = error?.message || 'Queue dispatch failed';
    if (
      providerDispatchStarted &&
      dispatchAttemptId &&
      !(await confirmDispatchAttemptOwnership(job.id, dispatchAttemptId))
    ) {
      logQueueWorkerEvent('Ignored dispatch error because ownership was lost.', {
        ...getQueueWorkerLogJob(job),
        reason: message,
      });
      return {};
    }
    // A deterministic GPTi2 rejection (for example an invalid reference
    // image or synchronous-endpoint limit) means no provider job was accepted.
    // Switch to the configured TST fallback before the generic retry path,
    // which treats __tstTouched as a committed dispatch and refunds/fails it.
    if (providerDispatchStarted && targetProvider === 'gpti2' && isGpti2ProviderError(message)) {
      const currentState = await getJobRuntimeState(job.id);
      if (isRetryableGpti2ProviderError(message)) {
        const gpti2Attempts = Number(currentState?.attempt_count || 0) + 1;
        if (gpti2Attempts < 3) {
          const retryResult = await requeueJob(job, message);
          if (retryResult === 'requeued') {
            logQueueWorkerEvent('Retrying GPTi2 before fallback.', { ...getQueueWorkerLogJob(job), gpti2Attempts });
            return { requeued: 1 };
          }
        }
      }
      if (await trySmartImageProviderFallback(job, message, await getJobRuntimeState(job.id))) {
        return { requeued: 1 };
      }
    }
    if (providerDispatchStarted && isAmbiguousDispatchError(message)) {
      await markDispatchAwaitingProviderConfirmation(job, message, providerPayloadForSubmit || job.queue_payload);
      return {};
    }
    if (message.startsWith('INVALID_TST_CONFIG:')) {
      await markFailedRespectingRefundPolicy(job, message.replace('INVALID_TST_CONFIG:', '').trim());
      logQueueWorkerEvent('Dispatch failed permanently.', {
        ...getQueueWorkerLogJob(job),
        reason: message,
      });
      return { failed: 1 };
    }
    if (message.includes('Queue preparation timed out before')) {
      const result = await requeueJob(job, message);
      logQueueWorkerEvent(result === 'failed' ? 'Preparation timeout ended in failure.' : 'Preparation timeout requeued job.', {
        ...getQueueWorkerLogJob(job),
        reason: message,
      });
      return result === 'failed' ? { failed: 1 } : { requeued: 1 };
    }
    if (isTransientError(message)) {
      const result = await requeueJob(job, message);
      logQueueWorkerEvent(result === 'failed' ? 'Transient dispatch error ended in failure.' : 'Transient dispatch error requeued job.', {
        ...getQueueWorkerLogJob(job),
        reason: message,
      });
      return result === 'failed' ? { failed: 1 } : { requeued: 1 };
    }

    await markFailedRespectingRefundPolicy(job, message);
    logQueueWorkerEvent('Dispatch failed permanently.', {
      ...getQueueWorkerLogJob(job),
      reason: message,
    });
    return { failed: 1 };
  }
};

const processPollJob = async (job: QueueJobRow, workerStartedAt: number): Promise<Partial<QueueWorkerSummary>> => {
  if (!hasWorkerTickBudgetRemaining(workerStartedAt)) {
    await releaseLease(job.id);
    logQueueWorkerEvent(
      'Released claimed poll job because worker tick budget was exhausted before processing.',
      getQueueWorkerLogJob(job),
    );
    return {};
  }

  if (await isJobManuallyStopped(job.id)) {
    await releaseLease(job.id);
    return {};
  }

  try {
    const providerData = await pollProviderJob(String(job.job_id || ''), job.queue_kind, job.queue_payload);
    const state = await markPolledState(job, providerData);
    if (state === 'completed') {
      logQueueWorkerEvent('Completed polled job.', getQueueWorkerLogJob(job));
      return { completed: 1 };
    }
    if (state === 'failed') {
      logQueueWorkerEvent('Polled job failed.', getQueueWorkerLogJob(job));
      return { failed: 1 };
    }
    if (state === 'requeued') {
      logQueueWorkerEvent('Polled job requeued.', getQueueWorkerLogJob(job));
      return { requeued: 1 };
    }
    return {};
  } catch (error: any) {
    const message = error?.message || 'Queue poll failed';
    console.error('[queue-worker] Poll failed:', job.id, message);
    const result = await handlePollFailure(job, message);
    return result === 'failed' ? { failed: 1 } : { requeued: 1 };
  }
};

const runQueueWorkerInternal = async (options: QueueWorkerOptions = {}): Promise<QueueWorkerSummary> => {
  const lane = normalizeQueueWorkerLane(options.lane);
  const shouldRunPollLane = lane !== 'dispatch';
  const shouldRunDispatchLane = lane !== 'poll';
  const admin = getServiceRoleClient();
  const workerStartedAt = Date.now();
  // Claim RPCs already select only due jobs and enforce leases atomically. A
  // separate three-query backlog snapshot on every tick caused most API traffic.
  const dynamicPollClaimLimit = POLL_CLAIM_LIMIT;
  const dynamicDispatchClaimLimit = DISPATCH_CLAIM_LIMIT;
  const dynamicPollConcurrencyLimit = POLL_CONCURRENCY_LIMIT;
  const dynamicDispatchConcurrencyLimit = DISPATCH_CONCURRENCY_LIMIT;
  const summary: QueueWorkerSummary = {
    claimedForDispatch: 0,
    submitted: 0,
    claimedForPoll: 0,
    completed: 0,
    failed: 0,
    requeued: 0,
  };

  if (shouldRunPollLane) {
    const now = Date.now();
    if (now - lastStalePollingRecoveryAt >= MAINTENANCE_SCAN_INTERVAL_MS) {
      lastStalePollingRecoveryAt = now;
      try {
        summary.requeued += await recoverStaleProviderPollingJobs();
      } catch (error) {
        console.error('[queue-worker] Stale provider polling recovery failed; continuing with poll claims:', error);
      }
    }
  }

  if (shouldRunDispatchLane) {
    const now = Date.now();
    if (now - lastStalePreparingRecoveryAt >= MAINTENANCE_SCAN_INTERVAL_MS) {
      lastStalePreparingRecoveryAt = now;
      try {
        summary.requeued += await recoverStalePreparingJobs();
      } catch (error) {
        console.error('[queue-worker] Stale pre-dispatch recovery failed; continuing with dispatch claims:', error);
      }
    }
  }

  if (shouldRunPollLane) {
    const { data: claimedPollRows, error: prioritizedPollError } = await admin.rpc('claim_pollable_generated_jobs', {
      p_limit: dynamicPollClaimLimit,
      p_lease_seconds: 60,
    });

    if (prioritizedPollError) {
      throw prioritizedPollError;
    }

    const prioritizedPollJobs = (claimedPollRows || []) as QueueJobRow[];
    summary.claimedForPoll = prioritizedPollJobs.length;
    logClaimedJobs('poll', prioritizedPollJobs);

    const pollResults = await runWithConcurrency(
      prioritizedPollJobs,
      dynamicPollConcurrencyLimit,
      (job) => processPollJob(job, workerStartedAt),
    );
    for (const result of pollResults) {
      summary.completed += Number(result.completed || 0);
      summary.failed += Number(result.failed || 0);
      summary.requeued += Number(result.requeued || 0);
    }
  }

  if (shouldRunDispatchLane) {
    const { data: claimedDispatchRows, error: prioritizedDispatchError } = await admin.rpc('claim_dispatchable_generated_jobs', {
      p_limit: dynamicDispatchClaimLimit,
      p_lease_seconds: DISPATCH_CLAIM_LEASE_SECONDS,
    });

    if (prioritizedDispatchError) {
      throw prioritizedDispatchError;
    }

    const prioritizedDispatchJobs = (claimedDispatchRows || []) as QueueJobRow[];
    summary.claimedForDispatch = prioritizedDispatchJobs.length;
    logClaimedJobs('dispatch', prioritizedDispatchJobs);

    const dispatchResults = await runWithConcurrency(
      prioritizedDispatchJobs,
      dynamicDispatchConcurrencyLimit,
      (job) => processDispatchJob(job, workerStartedAt),
    );
    for (const result of dispatchResults) {
      summary.submitted += Number(result.submitted || 0);
      summary.completed += Number(result.completed || 0);
      summary.failed += Number(result.failed || 0);
      summary.requeued += Number(result.requeued || 0);
    }
  }

  if (
    shouldRunPollLane &&
    hasWorkerTickBudgetRemaining(workerStartedAt) &&
    Date.now() - lastFailedRescueScanAt >= MAINTENANCE_SCAN_INTERVAL_MS
  ) {
    lastFailedRescueScanAt = Date.now();
    summary.completed += await rescueFailedJobsWithProviderResults();
  }

  return summary;
};

export const runQueueWorker = async (options: QueueWorkerOptions = {}): Promise<QueueWorkerSummary> => {
  const lane = normalizeQueueWorkerLane(options.lane);
  const activeWorkerRun = activeWorkerRuns.get(lane);
  if (activeWorkerRun) {
    return activeWorkerRun;
  }

  const createdRun = (async () => {
    try {
      return await runQueueWorkerInternal({ lane });
    } finally {
      activeWorkerRuns.delete(lane);
    }
  })();

  activeWorkerRuns.set(lane, createdRun);
  return createdRun;
};
