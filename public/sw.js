// public/sw.js
importScripts("/sw-rules.js");

const APP_CACHE = "ayah-studio-v13";
const OFFLINE_ASSETS_CACHE = "ayah-studio-offline-v1";
const KEEP_CACHES = new Set([APP_CACHE, OFFLINE_ASSETS_CACHE]);

const PRECACHE_ASSETS = [
  "/brand/ayah-badge-dark-48.webp",
  "/brand/ayah-badge-dark-96.webp",
  "/brand/ayah-badge-light-48.webp",
  "/brand/ayah-badge-light-96.webp",
  "/brand/ayah-badge-dark.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-512-maskable.png",
  "/apple-touch-icon.png",
  "/fonts/Figtree-Regular.woff2",
  "/fonts/Figtree-LatinExt.woff2",
  "/fonts/JetBrainsMono-Regular.woff2",
  "/fonts/AmiriQuran-Regular.woff2",
  "/fonts/Amiri-Regular.woff2",
  "/fonts/Amiri-Bold.woff2",
  "/fonts/Amiri-Regular.ttf",
  "/fonts/ScheherazadeNew-Regular.woff2",
  "/fonts/ScheherazadeNew-SemiBold.woff2",
  "/fonts/UthmanicHafs.woff2",
];

const CORE_SHELL_URLS = [
  "/offline",
  "/offline/read",
  "/offline/mushaf",
  "/today",
  "/ramadan",
  "/ramadan/khatam",
  "/ramadan/tracker",
  "/adhkar",
  "/adhkar/morning",
  "/adhkar/evening",
  "/adhkar/after-salah",
  "/adhkar/sleep",
  "/adhkar/waking",
  "/adhkar/general",
];

async function cachePageWithAssets(cache, url) {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res || res.status !== 200) return;
    await cache.put(url, res.clone());
    const html = await res.text();
    const rawMatches = html.match(/\/_next\/static\/[^"'\s)\\<>]+/g) || [];
    const assetUrls = new Set(
      rawMatches.map((m) => m.replace(/&amp;/g, "&").replace(/\\\//g, "/"))
    );
    await Promise.allSettled(
      Array.from(assetUrls).map(async (asset) => {
        try {
          const hit = await cache.match(asset);
          if (hit) return;
          const assetRes = await fetch(asset, { credentials: "same-origin" });
          if (assetRes && assetRes.status === 200) {
            await cache.put(asset, assetRes);
          }
        } catch {}
      })
    );
  } catch {}
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (assetUrl) => {
          try {
            const res = await fetch(assetUrl, { credentials: "same-origin" });
            if (res && res.status === 200) {
              await cache.put(assetUrl, res);
            }
          } catch {}
        })
      );
      await Promise.allSettled(
        CORE_SHELL_URLS.map((pageUrl) => cachePageWithAssets(cache, pageUrl))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!KEEP_CACHES.has(key)) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // 1. Page navigations: network first, cache fallback, offline route redirects, then /offline
  if (isPageNavigation(req)) {
    event.respondWith(
      fetch(req)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put(req, clone));
          }
          return response;
        })
        .catch(async () => {
          const exact = await caches.match(req, { ignoreVary: true });
          if (exact) return exact;

          const url = new URL(req.url);
          const byPath = await caches.match(url.pathname, { ignoreVary: true, ignoreSearch: true });
          if (byPath) return byPath;

          const quranMatch = url.pathname.match(/^\/quran\/(\d+)$/);
          if (quranMatch) {
            const readShell = await caches.match("/offline/read", { ignoreVary: true, ignoreSearch: true });
            if (readShell) {
              return Response.redirect(`/offline/read?surah=${quranMatch[1]}`, 302);
            }
          }

          const mushafMatch = url.pathname.match(/^\/mushaf\/(\d+)$/);
          if (mushafMatch) {
            const mushafShell = await caches.match("/offline/mushaf", { ignoreVary: true, ignoreSearch: true });
            if (mushafShell) {
              return Response.redirect(`/offline/mushaf?page=${mushafMatch[1]}`, 302);
            }
          }

          if (url.pathname === "/mushaf") {
            const mushafShell = await caches.match("/offline/mushaf", { ignoreVary: true, ignoreSearch: true });
            if (mushafShell) {
              return Response.redirect("/offline/mushaf", 302);
            }
          }

          const offlinePage = await caches.match("/offline", { ignoreVary: true, ignoreSearch: true });
          return (
            offlinePage ||
            new Response("You are offline", { headers: { "Content-Type": "text/html" } })
          );
        })
    );
    return;
  }

  // 2. Check if request is cacheable according to sw-rules
  if (!shouldCache(req)) {
    return;
  }

  // 3. Static assets: Cache first across all caches, then network fallback
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((response) => {
          if (!response || response.status !== 200 || (response.type !== "basic" && response.type !== "cors")) {
            return response;
          }
          const cloned = response.clone();
          const url = new URL(req.url);
          const targetCache =
            url.hostname === "verses.quran.com" || url.hostname === "static.qurancdn.com"
              ? OFFLINE_ASSETS_CACHE
              : APP_CACHE;
          caches.open(targetCache).then((cache) => {
            cache.put(req, cloned);
          });
          return response;
        })
        .catch(() => caches.match(req));
    })
  );
});

// Store whole pages for offline use when the app asks (e.g. after a download).
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "CACHE_PAGES" || !Array.isArray(data.urls)) return;

  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE);
      for (const url of data.urls) {
        await cachePageWithAssets(cache, url);
      }
      try {
        event.ports?.[0]?.postMessage({ ok: true });
      } catch {}
    })()
  );
});
