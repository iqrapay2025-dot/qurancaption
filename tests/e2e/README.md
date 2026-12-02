# End-to-End Test Suite (`tests/e2e`)

Comprehensive Playwright functional & security regression test suite covering visitor journeys, auth & session guarantees, billing & webhook guards, Caption Studio editor workflows, PWA/offline behavior, and RTL/edge cases.

## Test Suites

- `visitor.spec.ts` — Home, Surah reader (`/quran/1`), Surah Al-Baqarah (`/quran/2`), search, bookmarks, audio listen (`/listen`), Mushaf (`/mushaf/1`), Adhkar (`/adhkar`), Prayer times, Planner (`/planner`), Ramadan (`/ramadan`), Blog (`/blog`), Newsletter UI.
- `account-and-security.spec.ts` — Signup/Login UI & API validation, CSRF enforcement, Payload REST collection lockouts (`/api/users`, `/api/admins`, `/api/billing-events`), GraphQL disabled (`404`), security headers, Cookie Consent verification.
- `billing.spec.ts` — Pricing page, unauthenticated billing checkout denial, webhook signature rejection (`paystack` & `flutterwave`), confirm reference validation, cancel endpoint auth guard.
- `caption-editor.spec.ts` — Opening `/#/editor`, selecting Surah/ayahs, theme/style toggles, preview canvas presence, export modal & guest quota boundary.
- `offline-pwa.spec.ts` — Manifest validation, Service Worker registration in production build, `/offline` shell & offline reading routes.
- `edge-cases.spec.ts` — RTL Arabic diacritics & `dir="rtl"`/`lang="ar"`, long surah scroll stability, double-click safety, 404 page, Ramadan date/timezone & midnight boundary checks.

## Prerequisites & Execution

1. Build and start local production server (with test/local env vars; **never run against production**):
   ```bash
   npx next build
   npx next start -p 3002
   ```
2. Install Playwright browsers if not yet present:
   ```bash
   npx playwright install chromium
   ```
3. Run the suite:
   ```bash
   E2E_BASE_URL=http://localhost:3002 npx playwright test -c tests/e2e/playwright.config.ts
   ```
4. Optional environment variables for authenticated / paid test flows:
   - `E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD` (pre-seeded verified local/staging test account)
   - `E2E_ADMIN_EMAIL` & `E2E_ADMIN_PASSWORD` (pre-seeded Payload Admin test account)
   - `PAYSTACK_SECRET_KEY` / `FLUTTERWAVE_WEBHOOK_HASH` (test keys only, for webhook signature verification specs)
