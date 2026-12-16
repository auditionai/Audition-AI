import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Handler } from '@netlify/functions';
import { randomUUID } from 'node:crypto';
import { getServiceRoleClient, requireAdminUser, requireAuthenticatedUser } from './_supabase';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Audition-Device-Key',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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
const R2_PUBLIC_URL = getEnv('R2_PUBLIC_URL', 'VITE_R2_PUBLIC_URL').replace(/\/+$/, '');
const R2_VIDEO_BUCKET_NAME = getEnv('R2_VIDEO_BUCKET_NAME');
const R2_VIDEO_PUBLIC_URL = getEnv('R2_VIDEO_PUBLIC_URL').replace(/\/+$/, '');
const R2_LADIPAGE_BUCKET_NAME = getEnv('R2_LADIPAGE_BUCKET_NAME') || 'audition-ai-ladipage';
const R2_LADIPAGE_PUBLIC_URL = getEnv('R2_LADIPAGE_PUBLIC_URL', 'VITE_R2_LADIPAGE_PUBLIC_URL').replace(/\/+$/, '');
const SUPABASE_STORAGE_BUCKET = 'images';

const isR2Configured = () =>
  Boolean(R2_ENDPOINT && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_NAME && R2_PUBLIC_URL);

const isVideoLibraryFolder = (folder: string) => /^(video-templates|video-results|video-guides)(?:\/|$)/.test(folder);
const isSeasonalAudioFolder = (folder: string) => /^seasonal-audio(?:\/|$)/.test(folder);
const isLadipageFolder = (folder: string) => /^landing-media(?:\/|$)/.test(folder);

let supabaseBucketReadyPromise: Promise<void> | null = null;

const ensureSupabaseStorageBucket = () => {
  if (supabaseBucketReadyPromise) return supabaseBucketReadyPromise;

  supabaseBucketReadyPromise = (async () => {
    const admin = getServiceRoleClient();
    const { data: existingBucket, error: lookupError } = await admin.storage.getBucket(SUPABASE_STORAGE_BUCKET);

    if (existingBucket) {
      if (existingBucket.public !== true) {
        const { error: updateError } = await admin.storage.updateBucket(SUPABASE_STORAGE_BUCKET, {
          public: true,
        });
        if (updateError) throw updateError;
      }
      return;
    }

    const { error: createError } = await admin.storage.createBucket(SUPABASE_STORAGE_BUCKET, {
      public: true,
    });
    const createMessage = String(createError?.message || '');
    if (createError && !/already exists|duplicate/i.test(createMessage)) {
      throw createError;
    }

    if (lookupError) {
      console.warn('[storage-upload-url] Supabase bucket was missing and has been recreated:', lookupError.message);
    }
  })().catch((error) => {
    supabaseBucketReadyPromise = null;
    throw error;
  });

  return supabaseBucketReadyPromise;
};

const getR2Client = () => {
  if (!isR2Configured()) {
    throw new Error('R2StorageNotConfigured');
  }

  return new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  });
};

const cleanSegment = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[^\w./-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[/.-]+|[/.-]+$/g, '')
    .slice(0, 180);

const extensionForMime = (contentType: string) => {
  const normalized = contentType.split(';', 1)[0].trim().toLowerCase();
  const known: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
    'video/webm': 'webm',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/ogg': 'ogg',
    'audio/webm': 'webm',
  };
  return known[normalized] || 'bin';
};

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  try {
    const { user } = await requireAuthenticatedUser(event, { checkAccountStatus: true });

    if (event.httpMethod === 'GET') {
      if (!isR2Configured()) {
        await ensureSupabaseStorageBucket();
      }
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ ready: true, provider: isR2Configured() ? 'r2' : 'supabase' }),
      };
    }

    if (event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        headers,
        body: JSON.stringify({ error: 'Method Not Allowed' }),
      };
    }

    const body = JSON.parse(event.body || '{}') as { folder?: string; contentType?: string };
    const contentType = String(body.contentType || '').trim().toLowerCase();
    if (!/^(image|video|audio)\/[a-z0-9.+-]+$/i.test(contentType)) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Loại tệp không được hỗ trợ.' }),
      };
    }

    const requestedFolder = cleanSegment(String(body.folder || 'inputs')) || 'inputs';
    const usesVideoLibrary = isVideoLibraryFolder(requestedFolder);
    const usesSeasonalAudio = isSeasonalAudioFolder(requestedFolder);
    const usesPermanentVideoBucket = usesVideoLibrary || usesSeasonalAudio;
    const usesLadipage = isLadipageFolder(requestedFolder);
    if (usesVideoLibrary) {
      await requireAdminUser(event);
      if (!contentType.startsWith('video/')) {
        throw new Error('Video template/result storage only accepts video files.');
      }
      if (!R2_VIDEO_BUCKET_NAME || !R2_VIDEO_PUBLIC_URL) {
        throw new Error('R2 video storage is not configured on the server.');
      }
    }
    if (usesSeasonalAudio) {
      await requireAdminUser(event);
      if (!contentType.startsWith('audio/')) {
        throw new Error('Seasonal audio storage only accepts audio files.');
      }
      if (!R2_VIDEO_BUCKET_NAME || !R2_VIDEO_PUBLIC_URL) {
        throw new Error('R2 video/audio permanent bucket is not configured on the server.');
      }
    }
    if (usesLadipage) {
      await requireAdminUser(event);
      if (!R2_LADIPAGE_BUCKET_NAME || !R2_LADIPAGE_PUBLIC_URL) {
        throw new Error('Chưa cấu hình R2_LADIPAGE_PUBLIC_URL cho bucket audition-ai-ladipage.');
      }
    }
    // Keep videos in a dedicated top-level namespace so retention jobs can
    // never remove them together with temporary image inputs.
    const storageFolder = contentType.startsWith('video/')
      ? (requestedFolder === 'videos' || requestedFolder.startsWith('videos/') ? requestedFolder : `videos/${requestedFolder}`)
      : requestedFolder;
    const key = usesPermanentVideoBucket
      ? `${requestedFolder}/${Date.now()}-${randomUUID()}.${extensionForMime(contentType)}`
      : usesLadipage
      ? `${contentType.startsWith('video/') ? 'videos' : 'images'}/${Date.now()}-${randomUUID()}.${extensionForMime(contentType)}`
      : `users/${user.id}/${storageFolder}/${Date.now()}-${randomUUID()}.${extensionForMime(contentType)}`;

    if (!isR2Configured()) {
      await ensureSupabaseStorageBucket();
      const admin = getServiceRoleClient();
      const bucket = admin.storage.from(SUPABASE_STORAGE_BUCKET);
      const { data, error } = await bucket.createSignedUploadUrl(key, { upsert: false });
      if (error || !data?.signedUrl || !data?.token) {
        throw error || new Error('Không thể tạo URL tải lên dự phòng.');
      }
      const { data: publicData } = bucket.getPublicUrl(key);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          provider: 'supabase',
          path: data.path || key,
          token: data.token,
          publicUrl: publicData.publicUrl,
          expiresIn: 7200,
        }),
      };
    }

    const r2 = getR2Client();
    const bucketName = usesLadipage
      ? R2_LADIPAGE_BUCKET_NAME
      : usesPermanentVideoBucket
      ? R2_VIDEO_BUCKET_NAME
      : R2_BUCKET_NAME;
    const publicUrl = usesLadipage
      ? R2_LADIPAGE_PUBLIC_URL
      : usesPermanentVideoBucket
      ? R2_VIDEO_PUBLIC_URL
      : R2_PUBLIC_URL;
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      ContentType: contentType,
    });
    const uploadUrl = await getSignedUrl(r2, command, { expiresIn: 300 });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        provider: 'r2',
        uploadUrl,
        publicUrl: `${publicUrl}/${key}`,
        expiresIn: 300,
      }),
    };
  } catch (error: any) {
    const message = String(error?.message || 'Internal Server Error');
    const statusCode =
      message === 'Unauthorized' ? 401 :
      message === 'AccountLocked' || message === 'Forbidden' ? 403 :
      500;
    console.error('[storage-upload-url] failed:', message);
    return {
      statusCode,
      headers,
      body: JSON.stringify({
        error: message,
      }),
    };
  }
};
