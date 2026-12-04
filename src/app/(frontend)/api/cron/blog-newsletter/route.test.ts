import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { GET } from "./route";
import { GET as confirmGet } from "@/app/(frontend)/api/newsletter/confirm/route";
import { GET as unsubscribeGet } from "@/app/(frontend)/api/newsletter/unsubscribe/route";
import { POST as subscribePost } from "@/app/(frontend)/api/newsletter/subscribe/route";
import {
  buildWeeklyBlogDigestEmail,
  createConfirmToken,
  dedupeNewsletterRecipients,
  signNewsletterUnsubscribeToken,
  verifyConfirmTokenHash,
  verifyNewsletterUnsubscribeToken,
} from "@/lib/app/blog-newsletter";
import { SOCIAL_LINKS } from "@/lib/brand";

const URL_ = "http://x/api/cron/blog-newsletter";
const req = (auth?: string, query = "") =>
  new Request(`${URL_}${query}`, { headers: auth ? { authorization: auth } : {} });

let origSecret: string | undefined;
let origSite: string | undefined;

const claimed = new Set<string>();
const released = new Set<string>();
const mockFind = vi.fn();
const mockUpdate = vi.fn();
const mockCreate = vi.fn();

vi.mock("@/lib/payload", () => ({
  getPayloadClient: vi.fn(async () => ({
    find: mockFind,
    update: mockUpdate,
    create: mockCreate,
  })),
}));

vi.mock("@/lib/app/session", () => ({
  currentUser: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/app/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue({ ok: true, retryAfter: 0 }),
}));

const mockSendMail = vi.fn(async (_to: string, _subject: string, _html: string) => true);
vi.mock("@/lib/app/mail", () => ({
  sendMail: (to: string, subject: string, html: string) => mockSendMail(to, subject, html),
}));

vi.mock("@/lib/app/billing", () => ({
  claimEvent: vi.fn(async (key: string) => {
    if (claimed.has(key)) return false;
    claimed.add(key);
    return true;
  }),
  releaseEvent: vi.fn(async (key: string) => {
    released.add(key);
    claimed.delete(key);
  }),
  siteUrl: () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3001",
}));

beforeEach(() => {
  origSecret = process.env.CRON_SECRET;
  origSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.CRON_SECRET = "blog_cron_secret_value";
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
  claimed.clear();
  released.clear();
  vi.clearAllMocks();
  mockFind.mockResolvedValue({ docs: [], hasNextPage: false });
  mockUpdate.mockResolvedValue({});
  mockCreate.mockResolvedValue({ id: "sub-new" });
  mockSendMail.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  if (origSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = origSecret;
  if (origSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = origSite;
});

describe("blog-newsletter cron auth & schedule", () => {
  it("returns 401 when CRON_SECRET is missing or wrong", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req("Bearer x"))).status).toBe(401);

    process.env.CRON_SECRET = "blog_cron_secret_value";
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("Bearer wrong"))).status).toBe(401);
    expect((await GET(req("Bearer blog_cron_secret_valuex"))).status).toBe(401);
  });

  it("skips on non-Mondays unless force=1 is passed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-29T07:00:00Z")); // Sunday

    const res = await GET(req("Bearer blog_cron_secret_value"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "not_monday" });
    expect(mockFind).not.toHaveBeenCalled();

    const forced = await GET(req("Bearer blog_cron_secret_value", "?force=1"));
    expect(forced.status).toBe(200);
    expect(await forced.json()).toEqual({ ok: true, skipped: "no_new_posts" });
  });
});

describe("blog-newsletter delivery, deduplication & stamping", () => {
  it("deduplicates guest + user emails, sends once with social icons, and stamps newsletterSentAt", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T07:00:00Z")); // Monday

    mockFind.mockImplementation(async ({ collection }: { collection: string }) => {
      if (collection === "posts") {
        return {
          docs: [
            {
              id: 1,
              title: "How to Build a Calm 15-Minute Daily Quran Routine",
              slug: "how-to-build-a-calm-15-minute-daily-quran-routine",
              excerpt: "A calm guide to daily Quran consistency.",
              category: "guides",
              readingTimeMinutes: 2,
              coverImage: { url: "/api/media/file/cover.jpeg" },
            },
          ],
          hasNextPage: false,
        };
      }
      if (collection === "newsletter-subscribers") {
        return {
          docs: [
            { id: "sub1", email: "Aisha@Example.com" },
            { id: "sub2", email: "guest@example.com" },
          ],
          hasNextPage: false,
        };
      }
      if (collection === "users") {
        return {
          docs: [
            { id: "u1", email: "aisha@example.com" },
          ],
          hasNextPage: false,
        };
      }
      return { docs: [], hasNextPage: false };
    });

    const res1 = await GET(req("Bearer blog_cron_secret_value"));
    expect(res1.status).toBe(200);
    const json1 = await res1.json();
    expect(json1).toMatchObject({ ok: true, posts: 1, sent: 2, skipped: 0, failed: 0 });
    expect(mockSendMail).toHaveBeenCalledTimes(2);

    const [to1, subj1, html1] = mockSendMail.mock.calls[0];
    expect(to1).toBe("aisha@example.com");
    expect(subj1).toContain("How to Build a Calm 15-Minute Daily Quran Routine");
    expect(html1).toContain("https://example.com/blog/how-to-build-a-calm-15-minute-daily-quran-routine");
    expect(html1).toContain("https://example.com/api/media/file/cover.jpeg");
    expect(html1).toContain("/api/newsletter/unsubscribe?email=aisha%40example.com&amp;token=");
    for (const social of SOCIAL_LINKS) {
      expect(html1).toContain(social.href);
      expect(html1).toContain(`/brand/social/${social.platform}-dark.png`);
    }

    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "posts",
        id: 1,
        data: expect.objectContaining({ newsletterSentAt: expect.any(String) }),
      })
    );

    // Re-running on same Monday skips claimed addresses cleanly
    const res2 = await GET(req("Bearer blog_cron_secret_value"));
    expect(await res2.json()).toMatchObject({ ok: true, posts: 1, sent: 0, skipped: 2, failed: 0 });
    expect(mockSendMail).toHaveBeenCalledTimes(2);
  });

  it("releases claim and does not stamp posts when sendMail fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T07:00:00Z")); // Monday

    mockFind.mockImplementation(async ({ collection }: { collection: string }) => {
      if (collection === "posts") {
        return {
          docs: [{ id: 10, title: "Tafsir Notes", slug: "tafsir-notes", excerpt: "Read slowly." }],
          hasNextPage: false,
        };
      }
      if (collection === "newsletter-subscribers") {
        return { docs: [{ id: "s1", email: "fail@example.com" }], hasNextPage: false };
      }
      return { docs: [], hasNextPage: false };
    });
    mockSendMail.mockResolvedValueOnce(false);

    const res = await GET(req("Bearer blog_cron_secret_value"));
    expect(await res.json()).toMatchObject({ ok: true, sent: 0, failed: 1 });
    expect(released.has("blog-newsletter:2026-11-30:fail@example.com")).toBe(true);
    expect(mockUpdate).not.toHaveBeenCalledWith(
      expect.objectContaining({ collection: "posts" })
    );
  });

  it("skips posts scheduled for a future publishedAt time and does not stamp them", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T07:00:00Z")); // Monday

    mockFind.mockImplementation(async ({ collection }: { collection: string }) => {
      if (collection === "posts") {
        return {
          docs: [
            {
              id: 22,
              title: "Future Scheduled Guide",
              slug: "future-scheduled-guide",
              excerpt: "Not live yet.",
              publishedAt: "2026-12-07T06:00:00.000Z",
            },
          ],
          hasNextPage: false,
        };
      }
      if (collection === "newsletter-subscribers") {
        return { docs: [{ id: "s1", email: "sub@example.com" }], hasNextPage: false };
      }
      return { docs: [], hasNextPage: false };
    });

    const res = await GET(req("Bearer blog_cron_secret_value"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "no_new_posts" });
    expect(mockSendMail).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe("confirm & unsubscribe tokens and routes", () => {
  it("verifies confirm and unsubscribe tokens and rejects tampering", () => {
    const { rawToken, tokenHash } = createConfirmToken();
    expect(verifyConfirmTokenHash(rawToken, tokenHash)).toBe(true);
    expect(verifyConfirmTokenHash("tampered", tokenHash)).toBe(false);

    const unsubToken = signNewsletterUnsubscribeToken("Aisha@Example.com");
    expect(verifyNewsletterUnsubscribeToken("aisha@example.com", unsubToken)).toBe(true);
    expect(verifyNewsletterUnsubscribeToken("other@example.com", unsubToken)).toBe(false);
    expect(verifyNewsletterUnsubscribeToken("aisha@example.com", "bad")).toBe(false);
  });

  it("confirms pending guest subscriber on valid token and activates status", async () => {
    const { rawToken, tokenHash } = createConfirmToken();
    mockFind.mockResolvedValueOnce({
      docs: [
        {
          id: "sub-99",
          email: "guest@example.com",
          status: "pending",
          confirmTokenHash: tokenHash,
          confirmTokenExpires: new Date(Date.now() + 3600_000).toISOString(),
        },
      ],
      hasNextPage: false,
    });

    const badRes = await confirmGet(
      new Request("https://example.com/api/newsletter/confirm?email=guest@example.com&token=bad")
    );
    expect(badRes.status).toBe(400);

    mockFind.mockResolvedValueOnce({
      docs: [
        {
          id: "sub-99",
          email: "guest@example.com",
          status: "pending",
          confirmTokenHash: tokenHash,
          confirmTokenExpires: new Date(Date.now() + 3600_000).toISOString(),
        },
      ],
      hasNextPage: false,
    });
    const okRes = await confirmGet(
      new Request(
        `https://example.com/api/newsletter/confirm?email=guest@example.com&token=${rawToken}`
      )
    );
    expect(okRes.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "newsletter-subscribers",
        id: "sub-99",
        data: expect.objectContaining({ status: "active", confirmTokenHash: null }),
      })
    );
  });

  it("unsubscribes both guest subscriber and user account with valid token", async () => {
    const badRes = await unsubscribeGet(
      new Request("https://example.com/api/newsletter/unsubscribe?email=a@example.com&token=bad")
    );
    expect(badRes.status).toBe(400);

    mockFind.mockImplementation(async ({ collection }: { collection: string }) => {
      if (collection === "newsletter-subscribers") {
        return { docs: [{ id: "sub1" }], hasNextPage: false };
      }
      if (collection === "users") {
        return { docs: [{ id: "u1" }], hasNextPage: false };
      }
      return { docs: [], hasNextPage: false };
    });

    const validToken = signNewsletterUnsubscribeToken("a@example.com");
    const okRes = await unsubscribeGet(
      new Request(
        `https://example.com/api/newsletter/unsubscribe?email=a@example.com&token=${validToken}`
      )
    );
    expect(okRes.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "newsletter-subscribers",
        id: "sub1",
        data: expect.objectContaining({ status: "unsubscribed" }),
      })
    );
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { blogNewsletterEnabled: false },
      })
    );
  });

  it("dedupeNewsletterRecipients merges same email across guests and users", () => {
    const res = dedupeNewsletterRecipients(
      [{ id: "s1", email: "Test@Example.com" }, { id: "s2", email: "guest@example.com" }],
      [{ id: "u1", email: "test@example.com" }, { id: "u2", email: "member@example.com" }]
    );
    expect(res).toEqual([
      { email: "test@example.com", subscriberId: "s1", userId: "u1" },
      { email: "guest@example.com", subscriberId: "s2" },
      { email: "member@example.com", userId: "u2" },
    ]);
  });

  it("buildWeeklyBlogDigestEmail handles multi-post subjects", () => {
    const digest = buildWeeklyBlogDigestEmail({
      baseUrl: "https://example.com",
      posts: [
        { title: "Post 1", slug: "post-1", excerpt: "Excerpt 1" },
        { title: "Post 2", slug: "post-2", excerpt: "Excerpt 2" },
      ],
      unsubscribeUrl: "https://example.com/unsub",
      settingsUrl: "https://example.com/#/settings",
    });
    expect(digest.subject).toContain("2 New Guides");
    expect(digest.html).toContain("Post 1");
    expect(digest.html).toContain("Post 2");
  });

  it("POST /api/newsletter/subscribe sends confirmation email for both Journal + Friday options", async () => {
    const postReq = (body: Record<string, unknown>) =>
      new Request("http://localhost:3001/api/newsletter/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify(body),
      });

    // Rejects when neither option is checked
    const noneRes = await subscribePost(
      postReq({ email: "aisha@example.com", blogNewsletter: false, fridayReminder: false, source: "tour-modal" })
    );
    expect(noneRes.status).toBe(400);

    // Pending subscriber gets confirmation email covering both lists
    mockFind.mockResolvedValueOnce({ docs: [], hasNextPage: false });
    const res1 = await subscribePost(
      postReq({ email: "aisha@example.com", blogNewsletter: true, fridayReminder: true, source: "tour-modal" })
    );
    expect(res1.status).toBe(200);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "newsletter-subscribers",
        data: expect.objectContaining({
          email: "aisha@example.com",
          source: "tour-modal",
          blogNewsletterEnabled: true,
          fridayReminderEnabled: true,
        }),
      })
    );
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    expect(mockSendMail.mock.calls[0][2]).toContain("Surah Al-Kahf");
    expect(mockSendMail.mock.calls[0][2]).toContain("Weekly Journal");

    // Already-active subscriber still receives an email confirming updated preferences
    mockFind.mockResolvedValueOnce({
      docs: [{ id: "sub-1", status: "active", blogNewsletterEnabled: true, fridayReminderEnabled: false }],
      hasNextPage: false,
    });
    const res2 = await subscribePost(
      postReq({ email: "aisha@example.com", blogNewsletter: true, fridayReminder: true, source: "tour-modal" })
    );
    expect(res2.status).toBe(200);
    expect((await res2.json()).status).toBe("pending");
    expect(mockSendMail).toHaveBeenCalledTimes(2);
  });
});
