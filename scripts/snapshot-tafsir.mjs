import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const TAFSIR_ROOT = path.join(ROOT, "data", "quran", "tafsir");

const BASE = (process.env.UMMAH_API_BASE_URL || "https://ummahapi.com").replace(/\/$/, "");
const API_KEY = process.env.UMMAH_API_KEY?.trim();
const FORCE = process.argv.includes("--force");

const TAFSIR_IDS = ["ibn_kathir", "muyassar"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

function parseRetryAfter(res) {
  const v = Number(res.headers.get("retry-after") ?? res.headers.get("ratelimit-reset"));
  return Number.isFinite(v) && v > 0 ? Math.ceil(v) : undefined;
}

async function fetchUmmah(apiPath) {
  const url = new URL(`${BASE}/api${apiPath}`);
  const headers = {
    accept: "application/json",
    "User-Agent": "QuranCaptionStudio-Snapshot/1.0",
  };
  if (API_KEY) headers["X-API-Key"] = API_KEY;

  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      lastErr = err;
      await sleep(750 * (attempt + 1));
      continue;
    }

    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      const retrySec = res.status === 429 ? parseRetryAfter(res) : undefined;
      const wait = Math.min((retrySec ?? 2 ** attempt) * 1000, 8000) + Math.random() * 300;
      await sleep(wait);
      continue;
    }

    if (res.status === 404) {
      return null;
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    const body = await res.json();
    if (!isObj(body) || body.success !== true || !isObj(body.data)) {
      throw new Error(`Malformed response shape for ${url}`);
    }
    return body.data;
  }

  throw lastErr || new Error(`Failed after 4 attempts for ${url}`);
}

function writeAtomic(filePath, content) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, content);
  fs.renameSync(tmpPath, filePath);
}

async function runPool(items, concurrency, fn) {
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = items[index++];
      await fn(current);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
}

function measureDirBytes(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += measureDirBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

async function main() {
  for (const id of TAFSIR_IDS) {
    fs.mkdirSync(path.join(TAFSIR_ROOT, id), { recursive: true });
  }

  const tasks = [];
  for (const tafsirId of TAFSIR_IDS) {
    for (let surah = 1; surah <= 114; surah++) {
      tasks.push({ tafsirId, surah });
    }
  }

  let done = 0;
  let skipped = 0;

  await runPool(tasks, 4, async ({ tafsirId, surah }) => {
    const outPath = path.join(TAFSIR_ROOT, tafsirId, `${surah}.json.gz`);
    if (!FORCE && fs.existsSync(outPath)) {
      skipped++;
      return;
    }

    const d = await fetchUmmah(`/tafsir/${tafsirId}/surah/${surah}`);
    if (!d) {
      skipped++;
      console.warn(`[snapshot-tafsir] Upstream 404 for ${tafsirId}/surah/${surah}, skipped.`);
      return;
    }
    if (!isObj(d.tafsir) || typeof d.tafsir.language !== "string" || !Array.isArray(d.verses) || d.verses.length === 0) {
      throw new Error(`Tafsir ${tafsirId} surah ${surah}: invalid payload`);
    }

    for (const v of d.verses) {
      if (!isObj(v) || !Number.isInteger(v.ayah) || typeof v.text !== "string") {
        throw new Error(`Tafsir ${tafsirId} surah ${surah}: invalid verse entry`);
      }
    }

    const payload = {
      language: d.tafsir.language,
      verses: d.verses.map((v) => ({
        verse_key: v.verse_key,
        ayah: v.ayah,
        text: v.text,
      })),
    };

    const gz = zlib.gzipSync(JSON.stringify(payload), { level: 9 });
    writeAtomic(outPath, gz);
    done++;

    const totalCompleted = done + skipped;
    if (totalCompleted % 25 === 0 || totalCompleted === tasks.length) {
      console.log(`[snapshot-tafsir] Progress: ${totalCompleted}/${tasks.length}`);
    }
  });

  const bytes = measureDirBytes(TAFSIR_ROOT);
  console.log(
    `[snapshot-tafsir] Complete: ${done} fetched, ${skipped} cached. Total data/quran/tafsir size: ${(bytes / (1024 * 1024)).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error("[snapshot-tafsir] Fatal:", err);
  process.exit(1);
});
