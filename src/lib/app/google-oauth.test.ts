import crypto from "node:crypto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  GOOGLE_STATE_COOKIE,
  GoogleAuthError,
  buildGoogleAuthUrl,
  createPkcePair,
  findOrCreateGoogleUser,
  mintAppSession,
  sanitizeReturnTo,
} from "./google-oauth";
import { GET as callbackGet } from "@/app/(frontend)/api/app/auth/google/callback/route";

vi.mock("server-only", () => ({}));

const mockCookiesGet = vi.fn();
const mockCookiesSet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mockCookiesGet,
    set: mockCookiesSet,
  })),
}));

const mockSetSession = vi.fn();
vi.mock("@/lib/app/session", () => ({
  setSession: (...args: any[]) => mockSetSession(...args),
}));

const mockGetPayloadClient = vi.fn();
vi.mock("@/lib/payload", () => ({
  getPayloadClient: () => mockGetPayloadClient(),
}));

let origId: string | undefined;
let origSecret: string | undefined;

beforeEach(() => {
  origId = process.env.GOOGLE_CLIENT_ID;
  origSecret = process.env.GOOGLE_CLIENT_SECRET;
  process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
  vi.clearAllMocks();
});

afterEach(() => {
  if (origId === undefined) delete process.env.GOOGLE_CLIENT_ID;
  else process.env.GOOGLE_CLIENT_ID = origId;
  if (origSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
  else process.env.GOOGLE_CLIENT_SECRET = origSecret;
});

describe("google-oauth helpers", () => {
  it("sanitizeReturnTo allows only safe relative paths", () => {
    expect(sanitizeReturnTo("/")).toBe("/");
    expect(sanitizeReturnTo("/today?tab=1#/editor")).toBe("/today?tab=1#/editor");
    expect(sanitizeReturnTo("https://evil.com")).toBe("/");
    expect(sanitizeReturnTo("//evil.com")).toBe("/");
    expect(sanitizeReturnTo("/\\evil.com")).toBe("/");
    expect(sanitizeReturnTo("javascript:alert(1)")).toBe("/");
    expect(sanitizeReturnTo("/path\nnewline")).toBe("/");
    expect(sanitizeReturnTo(null)).toBe("/");
  });

  it("creates valid S256 PKCE verifier/challenge pairs", () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    const expected = crypto.createHash("sha256").update(verifier).digest("base64url");
    expect(challenge).toBe(expected);
  });

  it("builds Google auth URL with PKCE, state, nonce, and select_account", () => {
    const url = new URL(
      buildGoogleAuthUrl({
        clientId: "cid-1",
        redirectUri: "https://aayahstudio.vercel.app/api/app/auth/google/callback",
        state: "st-1",
        nonce: "nc-1",
        codeChallenge: "ch-1",
      })
    );
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe("cid-1");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://aayahstudio.vercel.app/api/app/auth/google/callback"
    );
    expect(url.searchParams.get("state")).toBe("st-1");
    expect(url.searchParams.get("nonce")).toBe("nc-1");
    expect(url.searchParams.get("code_challenge")).toBe("ch-1");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("prompt")).toBe("select_account");
  });
});

describe("findOrCreateGoogleUser", () => {
  it("rejects unverified Google emails", async () => {
    const payload = { find: vi.fn(), create: vi.fn(), update: vi.fn() } as any;
    await expect(
      findOrCreateGoogleUser(payload, {
        sub: "g-1",
        email: "user@example.com",
        emailVerified: false,
        name: "User",
        picture: null,
      })
    ).rejects.toMatchObject({ code: "unverified_email" });
    expect(payload.find).not.toHaveBeenCalled();
  });

  it("returns existing user matched by googleId without revoking sessions", async () => {
    const existing = { id: "u1", email: "user@example.com", googleId: "g-1" };
    const payload = {
      find: vi.fn().mockResolvedValueOnce({ docs: [existing] }),
      create: vi.fn(),
      update: vi.fn(),
    } as any;

    const res = await findOrCreateGoogleUser(payload, {
      sub: "g-1",
      email: "user@example.com",
      emailVerified: true,
      name: "User",
      picture: null,
    });
    expect(res.user).toBe(existing);
    expect(res.revokeOtherSessions).toBe(false);
    expect(payload.update).not.toHaveBeenCalled();
  });

  it("links verified email account without rotating password", async () => {
    const existing = {
      id: "u2",
      email: "aisha@example.com",
      name: null,
      avatarUrl: null,
      emailVerified: true,
    };
    const updated = { ...existing, googleId: "g-2", name: "Aisha" };
    const payload = {
      find: vi
        .fn()
        .mockResolvedValueOnce({ docs: [] })
        .mockResolvedValueOnce({ docs: [existing] }),
      update: vi.fn().mockResolvedValueOnce(updated),
      create: vi.fn(),
    } as any;

    const res = await findOrCreateGoogleUser(payload, {
      sub: "g-2",
      email: "aisha@example.com",
      emailVerified: true,
      name: "Aisha",
      picture: "https://lh3.googleusercontent.com/avatar.png",
    });
    expect(res.revokeOtherSessions).toBe(false);
    const updateData = payload.update.mock.calls[0][0].data;
    expect(updateData.googleId).toBe("g-2");
    expect(updateData.password).toBeUndefined();
    expect(updateData.hasPassword).toBeUndefined();
  });

  it("rotates password, marks verified, and revokes sessions for unverified pre-registered email", async () => {
    const existing = {
      id: "u3",
      email: "victim@example.com",
      emailVerified: false,
    };
    const payload = {
      find: vi
        .fn()
        .mockResolvedValueOnce({ docs: [] })
        .mockResolvedValueOnce({ docs: [existing] }),
      update: vi.fn().mockResolvedValueOnce({ ...existing, googleId: "g-3" }),
      create: vi.fn(),
    } as any;

    const res = await findOrCreateGoogleUser(payload, {
      sub: "g-3",
      email: "victim@example.com",
      emailVerified: true,
      name: "Victim",
      picture: null,
    });
    expect(res.revokeOtherSessions).toBe(true);
    const updateData = payload.update.mock.calls[0][0].data;
    expect(updateData.password).toEqual(expect.any(String));
    expect(updateData.hasPassword).toBe(false);
    expect(updateData.emailVerified).toBe(true);
    expect(updateData.emailVerificationSource).toBe("google");
  });

  it("refuses when existing email is already bound to a different Google sub", async () => {
    const payload = {
      find: vi
        .fn()
        .mockResolvedValueOnce({ docs: [] })
        .mockResolvedValueOnce({
          docs: [{ id: "u4", email: "user@example.com", googleId: "other-sub" }],
        }),
    } as any;

    await expect(
      findOrCreateGoogleUser(payload, {
        sub: "g-new",
        email: "user@example.com",
        emailVerified: true,
        name: "User",
        picture: null,
      })
    ).rejects.toBeInstanceOf(GoogleAuthError);
  });

  it("creates a brand-new verified Google user with hasPassword: false", async () => {
    const payload = {
      find: vi.fn().mockResolvedValue({ docs: [] }),
      create: vi.fn().mockImplementation(async ({ data }) => ({ id: "u5", ...data })),
    } as any;

    const res = await findOrCreateGoogleUser(payload, {
      sub: "g-5",
      email: "new@example.com",
      emailVerified: true,
      name: "Bilal",
      picture: "https://lh3.googleusercontent.com/pic.jpg",
    });
    expect(res.revokeOtherSessions).toBe(false);
    const createdData = payload.create.mock.calls[0][0].data;
    expect(createdData).toMatchObject({
      email: "new@example.com",
      name: "Bilal",
      googleId: "g-5",
      hasPassword: false,
      emailVerified: true,
      emailVerificationSource: "google",
    });
    expect(typeof createdData.password).toBe("string");
  });
});

describe("mintAppSession", () => {
  it("adds session, signs JWT, and passes payload.auth self-verification", async () => {
    const mockDbUpdateOne = vi.fn().mockResolvedValue({});
    const mockAuth = vi.fn().mockImplementation(async () => ({
      user: { id: "u1", collection: "users" },
    }));
    const payload = {
      secret: "test-secret-minimum-32-characters-long-here",
      collections: {
        users: {
          config: {
            slug: "users",
            auth: { tokenExpiration: 3600 },
            fields: [],
          },
        },
      },
      findByID: vi.fn().mockResolvedValue({
        id: "u1",
        email: "u1@example.com",
        sessions: [{ id: "old", expiresAt: new Date(Date.now() + 60_000).toISOString() }],
      }),
      db: { updateOne: mockDbUpdateOne },
      auth: mockAuth,
    } as any;

    const minted = await mintAppSession(payload, "u1", { revokeOtherSessions: true });
    expect(typeof minted.token).toBe("string");
    expect(minted.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    expect(mockDbUpdateOne).toHaveBeenCalledTimes(1);
    const updatedSessions = mockDbUpdateOne.mock.calls[0][0].data.sessions;
    expect(updatedSessions).toHaveLength(1);
    expect(mockAuth).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/app/auth/google/callback", () => {
  it("redirects with not_configured when Google env vars are missing", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    mockCookiesGet.mockReturnValue(undefined);
    const res = await callbackGet(
      new Request("https://aayahstudio.vercel.app/api/app/auth/google/callback")
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "https://aayahstudio.vercel.app/?google_error=not_configured"
    );
  });

  it("redirects with cancelled when Google returns error=access_denied", async () => {
    mockCookiesGet.mockImplementation((name: string) =>
      name === GOOGLE_STATE_COOKIE
        ? {
            value: JSON.stringify({
              state: "st-1",
              verifier: "v-1",
              nonce: "n-1",
              returnTo: "/today",
            }),
          }
        : undefined
    );
    const res = await callbackGet(
      new Request("https://aayahstudio.vercel.app/api/app/auth/google/callback?error=access_denied")
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "https://aayahstudio.vercel.app/today?google_error=cancelled"
    );
  });

  it("redirects with expired when state mismatches saved cookie", async () => {
    mockCookiesGet.mockImplementation((name: string) =>
      name === GOOGLE_STATE_COOKIE
        ? {
            value: JSON.stringify({
              state: "expected-state",
              verifier: "v-1",
              nonce: "n-1",
              returnTo: "/blog",
            }),
          }
        : undefined
    );
    const res = await callbackGet(
      new Request(
        "https://aayahstudio.vercel.app/api/app/auth/google/callback?code=c1&state=wrong-state"
      )
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "https://aayahstudio.vercel.app/blog?google_error=expired"
    );
  });
});
