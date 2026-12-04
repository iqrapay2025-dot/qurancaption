import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  formatBytes,
  estimateJsonSize,
  STORES,
  DB_VERSION,
  getAllFromStore,
  getReciterAliasIds,
  matchesListenOfflineAudio,
  saveOfflineFullAudio,
  getOfflineFullAudio,
  saveOfflineSurahAudio,
  getOfflineSurahAudio,
  saveOfflineMushafPage,
  getOfflineMushafPage,
  saveOfflineSurahContent,
  getOfflineSurahContent,
  deleteOfflineSurah,
  saveOfflineAdhkar,
  getOfflineAdhkar,
  saveOfflineAdhkarAudio,
  isAdhkarCategoryAudioOffline,
  deleteOfflineAdhkarCategoryAudio,
  deleteOfflineAdhkarCategory,
  listOfflineAdhkarByCategory,
  listOfflineDownloads,
  getOfflineOverview,
} from "./db";

function installMockIndexedDB() {
  const storesData = new Map<string, Map<IDBValidKey, any>>();
  const keyPaths = new Map<string, string>();

  const makeReq = <T,>(run: () => T): IDBRequest<T> => {
    const req: any = { result: undefined, error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        req.result = run();
        req.onsuccess?.({ target: req });
      } catch (e) {
        req.error = e;
        req.onerror?.({ target: req });
      }
    });
    return req;
  };

  const makeStoreApi = (storeName: string, onWriteComplete: () => void) => {
    if (!storesData.has(storeName)) storesData.set(storeName, new Map());
    const map = storesData.get(storeName)!;
    const kp = keyPaths.get(storeName) || "id";

    const api: any = {
      get: (key: IDBValidKey) => makeReq(() => map.get(key)),
      put: (val: any) =>
        makeReq(() => {
          const k = val[kp];
          map.set(k, val);
          onWriteComplete();
          return k;
        }),
      delete: (key: IDBValidKey) =>
        makeReq(() => {
          map.delete(key);
          onWriteComplete();
          return undefined;
        }),
      clear: () =>
        makeReq(() => {
          map.clear();
          onWriteComplete();
          return undefined;
        }),
      getAll: () => makeReq(() => Array.from(map.values())),
      getAllKeys: () => makeReq(() => Array.from(map.keys())),
      count: (key?: IDBValidKey) =>
        makeReq(() => (key !== undefined ? (map.has(key) ? 1 : 0) : map.size)),
      openCursor: () => {
        const entries = Array.from(map.entries());
        let idx = 0;
        const req: any = { result: null, error: null, onsuccess: null, onerror: null };
        const step = () => {
          queueMicrotask(() => {
            if (idx >= entries.length) {
              req.result = null;
              req.onsuccess?.({ target: req });
              return;
            }
            const [k, v] = entries[idx++];
            const cursor: any = {
              key: k,
              value: v,
              delete: () => {
                map.delete(k);
                onWriteComplete();
              },
              update: (newVal: any) => {
                map.set(k, newVal);
                onWriteComplete();
              },
              continue: step,
            };
            req.result = cursor;
            req.onsuccess?.({ target: req });
          });
        };
        step();
        return req;
      },
      index: () => ({
        count: () => makeReq(() => 0),
        openCursor: () => api.openCursor(),
      }),
      createIndex: () => {},
    };
    return api;
  };

  const dbObj: any = {
    objectStoreNames: {
      contains: (name: string) => storesData.has(name),
    },
    createObjectStore: (name: string, opts?: { keyPath?: string }) => {
      if (!storesData.has(name)) storesData.set(name, new Map());
      if (opts?.keyPath) keyPaths.set(name, opts.keyPath);
      return makeStoreApi(name, () => {});
    },
    transaction: (storeNames: string | string[]) => {
      const names = Array.isArray(storeNames) ? storeNames : [storeNames];
      const tx: any = {
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: (name: string) => makeStoreApi(name, scheduleComplete),
      };
      let timer: any = null;
      const scheduleComplete = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => tx.oncomplete?.(), 5);
      };
      // Ensure readonly / empty transactions still settle if no writes occur
      for (const n of names) {
        if (!storesData.has(n)) storesData.set(n, new Map());
      }
      scheduleComplete();
      return tx;
    },
    close: () => {},
    onversionchange: null,
    onclose: null,
  };

  const mockIndexedDB: any = {
    open: () => {
      const req: any = { result: dbObj, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (storesData.size === 0) {
          req.onupgradeneeded?.({ target: req });
        }
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };

  const origWindow = (globalThis as any).window;
  const origUrl = (globalThis as any).URL;

  (globalThis as any).window = {
    indexedDB: mockIndexedDB,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };

  if (!origUrl.createObjectURL) {
    origUrl.createObjectURL = (blob: Blob) => `blob:mock/${blob.size}/${Math.random()}`;
  }

  return () => {
    dbObj.onclose?.();
    if (origWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = origWindow;
    }
  };
}

describe("Offline DB & Storage Helpers", () => {
  it("formats byte values accurately into B, KB, MB, GB", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-10)).toBe("0 B");
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024)).toBe("1 MB");
    expect(formatBytes(4.5 * 1024 * 1024)).toBe("4.5 MB");
    expect(formatBytes(45 * 1024 * 1024)).toBe("45 MB");
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1 GB");
  });

  it("estimates JSON size accurately", () => {
    const data = { hello: "world", count: 42 };
    const size = estimateJsonSize(data);
    expect(size).toBeGreaterThan(10);
    expect(size).toBeLessThan(100);
  });

  it("defines expected stores and database version", () => {
    expect(DB_VERSION).toBe(5);
    expect(STORES.CONTENT).toBe("surah_content");
    expect(STORES.AUDIO).toBe("surah_audio");
    expect(STORES.MUSHAF).toBe("mushaf_pages");
    expect(STORES.FULL_AUDIO).toBe("listen_audio");
    expect(STORES.ADHKAR).toBe("adhkar_content");
    expect(STORES.ADHKAR_AUDIO).toBe("adhkar_audio");
  });

  it("computes bidirectional reciter alias IDs", () => {
    const alafasy = getReciterAliasIds(123);
    expect(alafasy).toContain(123);
    expect(alafasy).toContain(1);

    const legacyAlafasy = getReciterAliasIds(1);
    expect(legacyAlafasy).toContain(1);
    expect(legacyAlafasy).toContain(123);

    const sudais = getReciterAliasIds(54);
    expect(sudais).toContain(54);
    expect(sudais).toContain(2);

    const basit = getReciterAliasIds(51);
    expect(basit).toContain(51);
    expect(basit).toContain(3);
    expect(basit).toContain(4);
  });

  it("matches listen offline audio keys strictly without ID collision", () => {
    const keys = {
      fullAudioKeys: new Set(["1_51"]),
      verseAudioKeys: new Set(["2_1"]),
    };

    // Listen 51 (Abdulbasit) matches 1_51, while Listen 4 (Abu Bakr Al Shatri) must NOT match 1_51
    expect(matchesListenOfflineAudio(keys, 1, 51)).toBe(true);
    expect(matchesListenOfflineAudio(keys, 1, 4)).toBe(false);

    // Listen 123 (Mishary) matches Reader 1 (2_1), while Listen 1 (Ibrahim Al-Akdar) must NOT match 2_1
    expect(matchesListenOfflineAudio(keys, 2, 123)).toBe(true);
    expect(matchesListenOfflineAudio(keys, 2, 1)).toBe(false);
  });

  it("safely handles missing stores in getAllFromStore without crashing", async () => {
    const mockDbMissingStore = {
      objectStoreNames: {
        contains: () => false,
      },
    } as unknown as IDBDatabase;

    const result = await getAllFromStore(mockDbMissingStore, "non_existent_store");
    expect(result).toEqual([]);
  });

  it("retrieves records properly from an existing store via getAllFromStore", async () => {
    const mockRecords = [{ id: 1, name: "Al-Fatihah" }];
    const mockDb = {
      objectStoreNames: {
        contains: (name: string) => name === "surah_content",
      },
      transaction: () => {
        const req: any = {};
        const store = {
          getAll: () => req,
        };
        setTimeout(() => {
          req.result = mockRecords;
          if (req.onsuccess) req.onsuccess();
        }, 5);
        return {
          objectStore: () => store,
          onerror: null,
          onabort: null,
        };
      },
    } as unknown as IDBDatabase;

    const result = await getAllFromStore(mockDb, "surah_content");
    expect(result).toEqual(mockRecords);
  });
});

describe("Offline DB Behavioral Integration", () => {
  let restore: () => void;

  beforeEach(() => {
    restore = installMockIndexedDB();
  });

  afterEach(() => {
    restore();
  });

  it("enforces strict reciter matching without colliding IDs unless allowAnyReciterFallback is enabled", async () => {
    await saveOfflineFullAudio(1, 123, "Mishary Alafasi", new Blob(["abc"], { type: "audio/mpeg" }));

    // Exact MP3Quran match succeeds strictly
    const exactHit = await getOfflineFullAudio(1, 123);
    expect(exactHit).not.toBeNull();
    expect(exactHit?.reciterId).toBe(123);
    expect(exactHit?.sourceStore).toBe("full");

    // Colliding low MP3Quran ID (1 = Ibrahim Al-Akdar) must NOT match Mishary (123) in strict mode
    expect(await getOfflineFullAudio(1, 1)).toBeNull();

    // Different reciter (54 = Sudais) returns null in strict mode
    const strictMiss = await getOfflineFullAudio(1, 54);
    expect(strictMiss).toBeNull();

    // With allowAnyReciterFallback (offline mode), falls back to saved reciter
    const fallbackHit = await getOfflineFullAudio(1, 54, { allowAnyReciterFallback: true });
    expect(fallbackHit).not.toBeNull();
    expect(fallbackHit?.reciterId).toBe(123);

    // Reader verse audio (Reader ID 1 = Mishary) resolves to Listen Mishary (123), NOT Listen 1 (Ibrahim Al-Akdar)
    await saveOfflineSurahAudio(2, 1, "Mishary", [
      { verseKey: "2:1", blob: new Blob(["v1"], { type: "audio/mpeg" }), mimeType: "audio/mpeg" },
    ]);
    const readerToListenHit = await getOfflineFullAudio(2, 123);
    expect(readerToListenHit?.reciterId).toBe(1);
    expect(readerToListenHit?.sourceStore).toBe("reader");
    expect(await getOfflineFullAudio(2, 1)).toBeNull();

    expect(await getOfflineSurahAudio(2, 54)).toBeNull();
    const verseFallback = await getOfflineSurahAudio(2, 54, { allowAnyReciterFallback: true });
    expect(verseFallback?.files).toHaveLength(1);
  });

  it("preserves shared-URL Adhkar audio across categories and deletes cleanly per category", async () => {
    const sharedUrl = "/audio/opendua/OD-075.mp3";
    const morningOnlyUrl = "/audio/opendua/OD-077-1.mp3";

    await saveOfflineAdhkar([
      { id: "m1", category: "morning", audioUrl: sharedUrl },
      { id: "m2", category: "morning", audioUrl: morningOnlyUrl },
      { id: "e1", category: "evening", audioUrl: sharedUrl },
    ]);

    await saveOfflineAdhkarAudio([
      { url: sharedUrl, category: "morning", blob: new Blob(["a"]), mimeType: "audio/mpeg", sizeBytes: 10, downloadedAt: 1 },
      { url: morningOnlyUrl, category: "morning", blob: new Blob(["b"]), mimeType: "audio/mpeg", sizeBytes: 10, downloadedAt: 1 },
    ]);
    await saveOfflineAdhkarAudio([
      { url: sharedUrl, category: "evening", blob: new Blob(["a"]), mimeType: "audio/mpeg", sizeBytes: 10, downloadedAt: 2 },
    ]);

    expect(await isAdhkarCategoryAudioOffline("morning")).toBe(true);
    expect(await isAdhkarCategoryAudioOffline("evening")).toBe(true);

    // Delete morning audio: sharedUrl must stay available for evening!
    await deleteOfflineAdhkarCategoryAudio("morning");
    expect(await isAdhkarCategoryAudioOffline("morning")).toBe(false);
    expect(await isAdhkarCategoryAudioOffline("evening")).toBe(true);

    // Delete full evening category (audio + text)
    await deleteOfflineAdhkarCategory("evening");
    expect(await isAdhkarCategoryAudioOffline("evening")).toBe(false);
    const remainingText = await getOfflineAdhkar();
    expect(remainingText?.some((i) => i.category === "evening")).toBe(false);
    expect(remainingText?.some((i) => i.category === "morning")).toBe(true);

    const summaries = await listOfflineAdhkarByCategory();
    expect(summaries.find((s) => s.category === "evening")).toBeUndefined();
  });

  it("awaits deletion of Surah text, audio, and Mushaf pages in deleteOfflineSurah", async () => {
    await saveOfflineSurahContent(
      114,
      { id: 114, nameArabic: "الناس", nameSimple: "An-Nas", meaning: "Mankind", versesCount: 6, available: true },
      [{ key: "114:1", n: 1, arabic: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ", translations: { sahih_international: "Say..." } }]
    );
    await saveOfflineFullAudio(114, 123, "Mishary", new Blob(["x"], { type: "audio/mpeg" }));
    await saveOfflineMushafPage({ page_number: 604, juz_number: 30, lines: [], surahs: [], verse_keys: [] });

    await deleteOfflineSurah(114, undefined, { deleteMushafPages: [604] });

    expect(await getOfflineSurahContent(114)).toBeNull();
    expect(await getOfflineFullAudio(114, 123)).toBeNull();
    expect(await getOfflineMushafPage(604)).toBeNull();
  });

  it("summarizes downloaded text, audio, mushaf pages, and adhkar via cursor metadata reads", async () => {
    await saveOfflineSurahContent(
      1,
      { id: 1, nameArabic: "الفاتحة", nameSimple: "Al-Fatihah", meaning: "The Opener", versesCount: 7, available: true },
      [{ key: "1:1", n: 1, arabic: "بِسْمِ اللَّهِ", translations: { sahih_international: "In the name of Allah" } }]
    );
    await saveOfflineFullAudio(1, 123, "Mishary Alafasi", new Blob(["full-audio"], { type: "audio/mpeg" }));
    await saveOfflineSurahAudio(2, 1, "Mishary", [
      { verseKey: "2:1", blob: new Blob(["v1"], { type: "audio/mpeg" }), mimeType: "audio/mpeg" },
    ]);
    await saveOfflineMushafPage({
      page_number: 1,
      juz_number: 1,
      lines: [],
      surahs: [{ id: 1, name_simple: "Al-Fatihah", name_arabic: "الفاتحة", name_english: "The Opener", start_page: 1 }],
      verse_keys: ["1:1"],
    });
    await saveOfflineAdhkar([{ id: "m1", category: "morning", audioUrl: "/audio/opendua/OD-001.mp3" }]);
    await saveOfflineAdhkarAudio([
      { url: "/audio/opendua/OD-001.mp3", category: "morning", blob: new Blob(["adhkar"]), mimeType: "audio/mpeg", sizeBytes: 6, downloadedAt: 10 },
    ]);

    const downloads = await listOfflineDownloads();
    expect(downloads.map((d) => d.surah)).toEqual([1, 2]);
    expect(downloads[0]).toMatchObject({
      surah: 1,
      hasText: true,
      hasAudio: true,
      hasMushaf: true,
      mushafPages: [1],
    });
    expect(downloads[1]).toMatchObject({
      surah: 2,
      hasAudio: true,
    });

    const overview = await getOfflineOverview();
    expect(overview.downloads).toHaveLength(2);
    expect(overview.mushafPages).toEqual([1]);
    expect(overview.storageSummary.surahsCount).toBe(1);
    expect(overview.storageSummary.mushafPagesCount).toBe(1);
    expect(overview.storageSummary.adhkarCategoriesCount).toBe(1);
    expect(overview.storageSummary.totalBytes).toBeGreaterThan(0);
  });
});
