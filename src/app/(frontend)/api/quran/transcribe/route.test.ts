import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mockCurrentUser = vi.fn();
const mockCsrf = vi.fn();
const mockRateLimit = vi.fn();

vi.mock("@/lib/app/session", () => ({
  currentUser: () => mockCurrentUser(),
}));

vi.mock("@/lib/app/http", () => ({
  csrf: (req: Request) => mockCsrf(req),
}));

vi.mock("@/lib/app/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

import { POST } from "./route";

describe("API /api/quran/transcribe", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    mockCsrf.mockReturnValue(null);
    mockCurrentUser.mockResolvedValue({ id: "u1", emailVerified: true });
    mockRateLimit.mockResolvedValue({ ok: true, retryAfter: 0 });
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.clearAllMocks();
  });

  it("returns 401 UNAUTHORIZED when unauthenticated", async () => {
    mockCurrentUser.mockResolvedValue(null);
    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: new FormData(),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toBe("UNAUTHORIZED");
  });

  it("returns 403 EMAIL_UNVERIFIED when user email is not verified", async () => {
    mockCurrentUser.mockResolvedValue({ id: "u1", emailVerified: false });
    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: new FormData(),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toBe("EMAIL_UNVERIFIED");
  });

  it("returns 429 RATE_LIMITED with Retry-After when rate limit is exceeded", async () => {
    mockRateLimit.mockResolvedValue({ ok: false, retryAfter: 42 });
    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: new FormData(),
    });

    const res = await POST(req);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    const data = await res.json();
    expect(data.error).toBe("RATE_LIMITED");
  });

  it("returns 400 NO_AUDIO when no audio is sent", async () => {
    const fd = new FormData();
    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: fd,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("NO_AUDIO");
  });

  it("returns 413 FILE_TOO_LARGE when audio exceeds 10 MB", async () => {
    const fd = new FormData();
    const oversized = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "audio/webm" });
    fd.append("audio", oversized, "recitation.webm");

    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: fd,
    });

    const res = await POST(req);
    expect(res.status).toBe(413);
    const data = await res.json();
    expect(data.error).toBe("FILE_TOO_LARGE");
  });

  it("returns 503 SERVICE_UNAVAILABLE without leaking env var names when neither key is configured", async () => {
    delete process.env.HF_TOKEN;
    delete process.env.HUGGINGFACE_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const fd = new FormData();
    const dummyBlob = new Blob(["test-audio-data"], { type: "audio/webm" });
    fd.append("audio", dummyBlob, "recitation.webm");

    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: fd,
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.error).toBe("SERVICE_UNAVAILABLE");
    expect(JSON.stringify(data)).not.toContain("HF_TOKEN");
    expect(JSON.stringify(data)).not.toContain("OPENAI_API_KEY");
  });

  it("returns 400 INVALID_AUDIO_CONTENT when magic bytes do not match audio", async () => {
    process.env.HF_TOKEN = "hf_test_token";
    const fd = new FormData();
    const fakeAudio = new Blob(["<script>alert(1)</script>not audio"], { type: "audio/webm" });
    fd.append("audio", fakeAudio, "fake.webm");

    const req = new NextRequest("http://localhost:3000/api/quran/transcribe", {
      method: "POST",
      body: fd,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("INVALID_AUDIO_CONTENT");
  });
});
