import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { TafsirEntry, TafsirInfo } from "@/lib/quran/types";
import {
  TAFSIR_API_VERSION,
  TAFSIR_DISCLAIMER,
  getEnabledTafsirEditions,
  isEditionEnabled,
  isLegacyTafsirId,
  resolveEditionByIdOrSlug,
  type TafsirEditionConfig,
} from "./editions";
import {
  formatTafsirText,
  normalizeEmptyAyahsPayload,
  normalizeRawSurahPayload,
  resolveSurahAyahEntry,
  type RawSurahAyah,
} from "./format";

export const SURAH_VERSE_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
] as const;

export class TafsirStoreError extends Error {
  constructor(
    public code:
      | "bad_request"
      | "edition_disabled"
      | "not_configured"
      | "upstream"
      | "malformed",
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

interface StoredSurahBundle {
  ayahs: RawSurahAyah[];
  emptyAyahs: number[];
}

type CacheStore = {
  cache: Map<string, { value: StoredSurahBundle; expiresAt: number }>;
  inflight: Map<string, Promise<StoredSurahBundle>>;
};

const CACHE_TTL_MS = 24 * 3600_000;
const CACHE_MAX_ENTRIES = 200;

const g = globalThis as unknown as { __tafsirStoreCache?: CacheStore };
const store: CacheStore = (g.__tafsirStoreCache ??= {
  cache: new Map(),
  inflight: new Map(),
});

async function cachedBundle(
  key: string,
  loader: () => Promise<StoredSurahBundle>,
): Promise<StoredSurahBundle> {
  const hit = store.cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  const running = store.inflight.get(key);
  if (running) {
    return running;
  }
  const p = loader()
    .then((value) => {
      store.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
      if (store.cache.size > CACHE_MAX_ENTRIES) {
        const oldestKey = store.cache.keys().next().value;
        if (oldestKey) store.cache.delete(oldestKey);
      }
      return value;
    })
    .finally(() => {
      store.inflight.delete(key);
    });
  store.inflight.set(key, p);
  return p;
}

function parseJsonOrGzip(bytes: Buffer, isGzip: boolean): unknown {
  const raw = isGzip ? zlib.gunzipSync(bytes).toString("utf-8") : bytes.toString("utf-8");
  return JSON.parse(raw) as unknown;
}

function readBundleFromDir(
  baseDir: string,
  version: string,
  slug: string,
  surah: number,
): StoredSurahBundle | null {
  const candidates = [
    path.join(baseDir, version, slug, `${surah}.json.gz`),
    path.join(baseDir, slug, `${surah}.json.gz`),
    path.join(baseDir, version, slug, `${surah}.json`),
    path.join(baseDir, slug, `${surah}.json`),
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) continue;
      const bytes = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
      const parsed = parseJsonOrGzip(bytes, filePath.endsWith(".gz"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as { ayahs?: unknown; verses?: unknown; emptyAyahs?: unknown };
        const ayahs = normalizeRawSurahPayload(obj.ayahs ?? obj.verses ?? parsed);
        const emptyAyahs = normalizeEmptyAyahsPayload(obj.emptyAyahs);
        if (ayahs.length > 0) return { ayahs, emptyAyahs };
      } else {
        const ayahs = normalizeRawSurahPayload(parsed);
        if (ayahs.length > 0) return { ayahs, emptyAyahs: [] };
      }
    } catch {
      // Try next storage location
    }
  }
  return null;
}

function readLegacySnapshot(
  legacyId: "ibn_kathir" | "muyassar",
  surah: number,
  env: Record<string, string | undefined>,
): StoredSurahBundle | null {
  if (/^(1|true|yes)$/i.test(env.QURAN_DISABLE_LOCAL_SNAPSHOT ?? "")) {
    return null;
  }
  const fullPath = path.join(process.cwd(), "data", "quran", "tafsir", legacyId, `${surah}.json.gz`);
  try {
    if (!fs.existsSync(fullPath)) return null;
    const raw = zlib.gunzipSync(fs.readFileSync(fullPath)).toString("utf-8");
    const parsed = JSON.parse(raw) as { verses?: unknown; ayahs?: unknown };
    const ayahs = normalizeRawSurahPayload(parsed.verses ?? parsed.ayahs ?? parsed);
    if (ayahs.length === 0) return null;
    return { ayahs, emptyAyahs: [] };
  } catch {
    return null;
  }
}

async function fetchBundleFromObjectStorage(
  edition: TafsirEditionConfig,
  surah: number,
  env: Record<string, string | undefined>,
): Promise<StoredSurahBundle | null> {
  const baseUrl = env.TAFSIR_STORAGE_BASE_URL?.trim();
  if (!baseUrl) return null;

  const cleanBase = baseUrl.replace(/\/$/, "");
  const token = env.TAFSIR_STORAGE_TOKEN?.trim() || env.BLOB_READ_WRITE_TOKEN?.trim();
  const headers: Record<string, string> = { accept: "application/gzip, application/json" };
  if (token) headers.authorization = `Bearer ${token}`;

  const urls = [
    `${cleanBase}/${edition.version}/${edition.slug}/${surah}.json.gz`,
    `${cleanBase}/${edition.slug}/${surah}.json.gz`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) continue;
      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      const isGz = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
      const parsed = parseJsonOrGzip(buf, isGz);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as { ayahs?: unknown; verses?: unknown; emptyAyahs?: unknown };
        const ayahs = normalizeRawSurahPayload(obj.ayahs ?? obj.verses ?? parsed);
        const emptyAyahs = normalizeEmptyAyahsPayload(obj.emptyAyahs);
        if (ayahs.length > 0) return { ayahs, emptyAyahs };
      } else {
        const ayahs = normalizeRawSurahPayload(parsed);
        if (ayahs.length > 0) return { ayahs, emptyAyahs: [] };
      }
    } catch {
      // Try next URL or fall through
    }
  }
  return null;
}

export type LegacyTafsirLoader = (
  legacyId: "ibn_kathir" | "muyassar",
  surah: number,
) => Promise<{ ayahs: RawSurahAyah[]; emptyAyahs?: number[] }>;

/**
 * Load one surah of one tafsir edition from private local cache, private object storage,
 * legacy local snapshot (backward compatibility), or optional upstream legacy loader.
 */
async function loadSurahTafsir(
  edition: TafsirEditionConfig,
  surah: number,
  env: Record<string, string | undefined>,
  legacyLoader?: LegacyTafsirLoader,
): Promise<StoredSurahBundle> {
  const cacheKey = `tafsir:${edition.version}:${edition.slug}:${surah}`;
  return cachedBundle(cacheKey, async () => {
    const privateDir =
      env.TAFSIR_DATA_DIR?.trim() || path.join(process.cwd(), ".cache", "tafsir");
    const fromPrivateDir = readBundleFromDir(privateDir, edition.version, edition.slug, surah);
    if (fromPrivateDir) return fromPrivateDir;

    const fromStorage = await fetchBundleFromObjectStorage(edition, surah, env);
    if (fromStorage) return fromStorage;

    if (edition.legacyId) {
      const fromLegacySnap = readLegacySnapshot(edition.legacyId, surah, env);
      if (fromLegacySnap) return fromLegacySnap;

      if (legacyLoader) {
        const loaded = await legacyLoader(edition.legacyId, surah);
        if (loaded.ayahs.length > 0) {
          return {
            ayahs: normalizeRawSurahPayload(loaded.ayahs),
            emptyAyahs: loaded.emptyAyahs ?? [],
          };
        }
      }
    }

    throw new TafsirStoreError(
      "not_configured",
      `${edition.name} (${edition.slug}) has not been synced to private storage yet. Run scripts/fetch-tafsir.ts to populate it.`,
      503,
    );
  });
}

export function editionConfigToInfo(edition: TafsirEditionConfig, useLegacyId = false): TafsirInfo {
  return {
    id: useLegacyId && edition.legacyId ? edition.legacyId : edition.slug,
    slug: edition.slug,
    name: edition.name,
    nativeName: edition.nativeName,
    author: edition.author,
    eraHijri: edition.eraHijri,
    language: edition.language,
    dir: edition.dir,
    langCode: edition.langCode,
    method: edition.method,
    note: edition.note,
    ...(edition.cautionNote ? { cautionNote: edition.cautionNote } : {}),
    sourceUrl: edition.sourceUrl,
    sourceName: edition.sourceName,
    licenseStatus: edition.licenseStatus,
    version: edition.version,
  };
}

/**
 * List tafsir editions currently enabled. When unverified editions are disabled, returns
 * pre-existing legacy editions (`ibn_kathir`, `muyassar`) enriched with About This Tafsir metadata.
 */
export function listAvailableTafsirEditions(
  env: Record<string, string | undefined> = process.env,
): { tafsirs: TafsirInfo[]; version: string; unverifiedEnabled: boolean; disclaimer: string } {
  const enabledVetted = getEnabledTafsirEditions(env);
  if (enabledVetted.length > 0) {
    return {
      tafsirs: enabledVetted.map((e) => editionConfigToInfo(e, false)),
      version: TAFSIR_API_VERSION,
      unverifiedEnabled: true,
      disclaimer: TAFSIR_DISCLAIMER,
    };
  }

  // Fallback when UNVERIFIED feature flag is OFF: expose only pre-existing legacy editions
  const legacyOnly = ["ibn_kathir", "muyassar"]
    .map((id) => resolveEditionByIdOrSlug(id))
    .filter((e): e is TafsirEditionConfig => Boolean(e))
    .map((e) => editionConfigToInfo(e, true));

  return {
    tafsirs: legacyOnly,
    version: TAFSIR_API_VERSION,
    unverifiedEnabled: false,
    disclaimer: TAFSIR_DISCLAIMER,
  };
}

/**
 * Resolve, load, range-detect, sanitize, and format a single ayah's tafsir commentary.
 */
export async function getFormattedTafsirEntry(
  idOrSlug: string,
  surah: number,
  ayah: number,
  options?: {
    env?: Record<string, string | undefined>;
    legacyLoader?: LegacyTafsirLoader;
  },
): Promise<TafsirEntry> {
  const env = options?.env ?? process.env;
  const edition = resolveEditionByIdOrSlug(idOrSlug);
  if (!edition) {
    throw new TafsirStoreError(
      "bad_request",
      `Invalid or unsupported tafsir edition '${idOrSlug}'.`,
      400,
    );
  }

  if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
    throw new TafsirStoreError("bad_request", "Surah must be an integer between 1 and 114.", 400);
  }

  const verseCount = SURAH_VERSE_COUNTS[surah - 1];
  if (!Number.isInteger(ayah) || ayah < 1 || ayah > verseCount) {
    throw new TafsirStoreError(
      "bad_request",
      `Ayah ${ayah} out of range for surah ${surah} (total verses: ${verseCount}).`,
      400,
    );
  }

  const requestedViaLegacy = isLegacyTafsirId(idOrSlug);
  if (!requestedViaLegacy && !isEditionEnabled(edition, env)) {
    throw new TafsirStoreError(
      "edition_disabled",
      `Edition '${edition.slug}' is disabled pending license verification.`,
      403,
    );
  }

  const bundle = await loadSurahTafsir(edition, surah, env, options?.legacyLoader);
  const resolved = resolveSurahAyahEntry(bundle.ayahs, bundle.emptyAyahs, ayah, verseCount);
  const formatted = formatTafsirText(resolved.rawText, edition.language);

  const paragraphs = formatted.blocks
    .filter((b) => b.type !== "divider")
    .map((b) => (b.type === "list" ? b.items.map((i) => `• ${i.text}`).join("\n") : b.text));

  return {
    tafsir: requestedViaLegacy ? idOrSlug : edition.slug,
    slug: edition.slug,
    version: edition.version,
    surah,
    ayah,
    language: edition.language,
    dir: edition.dir,
    range: resolved.range,
    primaryAyah: resolved.primaryAyah,
    isCoveredByOtherAyah: resolved.isCoveredByOtherAyah,
    paragraphs,
    blocks: formatted.blocks,
    footnotes: formatted.footnotes,
    plainText: formatted.plainText,
    edition: editionConfigToInfo(edition, requestedViaLegacy),
    disclaimer: TAFSIR_DISCLAIMER,
  };
}
