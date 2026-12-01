import "server-only";
import { cookies } from "next/headers";
import { getPayloadClient } from "@/lib/payload";
import type { User } from "@/payload-types";

export const SESSION_COOKIE = "app-session";
const COOKIE_OPTIONS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function setSession(token: string, exp?: number) {
  const maxAge = exp ? Math.max(60, exp - Math.floor(Date.now() / 1000)) : 60 * 60 * 24 * 365;
  (await cookies()).set(SESSION_COOKIE, token, { ...COOKIE_OPTIONS, maxAge });
}

export async function clearSession() {
  (await cookies()).set(SESSION_COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: new Headers({ Authorization: `JWT ${token}` }) });
  if (!user || user.collection !== "users") return null;
  return user as User;
}

export type SessionTokenMeta = {
  sid: string | null;
  issuedAtMs: number | null;
  expiresAtMs: number | null;
};

/**
 * Decodes non-sensitive timing claims (iat, exp, sid) from the session JWT cookie.
 * Call only alongside `currentUser()`, which cryptographically verifies the token.
 */
export async function readSessionTokenMeta(): Promise<SessionTokenMeta | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      sid?: unknown;
      iat?: unknown;
      exp?: unknown;
    };
    return {
      sid: typeof claims.sid === "string" ? claims.sid : null,
      issuedAtMs: typeof claims.iat === "number" ? claims.iat * 1000 : null,
      expiresAtMs: typeof claims.exp === "number" ? claims.exp * 1000 : null,
    };
  } catch {
    return null;
  }
}

export function publicUser(u: User) {
  const raw = u as unknown as {
    emailVerified?: boolean | null;
    emailVerifiedAt?: string | null;
    avatarUrl?: string | null;
    fridayReminderEnabled?: boolean | null;
    blogNewsletterEnabled?: boolean | null;
    ramadanDailyEnabled?: boolean | null;
    hasPassword?: boolean | null;
  };
  return {
    id: u.id,
    email: u.email,
    name: u.name ?? null,
    avatarUrl: raw.avatarUrl ?? (u as any).avatarUrl ?? null,
    emailVerified: raw.emailVerified ?? !!raw.emailVerifiedAt,
    fridayReminderEnabled: Boolean(raw.fridayReminderEnabled),
    blogNewsletterEnabled: Boolean(raw.blogNewsletterEnabled),
    ramadanDailyEnabled: Boolean(raw.ramadanDailyEnabled),
    hasPassword: raw.hasPassword !== false,
  };
}
