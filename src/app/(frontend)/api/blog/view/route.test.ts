import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/app/rate-limit", () => ({ rateLimit: vi.fn() }));
vi.mock("@/lib/payload", () => ({ getPayloadClient: vi.fn() }));
vi.mock("@/lib/blog/engagement-db", () => ({ incrementPublishedPostView: vi.fn() }));

import { rateLimit } from "@/lib/app/rate-limit";
import { getPayloadClient } from "@/lib/payload";
import { incrementPublishedPostView } from "@/lib/blog/engagement-db";

const request = (body: unknown, userAgent = "Mozilla/5.0") =>
  new Request("http://localhost:3001/api/blog/view", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin: "http://localhost",
      "user-agent": userAgent,
    },
    body: JSON.stringify(body),
  });

describe("POST /api/blog/view", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(getPayloadClient).mockResolvedValue({
      auth: vi.fn().mockResolvedValue({ user: null }),
    } as never);
    vi.mocked(incrementPublishedPostView).mockResolvedValue(13);
  });

  it("rejects an invalid slug", async () => {
    const response = await POST(request({ slug: "../private" }));
    expect(response.status).toBe(400);
    expect(incrementPublishedPostView).not.toHaveBeenCalled();
  });

  it("returns not found for an unpublished or missing post", async () => {
    vi.mocked(incrementPublishedPostView).mockResolvedValue(null);
    const response = await POST(request({ slug: "draft-article" }));
    expect(response.status).toBe(404);
  });

  it("applies the per-IP rate limit", async () => {
    vi.mocked(rateLimit).mockResolvedValue({ ok: false, retryAfter: 30 });
    const response = await POST(request({ slug: "valid-article" }));
    expect(response.status).toBe(429);
    expect(incrementPublishedPostView).not.toHaveBeenCalled();
  });

  it("does not count known bots", async () => {
    const response = await POST(request({ slug: "valid-article" }, "Googlebot/2.1"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ counted: false });
    expect(getPayloadClient).not.toHaveBeenCalled();
    expect(incrementPublishedPostView).not.toHaveBeenCalled();
  });
});
