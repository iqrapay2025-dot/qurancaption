import { ok } from "@/lib/app/http";
import * as session from "@/lib/app/session";
import { userWithPlan } from "@/lib/app/accountInfo";
import { mintAppSession } from "@/lib/app/google-oauth";
import { getPayloadClient } from "@/lib/payload";

const PWA_RENEW_THRESHOLD_MS = 20 * 24 * 60 * 60 * 1000;

export async function GET(req?: Request) {
  const u = await session.currentUser().catch(() => null);
  if (!u) {
    return ok({ user: null, sessionIssuedAt: null, sessionExpiresAt: null });
  }

  let meta: session.SessionTokenMeta | null = null;
  try {
    if (typeof session.readSessionTokenMeta === "function") {
      meta = await session.readSessionTokenMeta().catch(() => null);
    }
  } catch {
    meta = null;
  }

  // Installed PWAs stay signed in until explicit sign-out: silently renew
  // the 30-day session cookie whenever fewer than 20 days remain.
  const isPwa = Boolean(req?.url && new URL(req.url).searchParams.get("pwa") === "1");
  if (
    isPwa &&
    meta?.expiresAtMs &&
    meta.expiresAtMs - Date.now() < PWA_RENEW_THRESHOLD_MS
  ) {
    try {
      if (typeof session.setSession === "function") {
        const payload = await getPayloadClient();
        const minted = await mintAppSession(payload, u.id, { revokeOtherSessions: false });
        await session.setSession(minted.token, minted.exp);
        meta = {
          sid: meta.sid,
          issuedAtMs: Date.now(),
          expiresAtMs: minted.exp * 1000,
        };
      }
    } catch {
      // Non-fatal: current session is still valid.
    }
  }

  return ok({
    user: await userWithPlan(u),
    sessionIssuedAt: meta?.issuedAtMs ?? null,
    sessionExpiresAt: meta?.expiresAtMs ?? null,
  });
}