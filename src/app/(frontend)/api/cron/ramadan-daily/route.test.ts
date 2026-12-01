import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { GET } from "./route";
import { GET as unsubscribeGet } from "@/app/(frontend)/api/ramadan/unsubscribe/route";
import {
  signRamadanUnsubscribeToken,
  verifyRamadanUnsubscribeToken,
} from "@/lib/app/ramadan-daily";

const URL_ = "http://x/api/cron/ramadan-daily";
const req = (auth?: string, query = "") =>
  new Request(`${URL_}${query}`, { headers: auth ? { authorization: auth } : {} });

let origSecret: string | undefined;
let origSite: string | undefined;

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
  siteUrl: () => process.env.NEXT_PUBLIC_SITE_URL || "https://example.com",
}));

beforeEach(() => {
  origSecret = process.env.CRON_SECRET;
  origSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.CRON_SECRET = "ramadan_cron_secret_value";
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
});

describe("ramadan-daily cron auth & seasonal guard", () => {
  it("returns 401 when CRON_SECRET is missing or invalid", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req("Bearer x"))).status).toBe(401);

    process.env.CRON_SECRET = "ramadan_cron_secret_value";
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("Bearer wrong"))).status).toBe(401);
  });

  it("is a no-op outside Ramadan unless force=1 is passed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-15T03:00:00Z")); // Outside Ramadan

    const res = await GET(req("Bearer ramadan_cron_secret_value"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "not_ramadan" });
    expect(mockFind).not.toHaveBeenCalled();

    const forced = await GET(req("Bearer ramadan_cron_secret_value", "?force=1"));
    expect(forced.status).toBe(200);
    expect(mockFind).toHaveBeenCalledTimes(2);
  });
});

describe("ramadan-daily delivery, idempotency & unsubscribe", () => {
  it("sends Ramadan Day N email without exact prayer times and avoids duplicates on rerun", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-22T03:00:00Z")); // Day 5 of Ramadan 1447 AH

    mockFind
      .mockResolvedValueOnce({
        docs: [{ id: "u1", email: "aminat@example.com", name: "Aminat" }],
        hasNextPage: false,
      })
      .mockResolvedValueOnce({
        docs: [
          { id: "s1", email: "aminat@example.com" }, // duplicate should dedupe cleanly
          { id: "s2", email: "musa@example.com" },
        ],
        hasNextPage: false,
      });

    const res1 = await GET(req("Bearer ramadan_cron_secret_value"));
    expect(res1.status).toBe(200);
    const body1 = await res1.json();
    expect(body1).toMatchObject({ ok: true, sent: 2, skipped: 0, failed: 0 });
    expect(mockSendMail).toHaveBeenCalledTimes(2);

    const [_to, subject, html] = mockSendMail.mock.calls[0];
    expect(subject).toContain("Ramadan Day 5");
    expect(html).toContain("/ramadan/khatam");
    expect(html).toContain("/api/ramadan/unsubscribe");
    expect(html).not.toMatch(/05:\d\d|18:\d\d/); // no hardcoded prayer/suhoor/iftar clock times

    // Second run same day skips already claimed recipients
    mockFind.mockReset();
    mockFind
      .mockResolvedValueOnce({
        docs: [{ id: "u1", email: "aminat@example.com", name: "Aminat" }],
        hasNextPage: false,
      })
      .mockResolvedValueOnce({
        docs: [{ id: "s2", email: "musa@example.com" }],
        hasNextPage: false,
      });
    mockSendMail.mockClear();

    const res2 = await GET(req("Bearer ramadan_cron_secret_value"));
    const body2 = await res2.json();
    expect(body2).toMatchObject({ ok: true, sent: 0, skipped: 2, failed: 0 });
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it("verifies signed unsubscribe tokens and turns off ramadanDailyEnabled", async () => {
    const token = signRamadanUnsubscribeToken("u:u1");
    expect(verifyRamadanUnsubscribeToken("u:u1", token)).toBe(true);
    expect(verifyRamadanUnsubscribeToken("u:u1", "bad-token")).toBe(false);

    const badRes = await unsubscribeGet(new Request("http://x/api/ramadan/unsubscribe?target=u:u1&token=bad"));
    expect(badRes.status).toBe(400);

    const goodRes = await unsubscribeGet(
      new Request(`http://x/api/ramadan/unsubscribe?target=u:u1&token=${token}`),
    );
    expect(goodRes.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: "u1",
        data: { ramadanDailyEnabled: false },
      }),
    );
  });
});
