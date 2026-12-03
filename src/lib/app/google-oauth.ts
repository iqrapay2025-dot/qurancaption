import "server-only";

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getFieldsToSign, jwtSign } from "payload";
import type { Payload } from "payload";

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
export const GOOGLE_STATE_COOKIE = "g_oauth";
const STATE_COOKIE_MAX_AGE_SECONDS = 600;

export type GoogleErrorCode =
  | "not_configured"
  | "cancelled"
  | "expired"
  | "unverified_email"
  | "account_conflict"
  | "failed";

export class GoogleAuthError extends Error {
  code: GoogleErrorCode;
  constructor(code: GoogleErrorCode, message?: string) {
    super(message ?? code);
    this.name = "GoogleAuthError";
    this.code = code;
  }
}

export type GoogleProfile = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
};

export type GoogleStatePayload = {
  state: string;
  verifier: string;
  nonce: string;
  returnTo: string;
};

export function getGoogleClientId(): string {
  return process.env.GOOGLE_CLIENT_ID?.trim() || "";
}

export function getGoogleClientSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
}

export function isGoogleConfigured(): boolean {
  return Boolean(getGoogleClientId() && getGoogleClientSecret());
}

export function getGoogleRedirectUri(req: Request): string {
  const override = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (override) return override;
  const origin = new URL(req.url).origin;
  return `${origin}/api/app/auth/google/callback`;
}

/** Only allow same-site relative paths (no protocol-relative or backslash tricks). */
export function sanitizeReturnTo(value: unknown): string {
  if (typeof value !== "string") return "/";
  const v = value.trim();
  if (!v || v.length > 500) return "/";
  if (!v.startsWith("/") || v.startsWith("//") || v.includes("\\")) return "/";
  if (/[\x00-\x1f\x7f]/.test(v)) return "/";
  return v;
}

export function randomUrlSafe(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomUrlSafe(48);
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
}): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

const stateCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api/app/auth/google",
};

export async function writeStateCookie(payload: GoogleStatePayload) {
  (await cookies()).set(GOOGLE_STATE_COOKIE, JSON.stringify(payload), {
    ...stateCookieOptions,
    maxAge: STATE_COOKIE_MAX_AGE_SECONDS,
  });
}

export async function readAndClearStateCookie(): Promise<GoogleStatePayload | null> {
  const jar = await cookies();
  const raw = jar.get(GOOGLE_STATE_COOKIE)?.value;
  jar.set(GOOGLE_STATE_COOKIE, "", { ...stateCookieOptions, maxAge: 0 });
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoogleStatePayload>;
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.verifier !== "string" ||
      typeof parsed.nonce !== "string"
    ) {
      return null;
    }
    return {
      state: parsed.state,
      verifier: parsed.verifier,
      nonce: parsed.nonce,
      returnTo: sanitizeReturnTo(parsed.returnTo),
    };
  } catch {
    return null;
  }
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function decodeJwtClaims(idToken: string): Record<string, unknown> | null {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export async function exchangeCodeForTokens(params: {
  code: string;
  verifier: string;
  redirectUri: string;
}): Promise<{ accessToken: string; idToken: string }> {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) throw new GoogleAuthError("not_configured");

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
      code_verifier: params.verifier,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as {
      error?: unknown;
      error_description?: unknown;
    } | null;
    const errCode = typeof errBody?.error === "string" ? errBody.error.slice(0, 60) : "";
    const errDesc =
      typeof errBody?.error_description === "string"
        ? errBody.error_description.replace(/\s+/g, " ").trim().slice(0, 120)
        : "";
    const detail = [errCode, errDesc].filter(Boolean).join(": ");
    throw new GoogleAuthError(
      "failed",
      `token exchange failed with status ${res.status}${detail ? ` (${detail})` : ""}`
    );
  }
  const json = (await res.json().catch(() => null)) as {
    access_token?: string;
    id_token?: string;
  } | null;
  if (!json?.access_token || !json?.id_token) {
    throw new GoogleAuthError("failed", "token response missing tokens");
  }
  return { accessToken: json.access_token, idToken: json.id_token };
}

export async function fetchGoogleProfile(params: {
  accessToken: string;
  idToken: string;
  nonce: string;
}): Promise<GoogleProfile> {
  const clientId = getGoogleClientId();
  if (!clientId) throw new GoogleAuthError("not_configured");

  const claims = decodeJwtClaims(params.idToken);
  if (!claims) throw new GoogleAuthError("failed", "invalid id_token");
  const iss = claims.iss;
  const aud = claims.aud;
  const exp = typeof claims.exp === "number" ? claims.exp : 0;
  const audOk = aud === clientId || (Array.isArray(aud) && aud.includes(clientId));
  if (
    (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") ||
    !audOk ||
    exp * 1000 < Date.now() ||
    typeof claims.nonce !== "string" ||
    !timingSafeEqualStrings(claims.nonce, params.nonce)
  ) {
    throw new GoogleAuthError("failed", "id_token claims rejected");
  }

  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${params.accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new GoogleAuthError("failed", `userinfo failed with status ${res.status}`);
  const info = (await res.json().catch(() => null)) as {
    sub?: string;
    email?: string;
    email_verified?: boolean | string;
    name?: string;
    picture?: string;
  } | null;

  if (!info?.sub || typeof info.email !== "string" || info.sub !== claims.sub) {
    throw new GoogleAuthError("failed", "userinfo mismatch");
  }
  const verified = info.email_verified === true || info.email_verified === "true";
  return {
    sub: info.sub,
    email: info.email.trim().toLowerCase(),
    emailVerified: verified,
    name: typeof info.name === "string" && info.name.trim() ? info.name.trim().slice(0, 80) : null,
    picture:
      typeof info.picture === "string" && info.picture.startsWith("https://")
        ? info.picture.slice(0, 500)
        : null,
  };
}

type UserDoc = {
  id: string | number;
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
  googleId?: string | null;
  emailVerified?: boolean | null;
  emailVerifiedAt?: string | null;
  sessions?: Array<{ id: string; createdAt?: unknown; expiresAt: unknown }> | null;
  [key: string]: unknown;
};

function randomPassword(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/**
 * Finds or creates the Payload `users` record for a verified Google identity.
 * Returns the user plus whether previously existing sessions must be revoked.
 */
export async function findOrCreateGoogleUser(
  payload: Payload,
  profile: GoogleProfile
): Promise<{ user: UserDoc; revokeOtherSessions: boolean }> {
  if (!profile.emailVerified) throw new GoogleAuthError("unverified_email");

  const nowIso = new Date().toISOString();
  const find = async (where: Record<string, unknown>) => {
    const res = await payload.find({
      collection: "users",
      where: where as any,
      limit: 1,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    });
    return (res.docs?.[0] as unknown as UserDoc | undefined) ?? null;
  };

  // 1. Returning Google user.
  const byGoogleId = await find({ googleId: { equals: profile.sub } });
  if (byGoogleId) {
    return { user: byGoogleId, revokeOtherSessions: false };
  }

  // 2. Existing email/password account with the same (Google-verified) email.
  const byEmail = await find({ email: { equals: profile.email } });
  if (byEmail) {
    if (byEmail.googleId && byEmail.googleId !== profile.sub) {
      throw new GoogleAuthError("account_conflict");
    }
    const wasVerified = byEmail.emailVerified ?? Boolean(byEmail.emailVerifiedAt);
    const data: Record<string, unknown> = { googleId: profile.sub };
    if (!byEmail.name && profile.name) data.name = profile.name;
    if (!byEmail.avatarUrl && profile.picture) data.avatarUrl = profile.picture;

    if (!wasVerified) {
      // Pre-registration hijack protection: whoever registered this email without
      // proving ownership must not keep a working password or session.
      data.password = randomPassword();
      data.hasPassword = false;
      data.emailVerified = true;
      data.emailVerifiedAt = nowIso;
      data.emailVerificationSource = "google";
      data.emailToken = null;
      data.emailTokenExpires = null;
    }

    const updated = (await payload.update({
      collection: "users",
      id: byEmail.id,
      data: data as any,
      overrideAccess: true,
      depth: 0,
      showHiddenFields: true,
    })) as unknown as UserDoc;
    return { user: updated, revokeOtherSessions: !wasVerified };
  }

  // 3. Brand-new account.
  const created = (await payload.create({
    collection: "users",
    data: {
      email: profile.email,
      password: randomPassword(),
      name: profile.name ?? "",
      avatarUrl: profile.picture ?? null,
      googleId: profile.sub,
      hasPassword: false,
      emailVerified: true,
      emailVerifiedAt: nowIso,
      emailVerificationSource: "google",
    } as any,
    overrideAccess: true,
    depth: 0,
    showHiddenFields: true,
  })) as unknown as UserDoc;
  return { user: created, revokeOtherSessions: false };
}

/**
 * Creates a Payload session + JWT for a user without a password, mirroring what
 * Payload's own login operation does (session entry + signed JWT with `sid`).
 * Self-verifies the token through `payload.auth` before returning it.
 */
export async function mintAppSession(
  payload: Payload,
  userId: string | number,
  opts: { revokeOtherSessions?: boolean } = {}
): Promise<{ token: string; exp: number }> {
  const collectionConfig = (payload.collections as any).users.config;
  const user = (await payload.findByID({
    collection: "users",
    id: userId,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  })) as unknown as UserDoc;

  const sid = crypto.randomUUID();
  const now = new Date();
  const tokenExpiration: number = collectionConfig.auth.tokenExpiration;
  const expiresAt = new Date(now.getTime() + tokenExpiration * 1000);

  const existing = opts.revokeOtherSessions
    ? []
    : (user.sessions ?? []).filter((s) => new Date(s.expiresAt as any) > now);
  const sessions = [...existing, { id: sid, createdAt: now, expiresAt }];

  await (payload.db as any).updateOne({
    id: user.id,
    collection: "users",
    data: { ...user, sessions, updatedAt: null },
    returning: false,
  });

  const fieldsToSign = getFieldsToSign({
    collectionConfig,
    email: user.email,
    sid,
    user: user as any,
  } as any);
  const { token, exp } = await jwtSign({
    fieldsToSign,
    secret: payload.secret,
    tokenExpiration,
  });

  const { user: authed } = await payload.auth({
    headers: new Headers({ Authorization: `JWT ${token}` }),
  });
  if (!authed || String(authed.id) !== String(user.id) || authed.collection !== "users") {
    throw new GoogleAuthError("failed", "minted session failed self-verification");
  }
  return { token, exp };
}
