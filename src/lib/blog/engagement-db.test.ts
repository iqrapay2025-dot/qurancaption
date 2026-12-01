import { beforeEach, describe, expect, it, vi } from "vitest";
import { togglePublishedPostLike } from "./engagement-db";

vi.mock("@/lib/payload", () => ({ getPayloadClient: vi.fn() }));

import { getPayloadClient } from "@/lib/payload";

function installDatabase(initialCount = 0) {
  const state = { likeCount: initialCount, likes: new Set<string>() };
  const client = {
    query: vi.fn(async (query: string, values: unknown[] = []) => {
      if (query === "BEGIN" || query === "COMMIT" || query === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (query.includes("SELECT id, like_count")) {
        return { rows: [{ id: 7, like_count: state.likeCount }], rowCount: 1 };
      }
      if (query.includes("INSERT INTO post_likes")) {
        const key = String(values[1]);
        if (state.likes.has(key)) return { rows: [], rowCount: 0 };
        state.likes.add(key);
        return { rows: [{ post_id: 7 }], rowCount: 1 };
      }
      if (query.includes("DELETE FROM post_likes")) {
        const key = String(values[1]);
        if (!state.likes.delete(key)) return { rows: [], rowCount: 0 };
        return { rows: [{ post_id: 7 }], rowCount: 1 };
      }
      if (query.includes("SET like_count = like_count + 1")) {
        state.likeCount += 1;
        return { rows: [{ like_count: state.likeCount }], rowCount: 1 };
      }
      if (query.includes("SET like_count = GREATEST(0, like_count - 1)")) {
        state.likeCount = Math.max(0, state.likeCount - 1);
        return { rows: [{ like_count: state.likeCount }], rowCount: 1 };
      }
      if (query.includes("SELECT like_count FROM posts")) {
        return { rows: [{ like_count: state.likeCount }], rowCount: 1 };
      }
      throw new Error(`Unexpected SQL in engagement test: ${query}`);
    }),
    release: vi.fn(),
  };
  vi.mocked(getPayloadClient).mockResolvedValue({
    db: { pool: { connect: async () => client } },
  } as never);
  return { state, client };
}

describe("atomic post like updates", () => {
  beforeEach(() => vi.clearAllMocks());

  it("does not increment twice when a visitor likes the same post twice", async () => {
    const { state } = installDatabase();
    expect(await togglePublishedPostLike("article", "visitor-id", true)).toEqual({
      liked: true,
      likeCount: 1,
    });
    expect(await togglePublishedPostLike("article", "visitor-id", true)).toEqual({
      liked: true,
      likeCount: 1,
    });
    expect(state.likeCount).toBe(1);
  });

  it("never decrements the like count below zero", async () => {
    const { state } = installDatabase(0);
    expect(await togglePublishedPostLike("article", "visitor-id", false)).toEqual({
      liked: false,
      likeCount: 0,
    });
    expect(state.likeCount).toBe(0);
  });
});
