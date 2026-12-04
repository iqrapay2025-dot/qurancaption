import type { Chapter, ApiVerse } from "@/lib/quran/server";
import type { MushafPageData } from "@/lib/mushaf/types";
import { getSurahMeta, SURAHS_META } from "@/lib/mushaf/data";
import { LEGACY_RECITER_MAP, mapLegacyReciterId, mp3QuranToReaderReciterIds } from "@/lib/listen/mp3quran";

export const DB_NAME = "ayah_studio_offline_v1";
export const DB_VERSION = 5;

export const STORES = {
  CONTENT: "surah_content",
  AUDIO: "surah_audio",
  MUSHAF: "mushaf_pages",
  FULL_AUDIO: "listen_audio",
  ADHKAR: "adhkar_content",
  ADHKAR_AUDIO: "adhkar_audio",
} as const;

export const OFFLINE_STORAGE_EVENT = "offline-storage-changed";

export interface OfflineSurahContent {
  surah: number;
  chapter: Chapter;
  verses: ApiVerse[];
  downloadedAt: number;
  sizeBytes: number;
}

export interface OfflineVerseAudioRecord {
  verseKey: string;
  blob: Blob;
  mimeType: string;
}

export interface OfflineSurahAudio {
  id: string; // `${surah}_${reciterId}`
  surah: number;
  reciterId: number;
  reciterName: string;
  files: OfflineVerseAudioRecord[];
  fullAudioBlob?: Blob;
  downloadedAt: number;
  totalBytes: number;
}

export interface OfflineMushafPage {
  page_number: number;
  data: MushafPageData;
  downloadedAt: number;
  sizeBytes: number;
}

export interface OfflineFullAudio {
  id: string; // `${surah}_${reciterId}`
  surah: number;
  reciterId: number;
  reciterName: string;
  blob: Blob;
  mimeType: string;
  downloadedAt: number;
  sizeBytes: number;
}

export interface OfflineAdhkarAudioRecord {
  url: string; // audioUrl (e.g. "/audio/opendua/OD-001.mp3")
  category: string;
  categories?: string[];
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  downloadedAt: number;
}

export interface OfflineReciterDownloadInfo {
  reciterId: number;
  reciterName: string;
  totalBytes: number;
  hasVerseAudio: boolean;
  hasFullAudio: boolean;
}

export interface OfflineDownloadSummary {
  surah: number;
  surahName: string;
  surahNameArabic: string;
  versesCount: number;
  hasText: boolean;
  hasAudio: boolean;
  hasMushaf?: boolean;
  mushafPages?: number[];
  reciterId?: number;
  reciterName?: string;
  reciters?: OfflineReciterDownloadInfo[];
  totalBytes: number;
  downloadedAt: number;
}

export interface OfflineAdhkarCategorySummary {
  category: string;
  textItemsCount: number;
  audioCount: number;
  audioBytes: number;
  downloadedAt: number;
}

export interface StorageUsageSummary {
  totalBytes: number;
  textBytes: number;
  audioBytes: number;
  mushafBytes: number;
  adhkarTextBytes: number;
  adhkarBytes: number;
  surahsCount: number;
  mushafPagesCount: number;
  adhkarCategoriesCount: number;
  availableBytes?: number;
}

export interface OfflineOverview {
  downloads: OfflineDownloadSummary[];
  mushafPages: number[];
  adhkarCategories: OfflineAdhkarCategorySummary[];
  storageSummary: StorageUsageSummary;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let persistentRequested = false;

/**
 * Emit a browser event whenever offline IndexedDB data changes so UI components stay synced.
 */
export function notifyOfflineStorageChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_STORAGE_EVENT));
  } catch {}
}

/**
 * Subscribe to offline storage changes (saves, deletes, clears).
 */
export function subscribeOfflineStorage(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(OFFLINE_STORAGE_EVENT, handler);
  return () => window.removeEventListener(OFFLINE_STORAGE_EVENT, handler);
}

/**
 * Request persistent browser storage once so OS/browser eviction won't wipe offline downloads.
 */
function requestPersistentStorage(): void {
  if (persistentRequested || typeof navigator === "undefined") return;
  persistentRequested = true;
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {}
}

/**
 * Checks and requests persistent browser storage so downloaded Surahs, audio,
 * Mushaf pages, and Adhkar remain stored indefinitely until the user deletes them.
 */
export async function ensurePersistentStorage(): Promise<{
  persisted: boolean;
  supported: boolean;
}> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return { persisted: false, supported: false };
  }
  try {
    if (typeof navigator.storage.persisted === "function") {
      const already = await navigator.storage.persisted();
      if (already) {
        persistentRequested = true;
        return { persisted: true, supported: true };
      }
    }
    const granted = await navigator.storage.persist();
    persistentRequested = true;
    return { persisted: Boolean(granted), supported: true };
  } catch {
    return { persisted: false, supported: true };
  }
}

/**
 * Return all bidirectional alias reciter IDs for a given reciter ID
 * (e.g. 1 <-> 123, 2 <-> 54, 3/4 <-> 51).
 */
export function getReciterAliasIds(reciterId: number): number[] {
  if (!Number.isFinite(reciterId) || reciterId <= 0) return [];
  const ids = new Set<number>([reciterId]);
  const forward = mapLegacyReciterId(reciterId);
  if (forward > 0) ids.add(forward);

  for (const [legacyStr, mappedId] of Object.entries(LEGACY_RECITER_MAP)) {
    const legacyId = Number(legacyStr);
    if (mappedId === reciterId || mappedId === forward || legacyId === reciterId) {
      ids.add(legacyId);
      ids.add(mappedId);
    }
  }
  return Array.from(ids);
}

function getRecordCategories(rec: Pick<OfflineAdhkarAudioRecord, "category" | "categories">): string[] {
  if (Array.isArray(rec.categories) && rec.categories.length > 0) {
    return Array.from(new Set(rec.categories.filter(Boolean)));
  }
  return rec.category ? [rec.category] : [];
}

/**
 * Open or upgrade the offline IndexedDB database using a shared singleton connection.
 */
export function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.reject(new Error("IndexedDB is not supported in this environment"));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORES.CONTENT)) {
        db.createObjectStore(STORES.CONTENT, { keyPath: "surah" });
      }
      if (!db.objectStoreNames.contains(STORES.AUDIO)) {
        db.createObjectStore(STORES.AUDIO, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.MUSHAF)) {
        db.createObjectStore(STORES.MUSHAF, { keyPath: "page_number" });
      }
      if (!db.objectStoreNames.contains(STORES.FULL_AUDIO)) {
        db.createObjectStore(STORES.FULL_AUDIO, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.ADHKAR)) {
        db.createObjectStore(STORES.ADHKAR, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.ADHKAR_AUDIO)) {
        const store = db.createObjectStore(STORES.ADHKAR_AUDIO, { keyPath: "url" });
        store.createIndex("by_category", "category", { unique: false });
      }
    };

    request.onblocked = () => {
      console.warn("IndexedDB upgrade blocked: another tab has an older version open.");
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {}
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Failed to open offline database"));
    };
  });

  return dbPromise;
}

/**
 * Safely read all records from an IndexedDB store without crashing if the store is missing.
 * Prevents transaction deadlocks, handles aborts, and includes a timeout safety guard.
 */
export async function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  if (!db || !db.objectStoreNames || !db.objectStoreNames.contains(storeName)) {
    return [];
  }
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (result: T[]) => {
      if (!resolved) {
        resolved = true;
        resolve(result);
      }
    };

    // 15s safety timeout for large audio blobs on mobile WebKit / low-memory tabs
    const timer = setTimeout(() => finish([]), 15000);

    try {
      const tx = db.transaction(storeName, "readonly");
      tx.onabort = () => {
        clearTimeout(timer);
        finish([]);
      };
      tx.onerror = () => {
        clearTimeout(timer);
        finish([]);
      };

      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => {
        clearTimeout(timer);
        finish(req.result || []);
      };
      req.onerror = () => {
        clearTimeout(timer);
        finish([]);
      };
    } catch {
      clearTimeout(timer);
      finish([]);
    }
  });
}

/**
 * Stream metadata from an IndexedDB store using a cursor so multi-MB audio/text
 * blobs are never materialized all at once during listings or storage summaries.
 */
async function getAllMetadataFromStore<TRecord, TMeta>(
  db: IDBDatabase,
  storeName: string,
  project: (record: TRecord) => TMeta
): Promise<TMeta[]> {
  if (!db || !db.objectStoreNames || !db.objectStoreNames.contains(storeName)) {
    return [];
  }
  return new Promise((resolve) => {
    let resolved = false;
    const results: TMeta[] = [];
    const finish = (out: TMeta[]) => {
      if (!resolved) {
        resolved = true;
        resolve(out);
      }
    };

    const timer = setTimeout(() => finish(results), 15000);
    try {
      const tx = db.transaction(storeName, "readonly");
      tx.onabort = () => {
        clearTimeout(timer);
        finish(results);
      };
      tx.onerror = () => {
        clearTimeout(timer);
        finish(results);
      };

      const req = tx.objectStore(storeName).openCursor();
      req.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (!cursor) {
          clearTimeout(timer);
          finish(results);
          return;
        }
        try {
          results.push(project(cursor.value as TRecord));
        } catch {}
        cursor.continue();
      };
      req.onerror = () => {
        clearTimeout(timer);
        finish(results);
      };
    } catch {
      clearTimeout(timer);
      finish(results);
    }
  });
}

async function getAllKeysFromStore(db: IDBDatabase, storeName: string): Promise<IDBValidKey[]> {
  if (!db || !db.objectStoreNames || !db.objectStoreNames.contains(storeName)) {
    return [];
  }
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (keys: IDBValidKey[]) => {
      if (!resolved) {
        resolved = true;
        resolve(keys);
      }
    };

    const timer = setTimeout(() => finish([]), 10000);
    try {
      const tx = db.transaction(storeName, "readonly");
      tx.onabort = () => {
        clearTimeout(timer);
        finish([]);
      };
      tx.onerror = () => {
        clearTimeout(timer);
        finish([]);
      };
      const req = tx.objectStore(storeName).getAllKeys();
      req.onsuccess = () => {
        clearTimeout(timer);
        finish(req.result || []);
      };
      req.onerror = () => {
        clearTimeout(timer);
        finish([]);
      };
    } catch {
      clearTimeout(timer);
      finish([]);
    }
  });
}

/**
 * Format raw byte size into human readable string (e.g. 1.2 MB).
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const unit = units[Math.min(i, units.length - 1)];
  const rawValue = bytes / Math.pow(1024, i);
  const rounded = Math.round(rawValue * 10) / 10;
  return `${rounded} ${unit}`;
}

/**
 * Estimate size of JSON content.
 */
export function estimateJsonSize(obj: unknown): number {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return 1024;
  }
}

/**
 * Save Surah content (chapter metadata + verses) for offline reading.
 */
export async function saveOfflineSurahContent(
  surah: number,
  chapter: Chapter,
  verses: ApiVerse[]
): Promise<void> {
  requestPersistentStorage();
  const db = await openOfflineDb();
  const sizeBytes = estimateJsonSize({ chapter, verses });
  const record: OfflineSurahContent = {
    surah,
    chapter,
    verses,
    downloadedAt: Date.now(),
    sizeBytes,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.CONTENT, "readwrite");
    const store = tx.objectStore(STORES.CONTENT);
    store.put(record);
    tx.oncomplete = () => {
      notifyOfflineStorageChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Failed to save surah content"));
    tx.onabort = () => reject(tx.error || new Error("Save surah content aborted"));
  });
}

/**
 * Get offline Surah content if downloaded.
 */
export async function getOfflineSurahContent(
  surah: number
): Promise<{ chapter: Chapter; verses: ApiVerse[]; sizeBytes?: number } | null> {
  try {
    const db = await openOfflineDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.CONTENT, "readonly");
      const store = tx.objectStore(STORES.CONTENT);
      const req = store.get(surah);
      req.onsuccess = () => {
        const result = req.result as OfflineSurahContent | undefined;
        if (result && Array.isArray(result.verses) && result.chapter) {
          resolve({ chapter: result.chapter, verses: result.verses, sizeBytes: result.sizeBytes || 0 });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Save Surah audio files (verse-by-verse and optional full audio) for a reciter.
 */
export async function saveOfflineSurahAudio(
  surah: number,
  reciterId: number,
  reciterName: string,
  files: OfflineVerseAudioRecord[],
  fullAudioBlob?: Blob
): Promise<void> {
  requestPersistentStorage();
  const db = await openOfflineDb();
  let totalBytes = files.reduce((acc, f) => acc + (f.blob ? f.blob.size : 0), 0);
  if (fullAudioBlob) {
    totalBytes += fullAudioBlob.size;
  }

  const record: OfflineSurahAudio = {
    id: `${surah}_${reciterId}`,
    surah,
    reciterId,
    reciterName,
    files,
    fullAudioBlob,
    downloadedAt: Date.now(),
    totalBytes,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.AUDIO, "readwrite");
    const store = tx.objectStore(STORES.AUDIO);
    store.put(record);
    tx.oncomplete = () => {
      notifyOfflineStorageChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Failed to save surah audio"));
    tx.onabort = () => reject(tx.error || new Error("Save surah audio aborted"));
  });
}

function buildSurahAudioCandidateKeys(surah: number, reciterId?: number): string[] {
  if (!reciterId || reciterId <= 0) return [];
  return getReciterAliasIds(reciterId).map((id) => `${surah}_${id}`);
}

function buildExactReaderAudioKeys(surah: number, readerReciterId?: number): string[] {
  if (!readerReciterId || readerReciterId <= 0) return [];
  return [`${surah}_${readerReciterId}`];
}

function buildFullAudioCandidateKeys(surah: number, reciterId?: number): string[] {
  if (!reciterId || reciterId <= 0) return [];
  return [`${surah}_${reciterId}`];
}

function buildReaderAudioKeysForListenReciter(surah: number, mp3QuranReciterId?: number): string[] {
  if (!mp3QuranReciterId || mp3QuranReciterId <= 0) return [];
  return mp3QuranToReaderReciterIds(mp3QuranReciterId).map((id) => `${surah}_${id}`);
}

export function matchesListenOfflineAudio(
  keys: { fullAudioKeys: Set<string>; verseAudioKeys: Set<string> },
  surah: number,
  mp3QuranReciterId?: number
): boolean {
  if (mp3QuranReciterId && mp3QuranReciterId > 0) {
    for (const key of buildFullAudioCandidateKeys(surah, mp3QuranReciterId)) {
      if (keys.fullAudioKeys.has(key)) return true;
    }
    for (const key of buildReaderAudioKeysForListenReciter(surah, mp3QuranReciterId)) {
      if (keys.verseAudioKeys.has(key)) return true;
    }
    return false;
  }
  const prefix = `${surah}_`;
  for (const k of keys.fullAudioKeys) {
    if (k.startsWith(prefix)) return true;
  }
  for (const k of keys.verseAudioKeys) {
    if (k.startsWith(prefix)) return true;
  }
  return false;
}

export interface OfflineAudioLookupOptions {
  allowAnyReciterFallback?: boolean;
}

/**
 * Retrieve offline Surah audio with usable blob URLs.
 */
export async function getOfflineSurahAudio(
  surah: number,
  reciterId?: number,
  options?: OfflineAudioLookupOptions
): Promise<{
  files: Array<{ verseKey: string; audioUrl: string }>;
  fullAudioUrl?: string;
  totalBytes: number;
  reciterId?: number;
  reciterName?: string;
} | null> {
  try {
    const db = await openOfflineDb();
    const allowFallback = reciterId == null || options?.allowAnyReciterFallback === true;

    return new Promise((resolve) => {
      const tx = db.transaction(STORES.AUDIO, "readonly");
      const store = tx.objectStore(STORES.AUDIO);
      const candidateKeys = buildExactReaderAudioKeys(surah, reciterId);

      const mapAudioRecord = (result: OfflineSurahAudio) => {
        const mappedFiles = (result.files || []).map((f) => {
          const safeBlob = f.blob && f.blob.type && f.blob.type.startsWith("audio/")
            ? f.blob
            : new Blob([f.blob], { type: "audio/mpeg" });
          return {
            verseKey: f.verseKey,
            audioUrl: URL.createObjectURL(safeBlob),
          };
        });

        let fullAudioUrl: string | undefined;
        if (result.fullAudioBlob) {
          const safeBlob = result.fullAudioBlob.type && result.fullAudioBlob.type.startsWith("audio/")
            ? result.fullAudioBlob
            : new Blob([result.fullAudioBlob], { type: "audio/mpeg" });
          fullAudioUrl = URL.createObjectURL(safeBlob);
        }

        return {
          files: mappedFiles,
          fullAudioUrl,
          totalBytes: result.totalBytes || 0,
          reciterId: result.reciterId,
          reciterName: result.reciterName,
        };
      };

      const tryNextKey = (index: number) => {
        if (index < candidateKeys.length) {
          const req = store.get(candidateKeys[index]);
          req.onsuccess = () => {
            const result = req.result as OfflineSurahAudio | undefined;
            if (result && ((Array.isArray(result.files) && result.files.length > 0) || result.fullAudioBlob)) {
              resolve(mapAudioRecord(result));
            } else {
              tryNextKey(index + 1);
            }
          };
          req.onerror = () => tryNextKey(index + 1);
        } else if (allowFallback) {
          const allReq = store.getAll();
          allReq.onsuccess = () => {
            const all = allReq.result as OfflineSurahAudio[] | undefined;
            const match = all?.find(
              (item) => item.surah === surah && ((item.files?.length ?? 0) > 0 || Boolean(item.fullAudioBlob))
            );
            resolve(match ? mapAudioRecord(match) : null);
          };
          allReq.onerror = () => resolve(null);
        } else {
          resolve(null);
        }
      };

      tryNextKey(0);
    });
  } catch {
    return null;
  }
}

/**
 * Fast key-only listing of all downloaded audio keys across full listen audio and verse audio stores.
 * Never reads blobs or creates object URLs.
 */
export async function listOfflineAudioKeys(): Promise<{
  fullAudioKeys: Set<string>;
  verseAudioKeys: Set<string>;
}> {
  try {
    const db = await openOfflineDb();
    const [fullKeys, verseKeys] = await Promise.all([
      getAllKeysFromStore(db, STORES.FULL_AUDIO),
      getAllKeysFromStore(db, STORES.AUDIO),
    ]);
    return {
      fullAudioKeys: new Set(fullKeys.map((k) => String(k))),
      verseAudioKeys: new Set(verseKeys.map((k) => String(k))),
    };
  } catch {
    return { fullAudioKeys: new Set(), verseAudioKeys: new Set() };
  }
}

function keySetMatchesSurahReciter(
  keys: Set<string>,
  surah: number,
  reciterId?: number,
  allowAnyReciterFallback = false
): boolean {
  if (reciterId && reciterId > 0) {
    for (const candidate of buildExactReaderAudioKeys(surah, reciterId)) {
      if (keys.has(candidate)) return true;
    }
    if (!allowAnyReciterFallback) return false;
  }
  const prefix = `${surah}_`;
  for (const k of keys) {
    if (k.startsWith(prefix)) return true;
  }
  return false;
}

/**
 * Fast key-only check for whether verse/package audio exists for a Surah (and optional reciter).
 */
export async function hasOfflineSurahAudio(
  surah: number,
  reciterId?: number,
  options?: OfflineAudioLookupOptions
): Promise<boolean> {
  const { verseAudioKeys } = await listOfflineAudioKeys();
  const allowFallback = reciterId == null || options?.allowAnyReciterFallback === true;
  return keySetMatchesSurahReciter(verseAudioKeys, surah, reciterId, allowFallback);
}

/**
 * Delete offline content for a Surah.
 */
export async function deleteOfflineSurahContent(surah: number): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.CONTENT, "readwrite");
      tx.objectStore(STORES.CONTENT).delete(surah);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Delete offline audio for a Surah and Reader reciter.
 */
export async function deleteOfflineSurahAudio(surah: number, reciterId: number): Promise<void> {
  try {
    const db = await openOfflineDb();
    const keys = buildExactReaderAudioKeys(surah, reciterId);
    if (keys.length === 0) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.AUDIO, "readwrite");
      const store = tx.objectStore(STORES.AUDIO);
      for (const k of keys) store.delete(k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

type OfflineSurahContentMeta = {
  surah: number;
  chapter?: Chapter;
  versesCount: number;
  downloadedAt: number;
  sizeBytes: number;
};

type OfflineSurahAudioMeta = {
  surah: number;
  reciterId: number;
  reciterName: string;
  filesCount: number;
  downloadedAt: number;
  totalBytes: number;
};

type OfflineFullAudioMeta = {
  surah: number;
  reciterId: number;
  reciterName: string;
  downloadedAt: number;
  sizeBytes: number;
};

type OfflineMushafPageMeta = {
  page_number: number;
  surahIds: number[];
  downloadedAt: number;
  sizeBytes: number;
};

type OfflineAdhkarAudioMeta = {
  category: string;
  categories?: string[];
  sizeBytes: number;
  downloadedAt: number;
};

const projectSurahContentMeta = (c: OfflineSurahContent): OfflineSurahContentMeta => ({
  surah: c.surah,
  chapter: c.chapter,
  versesCount: c.verses?.length || 0,
  downloadedAt: c.downloadedAt,
  sizeBytes: c.sizeBytes || 0,
});

const projectSurahAudioMeta = (a: OfflineSurahAudio): OfflineSurahAudioMeta => ({
  surah: a.surah,
  reciterId: a.reciterId,
  reciterName: a.reciterName,
  filesCount: a.files?.length || 0,
  downloadedAt: a.downloadedAt,
  totalBytes: a.totalBytes || 0,
});

const projectFullAudioMeta = (fa: OfflineFullAudio): OfflineFullAudioMeta => ({
  surah: fa.surah,
  reciterId: fa.reciterId,
  reciterName: fa.reciterName,
  downloadedAt: fa.downloadedAt,
  sizeBytes: fa.sizeBytes || 0,
});

const projectMushafPageMeta = (p: OfflineMushafPage): OfflineMushafPageMeta => ({
  page_number: p.page_number,
  surahIds: p.data?.surahs?.length ? p.data.surahs.map((s) => s.id) : [],
  downloadedAt: p.downloadedAt,
  sizeBytes: p.sizeBytes || 0,
});

const projectAdhkarAudioMeta = (a: OfflineAdhkarAudioRecord): OfflineAdhkarAudioMeta => ({
  category: a.category,
  categories: a.categories,
  sizeBytes: a.sizeBytes || 0,
  downloadedAt: a.downloadedAt || 0,
});

function buildDownloadsSummary(
  contents: OfflineSurahContentMeta[],
  audios: OfflineSurahAudioMeta[],
  fullAudios: OfflineFullAudioMeta[],
  mushafPages: OfflineMushafPageMeta[]
): OfflineDownloadSummary[] {
  const map = new Map<number, OfflineDownloadSummary>();

  const upsertReciter = (
    summary: OfflineDownloadSummary,
    reciterId: number,
    reciterName: string,
    bytes: number,
    kind: "verse" | "full"
  ) => {
    if (!summary.reciters) summary.reciters = [];
    const existingRec = summary.reciters.find((r) => r.reciterId === reciterId);
    if (existingRec) {
      existingRec.totalBytes += bytes;
      if (kind === "verse") existingRec.hasVerseAudio = true;
      else existingRec.hasFullAudio = true;
      if (!existingRec.reciterName && reciterName) existingRec.reciterName = reciterName;
    } else {
      summary.reciters.push({
        reciterId,
        reciterName: reciterName || "Reciter",
        totalBytes: bytes,
        hasVerseAudio: kind === "verse",
        hasFullAudio: kind === "full",
      });
    }
    if (!summary.reciterId) {
      summary.reciterId = reciterId;
      summary.reciterName = reciterName;
    }
  };

  // Merge Text Contents
  for (const c of contents) {
    const meta = getSurahMeta(c.surah);
    map.set(c.surah, {
      surah: c.surah,
      surahName: c.chapter?.nameSimple || meta?.name_simple || `Surah ${c.surah}`,
      surahNameArabic: c.chapter?.nameArabic || meta?.name_arabic || "",
      versesCount: c.chapter?.versesCount || meta?.verses_count || c.versesCount || 0,
      hasText: true,
      hasAudio: false,
      hasMushaf: false,
      reciters: [],
      totalBytes: c.sizeBytes || 0,
      downloadedAt: c.downloadedAt,
    });
  }

  // Merge Verse Audios
  for (const a of audios) {
    const meta = getSurahMeta(a.surah);
    const bytes = a.totalBytes || 0;
    let existing = map.get(a.surah);
    if (!existing) {
      existing = {
        surah: a.surah,
        surahName: meta?.name_simple || `Surah ${a.surah}`,
        surahNameArabic: meta?.name_arabic || "",
        versesCount: meta?.verses_count || a.filesCount || 0,
        hasText: false,
        hasAudio: true,
        hasMushaf: false,
        reciterId: a.reciterId,
        reciterName: a.reciterName,
        reciters: [],
        totalBytes: 0,
        downloadedAt: a.downloadedAt,
      };
      map.set(a.surah, existing);
    }
    existing.hasAudio = true;
    existing.totalBytes += bytes;
    existing.downloadedAt = Math.max(existing.downloadedAt, a.downloadedAt);
    upsertReciter(existing, a.reciterId, a.reciterName, bytes, "verse");
  }

  // Merge Full Listen Audios
  for (const fa of fullAudios) {
    const meta = getSurahMeta(fa.surah);
    const bytes = fa.sizeBytes || 0;
    let existing = map.get(fa.surah);
    if (!existing) {
      existing = {
        surah: fa.surah,
        surahName: meta?.name_simple || `Surah ${fa.surah}`,
        surahNameArabic: meta?.name_arabic || "",
        versesCount: meta?.verses_count || 0,
        hasText: false,
        hasAudio: true,
        hasMushaf: false,
        reciterId: fa.reciterId,
        reciterName: fa.reciterName,
        reciters: [],
        totalBytes: 0,
        downloadedAt: fa.downloadedAt,
      };
      map.set(fa.surah, existing);
    }
    existing.hasAudio = true;
    existing.totalBytes += bytes;
    existing.downloadedAt = Math.max(existing.downloadedAt, fa.downloadedAt);
    upsertReciter(existing, fa.reciterId, fa.reciterName, bytes, "full");
  }

  // Merge Mushaf Pages (group by Surah)
  for (const p of mushafPages) {
    const surahsForPage: number[] = p.surahIds.length
      ? p.surahIds
      : SURAHS_META.filter((sm) => p.page_number >= sm.start_page && p.page_number <= sm.end_page).map((sm) => sm.id);

    const targetSurahs = surahsForPage.length > 0 ? surahsForPage : [1];
    const pageShareBytes = Math.round((p.sizeBytes || 0) / targetSurahs.length);

    for (const surahId of targetSurahs) {
      const meta = getSurahMeta(surahId);
      const existing = map.get(surahId);
      if (existing) {
        existing.hasMushaf = true;
        if (!existing.mushafPages) existing.mushafPages = [];
        if (!existing.mushafPages.includes(p.page_number)) {
          existing.mushafPages.push(p.page_number);
          existing.mushafPages.sort((a, b) => a - b);
        }
        existing.totalBytes += pageShareBytes;
        existing.downloadedAt = Math.max(existing.downloadedAt, p.downloadedAt);
      } else {
        map.set(surahId, {
          surah: surahId,
          surahName: meta?.name_simple || `Surah ${surahId}`,
          surahNameArabic: meta?.name_arabic || "",
          versesCount: meta?.verses_count || 0,
          hasText: false,
          hasAudio: false,
          hasMushaf: true,
          mushafPages: [p.page_number],
          totalBytes: pageShareBytes,
          downloadedAt: p.downloadedAt,
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => a.surah - b.surah);
}

function buildAdhkarCategoriesSummary(
  textRecord: { items?: { category?: string }[]; downloadedAt?: number } | null,
  audios: OfflineAdhkarAudioMeta[]
): OfflineAdhkarCategorySummary[] {
  const map = new Map<string, OfflineAdhkarCategorySummary>();
  const ensure = (cat: string) => {
    let s = map.get(cat);
    if (!s) {
      s = { category: cat, textItemsCount: 0, audioCount: 0, audioBytes: 0, downloadedAt: 0 };
      map.set(cat, s);
    }
    return s;
  };

  for (const item of textRecord?.items || []) {
    if (!item?.category) continue;
    const s = ensure(item.category);
    s.textItemsCount++;
    s.downloadedAt = Math.max(s.downloadedAt, textRecord?.downloadedAt || 0);
  }

  for (const a of audios) {
    for (const cat of getRecordCategories(a)) {
      const s = ensure(cat);
      s.audioCount++;
      s.audioBytes += a.sizeBytes || 0;
      s.downloadedAt = Math.max(s.downloadedAt, a.downloadedAt || 0);
    }
  }

  return Array.from(map.values());
}

/**
 * Single-pass cursor reader across all 6 offline IndexedDB stores.
 * Streams metadata only so multi-MB blobs are never held in memory together.
 */
export async function getOfflineOverview(): Promise<OfflineOverview> {
  const emptySummary: StorageUsageSummary = {
    totalBytes: 0,
    textBytes: 0,
    audioBytes: 0,
    mushafBytes: 0,
    adhkarTextBytes: 0,
    adhkarBytes: 0,
    surahsCount: 0,
    mushafPagesCount: 0,
    adhkarCategoriesCount: 0,
  };

  try {
    const db = await openOfflineDb();

    const [contents, audios, fullAudios, mushafPages, adhkarRecords, adhkarAudios] = await Promise.all([
      getAllMetadataFromStore<OfflineSurahContent, OfflineSurahContentMeta>(
        db,
        STORES.CONTENT,
        projectSurahContentMeta
      ),
      getAllMetadataFromStore<OfflineSurahAudio, OfflineSurahAudioMeta>(
        db,
        STORES.AUDIO,
        projectSurahAudioMeta
      ),
      getAllMetadataFromStore<OfflineFullAudio, OfflineFullAudioMeta>(
        db,
        STORES.FULL_AUDIO,
        projectFullAudioMeta
      ),
      getAllMetadataFromStore<OfflineMushafPage, OfflineMushafPageMeta>(
        db,
        STORES.MUSHAF,
        projectMushafPageMeta
      ),
      getAllFromStore<{ id: string; items?: { category?: string }[]; sizeBytes?: number; downloadedAt?: number }>(
        db,
        STORES.ADHKAR
      ),
      getAllMetadataFromStore<OfflineAdhkarAudioRecord, OfflineAdhkarAudioMeta>(
        db,
        STORES.ADHKAR_AUDIO,
        projectAdhkarAudioMeta
      ),
    ]);

    const downloads = buildDownloadsSummary(contents, audios, fullAudios, mushafPages);
    const pageNumbers = mushafPages.map((p) => p.page_number).sort((a, b) => a - b);

    const textRecord = adhkarRecords.find((r) => r.id === "all_adhkar") || adhkarRecords[0] || null;
    const adhkarCategories = buildAdhkarCategoriesSummary(textRecord, adhkarAudios);

    const textBytes = contents.reduce((acc, c) => acc + (c.sizeBytes || 0), 0);
    const surahAudioBytes =
      audios.reduce((acc, a) => acc + (a.totalBytes || 0), 0) +
      fullAudios.reduce((acc, fa) => acc + (fa.sizeBytes || 0), 0);
    const mushafBytes = mushafPages.reduce((acc, p) => acc + (p.sizeBytes || 0), 0);
    const adhkarTextBytes = adhkarRecords.reduce((acc, r) => acc + (r.sizeBytes || 0), 0);
    const adhkarAudioBytes = adhkarAudios.reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
    const audioBytes = surahAudioBytes + adhkarAudioBytes;
    const adhkarBytes = adhkarTextBytes + adhkarAudioBytes;

    let availableBytes: number | undefined;
    if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (est.quota && est.usage !== undefined) {
          availableBytes = Math.max(0, est.quota - est.usage);
        }
      } catch {}
    }

    return {
      downloads,
      mushafPages: pageNumbers,
      adhkarCategories,
      storageSummary: {
        totalBytes: textBytes + audioBytes + mushafBytes + adhkarTextBytes,
        textBytes,
        audioBytes,
        mushafBytes,
        adhkarTextBytes,
        adhkarBytes,
        surahsCount: contents.length,
        mushafPagesCount: mushafPages.length,
        adhkarCategoriesCount: adhkarCategories.filter((c) => c.audioCount > 0 || c.textItemsCount > 0).length,
        availableBytes,
      },
    };
  } catch {
    return {
      downloads: [],
      mushafPages: [],
      adhkarCategories: [],
      storageSummary: emptySummary,
    };
  }
}

/**
 * List all downloaded Surahs and summary of used storage across all offline stores
 * (text content, verse audio, full listen audio, and Madani Mushaf pages).
 */
export async function listOfflineDownloads(): Promise<OfflineDownloadSummary[]> {
  try {
    const db = await openOfflineDb();
    const [contents, audios, fullAudios, mushafPages] = await Promise.all([
      getAllMetadataFromStore<OfflineSurahContent, OfflineSurahContentMeta>(
        db,
        STORES.CONTENT,
        projectSurahContentMeta
      ),
      getAllMetadataFromStore<OfflineSurahAudio, OfflineSurahAudioMeta>(
        db,
        STORES.AUDIO,
        projectSurahAudioMeta
      ),
      getAllMetadataFromStore<OfflineFullAudio, OfflineFullAudioMeta>(
        db,
        STORES.FULL_AUDIO,
        projectFullAudioMeta
      ),
      getAllMetadataFromStore<OfflineMushafPage, OfflineMushafPageMeta>(
        db,
        STORES.MUSHAF,
        projectMushafPageMeta
      ),
    ]);
    return buildDownloadsSummary(contents, audios, fullAudios, mushafPages);
  } catch {
    return [];
  }
}

async function deletePrefixKeysFromStore(db: IDBDatabase, storeName: string, surah: number): Promise<void> {
  if (!db.objectStoreNames.contains(storeName)) return;
  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result || []) as IDBValidKey[];
        for (const k of keys) {
          const ks = String(k);
          if (ks === String(surah) || ks.startsWith(`${surah}_`)) {
            store.delete(k);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Delete a single reciter's audio (verse + full listen audio) for a Surah.
 */
export async function deleteOfflineSurahReciterAudio(
  surah: number,
  reciterId: number,
  options?: { source?: "listen" | "exact" }
): Promise<void> {
  try {
    const db = await openOfflineDb();
    const fullKeys = buildFullAudioCandidateKeys(surah, reciterId);
    const audioKeys =
      options?.source === "listen"
        ? buildReaderAudioKeysForListenReciter(surah, reciterId)
        : buildExactReaderAudioKeys(surah, reciterId);

    const ops: Array<{ storeName: string; keys: string[] }> = [];
    if (db.objectStoreNames.contains(STORES.FULL_AUDIO) && fullKeys.length > 0) {
      ops.push({ storeName: STORES.FULL_AUDIO, keys: fullKeys });
    }
    if (db.objectStoreNames.contains(STORES.AUDIO) && audioKeys.length > 0) {
      ops.push({ storeName: STORES.AUDIO, keys: audioKeys });
    }
    if (ops.length === 0) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        ops.map((o) => o.storeName),
        "readwrite"
      );
      for (const op of ops) {
        const store = tx.objectStore(op.storeName);
        for (const k of op.keys) store.delete(k);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Delete all offline content for a Surah across text, audio, full audio, and optional Mushaf pages.
 */
export async function deleteOfflineSurah(
  surah: number,
  reciterId?: number,
  options?: { deleteMushafPages?: number[] }
): Promise<void> {
  try {
    const db = await openOfflineDb();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.CONTENT, "readwrite");
      tx.objectStore(STORES.CONTENT).delete(surah);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    if (reciterId) {
      const fullKeys = buildFullAudioCandidateKeys(surah, reciterId);
      const audioKeys = buildExactReaderAudioKeys(surah, reciterId);
      const ops: Array<{ storeName: string; keys: string[] }> = [];
      if (db.objectStoreNames.contains(STORES.FULL_AUDIO) && fullKeys.length > 0) {
        ops.push({ storeName: STORES.FULL_AUDIO, keys: fullKeys });
      }
      if (db.objectStoreNames.contains(STORES.AUDIO) && audioKeys.length > 0) {
        ops.push({ storeName: STORES.AUDIO, keys: audioKeys });
      }
      if (ops.length > 0) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(
            ops.map((o) => o.storeName),
            "readwrite"
          );
          for (const op of ops) {
            const store = tx.objectStore(op.storeName);
            for (const k of op.keys) store.delete(k);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      }
    } else {
      await Promise.all([
        deletePrefixKeysFromStore(db, STORES.AUDIO, surah),
        deletePrefixKeysFromStore(db, STORES.FULL_AUDIO, surah),
      ]);
    }

    if (options?.deleteMushafPages && options.deleteMushafPages.length > 0 && db.objectStoreNames.contains(STORES.MUSHAF)) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORES.MUSHAF, "readwrite");
        const store = tx.objectStore(STORES.MUSHAF);
        for (const pageNum of options.deleteMushafPages!) {
          store.delete(pageNum);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    }

    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Wipe all offline downloads across all 6 stores (text, audio, mushaf, full audio, adhkar, adhkar audio).
 */
export async function clearAllOfflineData(): Promise<void> {
  try {
    const db = await openOfflineDb();
    const storeNames = [
      STORES.CONTENT,
      STORES.AUDIO,
      STORES.MUSHAF,
      STORES.FULL_AUDIO,
      STORES.ADHKAR,
      STORES.ADHKAR_AUDIO,
    ].filter((s) => db.objectStoreNames.contains(s));

    if (storeNames.length === 0) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, "readwrite");
      for (const s of storeNames) {
        tx.objectStore(s).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Save Mushaf page data for offline reading.
 */
export async function saveOfflineMushafPage(pageData: MushafPageData): Promise<void> {
  requestPersistentStorage();
  const db = await openOfflineDb();
  const sizeBytes = estimateJsonSize(pageData);
  const record: OfflineMushafPage = {
    page_number: pageData.page_number,
    data: pageData,
    downloadedAt: Date.now(),
    sizeBytes,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.MUSHAF, "readwrite");
    tx.objectStore(STORES.MUSHAF).put(record);
    tx.oncomplete = () => {
      notifyOfflineStorageChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Failed to save Mushaf page"));
    tx.onabort = () => reject(tx.error || new Error("Save Mushaf page aborted"));
  });
}

/**
 * Retrieve offline Mushaf page.
 */
export async function getOfflineMushafPage(pageNumber: number): Promise<MushafPageData | null> {
  try {
    const db = await openOfflineDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.MUSHAF, "readonly");
      const req = tx.objectStore(STORES.MUSHAF).get(pageNumber);
      req.onsuccess = () => {
        const result = req.result as OfflineMushafPage | undefined;
        resolve(result?.data || null);
      };
      req.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Check if a Mushaf page is downloaded.
 */
export async function hasOfflineMushafPage(pageNumber: number): Promise<boolean> {
  try {
    const db = await openOfflineDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.MUSHAF, "readonly");
      const req = tx.objectStore(STORES.MUSHAF).count(pageNumber);
      req.onsuccess = () => resolve(req.result > 0);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

/**
 * List all downloaded Mushaf page numbers.
 */
export async function listOfflineMushafPages(): Promise<number[]> {
  try {
    const db = await openOfflineDb();
    const keys = await getAllKeysFromStore(db, STORES.MUSHAF);
    return keys.map((k) => Number(k)).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

/**
 * Delete a downloaded Mushaf page.
 */
export async function deleteOfflineMushafPage(pageNumber: number): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.MUSHAF, "readwrite");
      tx.objectStore(STORES.MUSHAF).delete(pageNumber);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Save full Surah audio MP3 blob (used by Listen player).
 */
export async function saveOfflineFullAudio(
  surah: number,
  reciterId: number,
  reciterName: string,
  blob: Blob
): Promise<void> {
  requestPersistentStorage();
  const db = await openOfflineDb();
  const safeBlob = blob.type && blob.type.startsWith("audio/")
    ? blob
    : new Blob([blob], { type: "audio/mpeg" });

  const record: OfflineFullAudio = {
    id: `${surah}_${reciterId}`,
    surah,
    reciterId,
    reciterName,
    blob: safeBlob,
    mimeType: safeBlob.type,
    downloadedAt: Date.now(),
    sizeBytes: safeBlob.size,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.FULL_AUDIO, "readwrite");
    tx.objectStore(STORES.FULL_AUDIO).put(record);
    tx.oncomplete = () => {
      notifyOfflineStorageChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error || new Error("Failed to save full audio"));
    tx.onabort = () => reject(tx.error || new Error("Save full audio aborted"));
  });
}

/**
 * Retrieve full Surah audio blob as a blob URL.
 * Checks exact MP3Quran reciter ID in STORES.FULL_AUDIO and exact mapped Reader IDs in STORES.AUDIO,
 * and optionally falls back to any saved reciter for the Surah when offline.
 */
export async function getOfflineFullAudio(
  surah: number,
  reciterId?: number,
  options?: OfflineAudioLookupOptions
): Promise<{
  audioUrl: string;
  sizeBytes: number;
  reciterName: string;
  reciterId: number;
  sourceStore: "full" | "reader";
} | null> {
  try {
    const db = await openOfflineDb();
    const allowFallback = reciterId == null || options?.allowAnyReciterFallback === true;

    const mapResult = (result: OfflineFullAudio) => {
      const rawBlob = result.blob;
      const safeBlob = rawBlob.type && rawBlob.type.startsWith("audio/")
        ? rawBlob
        : new Blob([rawBlob], { type: "audio/mpeg" });

      return {
        audioUrl: URL.createObjectURL(safeBlob),
        sizeBytes: result.sizeBytes || safeBlob.size,
        reciterName: result.reciterName || "Offline Reciter",
        reciterId: result.reciterId || reciterId || 123,
        sourceStore: "full" as const,
      };
    };

    const checkStoreAudio = (): Promise<{
      audioUrl: string;
      sizeBytes: number;
      reciterName: string;
      reciterId: number;
      sourceStore: "full" | "reader";
    } | null> => {
      if (!db.objectStoreNames.contains(STORES.AUDIO)) {
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        try {
          const audioTx = db.transaction(STORES.AUDIO, "readonly");
          const audioStore = audioTx.objectStore(STORES.AUDIO);
          const candidateKeys = buildReaderAudioKeysForListenReciter(surah, reciterId);

          const extractFromMatch = (match: OfflineSurahAudio) => {
            if (match.fullAudioBlob) {
              const safeBlob = match.fullAudioBlob.type && match.fullAudioBlob.type.startsWith("audio/")
                ? match.fullAudioBlob
                : new Blob([match.fullAudioBlob], { type: "audio/mpeg" });
              return {
                audioUrl: URL.createObjectURL(safeBlob),
                sizeBytes: safeBlob.size,
                reciterName: match.reciterName || "Offline Reciter",
                reciterId: match.reciterId || reciterId || 1,
                sourceStore: "reader" as const,
              };
            }
            if (Array.isArray(match.files) && match.files.length > 0) {
              const blobs = match.files.map((f) => f.blob).filter(Boolean);
              if (blobs.length > 0) {
                const combined = new Blob(blobs, { type: "audio/mpeg" });
                return {
                  audioUrl: URL.createObjectURL(combined),
                  sizeBytes: combined.size,
                  reciterName: match.reciterName || "Offline Reciter",
                  reciterId: match.reciterId || reciterId || 1,
                  sourceStore: "reader" as const,
                };
              }
            }
            return null;
          };

          const tryNext = (idx: number) => {
            if (idx < candidateKeys.length) {
              const req = audioStore.get(candidateKeys[idx]);
              req.onsuccess = () => {
                const res = req.result as OfflineSurahAudio | undefined;
                const extracted = res ? extractFromMatch(res) : null;
                if (extracted) resolve(extracted);
                else tryNext(idx + 1);
              };
              req.onerror = () => tryNext(idx + 1);
            } else if (allowFallback) {
              const audioReq = audioStore.getAll();
              audioReq.onsuccess = () => {
                const audios = audioReq.result as OfflineSurahAudio[] | undefined;
                const match = audios?.find((item) => item.surah === surah);
                resolve(match ? extractFromMatch(match) : null);
              };
              audioReq.onerror = () => resolve(null);
            } else {
              resolve(null);
            }
          };

          tryNext(0);
        } catch {
          resolve(null);
        }
      });
    };

    // 1. Try STORES.FULL_AUDIO first (exact MP3Quran reciter ID match)
    if (db.objectStoreNames.contains(STORES.FULL_AUDIO)) {
      const fullResult = await new Promise<{
        audioUrl: string;
        sizeBytes: number;
        reciterName: string;
        reciterId: number;
        sourceStore: "full" | "reader";
      } | null>((resolve) => {
        try {
          const tx = db.transaction(STORES.FULL_AUDIO, "readonly");
          const store = tx.objectStore(STORES.FULL_AUDIO);
          const candidateKeys = buildFullAudioCandidateKeys(surah, reciterId);

          const tryNextKey = (index: number) => {
            if (index < candidateKeys.length) {
              const req = store.get(candidateKeys[index]);
              req.onsuccess = () => {
                const result = req.result as OfflineFullAudio | undefined;
                if (result && result.blob) {
                  resolve(mapResult(result));
                } else {
                  tryNextKey(index + 1);
                }
              };
              req.onerror = () => tryNextKey(index + 1);
            } else if (allowFallback) {
              const allReq = store.getAll();
              allReq.onsuccess = () => {
                const all = allReq.result as OfflineFullAudio[] | undefined;
                const match = all?.find((item) => item.surah === surah && item.blob);
                resolve(match ? mapResult(match) : null);
              };
              allReq.onerror = () => resolve(null);
            } else {
              resolve(null);
            }
          };

          tryNextKey(0);
        } catch {
          resolve(null);
        }
      });

      if (fullResult) return fullResult;
    }

    // 2. Fallback to STORES.AUDIO if not in STORES.FULL_AUDIO
    return await checkStoreAudio();
  } catch {
    return null;
  }
}

/**
 * Fast key-only check if full Surah audio is downloaded (avoids blob reads and URL leaks).
 */
export async function hasOfflineFullAudio(
  surah: number,
  reciterId?: number,
  options?: OfflineAudioLookupOptions
): Promise<boolean> {
  const keys = await listOfflineAudioKeys();
  if (reciterId == null || options?.allowAnyReciterFallback === true) {
    if (matchesListenOfflineAudio(keys, surah, reciterId)) return true;
    if (options?.allowAnyReciterFallback === true || reciterId == null) {
      return matchesListenOfflineAudio(keys, surah, undefined);
    }
    return false;
  }
  return matchesListenOfflineAudio(keys, surah, reciterId);
}

/**
 * Delete full Surah audio for a reciter (exact MP3Quran key).
 */
export async function deleteOfflineFullAudio(surah: number, reciterId: number): Promise<void> {
  try {
    const db = await openOfflineDb();
    const keys = buildFullAudioCandidateKeys(surah, reciterId);
    if (keys.length === 0) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.FULL_AUDIO, "readwrite");
      const store = tx.objectStore(STORES.FULL_AUDIO);
      for (const k of keys) store.delete(k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Detailed breakdown of device storage used by Aayah Studio offline stores.
 */
export async function getStorageUsageSummary(): Promise<StorageUsageSummary> {
  const overview = await getOfflineOverview();
  return overview.storageSummary;
}

/**
 * Save all adhkar data locally into IndexedDB for offline use.
 */
export async function saveOfflineAdhkar(newItems: any[]): Promise<number> {
  requestPersistentStorage();
  // Merge with previously saved items so saving one category never wipes another.
  const existing = (await getOfflineAdhkar()) || [];
  const byId = new Map<string, any>();
  for (const it of existing) if (it?.id) byId.set(it.id, it);
  for (const it of newItems) if (it?.id) byId.set(it.id, it);
  const adhkarItems = Array.from(byId.values());

  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORES.ADHKAR, "readwrite");
      const store = tx.objectStore(STORES.ADHKAR);
      const jsonStr = JSON.stringify(adhkarItems);
      const sizeBytes = new Blob([jsonStr]).size;
      const record = {
        id: "all_adhkar",
        items: adhkarItems,
        downloadedAt: Date.now(),
        sizeBytes,
        count: adhkarItems.length,
      };
      store.put(record);
      tx.oncomplete = () => {
        notifyOfflineStorageChanged();
        resolve(sizeBytes);
      };
      tx.onerror = () => reject(tx.error || new Error("Failed to save adhkar"));
      tx.onabort = () => reject(tx.error || new Error("Save adhkar aborted"));
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Check if Adhkar data is cached offline in IndexedDB.
 */
export async function isAdhkarOffline(): Promise<boolean> {
  try {
    const db = await openOfflineDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.ADHKAR, "readonly");
      const req = tx.objectStore(STORES.ADHKAR).get("all_adhkar");
      req.onsuccess = () => resolve(!!req.result && Array.isArray(req.result.items) && req.result.items.length > 0);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

/**
 * Get offline cached Adhkar items.
 */
export async function getOfflineAdhkar(): Promise<any[] | null> {
  try {
    const db = await openOfflineDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.ADHKAR, "readonly");
      const req = tx.objectStore(STORES.ADHKAR).get("all_adhkar");
      req.onsuccess = () => resolve(req.result ? req.result.items : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Remove cached Adhkar from IndexedDB.
 */
export async function deleteOfflineAdhkar(): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORES.ADHKAR, "readwrite");
      tx.objectStore(STORES.ADHKAR).delete("all_adhkar");
      tx.oncomplete = () => {
        notifyOfflineStorageChanged();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Save offline Adhkar audio records into IndexedDB, merging shared-URL category ownership.
 */
export async function saveOfflineAdhkarAudio(
  records: OfflineAdhkarAudioRecord[]
): Promise<number> {
  requestPersistentStorage();
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    try {
      if (!db.objectStoreNames.contains(STORES.ADHKAR_AUDIO)) {
        resolve(0);
        return;
      }
      const tx = db.transaction(STORES.ADHKAR_AUDIO, "readwrite");
      const store = tx.objectStore(STORES.ADHKAR_AUDIO);
      let totalBytes = 0;

      for (const rec of records) {
        const incomingCats = getRecordCategories(rec);
        const getReq = store.get(rec.url);
        getReq.onsuccess = () => {
          const existing = getReq.result as OfflineAdhkarAudioRecord | undefined;
          const existingCats = existing ? getRecordCategories(existing) : [];
          const mergedCats = Array.from(new Set([...existingCats, ...incomingCats]));
          const merged: OfflineAdhkarAudioRecord = {
            ...rec,
            category: existing?.category || rec.category || mergedCats[0] || "",
            categories: mergedCats,
          };
          store.put(merged);
        };
        totalBytes += rec.sizeBytes;
      }

      tx.oncomplete = () => {
        notifyOfflineStorageChanged();
        resolve(totalBytes);
      };
      tx.onerror = () => reject(tx.error || new Error("Failed to save adhkar audio"));
      tx.onabort = () => reject(tx.error || new Error("Save adhkar audio aborted"));
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Get an offline cached audio blob by URL.
 */
export async function getOfflineAdhkarAudioBlob(url: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    return new Promise((resolve) => {
      if (!db.objectStoreNames.contains(STORES.ADHKAR_AUDIO)) {
        resolve(null);
        return;
      }
      const tx = db.transaction(STORES.ADHKAR_AUDIO, "readonly");
      const req = tx.objectStore(STORES.ADHKAR_AUDIO).get(url);
      req.onsuccess = () => {
        const result = req.result as OfflineAdhkarAudioRecord | undefined;
        resolve(result?.blob || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Check if audio for a specific category has been downloaded offline (respecting shared URLs).
 */
export async function isAdhkarCategoryAudioOffline(category: string): Promise<boolean> {
  try {
    const db = await openOfflineDb();
    const audios = await getAllMetadataFromStore<OfflineAdhkarAudioRecord, OfflineAdhkarAudioMeta>(
      db,
      STORES.ADHKAR_AUDIO,
      projectAdhkarAudioMeta
    );
    return audios.some((rec) => getRecordCategories(rec).includes(category));
  } catch {
    return false;
  }
}

/**
 * Delete offline audio files belonging to a specific category, preserving records still shared by other categories.
 */
export async function deleteOfflineAdhkarCategoryAudio(category: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db.objectStoreNames.contains(STORES.ADHKAR_AUDIO)) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.ADHKAR_AUDIO, "readwrite");
      const store = tx.objectStore(STORES.ADHKAR_AUDIO);
      const req = store.openCursor();
      req.onsuccess = (e) => {
        const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          const rec = cursor.value as OfflineAdhkarAudioRecord;
          const cats = getRecordCategories(rec);
          if (cats.includes(category)) {
            const remaining = cats.filter((c) => c !== category);
            if (remaining.length === 0) {
              cursor.delete();
            } else {
              cursor.update({
                ...rec,
                category: remaining[0],
                categories: remaining,
              });
            }
          }
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyOfflineStorageChanged();
  } catch {}
}

/**
 * Delete both offline audio and offline text items for a specific Adhkar category.
 */
export async function deleteOfflineAdhkarCategory(category: string): Promise<void> {
  await deleteOfflineAdhkarCategoryAudio(category);
  try {
    const existing = await getOfflineAdhkar();
    if (!existing) return;
    const filtered = existing.filter((it) => it?.category !== category);
    if (filtered.length === 0) {
      await deleteOfflineAdhkar();
    } else if (filtered.length !== existing.length) {
      const db = await openOfflineDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORES.ADHKAR, "readwrite");
        const store = tx.objectStore(STORES.ADHKAR);
        const sizeBytes = estimateJsonSize(filtered);
        store.put({
          id: "all_adhkar",
          items: filtered,
          downloadedAt: Date.now(),
          sizeBytes,
          count: filtered.length,
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      notifyOfflineStorageChanged();
    }
  } catch {}
}

/**
 * Summarise offline Adhkar storage per category (saved text + saved audio).
 */
export async function listOfflineAdhkarByCategory(): Promise<OfflineAdhkarCategorySummary[]> {
  try {
    const db = await openOfflineDb();
    const textRecord = await new Promise<{ items?: { category?: string }[]; downloadedAt?: number } | null>((resolve) => {
      try {
        const tx = db.transaction(STORES.ADHKAR, "readonly");
        const req = tx.objectStore(STORES.ADHKAR).get("all_adhkar");
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    const audios = db.objectStoreNames.contains(STORES.ADHKAR_AUDIO)
      ? await getAllMetadataFromStore<OfflineAdhkarAudioRecord, OfflineAdhkarAudioMeta>(
          db,
          STORES.ADHKAR_AUDIO,
          projectAdhkarAudioMeta
        )
      : [];

    return buildAdhkarCategoriesSummary(textRecord, audios);
  } catch {
    return [];
  }
}
