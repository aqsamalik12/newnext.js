/**
 * Mughal Steel - Local-First Content Persistence
 * -------------------------------------------------------------
 * Admin-managed content is saved to browser storage immediately and is treated
 * as the source of truth for that browser. Remote API data is only used to
 * populate a collection that has never been saved locally. This prevents the
 * server's older/seed rows from silently reverting admin edits and deletes.
 *
 * Every collection is also mirrored into IndexedDB. localStorage has a small
 * quota (uploads are stored as base64 data URLs), while IndexedDB can hold all
 * product photography without failing. The IDB copy is used when localStorage
 * is missing or was rejected because it was full.
 */

const META_KEY = 'mfg_content_meta_v2';
const IDB_SNAPSHOT_PREFIX = 'mfg_idb_snapshot_';
const CONTENT_DB_NAME = 'MughalSteelContentDB';
const CONTENT_DB_VERSION = 1;
const CONTENT_STORE = 'collections';
/**
 * Keep localStorage lean (<180 KB per key) so large base64-rich sections
 * (e.g. `services`, `pricing_cms_config`) never trigger QuotaExceededError
 * and never break Supabase Auth / session tokens stored in localStorage.
 * Oversized sections live exclusively in IndexedDB (`MughalSteelContentDB`).
 */
const MAX_LOCALSTORAGE_CHARS = 1_100_000;

/** Evict any oversized legacy `mfg_*` localStorage keys so quota stays healthy. */
export function pruneOversizedLocalStorage(): void {
  if (!storageAvailable()) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('mfg_')) continue;
      const val = localStorage.getItem(k);
      if (val && val.length > MAX_LOCALSTORAGE_CHARS) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

export interface CollectionMeta {
  /** Last time the collection was changed from the admin panel. */
  updatedAt: number;
  /** True while local changes have not been confirmed by the backend. */
  dirty: boolean;
  /** Last successful backend confirmation. */
  syncedAt?: number;
}

export interface ContentSnapshot<T = any> {
  items: T;
  savedAt: number;
}

type MetaMap = Record<string, CollectionMeta>;

const storageAvailable = (): boolean => {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
};

const readMeta = (): MetaMap => {
  if (!storageAvailable()) return {};
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MetaMap) : {};
  } catch {
    return {};
  }
};

const writeMeta = (meta: MetaMap): void => {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    /* storage full / private mode - state still lives in memory */
  }
};

const localKey = (key: string): string => `mfg_${key}`;

/** Read the persistence metadata for a collection. */
export function getCollectionMeta(key: string): CollectionMeta | null {
  return readMeta()[key] || null;
}

/** Record that the admin changed a collection (before API confirmation). */
export function markLocalChange(key: string, at: number = Date.now()): void {
  const meta = readMeta();
  meta[key] = { ...(meta[key] || { updatedAt: at, dirty: true }), dirty: true, updatedAt: at };
  writeMeta(meta);
}

/** Record that the backend accepted the latest local change. */
export function markLocalSynced(key: string): void {
  const meta = readMeta();
  const now = Date.now();
  meta[key] = { ...(meta[key] || { updatedAt: now }), dirty: false, syncedAt: now };
  writeMeta(meta);
}

/** True when the collection holds local changes that the backend does not have. */
export function isLocalDirty(key: string): boolean {
  return !!readMeta()[key]?.dirty;
}

/** True when this browser already has a saved snapshot for a localStorage collection. */
export function hasLocalSnapshot(key: string): boolean {
  if (!storageAvailable()) return false;
  try {
    return localStorage.getItem(localKey(key)) !== null;
  } catch {
    return false;
  }
}

/** Read an array collection; a saved empty array is respected (does not fall back to seed). */
export function readLocalCollection<T>(key: string, fallback: T[]): T[] {
  if (!storageAvailable()) return fallback;
  try {
    const raw = localStorage.getItem(localKey(key));
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    /* corrupted entry - use fallback */
  }
  return fallback;
}

/** Write an array collection without marking it as an admin change. */
export function writeLocalCollection<T>(key: string, items: T[]): void {
  if (!storageAvailable()) return;
  try {
    const serialized = JSON.stringify(items);
    if (serialized.length > MAX_LOCALSTORAGE_CHARS) {
      // Too big for localStorage: remove any stale small copy and rely on IndexedDB.
      localStorage.removeItem(localKey(key));
      return;
    }
    localStorage.setItem(localKey(key), serialized);
  } catch (err) {
    try {
      localStorage.removeItem(localKey(key));
    } catch {}
    console.warn(`Unable to persist local collection [${key}] in localStorage:`, err);
  }
}

/** Write a JSON object without marking it as an admin change. */
export function writeLocalObject<T>(key: string, value: T): void {
  if (!storageAvailable()) return;
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length > MAX_LOCALSTORAGE_CHARS) {
      localStorage.removeItem(localKey(key));
      return;
    }
    localStorage.setItem(localKey(key), serialized);
  } catch (err) {
    try {
      localStorage.removeItem(localKey(key));
    } catch {}
    console.warn(`Unable to persist local object [${key}] in localStorage:`, err);
  }
}

/** Persist an admin change (write + dirty marker + awaitable IndexedDB mirror). */
export function saveLocalCollection<T>(key: string, items: T[]): Promise<void> {
  const now = Date.now();
  writeLocalCollection(key, items);
  markLocalChange(key, now);
  return writeContentSnapshot(key, items, now);
}

/** Read a JSON object/settings blob. */
export function readLocalObject<T>(key: string, fallback: T): T {
  if (!storageAvailable()) return fallback;
  try {
    const raw = localStorage.getItem(localKey(key));
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as T;
    }
  } catch {
    /* corrupted entry - use fallback */
  }
  return fallback;
}

/** Persist a settings object as an admin change (write + dirty marker + awaitable IndexedDB mirror). */
export function saveLocalObject<T>(key: string, value: T): Promise<void> {
  const now = Date.now();
  writeLocalObject(key, value);
  markLocalChange(key, now);
  return writeContentSnapshot(key, value, now);
}

/** IndexedDB stores (products/blogs/testimonials) use these markers instead of a localStorage copy. */
export function hasIdbSnapshot(key: string): boolean {
  if (!storageAvailable()) return false;
  try {
    return localStorage.getItem(IDB_SNAPSHOT_PREFIX + key) === '1';
  } catch {
    return false;
  }
}

export function markIdbSnapshot(key: string): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(IDB_SNAPSHOT_PREFIX + key, '1');
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* IndexedDB content mirror                                            */
/* ------------------------------------------------------------------ */

let contentDbPromise: Promise<IDBDatabase | null> | null = null;

const openContentDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  if (contentDbPromise) return contentDbPromise;

  contentDbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(CONTENT_DB_NAME, CONTENT_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = (request as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(CONTENT_STORE)) {
          db.createObjectStore(CONTENT_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn('IndexedDB content mirror unavailable:', request.error);
        resolve(null);
      };
      request.onblocked = () => {
        console.warn('IndexedDB content mirror upgrade blocked by another tab.');
        resolve(null);
      };
    } catch (err) {
      console.warn('IndexedDB content mirror could not open:', err);
      resolve(null);
    }
  });

  return contentDbPromise;
};

/** Read a mirrored snapshot (falls back silently when IndexedDB is unavailable). */
export async function readContentSnapshot<T>(key: string): Promise<ContentSnapshot<T> | null> {
  const db = await openContentDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CONTENT_STORE, 'readonly');
      const req = tx.objectStore(CONTENT_STORE).get(key);
      req.onsuccess = () => {
        const row = req.result as { key: string; items: T; savedAt: number } | undefined;
        resolve(row ? { items: row.items, savedAt: row.savedAt } : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Read several mirrored snapshots at once. */
export async function readContentSnapshots(keys: string[]): Promise<Record<string, ContentSnapshot>> {
  const db = await openContentDb();
  if (!db) return {};
  return new Promise((resolve) => {
    const result: Record<string, ContentSnapshot> = {};
    try {
      const tx = db.transaction(CONTENT_STORE, 'readonly');
      const store = tx.objectStore(CONTENT_STORE);
      let remaining = keys.length;
      if (remaining === 0) {
        resolve(result);
        return;
      }
      for (const key of keys) {
        const req = store.get(key);
        req.onsuccess = () => {
          const row = req.result as { key: string; items: any; savedAt: number } | undefined;
          if (row) result[key] = { items: row.items, savedAt: row.savedAt };
          remaining -= 1;
          if (remaining === 0) resolve(result);
        };
        req.onerror = () => {
          remaining -= 1;
          if (remaining === 0) resolve(result);
        };
      }
    } catch {
      resolve(result);
    }
  });
}

/** Save a mirrored snapshot (fire-and-forget from the synchronous save helpers). */
export async function writeContentSnapshot<T>(key: string, items: T, savedAt: number = Date.now()): Promise<void> {
  const db = await openContentDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CONTENT_STORE, 'readwrite');
      tx.objectStore(CONTENT_STORE).put({ key, items, savedAt });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    /* quota / private mode - localStorage copy remains */
  }
}

/**
 * Returns true when the browser has never saved this collection locally.
 * Only in that situation may fresh data from the backend be adopted.
 */
export function canAdoptFromBackend(key: string, isIndexedDb = false): boolean {
  if (isLocalDirty(key)) return false;
  return isIndexedDb ? !hasIdbSnapshot(key) : !hasLocalSnapshot(key);
}
