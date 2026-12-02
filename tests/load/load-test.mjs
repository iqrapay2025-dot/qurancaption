import autocannon from 'autocannon';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = (process.env.BENCH_URL || 'http://localhost:3002').replace(/\/$/, '');
const WRITE_JSON = process.env.LOAD_RESULTS_OUT || '';

const API_SCENARIOS = [
  { name: 'API: /api/quran/chapters', url: `${BASE_URL}/api/quran/chapters`, method: 'GET' },
  { name: 'API: /api/quran/verses (Al-Fatihah)', url: `${BASE_URL}/api/quran/verses?surah=1&from=1&to=7`, method: 'GET' },
  { name: 'API: /api/quran/verses (Al-Baqarah 286)', url: `${BASE_URL}/api/quran/verses?surah=2&from=1&to=286`, method: 'GET' },
  { name: 'API: /api/quran/search?q=mercy', url: `${BASE_URL}/api/quran/search?q=mercy`, method: 'GET' },
  { name: 'API: /api/quran/mushaf?page=1', url: `${BASE_URL}/api/quran/mushaf?page=1`, method: 'GET' },
  { name: 'API: /api/quran/tafsir (ibn_kathir 1:1)', url: `${BASE_URL}/api/quran/tafsir?tafsir=ibn_kathir&surah=1&ayah=1`, method: 'GET' },
  { name: 'API: /api/listen/reciters', url: `${BASE_URL}/api/listen/reciters`, method: 'GET' },
  { name: 'API: /api/app/auth/me', url: `${BASE_URL}/api/app/auth/me`, method: 'GET' },
  { name: 'API: /api/og/ramadan', url: `${BASE_URL}/api/og/ramadan?template=countdown&days=68`, method: 'GET' },
  { name: 'API: /api/stats/public', url: `${BASE_URL}/api/stats/public`, method: 'GET' },
];

const RAMP_CONCURRENCIES = [10, 50, 100, 250, 500];

const RAMP_SCENARIOS = [
  {
    name: 'Home (/)',
    url: `${BASE_URL}/`,
    method: 'GET',
    headers: {},
    body: undefined,
  },
  {
    name: 'Surah Reader (/quran/1)',
    url: `${BASE_URL}/quran/1`,
    method: 'GET',
    headers: {},
    body: undefined,
  },
  {
    name: 'Quran Search (/api/quran/search?q=allah)',
    url: `${BASE_URL}/api/quran/search?q=allah`,
    method: 'GET',
    headers: {},
    body: undefined,
  },
  {
    name: 'Login POST (/api/app/auth/login)',
    url: `${BASE_URL}/api/app/auth/login`,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: BASE_URL,
    },
    body: JSON.stringify({ email: 'audit-nonexistent@example.com', password: 'wrongpassword123' }),
  },
  {
    name: 'Blog Engagement GET (/api/blog/engagement)',
    url: `${BASE_URL}/api/blog/engagement?slugs=nonexistent-audit-test&clientId=00000000-0000-4000-8000-000000000001`,
    method: 'GET',
    headers: {},
    body: undefined,
  },
  {
    name: 'Blog View POST (/api/blog/view)',
    url: `${BASE_URL}/api/blog/view`,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: BASE_URL,
      'user-agent': 'AayahAuditLoadTest/1.0',
    },
    body: JSON.stringify({ slug: 'nonexistent-audit-test' }),
  },
  {
    name: 'Blog Like POST (/api/blog/like)',
    url: `${BASE_URL}/api/blog/like`,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: BASE_URL,
    },
    body: JSON.stringify({
      slug: 'nonexistent-audit-test',
      clientId: '00000000-0000-4000-8000-000000000001',
      liked: true,
    }),
  },
];

async function runCase(opts) {
  const result = await autocannon({
    url: opts.url,
    method: opts.method || 'GET',
    headers: opts.headers || {},
    body: opts.body,
    connections: opts.connections,
    duration: opts.duration,
    pipelining: 1,
    timeout: 15,
  });

  return {
    name: opts.name,
    connections: opts.connections,
    duration: opts.duration,
    requestsTotal: result.requests.total,
    rpsAvg: Number(result.requests.average.toFixed(1)),
    p50Ms: result.latency.p50,
    p95Ms: result.latency.p97_5, // autocannon exposes p50/p75/p90/p97_5/p99
    p90Ms: result.latency.p90,
    p99Ms: result.latency.p99,
    maxMs: result.latency.max,
    errors: result.errors,
    timeouts: result.timeouts,
    non2xx: result.non2xx,
    statusCodeStats: result.statusCodeStats,
    throughputKBps: Number((result.throughput.average / 1024).toFixed(1)),
  };
}

async function main() {
  console.log(`Target: ${BASE_URL}`);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const apiResults = [];
  for (const s of API_SCENARIOS) {
    const r = await runCase({ ...s, connections: 20, duration: 5 });
    apiResults.push(r);
    console.log(
      `[API c=20] ${s.name}: ${r.rpsAvg} req/s | p50=${r.p50Ms}ms p90=${r.p90Ms}ms p97.5=${r.p95Ms}ms p99=${r.p99Ms}ms | non2xx=${r.non2xx} err=${r.errors} to=${r.timeouts}`,
    );
    await sleep(500);
  }

  const rampResults = [];
  for (const s of RAMP_SCENARIOS) {
    for (const c of RAMP_CONCURRENCIES) {
      const r = await runCase({ ...s, connections: c, duration: 4 });
      rampResults.push(r);
      console.log(
        `[RAMP c=${c}] ${s.name}: ${r.rpsAvg} req/s | p50=${r.p50Ms}ms p90=${r.p90Ms}ms p97.5=${r.p95Ms}ms p99=${r.p99Ms}ms | non2xx=${r.non2xx} err=${r.errors} to=${r.timeouts}`,
      );
      if (c >= 100) await sleep(1500);
    }
    await sleep(2000);
  }

  if (WRITE_JSON) {
    fs.mkdirSync(path.dirname(WRITE_JSON), { recursive: true });
    fs.writeFileSync(WRITE_JSON, JSON.stringify({ baseUrl: BASE_URL, apiResults, rampResults }, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
