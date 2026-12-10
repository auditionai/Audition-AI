export interface LocalUploadHistoryItem {
  id: string;
  url: string;
  label?: string;
  createdAt: number;
}

const DB_NAME = 'audition_ai_local_uploads_v1';
const STORE_NAME = 'upload_history';
const DB_VERSION = 1;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_ITEMS = 80;
const FALLBACK_LS_KEY = 'audition_ai_local_uploads_fallback_v1';

export const LOCAL_UPLOAD_HISTORY_EVENT = 'audition:local-upload-history-updated';

const isExpired = (createdAt: number, now = Date.now()) =>
  !Number.isFinite(createdAt) || now - createdAt > RETENTION_MS;

const openDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

const readFallback = (): LocalUploadHistoryItem[] => {
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter((x: any) => x && typeof x.url === 'string' && x.url && !isExpired(Number(x.createdAt), now))
      .sort((a: LocalUploadHistoryItem, b: LocalUploadHistoryItem) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
};

const writeFallback = (items: LocalUploadHistoryItem[]) => {
  try {
    // Keep only http URLs or compact items in localStorage fallback to avoid 5MB quota errors
    const safe = items
      .filter((x) => x.url.startsWith('http') || x.url.length < 250_000)
      .slice(0, 30);
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(safe));
  } catch {
    // ignore quota errors
  }
};

const emitUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LOCAL_UPLOAD_HISTORY_EVENT));
  }
};

/**
 * Load all locally cached uploaded assets within the 7-day retention window,
 * automatically pruning any expired records (> 7 days) or overflow items.
 */
export async function getLocalUploadHistory(): Promise<LocalUploadHistoryItem[]> {
  const db = await openDb();
  const now = Date.now();

  if (!db) {
    return readFallback();
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getAllReq = store.getAll();

      getAllReq.onsuccess = () => {
        const all: LocalUploadHistoryItem[] = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        const valid: LocalUploadHistoryItem[] = [];
        const toDelete: string[] = [];

        for (const item of all) {
          if (!item || typeof item.url !== 'string' || !item.url || isExpired(Number(item.createdAt), now)) {
            if (item?.id) toDelete.push(item.id);
          } else {
            valid.push(item);
          }
        }

        valid.sort((a, b) => b.createdAt - a.createdAt);

        // Deduplicate by exact URL, keeping newest
        const seenUrls = new Set<string>();
        const deduped: LocalUploadHistoryItem[] = [];
        for (const item of valid) {
          if (seenUrls.has(item.url)) {
            toDelete.push(item.id);
            continue;
          }
          seenUrls.add(item.url);
          if (deduped.length < MAX_ITEMS) {
            deduped.push(item);
          } else {
            toDelete.push(item.id);
          }
        }

        for (const id of toDelete) {
          try {
            store.delete(id);
          } catch {
            // ignore
          }
        }

        resolve(deduped);
      };

      getAllReq.onerror = () => resolve(readFallback());
    } catch {
      resolve(readFallback());
    }
  });
}

/**
 * Save one or more uploaded images into browser IndexedDB immediately (before or after R2 upload).
 */
export async function saveLocalUploadHistoryItems(
  items: Array<{ id?: string; url: string; label?: string; createdAt?: number }>,
): Promise<void> {
  const clean = items
    .filter((it) => it && typeof it.url === 'string' && it.url.trim().length > 0)
    .map((it) => ({
      id: it.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: it.url.trim(),
      label: it.label || 'Ảnh đã tải lên',
      createdAt: Number.isFinite(it.createdAt) ? Number(it.createdAt) : Date.now(),
    }));

  if (clean.length === 0) return;

  const db = await openDb();
  if (!db) {
    const existing = readFallback();
    const map = new Map<string, LocalUploadHistoryItem>();
    for (const item of [...clean, ...existing]) {
      if (!map.has(item.url)) map.set(item.url, item);
    }
    writeFallback(Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt));
    emitUpdated();
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getAllReq = store.getAll();

      getAllReq.onsuccess = () => {
        const existing: LocalUploadHistoryItem[] = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        const existingByUrl = new Map<string, LocalUploadHistoryItem>();
        for (const ex of existing) {
          if (ex?.url) existingByUrl.set(ex.url, ex);
        }

        for (const item of clean) {
          const dup = existingByUrl.get(item.url);
          if (dup) {
            store.put({ ...dup, label: item.label || dup.label, createdAt: item.createdAt });
          } else {
            store.put(item);
          }
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  emitUpdated();
}

export async function removeLocalUploadHistoryItem(urlOrId: string): Promise<void> {
  if (!urlOrId) return;
  const db = await openDb();
  if (!db) {
    const remaining = readFallback().filter((x) => x.id !== urlOrId && x.url !== urlOrId);
    writeFallback(remaining);
    emitUpdated();
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const existing: LocalUploadHistoryItem[] = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        for (const ex of existing) {
          if (ex.id === urlOrId || ex.url === urlOrId) {
            store.delete(ex.id);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  emitUpdated();
}
