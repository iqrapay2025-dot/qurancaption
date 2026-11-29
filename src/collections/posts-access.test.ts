import { describe, it, expect } from "vitest";
import { Posts } from "./Posts";

describe("Posts access & hooks", () => {
  const admin = { req: { user: { collection: "admins", id: "a1" } } } as any;
  const appUser = { req: { user: { collection: "users", id: "u1" } } } as any;
  const anon = { req: {} } as any;

  it("allows admins to read all posts, and restricts public/app users to published only", () => {
    expect(Posts.access?.read?.(admin)).toBe(true);
    expect(Posts.access?.read?.(appUser)).toEqual({ status: { equals: "published" } });
    expect(Posts.access?.read?.(anon)).toEqual({ status: { equals: "published" } });
  });

  it("restricts create, update, and delete exclusively to admins", () => {
    for (const op of ["create", "update", "delete"] as const) {
      expect(Posts.access?.[op]?.(admin)).toBe(true);
      expect(Posts.access?.[op]?.(appUser)).toBe(false);
      expect(Posts.access?.[op]?.(anon)).toBe(false);
    }
  });

  it("auto-generates slug, publishedAt, and readingTimeMinutes on beforeValidate", async () => {
    const beforeValidate = Posts.hooks?.beforeValidate?.[0];
    expect(beforeValidate).toBeTypeOf("function");

    const draftInput: any = {
      title: "Evening Adhkar in 5 Minutes",
      status: "published",
      content: {
        root: {
          children: [{ type: "paragraph", children: [{ type: "text", text: "SubhanAllah wa bihamdihi" }] }],
        },
      },
    };

    const out = await beforeValidate!({
      data: draftInput,
      operation: "create",
      req: admin.req,
      context: {},
    } as any);

    expect(out.slug).toBe("evening-adhkar-in-5-minutes");
    expect(typeof out.publishedAt).toBe("string");
    expect(out.readingTimeMinutes).toBe(1);
  });
});
