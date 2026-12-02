# Pre-Launch Security, Performance & QA Audit Report — Aayah Studio

**Date:** 2026-12-02  
**Auditor Role:** Principal Engineer / Security Auditor / Performance Engineer / QA Lead  
**Audit Mode:** Phase 1 Read-Only Audit + Live Production Server (`next build` + `next start -p 3002`), Lighthouse, Load Tests, & Browser E2E Verification  
**Stack:** Next.js `16.4.6` (Turbopack) · React `19.3.1` · Payload CMS `4.0.0-beta.3` · PostgreSQL (`@payloadcms/db-postgres`) · Vercel Blob · Upstash Redis · Paystack & Flutterwave · Brevo / Resend  

---

## 1. Executive Summary & Launch Recommendation

### Recommendation: **NO-GO** *(Do Not Launch Until Phase A Launch Blockers Are Remediated)*

Aayah Studio has strong foundational engineering in several high-risk areas — notably **Google OAuth PKCE/nonce/state verification**, **HMAC-SHA512/verif-hash timing-safe webhook verification**, **billing charge reference deduplication (`grantProPeriod`)**, **`CRON_SECRET` timing-safe enforcement**, **SQL parameterization**, **SSRF allowlisting**, **path-traversal safety**, and **773/773 passing Vitest unit tests**.

However, hostile inspection and live production testing exposed **33 launch-blocking defects (6 Critical, 27 High)** that would cause immediate production failures, security/billing bypasses, legal non-compliance, search de-indexing, and poor mobile performance:

1. **Live Secret Exposure:** Real Google OAuth credentials (`GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` with `GOCSPX-****` prefix) sit in `.env.example:45-46` (protected from Git only by `.env*` in `.gitignore:7`).
2. **Broken Core Feature in Production (`Projects`):** `src/collections/Projects.ts:11-16` locks `create/update/delete` to `isAdmin` while app API routes pass `{ user, overrideAccess: false }`, and `api/app/projects/[id]/duplicate/route.ts:13` validates IDs against a UUID regex that rejects Postgres integer IDs. Mocked unit tests hid both defects.
3. **Live Verified Quota Bypass (`POST /api/app/export`):** Reproduced on `http://localhost:3002` — omitting cookies lets any caller bypass `emailVerified` and the 40-verse monthly Free allowance (up to 600 verses/hr/IP). Concurrently, TOCTOU races allow parallel bypass of paid OpenAI Whisper `/api/app/auto-time` caps.
4. **Fail-Open Rate Limits & Unrevoked 1-Year Sessions:** Every custom auth, billing, contact, newsletter, and transcription-adjacent route omits `{ failClosed: true }` (`rate-limit.ts:70-98`), `logout` never deletes server-side `users.sessions`, unverified users can force-enroll victim emails via `PATCH /api/app/account`, and `flutterwave/confirm` lacks a currency allowlist (`["NGN","GHS","USD"]`) while creating recurring plans with no cancel/refund support.
5. **Non-Compliant Privacy, Broken Cookie Consent & Broken Unsubscribes:** Google Tag Manager (`176 KB`) and Vercel Analytics execute even after clicking **Decline**; Friday & Ramadan unsubscribe routes leave `newsletter-subscribers` active; `DELETE /api/app/account` leaves deleted accounts active in `newsletter-subscribers`; `/privacy` omits OpenAI/HuggingFace voice uploads, Aladhan GPS sharing, Google, Upstash, and Nigeria NDPA 2023 disclosures.
6. **Database Migration Failures & Indexing Blindspot:** `20261130_115000` puts `ALTER TYPE ... ADD VALUE` inside a PL/pgSQL `EXCEPTION` block (runtime Postgres error); `20261201_040000` omits `payload_locked_documents_rels.post_likes_id`; `scripts/build.mjs` swallows migration failures; `ALLOW_INDEXING` is omitted from `.env.example`, causing `/robots.txt` (`Disallow: /`) and `<meta name="robots" content="noindex">` in production builds (`SEO = 69/100`).
7. **Severe Mobile Performance Deficit:** Every route ships **255–350 KB gz JS** (100% > budget), `/` hits **5.8s LCP (Slow 4G) / 30.7s LCP (Slow 3G)** with **41/100 Perf**, `/ramadan` has **0.451 CLS**, and load tests saturated Postgres `pool.max=4` (`timeout exceeded`) and triggered HTTP 429s on immutable Quran catalog APIs.

---

## 2. Severity Summary & Risk Heat Map

| Severity | Count | Percentage |
|---|---:|---:|
| **Critical** | **6** | 9.4% |
| **High** | **27** | 42.2% |
| **Medium** | **22** | 34.4% |
| **Low** | **7** | 10.9% |
| **Info** | **2** | 3.1% |
| **Total** | **64** | **100%** |

| Risk Area | Risk Rating | Crit | High | Med | Low | Info | Primary Exposure |
|---|---|---:|---:|---:|---:|---:|---|
| **Auth, Sessions & Access Control** | 🔴 CRITICAL | 2 | 4 | 4 | 0 | 0 | `Projects.ts` broken contract, unrevoked 1-yr JWTs, unverified email newsletter hijack, OAuth secret in `.env.example`, no dual IP/email rate limits |
| **Billing & Quotas** | 🔴 CRITICAL | 1 | 3 | 1 | 0 | 0 | Live anonymous `/api/app/export` bypass, Whisper TOCTOU race, Flutterwave currency & recurring cancel/refund gaps |
| **Rate Limiting & DoS** | 🔴 CRITICAL | 1 | 3 | 2 | 1 | 0 | Missing `failClosed: true`, unbounded memory Map, spoofable IP headers, unthrottled `/api/og/ayah` & `/api/verify`, invalid upload checks |
| **Privacy, Legal & Email** | 🔴 CRITICAL | 1 | 3 | 3 | 1 | 0 | Non-functional Cookie Consent (`gtm.js` loads on Decline), broken Friday/Ramadan unsubscribes, incomplete delete/export, incomplete NDPA/GDPR policy |
| **Database & Migrations** | 🔴 HIGH | 0 | 3 | 2 | 1 | 1 | Subtransaction `ALTER TYPE` crash, missing `post_likes_id`, broken `down()` scripts, unindexed `users.email_token`, `pool.max=4` exhaustion |
| **CI/CD, Build, Ops & Supply Chain** | 🔴 CRITICAL | 1 | 5 | 2 | 1 | 1 | Zero CI workflows, swallowed build migrations, `siteUrl()` custom-domain bug, missing timeouts/healthcheck/runbooks, 34 npm advisories |
| **Performance, SEO, A11y & Content** | 🔴 HIGH | 0 | 6 | 8 | 3 | 0 | 5.8–10.1s 4G LCP (19.8–32.5s 3G), 255–350 KB gz JS, CLS 0.451 (`/ramadan`), `noindex`/`canonical: "/"`, SW precache storm, missing Surah 105 tafsir |

---

## 3. Automated Checks Baseline

- **TypeScript (`npx tsc --noEmit`):** **PASS** (`0` errors).
- **Unit Tests (`pnpm test` — Vitest `5.0.5`):** **PASS** — **94/94 test files, 773/773 tests passed** in `214.28s`. *Critical gap:* all API & access tests mock `getPayloadClient()`, masking real DB/collection bugs (`F-002`, `F-010`, `F-055`). Zero `.spec` / Playwright tests were previously present.
- **Linter:** **MISSING** — no `eslint` or lint script in `package.json`.
- **Production Build (`npx next build`):** **PASS** (`EXIT=0`, 95 static pages generated, root `middleware.ts` compiled as `ƒ Proxy`).
- **Dependency Audit (`pnpm audit`):** **34 advisories** (**8 High**, 19 Moderate, 7 Low):
  - High: `zod` (`payload`), `undici` (`payload`), `happy-dom` (`vitest` dev), `ws` (`vitest>happy-dom` dev).
  - Moderate: `dompurify` (`monaco-editor`, unused in `src/`), `esbuild` (`@payloadcms/db-postgres>drizzle-kit`).
- **Git & Secret Hygiene:** `.env*` gitignored (`git ls-files .env*` empty), but `.env.example:45-46` holds real unmasked Google OAuth client ID & secret (`GOCSPX-****`).

---

## 4. Payload CMS Collection Access Matrix

| Collection (`slug`) | `read` | `create` | `update` | `delete` | `admin` | Security / Functional Verdict |
|---|---|---|---|---|---|---|
| `admins` | `isPayloadAdmin` | `() => false` | `isPayloadAdmin` | `isPayloadAdmin` | Default (`Admins`) | Safe access; add `cookies.secure: isProd` (`F-035`) |
| `media` | `() => true` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | Safe (no SVG); add explicit `limits.fileSize` (`F-058`) |
| `folders` / `tags` | `isAdmin` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | Safe admin-only |
| `users` | `selfOrAdminRead` | `isAdmin` | `isAdmin` | `isAdmin` | `() => false` | Sensitive auth/billing fields locked (`create/update: false`); reduce 365d token TTL (`F-007`) & add `cookies.secure` (`F-035`) |
| **`projects`** | `ownerOnly` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | **BROKEN (`F-002`)**: blocks customer writes (`overrideAccess: false`) & blocks admin reads |
| `billing-events` | `isAdmin` | `() => false` | `() => false` | `() => false` | N/A | Safe append-only ledger via internal `overrideAccess: true` |
| `usage-verses` / `usage-projects` | `isAdmin` | `isAdmin` | `() => false` | `() => false` | `() => false` | Safe; requires atomic `ON CONFLICT` reservations (`F-009`) |
| `usage-auto-time` | `isAdmin` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | Requires atomic `ON CONFLICT` reservation (`F-009`) |
| `posts` | Published or `isAdmin` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | Safe; `likeCount`/`viewCount`/`newsletterSentAt` locked |
| `post-likes` | `isAdmin` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | Access safe; **migration missing `post_likes_id` in `payload_locked_documents_rels` (`F-019`)** |
| `newsletter-subscribers` | `isAdmin` | `isAdmin` | `isAdmin` | `isAdmin` | N/A | Fields safe; fix broken cron unsubscribes & delete cascade (`F-013`, `F-014`) |

---

## 5. Complete Findings Table (Sorted by Severity)

*(Full structured export with RFC-4180 escaping is in [FINDINGS.csv](./FINDINGS.csv).)*

### Launch Blockers — Critical (6)

| ID | Category | Title | Location | Concrete Fix |
|---|---|---|---|---|
| **F-001** | Security / Secrets | Real Google OAuth credentials committed in `.env.example` | `.env.example:45-46` | Rotate `GOOGLE_CLIENT_SECRET`; replace with placeholders |
| **F-002** | Authorization / Functional | Broken `Projects` collection access contract breaks app writes & admin reads | `src/collections/Projects.ts:11-16` | Allow admin reads (`selfOrAdminRead`); enforce owner & quotas before server mutations; add real tests |
| **F-003** | Billing / Authorization | Unauthenticated guests bypass email verification & 40-verse monthly export quota *(verified live HTTP 200)* | `src/app/(frontend)/api/app/export/route.ts:54-104` | Require auth or durable HMAC+Redis (`failClosed`) 1-export guest cap |
| **F-004** | Security / Rate Limiting | Auth, billing, contact, newsletter & Whisper routes fail open on Redis outage | `src/lib/app/rate-limit.ts:70-98` | Default `failClosed: true` in prod across all auth/billing/mail/AI routes |
| **F-005** | Privacy / Compliance | Cookie consent banner non-functional (`gtm.js`, GA4 beacons & Vercel scripts load on Decline *(verified live)*) | `src/app/(frontend)/layout.tsx:142-189` | Gate GTM, Analytics & SpeedInsights behind `<AnalyticsGate />` checking consent |
| **F-006** | CI/CD | Zero GitHub Actions workflows or automated lint checks | `.github/workflows` | Add pinned CI workflow (`test`, `tsc`, `lint`, `build`, `audit`) |

### Launch Blockers — High (27)

| ID | Category | Title | Location | Summary Fix |
|---|---|---|---|---|
| **F-007** | Auth / Sessions | `logout` doesn't revoke Postgres `users.sessions`; 1-year JWTs accumulate | `src/app/(frontend)/api/app/auth/logout/route.ts:4-8` | Delete `sid` on logout, reduce `tokenExpiration` to 14–30d, prune on renewal |
| **F-008** | Auth / Abuse | Unverified accounts force-activate `newsletter-subscribers` & spam victims | `src/app/(frontend)/api/app/account/route.ts:15-179` | Enforce `isEmailVerified(user)` (403) before updating email prefs |
| **F-009** | Security / Race | TOCTOU races bypass OpenAI Whisper `auto-time`, export, and project quotas | `src/app/(frontend)/api/app/auto-time/route.ts:48-109` | Atomic Postgres `ON CONFLICT DO UPDATE WHERE count < limit` reservation |
| **F-010** | Functional / Data | `duplicate` project route rejects all numeric Postgres IDs (UUID regex) | `src/app/(frontend)/api/app/projects/[id]/duplicate/route.ts:13` | Accept `/^[A-Za-z0-9_-]{1,64}$/` + check `emailVerified` & verse cap |
| **F-011** | Billing / Security | Missing currency allowlist in Flutterwave `confirm` allows low-currency bypass | `src/app/(frontend)/api/app/billing/flutterwave/confirm/route.ts:73-79` | Reuse `flutterwaveValidateTransaction()` (`["NGN","GHS","USD"]`) |
| **F-012** | Billing / Compliance | Flutterwave creates recurring plans with no cancel route & ignores refund webhooks | `src/lib/app/billing.ts:185-200` | Remove `payment_plan` or implement cancel API + refund/chargeback webhook revocation |
| **F-013** | Privacy / Email | Friday & Ramadan unsubscribes leave `newsletter-subscribers` active | `src/app/(frontend)/api/app/unsubscribe/friday/route.ts:47-52` | Sync both `users` and `newsletter-subscribers` by normalized email |
| **F-014** | Privacy / Erasure | `DELETE /api/app/account` leaves deleted user active in `newsletter-subscribers` | `src/app/(frontend)/api/app/account/route.ts:235-245` | Delete matching `newsletter-subscribers` docs during account erasure |
| **F-015** | Security / DoS | Unbounded in-memory rate-limit Map OOM + spoofable IP extraction (`og/ramadan`) | `src/lib/app/rate-limit.ts:37-60` | Add hard LRU cap; unify `clientIp(req)`; gate `x-vercel-forwarded-for` |
| **F-016** | Security / Upload | Audio upload routes lack `Blob`/magic-byte check, `Content-Length` cap, OpenAI timeout & error masking | `src/app/(frontend)/api/quran/transcribe/route.ts:46-181` | Add pre-check, strict MIME + magic bytes, `AbortSignal.timeout(30s)`, generic 500/503 |
| **F-017** | Security / Rate Limit | Expensive `/api/og/ayah`, `/api/quran/mushaf`, `/api/verify`, `/api/app/presets`, `/api/app/projects*`, Paystack webhook unrated | `src/app/(frontend)/api/og/ayah/route.tsx:6-17` | Add targeted `rateLimit()` on all listed dynamic routes |
| **F-018** | Database / Migrations | `20261130_115000` runs `ALTER TYPE ADD VALUE` inside PL/pgSQL `EXCEPTION` subtransaction | `src/migrations/20261130_115000_add_newsletter_subscriber_preferences.ts:5-8` | Move `ALTER TYPE ... ADD VALUE IF NOT EXISTS` to top-level SQL |
| **F-019** | Database / Migrations | `20261201_040000` omits `payload_locked_documents_rels.post_likes_id` + FK | `src/migrations/20261201_040000_blog_engagement.ts:8-50` | Add migration adding `post_likes_id` + FK + index |
| **F-020** | Database / Migrations | Multiple `down()` migrations crash on rollback (`CASCADE` / unguarded enum downcast) | `src/migrations/20261029_141240_usage_limits.ts:89-96` | Add `IF EXISTS` and safe data cleanup in `down()` |
| **F-021** | Build / Deployment | `scripts/build.mjs` swallows migration failures & uses `--force-accept-warning` | `scripts/build.mjs:18-22` | Fail hard on migration error; run `pnpm exec payload migrate` safely |
| **F-022** | Privacy / Legal | Privacy policy omits OpenAI/HF voice audio, Aladhan GPS, GTM, Upstash, controller & NDPA rights | `src/app/(frontend)/privacy/page.tsx:7-20` | Update `/privacy`, `/terms` (Flutterwave), and `/refunds` (`TODO` removal) |
| **F-023** | SEO / Deployment | `ALLOW_INDEXING` missing from `.env.example`; prod build serves `Disallow: /` & `noindex` *(verified live)* | `src/app/(frontend)/robots.txt/route.ts:3-9` | Set & document `ALLOW_INDEXING=true` in production build env |
| **F-024** | Deployment / Domain | `siteUrl()` ignores any `NEXT_PUBLIC_SITE_URL` without `'aayahstudio'` | `src/lib/site.ts:3-12` | Accept any valid `http/https` `NEXT_PUBLIC_SITE_URL` consistently |
| **F-025** | Cron / Reliability | Crons omit `maxDuration = 60` & `blog-newsletter` stamps unsent posts on 50s timeout | `src/app/(frontend)/api/cron/blog-newsletter/route.ts:52-212` | Export `maxDuration = 60`; set `timedOut` guard; paginate batching |
| **F-026** | Security / Secrets | Hardcoded `DEFAULT_SECRET` fallback in email unsubscribe HMAC signers | `src/lib/app/blog-newsletter.ts:8-13` | Fail closed in prod; decouple `UNSUBSCRIBE_SECRET` from `CRON_SECRET` |
| **F-027** | Performance / DB Pool | Load test saturated Postgres `pool.max=4` & rate-limited static Quran catalog APIs | `src/payload.config.ts:74-81` | Remove per-IP RL from edge-cached Quran catalog; tune DB pooling/PgBouncer; edge-cache OG & reciters |
| **F-028** | Reliability / Timeouts | Paystack, Flutterwave, Brevo, Resend, AlAdhan & Mushaf `fetch` calls lack timeouts | `src/lib/app/billing.ts:87-150` | Add `AbortSignal.timeout(10_000)` on all outbound fetches |
| **F-029** | Performance / CWV | 255–350 KB gz JS per route + 1.15s `SplashLoader` give 40–41 Perf & 5.8s–30.7s LCP | `src/components/SplashLoader.tsx:8-33` | Remove blocking splash, defer root providers/GTM, deduplicate Adhkar, SSR Landing |
| **F-030** | Performance / PWA | SW & `OfflineBanner` precache storm (19 assets + 14+16 routes), zero LRU eviction, 4 manifests | `public/sw.js:8-91` | Trim precache, remove eager `CACHE_PAGES` blast, add LRU cap & single manifest |
| **F-031** | SEO / Indexing | Root `canonical: "/"` inherited by 15+ routes; incomplete sitemap; double titles; zero JSON-LD | `src/app/(frontend)/layout.tsx:45` | Explicit per-route canonicals, SSR Adhkar metadata, full `sitemap.ts`, JSON-LD |
| **F-032** | Reliability / Ops | Missing `/api/health`, zero Sentry/APM telemetry, silent `error.tsx`/`global-error.tsx` | `src/app/(frontend)/error.tsx:5-7` | Add `/api/health` (DB+Redis check), log errors, configure Sentry |
| **F-033** | Supply Chain | Beta `payload@4.0.0-beta.3`, `ts@6.0.3`, 34 `pnpm audit` advisories (8 high), unused `monaco-editor` | `package.json:3-37` | Drop `monaco-editor`, patch `zod`/`undici`/`happy-dom`, lock Payload GA path |

*(Medium `F-034..F-055`, Low `F-056..F-062`, and Info `F-063..F-064` are itemized in [FINDINGS.csv](./FINDINGS.csv) and scheduled in [FIX_PLAN.md](./FIX_PLAN.md).)*

---

## 6. Verification & Coverage Matrix (Tested vs. `UNVERIFIED`)

| Area | Verification Performed | Result / Evidence | Gaps / `UNVERIFIED` Status |
|---|---|---|---|
| **Automated Unit Suite** | `pnpm test` (`vitest run`) | 94 files, 773/773 passed (`214s`) | Mocked DB/Payload & missing Redis error tests (`F-055`) |
| **Type Check & Production Build** | `tsc --noEmit` + `npx next build` | Passed (`0` errors); `middleware.ts` active | `eslint` unavailable (`package.json` lacks lint script) |
| **Live Runtime Security Probes** | `http://localhost:3002` probes | Confirmed `/robots.txt` `Disallow: /`, `/api/graphql` `404`, `/api/{users,admins,projects,billing-events}` `403`, login `429` at 6th req, and **live `F-003` anonymous `/api/app/export` `200` bypass** | Live Google OAuth callback & live admin `/admin` login UI flow require real OAuth/Admin credentials (**UNVERIFIED** live) |
| **Payment Gateways** | Code & unit tests + unauth/forged-sig live checks | Signature failures return `401`; checkout routes reject unauth `401` | Live Paystack & Flutterwave sandbox checkout/refund webhooks (**UNVERIFIED** — no live test merchant session executed) |
| **Email & Cron Batches** | Unit tests + code audit | Signature, auth & fail-closed checks verified | Real Brevo/Resend SMTP delivery, bounces, SPF/DKIM/DMARC DNS records (**UNVERIFIED** — requires live domain DNS & API keys) |
| **Database (`EXPLAIN`)** | Full static review of 18 migrations | Found `F-018`, `F-019`, `F-020`, `F-045`, `F-046` + load-test `pool.max=4` timeouts | Direct Postgres `EXPLAIN ANALYZE` query plans on populated staging tables (**UNVERIFIED** — staged DB populated metrics unavailable) |
| **Lighthouse Lab Benchmarks** | 24 real Lighthouse CLI runs (`Slow 4G` + `Slow 3G 4× CPU`) across 12 routes | Complete metrics recorded in `PERFORMANCE.md` (Perf 15–59, LCP 4.7s–32.5s, CLS up to 0.451) | Authenticated Caption Studio saved project edit flow inside Lighthouse (**UNVERIFIED**) |
| **Load Tests** | `autocannon` on 10 APIs + 10→500 concurrency ramps (`tests/load/load-test.mjs`) | Exposed `pool.max=4` timeouts, 429s on Quran catalog APIs, 3.7s corpus load & +304 MB RSS | Multi-instance serverless Postgres behavior on Neon/Vercel (**UNVERIFIED** locally) |
| **Live Browser E2E Smoke (`1280×800`)** | 7-route Chromium smoke suite against `http://localhost:3002` | Confirmed **`F-005` live**: after clicking `Decline` + reload, `gtm.js` (`200`) & GA4 `g/collect` beacons still fired across all routes, plus `/_vercel/{insights,speed-insights}/script.js` 404 MIME console errors; `/quran/2` (`288` RTL nodes + Tafsir Escape close, slow initial DOM), `/mushaf/1->2`, `/adhkar/morning` counter (`3->2 Tap`), `/ramadan` Day 21 heatmap sync, `/#/editor` Export modal, `/offline` & `/nonexistent-audit-404` clean `404` all **PASS** | Authenticated login/reset/delete E2E journeys require email inbox & test Postgres fixtures (`tests/e2e/` authored; Playwright CLI package not installed) |
| **Cross-Browser & Devices** | Headless Chromium (Desktop `1280px` & Mobile `390px`) | E2E functional smoke suite authored in `/tests/e2e/` + live smoke verified | Physical iOS Safari, Firefox, Samsung Internet, and real 2 GB RAM Android device (**UNVERIFIED** — requires physical/BrowserStack matrix) |
