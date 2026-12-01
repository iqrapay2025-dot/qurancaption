import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/app/rate-limit", () => ({ rateLimit: vi.fn() }));
vi.mock("@/lib/blog/engagement-db", () => ({ togglePublishedPostLike: vi.fn() }));

import { rateLimit } from "@/lib/app/rate-limit";
import { togglePublishedPostLike } from "@/lib/blog/engagement-db";

const clientId = "123e4567-e89b-42d3-a456-426614174000";
const request = (body: unknown) =>
  new Request("http://localhost:3001/api/blog/like", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: "http://localhost" },
    body: JSON.stringify(body),
  });

describe("POST /api/blog/like", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(togglePublishedPostLike).mockResolvedValue({ liked: true, likeCount: 1 });
  });

  it("rejects invalid slugs", async () => {
    const response = await POST(request({ slug: "bad/slug", clientId, liked: true }));
    expect(response.status).toBe(400);
    expect(togglePublishedPostLike).not.toHaveBeenCalled();
  });

  it("returns not found for unpublished posts", async () => {
    vi.mocked(togglePublishedPostLike).mockResolvedValue(null);
    const response = await POST(request({ slug: "draft-article", clientId, liked: true }));
    expect(response.status).toBe(404);
  });

  it("rejects malformed client IDs", async () => {
    const response = await POST(
      request({ slug: "valid-article", clientId: "visitor1", liked: true }),
    );
    expect(response.status).toBe(400);
    expect(togglePublishedPostLike).not.toHaveBeenCalled();
  });

  it("returns the persisted like state and count for duplicate likes", async () => {
    vi.mocked(togglePublishedPostLike).mockResolvedValue({ liked: true, likeCount: 1 });
    const response = await POST(request({ slug: "valid-article", clientId, liked: true }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ liked: true, likeCount: 1 });
  });

  it("returns the non-negative count when unliking", async () => {
    vi.mocked(togglePublishedPostLike).mockResolvedValue({ liked: false, likeCount: 0 });
    const response = await POST(request({ slug: "valid-article", clientId, liked: false }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ liked: false, likeCount: 0 });
  });

  it("applies the per-IP rate limit", async () => {
    vi.mocked(rateLimit).mockResolvedValue({ ok: false, retryAfter: 30 });
    const response = await POST(request({ slug: "valid-article", clientId, liked: true }));
    expect(response.status).toBe(429);
    expect(togglePublishedPostLike).not.toHaveBeenCalled();
  });
});
