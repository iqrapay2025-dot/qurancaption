import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "quran");
const SURAHS_DIR = path.join(OUT_DIR, "surahs");
const TAJWEED_DIR = path.join(OUT_DIR, "tajweed");

const BASE = (process.env.UMMAH_API_BASE_URL || "https://ummahapi.com").replace(/\/$/, "");
const API_KEY = process.env.UMMAH_API_KEY?.trim();
const FORCE = process.argv.includes("--force");

const SURAH_VERSE_COUNTS = [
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
];

const TRANSLATION_META = {
  sahih_international: { name: "Sahih International", author: "Saheeh International", language: "english" },
  pickthall: { name: "Pickthall", author: "Marmaduke Pickthall", language: "english" },
  yusuf_ali: { name: "Yusuf Ali", author: "Abdullah Yusuf Ali", language: "english" },
  urdu: { name: "Urdu", author: "", language: "urdu" },
  turkish: { name: "Turkish", author: "", language: "turkish" },
  indonesian: { name: "Indonesian", author: "", language: "indonesian" },
  french: { name: "French", author: "", language: "french" },
  german: { name: "German", author: "", language: "german" },
  bengali: { name: "Bengali", author: "", language: "bengali" },
  spanish: { name: "Spanish", author: "", language: "spanish" },
  malay: { name: "Malay", author: "", language: "malay" },
  bosnian: { name: "Bosnian", author: "", language: "bosnian" },
};

const ALLOWED_TAFSIR_IDS = new Set(["ibn_kathir", "muyassar"]);
const TRANSLITERATION_KEY = "transliteration";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

function parseRetryAfter(res) {
  const v = Number(res.headers.get("retry-after") ?? res.headers.get("ratelimit-reset"));
  return Number.isFinite(v) && v > 0 ? Math.ceil(v) : undefined;
}

async function fetchUmmah(apiPath, query = {}) {
  const url = new URL(`${BASE}/api${apiPath}`);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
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

function parseTajweedSegments(arabicHtml) {
  const html = arabicHtml.replace(/<span class=end>[^<]*<\/span>/g, "").trim();
  const segs = [];
  let last = 0;
  const push = (t, rule) => {
    const clean = t.replace(/<[^>]*>/g, "");
    if (clean) segs.push(rule ? [clean, rule] : [clean]);
  };
  for (const m of html.matchAll(/<tajweed class=["']?([a-z0-9_-]+)["']?>([^<]*)<\/tajweed>/g)) {
    push(html.slice(last, m.index));
    push(m[2], m[1]);
    last = m.index + m[0].length;
  }
  push(html.slice(last));
  return segs;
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
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(SURAHS_DIR, { recursive: true });
  fs.mkdirSync(TAJWEED_DIR, { recursive: true });

  // Step A: chapters.json
  const chaptersPath = path.join(OUT_DIR, "chapters.json");
  if (FORCE || !fs.existsSync(chaptersPath)) {
    console.log("[snapshot-quran] Fetching chapters...");
    const d = await fetchUmmah("/quran/surahs");
    if (!Array.isArray(d.surahs) || d.surahs.length !== 114) {
      throw new Error(`Expected 114 surahs, got ${d.surahs?.length}`);
    }
    const chapters = d.surahs.map((s) => {
      if (!Number.isInteger(s.number) || typeof s.name_arabic !== "string" || !Number.isInteger(s.verses_count)) {
        throw new Error(`Invalid chapter entry: ${JSON.stringify(s)}`);
      }
      return {
        id: s.number,
        nameArabic: s.name_arabic,
        nameSimple: s.name_english,
        meaning: s.name_translation ?? "",
        versesCount: s.verses_count,
        available: true,
      };
    });
    writeAtomic(chaptersPath, JSON.stringify({ chapters }));
    console.log(`[snapshot-quran] Wrote chapters.json (${chapters.length} chapters)`);
  }

  // Step B: translations.json
  const translationsPath = path.join(OUT_DIR, "translations.json");
  if (FORCE || !fs.existsSync(translationsPath)) {
    console.log("[snapshot-quran] Fetching translations catalog...");
    const d = await fetchUmmah("/quran");
    if (!Array.isArray(d.translations_available)) {
      throw new Error("Expected translations_available array");
    }
    const translations = d.translations_available
      .filter((k) => typeof k === "string")
      .map((k) => ({
        id: k,
        ...(TRANSLATION_META[k] ?? { name: k.replace(/_/g, " "), author: "", language: "other" }),
      }));
    if (translations.length === 0) {
      throw new Error("No translations returned");
    }
    const attribution = typeof d.attribution === "string" ? d.attribution : null;
    writeAtomic(translationsPath, JSON.stringify({ translations, attribution }));
    console.log(`[snapshot-quran] Wrote translations.json (${translations.length} translations)`);
  }

  // Step C: tafsirs.json
  const tafsirsPath = path.join(OUT_DIR, "tafsirs.json");
  if (FORCE || !fs.existsSync(tafsirsPath)) {
    console.log("[snapshot-quran] Fetching tafsirs catalog...");
    const d = await fetchUmmah("/tafsir");
    if (!Array.isArray(d.tafasir) || d.tafasir.length === 0) {
      throw new Error("Expected tafasir array");
    }
    const tafsirs = d.tafasir
      .filter((t) => typeof t.key === "string" && ALLOWED_TAFSIR_IDS.has(t.key))
      .map((t) => ({
        id: t.key,
        name: t.name,
        language: t.language,
        ...(typeof t.author === "string" && t.author.trim() ? { author: t.author.trim() } : {}),
      }));
    if (tafsirs.length === 0) {
      throw new Error("No allowed tafsirs found");
    }
    writeAtomic(tafsirsPath, JSON.stringify({ tafsirs }));
    console.log(`[snapshot-quran] Wrote tafsirs.json (${tafsirs.length} tafsirs)`);
  }

  // Step C2: reciters.json
  const recitersPath = path.join(OUT_DIR, "reciters.json");
  if (FORCE || !fs.existsSync(recitersPath)) {
    console.log("[snapshot-quran] Fetching reciters catalog...");
    const d = await fetchUmmah("/quran/reciters");
    if (!Array.isArray(d.reciters) || d.reciters.length === 0) {
      throw new Error("Expected reciters array");
    }
    const reciters = d.reciters.map((r) => ({
      id: r.id,
      name: r.name,
      nameArabic: r.name_arabic ?? null,
      style: r.style ?? null,
    }));
    writeAtomic(recitersPath, JSON.stringify({ reciters }));
    console.log(`[snapshot-quran] Wrote reciters.json (${reciters.length} reciters)`);
  }

  // Step D: surahs/<1..114>.json.gz
  const surahIds = Array.from({ length: 114 }, (_, i) => i + 1);
  let surahsDone = 0;
  let surahsSkipped = 0;
  await runPool(surahIds, 4, async (surah) => {
    const outPath = path.join(SURAHS_DIR, `${surah}.json.gz`);
    if (!FORCE && fs.existsSync(outPath)) {
      surahsSkipped++;
      return;
    }
    const expectedCount = SURAH_VERSE_COUNTS[surah - 1];
    const d = await fetchUmmah(`/quran/surah/${surah}`, { script: "uthmani" });
    if (!Array.isArray(d.verses) || d.verses.length !== expectedCount) {
      throw new Error(`Surah ${surah}: expected ${expectedCount} verses, got ${d.verses?.length}`);
    }
    const verses = d.verses.map((v) => {
      if (typeof v.verse_key !== "string" || !Number.isInteger(v.ayah) || typeof v.arabic !== "string" || !isObj(v.translations)) {
        throw new Error(`Surah ${surah}: invalid verse object`);
      }
      const translations = {};
      for (const [k, t] of Object.entries(v.translations)) {
        if (typeof t === "string") translations[k] = t.replace(/\s+/g, " ").trim();
      }
      if (typeof v.transliteration === "string") {
        translations[TRANSLITERATION_KEY] = v.transliteration;
      }
      return {
        key: v.verse_key,
        n: v.ayah,
        arabic: v.arabic,
        translations,
      };
    });
    const gz = zlib.gzipSync(JSON.stringify(verses), { level: 9 });
    writeAtomic(outPath, gz);
    surahsDone++;
    if ((surahsDone + surahsSkipped) % 20 === 0 || surah === 114) {
      console.log(`[snapshot-quran] Surahs progress: ${surahsDone + surahsSkipped}/114`);
    }
  });
  console.log(`[snapshot-quran] Surahs complete: ${surahsDone} fetched, ${surahsSkipped} cached`);

  // Step E: tajweed/<1..114>.json.gz
  let tajweedDone = 0;
  let tajweedSkipped = 0;
  await runPool(surahIds, 4, async (surah) => {
    const outPath = path.join(TAJWEED_DIR, `${surah}.json.gz`);
    if (!FORCE && fs.existsSync(outPath)) {
      tajweedSkipped++;
      return;
    }
    const expectedCount = SURAH_VERSE_COUNTS[surah - 1];
    const d = await fetchUmmah(`/quran/surah/${surah}`, { script: "tajweed" });
    if (!Array.isArray(d.verses) || d.verses.length !== expectedCount) {
      throw new Error(`Tajweed surah ${surah}: expected ${expectedCount} verses, got ${d.verses?.length}`);
    }
    const outObj = {};
    for (const v of d.verses) {
      if (typeof v.verse_key !== "string" || typeof v.arabic !== "string") {
        throw new Error(`Tajweed surah ${surah}: invalid verse object`);
      }
      const segs = parseTajweedSegments(v.arabic);
      if (segs.length === 0) {
        throw new Error(`Tajweed surah ${surah} ${v.verse_key}: empty segments`);
      }
      outObj[v.verse_key] = segs;
    }
    if (Object.keys(outObj).length !== expectedCount) {
      throw new Error(`Tajweed surah ${surah}: key count mismatch`);
    }
    const gz = zlib.gzipSync(JSON.stringify(outObj), { level: 9 });
    writeAtomic(outPath, gz);
    tajweedDone++;
    if ((tajweedDone + tajweedSkipped) % 20 === 0 || surah === 114) {
      console.log(`[snapshot-quran] Tajweed progress: ${tajweedDone + tajweedSkipped}/114`);
    }
  });
  console.log(`[snapshot-quran] Tajweed complete: ${tajweedDone} fetched, ${tajweedSkipped} cached`);

  const bytes = measureDirBytes(OUT_DIR);
  console.log(`[snapshot-quran] Total data/quran size: ${(bytes / (1024 * 1024)).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error("[snapshot-quran] Fatal:", err);
  process.exit(1);
});
