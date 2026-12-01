import { describe, expect, it } from "vitest";
import { PostLikes } from "./PostLikes";

describe("PostLikes access", () => {
  const admin = { req: { user: { collection: "admins", id: "a1" } } } as any;
  const appUser = { req: { user: { collection: "users", id: "u1" } } } as any;
  const anon = { req: {} } as any;

  it("does not allow public or app-user access to like records", () => {
    for (const operation of ["read", "create", "update", "delete"] as const) {
      expect(PostLikes.access?.[operation]?.(anon)).toBe(false);
      expect(PostLikes.access?.[operation]?.(appUser)).toBe(false);
      expect(PostLikes.access?.[operation]?.(admin)).toBe(true);
    }
  });
});
