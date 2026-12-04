import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mockFind = vi.fn();

vi.mock("@/lib/payload", () => ({
  getPayloadClient: vi.fn(async () => ({
    find: mockFind,
  })),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/stats/public", () => {
  it("deduplicates users and active newsletter subscribers case-insensitively", async () => {
    mockFind
      .mockResolvedValueOnce({
        docs: [
          { email: "Aisha@example.com" },
          { email: "bilal@example.com" },
          { email: null },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          { email: "aisha@example.com" },
          { email: "guest1@example.com" },
          { email: "GUEST2@example.com" },
        ],
      });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockFind).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        collection: "users",
        overrideAccess: true,
        select: { email: true },
      }),
    );
    expect(mockFind).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        collection: "newsletter-subscribers",
        where: { status: { equals: "active" } },
        overrideAccess: true,
        select: { email: true },
      }),
    );
    // 3 users (2 unique emails + 1 without email) + 2 new guest subscribers = 5
    expect(await res.json()).toEqual({ totalSignups: 5 });
    expect(res.headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
    );
  });

  it("still returns user count when newsletter-subscribers query fails", async () => {
    mockFind
      .mockResolvedValueOnce({
        docs: [{ email: "u1@example.com" }, { email: "u2@example.com" }],
      })
      .mockRejectedValueOnce(new Error("Missing table"));

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ totalSignups: 2 });
  });

  it("returns null with no-store when users query fails", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFind.mockRejectedValueOnce(new Error("Forbidden"));

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ totalSignups: null });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(errSpy).toHaveBeenCalled();

    errSpy.mockRestore();
  });
});
