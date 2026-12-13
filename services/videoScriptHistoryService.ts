import type { GeneratedVideoScriptResult, VideoScriptScene } from '../app/components/VideoScriptStudioModal';

export interface SavedVideoScriptConfig {
  durationSeconds: number;
  sceneCount: number;
  sceneMode: 'animate_existing' | 'new_scene';
  voiceLanguage: string;
  style: string;
  theme: string;
  cameraAngles: string[];
  effects: string[];
  musicGenre: string;
  userNotes: string;
}

export interface SavedVideoScriptItem {
  id: string;
  createdAt: number;
  updatedAt: number;
  referenceThumbnails: string[];
  referenceKey: string;
  config: SavedVideoScriptConfig;
  script: GeneratedVideoScriptResult;
  editedScenes: VideoScriptScene[];
  editedPrompt: string;
  useCustomPrompt: boolean;
}

const STORAGE_PREFIX = 'audition_ai_video_scripts_v1';
const MAX_SAVED_SCRIPTS = 40;

const getStorageKey = (userId?: string | null) =>
  `${STORAGE_PREFIX}:${(userId || 'default').trim() || 'default'}`;

/**
 * Computes a stable lightweight fingerprint for a list of reference images
 * so scripts can be grouped/filtered by the uploaded reference image(s).
 */
export const buildReferenceImagesKey = (images: string[]): string => {
  if (!Array.isArray(images) || images.length === 0) return '';
  return images
    .slice(0, 4)
    .map((raw) => {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (s.startsWith('http://') || s.startsWith('https://')) {
        return s.split('?')[0];
      }
      // For data URLs, sample length + head + tail
      const head = s.slice(0, 64);
      const tail = s.slice(-64);
      return `data:${s.length}:${head}:${tail}`;
    })
    .filter(Boolean)
    .join('|');
};

/**
 * Compresses data: URLs to small thumbnails before persisting to localStorage.
 * HTTPS R2 URLs are kept directly (tiny string, zero storage bloat).
 */
export const prepareThumbnailsForStorage = async (images: string[]): Promise<string[]> => {
  if (typeof window === 'undefined') return [];
  const results = await Promise.all(
    images.slice(0, 4).map(
      (src) =>
        new Promise<string>((resolve) => {
          const clean = String(src || '').trim();
          if (!clean) return resolve('');
          if (clean.startsWith('https://') || clean.startsWith('http://')) {
            return resolve(clean);
          }
          const img = new Image();
          img.crossOrigin = 'anonymous';
          const timer = window.setTimeout(() => resolve(''), 3000);
          img.onload = () => {
            window.clearTimeout(timer);
            try {
              const w = img.naturalWidth || img.width;
              const h = img.naturalHeight || img.height;
              if (!w || !h) return resolve('');
              const maxDim = 220;
              const scale = Math.min(1, maxDim / Math.max(w, h));
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(w * scale));
              canvas.height = Math.max(1, Math.round(h * scale));
              const ctx = canvas.getContext('2d');
              if (!ctx) return resolve('');
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              const out = canvas.toDataURL('image/jpeg', 0.68);
              resolve(out.startsWith('data:image/') ? out : '');
            } catch {
              resolve('');
            }
          };
          img.onerror = () => {
            window.clearTimeout(timer);
            resolve('');
          };
          img.src = clean;
        }),
    ),
  );
  return results.filter(Boolean);
};

export const loadSavedVideoScripts = (userId?: string | null): SavedVideoScriptItem[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && item.script)
      .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
  } catch {
    return [];
  }
};

const persistSavedVideoScripts = (items: SavedVideoScriptItem[], userId?: string | null): SavedVideoScriptItem[] => {
  const trimmed = items.slice(0, MAX_SAVED_SCRIPTS);
  if (typeof window === 'undefined') return trimmed;
  const key = getStorageKey(userId);
  let candidate = trimmed;
  while (candidate.length > 0) {
    try {
      window.localStorage.setItem(key, JSON.stringify(candidate));
      return candidate;
    } catch {
      // QuotaExceededError: drop oldest item and retry
      candidate = candidate.slice(0, candidate.length - 1);
    }
  }
  try {
    window.localStorage.setItem(key, '[]');
  } catch {
    // ignore
  }
  return [];
};

export const upsertSavedVideoScript = (
  item: SavedVideoScriptItem,
  userId?: string | null,
): SavedVideoScriptItem[] => {
  const existing = loadSavedVideoScripts(userId);
  const next = [item, ...existing.filter((x) => x.id !== item.id)];
  return persistSavedVideoScripts(next, userId);
};

export const deleteSavedVideoScript = (id: string, userId?: string | null): SavedVideoScriptItem[] => {
  const existing = loadSavedVideoScripts(userId);
  const next = existing.filter((x) => x.id !== id);
  return persistSavedVideoScripts(next, userId);
};
