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

export const DOWNLOAD_PROGRESS_EVENT = 'audition:download-progress';

export interface DownloadProgressEventDetail {
  id: string;
  filename: string;
  percent: number;
  status: 'downloading' | 'done' | 'error';
}

const emitDownloadProgress = (detail: DownloadProgressEventDetail) => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<DownloadProgressEventDetail>(DOWNLOAD_PROGRESS_EVENT, { detail }));
  } catch {
    // ignore event dispatch errors
  }
};

export type DownloadProgressCallback = (percent: number, loadedBytes?: number, totalBytes?: number) => void;

const readResponseBlobWithProgress = async (
  response: Response,
  onProgress?: DownloadProgressCallback,
): Promise<Blob> => {
  const contentType = response.headers.get('content-type') || 'application/octet-stream';
  const totalBytes = Number(response.headers.get('content-length') || 0);
  if (!response.body || typeof response.body.getReader !== 'function') {
    onProgress?.(50);
    const blob = await response.blob();
    onProgress?.(100, blob.size, blob.size);
    return blob;
  }

  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(new Uint8Array(value));
      loadedBytes += value.byteLength;
      if (totalBytes > 0) {
        const pct = Math.max(5, Math.min(99, Math.round((loadedBytes / totalBytes) * 100)));
        onProgress?.(pct, loadedBytes, totalBytes);
      } else {
        // Smooth asymptotic estimate when server omits Content-Length
        const estPct = Math.min(95, Math.max(10, Math.round((1 - Math.exp(-loadedBytes / (2.5 * 1024 * 1024))) * 95)));
        onProgress?.(estPct, loadedBytes, 0);
      }
    }
  }

  onProgress?.(100, loadedBytes, totalBytes || loadedBytes);
  return new Blob(chunks, { type: contentType });
};

export const downloadAssetToBrowser = async (
  url: string,
  filename: string,
  onProgress?: DownloadProgressCallback,
) => {
  if (!url) {
    throw new Error('Missing asset URL');
  }

  const transferId = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const report = (pct: number, loaded?: number, total?: number) => {
    onProgress?.(pct, loaded, total);
    emitDownloadProgress({
      id: transferId,
      filename,
      percent: pct,
      status: pct >= 100 ? 'done' : 'downloading',
    });
  };

  try {
    report(2);
    let blob: Blob;

    if (url.startsWith('data:')) {
      blob = dataUrlToBlob(url);
      report(100, blob.size, blob.size);
    } else if (url.startsWith('blob:')) {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to read local blob: ${response.status}`);
      }
      blob = await readResponseBlobWithProgress(response, report);
    } else {
      const proxyUrl = `/api/download-proxy?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(filename)}`;
      const authHeader = await getSupabaseAuthHeader();
      report(6);
      const response = await fetch(proxyUrl, { headers: authHeader });
      if (!response.ok) {
        throw new Error(`Failed to download remote asset: ${response.status}`);
      }
      blob = await readResponseBlobWithProgress(response, report);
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
  } catch (err) {
    emitDownloadProgress({
      id: transferId,
      filename,
      percent: 0,
      status: 'error',
    });
    throw err;
  }
};
