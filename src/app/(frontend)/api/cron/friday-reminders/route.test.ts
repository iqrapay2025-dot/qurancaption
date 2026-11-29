import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { GET } from "./route";
import { GET as unsubscribeGet } from "@/app/(frontend)/api/app/unsubscribe/friday/route";
import {
  signFridayUnsubscribeToken,
  verifyFridayUnsubscribeToken,
} from "@/lib/app/friday-reminder";

const URL_ = "http://x/api/cron/friday-reminders";
const req = (auth?: string, query = "") =>
  new Request(`${URL_}${query}`, { headers: auth ? { authorization: auth } : {} });

let origSecret: string | undefined;
let origSite: string | undefined;
let origResend: string | undefined;
let origBrevo: string | undefined;

const claimed = new Set<string>();
const released = new Set<string>();
const mockFind = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/lib/payload", () => ({
  getPayloadClient: vi.fn(async () => ({
    find: mockFind,
    update: mockUpdate,
  })),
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
  origResend = process.env.RESEND_API_KEY;
  origBrevo = process.env.BREVO_API_KEY;
  process.env.CRON_SECRET = "friday_cron_secret_value";
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
  claimed.clear();
  released.clear();
  vi.clearAllMocks();
  mockFind.mockResolvedValue({ docs: [], hasNextPage: false });
  mockUpdate.mockResolvedValue({});
  mockSendMail.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  if (origSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = origSecret;
  if (origSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = origSite;
  if (origResend === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = origResend;
  if (origBrevo === undefined) delete process.env.BREVO_API_KEY;
  else process.env.BREVO_API_KEY = origBrevo;
});

describe("friday-reminders cron auth", () => {
  it("returns 401 when CRON_SECRET is missing or wrong", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req("Bearer x"))).status).toBe(401);

    process.env.CRON_SECRET = "friday_cron_secret_value";
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("Bearer x"))).status).toBe(401);
    expect((await GET(req("Bearer friday_cron_secret_valuex"))).status).toBe(401);
  });

  it("skips on non-Fridays unless force=1 is passed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-29T07:00:00Z")); // Sunday

    const res = await GET(req("Bearer friday_cron_secret_value"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true, skipped: "not_friday" });
    expect(mockFind).not.toHaveBeenCalled();

    const forced = await GET(req("Bearer friday_cron_secret_value", "?force=1"));
    expect(forced.status).toBe(200);
    expect(mockFind).toHaveBeenCalledTimes(1);
  });
});

describe("friday-reminders delivery & idempotency", () => {
  it("sends Jumu'ah email with Surah Al-Kahf and signed unsubscribe link, avoiding duplicates", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-27T07:00:00Z")); // Friday

    mockFind.mockResolvedValue({
      docs: [
        { id: "u1", email: "aisha@example.com", name: "Aisha Ali" },
        { id: "u2", email: "bilal@example.com", name: null },
      ],
      hasNextPage: false,
    });

    const res1 = await GET(req("Bearer friday_cron_secret_value"));
    expect(res1.status).toBe(200);
    const body1 = await res1.json();
    expect(body1).toMatchObject({ ok: true, sent: 2, skipped: 0, failed: 0 });
    expect(mockSendMail).toHaveBeenCalledTimes(2);

    const [to1, subj1, html1] = mockSendMail.mock.calls[0];
    expect(to1).toBe("aisha@example.com");
    expect(subj1).toContain("Surah Al-Kahf");
    expect(html1).toContain("Assalamu alaikum Aisha,");
    expect(html1).toContain("https://example.com/quran/18");
    expect(html1).toContain("/api/app/unsubscribe/friday?uid=u1&amp;token=");
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
      })
    );

    // Second run same Friday skips claimed events cleanly
    const res2 = await GET(req("Bearer friday_cron_secret_value"));
    const body2 = await res2.json();
    expect(body2).toMatchObject({ ok: true, sent: 0, skipped: 2, failed: 0 });
    expect(mockSendMail).toHaveBeenCalledTimes(2);
  });

  it("releases idempotency claim if sendMail fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-27T07:00:00Z")); // Friday

    mockFind.mockResolvedValueOnce({
      docs: [{ id: "u3", email: "fail@example.com", name: "User" }],
      hasNextPage: false,
    });
    mockSendMail.mockResolvedValueOnce(false);

    const res = await GET(req("Bearer friday_cron_secret_value"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, sent: 0, failed: 1 });
    expect(released.has("friday:u3:2026-11-27")).toBe(true);
  });
});

describe("friday unsubscribe tokens & endpoint", () => {
  it("verifies signed tokens and rejects tampering", () => {
    const token = signFridayUnsubscribeToken("user-123");
    expect(verifyFridayUnsubscribeToken("user-123", token)).toBe(true);
    expect(verifyFridayUnsubscribeToken("user-999", token)).toBe(false);
    expect(verifyFridayUnsubscribeToken("user-123", "tampered")).toBe(false);
  });

  it("GET /api/app/unsubscribe/friday turns off fridayReminderEnabled with valid token and rejects invalid tokens", async () => {
    const badRes = await unsubscribeGet(
      new Request("https://example.com/api/app/unsubscribe/friday?uid=u1&token=bad")
    );
    expect(badRes.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();

    const validToken = signFridayUnsubscribeToken("u1");
    const okRes = await unsubscribeGet(
      new Request(`https://example.com/api/app/unsubscribe/friday?uid=u1&token=${validToken}`)
    );
    expect(okRes.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { fridayReminderEnabled: false },
      })
    );
  });
});
