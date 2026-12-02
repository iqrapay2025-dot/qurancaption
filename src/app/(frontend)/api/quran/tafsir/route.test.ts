import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rateLimit } from "@/lib/app/rate-limit";
import { clientIp } from "@/lib/app/http";
import { GET as getTafsirRoute } from "./route";
import { TAFSIR_API_VERSION } from "@/lib/tafsir/editions";

vi.mock("@/lib/app/rate-limit", () => ({
  rateLimit: vi.fn(),
}));

vi.mock("@/lib/app/http", () => ({
  clientIp: vi.fn(),
}));

describe("GET /api/quran/tafsir", () => {
  let tempDir: string;
  let origEnableUnverified: string | undefined;
  let origDataDir: string | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    (rateLimit as any).mockResolvedValue({ ok: true, retryAfter: 0 });
    (clientIp as any).mockReturnValue("127.0.0.1");
    (globalThis as any).__tafsirStoreCache?.cache.clear();
    (globalThis as any).__tafsirStoreCache?.inflight.clear();

    origEnableUnverified = process.env.TAFSIR_ENABLE_UNVERIFIED;
    origDataDir = process.env.TAFSIR_DATA_DIR;
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "qcs-tafsir-test-"));
    process.env.TAFSIR_DATA_DIR = tempDir;
  });

  afterEach(() => {
    if (origEnableUnverified === undefined) delete process.env.TAFSIR_ENABLE_UNVERIFIED;
    else process.env.TAFSIR_ENABLE_UNVERIFIED = origEnableUnverified;
    if (origDataDir === undefined) delete process.env.TAFSIR_DATA_DIR;
    else process.env.TAFSIR_DATA_DIR = origDataDir;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("returns 429 when rate limited", async () => {
    (rateLimit as any).mockResolvedValueOnce({ ok: false, retryAfter: 45 });
    const res = await getTafsirRoute(
      new Request("http://localhost/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=1"),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("45");
  });

  it("rejects missing, excluded, or invalid edition/surah/ayah and bulk flags", async () => {
    const cases = [
      "http://localhost/api/quran/tafsir?surah=1&ayah=1",
      "http://localhost/api/quran/tafsir?tafsir=maarif&surah=1&ayah=1",
      "http://localhost/api/quran/tafsir?tafsir=en-al-jalalayn&surah=1&ayah=1",
      "http://localhost/api/quran/tafsir?tafsir=ibn_kathir&surah=0&ayah=1",
      "http://localhost/api/quran/tafsir?tafsir=ibn_kathir&surah=115&ayah=1",
      "http://localhost/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=0",
      "http://localhost/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=99",
      "http://localhost/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=1&all=1",
    ];

    for (const url of cases) {
      const res = await getTafsirRoute(new Request(url));
      expect(res.status).toBe(400);
    }
  });

  it("blocks UNVERIFIED vetted slugs with 403 when feature flag is OFF", async () => {
    delete process.env.TAFSIR_ENABLE_UNVERIFIED;
    delete process.env.TAFSIR_ENABLED_EDITIONS;

    const res = await getTafsirRoute(
      new Request("http://localhost/api/quran/tafsir?tafsir=ar-tafsir-al-tabari&surah=1&ayah=1"),
    );
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error?.code).toBe("edition_disabled");
  });

  it("serves formatted blocks from private storage with immutable versioned Cache-Control when enabled", async () => {
    process.env.TAFSIR_ENABLE_UNVERIFIED = "true";

    const dir = path.join(tempDir, TAFSIR_API_VERSION, "ar-tafsir-al-tabari");
    fs.mkdirSync(dir, { recursive: true });
    const bundle = {
      version: TAFSIR_API_VERSION,
      slug: "ar-tafsir-al-tabari",
      surah: 1,
      ayahs: [
        {
          surah: 1,
          ayah: 1,
          text: 'القول في تأويل ﴿بسم الله الرحمن الرحيم﴾\n\nقال أبو جعفر: «الحمد لله» [[حاشية: ١: ٤٢.]].',
        },
      ],
      emptyAyahs: [],
    };
    fs.writeFileSync(path.join(dir, "1.json.gz"), zlib.gzipSync(JSON.stringify(bundle)));

    const res = await getTafsirRoute(
      new Request(
        `http://localhost/api/quran/tafsir?tafsir=ar-tafsir-al-tabari&surah=1&ayah=1&v=${TAFSIR_API_VERSION}`,
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");

    const data = await res.json();
    expect(data.slug).toBe("ar-tafsir-al-tabari");
    expect(data.dir).toBe("rtl");
    expect(data.blocks.length).toBeGreaterThanOrEqual(2);
    expect(data.footnotes).toHaveLength(1);
    expect(data.edition.author).toBe("Imam al-Tabari");
  });
});
