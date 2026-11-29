import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "mushaf");
const PAGES_DIR = path.join(OUT_DIR, "pages");
const FORCE = process.argv.includes("--force");

const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 122, 142, 162, 182,
  202, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

function getJuzByPage(page) {
  for (let i = JUZ_START_PAGES.length - 1; i >= 0; i--) {
    if (page >= JUZ_START_PAGES[i]) return i + 1;
  }
  return 1;
}

function loadSurahsMeta() {
  const dataTs = fs.readFileSync(path.join(ROOT, "src", "lib", "mushaf", "data.ts"), "utf-8");
  const startMarker = "export const SURAHS_META: SurahMeta[] = ";
  const startIdx = dataTs.indexOf(startMarker);
  if (startIdx === -1) throw new Error("Could not locate SURAHS_META in src/lib/mushaf/data.ts");
  const eqIdx = dataTs.indexOf("=", startIdx);
  const arrayStart = dataTs.indexOf("[", eqIdx);
  const endIdx = dataTs.indexOf("];", arrayStart);
  if (endIdx === -1) throw new Error("Could not locate end of SURAHS_META array");
  const rawJson = dataTs.slice(arrayStart, endIdx + 1);
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed) || parsed.length !== 114) {
    throw new Error(`Expected 114 entries in SURAHS_META, got ${parsed?.length}`);
  }
  return parsed;
}

const TAJWEED_COLOR_BY_CLASS = new Map([
  ["ghunnah", "#22c55e"],
  ["ikhafa", "#f472b6"],
  ["ikhafa_shafawi", "#f472b6"],
  ["idgham_ghunnah", "#a78bfa"],
  ["idgham_wo_ghunnah", "#a78bfa"],
  ["idgham_shafawi", "#a78bfa"],
  ["idgham_mutajanisayn", "#a78bfa"],
  ["idgham_mutaqaribayn", "#a78bfa"],
  ["iqlab", "#22d3ee"],
  ["qalaqah", "#60a5fa"],
  ["madda_normal", "#fb923c"],
  ["madda_permissible", "#facc15"],
  ["madda_obligatory", "#f87171"],
  ["madda_necessary", "#dc2626"],
  ["ham_wasl", "#9ca3af"],
  ["slnt", "#9ca3af"],
  ["laam_shamsiyah", "#9ca3af"],
]);

const COMBINING_MARKS_REGEX = /^[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED]+/;

function parseVerseTajweed(textUthmaniTajweed) {
  const clean = textUthmaniTajweed.replace(/<span class=end>[^<]*<\/span>/g, "").trim();
  let inTag = false;
  const wordStrings = [];
  let cur = "";
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === "<") inTag = true;
    if (c === ">") {
      inTag = false;
      cur += c;
      continue;
    }
    if (!inTag && /\s/.test(c)) {
      if (cur.trim()) wordStrings.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  if (cur.trim()) wordStrings.push(cur.trim());

  return wordStrings.map((wStr) => {
    const segs = [];
    let last = 0;
    const re = /<tajweed class=["']?([a-z0-9_-]+)["']?>([^<]*)<\/tajweed>/g;
    let m;
    while ((m = re.exec(wStr)) !== null) {
      if (m.index > last) {
        const plain = wStr.slice(last, m.index).replace(/<[^>]*>/g, "");
        if (plain) segs.push({ text: plain });
      }
      const rule = m[1];
      const text = m[2];
      const color = TAJWEED_COLOR_BY_CLASS.get(rule);
      segs.push({ text, rule, color });
      last = m.index + m[0].length;
    }
    if (last < wStr.length) {
      const plain = wStr.slice(last).replace(/<[^>]*>/g, "");
      if (plain) segs.push({ text: plain });
    }

    for (let i = 0; i < segs.length; i++) {
      segs[i].text = segs[i].text.replace(/\u0672/g, "\u0640\u0670");
    }

    for (let i = 1; i < segs.length; i++) {
      const match = segs[i].text.match(COMBINING_MARKS_REGEX);
      if (match) {
        segs[i - 1].text += match[0];
        segs[i].text = segs[i].text.slice(match[0].length);
      }
    }

    for (let i = 1; i < segs.length; i++) {
      if (segs[i].text.startsWith("\u0653") && /[\u0627\u0649\u0648\u064A]$/.test(segs[i - 1].text)) {
        segs[i - 1].text += "\u0653";
        segs[i].text = segs[i].text.slice(1);
      }
    }

    return segs.filter((s) => s.text.length > 0);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseRetryAfter(res) {
  const v = Number(res.headers.get("retry-after") ?? res.headers.get("ratelimit-reset"));
  return Number.isFinite(v) && v > 0 ? Math.ceil(v) : undefined;
}

async function fetchJsonWithRetry(url, required = true) {
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "QuranCaptionStudio-Snapshot/1.0",
        },
        signal: AbortSignal.timeout(30_000),
      });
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
      if (!required) return null;
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  }

  if (!required) return null;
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
  const SURAHS_META = loadSurahsMeta();
  const surahById = new Map(SURAHS_META.map((s) => [s.id, s]));

  fs.mkdirSync(PAGES_DIR, { recursive: true });

  const pages = Array.from({ length: 604 }, (_, i) => i + 1);
  let done = 0;
  let skipped = 0;

  await runPool(pages, 6, async (page) => {
    const outPath = path.join(PAGES_DIR, `${page}.json.gz`);
    if (!FORCE && fs.existsSync(outPath)) {
      skipped++;
      return;
    }

    const url = `https://api.quran.com/api/v4/verses/by_page/${page}?words=true&word_fields=code_v2,text_qpc_hafs,text_uthmani,audio_url&mushaf=1`;
    const tajweedUrl = `https://api.quran.com/api/v4/quran/verses/uthmani_tajweed?page_number=${page}`;

    const [data, tajData] = await Promise.all([
      fetchJsonWithRetry(url, true),
      fetchJsonWithRetry(tajweedUrl, true),
    ]);

    const verses = data?.verses || [];
    if (!Array.isArray(verses) || verses.length === 0) {
      throw new Error(`Page ${page}: no verses returned`);
    }

    const verseTajweedMap = new Map();
    if (Array.isArray(tajData?.verses)) {
      for (const tv of tajData.verses) {
        if (typeof tv.verse_key === "string" && typeof tv.text_uthmani_tajweed === "string") {
          verseTajweedMap.set(tv.verse_key, parseVerseTajweed(tv.text_uthmani_tajweed));
        }
      }
    }

    const totalLines = page === 1 || page === 2 ? 8 : 15;
    const wordsByLine = new Map();
    const verseKeysSet = new Set();
    const surahsOnPage = new Map();

    for (const v of verses) {
      verseKeysSet.add(v.verse_key);
      const surahId = parseInt(v.verse_key.split(":")[0], 10);
      if (!surahsOnPage.has(surahId)) {
        const meta = surahById.get(surahId);
        if (meta) {
          surahsOnPage.set(surahId, {
            id: meta.id,
            name_arabic: meta.name_arabic,
            name_english: meta.name_english,
            name_simple: meta.name_simple,
            start_page: meta.start_page,
          });
        }
      }

      const verseTajweed = verseTajweedMap.get(v.verse_key);

      for (const w of v.words || []) {
        const lineNum = w.line_number;
        if (!wordsByLine.has(lineNum)) wordsByLine.set(lineNum, []);

        const [sStr, aStr] = v.verse_key.split(":");
        const sPad = sStr.padStart(3, "0");
        const aPad = aStr.padStart(3, "0");
        const pPad = String(w.position).padStart(3, "0");
        const audioUrl = w.audio_url || `wbw/${sPad}_${aPad}_${pPad}.mp3`;

        const wordTajweed =
          verseTajweed && w.char_type_name === "word" && verseTajweed[w.position - 1]
            ? verseTajweed[w.position - 1]
            : undefined;

        wordsByLine.get(lineNum).push({
          id: w.id,
          position: w.position,
          verse_key: v.verse_key,
          page_number: w.page_number,
          line_number: w.line_number,
          code_v2: w.code_v2,
          text_qpc_hafs: w.text_qpc_hafs,
          text_uthmani: w.text_uthmani,
          char_type_name: w.char_type_name,
          audio_url: audioUrl,
          translation: w.translation,
          transliteration: w.transliteration,
          tajweed: wordTajweed,
        });
      }
    }

    const headerLines = new Map();
    const bismillahLines = new Set();

    verses
      .filter((v) => v.verse_number === 1)
      .forEach((v) => {
        const surahId = parseInt(v.verse_key.split(":")[0], 10);
        const firstWord = v.words && v.words[0];
        const firstWordLine = firstWord ? firstWord.line_number : 1;

        if (surahId === 1) {
          headerLines.set(1, 1);
        } else if (surahId === 9) {
          headerLines.set(firstWordLine - 1, surahId);
        } else {
          headerLines.set(firstWordLine - 2, surahId);
          bismillahLines.add(firstWordLine - 1);
        }
      });

    const lines = [];
    for (let i = 1; i <= totalLines; i++) {
      if (headerLines.has(i)) {
        const surahId = headerLines.get(i);
        const meta = surahById.get(surahId);
        lines.push({
          line_number: i,
          type: "surah_header",
          surah_number: surahId,
          surah_name_arabic: meta?.name_arabic,
          surah_name_english: meta?.name_english,
          surah_name_simple: meta?.name_simple,
          ayah_count: meta?.verses_count,
          revelation_place: meta?.revelation_place,
        });
      } else if (bismillahLines.has(i)) {
        lines.push({
          line_number: i,
          type: "bismillah",
        });
      } else {
        const words = wordsByLine.get(i) || [];
        lines.push({
          line_number: i,
          type: "text",
          words,
        });
      }
    }

    const result = {
      page_number: page,
      juz_number: getJuzByPage(page),
      lines,
      surahs: Array.from(surahsOnPage.values()),
      verse_keys: Array.from(verseKeysSet),
    };

    const hasEnriched = result.lines.some((l) => l.words && l.words.some((w) => w.audio_url));
    if (result.lines.length !== totalLines || result.verse_keys.length === 0 || !hasEnriched) {
      throw new Error(`Page ${page}: validation failed`);
    }

    const gz = zlib.gzipSync(JSON.stringify(result), { level: 9 });
    writeAtomic(outPath, gz);
    done++;
    if ((done + skipped) % 50 === 0 || done + skipped === 604) {
      console.log(`[snapshot-mushaf] Progress: ${done + skipped}/604`);
    }
  });

  const bytes = measureDirBytes(OUT_DIR);
  console.log(
    `[snapshot-mushaf] Complete: ${done} fetched, ${skipped} cached. Total data/mushaf size: ${(bytes / (1024 * 1024)).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error("[snapshot-mushaf] Fatal:", err);
  process.exit(1);
});
