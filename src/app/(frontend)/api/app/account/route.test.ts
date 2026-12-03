import { describe, it, expect, beforeEach, vi } from "vitest";
import { PATCH, DELETE } from "./route";

vi.mock("@/lib/payload", () => ({ getPayloadClient: vi.fn() }));
vi.mock("@/lib/app/session", () => ({ currentUser: vi.fn(), clearSession: vi.fn() }));
vi.mock("@/lib/app/accountInfo", () => ({ userWithPlan: vi.fn() }));
vi.mock("@/lib/app/rate-limit", () => ({ rateLimit: vi.fn().mockResolvedValue({ ok: true, retryAfter: 0 }) }));
vi.mock("@/lib/app/billing", () => ({
  getAccount: vi.fn().mockResolvedValue({ billing: { provider: null, cancelAtPeriodEnd: false } }),
  paystackCancel: vi.fn(),
  paystackDisable: vi.fn(),
  siteUrl: () => "https://example.com",
}));
const mockSendMail = vi.fn().mockResolvedValue(true);
vi.mock("@/lib/app/mail", () => ({
  sendMail: (...args: any[]) => mockSendMail(...args),
}));

import { getPayloadClient } from "@/lib/payload";
import { currentUser, clearSession } from "@/lib/app/session";
import { userWithPlan } from "@/lib/app/accountInfo";

const makeReq = (body: any, method = "PATCH") =>
  new Request("http://localhost:3001/api/app/account", {
    method,
    headers: {
      "Content-Type": "application/json",
      origin: "http://localhost",
    },
    body: JSON.stringify(body),
  });

describe("PATCH /api/app/account", () => {
  const mockPayload = {
    find: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockPayload.find.mockResolvedValue({ docs: [] });
    (getPayloadClient as any).mockResolvedValue(mockPayload);
  });

  it("returns 401 when unauthenticated", async () => {
    (currentUser as any).mockResolvedValue(null);
    const res = await PATCH(makeReq({ name: "New Name" }));
    expect(res.status).toBe(401);
  });

  it("updates name successfully", async () => {
    (currentUser as any).mockResolvedValue({ id: "u1", email: "a@b.com", name: "Old" });
    mockPayload.update.mockResolvedValue({ id: "u1", email: "a@b.com", name: "New Name" });
    (userWithPlan as any).mockResolvedValue({ id: "u1", email: "a@b.com", name: "New Name", plan: "free" });

    const res = await PATCH(makeReq({ name: "New Name" }));
    expect(res.status).toBe(200);
    expect(mockPayload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { name: "New Name" },
      })
    );
  });

  it("updates avatarUrl successfully with valid data URL", async () => {
    const avatar = "data:image/webp;base64,UklGRmYAAABXRUJQVlA4...";
    (currentUser as any).mockResolvedValue({ id: "u1", email: "a@b.com" });
    mockPayload.update.mockResolvedValue({ id: "u1", email: "a@b.com", avatarUrl: avatar });
    (userWithPlan as any).mockResolvedValue({ id: "u1", email: "a@b.com", avatarUrl: avatar, plan: "free" });

    const res = await PATCH(makeReq({ avatarUrl: avatar }));
    expect(res.status).toBe(200);
    expect(mockPayload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { avatarUrl: avatar },
      })
    );
  });

  it("allows removing avatar by passing null", async () => {
    (currentUser as any).mockResolvedValue({ id: "u1", email: "a@b.com", avatarUrl: "old-url" });
    mockPayload.update.mockResolvedValue({ id: "u1", email: "a@b.com", avatarUrl: null });
    (userWithPlan as any).mockResolvedValue({ id: "u1", email: "a@b.com", avatarUrl: null, plan: "free" });

    const res = await PATCH(makeReq({ avatarUrl: null }));
    expect(res.status).toBe(200);
    expect(mockPayload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { avatarUrl: null },
      })
    );
  });

  it("rejects invalid avatarUrl scheme", async () => {
    (currentUser as any).mockResolvedValue({ id: "u1", email: "a@b.com" });
    const res = await PATCH(makeReq({ avatarUrl: "javascript:alert(1)" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/valid image/i);
  });

  it("rejects oversized avatarUrl", async () => {
    (currentUser as any).mockResolvedValue({ id: "u1", email: "a@b.com" });
    const bigString = "data:image/png;base64," + "A".repeat(500_001);
    const res = await PATCH(makeReq({ avatarUrl: bigString }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/too large/i);
  });

  it("updates fridayReminderEnabled and blogNewsletterEnabled when boolean and ignores non-boolean values", async () => {
    (currentUser as any).mockResolvedValue({ id: "u1", email: "a@b.com" });
    mockPayload.update.mockResolvedValue({ id: "u1", email: "a@b.com", fridayReminderEnabled: true, blogNewsletterEnabled: true });
    (userWithPlan as any).mockResolvedValue({ id: "u1", email: "a@b.com", fridayReminderEnabled: true, blogNewsletterEnabled: true, plan: "free" });

    const resOn = await PATCH(makeReq({ fridayReminderEnabled: true, blogNewsletterEnabled: true }));
    expect(resOn.status).toBe(200);
    expect(mockPayload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { fridayReminderEnabled: true, blogNewsletterEnabled: true },
      })
    );
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    expect(mockSendMail.mock.calls[0][0]).toBe("a@b.com");

    mockPayload.update.mockResolvedValue({ id: "u1", email: "a@b.com", fridayReminderEnabled: false, blogNewsletterEnabled: false });
    const resInvalid = await PATCH(makeReq({ fridayReminderEnabled: "yes", blogNewsletterEnabled: 1 }));
    expect(resInvalid.status).toBe(200);
    expect(mockPayload.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: {},
      })
    );
  });

  it("blocks unverified users from enabling newsletter or reminder emails (403)", async () => {
    (currentUser as any).mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      emailVerified: false,
    });
    const res = await PATCH(makeReq({ fridayReminderEnabled: true }));
    expect(res.status).toBe(403);
    expect(mockPayload.update).not.toHaveBeenCalled();
  });

  it("syncs newsletter-subscribers when unsubscribing via account PATCH", async () => {
    (currentUser as any).mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      blogNewsletterEnabled: true,
      fridayReminderEnabled: true,
    });
    mockPayload.update
      .mockResolvedValueOnce({
        id: "u1",
        email: "a@b.com",
        blogNewsletterEnabled: false,
        fridayReminderEnabled: false,
      })
      .mockResolvedValueOnce({ id: "sub-1" });
    mockPayload.find.mockResolvedValueOnce({
      docs: [{ id: "sub-1", blogNewsletterEnabled: true, fridayReminderEnabled: true }],
    });
    (userWithPlan as any).mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      blogNewsletterEnabled: false,
      fridayReminderEnabled: false,
      plan: "free",
    });

    const res = await PATCH(makeReq({ blogNewsletterEnabled: false, fridayReminderEnabled: false }));
    expect(res.status).toBe(200);
    expect(mockPayload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "newsletter-subscribers",
        where: { email: { equals: "a@b.com" } },
      })
    );
    expect(mockPayload.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        collection: "newsletter-subscribers",
        id: "sub-1",
        data: expect.objectContaining({
          blogNewsletterEnabled: false,
          fridayReminderEnabled: false,
          status: "unsubscribed",
          unsubscribedAt: expect.any(String),
        }),
      })
    );
  });

  it("creates a newsletter-subscribers record when subscribing via account PATCH and no row exists", async () => {
    (currentUser as any).mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      blogNewsletterEnabled: false,
      fridayReminderEnabled: false,
    });
    mockPayload.find.mockResolvedValueOnce({ docs: [] });
    mockPayload.update.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      blogNewsletterEnabled: false,
      fridayReminderEnabled: true,
    });
    mockPayload.create.mockResolvedValueOnce({ id: "sub-new" });
    (userWithPlan as any).mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      blogNewsletterEnabled: false,
      fridayReminderEnabled: true,
      plan: "free",
    });

    const res = await PATCH(makeReq({ fridayReminderEnabled: true }));
    expect(res.status).toBe(200);
    expect(mockPayload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "newsletter-subscribers",
        data: expect.objectContaining({
          email: "a@b.com",
          status: "active",
          source: "blog-index",
          blogNewsletterEnabled: false,
          fridayReminderEnabled: true,
          confirmedAt: expect.any(String),
        }),
      })
    );
  });
});

describe("DELETE /api/app/account", () => {
  const mockPayload = {
    login: vi.fn(),
    delete: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (getPayloadClient as any).mockResolvedValue(mockPayload);
  });

  it("allows Google-created account (hasPassword: false) to delete by typing matching email", async () => {
    (currentUser as any).mockResolvedValue({ id: "u9", email: "aisha@gmail.com", hasPassword: false });

    const bad = await DELETE(makeReq({ confirmEmail: "wrong@gmail.com" }, "DELETE"));
    expect(bad.status).toBe(401);
    expect(mockPayload.delete).not.toHaveBeenCalled();

    const good = await DELETE(makeReq({ confirmEmail: "Aisha@Gmail.com" }, "DELETE"));
    expect(good.status).toBe(200);
    expect(mockPayload.login).not.toHaveBeenCalled();
    expect(mockPayload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "users", id: "u9" })
    );
    expect(clearSession).toHaveBeenCalled();
  });
});
