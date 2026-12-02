# Load Testing Suite (`tests/load`)

Local/staging load and API latency benchmark suite using `autocannon` (already present in `devDependencies`).

> **Never run against production.** Always target a local `next start` production server (`http://localhost:3002`) or an isolated staging environment.

## Included Scenarios (`load-test.mjs`)

1. **10 Busiest API Routes (20 concurrent connections × 4s):**
   - `/api/quran/chapters`
   - `/api/quran/verses?surah=1&from=1&to=7`
   - `/api/quran/verses?surah=2&from=1&to=286`
   - `/api/quran/search?q=mercy`
   - `/api/quran/mushaf?page=1`
   - `/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=1`
   - `/api/listen/reciters`
   - `/api/app/auth/me`
   - `/api/og/ramadan?template=countdown&days=68`
   - `/api/stats/public`

2. **Concurrency Ramp (`10 → 50 → 100 → 250 → 500` connections × 4s):**
   - Home (`/`)
   - Surah Reader (`/quran/1`)
   - Quran Search (`/api/quran/search?q=allah`)
   - Login (`POST /api/app/auth/login`)
   - Blog Engagement (`GET /api/blog/engagement`, `POST /api/blog/view`, `POST /api/blog/like`)

## How to Run

1. Build and start a local production server:
   ```bash
   npx next build
   npx next start -p 3002
   ```
2. Run the load test suite:
   ```bash
   BENCH_URL=http://localhost:3002 node tests/load/load-test.mjs
   ```
   Optional JSON output:
   ```bash
   BENCH_URL=http://localhost:3002 LOAD_RESULTS_OUT=audit/load-results.json node tests/load/load-test.mjs
   ```
