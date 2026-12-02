# Pre-Launch Audit Running Notes — Aayah Studio

**Audit Date:** 2026-12-02  
**Mode:** Phase 1 Read-Only Audit (`/audit/*`, `/tests/e2e/*`, `/tests/load/*` only)

## 1. Automated Baseline Results
- `npx tsc --noEmit`: Pass (0 errors).
- `pnpm test` (`vitest run`): 94/94 files, 773/773 tests passed (`214.28s`), zero skipped/failing. All DB/Payload routes mocked.
- `npx next build`: Pass (`EXIT=0`, 95 static pages, `ƒ Proxy (Middleware)` compiled from root `middleware.ts`).
- `pnpm audit`: 34 vulnerabilities (8 High: `zod`, `undici`, `happy-dom`, `ws`; 19 Moderate incl. `esbuild`, `dompurify`; 7 Low).
- ESLint: Missing lint script in `package.json`.
- Secret scan: `.env*` gitignored (`git ls-files .env*` empty), but `.env.example:45-46` contains unmasked `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` (`GOCSPX-****`).

## 2. Live Production Runtime Probes (`http://localhost:3002`)
- `/robots.txt`: `User-agent: * / Disallow: /` (`ALLOW_INDEXING` unset at build time) + `<meta name="robots" content="noindex, nofollow" />`.
- `/api/graphql` POST: `404`.
- Payload REST collections (`/api/users`, `/api/admins`, `/api/projects`, `/api/billing-events`, `/api/newsletter-subscribers`, `/api/usage-verses`): `403`.
- Middleware (`middleware.ts` -> `POST /api/users/login` x6 rapid): `401, 401, 401, 401, 401, 429`.
- **Reproduced `[F-003]` live:** Unauthenticated `POST /api/app/export` (valid 2-verse SRT JSON, `Origin: http://localhost:3002`, no cookies) returned `HTTP 200` (`323 bytes`) with full SRT output — bypassing both `emailVerified` and the 40-verse monthly Free allowance.

## 3. Production Build Bundles & Lighthouse Highlights
- Total client JS: 131 chunks, `5,045.5 KB raw` (`1,526.5 KB gz`).
- Initial JS per route: `834.9 KB - 1,227.8 KB raw` (`255.4 KB - 350.0 KB gz`) — **100% of audited routes exceed 200 KB gz budget**.
- `/quran/2` HTML document: `1,869.4 KB` uncompressed raw.
- Chunk `36kjt-th-n9py.js` (`253.4 KB raw / 56.8 KB gz`, Adhkar/Quran JSON) downloaded onto `/` with **99.91% unused bytes** (`51.37 KB / 51.41 KB` wasted).
- Lighthouse Slow 4G (12 routes): Perf `24–59`, LCP `4,674–10,097 ms`, TBT `1,075–4,087 ms`, CLS `0.000–0.451` (`/ramadan` `0.451`, `/#/editor` `0.352`, `/#/projects` `0.289`, `/adhkar` `0.129`), SEO `66–69` (`is-crawlable`), A11y `87–96`.
- Lighthouse Slow 3G (12 routes): Perf `15–47`, LCP `19,834–32,534 ms`, TBT `950–5,319 ms`.

## 4. Load Test Findings (`autocannon` on `127.0.0.1:3002`)
- Static Quran catalog APIs hit `HTTP 429` at c=20 (`chapters`: 261 non-2xx, `verses` Surah 2: 280, `search`: 353, `tafsir`: 278).
- `/api/og/ramadan`: `1.8 req/s` @ c=5, `p50=2692ms`.
- `/api/listen/reciters`: `2,199ms` cold (`mp3quran.net`), `162.3 req/s` (`p50=57ms`) warm.
- `/quran/1` (`ƒ Dynamic`): `32.5 req/s` (`c=10`, `p50=280ms`), `37.5 req/s` (`c=50`, `p50=1173ms`), `25 req/s` (`c=100`, `p50=2069ms`), collapses to `0.3 req/s` at `c=250` and `0 req/s` at `c=500`.
- `/api/quran/search`: `3,689ms` p50 on cold corpus load (`gunzipSync` 114 files -> +304 MB Node RSS spike `214.7 MB -> 518.8 MB`), then `367 req/s` (mostly 429).
- `POST /api/app/auth/login` & `GET /api/blog/engagement`: DB connection pool (`max: 4`) saturated with `timeout exceeded when trying to connect` (5s).

## 5. Live Browser E2E Smoke Verification (`http://localhost:3002`, `1280x800`)
- **`/` (`F-005` reproduced live):** Welcome tour overlay initially occluded Cookie Consent until `Skip`; clicking `Decline` hid the banner (even after reload), yet `GET https://www.googletagmanager.com/gtm.js?id=GTM-KPB88WMD` (`200`) and `POST https://www.google-analytics.com/g/collect?v=2&tid=G-EJRSEESEKV...` continued firing on `/` and every subsequent route. All 7 app routes also logged console MIME errors for `404` `/_vercel/insights/script.js` & `/_vercel/speed-insights/script.js`.
- **`/quran/2`:** Slow initial load & `body.innerText()` timeout due to 286-verse DOM size; `288` `[dir="rtl"]` nodes rendered and Ayah 2:1 Tafsir dialog opened & closed cleanly on `Escape`.
- **`/mushaf/1` -> `/mushaf/2`, `/adhkar/morning`, `/ramadan`, `/#/editor`, `/offline`, `/nonexistent-audit-404`:** All functional checks passed (`/mushaf/2` pagination, Adhkar counter `3 Tap -> 2 Tap`, Ramadan Day 21 heatmap-sidebar sync, Caption Studio `Export captions` modal with SRT preview, clean `404` without stack trace).
