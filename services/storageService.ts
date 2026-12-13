
import { GeneratedImage } from '../types';
import type { QueueProgressLogEntry } from '../shared/queueRecipes';
import { normalizeQueueProgressLogs, repairVietnameseMojibake } from '../shared/queueLogText';
import { classifyQueueError, isTerminalRescueFailureMessage, normalizeQueueErrorMessage, pickQueueFailureMessage } from '../shared/queueErrorClassifier';
import { hasFailedRescuePending } from '../shared/queueRescueState';
import { isDirectImageEditQueueKind } from '../shared/queueKinds';
import { getSupabaseAuthHeader, getSupabaseUser, supabase } from './supabaseClient';
import { getUserProfile } from './economyService';
import { DeleteObjectsCommand, ListObjectsV2Command, type S3Client } from '@aws-sdk/client-s3';

const DB_NAME = 'DMP_AI_Studio_DB';
const STORE_NAME = 'images';
const TABLE_NAME = 'generated_images';
const HISTORY_RETENTION_DAYS = 7;
const HISTORY_RETENTION_MS = HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const GALLERY_HISTORY_LOOKBACK_MS = HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const ACTIVE_GALLERY_CLIENT_CACHE_TTL_MS = 8_000;
const IDLE_GALLERY_CLIENT_CACHE_TTL_MS = 120_000;
const GALLERY_API_TIMEOUT_MS = 12_000;
const GALLERY_RPC_TIMEOUT_MS = 6_000;
const GENERATED_IMAGE_ROW_SELECT = 'id, image_url, prompt, created_at, updated_at, asset_type, queue_kind, tool_id, tool_name, model_used, is_public, user_id, user_name, status, job_id, progress, queue_payload, error_message, cost_vcoin';
const GENERATED_IMAGE_ROW_LIGHT_SELECT = 'id, image_url, prompt, created_at, updated_at, asset_type, queue_kind, tool_id, tool_name, model_used, is_public, user_id, user_name, status, job_id, progress, error_message, cost_vcoin';
const GENERATED_IMAGE_ROW_RECOVERY_SELECT = 'id, image_url, created_at, updated_at, asset_type, queue_kind, tool_id, tool_name, model_used, is_public, user_id, user_name, status, job_id, progress, error_message, cost_vcoin';

// --- CLOUDFLARE R2 CONFIGURATION ---
// Helper to get Env Var from either Vite's import.meta.env or process.env shim
const getEnv = (key: string) => {
    // Priority 1: Vite Environment
    const viteEnv = (import.meta as any).env?.[key];
    if (viteEnv) return viteEnv;
    
    // Priority 2: Process Env (if injected differently)
    try {
        return process.env[key];
    } catch (e) {
        return undefined;
    }
};

const R2_PUBLIC_URL = getEnv('VITE_R2_PUBLIC_URL'); 
const R2_BUCKET_NAME = getEnv('VITE_R2_BUCKET_NAME');
const isProtectedR2Asset = (key: string) => /(^|\/)(dance-templates|dance-orders|results|publish(?:ed|lish)?)(\/|$)/i.test(key);
const isVideoR2Asset = (key: string) => /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(key) || /(^|\/)videos?(\/|$)/i.test(key);
const isExpiredInputAsset = (key: string) => /^(?:users\/[\w-]+\/)?inputs(?:\/|$)/i.test(key) && !isVideoR2Asset(key) && !isProtectedR2Asset(key);

// Browser code never receives R2 credentials. All writes are authorized by server endpoints.
const getBrowserR2Client = (): S3Client | null => null;
const r2Client = getBrowserR2Client();
let galleryFetchPromise: Promise<GeneratedImage[]> | null = null;
let galleryFetchCache: { userId: string; expiresAt: number; images: GeneratedImage[] } | null = null;

const shouldShowInGenerationHistory = (image: Pick<GeneratedImage, 'queueKind' | 'showInGenerationHistory'>) => {
    if (!isDirectImageEditQueueKind(image.queueKind)) {
        return true;
    }

    return image.showInGenerationHistory === true;
};

const excludeDirectEditHistory = (images: GeneratedImage[]) =>
    images.filter((image) => shouldShowInGenerationHistory(image));

const isWithinLocalHistoryRetention = (image: GeneratedImage) => {
  if (image.isShared) return true;
  if (image.status === 'queued' || image.status === 'processing') return true;

  const timestamp = image.updatedAt || image.timestamp || 0;
  return timestamp > 0 && timestamp >= Date.now() - HISTORY_RETENTION_MS;
};

export const invalidateGalleryCache = () => {
    galleryFetchPromise = null;
    galleryFetchCache = null;
};

export const checkR2Connection = async (): Promise<boolean> => {
    try {
        const authHeader = await getSessionAuthHeader();
        const response = await fetch('/api/storage-upload-url', {
            method: 'GET',
            headers: authHeader,
        });
        return response.ok;
    } catch {
        return false;
    }
};

// --- INDEXED DB HELPERS (FALLBACK) ---
const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
};

const readLocalImages = async (): Promise<GeneratedImage[]> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const results = request.result as GeneratedImage[];
      const mappedResults = results.map(img => ({
        ...img,
        toolName: mapEngineName(img.toolName),
        engine: mapEngineName(img.engine)
      }));
      resolve(
        excludeDirectEditHistory(mappedResults)
          .filter(isWithinLocalHistoryRetention)
          .sort((a, b) => b.timestamp - a.timestamp),
      );
    };
    request.onerror = () => reject(request.error);
  });
};

const saveLocalImage = async (image: GeneratedImage): Promise<void> => {
  if (!image?.id) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(image);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

const getSessionAuthHeader = async (force = false) => {
  return getSupabaseAuthHeader(force);
};

const fetchWithTimeout = async (input: RequestInfo | URL, init: RequestInit, timeoutMs: number) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
};

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

export const getCachedImagesForCurrentUser = async (): Promise<GeneratedImage[]> => {
  const [localImages, user] = await Promise.all([
    readLocalImages().catch(() => [] as GeneratedImage[]),
    getSupabaseUser(),
  ]);

  if (!user) return [];
  return localImages.filter((image) => image.userId === user.id);
};

const replaceLocalImagesForUser = async (userId: string, images: GeneratedImage[]): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getAllRequest = store.getAll();

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);

    getAllRequest.onsuccess = () => {
      const existingImages = getAllRequest.result as GeneratedImage[];
      existingImages
        .filter((image) => image?.userId === userId)
        .forEach((image) => {
          store.delete(image.id);
        });

      images.forEach((image) => {
        if (image?.id) {
          store.put(image);
        }
      });
    };

    getAllRequest.onerror = () => reject(getAllRequest.error);
  });
};

export const invalidateGalleryFetchCache = (): void => {
  galleryFetchCache = null;
};

export const saveImageToLocalCache = async (image: GeneratedImage): Promise<void> => {
  const user = await getUserProfile();
  const imageWithUser = {
    ...image,
    updatedAt: image.updatedAt || Date.now(),
    userName: image.userName || user.username,
    userId: image.userId || user.id,
    isShared: image.isShared ?? false,
  };
  galleryFetchCache = null;
  await saveLocalImage(imageWithUser);
};

const getVersionTimestamp = (image: GeneratedImage): number => image.updatedAt || image.timestamp || 0;
const isTerminalStatus = (status?: GeneratedImage['status']) => status === 'completed' || status === 'failed';

const mergeImageVersions = (cloudImage: GeneratedImage, localImage: GeneratedImage): GeneratedImage => {
  const cloudVersion = getVersionTimestamp(cloudImage);
  const localVersion = getVersionTimestamp(localImage);

  const cloudLooksMoreComplete =
    (!!cloudImage.url && !localImage.url) ||
    (cloudImage.status === 'completed' && localImage.status !== 'completed') ||
    (cloudImage.status === 'failed' && !isTerminalStatus(localImage.status));

  const preferCloud = cloudLooksMoreComplete || cloudVersion >= localVersion;
  const primary = preferCloud ? cloudImage : localImage;
  const secondary = preferCloud ? localImage : cloudImage;

  return {
    ...secondary,
    ...primary,
    assetType: primary.assetType || secondary.assetType,
    queueKind: primary.queueKind || secondary.queueKind,
    url: primary.url || secondary.url,
    prompt: primary.prompt || secondary.prompt,
    toolId: primary.toolId || secondary.toolId,
    toolName: primary.toolName || secondary.toolName,
    engine: primary.engine || secondary.engine,
    userName: primary.userName || secondary.userName,
    userId: primary.userId || secondary.userId,
    isShared: primary.isShared ?? secondary.isShared,
    cost: primary.cost ?? secondary.cost,
    progress: primary.progress ?? secondary.progress,
    error: primary.error || secondary.error,
    adminNote: primary.adminNote || secondary.adminNote,
    status: primary.status || secondary.status,
    jobId: primary.jobId ?? secondary.jobId,
    timestamp: primary.timestamp || secondary.timestamp,
    updatedAt: Math.max(cloudVersion, localVersion)
  };
};

const UUID_LIKE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STALE_LOCAL_PENDING_TTL_MS = 2 * 60 * 1000;

const mergeCloudAndLocalImages = (cloudImages: GeneratedImage[], localImages: GeneratedImage[]): GeneratedImage[] => {
  const merged = new Map<string, GeneratedImage>();
  const now = Date.now();

  for (const image of cloudImages) {
    merged.set(image.id, image);
  }

  for (const localImage of localImages) {
    const existing = merged.get(localImage.id);
    if (!existing) {
      // Drop phantom/lagged local-only pending jobs (e.g. legacy `img-*` temp IDs or >2m stale entries)
      // when they do not exist in the authoritative cloud list.
      const isPendingWithoutUrl = !isTerminalStatus(localImage.status) && !localImage.url;
      if (isPendingWithoutUrl && (!UUID_LIKE_PATTERN.test(localImage.id) || now - getVersionTimestamp(localImage) > STALE_LOCAL_PENDING_TTL_MS)) {
        continue;
      }
      merged.set(localImage.id, localImage);
      continue;
    }

    merged.set(localImage.id, mergeImageVersions(existing, localImage));
  }

  return Array.from(merged.values()).sort((a, b) => b.timestamp - a.timestamp);
};

const inferAssetType = (
  toolId?: string,
  modelUsed?: string,
  assetUrl?: string,
  queueKind?: string,
  toolName?: string,
): 'image' | 'video' => {
  const normalizedToolId = (toolId || '').toLowerCase();
  const normalizedQueueKind = (queueKind || '').toLowerCase();
  const normalizedToolName = (toolName || '').toLowerCase();
  if (
    normalizedToolId.includes('video') ||
    normalizedToolId.includes('motion') ||
    normalizedQueueKind.includes('video') ||
    normalizedQueueKind.includes('motion') ||
    normalizedToolName.includes('video') ||
    normalizedToolName.includes('motion')
  ) {
    return 'video';
  }
  const normalizedModel = (modelUsed || '').toLowerCase();
  const normalizedUrl = (assetUrl || '').toLowerCase();
  if (
    normalizedModel.includes('kling') ||
    normalizedModel.includes('motion') ||
    normalizedModel.includes('video') ||
    normalizedUrl.endsWith('.mp4') ||
    normalizedUrl.includes('.mp4?') ||
    normalizedUrl.includes('/video/')
  ) {
    return 'video';
  }
  return 'image';
};

const isR2Url = (assetUrl?: string | null) => {
  if (!assetUrl || !R2_PUBLIC_URL) return false;
  return assetUrl.startsWith(R2_PUBLIC_URL);
};

const extractR2KeyFromUrl = (assetUrl?: string | null) => {
  if (!assetUrl || !isR2Url(assetUrl)) return null;
  return assetUrl.replace(`${R2_PUBLIC_URL}/`, '');
};

const buildMetadataPayload = (image: GeneratedImage, user: { id: string; username?: string }, imageUrl: string | null) => ({
  id: image.id,
  user_id: user.id,
  image_url: imageUrl || '',
  prompt: image.prompt,
  model_used: image.engine,
  created_at: new Date(image.timestamp).toISOString(),
  is_public: image.isShared ?? false,
  tool_id: image.toolId || inferToolId(image.engine, imageUrl || undefined),
  tool_name: image.toolName || image.engine || 'AI Gen',
  status: image.status || (imageUrl ? 'completed' : 'processing'),
  job_id: image.jobId || null,
  progress: image.progress ?? (imageUrl ? 100 : 0),
  error_message: image.error || null,
  cost_vcoin: image.cost ?? null,
  asset_type: image.assetType || inferAssetType(image.toolId, image.engine, imageUrl || undefined, image.queueKind, image.toolName),
  queue_kind: image.queueKind || null,
  updated_at: new Date(image.updatedAt || Date.now()).toISOString(),
});

const upsertImageMetadata = async (image: GeneratedImage, user: { id: string; username?: string }, imageUrl: string | null) => {
  if (!supabase) return;

  const extendedPayload = buildMetadataPayload(image, user, imageUrl);
  const { error } = await supabase.from(TABLE_NAME).upsert(extendedPayload, { onConflict: 'id' });

  if (!error) {
    return;
  }

  // Fallback for legacy schemas that still only have the minimal columns.
  const legacyPayload = {
    id: image.id,
    user_id: user.id,
    image_url: imageUrl || '',
    prompt: image.prompt,
    model_used: image.engine,
    created_at: new Date(image.timestamp).toISOString(),
    is_public: image.isShared ?? false,
  };

  const { error: legacyError } = await supabase.from(TABLE_NAME).upsert(legacyPayload, { onConflict: 'id' });
  if (legacyError) {
    throw legacyError;
  }
};

export const mapGeneratedImageRow = (row: any, fallbackUserName: string, fallbackCost?: number): GeneratedImage => {
  const queuePayload =
    row.queue_payload && typeof row.queue_payload === 'object'
      ? row.queue_payload
      : null;
  const embeddedRecipe =
    queuePayload &&
    queuePayload.__recipePayload &&
    typeof queuePayload.__recipePayload === 'object'
      ? queuePayload.__recipePayload as Record<string, unknown>
      : null;
  const recipePayload =
    embeddedRecipe ||
    (queuePayload && typeof queuePayload.recipeType === 'string'
      ? queuePayload as Record<string, unknown>
      : null);
  const userPrompt =
    typeof recipePayload?.userPromptInput === 'string' && recipePayload.userPromptInput.trim()
      ? recipePayload.userPromptInput.trim()
      : undefined;
  const providerPrompt =
    typeof queuePayload?.prompt === 'string' && queuePayload.prompt.trim() && queuePayload.prompt.trim() !== String(row.prompt || '').trim()
      ? queuePayload.prompt.trim()
      : undefined;
  const queueLogs =
    queuePayload &&
    Array.isArray(queuePayload.__logs)
      ? normalizeQueueProgressLogs(queuePayload.__logs.filter((entry: any): entry is QueueProgressLogEntry =>
          entry &&
          typeof entry === 'object' &&
          typeof entry.at === 'string' &&
          typeof entry.stage === 'string' &&
          typeof entry.level === 'string' &&
          typeof entry.message === 'string'
        ))
      : undefined;
  const adminNote =
    (queuePayload && typeof queuePayload.__adminErrorNote === 'string' && queuePayload.__adminErrorNote.trim()) ||
    (typeof row.error_message === 'string' && row.error_message.startsWith('[ADMIN]: ')
      ? row.error_message.replace('[ADMIN]: ', '').trim()
      : undefined);
  const displayErrorSource = pickQueueFailureMessage(row.error_message || undefined, queueLogs);
  const errorInfo = classifyQueueError(adminNote ? `[ADMIN]: ${adminNote}` : (displayErrorSource || row.error_message || undefined));
  const isRescuing =
    String(row.status || '') === 'failed' &&
    hasFailedRescuePending(queuePayload) &&
    !isTerminalRescueFailureMessage(displayErrorSource) &&
    (errorInfo.category === 'provider' || errorInfo.category === 'unknown');

  return ({
  id: row.id,
  url: row.image_url || '',
  prompt: row.prompt,
  userPrompt,
  providerPrompt,
  timestamp: new Date(row.created_at).getTime(),
  updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : new Date(row.created_at).getTime(),
  assetType: row.asset_type || inferAssetType(row.tool_id, row.model_used, row.image_url, row.queue_kind, row.tool_name),
  queueKind: row.queue_kind || undefined,
  showInGenerationHistory:
    queuePayload &&
    typeof queuePayload.__showInGenerationHistory === 'boolean'
      ? queuePayload.__showInGenerationHistory
      : !isDirectImageEditQueueKind(row.queue_kind),
  toolId: row.tool_id || inferToolId(row.model_used, row.image_url),
  toolName: row.tool_name || mapEngineName(row.model_used),
  engine: mapEngineName(row.model_used),
  isShared: row.is_public,
  userId: row.user_id,
  userName: row.user_name || fallbackUserName,
  status: row.status || (row.image_url ? 'completed' : 'processing'),
  displayStatus: isRescuing ? 'rescuing' : (row.status || (row.image_url ? 'completed' : 'processing')),
  jobId: row.job_id || undefined,
  progress: typeof row.progress === 'number' ? row.progress : undefined,
  queueStage:
    queuePayload &&
    typeof queuePayload.__stage === 'string'
      ? queuePayload.__stage
      : undefined,
  queueLogs,
  error: normalizeQueueErrorMessage(adminNote ? `[ADMIN]: ${adminNote}` : (displayErrorSource || row.error_message || undefined)) || undefined,
  errorCategory: errorInfo.category,
  errorRaw: repairVietnameseMojibake(row.error_message || undefined) || undefined,
  adminNote,
  cost: Number.isFinite(Number(row.cost_vcoin)) ? Number(row.cost_vcoin) : fallbackCost,
  });
};

const getGeneratedImageChargeMap = async (userId: string, imageIds: string[]): Promise<Map<string, number>> => {
  if (!supabase || imageIds.length === 0) {
    return new Map();
  }

  try {
    const { data, error } = await supabase
      .from('vcoin_transactions')
      .select('reference_id, amount')
      .eq('user_id', userId)
      .eq('reference_type', 'generated_image_charge')
      .in('reference_id', imageIds);

    if (error || !data) {
      return new Map();
    }

    return new Map(
      data
        .map((row: any) => {
          const referenceId = typeof row.reference_id === 'string' ? row.reference_id : '';
          const amount = Math.abs(Number(row.amount) || 0);
          if (!referenceId || !Number.isFinite(amount) || amount <= 0) {
            return null;
          }
          return [referenceId, amount] as const;
        })
        .filter((entry: readonly [string, number] | null): entry is readonly [string, number] => entry !== null)
    );
  } catch (error) {
    console.warn('[Storage] Failed to load generated image charge map', error);
    return new Map();
  }
};

const fetchCurrentUserGeneratedImagesDirectly = async (userId: string): Promise<any[]> => {
  if (!supabase || !userId) return [];
  const sinceIso = new Date(Date.now() - GALLERY_HISTORY_LOOKBACK_MS).toISOString();

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select(GENERATED_IMAGE_ROW_LIGHT_SELECT)
    .eq('user_id', userId)
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw error;
  }

  return data || [];
};

const fetchCurrentUserGeneratedImagesFromLedger = async (userId: string): Promise<any[]> => {
  if (!supabase || !userId) return [];
  const sinceIso = new Date(Date.now() - GALLERY_HISTORY_LOOKBACK_MS).toISOString();

  const { data: ledgerRows, error: ledgerError } = await supabase
    .from('vcoin_transactions')
    .select('reference_id, created_at')
    .eq('user_id', userId)
    .eq('reference_type', 'generated_image_charge')
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(24);

  if (ledgerError || !ledgerRows) {
    if (ledgerError) throw ledgerError;
    return [];
  }

  const ids = Array.from(new Set(
    ledgerRows
      .map((row: any) => String(row?.reference_id || '').trim())
      .filter((id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
  ));
  const rows: any[] = [];

  for (let index = 0; index < ids.length; index += 8) {
    const { data: batchRows, error: batchError } = await supabase
      .from(TABLE_NAME)
      .select(GENERATED_IMAGE_ROW_RECOVERY_SELECT)
      .in('id', ids.slice(index, index + 8));

    if (batchError) {
      console.warn('[Storage] Ledger gallery recovery batch failed', batchError);
      continue;
    }

    rows.push(...(batchRows || []));
  }

  const orderMap = new Map(ids.map((id, index) => [id, index]));
  return rows
    .filter((row) => row?.user_id === userId)
    .sort((a, b) => (orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER));
};

// Modified to return Uint8Array for AWS SDK compatibility
const processBase64Data = (base64: string): { blob: Blob, type: string } => {
  const parts = base64.split(';base64,');
  const contentType = parts[0].split(':')[1];
  const raw = window.atob(parts[1]);
  const rawLength = raw.length;
  const uInt8Array = new Uint8Array(rawLength);
  for (let i = 0; i < rawLength; ++i) {
    uInt8Array[i] = raw.charCodeAt(i);
  }
  return {
      blob: new Blob([uInt8Array], { type: contentType }),
      type: contentType,
  };
};

const reencodeDecodableImageBlob = async (blob: Blob) => {
  if (typeof document === 'undefined') throw new Error('Image decoder is unavailable.');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image canvas is unavailable.');
  let source: CanvasImageSource | null = null;
  let bitmap: ImageBitmap | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(blob);
      source = bitmap;
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
  } catch {
    // Some browsers render a recoverable screenshot that createImageBitmap
    // rejects. Fall through to the HTML image decoder before giving up.
  }

  if (!source) {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Image could not be decoded.'));
        element.src = objectUrl;
      });
      source = image;
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  try {
    if (!canvas.width || !canvas.height) throw new Error('Image has no dimensions.');
    context.drawImage(source, 0, 0);
    const normalized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!normalized) throw new Error('Image normalization failed.');
    return normalized;
  } finally {
    bitmap?.close();
  }
};

// GPTi2 rejects oversized and occasionally poorly encoded reference files.
// Stage user inputs as a conventional JPEG below the provider-safe payload
// size before they ever leave the browser. Generated/published assets retain
// their original bytes because this is only used for `inputs/` folders.
const GPTI2_REFERENCE_TARGET_BYTES = Math.floor(2.8 * 1024 * 1024);
const GPTI2_REFERENCE_PREFERRED_MIN_BYTES = 1 * 1024 * 1024;
// Always try the source dimensions first. Reference identity benefits more
// from preserved pixels than from an unnecessarily small upload.
const JPEG_QUALITY_STEPS = [0.96, 0.94, 0.92, 0.9, 0.88, 0.86, 0.84, 0.82, 0.78, 0.72];

const canvasToJpegBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result);
        return;
      }
      reject(new Error('Image compression failed.'));
    }, 'image/jpeg', quality);
  });

const compressReferenceImageForProvider = async (blob: Blob) => {
  const imageType = String(blob.type || '').toLowerCase().split(';', 1)[0];
  if (!imageType.startsWith('image/') || blob.size <= GPTI2_REFERENCE_TARGET_BYTES) {
    return blob;
  }
  if (typeof document === 'undefined') {
    throw new Error('Image compression is unavailable in this environment.');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Image could not be decoded for compression.'));
      element.src = objectUrl;
    });
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) throw new Error('Image has no dimensions.');

    let maxEdge = Math.max(sourceWidth, sourceHeight);
    let smallest: Blob | null = null;
    let bestWithinTarget: Blob | null = null;
    for (let resizeAttempt = 0; resizeAttempt < 5; resizeAttempt += 1) {
      const scale = Math.min(1, maxEdge / Math.max(sourceWidth, sourceHeight));
      const width = Math.max(1, Math.round(sourceWidth * scale));
      const height = Math.max(1, Math.round(sourceHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image canvas is unavailable.');
      // JPEG has no alpha; use white rather than a black transparent fill.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, width, height);

      for (const quality of JPEG_QUALITY_STEPS) {
        const encoded = await canvasToJpegBlob(canvas, quality);
        if (!smallest || encoded.size < smallest.size) smallest = encoded;
        if (encoded.size <= GPTI2_REFERENCE_TARGET_BYTES) {
          // The steps are highest quality first. Prefer the first result that
          // occupies the 1-2.8 MiB quality band, without inventing bytes when
          // a low-detail source naturally encodes smaller than 1 MiB.
          if (encoded.size >= GPTI2_REFERENCE_PREFERRED_MIN_BYTES) return encoded;
          bestWithinTarget ??= encoded;
        }
      }
      if (bestWithinTarget) return bestWithinTarget;
      maxEdge = Math.max(1_536, Math.floor(maxEdge * 0.85));
    }

    if (smallest && smallest.size <= GPTI2_REFERENCE_TARGET_BYTES) return smallest;
    throw new Error('Ảnh sau khi nén vẫn vượt quá 3 MB. Vui lòng chọn ảnh có độ phân giải thấp hơn.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

const repairAndAssertCompleteImageBlob = async (blob: Blob) => {
  const type = String(blob.type || '').toLowerCase().split(';', 1)[0];
  if (!type.startsWith('image/')) return blob;

  let bytes = new Uint8Array(await blob.arrayBuffer());
  const has = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  const endsWith = (...values: number[]) => values.every((value, index) => bytes[bytes.length - values.length + index] === value);
  // Some mobile encoders produce an otherwise complete JPEG but omit its EOI
  // marker. Appending it is a lossless container repair; other corruption is
  // intentionally rejected rather than silently changing the user's image.
  if (type === 'image/jpeg' && bytes.length > 2 && has(0xff, 0xd8) && !endsWith(0xff, 0xd9)) {
    const repaired = new Uint8Array(bytes.length + 2);
    repaired.set(bytes); repaired[bytes.length] = 0xff; repaired[bytes.length + 1] = 0xd9;
    bytes = repaired;
  }
  let valid = bytes.length > 0;
  if (type === 'image/jpeg') valid = valid && has(0xff, 0xd8) && endsWith(0xff, 0xd9);
  if (type === 'image/png') valid = valid && has(0x89, 0x50, 0x4e, 0x47) && endsWith(0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82);
  if (type === 'image/gif') valid = valid && (has(0x47, 0x49, 0x46, 0x38, 0x37, 0x61) || has(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)) && endsWith(0x3b);
  if (type === 'image/webp') valid = valid && has(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;

  if (!valid) {
    try {
      // Some screenshots have malformed container terminators but browsers can
      // still decode their pixels. Re-encode only that decodable raster.
      return await reencodeDecodableImageBlob(blob);
    } catch {
      throw new Error('Ảnh tải lên bị thiếu hoặc hỏng. Vui lòng chọn lại tệp ảnh gốc.');
    }
  }
  return new Blob([bytes], { type });
};

const uploadBlobViaXhr = (
    url: string,
    blob: Blob,
    contentType: string,
    timeoutMs: number,
    onProgress?: (percent: number) => void,
): Promise<{ ok: boolean; status: number; text: string }> =>
    new Promise((resolve, reject) => {
        if (typeof XMLHttpRequest === 'undefined') {
            fetchWithTimeout(url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: blob }, timeoutMs)
                .then(async (res) => {
                    onProgress?.(100);
                    resolve({ ok: res.ok, status: res.status, text: await res.text().catch(() => '') });
                })
                .catch(reject);
            return;
        }
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url, true);
        xhr.timeout = timeoutMs;
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.upload.onprogress = (event) => {
            if (event.lengthComputable && event.total > 0) {
                const rawPct = Math.round((event.loaded / event.total) * 100);
                // Map network upload portion to 15%..99% so prep/finish transitions look smooth
                const mapped = Math.max(15, Math.min(99, 15 + Math.round(rawPct * 0.84)));
                onProgress?.(mapped);
            }
        };
        xhr.onload = () => {
            const ok = xhr.status >= 200 && xhr.status < 300;
            if (ok) onProgress?.(100);
            resolve({ ok, status: xhr.status, text: xhr.responseText || '' });
        };
        xhr.onerror = () => reject(new Error('Lỗi kết nối mạng khi tải tệp lên R2.'));
        xhr.ontimeout = () => reject(new Error('Hết thời gian tải tệp lên R2. Vui lòng thử lại.'));
        xhr.send(blob);
    });

export const UPLOAD_PROGRESS_EVENT = 'audition:upload-progress';

export interface UploadProgressEventDetail {
    id: string;
    label: string;
    percent: number;
    status: 'uploading' | 'done' | 'error';
}

const emitUploadProgress = (detail: UploadProgressEventDetail) => {
    if (typeof window === 'undefined') return;
    try {
        window.dispatchEvent(new CustomEvent<UploadProgressEventDetail>(UPLOAD_PROGRESS_EVENT, { detail }));
    } catch {
        // ignore event dispatch errors
    }
};

// --- NEW: UPLOAD INPUT FILE TO R2 ---
export const uploadFileToR2 = async (
    file: File | Blob | string,
    folder: string = 'inputs',
    onProgress?: (percent: number) => void,
): Promise<string> => {
    const transferId = `ul-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const fileLabel = file instanceof File && file.name ? file.name : 'tệp';
    const report = (pct: number) => {
        onProgress?.(pct);
        emitUploadProgress({
            id: transferId,
            label: fileLabel,
            percent: pct,
            status: pct >= 100 ? 'done' : 'uploading',
        });
    };
    try {
        report(3);
        let blob: Blob;
        let contentType: string;

        if (typeof file === 'string') {
            const processed = processBase64Data(file);
            blob = processed.blob;
            contentType = processed.type;
        } else {
            const arrayBuffer = await file.arrayBuffer();
            const inferredFromName =
                file instanceof File && file.name
                    ? (/\.mp3$/i.test(file.name)
                          ? 'audio/mpeg'
                          : /\.ogg$/i.test(file.name)
                            ? 'audio/ogg'
                            : /\.wav$/i.test(file.name)
                              ? 'audio/wav'
                              : /\.m4a$/i.test(file.name)
                                ? 'audio/mp4'
                                : /\.aac$/i.test(file.name)
                                  ? 'audio/aac'
                                  : /\.mp4$/i.test(file.name)
                                    ? 'video/mp4'
                                    : /\.webm$/i.test(file.name)
                                      ? 'video/webm'
                                      : '')
                    : '';
            const rawType = (file.type || '').trim().toLowerCase();
            contentType =
                rawType === 'audio/mp3'
                    ? 'audio/mpeg'
                    : rawType || inferredFromName || 'image/png';
            blob = new Blob([arrayBuffer], { type: contentType });
        }
        report(8);
        if (contentType.startsWith('image/')) {
          blob = await repairAndAssertCompleteImageBlob(blob);
        }
        if (contentType.startsWith('image/') && folder.replace(/^\/+/, '').startsWith('inputs/')) {
            blob = await compressReferenceImageForProvider(blob);
        }
        // A recoverable corrupt input may have been re-encoded to PNG/JPEG.
        // The signed-upload metadata must always match the bytes we send.
        contentType = blob.type || contentType;
        report(12);

        const prepareUpload = async (forceRefresh = false) => fetchWithTimeout('/api/storage-upload-url', {
            method: 'POST',
            headers: {
                ...(await getSessionAuthHeader(forceRefresh)),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ folder, contentType }),
        }, 15_000);
        let prepareResponse = await prepareUpload();
        if (prepareResponse.status === 401) prepareResponse = await prepareUpload(true);
        const preparePayload = await prepareResponse.json().catch(() => ({}));
        if (!prepareResponse.ok || !preparePayload?.publicUrl) {
            throw new Error(preparePayload?.error || `Upload staging preparation failed (${prepareResponse.status}).`);
        }
        report(15);

        if (preparePayload.provider === 'supabase') {
            if (!supabase || !preparePayload.path || !preparePayload.token) {
                throw new Error('Thông tin tải tệp dự phòng không hợp lệ.');
            }
            const { error } = await supabase.storage
                .from('images')
                .uploadToSignedUrl(preparePayload.path, preparePayload.token, blob, { contentType });
            if (error) {
                throw error;
            }
            report(100);
            return String(preparePayload.publicUrl);
        }

        if (!preparePayload.uploadUrl) {
            throw new Error('URL tải tệp R2 không hợp lệ.');
        }
        const uploadTimeoutMs = blob.size > 15 * 1024 * 1024 ? 120_000 : 60_000;
        let uploadResponse = await uploadBlobViaXhr(preparePayload.uploadUrl, blob, contentType, uploadTimeoutMs, report);
        if (!uploadResponse.ok && uploadResponse.status >= 500) {
            uploadResponse = await uploadBlobViaXhr(preparePayload.uploadUrl, blob, contentType, uploadTimeoutMs, report);
        }
        if (!uploadResponse.ok) {
            const detail = uploadResponse.text || '';
            throw new Error(`Upload failed (${uploadResponse.status})${detail ? `: ${detail.slice(0, 180)}` : ''}.`);
        }

        report(100);
        return String(preparePayload.publicUrl);
    } catch (error) {
        emitUploadProgress({ id: transferId, label: fileLabel, percent: 0, status: 'error' });
        console.error("Secure storage upload failed:", error);
        throw error;
    }
};

const fetchAssetBlobForPersistence = async (assetUrl: string): Promise<Blob> => {
    if (assetUrl.startsWith('data:')) {
        return processBase64Data(assetUrl).blob;
    }

    try {
        const response = await fetch(assetUrl, { mode: 'cors' });
        if (!response.ok) throw new Error(`Direct fetch failed: ${response.status}`);
        return await response.blob();
    } catch (directError) {
        const proxyUrl = `/api/download-proxy?url=${encodeURIComponent(assetUrl)}`;
        const authHeader = await getSessionAuthHeader();
        const proxyResponse = await fetch(proxyUrl, { headers: authHeader });
        if (!proxyResponse.ok) {
            throw directError instanceof Error ? directError : new Error('Failed to fetch asset for publish');
        }
        return await proxyResponse.blob();
    }
};

// --- MAIN SERVICE FUNCTIONS ---

export const saveImageToStorage = async (image: GeneratedImage): Promise<void> => {
  const user = await getUserProfile();
  const imageWithUser = {
    ...image,
    updatedAt: image.updatedAt || Date.now(),
    userName: image.userName || user.username,
    userId: image.userId || user.id,
    isShared: image.isShared ?? false
  };
  const persistLocal = async () => {
    await saveLocalImage(imageWithUser);
  };

  // 0. DIRECT URL (TRẠM SÁNG TẠO API)
  if (image.url && image.url.startsWith('http') && supabase && user.id.length > 20) {
      console.log("[Storage] Image is already a URL. Saving metadata only...");
      try {
          await upsertImageMetadata(imageWithUser, user, image.url);
          await persistLocal();
          return;
      } catch (error) {
          console.error("Supabase DB Error (Direct URL):", error);
          // Fallback to IndexedDB
      }
  }
  // 1. CLOUDFLARE R2 + SUPABASE METADATA (PRIMARY - For Base64)
  else if (image.url && image.url.startsWith('data:') && supabase && user.id.length > 20) {
    try {
        const publicUrl = await uploadFileToR2(image.url, `generated/${image.id}`);
        await upsertImageMetadata({ ...imageWithUser, url: publicUrl }, user, publicUrl);
        await persistLocal();
        return;

    } catch (error) {
        console.error("Secure asset persistence failed:", error);
        // Fallback continues below...
    }
  } 
  
  if (supabase && user.id.length > 20) {
    try {
      await upsertImageMetadata(imageWithUser, user, image.url || null);
    } catch (error) {
      console.error("Supabase Metadata Save Error (Fallback to Local):", error);
    }
  }

  // 2. INDEXED DB (OFFLINE/LOCAL FALLBACK)
  console.log("[Storage] Saving to Local (Fallback)");
  await persistLocal();
};

export const shareImageToShowcase = async (id: string, isShared: boolean): Promise<boolean> => {
    // Sharing logic remains metadata-based in Supabase
    if (supabase) {
        try {
            const { error } = await supabase
                .from(TABLE_NAME)
                .update({ is_public: isShared })
                .eq('id', id);
            
            if (!error) return true;
        } catch (e) {
            console.warn("Share cloud error", e);
        }
    }

    // Local Fallback
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const getReq = store.get(id);

        getReq.onsuccess = () => {
            const data = getReq.result as GeneratedImage;
            if (data) {
                data.isShared = isShared;
                const updateReq = store.put(data);
                updateReq.onsuccess = () => resolve(true);
                updateReq.onerror = () => reject(updateReq.error);
            } else {
                resolve(false);
            }
        };
        getReq.onerror = () => reject(getReq.error);
    });
};

export const publishImageToShowcase = async (image: GeneratedImage): Promise<GeneratedImage> => {
    if (!image.url) {
        throw new Error('Image URL is missing');
    }
    if ((image.assetType || inferAssetType(image.toolId, image.engine, image.url)) === 'video') {
        throw new Error('Only images can be published to the showcase');
    }
    if (!supabase) {
        throw new Error('No Database');
    }
    const user = await getUserProfile();
    const ownerId = image.userId || user.id;
    const blob = await fetchAssetBlobForPersistence(image.url);
    const persistentUrl = await uploadFileToR2(blob, `published/${ownerId}/${image.id}`);
    const updatedImage: GeneratedImage = {
        ...image,
        url: persistentUrl,
        isShared: true,
        updatedAt: Date.now(),
    };

    const { error } = await supabase
        .from(TABLE_NAME)
        .update({
            is_public: true,
            image_url: persistentUrl,
            updated_at: new Date().toISOString(),
        })
        .eq('id', image.id);

    if (error) {
        throw error;
    }

    await saveLocalImage(updatedImage);
    return updatedImage;
};

const mapEngineName = (engine: string) => {
    if (!engine) return 'AI Gen';
    return engine
        .replace('Gemini 2.5 Flash', 'Gemini 3.1 Flash')
        .replace('Gemini 2.5 Pro', 'Gemini 3 Pro')
        .replace('Gemini 3.0 Pro', 'Gemini 3 Pro');
};

const inferToolId = (modelUsed?: string, assetUrl?: string) => {
    const normalizedModel = (modelUsed || '').toLowerCase();
    const normalizedUrl = (assetUrl || '').toLowerCase();

    if (
        normalizedModel.includes('kling') ||
        normalizedModel.includes('motion') ||
        normalizedUrl.endsWith('.mp4') ||
        normalizedUrl.includes('.mp4?')
    ) {
        return normalizedModel.includes('motion') ? 'motion_control_gen' : 'video_gen';
    }

    return 'gen_tool';
};

export const getShowcaseImages = async (): Promise<GeneratedImage[]> => {
    // 1. SUPABASE
    if (supabase) {
        try {
            // Fetch images ONLY to avoid 400 errors from missing relationships in schema cache
            const { data: simpleData, error: simpleError } = await supabase
                .from(TABLE_NAME)
                .select(GENERATED_IMAGE_ROW_LIGHT_SELECT)
                .eq('is_public', true)
                .order('created_at', { ascending: false })
                .limit(20);
            
            if (!simpleError && simpleData) {
                return simpleData
                    .map((row: any) => mapGeneratedImageRow(row, 'Artist'))
                    .filter((img: GeneratedImage) => (img.assetType || inferAssetType(img.toolId, img.engine, img.url)) === 'image');
            }
        } catch (e) {
            console.warn("Fetch showcase cloud error", e);
        }
    }

    // 2. INDEXED DB
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => {
            const results = request.result as GeneratedImage[];
            const mappedResults = results.map(img => ({
                ...img,
                toolName: mapEngineName(img.toolName),
                engine: mapEngineName(img.engine)
            }));
            const shared = mappedResults.filter(img => img.isShared && (img.assetType || inferAssetType(img.toolId, img.engine, img.url)) === 'image');
            resolve(shared.sort((a, b) => b.timestamp - a.timestamp).slice(0, 20));
        };
        request.onerror = () => reject(request.error);
    });
};

export const getAllImagesSystemWide = async (): Promise<GeneratedImage[]> => {
    if (!supabase) return [];
    const sinceIso = new Date(Date.now() - GALLERY_HISTORY_LOOKBACK_MS).toISOString();
    
    try {
        const { data, error } = await supabase
            .from(TABLE_NAME)
            .select(GENERATED_IMAGE_ROW_SELECT)
            .gte('created_at', sinceIso)
            .order('created_at', { ascending: false })
            .limit(500);

        if (error || !data) return [];

        return data.map((row: any) => mapGeneratedImageRow(row, 'User'));
    } catch (e) {
        console.error("System Wide Fetch Error", e);
        return [];
    }
};

export const getAllImagesFromStorage = async (options?: { forceRefresh?: boolean }): Promise<GeneratedImage[]> => {
  const forceRefresh = Boolean(options?.forceRefresh);
  const [localImages, authenticatedUser] = await Promise.all([
    readLocalImages().catch((error) => {
      console.warn("Local image cache load failed", error);
      return [] as GeneratedImage[];
    }),
    supabase ? getSupabaseUser() : Promise.resolve(null),
  ]);

  // 1. SUPABASE (Fetches metadata, URL points to R2 or Supabase Storage)
  if (supabase) {
    try {
        const user = authenticatedUser;
        if(user) {
            const localImagesForUser = localImages.filter((image) => image.userId === user.id);
            if (!forceRefresh && galleryFetchCache && galleryFetchCache.userId === user.id && galleryFetchCache.expiresAt > Date.now()) {
              return mergeCloudAndLocalImages(galleryFetchCache.images, localImagesForUser);
            }

            if (!forceRefresh && galleryFetchPromise) {
              const pendingImages = await galleryFetchPromise.catch(() => null);
              if (pendingImages) {
                return mergeCloudAndLocalImages(pendingImages, localImagesForUser);
              }
            }
            if (forceRefresh) {
              galleryFetchCache = null;
            }

            galleryFetchPromise = (async () => {
              let useGalleryApiFallback = false;
              try {
                const { data: directRpcRows, error: directRpcError } = await withTimeout<any>(
                  supabase.rpc('get_my_gallery_images_lightweight', { p_limit: 24 }),
                  GALLERY_RPC_TIMEOUT_MS,
                  'Gallery query',
                );

                if (!directRpcError && Array.isArray(directRpcRows)) {
                  const directImages = directRpcRows.map((row: any) => mapGeneratedImageRow(row, 'Me'));
                  const mergedImages = excludeDirectEditHistory(mergeCloudAndLocalImages(directImages, localImagesForUser));
                  galleryFetchCache = {
                    userId: user.id,
                    expiresAt:
                      Date.now() +
                      (mergedImages.some((image) => image.displayStatus === 'queued' || image.displayStatus === 'processing' || image.displayStatus === 'rescuing')
                        ? ACTIVE_GALLERY_CLIENT_CACHE_TTL_MS
                        : IDLE_GALLERY_CLIENT_CACHE_TTL_MS),
                    images: mergedImages,
                  };
                  void replaceLocalImagesForUser(user.id, mergedImages).catch((syncError) => {
                    console.warn('[Storage] Failed to sync local cache from gallery RPC', syncError);
                  });
                  return mergedImages;
                }

                useGalleryApiFallback = Boolean(
                  directRpcError?.code === 'PGRST202' ||
                  /get_my_gallery_images_lightweight|function .* does not exist/i.test(directRpcError?.message || ''),
                );
                if (!useGalleryApiFallback) {
                  console.warn('[Storage] Direct gallery RPC failed', directRpcError?.message || directRpcError);
                }
              } catch (directRpcError) {
                console.warn('[Storage] Direct gallery RPC request failed', directRpcError);
              }

              if (useGalleryApiFallback) {
                try {
                  const authHeader = await getSessionAuthHeader();
                  const response = await fetchWithTimeout('/api/gallery-images', {
                    method: 'GET',
                    headers: authHeader,
                  }, GALLERY_API_TIMEOUT_MS);
                  const payload = await response.json().catch(() => ({}));

                  if (response.ok && Array.isArray(payload?.images)) {
                      const cloudImages = payload.images.map((row: any) => mapGeneratedImageRow(row, 'Me'));
                      const mergedImages = excludeDirectEditHistory(mergeCloudAndLocalImages(cloudImages, localImagesForUser));
                      galleryFetchCache = {
                        userId: user.id,
                        expiresAt:
                          Date.now() +
                          (mergedImages.some((image) => image.displayStatus === 'queued' || image.displayStatus === 'processing' || image.displayStatus === 'rescuing')
                            ? ACTIVE_GALLERY_CLIENT_CACHE_TTL_MS
                            : IDLE_GALLERY_CLIENT_CACHE_TTL_MS),
                        images: mergedImages,
                      };
                      void replaceLocalImagesForUser(user.id, mergedImages).catch((syncError) => {
                        console.warn('[Storage] Failed to sync local cache from cloud', syncError);
                      });
                      return mergedImages;
                  }

                  console.warn('[Storage] Gallery API failed, trying direct Supabase fallback', payload?.error || response.statusText);
                } catch (apiError) {
                  console.warn('[Storage] Gallery API request failed, trying direct Supabase fallback', apiError);
                }
              }

              try {
                const directRows = await fetchCurrentUserGeneratedImagesDirectly(user.id);
                if (directRows.length > 0) {
                  const directImages = directRows.map((row: any) => mapGeneratedImageRow(row, 'Me'));
                  const mergedImages = excludeDirectEditHistory(mergeCloudAndLocalImages(directImages, localImagesForUser));
                  galleryFetchCache = {
                    userId: user.id,
                    expiresAt: Date.now() + IDLE_GALLERY_CLIENT_CACHE_TTL_MS,
                    images: mergedImages,
                  };
                  void replaceLocalImagesForUser(user.id, mergedImages).catch((syncError) => {
                    console.warn('[Storage] Failed to sync local cache from direct gallery load', syncError);
                  });
                  return mergedImages;
                }
              } catch (directError) {
                console.warn('[Storage] Direct gallery fallback failed', directError);
              }

              try {
                const recoveryRows = await fetchCurrentUserGeneratedImagesFromLedger(user.id);
                if (recoveryRows.length > 0) {
                  const recoveryImages = recoveryRows.map((row: any) => mapGeneratedImageRow(row, 'Me'));
                  const mergedImages = excludeDirectEditHistory(mergeCloudAndLocalImages(recoveryImages, localImagesForUser));
                  galleryFetchCache = {
                    userId: user.id,
                    expiresAt: Date.now() + ACTIVE_GALLERY_CLIENT_CACHE_TTL_MS,
                    images: mergedImages,
                  };
                  void replaceLocalImagesForUser(user.id, mergedImages).catch((syncError) => {
                    console.warn('[Storage] Failed to sync local cache from ledger gallery recovery', syncError);
                  });
                  return mergedImages;
                }
              } catch (recoveryError) {
                console.warn('[Storage] Ledger gallery recovery failed', recoveryError);
              }

              const filteredLocalImages = excludeDirectEditHistory(localImagesForUser);
              galleryFetchCache = {
                userId: user.id,
                expiresAt: Date.now() + ACTIVE_GALLERY_CLIENT_CACHE_TTL_MS,
                images: filteredLocalImages,
              };
              return filteredLocalImages;
            })();

            try {
              return await galleryFetchPromise;
            } finally {
              galleryFetchPromise = null;
            }
        }
    } catch (error) {
      console.error("Supabase Load Error (Fallback to Local):", error);
    }
  }

  // 2. INDEXED DB
  return excludeDirectEditHistory(localImages);
};

export const getUserImagesFromStorage = async (userId: string, limit = 80): Promise<GeneratedImage[]> => {
    if (!supabase) return [];
    const sinceIso = new Date(Date.now() - GALLERY_HISTORY_LOOKBACK_MS).toISOString();
    
    try {
        const { data, error } = await supabase
            .from(TABLE_NAME)
            .select(GENERATED_IMAGE_ROW_SELECT)
            .eq('user_id', userId)
            .gte('created_at', sinceIso)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error || !data) return [];

        const missingCostIds = data
            .filter((row: any) => !Number.isFinite(Number(row.cost_vcoin)))
            .map((row: any) => row.id)
            .filter((value: any): value is string => typeof value === 'string' && value.length > 0);
        const chargeMap = await getGeneratedImageChargeMap(userId, missingCostIds);
        return data
            .map((row: any) => mapGeneratedImageRow(row, 'User', chargeMap.get(row.id)))
            .filter((image: GeneratedImage) => !isDirectImageEditQueueKind(image.queueKind));
    } catch (e) {
        console.error("User Images Fetch Error", e);
        return [];
    }
};



export const deleteImageFromStorage = async (id: string, _targetUserId?: string, _imageUrl?: string): Promise<void> => {
  galleryFetchCache = null;

  const authHeader = await getSessionAuthHeader();
  const response = await fetch('/api/storage-delete', {
    method: 'POST',
    headers: {
      ...authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ imageId: id }),
  });
  const payload = await response.json().catch(() => ({}));
  const isIgnorableLocalIdError = !UUID_LIKE_PATTERN.test(id) && (response.status === 400 || response.status === 404);
  if (!response.ok && response.status !== 404 && !isIgnorableLocalIdError) {
    throw new Error(payload?.error || 'Không thể xóa tác phẩm.');
  }

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

export const getGenerationCancellationPreview = async (jobId: string) => {
  const response = await fetch('/api/cancel-generation-job', {
    method: 'POST', headers: { ...(await getSessionAuthHeader()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'preview', jobId }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || 'Không thể kiểm tra điều kiện hủy job.');
  return payload as { cancellable: boolean; refundEligible: boolean; amount: number; state: 'queued' | 'processing' };
};

export const cancelGenerationJob = async (jobId: string) => {
  const response = await fetch('/api/cancel-generation-job', {
    method: 'POST', headers: { ...(await getSessionAuthHeader()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'cancel', jobId }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || 'Không thể hủy job.');
  window.dispatchEvent(new Event('balance_updated'));
  return payload as { refunded: boolean; refund_eligible: boolean; was_processing: boolean; providerCancelRequested: boolean };
};

export const cleanupR2Directly = async (): Promise<number> => {
    if (!r2Client) return 0;
    
    let deletedCount = 0;
    const now = Date.now();
    const EXPIRATION_MS = HISTORY_RETENTION_MS;

    try {
        // Get all public images from DB to protect them
        let publicImageKeys = new Set<string>();
        if (supabase) {
            const { data } = await supabase.from(TABLE_NAME).select('image_url').eq('is_public', true);
            if (data) {
                data.forEach((row: any) => {
                    if (row.image_url && R2_PUBLIC_URL && row.image_url.startsWith(R2_PUBLIC_URL)) {
                        const key = row.image_url.replace(`${R2_PUBLIC_URL}/`, '');
                        publicImageKeys.add(key);
                    }
                });
            }
        }

        let isTruncated = true;
        let continuationToken: string | undefined = undefined;

        while (isTruncated) {
            const listCommand = new ListObjectsV2Command({
                Bucket: R2_BUCKET_NAME,
                ContinuationToken: continuationToken,
            });

            const listResponse: any = await r2Client.send(listCommand);
            const objects = listResponse.Contents || [];

            const objectsToDelete = objects.filter((obj: any) => {
                if (!obj.Key || !obj.LastModified) return false;
                
                // Protect public images
                if (publicImageKeys.has(obj.Key)) return false;
                if (!isExpiredInputAsset(obj.Key)) return false;

                // Check expiration
                const age = now - obj.LastModified.getTime();
                return age > EXPIRATION_MS;
            }).map((obj: any) => ({ Key: obj.Key }));

            if (objectsToDelete.length > 0) {
                const chunkSize = 50;
                for (let i = 0; i < objectsToDelete.length; i += chunkSize) {
                    const chunk = objectsToDelete.slice(i, i + chunkSize);
                    try {
                        await r2Client.send(new DeleteObjectsCommand({
                            Bucket: R2_BUCKET_NAME,
                            Delete: { Objects: chunk }
                        }));
                        deletedCount += chunk.length;
                    } catch (e: any) {
                        console.error("R2 Batch Delete Error", e);
                        if (e.name === 'TypeError' && e.message === 'Failed to fetch') {
                            throw new Error("CORS_ERROR: Vui lòng cấu hình CORS cho R2 Bucket để cho phép lệnh DELETE.");
                        }
                    }
                }
            }

            isTruncated = listResponse.IsTruncated || false;
            continuationToken = listResponse.NextContinuationToken;
        }

        console.log(`[Cleanup] Directly deleted ${deletedCount} expired objects from R2.`);
        return deletedCount;
    } catch (e: any) {
        console.error("R2 Direct Cleanup Error", e);
        if (e.name === 'TypeError' && e.message === 'Failed to fetch') {
            throw new Error("CORS_ERROR: Vui lòng cấu hình CORS cho R2 Bucket để cho phép lệnh GET/DELETE.");
        }
        if (e.message && e.message.includes("CORS_ERROR")) throw e;
        return deletedCount;
    }
};

export const cleanupExpiredImages = async (isSystemWide: boolean = false): Promise<number> => {
    let images: GeneratedImage[] = [];
    if (isSystemWide) {
        images = await getAllImagesSystemWide();
    } else {
        images = await readLocalImages();
    }

    const now = Date.now();
    const EXPIRATION_MS = HISTORY_RETENTION_MS;
    
    // Filter Expired Images
    const expiredImages = images.filter(img => {
        return !img.isShared && (now - img.timestamp > EXPIRATION_MS);
    });

    if (expiredImages.length === 0) {
        console.log("[Cleanup] No expired images found.");
        return 0;
    }

    console.log(`[Cleanup] Found ${expiredImages.length} expired images. Starting BATCH deletion...`);

    // --- BATCH DELETE R2 ---
    if (r2Client) {
        try {
            // Prepare Keys
            const objectsToDelete = expiredImages
                .map(img => extractR2KeyFromUrl(img.url))
                .filter((key): key is string => !!key)
                .map((key) => ({ Key: key }));

            // Split into chunks of 50 (Safe size for Browser & CORS)
            const chunkSize = 50;
            for (let i = 0; i < objectsToDelete.length; i += chunkSize) {
                const chunk = objectsToDelete.slice(i, i + chunkSize);
                console.log(`[Cleanup] Deleting R2 Batch ${Math.floor(i/chunkSize) + 1} (${chunk.length} items)...`);
                
                try {
                    await r2Client.send(new DeleteObjectsCommand({
                        Bucket: R2_BUCKET_NAME,
                        Delete: { Objects: chunk }
                    }));
                } catch (batchErr: any) {
                    console.error(`[Cleanup] R2 Batch Error:`, batchErr);
                    if (batchErr.name === 'TypeError' && batchErr.message === 'Failed to fetch') {
                        console.error("🚨 LỖI CORS: Trình duyệt đã chặn yêu cầu xóa. Bạn CẦN cấu hình CORS trên R2 Bucket.");
                        throw new Error("CORS_ERROR: Vui lòng cấu hình CORS cho R2 Bucket để cho phép lệnh DELETE.");
                    }
                }
            }
            console.log("[Cleanup] R2 Batch Deletion Complete.");
        } catch (e: any) {
            console.error("[Cleanup] R2 Batch Delete Failed Global", e);
            if (e.message.includes("CORS_ERROR")) throw e; // Re-throw to notify UI
        }
    }

    // --- BATCH DELETE DB ---
    if (supabase) {
        try {
            const ids = expiredImages.map(img => img.id);
            // Delete in chunks of 50 for DB safety
            const chunkSize = 50;
            for (let i = 0; i < ids.length; i += chunkSize) {
                const chunk = ids.slice(i, i + chunkSize);
                const { error } = await supabase.from(TABLE_NAME).delete().in('id', chunk);
                if (error) {
                    console.error("[Cleanup] DB Batch Delete Error", error);
                }
            }
            console.log("[Cleanup] DB Batch Deletion Complete.");
        } catch (e) {
            console.error("[Cleanup] DB Delete Failed", e);
        }
    }

    // --- BATCH DELETE LOCAL (IndexedDB) ---
    try {
        const db = await openDB();
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        expiredImages.forEach(img => store.delete(img.id));
        console.log("[Cleanup] Local Batch Deletion Complete.");
    } catch (e) {
        console.warn("[Cleanup] Local Delete Failed", e);
    }

    return expiredImages.length;
};

export const getHistoryRetentionDays = () => HISTORY_RETENTION_DAYS;
