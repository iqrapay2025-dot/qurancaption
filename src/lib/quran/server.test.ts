import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  getVerses,
  getTafsirs,
  getTafsir,
  getChapters,
  getTranslations,
  getReciters,
  getAudio,
  searchQuran,
  parseParagraphs,
} from "./server";
import { fetchMushafPage } from "../mushaf/server";

let origKey: string | undefined;
let origRequire: string | undefined;
let origDisableQuranSnap: string | undefined;
let origDisableMushafSnap: string | undefined;

beforeEach(() => {
  origKey = process.env.UMMAH_API_KEY;
  origRequire = process.env.UMMAH_REQUIRE_KEY;
  origDisableQuranSnap = process.env.QURAN_DISABLE_LOCAL_SNAPSHOT;
  origDisableMushafSnap = process.env.MUSHAF_DISABLE_LOCAL_SNAPSHOT;
  delete process.env.UMMAH_API_KEY;
  delete process.env.UMMAH_REQUIRE_KEY;
  process.env.QURAN_DISABLE_LOCAL_SNAPSHOT = "true";
  (globalThis as any).__ummah?.cache.clear();
  (globalThis as any).__ummah?.inflight.clear();
  vi.stubGlobal("fetch", vi.fn(async () => ({
    status: 200,
    ok: true,
    json: async () => ({
      success: true,
      data: {
        verses: [
          { verse_key: "1:1", ayah: 1, arabic: "بسمِ الله الرحمن الرحيم", translations: {} },
          { verse_key: "1:2", ayah: 2, arabic: "الحمد لله رب العالمين", translations: {} },
        ],
      },
    }),
  })));
});

afterEach(() => {
  if (origKey === undefined) delete process.env.UMMAH_API_KEY; else process.env.UMMAH_API_KEY = origKey;
  if (origRequire === undefined) delete process.env.UMMAH_REQUIRE_KEY; else process.env.UMMAH_REQUIRE_KEY = origRequire;
  if (origDisableQuranSnap === undefined) delete process.env.QURAN_DISABLE_LOCAL_SNAPSHOT; else process.env.QURAN_DISABLE_LOCAL_SNAPSHOT = origDisableQuranSnap;
  if (origDisableMushafSnap === undefined) delete process.env.MUSHAF_DISABLE_LOCAL_SNAPSHOT; else process.env.MUSHAF_DISABLE_LOCAL_SNAPSHOT = origDisableMushafSnap;
  vi.unstubAllGlobals();
});

describe("UMMAH_REQUIRE_KEY", () => {
  it("refuses Quran data in required mode without a server key", async () => {
    process.env.UMMAH_REQUIRE_KEY = "true";
    await expect(getVerses(1, 1, 2, [])).rejects.toMatchObject({ code: "not_configured", status: 503 });
  });

  it("allows anonymous access when not required", async () => {
    process.env.UMMAH_REQUIRE_KEY = "false";
    const result = await getVerses(1, 1, 2, []);
    expect(result.verses.length).toBeGreaterThan(0);
    expect(fetch).toHaveBeenCalled();
  });
});

describe("Tafsir backend", () => {
  it("the catalog parses correctly", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: {
          total: 4,
          tafasir: [
            {
              key: "ibn_kathir",
              name: "Ibn Kathir (Abridged)",
              language: "english",
              author: "Hafiz Ibn Kathir",
            },
            {
              key: "maarif",
              name: "Ma'arif al-Qur'an",
              language: "english",
              author: "Mufti Muhammad Shafi",
            },
            {
              key: "muyassar",
              name: "Tafsir Muyassar",
              language: "arabic",
              author: "Ministry of Islamic Affairs, Saudi Arabia",
            },
            {
              key: "ibn_kathir_ar",
              name: "Tafsir Ibn Kathir",
              language: "arabic",
              author: "Hafiz Ibn Kathir",
            },
          ],
        },
      }),
    })));

    const { tafsirs } = await getTafsirs();
    expect(tafsirs).toHaveLength(2);
    expect(tafsirs[0]).toEqual({
      id: "ibn_kathir",
      name: "Ibn Kathir (Abridged)",
      language: "english",
      author: "Hafiz Ibn Kathir",
    });
    expect(tafsirs[1].id).toBe("muyassar");
  });

  it("the correct ayah is returned from a mocked surah response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: {
          surah: 112,
          total_verses: 4,
          tafsir: {
            key: "muyassar",
            name: "Tafsir Muyassar",
            language: "arabic",
            author: "Ministry of Islamic Affairs, Saudi Arabia",
          },
          verses: [
            { verse_key: "112:1", ayah: 1, text: "قل هو الله أحد" },
            { verse_key: "112:2", ayah: 2, text: "الله الصمد" },
            { verse_key: "112:3", ayah: 3, text: "لم يلد ولم يولد" },
            { verse_key: "112:4", ayah: 4, text: "ولم يكن له كفوا أحد" },
          ],
        },
      }),
    })));

    const res = await getTafsir("muyassar", 112, 2);
    expect(res).toEqual({
      tafsir: "muyassar",
      surah: 112,
      ayah: 2,
      language: "arabic",
      paragraphs: ["الله الصمد"],
    });
  });

  it("a second call for the same surah does not call fetch again, even for a different ayah", async () => {
    const fetchMock = vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: {
          surah: 112,
          total_verses: 4,
          tafsir: {
            key: "muyassar",
            name: "Tafsir Muyassar",
            language: "arabic",
          },
          verses: [
            { verse_key: "112:1", ayah: 1, text: "First ayah commentary" },
            { verse_key: "112:2", ayah: 2, text: "Second ayah commentary" },
          ],
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const first = await getTafsir("muyassar", 112, 1);
    expect(first.paragraphs).toEqual(["First ayah commentary"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await getTafsir("muyassar", 112, 2);
    expect(second.paragraphs).toEqual(["Second ayah commentary"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("HTML is stripped and entities are decoded", async () => {
    const raw = `<p>Introduction to &quot;Ayat Al-Kursi&quot; &amp; its virtues.</p><br/><p>Allah&#39;s Messenger &#x0635;&#x0644;&#x0649; said: &#171;Virtue&#187;</p>`;
    const paragraphs = parseParagraphs(raw);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toBe('Introduction to "Ayat Al-Kursi" & its virtues.');
    expect(paragraphs[1]).toBe("Allah's Messenger صلى said: «Virtue»");

    vi.stubGlobal("fetch", vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: {
          surah: 2,
          total_verses: 286,
          tafsir: { key: "ibn_kathir", name: "Ibn Kathir", language: "english" },
          verses: [
            {
              verse_key: "2:255",
              ayah: 255,
              text: "<p>The Virtue of <b>Ayat Al-Kursi</b> &amp; more</p><p>Line 2 &quot;quoted&quot;</p>",
            },
          ],
        },
      }),
    })));

    const entry = await getTafsir("ibn_kathir", 2, 255);
    expect(entry.paragraphs).toEqual([
      "The Virtue of Ayat Al-Kursi & more",
      'Line 2 "quoted"',
    ]);
  });

  it("invalid tafsir, surah, and ayah values return bad_request", async () => {
    // Unknown tafsir
    await expect(getTafsir("nope", 1, 1)).rejects.toMatchObject({
      code: "bad_request",
      status: 400,
    });

    // Surah out of range
    await expect(getTafsir("ibn_kathir", 115, 1)).rejects.toMatchObject({
      code: "bad_request",
      status: 400,
    });
    await expect(getTafsir("ibn_kathir", 0, 1)).rejects.toMatchObject({
      code: "bad_request",
      status: 400,
    });

    // Ayah out of range
    vi.stubGlobal("fetch", vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: {
          surah: 1,
          total_verses: 7,
          tafsir: { key: "ibn_kathir", name: "Ibn Kathir", language: "english" },
          verses: [{ verse_key: "1:1", ayah: 1, text: "text" }],
        },
      }),
    })));

    await expect(getTafsir("ibn_kathir", 1, 999)).rejects.toMatchObject({
      code: "bad_request",
      status: 400,
    });
    await expect(getTafsir("ibn_kathir", 1, 0)).rejects.toMatchObject({
      code: "bad_request",
      status: 400,
    });
  });

  it("a malformed upstream response returns malformed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: { broken: true },
      }),
    })));

    await expect(getTafsir("ibn_kathir", 1, 1)).rejects.toMatchObject({
      code: "malformed",
      status: 502,
    });
  });
});

describe("Local Quran & Mushaf Snapshots", () => {
  it("serves chapters, translations, tafsirs, surahs, tajweed, and Mushaf pages with zero upstream fetches", async () => {
    delete process.env.QURAN_DISABLE_LOCAL_SNAPSHOT;
    delete process.env.MUSHAF_DISABLE_LOCAL_SNAPSHOT;
    (globalThis as any).__ummah?.cache.clear();
    (globalThis as any).__ummah?.inflight.clear();

    const failFetch = vi.fn(async () => {
      throw new Error("Unexpected upstream fetch");
    });
    vi.stubGlobal("fetch", failFetch);

    const { chapters } = await getChapters();
    expect(chapters).toHaveLength(114);
    expect(chapters[0].id).toBe(1);

    const { translations } = await getTranslations();
    expect(translations.some((t) => t.id === "sahih_international")).toBe(true);

    const { tafsirs } = await getTafsirs();
    expect(tafsirs.map((t) => t.id)).toEqual(expect.arrayContaining(["ibn_kathir", "muyassar"]));

    const fatihah = await getVerses(1, 1, 7, ["sahih_international", "transliteration"], true);
    expect(fatihah.verses).toHaveLength(7);
    expect(fatihah.verses[0].translations.sahih_international).toBeTruthy();
    expect(fatihah.verses[0].translations.transliteration).toBeTruthy();
    expect(Array.isArray(fatihah.verses[0].tajweed)).toBe(true);

    const nas = await getVerses(114, 1, 6, ["sahih_international"]);
    expect(nas.verses).toHaveLength(6);

    const page1 = await fetchMushafPage(1);
    expect(page1.page_number).toBe(1);
    expect(page1.lines).toHaveLength(8);
    expect(page1.verse_keys.length).toBeGreaterThan(0);
    expect(page1.lines.some((l) => l.words && l.words.some((w) => Boolean(w.audio_url)))).toBe(true);

    const page604 = await fetchMushafPage(604);
    expect(page604.page_number).toBe(604);
    expect(page604.lines).toHaveLength(15);
    expect(page604.verse_keys.length).toBeGreaterThan(0);
    expect(page604.lines.some((l) => l.words && l.words.some((w) => Boolean(w.audio_url)))).toBe(true);

    const tafsirIk = await getTafsir("ibn_kathir", 2, 255);
    expect(tafsirIk.language).toBe("english");
    expect(tafsirIk.paragraphs.length).toBeGreaterThan(0);

    const tafsirMuyassar = await getTafsir("muyassar", 112, 1);
    expect(tafsirMuyassar.language).toBe("arabic");
    expect(tafsirMuyassar.paragraphs.length).toBeGreaterThan(0);

    const { reciters } = await getReciters();
    expect(reciters.some((r) => r.id === 1)).toBe(true);
    expect(reciters.some((r) => r.id === 14)).toBe(true);

    const audio1 = await getAudio(1, 1);
    expect(audio1.audioUrl).toContain("download.quranicaudio.com");
    expect(audio1.files).toHaveLength(7);
    expect(audio1.files[0].audioUrl).toContain("everyayah.com");

    const audio3 = await getAudio(1, 3);
    expect(audio3.audioUrl).toContain("abdul_basit_murattal");

    const searchEn = await searchQuran("Merciful", "sahih_international", 10);
    expect(searchEn.count).toBeGreaterThan(0);
    expect(searchEn.results.length).toBeGreaterThan(0);

    const searchAr = await searchQuran("الله الصمد", undefined, 10);
    expect(searchAr.results.some((r) => r.key === "112:2")).toBe(true);

    const searchKey = await searchQuran("2:255", "sahih_international", 5);
    expect(searchKey.results[0]?.key).toBe("2:255");

    expect(failFetch).not.toHaveBeenCalled();
  });

  it("maps unambiguous MP3Quran reciter IDs (> 49) to the matching EveryAyah/Reader reciters without colliding IDs 1–49", async () => {
    delete process.env.QURAN_DISABLE_LOCAL_SNAPSHOT;

    const husary = await getAudio(1, 118);
    expect(husary.audioUrl).toContain("mahmood_khaleel_al-husaree");
    expect(husary.files[0].audioUrl).toContain("Husary_128kbps");

    const minshawi = await getAudio(1, 112);
    expect(minshawi.audioUrl).toContain("muhammad_siddeeq_al-minshaawee");
    expect(minshawi.files[0].audioUrl).toContain("Minshawy_Murattal_128kbps");

    const tablaway = await getAudio(1, 30);
    expect(tablaway.audioUrl).toContain("mohammad_altablawi");

    const basitMujawwad = await getAudio(1, 4);
    expect(basitMujawwad.audioUrl).toContain("abdul_baasit_mujawwad");
  });
});
