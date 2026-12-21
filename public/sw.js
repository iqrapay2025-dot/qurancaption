// public/sw.js
importScripts("/sw-rules.js");

const APP_CACHE = "ayah-studio-v19";
const OFFLINE_PAGES_CACHE = "ayah-studio-pages-v1";
const OFFLINE_ASSETS_CACHE = "ayah-studio-offline-v1";
const KEEP_CACHES = new Set([APP_CACHE, OFFLINE_PAGES_CACHE, OFFLINE_ASSETS_CACHE]);
const MAX_CACHE_ENTRIES = 300;

const CRITICAL_OFFLINE_PAGES = [
  "/offline",
  "/offline/read",
  "/offline/mushaf",
  "/listen",
];

const PRECACHE_ASSETS = [
  "/brand/ayah-badge-dark-48.webp",
  "/brand/ayah-badge-dark-96.webp",
  "/brand/ayah-badge-light-48.webp",
  "/brand/ayah-badge-light-96.webp",
  "/icon-192.png",
  "/notification-badge.png",
  "/icon-512.png",
  "/icon-512-maskable.png",
  "/apple-touch-icon.png",
  "/fonts/Figtree-Regular.woff2",
  "/fonts/Figtree-LatinExt.woff2",
  "/fonts/JetBrainsMono-Regular.woff2",
  "/fonts/AmiriQuran-Regular.woff2",
  "/fonts/Amiri-Regular.woff2",
  "/fonts/Amiri-Bold.woff2",
  "/fonts/ScheherazadeNew-Regular.woff2",
  "/fonts/ScheherazadeNew-SemiBold.woff2",
  "/fonts/UthmanicHafs.woff2",
];

function isHtmlResponse(response) {
  return response?.headers.get("content-type")?.toLowerCase().includes("text/html") === true;
}

function isOfflineCapablePagePath(pathname) {
  return (
    pathname === "/offline" ||
    pathname === "/offline/read" ||
    pathname === "/offline/mushaf" ||
    pathname === "/listen" ||
    pathname === "/quran" ||
    pathname === "/today" ||
    pathname === "/ramadan" ||
    pathname.startsWith("/ramadan/") ||
    pathname === "/adhkar" ||
    pathname.startsWith("/adhkar/") ||
    pathname === "/planner" ||
    pathname.startsWith("/planner/")
  );
}

async function trimCache(cache, maxEntries = MAX_CACHE_ENTRIES) {
  try {
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const overflow = keys.length - maxEntries;
    for (let i = 0; i < overflow; i++) {
      await cache.delete(keys[i]);
    }
  } catch {}
}

async function cachePageWithAssets(pagesCache, assetsCache, url) {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!isHtmlResponse(res) || res.status !== 200) return;
    await pagesCache.put(url, res.clone());
    const html = await res.text();
    const rawMatches = html.match(/\/_next\/static\/[^"'\s)\\<>]+/g) || [];
    const assetUrls = new Set(
      rawMatches.map((m) => m.replace(/&amp;/g, "&").replace(/\\\//g, "/"))
    );
    await Promise.allSettled(
      Array.from(assetUrls).map(async (asset) => {
        try {
          const hit = await assetsCache.match(asset);
          if (hit) return;
          const assetRes = await fetch(asset, { credentials: "same-origin" });
          if (assetRes && assetRes.status === 200) {
            await assetsCache.put(asset, assetRes);
          }
        } catch {}
      })
    );
    await trimCache(assetsCache);
  } catch {}
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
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
      }),
      Promise.all([caches.open(OFFLINE_PAGES_CACHE), caches.open(APP_CACHE)]).then(
        async ([pagesCache, assetsCache]) => {
          await Promise.allSettled(
            CRITICAL_OFFLINE_PAGES.map((pageUrl) =>
              cachePageWithAssets(pagesCache, assetsCache, pageUrl)
            )
          );
        }
      ),
    ])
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
          if (isHtmlResponse(response) && response.status === 200) {
            const clone = response.clone();
            const url = new URL(req.url);
            const targetCacheName = isOfflineCapablePagePath(url.pathname)
              ? OFFLINE_PAGES_CACHE
              : APP_CACHE;
            caches.open(targetCacheName).then(async (cache) => {
              await cache.put(req, clone);
              if (targetCacheName === APP_CACHE) {
                await trimCache(cache);
              }
            });
          }
          return response;
        })
        .catch(async () => {
          const exact = await caches.match(req);
          if (isHtmlResponse(exact)) return exact;

          const url = new URL(req.url);
          const byPath = await caches.match(url.pathname, { ignoreSearch: true });
          if (isHtmlResponse(byPath)) return byPath;

          const quranMatch = url.pathname.match(/^\/quran\/(\d+)$/);
          if (quranMatch) {
            const readShell = await caches.match("/offline/read", { ignoreSearch: true });
            if (isHtmlResponse(readShell)) {
              return Response.redirect(`/offline/read?surah=${quranMatch[1]}`, 302);
            }
          }

          const mushafMatch = url.pathname.match(/^\/mushaf\/(\d+)$/);
          if (mushafMatch) {
            const mushafShell = await caches.match("/offline/mushaf", { ignoreSearch: true });
            if (isHtmlResponse(mushafShell)) {
              return Response.redirect(`/offline/mushaf?page=${mushafMatch[1]}`, 302);
            }
          }

          if (url.pathname === "/mushaf") {
            const mushafShell = await caches.match("/offline/mushaf", { ignoreSearch: true });
            if (isHtmlResponse(mushafShell)) {
              return Response.redirect("/offline/mushaf", 302);
            }
          }

          const offlinePage = await caches.match("/offline", { ignoreSearch: true });
          return (
            (isHtmlResponse(offlinePage) && offlinePage) ||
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
          caches.open(targetCache).then(async (cache) => {
            await cache.put(req, cloned);
            if (targetCache === APP_CACHE) {
              await trimCache(cache);
            }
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
      const [pagesCache, assetsCache] = await Promise.all([
        caches.open(OFFLINE_PAGES_CACHE),
        caches.open(APP_CACHE),
      ]);
      for (const url of data.urls) {
        await cachePageWithAssets(pagesCache, assetsCache, url);
      }
      try {
        event.ports?.[0]?.postMessage({ ok: true });
      } catch {}
    })()
  );
});

// Web Push notifications (branded with Aayah Studio name & logo).
self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = typeof payload.title === "string" && payload.title.trim() ? payload.title.trim() : "Aayah Studio";
  const body = typeof payload.body === "string" ? payload.body : "";
  const iconPath = typeof payload.icon === "string" && payload.icon ? payload.icon : "/icon-192.png";
  const badgePath = typeof payload.badge === "string" && payload.badge ? payload.badge : "/notification-badge.png";
  const icon = new URL(iconPath, self.location.origin).href;
  const badge = new URL(badgePath, self.location.origin).href;
  const rawUrl = typeof payload.url === "string" && payload.url.trim() ? payload.url.trim() : "/";
  const safeUrl = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/";

  const options = {
    body,
    icon,
    badge,
    data: { url: safeUrl },
    ...(typeof payload.tag === "string" && payload.tag ? { tag: payload.tag } : {}),
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url;
  const targetUrl =
    typeof rawUrl === "string" && rawUrl.startsWith("/") && !rawUrl.startsWith("//")
      ? rawUrl
      : "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin) {
            if ("focus" in client) client.focus();
            if ("navigate" in client) return client.navigate(targetUrl);
            return undefined;
          }
        } catch {}
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
