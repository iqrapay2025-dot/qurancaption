import { NextResponse } from "next/server";
import { getPayloadClient } from "@/lib/payload";
import { setSession } from "@/lib/app/session";
import {
  GoogleAuthError,
  exchangeCodeForTokens,
  fetchGoogleProfile,
  findOrCreateGoogleUser,
  getGoogleRedirectUri,
  isGoogleConfigured,
  mintAppSession,
  readAndClearStateCookie,
  timingSafeEqualStrings,
} from "@/lib/app/google-oauth";

function redirectTo(req: Request, path: string) {
  // `path` is already sanitized to a relative path (may include a #hash).
  return NextResponse.redirect(new URL(path, new URL(req.url).origin), 303);
}

function backWithError(req: Request, returnTo: string, code: string) {
  const [pathAndQuery, hash] = returnTo.split("#");
  const url = new URL(pathAndQuery || "/", new URL(req.url).origin);
  url.searchParams.set("google_error", code);
  if (hash) url.hash = hash;
  return NextResponse.redirect(url, 303);
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const saved = await readAndClearStateCookie();
  const returnTo = saved?.returnTo ?? "/";

  if (!isGoogleConfigured()) return backWithError(req, returnTo, "not_configured");

  if (q.get("error")) {
    return backWithError(req, returnTo, q.get("error") === "access_denied" ? "cancelled" : "failed");
  }

  const code = q.get("code");
  const state = q.get("state");
  if (!saved || !code || !state || !timingSafeEqualStrings(state, saved.state)) {
    return backWithError(req, returnTo, "expired");
  }

  try {
    const { accessToken, idToken } = await exchangeCodeForTokens({
      code,
      verifier: saved.verifier,
      redirectUri: getGoogleRedirectUri(req),
    });
    const profile = await fetchGoogleProfile({ accessToken, idToken, nonce: saved.nonce });
    const payload = await getPayloadClient();
    const { user, revokeOtherSessions } = await findOrCreateGoogleUser(payload, profile);
    const { token, exp } = await mintAppSession(payload, user.id, { revokeOtherSessions });
    await setSession(token, exp);
    return redirectTo(req, returnTo);
  } catch (e) {
    if (e instanceof GoogleAuthError) {
      if (e.code === "failed") console.error("[auth/google] failed:", e.message);
      return backWithError(req, returnTo, e.code);
    }
    console.error(
      "[auth/google] unexpected failure:",
      e instanceof Error ? `${e.name}: ${e.message}` : "error"
    );
    return backWithError(req, returnTo, "failed");
  }
}
