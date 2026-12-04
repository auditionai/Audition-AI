import { trackEvent } from './analyticsService';
import { getSupabaseAuthHeader } from './supabaseClient';

const dataUrlToBlob = (dataUrl: string) => {
  const [header, body] = dataUrl.split(',', 2);
  const mimeType = header.match(/:(.*?);/)?.[1] || 'application/octet-stream';
  const binary = atob(body || '');
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
};

const EXTENSION_MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

const inferMimeType = (blobType: string, filename: string): string => {
  if (blobType && blobType !== 'application/octet-stream') {
    return blobType;
  }
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return EXTENSION_MIME_MAP[ext] || 'application/octet-stream';
};

const isMobileDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
};

const downloadBlob = (blob: Blob, filename: string) => {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 1500);
};

const tryNativeMobileShareSave = async (blob: Blob, filename: string): Promise<'shared' | 'aborted' | 'unsupported'> => {
  if (!isMobileDevice() || typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof File === 'undefined') {
    return 'unsupported';
  }

  const mimeType = inferMimeType(blob.type, filename);
  if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) {
    return 'unsupported';
  }

  const file = new File([blob], filename, { type: mimeType });
  if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
    return 'unsupported';
  }

  try {
    await navigator.share({ files: [file], title: filename });
    return 'shared';
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      return 'aborted';
    }
    return 'unsupported';
  }
};

export const downloadAssetToBrowser = async (url: string, filename: string) => {
  if (!url) {
    throw new Error('Missing asset URL');
  }

  let blob: Blob;

  if (url.startsWith('data:')) {
    blob = dataUrlToBlob(url);
  } else if (url.startsWith('blob:')) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to read local blob: ${response.status}`);
    }
    blob = await response.blob();
  } else {
    const proxyUrl = `/api/download-proxy?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(filename)}`;
    const authHeader = await getSupabaseAuthHeader();
    const response = await fetch(proxyUrl, { headers: authHeader });
    if (!response.ok) {
      throw new Error(`Failed to download remote asset: ${response.status}`);
    }
    blob = await response.blob();
  }

  const mimeType = inferMimeType(blob.type, filename);
  const typedBlob = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType });

  const shareResult = await tryNativeMobileShareSave(typedBlob, filename);
  if (shareResult === 'aborted') {
    return;
  }
  if (shareResult === 'unsupported') {
    downloadBlob(typedBlob, filename);
  }

  trackEvent('asset_download', {
    source_type: url.startsWith('data:') ? 'data_url' : url.startsWith('blob:') ? 'blob_url' : 'remote',
    file_extension: filename.split('.').pop()?.toLowerCase() || 'unknown',
    delivery_mode: shareResult === 'shared' ? 'native_share' : 'browser_download',
  });
};
