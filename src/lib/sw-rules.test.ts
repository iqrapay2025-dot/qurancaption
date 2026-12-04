import { describe, it, expect } from "vitest";

// Import plain JS sw-rules
// @ts-ignore
import { shouldCache, isPageNavigation } from "../../public/sw-rules.js";

describe("Service Worker Cache Rules (Prompt 7)", () => {
  it("/api/quran/audio and anything under /api is never cached", () => {
    expect(shouldCache({ url: "https://ayahstudio.com/api/quran/audio", method: "GET" })).toBe(false);
    expect(shouldCache({ url: "https://ayahstudio.com/api/quran/verses?surah=1", method: "GET" })).toBe(false);
    expect(shouldCache({ url: "https://ayahstudio.com/api/quran/search?q=mercy", method: "GET" })).toBe(false);
  });

  it("an mp3 file and audio files are never cached", () => {
    expect(shouldCache({ url: "https://cdn.example.com/recitations/001.mp3", method: "GET" })).toBe(false);
    expect(shouldCache({ url: "https://ayahstudio.com/audio/verse_1.wav", method: "GET" })).toBe(false);
    expect(shouldCache({ url: "https://ayahstudio.com/surah-audio/001.m4a", method: "GET" })).toBe(false);
  });

  it("range requests are never cached", () => {
    expect(
      shouldCache({
        url: "https://ayahstudio.com/stream/file",
        method: "GET",
        headers: { range: "bytes=0-1024" },
      })
    ).toBe(false);
    expect(
      shouldCache({
        url: "https://ayahstudio.com/stream/file",
        method: "GET",
        headers: { Range: "bytes=0-1024" },
      })
    ).toBe(false);

    expect(
      shouldCache({
        url: "https://ayahstudio.com/stream/file",
        method: "GET",
        headers: { get: (h: string) => (h.toLowerCase() === "range" ? "bytes=0-1024" : null) },
      })
    ).toBe(false);
  });

  it("POST, PUT, DELETE requests are never cached", () => {
    expect(shouldCache({ url: "https://ayahstudio.com/api/auth", method: "POST" })).toBe(false);
    expect(shouldCache({ url: "https://ayahstudio.com/export", method: "POST" })).toBe(false);
    expect(shouldCache({ url: "https://ayahstudio.com/api/data", method: "DELETE" })).toBe(false);
  });

  it("Next.js Flight responses are never cached as offline pages", () => {
    expect(shouldCache({ url: "https://ayahstudio.com/offline?_rsc=abc", method: "GET" })).toBe(false);
    expect(
      shouldCache({
        url: "https://ayahstudio.com/offline",
        method: "GET",
        headers: { RSC: "1", Accept: "text/x-component" },
      })
    ).toBe(false);
    expect(
      shouldCache({
        url: "https://ayahstudio.com/offline",
        method: "GET",
        headers: { "Next-Router-Prefetch": "1" },
      })
    ).toBe(false);
  });

  it("/_next/static, /brand, and static icons are cached", () => {
    expect(shouldCache({ url: "https://ayahstudio.com/_next/static/chunks/main.js", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/_next/static/css/styles.css", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/brand/ayah-badge-dark.png", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/brand/ayah-badge-dark-48.webp", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/images/redesign/hero-studio.webp", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/images/redesign/ramadan-lantern.avif", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/icon-192.png", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/apple-touch-icon.png", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/offline", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/offline/read", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/offline/mushaf", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/listen", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/quran", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/planner", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/planner/progress", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/planner/settings", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/today", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/ramadan", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/ramadan/khatam", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/ramadan/tracker", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/adhkar", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/adhkar/morning", method: "GET" })).toBe(true);
  });

  it("caches Arabic font files and Google Fonts stylesheets and assets", () => {
    expect(shouldCache({ url: "https://ayahstudio.com/fonts/AmiriQuran-Regular.woff2", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/fonts/Amiri-Regular.woff2", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/fonts/Amiri-Bold.woff2", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://ayahstudio.com/fonts/Amiri-Regular.ttf", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://fonts.googleapis.com/css2?family=Amiri+Quran", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://fonts.gstatic.com/s/amiriquran/v19/abc.woff2", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://verses.quran.com/fonts/quran/hafs/v2/woff2/p1.woff2", method: "GET" })).toBe(true);
    expect(shouldCache({ url: "https://static.qurancdn.com/fonts/quran/hafs/v2/woff2/p1.woff2", method: "GET" })).toBe(true);
  });

  it("page navigations are identified for offline fallback and exclude /api and /_next", () => {
    expect(isPageNavigation({ mode: "navigate", url: "https://ayahstudio.com/quran" })).toBe(true);
    expect(isPageNavigation({ mode: "navigate", url: "https://ayahstudio.com/listen" })).toBe(true);
    expect(isPageNavigation({ mode: "cors", url: "https://ayahstudio.com/api/data" })).toBe(false);
    expect(isPageNavigation({ mode: "no-cors", url: "https://ayahstudio.com/_next/static/a.js" })).toBe(false);
    expect(
      isPageNavigation({
        mode: "cors",
        url: "https://ayahstudio.com/api/quran/verses?surah=1",
        headers: { accept: "text/html,application/json" },
      })
    ).toBe(false);
    expect(
      isPageNavigation({
        mode: "cors",
        url: "https://ayahstudio.com/_next/data/abc.json",
        headers: { get: (h: string) => (h.toLowerCase() === "accept" ? "text/html" : null) },
      })
    ).toBe(false);
  });
});
