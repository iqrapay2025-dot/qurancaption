# Prioritized Phase 2 Remediation Plan — Aayah Studio

This plan orders every audit defect (`F-001` through `F-064`) and speed improvement (`S-01` through `S-15`) into clear execution phases. **Phase 2 code modifications start ONLY after user approval (`"approved"`).**

---

## Phase A — Fix Before Launch (Mandatory Launch Blockers)

All **6 Critical** and **27 High** findings, grouped into small, single-concern commits with verification proofs.

### Batch A1: Emergency Secret Rotation & Access/Authorization Fixes
1. **`F-001` — Rotate Exposed Google OAuth Credentials (S)**
   - Action: Rotate `GOOGLE_CLIENT_SECRET` in Google Cloud Console; replace `.env.example:45-46` with dummy placeholders; update `.gitignore` (`!.env.example`) so clean template stays tracked.
   - Verification: Confirm `git grep "GOCSPX-"` returns only placeholders/masked comments and old secret is rejected by Google OAuth.
2. **`F-002`, `F-010`, `F-036` — Fix `Projects` Collection Contract & Duplicate ID Regex (M)**
   - Action: In `src/collections/Projects.ts:11-16`, allow `read: selfOrAdminRead` (`admins ? true : ownerOnly`), keep direct Payload REST writes `isAdmin` to prevent quota bypass via `/api/projects`, and have verified app API routes (`/api/app/projects*`, `[id]`, `duplicate`) explicitly verify `owner === user.id`, `user.emailVerified`, and Free limits before calling Payload. In `src/app/(frontend)/api/app/projects/[id]/duplicate/route.ts:13`, change regex to `/^[A-Za-z0-9_-]{1,64}$/` and enforce `totalVerses <= FREE_LIMITS.verses` for Free users.
   - Verification: Real unmocked collection + route integration test proving Users CRUD their own projects, User A cannot read/edit User B's projects (`404`/`403`), Admins can inspect in `/admin`, numeric ID duplication works, and `/api/projects` direct REST write bypass returns `403`.
3. **`F-003`, `F-009` — Close Unauthenticated Export Quota Bypass & Atomic Quota Reservations (M)**
   - Action: Require authenticated verified user on `POST /api/app/export` (or enforce server-side 1-export guest cap bound to HMAC cookie + `failClosed` Redis); move quota reservations (`usage-auto-time`, `usage-verses`, `usage-projects`) to atomic Postgres `INSERT ... ON CONFLICT DO UPDATE ... WHERE count < limit RETURNING count` before invoking Whisper/exports/creates, rolling back on upstream error.
   - Verification: Unauthenticated `POST /api/app/export` returns `401` (or strict 1-use denial on 2nd attempt); concurrent `Promise.all(10)` test on `/api/app/auto-time` stops strictly at quota limit (`3`).

### Batch A2: Rate Limiting, Session Hygiene & Abuse Prevention
4. **`F-004`, `F-015`, `F-017`, `F-034`, `F-042` — Fail-Closed Rate Limiting & Hardened IP Extraction (M)**
   - Action: Invert `rateLimit()` default in `src/lib/app/rate-limit.ts` (or pass `{ failClosed: true }` explicitly on all auth, reset, billing, contact, newsletter, email, and AI routes); add FIFO/LRU cap at `MEMORY_MAX_ENTRIES = 5000`; replace custom IP parsing in `og/ramadan/route.tsx:77` with hardened `clientIp(req)`; gate `x-vercel-forwarded-for` behind `process.env.VERCEL === "1"`; add dual per-IP + per-email buckets on login/signup/forgot/resend/newsletter; add rate limiting to `/api/og/ayah`, `/api/quran/mushaf`, `/api/verify`, `/api/app/presets`, `/api/app/projects*`, `/api/app/usage`, `/api/app/auth/google/callback`, `/api/app/billing/webhook/paystack`, and unsubscribe endpoints. Remove strict per-IP limit on static read-only Quran catalog routes (`/api/quran/chapters`, `/verses`, `/tafsir`, `/translations`, `/reciters`) if served via public CDN cache (`F-027`).
   - Verification: Unit tests for Redis error path + `failClosed: true` returning `429/503`; verify `memory.size <= 5000`; verify `/api/og/ayah` enforces `429` on burst.
5. **`F-007` — Revoke Server Sessions on Logout & Tighten JWT Lifetime (M)**
   - Action: In `src/app/(frontend)/api/app/auth/logout/route.ts`, authenticate current user and remove current `sid` from `users.sessions` in Postgres before clearing cookie (plus add optional `allDevices` revocation); reduce `tokenExpiration` in `Users.ts:16` from 365 days to 14–30 days; delete prior `sid` during sliding renewal in `/api/app/auth/me`.
   - Verification: Capturing cookie, calling `POST /api/app/auth/logout`, and replaying the old cookie to `GET /api/app/account` or `/api/app/auth/me` must return `404`/`{ user: null }`.
6. **`F-008` — Require Email Verification for Newsletter Activation & Email Triggers (S)**
   - Action: In `PATCH /api/app/account`, return `403` when an unverified user tries enabling `fridayReminderEnabled`, `blogNewsletterEnabled`, or `ramadanDailyEnabled` or triggering confirmation emails.
   - Verification: Unverified signup session calling `PATCH /api/app/account` with `{ fridayReminderEnabled: true }` returns `403` and inserts zero rows in `newsletter-subscribers`.
7. **`F-016` — Harden Audio Uploads (`/api/quran/transcribe` & `/api/app/auto-time`) (M)**
   - Action: Pre-check `Content-Length`, enforce `file instanceof Blob`, validate MIME allowlist + magic bytes (`ID3`/MP3 frame, `RIFF`/`WAVE`, `OggS`, `ftyp`, WebM EBML), never proxy raw client `file.type` header, add `AbortSignal.timeout(30_000)` to OpenAI Whisper calls, and remove `HF_TOKEN` / raw `err.message` leaks.
   - Verification: Uploading text disguised as `.mp3` returns `400`; string `audio=foo` returns `400`; mocked timeout rejects cleanly with `504`/`502`.

### Batch A3: Billing Integrity (Flutterwave & Paystack)
8. **`F-011`, `F-012`, `F-037` — Fix Flutterwave Currency/Cancel/Refund Gaps & Paystack Non-Charge Claims (L)**
   - Action: Replace duplicated validation in `flutterwave/confirm/route.ts:73-79` with `flutterwaveValidateTransaction()` (`["NGN","GHS","USD"]` allowlist); decide product model for Flutterwave (one-time 30-day pass without `payment_plan` OR full subscription cancel integration in `/billing/cancel` & `DELETE /account` + refund/chargeback webhook revocation); normalize `tx.plan` in Paystack webhook/confirm; wrap non-charge Paystack event claims in `try/catch` calling `releaseEvent()` and remove static `"unknown"` keys; remove hardcoded fallback plan IDs in `flutterwave-plan.ts:21-23` in production.
   - Verification: Confirm route rejects `UGX` with `400`; Paystack `refund.processed` with `transaction_reference` revokes `proUntil` even if retried after a transient DB error.

### Batch A4: Privacy, Consent, Unsubscribe & Account Deletion
9. **`F-005` — Fix Broken Cookie Consent Gate (M)**
   - Action: Replace unconditional `<Script src="...gtm.js">` + `<Analytics />` + `<SpeedInsights />` in `src/app/(frontend)/layout.tsx:142-189` with `<AnalyticsGate />` that loads analytics ONLY after `cookie_consent_choice === "accepted"` (and emits Google Consent Mode v2 denied defaults). Fix `src/lib/app/consent.ts`.
   - Verification: Playwright E2E test confirming 0 `googletagmanager.com` requests when banner is dismissed or `Decline` is clicked, and loaded after `Accept`.
10. **`F-013`, `F-014`, `F-026`, `F-040` — Synchronize Unsubscribes, Full Account Deletion & GDPR Export (M)**
    - Action: Synchronize both `users` and `newsletter-subscribers` by normalized email in `api/app/unsubscribe/friday` and `api/ramadan/unsubscribe`; delete matching `newsletter-subscribers` docs inside `DELETE /api/app/account`; replace `DEFAULT_SECRET` fallback in HMAC helpers with fail-closed `UNSUBSCRIBE_SECRET || PAYLOAD_SECRET`; include all user data (`billing-events`, `usage-verses`, `usage-auto-time`, `newsletter-subscribers`, preferences, `avatarUrl`) in `/api/app/account/export`.
    - Verification: Unit & integration tests showing opt-out from Friday/Ramadan excludes user on next cron query across both collections, and deleted account leaves zero active subscriber rows.
11. **`F-022` — Update Privacy, Terms, and Refunds Legal Pages (M)**
    - Action: Document controller entity & address, DPO/privacy contact, voice uploads to OpenAI/HuggingFace, Aladhan GPS/city sharing, Google OAuth/GTM/Fonts, Vercel, Upstash, Brevo/Resend, `clientId`, lawful bases, retention timelines, and Nigeria NDPC + GDPR rights in `privacy/page.tsx`; add Flutterwave to `terms/page.tsx`; resolve `TODO(owner)` in `refunds/page.tsx`.

### Batch A5: Database Migrations, Build Safety, Domain & Cron Reliability
12. **`F-018`, `F-019`, `F-020`, `F-045`, `F-046` — Fix Broken Migrations & Missing Indexes (M)**
    - Action: Remove `DO $$ ... EXCEPTION $$` around `ALTER TYPE ... ADD VALUE` in `20261130_115000`; fix `down()` scripts; guard `20261130_152000` against overwriting `status = 'unsubscribed'`; add a new migration adding `payload_locked_documents_rels.post_likes_id` + FK + index AND creating indexes on `users(email_token)` (partial), `users(billing_status, pro_until)`, `users(subscription_ref)`, `billing_events("user")`, `billing_events(reference)`, and `posts(status, published_at DESC)`.
    - Verification: Run clean forward (`migrate`) -> reverse (`migrate:down`) -> forward test on a fresh local/CI Postgres database.
13. **`F-021`, `F-023`, `F-024`, `F-025`, `F-028`, `F-032` — Build/Deploy Hardening, Timeouts, Healthcheck & Domain Fix (M)**
    - Action: Fail hard on migration error in `scripts/build.mjs` (no `--force-accept-warning`, use `pnpm exec`); add `ALLOW_INDEXING` to `.env.example` & `instrumentation.ts`; fix `siteUrl()` in `src/lib/site.ts:5` to accept any valid HTTPS custom domain; add `export const maxDuration = 60` + `timedOut` flag guard to all 4 cron routes; add `AbortSignal.timeout(10_000)` to Paystack, Flutterwave, Brevo, Resend, AlAdhan, and Mushaf fetches; add `GET /api/health` + log `error.digest` in `error.tsx`/`global-error.tsx`.
14. **`F-006`, `F-033` — Add GitHub Actions CI & Clean Critical Dependencies (M)**
    - Action: Remove unused `monaco-editor` from `package.json`; upgrade/patch `zod`, `undici`, `vitest`/`happy-dom`; create `.github/workflows/ci.yml` pinned by commit SHA.

### Batch A6: Launch-Blocking Speed & SEO Wins (Targets: Mobile LCP < 2.5s, JS < 150KB gz, SEO > 95)
15. **`F-029`, `F-049`, `F-050`, `F-030`, `F-031` — Top Speed & SEO Overhaul (L)**
    - Remove blocking 1.15s `SplashLoader` overlay on `/` (`SplashLoader.tsx`) and inline `qcs-theme-init` before paint to prevent FOUC (`S-01`).
    - Remove render-blocking Google Fonts `<link>` + duplicate `UthmanicHafs` CSS (`S-03`).
    - Fix `src/lib/adhkar/data.ts` (stop importing duplicate 141KB `adhkar.json`, derive from category map) and convert `/adhkar` & `/adhkar/[category]` to Server Components with `generateStaticParams` (`S-02`).
    - Defer `GlobalAudioProvider` `/api/quran/chapters` & `/api/listen/reciters` fetches until playback/`/listen` (`S-04`), and lazy-load `TourProvider` tour definitions.
    - Stop PWA first-visit precache storm (`public/sw.js` & `OfflineBanner.tsx`), strip 431KB TTF & 319KB PNG, add LRU cache eviction, consolidate 4 manifests into 1 (`S-05`).
    - Remove `alternates: { canonical: "/" }` from root `layout.tsx`, fix double brand titles, expand `sitemap.ts` with blog/adhkar/mushaf/planner, add JSON-LD (`F-031`).
    - Re-add `generateStaticParams` + CDN caching on `/quran/[surah]`, `/mushaf/[page]`, `/api/quran/*`, `/api/listen/reciters` (cached in Redis/CDN), `/api/og/*` (`F-027`, `F-060`).

---

## Phase B — Fix Within 30 Days Post-Launch

- **`F-035`**: Enable `cookies: { secure: process.env.NODE_ENV === "production", sameSite: "Lax" }` on `Admins` and `Users`.
- **`F-038`**: Remove `localhost:3000/3001` from production `payload.config.ts` CSRF origins; stop trusting `x-forwarded-host` in `csrf()`.
- **`F-039`**: Upgrade CSP to nonce-based `script-src` without `'unsafe-inline'` and restrict `img-src`/`media-src` wildcards.
- **`F-041`**: Redact plaintext emails & raw payloads from server logs across auth/cron/billing routes.
- **`F-043`, `F-044`, `F-047`, `F-048`**: HMAC visitor cookie for blog likes + Redis view deduplication; strict allowlist/integer validation on Quran verses & search; host allowlist for `avatarUrl`; fix `DevTimeTravelTool.tsx` Hooks order + `NODE_ENV` guard.
- **`F-051`**: Enable skip-link (`addBypassLinks: true`), add `<main>` landmark on `Landing.tsx`, restore `data/quran/tafsir/ibn_kathir/105.json.gz`, update `"106 Adhkar"` copy dynamically to `112`, fix `TafsirDrawer` focus ring & smooth-scroll reduced motion.
- **`F-052`**: Remove double rate limiting on `/api/app/rate`; return real `savedCount` in `/api/app/usage`; include Flutterwave users in billing-reminders cron.
- **`F-053`, `F-054`**: Delete 22.1 MB of orphaned PNG/JPG/TTF assets (`public/images/redesign/*.png`, `makkah-mosque.jpg`, `Almarai-*.ttf`), convert hero/feature cards to `next/image`, add `LICENSES.md`/`OFL-LICENSES.md` files, and author `docs/deployment-and-rollback.md`, `docs/backup-and-restore.md`, `docs/email-deliverability.md`.
- **`F-055`**: Add access tests for all 9 remaining collections, real Postgres integration tests for `Projects`/`Billing`, Redis failure tests for `rate-limit.ts`, and wire `tests/e2e` into CI.
- **Performance Architecture (`S-06..S-12`)**: Convert static sections of `Landing.tsx` to Server Components; add virtualization/windowing (`windowing.ts`) for 286-ayah `Al-Baqarah` Reader and avoid double-fetching verses on mount.

---

## Phase C — Backlog

- **`F-056`, `F-057`, `F-058`, `F-059`, `F-061`, `F-062`, `F-063`**: Escape URLs in email templates; sanitize 500 error text in `/api/quran/mushaf`; remove unused `BodyCustomCode` & configure `Media` upload `limits.fileSize`; move `readJson()` after `rateLimit()` with `maxBytes`; implement missing `down()` migrations + `ON DELETE CASCADE`; expand `instrumentation.ts` env startup checks; clean dead env vars & stale `.figma/make/*` / `AGENTS.md` docs; migrate `payload@4.0.0-beta.3` to Payload 4.0 GA once released.
- **Product Enhancements**: Cloud sync across devices for Hifz Planner, Bookmarks, Adhkar streaks, and Ramadan Tracker; pre-built Quran search index / async `.json.gz` loading; optimize WebM export buffer memory in `src/lib/overlay.ts`.
