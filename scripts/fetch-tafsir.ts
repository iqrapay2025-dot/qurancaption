/**
 * Private Tafsir Fetcher — downloads ONLY the 8 approved editions from spa5k/tafsir_api@v1.2.3
 * into gitignored private local storage (`.cache/tafsir/`) and/or private Vercel Blob storage.
 *
 * Usage:
 *   node scripts/fetch-tafsir.ts --dry-run
 *   node scripts/fetch-tafsir.ts
 *   node scripts/fetch-tafsir.ts --edition=en-tafisr-ibn-kathir --surah=2
 *   node scripts/fetch-tafsir.ts --upload=blob
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const PINNED_VERSION = "v1.2.3";
export const UPSTREAM_BASE_URL = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@${PINNED_VERSION}/tafsir`;

export const APPROVED_SLUGS = [
  "en-tafisr-ibn-kathir",
  "tafsir-al-jalalayn",
  "ar-tafsir-ibn-kathir",
  "ar-tafsir-al-tabari",
  "ar-tafsir-al-baghawi",
  "ar-tafseer-al-qurtubi",
  "ar-tafsir-as-saadi",
  "ar-tafsir-muyassar",
] as const;

type ApprovedSlug = (typeof APPROVED_SLUGS)[number];

interface RawAyahItem {
  surah: number;
  ayah: number;
  text: string;
}

interface NormalizedSurahBundle {
  version: string;
  slug: string;
  surah: number;
  ayahs: RawAyahItem[];
  emptyAyahs: number[];
}

function getArgValue(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(`--${flag}`);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonWithRetry(url: string, allow404 = false): Promise<unknown | null> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          "User-Agent": "AayahStudio-TafsirSync/1.0",
        },
        signal: AbortSignal.timeout(25_000),
      });
      if (allow404 && res.status === 404) {
        return null;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await sleep(750 * 2 ** attempt);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${url}`);
      }
      return (await res.json()) as unknown;
    } catch (err) {
      lastError = err;
      if (attempt < 3) {
        await sleep(600 * (attempt + 1));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${url}`);
}

function normalizeSurahItems(raw: unknown, surah: number): RawAyahItem[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { ayahs?: unknown }).ayahs)
      ? (raw as { ayahs: unknown[] }).ayahs
      : [];

  return arr
    .filter(
      (x): x is { surah?: number; ayah: number; text: string } =>
        Boolean(x) &&
        typeof x === "object" &&
        Number.isInteger((x as { ayah?: unknown }).ayah) &&
        typeof (x as { text?: unknown }).text === "string",
    )
    .map((x) => ({
      surah: Number.isInteger(x.surah) ? (x.surah as number) : surah,
      ayah: x.ayah,
      text: x.text,
    }))
    .sort((a, b) => a.ayah - b.ayah);
}

function normalizeEmptyAyahs(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<number>();
  for (const item of raw) {
    if (typeof item === "number" && Number.isInteger(item) && item > 0) {
      out.add(item);
    } else if (item && typeof item === "object" && Number.isInteger((item as { ayah?: unknown }).ayah)) {
      const a = (item as { ayah: number }).ayah;
      if (a > 0) out.add(a);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

async function uploadToVercelBlob(
  pathname: string,
  gzBytes: Buffer,
  token: string,
): Promise<string> {
  const res = await fetch(`https://blob.vercel-storage.com/${pathname}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/gzip",
      "x-api-version": "7",
      "x-add-random-suffix": "0",
      "x-allow-overwrite": "1",
    },
    body: new Uint8Array(gzBytes),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Blob upload failed (${res.status}) for ${pathname}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as { url?: string };
  return data.url ?? pathname;
}

function writeAtomic(filePath: string, data: Buffer): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
}

async function runPool<T>(items: readonly T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const item = items[cursor++];
      await fn(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
}

async function main(): Promise<void> {
  const dryRun = hasFlag("dry-run");
  const force = hasFlag("force");
  const editionFilter = getArgValue("edition");
  const surahFilterStr = getArgValue("surah");
  const outRoot = path.resolve(process.cwd(), getArgValue("out") || path.join(".cache", "tafsir"));
  const uploadMode = getArgValue("upload");

  const slugs: ApprovedSlug[] = editionFilter
    ? APPROVED_SLUGS.filter((s) => s === editionFilter)
    : [...APPROVED_SLUGS];

  if (slugs.length === 0) {
    throw new Error(
      `Unsupported edition '${editionFilter}'. Allowed slugs: ${APPROVED_SLUGS.join(", ")}`,
    );
  }

  const surahs: number[] = [];
  if (surahFilterStr) {
    const n = Number(surahFilterStr);
    if (!Number.isInteger(n) || n < 1 || n > 114) {
      throw new Error(`Invalid --surah value '${surahFilterStr}'. Must be 1..114.`);
    }
    surahs.push(n);
  } else {
    for (let s = 1; s <= 114; s++) surahs.push(s);
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (uploadMode === "blob" && !blobToken && !dryRun) {
    throw new Error("BLOB_READ_WRITE_TOKEN is required when running with --upload=blob.");
  }

  const tasks: { slug: ApprovedSlug; surah: number }[] = [];
  for (const slug of slugs) {
    for (const surah of surahs) {
      tasks.push({ slug, surah });
    }
  }

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          version: PINNED_VERSION,
          upstreamBaseUrl: UPSTREAM_BASE_URL,
          outRoot,
          uploadMode: uploadMode ?? "local-only",
          editions: slugs,
          surahCount: surahs.length,
          totalRequests: tasks.length * 2,
        },
        null,
        2,
      ),
    );
    return;
  }

  let completed = 0;
  let skipped = 0;
  let rawBytes = 0;
  let gzBytes = 0;

  await runPool(tasks, 6, async ({ slug, surah }) => {
    const destPath = path.join(outRoot, PINNED_VERSION, slug, `${surah}.json.gz`);
    let bufferToUpload: Buffer | null = null;

    if (!force && fs.existsSync(destPath)) {
      skipped++;
      if (uploadMode === "blob") {
        bufferToUpload = fs.readFileSync(destPath);
      }
    } else {
      const [rawSurah, rawEmpty] = await Promise.all([
        fetchJsonWithRetry(`${UPSTREAM_BASE_URL}/${slug}/${surah}.json`, false),
        fetchJsonWithRetry(`${UPSTREAM_BASE_URL}/${slug}/${surah}/empty_ayahs.json`, true),
      ]);

      const bundle: NormalizedSurahBundle = {
        version: PINNED_VERSION,
        slug,
        surah,
        ayahs: normalizeSurahItems(rawSurah, surah),
        emptyAyahs: normalizeEmptyAyahs(rawEmpty),
      };

      const jsonBuf = Buffer.from(JSON.stringify(bundle), "utf-8");
      const compressed = zlib.gzipSync(jsonBuf, { level: 9 });
      writeAtomic(destPath, compressed);

      rawBytes += jsonBuf.byteLength;
      gzBytes += compressed.byteLength;
      bufferToUpload = compressed;
      completed++;
    }

    if (uploadMode === "blob" && blobToken && bufferToUpload) {
      const blobPath = `private-tafsir/${PINNED_VERSION}/${slug}/${surah}.json.gz`;
      await uploadToVercelBlob(blobPath, bufferToUpload, blobToken);
    }

    const processed = completed + skipped;
    if (processed % 50 === 0 || processed === tasks.length) {
      console.log(
        `[fetch-tafsir] ${processed}/${tasks.length} processed (fetched=${completed}, cached=${skipped})`,
      );
    }
  });

  console.log(
    `[fetch-tafsir] Done. fetched=${completed}, skipped=${skipped}, rawMB=${(rawBytes / 1048576).toFixed(2)}, gzipMB=${(gzBytes / 1048576).toFixed(2)}. Store path: ${outRoot}`,
  );
}

const isEntrypoint =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("/scripts/fetch-tafsir.ts");

if (isEntrypoint) {
  main().catch((err) => {
    console.error("[fetch-tafsir] Fatal error:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
