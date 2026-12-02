# Performance & Non-Functional Benchmark Report — Aayah Studio

**Audit Environment:** Local Production Build (`NODE_OPTIONS=--no-deprecation npx next build` + `npx next start -p 3002`), Next.js `16.4.6` (Turbopack), Node `v24.10.0`, Windows 11, headless Google Chrome (Lighthouse CLI) + `autocannon` load generator.  
**Targets (Mobile Profile):** **LCP <= 2.5s**, **INP <= 200ms** (lab proxy **TBT < 200ms**), **CLS <= 0.1** (internal goal `<= 0.05` in `docs/performance.md`), Initial Route JS **<= 150–200 KB gzip**.  
**Baseline Verdict:** **FAILS MOBILE PERFORMANCE BUDGET ON ALL 12 MEASURED ROUTES.** Every route ships **255.4–350.0 KB gzipped initial JS**, triggers an unconditional **1.15s splash blocker**, loads **176 KB GTM** prior to consent, and exhibits **4.67s–10.10s LCP (Slow 4G)** / **19.83s–32.53s LCP (Slow 3G)**.

---

## 1. Lab Measurements (Lighthouse on Production Build — `next start -p 3002`)

### 1.1 Profile A: Mid-Range Android, Slow 4G (`150ms RTT, 1638.4 Kbps, 4x CPU`)

| Route | Perf | A11y | SEO | TTFB | FCP | LCP | TBT | CLS | Transfer Size | Status vs Budget |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `/` (Home) | **41** | 93 | 69 | 7 ms | 1,835 ms | **5,796 ms** | **3,477 ms** | 0.063 | 2,388.5 KiB | **FAIL** (LCP, TBT) |
| `/quran/1` | **42** | 92 | 69 | 47 ms | 1,262 ms | **7,889 ms** | **2,145 ms** | 0.002 | 1,848.2 KiB | **FAIL** (LCP, TBT) |
| `/quran/2` (Al-Baqarah) | **36** | 92 | 69 | 206 ms | 1,683 ms | **10,097 ms** | **4,087 ms** | 0.002 | 2,005.9 KiB | **FAIL** (LCP, TBT) |
| `/mushaf/1` | **45** | 96 | 66 | 27 ms | 1,239 ms | **6,443 ms** | **2,542 ms** | 0.003 | 1,060.4 KiB | **FAIL** (LCP, TBT) |
| `/listen` | **45** | 87 | 69 | 4 ms | 1,241 ms | **5,728 ms** | **2,789 ms** | 0.030 | 1,762.4 KiB | **FAIL** (LCP, TBT, A11y) |
| `/adhkar` | **40** | 91 | 69 | 8 ms | 1,251 ms | **6,552 ms** | **2,577 ms** | **0.129** | 2,474.8 KiB | **FAIL** (LCP, TBT, CLS) |
| `/planner` | **54** | 96 | 69 | 3 ms | 1,094 ms | **5,309 ms** | **1,506 ms** | 0.000 | 1,767.5 KiB | **FAIL** (LCP, TBT) |
| `/blog` | **49** | 96 | 69 | 6 ms | 1,245 ms | **9,138 ms** | **1,242 ms** | 0.000 | 1,800.8 KiB | **FAIL** (LCP, TBT) |
| `/blog/how-to-build-a-calm-15-minute-daily-quran-routine` | **59** | 96 | 69 | 7 ms | 1,342 ms | **4,674 ms** | **1,075 ms** | 0.000 | 1,683.9 KiB | **FAIL** (LCP, TBT) |
| `/ramadan` | **26** | 94 | 69 | 9 ms | 1,541 ms | **7,110 ms** | **1,756 ms** | **0.451** | 1,205.9 KiB | **FAIL** (LCP, TBT, CLS) |
| `/#/editor` (Studio) | **24** | 92 | 69 | 3 ms | 1,122 ms | **6,314 ms** | **2,184 ms** | **0.352** | 3,026.7 KiB | **FAIL** (LCP, TBT, CLS) |
| `/#/projects` (AuthGate) | **31** | 93 | 69 | 6 ms | 1,114 ms | **5,539 ms** | **2,521 ms** | **0.289** | 2,131.9 KiB | **FAIL** (LCP, TBT, CLS) |

### 1.2 Profile B: Low-End Device, Slow 3G + 4× CPU (`300ms RTT, 400 Kbps, 4x CPU`)

| Route | Perf | A11y | SEO | TTFB | FCP | LCP | TBT | CLS | Transfer Size |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/` (Home) | **31** | 93 | 69 | 5 ms | 2,465 ms | **30,665 ms** | **3,980 ms** | 0.063 | 2,352.3 KiB |
| `/quran/1` | **34** | 92 | 69 | 35 ms | 2,758 ms | **28,037 ms** | **1,829 ms** | 0.002 | 1,860.5 KiB |
| `/quran/2` (Al-Baqarah) | **25** | 92 | 69 | 339 ms | 5,809 ms | **29,130 ms** | **5,319 ms** | 0.002 | 2,005.9 KiB |
| `/mushaf/1` | **38** | 96 | 66 | 17 ms | 2,769 ms | **26,448 ms** | **1,212 ms** | 0.003 | 1,879.9 KiB |
| `/listen` | **34** | 87 | 69 | 4 ms | 2,485 ms | **24,358 ms** | **2,359 ms** | 0.030 | 1,757.4 KiB |
| `/adhkar` | **36** | 91 | 69 | 2 ms | 2,443 ms | **32,534 ms** | **1,931 ms** | 0.032 | 2,459.6 KiB |
| `/planner` | **47** | 96 | 69 | 3 ms | 2,447 ms | **25,120 ms** | **1,009 ms** | 0.000 | 1,767.5 KiB |
| `/blog` | **46** | 96 | 69 | 4 ms | 2,434 ms | **19,834 ms** | **950 ms** | 0.000 | 1,785.8 KiB |
| `/blog/how-to-build-a-calm-15-minute-daily-quran-routine` | **41** | 96 | 69 | 7 ms | 2,761 ms | **19,861 ms** | **1,427 ms** | 0.000 | 1,684.4 KiB |
| `/ramadan` | **15** | 94 | 69 | 7 ms | 2,730 ms | **27,078 ms** | **2,247 ms** | **0.451** | 1,795.5 KiB |
| `/#/editor` (Studio) | **16** | 92 | 69 | 4 ms | 2,456 ms | **30,704 ms** | **2,092 ms** | **0.365** | 3,027.6 KiB |
| `/#/projects` (AuthGate) | **22** | 93 | 69 | 4 ms | 2,437 ms | **30,637 ms** | **1,459 ms** | **0.289** | 2,120.2 KiB |

**Key Lighthouse Root-Cause Diagnostics Observed (`lh-test.json` & `scratch/lh/*.json`):**
- **Main-thread breakdown on `/`:** **10.9 s** total (`Script Evaluation: 4,995 ms`, `Style & Layout: 2,516 ms`, `Script Parse/Compile: 599 ms`).
- **JS Bootup Time on `/` (`5.4 s`):** React hydration chunk `3tfpoks9p_4_k.js` = `3,039 ms`; unconditional `gtm.js?id=GTM-KPB88WMD` = `1,197 ms`.
- **Unused JS on `/`:** `gtm.js` (`176.3 KB` total, `75.3 KB` wasted) + **`36kjt-th-n9py.js` (`51.4 KB gz` / `253.4 KB raw` — `99.91%` unused!)**.
- **CLS Hotspots:**
  - `/ramadan` (`0.451`): `mounted`-gated `CoachGuidanceBanner` + skeleton cards shift the main bento grid `<div class="grid grid-cols-1 lg:grid-cols-12 ...">` by 725px after hydration.
  - `/#/editor` (`0.352`) & `/#/projects` (`0.289`): SSR renders `<Landing />` first, then swaps client-side on hash detection, shifting footer & stage.
  - `/adhkar` (`0.129`): Hero card/dynamic streak banner shifts above the category grid.
- **Lighthouse Accessibility Failures Found:** `color-contrast` (all 12 routes), `label-content-name-mismatch` (`/`, `/quran/*`, `/listen`, `/blog*`, `/ramadan`), `target-size` (footer `<Link href="/sources">` `44x16px` on `/listen`, `/`, `/#/projects`), `aria-allowed-attr` (`[data-tour="listen-reciter-select"]` on `/listen` & `/quran/*`), `heading-order` (`/adhkar`, `/ramadan`), `button-name` (unlabeled `14x14px` button in Editor header on `/#/editor`).
- **Lighthouse SEO (`69` / `66`):** `is-crawlable` fails across all routes due to `<meta name="robots" content="noindex, nofollow" />` + `/robots.txt` (`ALLOW_INDEXING` unset at build time).

---

## 2. JavaScript & Bundle Analysis

### 2.1 Total Compiled Assets (`.next/static/chunks/`)
- **Total JS chunks:** **131 files**, **5,045.5 KB raw (`1,526.5 KB` gzip)** (includes Payload Admin + Editor + public app).

### 2.2 Top 15 Largest Client JS Chunks

| # | Chunk File | Raw KB | Gzip KB | Identified Contents / Notes |
|---:|---|---:|---:|---|
| 1 | `.next/static/chunks/38wmtexgil61i.js` | **1,275.3** | **412.0** | `@payloadcms/*`, Lexical rich text, `next/dist`, admin UI |
| 2 | `.next/static/chunks/3we9p3d2b7e1o.js` | **284.1** | **87.6** | Payload Lexical / editor plugins |
| 3 | `.next/static/chunks/36kjt-th-n9py.js` | **253.4** | **56.8** | Duplicated Adhkar/Quran client data (`adhkar.json` + category JSONs) |
| 4 | `.next/static/chunks/3tfpoks9p_4_k.js` | **228.0** | **71.4** | React DOM + Payload / shared runtime |
| 5 | `.next/static/chunks/112fiio_yakgr.js` | **208.8** | **56.4** | Admin/shared rich client bundle |
| 6 | `.next/static/chunks/2steozuqazrpa.js` | **156.8** | **43.4** | Shared App Router client runtime + Payload client helpers (loaded on `/`) |
| 7 | `.next/static/chunks/03-e5ug44z4hx.js` | **156.4** | **49.8** | Lexical / Editor UI chunk |
| 8 | `.next/static/chunks/0cz1d0mv5g_q7.js` | **110.0** | **38.7** | Next.js App Router core polyfills/runtime (loaded on `/`) |
| 9 | `.next/static/chunks/0dx6ntr-fzjbo.js` | **74.5** | **23.6** | Editor/Audio/Feature client bundle |
| 10 | `.next/static/chunks/0qk9fni2hilre.js` | **70.4** | **24.4** | Feature client chunk |
| 11 | `.next/static/chunks/39c5p0ecf0qxf.js` | **68.9** | **17.1** | `RamadanHub` + `AnalyticsPrimitives` + Ramadan subcomponents |
| 12 | `.next/static/chunks/40g71-pb61_1d.js` | **65.2** | **18.1** | Adhkar page client UI + data slice |
| 13 | `.next/static/chunks/1f5nnj-ymxjg9.js` | **56.2** | **18.5** | `Landing` + `TourProvider` + `driver.js` CSS/runner |
| 14 | `.next/static/chunks/3cubld-ormfdc.js` | **54.2** | **15.2** | Feature client chunk |
| 15 | `.next/static/chunks/3rhtrg1hw1y6u.js` | **54.0** | **17.3** | Feature client chunk |

*(CSS chunks: 10 files totaling `1,337.7 KB raw` / `191.2 KB gz`, led by `393.5 KB`, `359.0 KB`, `340.8 KB`, `182.1 KB` including global `@import 'driver.js/dist/driver.css'` and Tailwind v4 sheets.)*

### 2.3 Per-Route Initial Client JS & HTML Weight (Budget Flag: > 200 KB JS)

| Route | Initial `<script>` Chunks | HTML Payload (KB) | Client JS Raw (KB) | Client JS Gzip (KB) | > 200 KB Budget Flag |
|---|---:|---:|---:|---:|---|
| `/` | 21 | 104.7 | 957.5 | **293.0** | **FLAGGED** (>200 KB raw & gz) |
| `/quran/1` | 20 | 90.6 | 916.6 | **280.1** | **FLAGGED** |
| `/quran/2` | 20 | **1,869.4** | 916.6 | **280.1** | **FLAGGED** (+ 1.87 MB HTML!) |
| `/mushaf/1` | 18 | 64.7 | 834.9 | **255.4** | **FLAGGED** |
| `/listen` | 20 | 58.2 | 884.9 | **270.5** | **FLAGGED** |
| `/adhkar` | 22 | 67.5 | **1,215.0** | **347.0** | **FLAGGED** (284.8 KB duplicated JSON) |
| `/adhkar/morning` | 21 | 191.8 | **1,171.4** | **335.7** | **FLAGGED** |
| `/planner` | 21 | 43.3 | 936.7 | **282.6** | **FLAGGED** |
| `/blog` | 20 | 66.1 | 897.0 | **275.8** | **FLAGGED** |
| `/blog/[slug]` | 20 | 77.3 | 886.5 | **273.5** | **FLAGGED** |
| `/ramadan` | 22 | 108.3 | **1,227.8** | **350.0** | **FLAGGED** (pulls `adhkar` chunk) |
| `/pricing` | 21 | 103.7 | 957.5 | **293.0** | **FLAGGED** |

**Notable Dependency & RSC Issues:**
- `monaco-editor@0.55.1` (~35–80 MB on disk) sits unused in `package.json` `dependencies`.
- `RootLayout` mounts `GlobalAudioProvider` (fires `/api/quran/chapters` & `/api/listen/reciters` on mount of every route), `SessionProvider` (`/api/app/auth/me` on every route), `TourProvider` (all 11 tours), `AdhkarAudioProvider` (`<audio preload="auto">`), and `@import 'driver.js/dist/driver.css'` globally.
- `Landing.tsx`, `/adhkar`, and `/adhkar/[category]` are full `"use client"` trees that should mostly be Server Components.
- `src/lib/performance/windowing.ts` is implemented and tested, yet **never used** by `Reader.tsx` for 286-ayah `/quran/2`.

---

## 3. Data Loading, Fonts, Images, Audio & Service Worker Analysis

- **Fonts (`public/fonts/` — 1.34 MB):** Double font loading! `layout.tsx:134-137` loads render-blocking Google Fonts CSS for 5 families already self-hosted in `styles.css:19-125`; duplicate `UthmanicHafs` `@font-face` (`styles.css:47-76`); 310 KB unused `Almarai-*.ttf`; 431 KB `Amiri-Regular.ttf` forced into PWA precache (`sw.js:24`). `useMushafFont.ts:38,105` uses `font-display: block` and omits `fontType` from `useEffect` deps.
- **Images (`public/images/` + `public/brand/` — 23.55 MB):** **21.7 MB dead static files**: 10 unreferenced `public/images/redesign/*.png` (**20.84 MB**), duplicate `makkah-mosque.jpg` (**611 KB**), and `ayah-badge-light/dark.png` (**617 KB**, with `ayah-badge-dark.png` still precached by `sw.js:13`). `RedesignMedia.tsx` & `Landing.tsx` use raw `<img>` without responsive `next/image` `srcset`.
- **Audio Preload:** `AdhkarAudioProvider` (`audio-context.tsx:492-498,783`) and `AudioPlayer.tsx:141-148,539` use `preload="auto"` and leak detached `new Audio()` instances per ayah advance.
- **Route Generation & Edge Caching:** `/quran/[surah]` (`ƒ Dynamic`), `/mushaf/[page]` (`ƒ Dynamic`), and `/adhkar/[category]` (`ƒ Dynamic`) lost/lack `generateStaticParams`; `/api/quran/search` and `/api/quran/audio` emit `Cache-Control: private, max-age=60` instead of CDN edge caching; `public/fonts/*` & `public/images/*` lack explicit `immutable` headers.
- **Service Worker (`public/sw.js` & `OfflineBanner.tsx`):** On first visit, SW precaches 19 files (~1.6 MB) + scrapes 14 HTML routes & all `/_next/static/*` chunks; then `OfflineBanner.tsx:21-35` triggers `CACHE_PAGES` for 16 more HTML routes 1.5s after mount. Cache has zero LRU/size eviction (`APP_CACHE`, `OFFLINE_ASSETS_CACHE`), calls `skipWaiting()` without reload UI (risking `ChunkLoadError`), and 4 duplicate manifest files exist (`src/app/manifest.ts`, `src/app/(frontend)/manifest.ts`, `public/site.webmanifest`, `src/site.webmanifest`).
- **Database & Slow Query Risks:** `users.email_token` has **no index** (sequential scan per email verify); `billing_events.user/reference`, `users(billing_status, pro_until)`, and `posts(status, published_at DESC)` lack indexes; `payload.config.ts:77` limits Postgres pool to `max: 4` per instance (`connectionTimeoutMillis: 5000`), which timed out immediately under concurrent load. Live `EXPLAIN ANALYZE` against staging Postgres is **UNVERIFIED** (see Section 6).

---

## 4. API Route Latencies & Concurrency Load Test Results (`http://127.0.0.1:3002`)

### 4.1 10 Busiest API Routes (`autocannon`, 20 concurrent connections unless noted)

| API Route | Conc. | RPS | p50 | p90 | p97.5 (~p95) | p99 | Errors | Non-2xx (Mostly 429) | Finding |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `/api/quran/chapters` | 20 | 80.3 | 45 ms | 543 ms | 1,442 ms | 1,502 ms | 0 | **261** (429!) | Per-IP RL breaks catalog traffic |
| `/api/quran/verses?surah=1&from=1&to=7` | 20 | 30.0 | 478 ms | 1,082 ms | 1,300 ms | 1,358 ms | 0 | 0 | Slow cold/sync gunzip & build |
| `/api/quran/verses?surah=2&from=1&to=286` | 20 | 95.0 | 54 ms | 491 ms | 1,279 ms | 1,489 ms | 0 | **280** (429!) | Hits 429 rate limit |
| `/api/quran/search?q=mercy` | 20 | 90.8 | 86 ms | 191 ms | 2,165 ms | 2,303 ms | 0 | **353** (429!) | Hits 429 + 2.3s p99 |
| `/api/quran/mushaf?page=1` | 20 | **245.3** | 68 ms | 130 ms | 229 ms | 273 ms | 0 | 0 | Fastest cached API |
| `/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=1` | 20 | 84.5 | 75 ms | 535 ms | 1,530 ms | 1,649 ms | 0 | **278** (429!) | Hits 429 rate limit |
| `/api/listen/reciters` (cold -> warm c=10) | 10 | **162.3** | 57 ms | 91 ms | 109 ms | 125 ms | 0 | 0 | **2,199 ms** cold fetch (`mp3quran.net`) |
| `/api/app/auth/me` | 20 | **140.5** | 85 ms | 332 ms | 684 ms | 773 ms | 0 | 0 | Unauth fast path |
| `/api/og/ramadan?template=countdown&days=68` | 5 | **1.8** | **2,692 ms** | 2,805 ms | 2,805 ms | 2,805 ms | 0 | 0 | Heavy Satori CPU bottleneck (~1.8s single, 2.7s @ c=5) |
| `/api/stats/public` | 20 | 31.0 | 69 ms | 2,520 ms | 2,581 ms | 2,587 ms | 0 | 0 | 2.5s tail during DB contention |

### 4.2 Concurrency Ramp Results (`10 → 50 → 100 → 250 → 500` Concurrent Users)

*(Note: Initial back-to-back ramp caused `c=500` Windows socket spillover into `/quran/1` & `/api/quran/search`, so those two routes were re-measured cleanly with 1.5s–2s cooldowns on `127.0.0.1:3002`.)*

| Scenario | Concurrency | RPS Avg | p50 (ms) | p95/p97.5 (ms) | p99 (ms) | Errors | Non-2xx | Observed Bottleneck |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Home (`/`)** | 10 | 46.8 | 129 | 883 | 1,062 | 0 | 0 | Clean static response |
| Home (`/`) | 50 | **137.8** | 306 | 1,100 | 1,154 | 0 | 0 | Peak throughput |
| Home (`/`) | 100 | 94.8 | 765 | 2,882 | 2,950 | 0 | 0 | Event loop queuing starts |
| Home (`/`) | 250 | 58.3 | 922 | 3,361 | 3,375 | **306** | 0 | **First socket errors at c=250** |
| Home (`/`) | 500 | 62.0 | 2,968 | 4,507 | 4,508 | **1,778** | 0 | Single Node saturation |
| **Surah Reader (`/quran/1`)** *(clean)* | 10 | 32.5 | 280 | 450 | 451 | 0 | 0 | Uncached `ƒ Dynamic` SSR + local gz read |
| Surah Reader (`/quran/1`) | 50 | **37.5** | 1,173 | 1,362 | 1,365 | 0 | 0 | **Breaches 1s latency at c=50** |
| Surah Reader (`/quran/1`) | 100 | 25.0 | 2,069 | 2,145 | 2,145 | 0 | 0 | SSR CPU bottleneck |
| Surah Reader (`/quran/1`) | 250 | **0.3** | 4,172 | 4,172 | 4,172 | 0 | 0 | **Hard collapse at c=250** |
| Surah Reader (`/quran/1`) | 500 | **0.0** | — | — | — | 0 | 0 | **Total starvation at c=500** |
| **Quran Search (`/api/quran/search`)** *(clean)* | 10 | 2.3 | **3,689** | 4,045 | 4,045 | 0 | 0 | **3.7s synchronous 114-file `gunzipSync` freeze** |
| Quran Search | 50 | **367.5** | 126 | 311 | 333 | 0 | **1,470** | Fast HTTP 429 rejections |
| Quran Search | 500 | **364.5** | 712 | 2,398 | 2,443 | 0 | **1,458** | Warm corpus cache + 429 rejections |
| **Login (`POST /api/app/auth/login`)** | 250 | 71.5 | 117 | 3,862 | 3,977 | 320 | 286 | **Postgres `pool.max=4` connection timeout (`5s`)!** |
| Login (`POST /api/app/auth/login`) | 500 | 100.3 | 1,171 | 3,636 | 3,636 | 2,135 | 401 | Rate limited (429) + DB pool exhaustion (500) |
| **Blog Engagement (`GET`)** | 50 | 63.5 | 41 | 2,504 | 2,611 | 0 | 158 | DB pool timeouts + 429 |
| Blog Engagement (`GET`) | 250 | **192.8** | 221 | 3,942 | 3,991 | 307 | 771 | 429 rate limits + DB timeout tail |
| **Blog View (`POST`)** | 100 | **180.3** | 217 | 3,688 | 3,733 | 0 | 721 | 429 rate limits |
| **Blog Like (`POST`)** | 250 | **276.5** | 310 | 3,400 | 3,464 | 252 | 1,106 | 429 rate limits |

- **Server Process Memory & CPU Observed:**
  - Idle `next start`: **195.4 MB RSS**, `121.2s` CPU.
  - Pre-search: **214.7 MB RSS**, `159.9s` CPU.
  - Post-`Quran Search` corpus load: **518.8 MB RSS** (**+304 MB spike** from uncompressed 114-surah corpus cached in Node memory!), `209.5s` CPU.
- **First Breaking Point & Estimated Capacity:**
  1. **Database-backed endpoints (`login`, `blog/engagement`) break first (~20–50 concurrent DB requests)** due to `pool: { max: 4, connectionTimeoutMillis: 5000 }`, throwing `Error: timeout exceeded when trying to connect` under concurrent misses/queries.
  2. **Dynamic Surah SSR (`/quran/[surah]`) collapses at ~100–250 concurrent users** (0.3 req/s at c=250) because `generateStaticParams` is missing (`ƒ Dynamic`).
  3. **Satori OG generation (`/api/og/ramadan`) saturates at ~2–3 req/s** per Node worker without CDN caching.
  4. **Quran catalog APIs falsely return 429 at c=20** due to per-IP rate limiters running on static public data.
  - **Estimated Single-Instance Capacity (Current Code):** ~35–50 concurrent active readers on uncached `/quran/*`, ~135 RPS on `/`, ~20 concurrent DB auth/engagement users. Moving `/quran/[surah]`, `/mushaf/[page]`, and `/adhkar/[category]` to Static/ISR + Vercel Edge CDN increases reader capacity by >20x.

---

## 5. Real-User Monitoring (RUM) Readiness

- `@vercel/analytics/next` (`<Analytics />`) and `@vercel/speed-insights/next` (`<SpeedInsights />`) are already integrated in `src/app/(frontend)/layout.tsx:4-5,188-189`, giving Core Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `TTFB`) tracking once deployed on Vercel.
- **Gap:** Both components currently mount unconditionally ignoring Cookie Consent (`F-005`), and non-Vercel standalone deployments receive zero telemetry (no custom `useReportWebVitals` endpoint).

---

## 6. Top 15 Ranked Speed Improvements

| Rank | Improvement | Target Metric & Estimated Gain | Effort | Risk | Reference |
|---:|---|---|---:|---:|---|
| **1** | **Remove 1.15s blocking `SplashLoader` & inline theme/lite-mode script in `<head>`** | **-1.1s to -1.5s LCP** on `/`, `/ramadan`, `/quran/*`; eliminates FOUC | S | Low | `SplashLoader.tsx:8-33`, `layout.tsx:152-160` |
| **2** | **Gate GTM (`176 KB`) behind Cookie Consent & emit Consent Mode v2** | **-176 KB transfer, -1.2s JS bootup, -915 ms scripting** + GDPR compliance | M | Low | `layout.tsx:142-189` |
| **3** | **Fix `src/lib/adhkar/data.ts` double JSON import & convert `/adhkar*` to Server Components** | **-253 KB raw (-57 KB gz) JS** removed from `/adhkar/*`, `/ramadan`, and `/` (`99.9%` unused chunk `36kjt-th-n9py.js`) | S | Low | `src/lib/adhkar/data.ts:4-11` |
| **4** | **Remove render-blocking Google Fonts `<link>` + duplicate `UthmanicHafs` CSS + preload tweaks** | **-300 ms to -900 ms FCP/LCP** on Slow 3G/4G; stops competing font downloads | S | Low | `layout.tsx:111-137`, `styles.css:47-76` |
| **5** | **Stop PWA first-visit precache storm (`sw.js` + `OfflineBanner`) & remove 431KB TTF / 319KB PNG** | **-3+ MB first-visit background network**, faster Slow 3G LCP (**-5s to -12s**) | M | Low | `public/sw.js:8-91`, `OfflineBanner.tsx:21-35` |
| **6** | **Re-add `generateStaticParams` + CDN ISR (`revalidate=86400`) on `/quran/[surah]`, `/mushaf/[page]`, `/adhkar/[category]`** | **Surah TTFB 206ms -> <20ms**, scales `/quran/*` from ~35 RPS collapse to **>1,000+ RPS edge-cached** | S | Low | `quran/[surah]/page.tsx`, `mushaf/[page]/page.tsx` |
| **7** | **Eliminate `RamadanHub` & `App.tsx` post-mount layout shifts (`CLS 0.451 -> <0.05`)** | **CLS -0.40 on `/ramadan`, -0.35 on `/#/editor`, -0.28 on `/#/projects`** | M | Low | `RamadanHub.tsx`, `App.tsx` |
| **8** | **Defer `GlobalAudioProvider` (`/api/quran/chapters` & `/api/listen/reciters`) + lazy-load `TourProvider` & `driver.css`** | Removes **2 eager API fetches** + **~40 KB JS/CSS** on every non-audio route | S | Low | `GlobalAudioProvider.tsx:249-296`, `styles.css:1` |
| **9** | **Fix Postgres pool sizing/pooling & remove per-IP rate limiting from edge-cached Quran catalog APIs** | Fixes **0% -> 100% reliability** under c=20..100 API bursts; ends 429s on Quran catalog | S | Low | `payload.config.ts:77`, `api/quran/*/route.ts` |
| **10** | **Make `Landing.tsx` mostly Server Component (static sections SSR + small interactive islands)** | Cuts `/` JS & React hydration work (`3,039 ms` bootup -> ~800 ms), **LCP -1.5s** | L | Med | `src/components/Landing.tsx`, `App.tsx` |
| **11** | **Pre-build lightweight Quran search index (async load, avoid 304 MB `gunzipSync` RAM spike)** | Eliminates **3.7s cold-start freeze** & saves **~300 MB Node RAM** | M | Low | `src/lib/quran/server.ts:997-1019` |
| **12** | **Virtualize/window `Al-Baqarah` (286 ayahs) via `windowing.ts` & eliminate double mount fetch** | Cuts `/quran/2` **1.87 MB HTML** & **4,087 ms TBT** to <500 ms | M | Med | `Reader.tsx:103-135`, `windowing.ts` |
| **13** | **Add `public, s-maxage=86400` CDN caching on `/api/quran/search`, `/api/quran/audio`, `/api/og/*`, `/api/listen/reciters`** | Eliminates **1.8s–2.7s** repeated Satori & MP3Quran waits | S | Low | `api/og/*`, `api/listen/reciters`, `api/quran/*` |
| **14** | **Convert `RedesignMedia.tsx` & `Landing.tsx` hero `<img>`s to responsive `<Image>` + delete 21.7 MB dead PNG/JPG/TTF assets** | Cuts hero mobile image transfer ~50–65% and shrinks deployment package | M | Low | `RedesignMedia.tsx`, `Landing.tsx`, `public/images/redesign/` |
| **15** | **Switch `AdhkarAudioProvider` & `AudioPlayer` `preload="auto"` to `metadata` / Lite-Mode aware + reuse single preloader** | Prevents audio memory leak & unnecessary MBs over mobile 3G | S | Low | `audio-context.tsx:492`, `AudioPlayer.tsx:141,539` |

---

## 7. Proposed CI-Enforceable Performance Budget

| Metric / Asset | Core Public Routes (`/`, `/quran/*`, `/blog/*`, `/ramadan`, `/adhkar`) | Rich Interactive Routes (`/#/editor`, `/mushaf/*`) | Enforcement |
|---|---:|---:|---|
| **LCP (Mobile Slow 4G)** | **<= 2,500 ms** | **<= 3,000 ms** | Lighthouse CI |
| **TBT (Mobile Slow 4G, 4× CPU)** | **<= 200 ms** | **<= 350 ms** | Lighthouse CI |
| **INP (Field RUM)** | **<= 200 ms** | **<= 200 ms** | Vercel Speed Insights |
| **CLS** | **<= 0.05** | **<= 0.08** | Lighthouse CI |
| **Initial Client JS (Gzipped)** | **<= 150 KB gz** (`<= 180 KB` max fail) | **<= 250 KB gz** | CI bundle check script |
| **Total Initial Transfer (Slow 4G)** | **<= 750 KB** | **<= 1,200 KB** | Lighthouse CI |
| **Hero / Above-Fold Image** | **<= 80 KB** WebP/AVIF | **<= 100 KB** | `size-budget.test.ts` |
| **Single HTML Document Size** | **<= 150 KB** (<= 250 KB for Surah 2) | **<= 150 KB** | CI check |
