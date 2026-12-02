# Pre-Launch Go-Live Checklist — Aayah Studio

Use this checklist as the final release gate after Phase 2 remediation is complete and verified.

## 1. Security & Secrets Gate
- [ ] **Google OAuth secret rotated**: `GOOGLE_CLIENT_SECRET` rotated in Google Cloud Console; `.env.example:45-46` contains placeholders only.
- [ ] **Collection Access Verified**: `Projects` access fixed (`selfOrAdminRead` + validated server routes); access tests pass for all 13 Payload collections against a real Postgres instance.
- [ ] **Anonymous Export Quota Closed**: `POST /api/app/export` enforces auth or durable 1-export guest cap; atomic quota reservation prevents TOCTOU bypass on `auto-time`, `export`, and `projects`.
- [ ] **Fail-Closed Rate Limiting**: Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) provisioned on Pro/paid plan; `failClosed: true` verified on auth, billing, contact, newsletter, verification, and AI routes; `/api/og/ayah`, `/api/quran/mushaf`, `/api/verify`, `/api/app/presets`, `/api/app/projects*` rate-limited; in-memory fallback LRU-bounded.
- [ ] **Session Hardening**: `POST /api/app/auth/logout` deletes `sid` from `users.sessions`; `tokenExpiration` reduced from 365d to <= 30d; Payload cookies set `Secure` + `SameSite: Lax`; `localhost` removed from production CSRF origins.
- [ ] **Verification & File Upload Guards**: Unverified users cannot enable newsletter/reminder emails (`PATCH /api/app/account`); audio upload routes enforce `Content-Length`, `Blob` type, magic-byte validation, and `AbortSignal.timeout`.
- [ ] **Zero Secrets in Repo/Bundle**: Re-run git secret scan and verify no `NEXT_PUBLIC_*` secret keys exist; `NEXT_PUBLIC_ENABLE_DEV_TOOLS` unset in prod; verify `PAYLOAD_SECRET` >= 32 random chars & dedicated `UNSUBSCRIBE_SECRET`.
- [ ] **Security Headers**: Verify CSP, HSTS (`max-age=31536000; includeSubDomains; preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` in production response headers.

## 2. Billing & Webhooks Gate
- [ ] **Live Gateway Keys**: Switch `PAYSTACK_SECRET_KEY` from `sk_test_` to `sk_live_`; verify `PAYSTACK_PLAN_CODE`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH`, and `FLUTTERWAVE_PLAN_ID_{NGN,GHS,USD}` match live merchant accounts (no hardcoded fallback IDs).
- [ ] **Currency & Webhook Integrity**: Flutterwave confirm enforces `["NGN","GHS","USD"]`; Flutterwave cancellation + refund/chargeback webhook revocation implemented or recurring `payment_plan` disabled; Paystack non-charge webhooks release claims on DB error.
- [ ] **Checkout Smoke Test**: Execute 1 live NGN Paystack checkout + webhook + cancel + refund drill and 1 USD Flutterwave checkout + confirm + webhook drill in staging/canary before public announcement.

## 3. Privacy, Unsubscribe & Legal Compliance Gate
- [ ] **Cookie Consent Enforced**: Clicking `Decline` (or before interaction) blocks GTM (`GTM-KPB88WMD`), Vercel Analytics, and Speed Insights beacons completely.
- [ ] **Working Unsubscribes & Deletion**: Friday & Ramadan unsubscribe routes update both `users` and `newsletter-subscribers`; `DELETE /api/app/account` deletes `newsletter-subscribers` rows alongside user data; `/api/app/account/export` exports all tables.
- [ ] **Legal Pages Published**: `/privacy` discloses Data Controller identity, contact/DPO, OpenAI/HuggingFace voice uploads, Aladhan location lookup, Google, Vercel, Upstash, Brevo/Resend, retention limits, and Nigeria NDPC + GDPR rights; `/terms` covers Paystack + Flutterwave; `/refunds` TODO resolved.

## 4. Database, Migrations & Backups Gate
- [ ] **Migrations Clean on Fresh & Existing DB**: `20261130_115000` fixed (`ALTER TYPE ADD VALUE` outside `DO/EXCEPTION`); `20261201_040000` + follow-up migration adds `payload_locked_documents_rels.post_likes_id` and missing indexes (`users.email_token`, `billing_events`, `pro_until`, `posts.published_at`); `down()` rollbacks tested.
- [ ] **Automated PITR Backups & Restore Tested**: Neon/Postgres automated backups enabled; documented restore procedure executed on a scratch branch before running production migrations.
- [ ] **Connection Pooling**: Postgres `DATABASE_URL` uses Neon/PgBouncer transaction/session pooler (`pool.max` tuned to handle concurrent logins + engagement spikes without `timeout exceeded when trying to connect`).
- [ ] **Build Migration Gate**: `scripts/build.mjs` fails hard on migration errors without `--force-accept-warning`.

## 5. SEO, Content, Accessibility & PWA Gate
- [ ] **Indexing Enabled**: `ALLOW_INDEXING=true` set at **build time** so `/robots.txt` allows crawling (`Sitemap: https://<domain>/sitemap.xml`) and `<meta name="robots">` does not emit `noindex`.
- [ ] **Domain & Canonicals**: `siteUrl()` supports custom production domain; root layout does not force `canonical: "/"`; all public pages have accurate canonicals, unique titles (no double suffix), OG images, and expanded `sitemap.xml` (incl. blog, adhkar, mushaf, planner).
- [ ] **Quran & Adhkar Content**: Surah 105 `105.json.gz` present in `data/quran/tafsir/ibn_kathir/`; `"106 vs 112"` Adhkar count synchronized; reciters 12 & 13 audio status resolved.
- [ ] **Accessibility**: Skip-to-content link enabled (`addBypassLinks: true`), `<main>` present on `/`, `prefers-reduced-motion` disables smooth scroll, color contrast & tap target Lighthouse A11y issues fixed (`A11y >= 95`).
- [ ] **PWA Sane Precache**: Single web manifest; `sw.js` does not download 431KB TTF / 319KB PNG or fire 16-page HTML cache storm on first visit; cache size bounded with eviction.

## 6. Performance, Monitoring & Operations Gate
- [ ] **Performance Budget Met**: Re-run Lighthouse Slow 4G & Slow 3G profiles after fixes — `/`, `/ramadan`, `/quran/1`, `/adhkar` meet **LCP <= 2.5s (4G)**, **TBT < 200ms**, **CLS <= 0.05**, initial route JS **<= 150 KB gz** (home/reader).
- [ ] **Domain & Email Auth (SPF/DKIM/DMARC)**: Single verified `EMAIL_FROM` domain configured in Brevo & Resend with passing SPF, DKIM, and DMARC (`p=quarantine` or `p=reject`).
- [ ] **Cron & Plan Tier**: Vercel Pro active (supporting 4 crons + `maxDuration >= 60`); `CRON_SECRET` set; `blog-newsletter` does not stamp `newsletterSentAt` on 50s timeout.
- [ ] **Monitoring & Uptime Alerts**: `/api/health` returning `200` (DB + Redis + config check) wired to external uptime monitor; Sentry/error reporting active; incident rollback procedure documented.
