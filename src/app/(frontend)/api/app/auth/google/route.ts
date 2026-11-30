import { NextResponse } from "next/server";
import { clientIp } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import {
  buildGoogleAuthUrl,
  createPkcePair,
  getGoogleClientId,
  getGoogleRedirectUri,
  isGoogleConfigured,
  randomUrlSafe,
  sanitizeReturnTo,
  writeStateCookie,
} from "@/lib/app/google-oauth";

function backWithError(req: Request, returnTo: string, code: string) {
  const url = new URL(returnTo.split("#")[0] || "/", new URL(req.url).origin);
  url.searchParams.set("google_error", code);
  return NextResponse.redirect(url, 303);
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const returnTo = sanitizeReturnTo(params.get("returnTo"));

  if (!isGoogleConfigured()) return backWithError(req, "/", "not_configured");

  const rl = await rateLimit(`app:google-start:${clientIp(req)}`, 20, 10 * 60 * 1000);
  if (!rl.ok) return backWithError(req, "/", "failed");

  const state = randomUrlSafe(24);
  const nonce = randomUrlSafe(24);
  const { verifier, challenge } = createPkcePair();
  await writeStateCookie({ state, verifier, nonce, returnTo });

  const authUrl = buildGoogleAuthUrl({
    clientId: getGoogleClientId(),
    redirectUri: getGoogleRedirectUri(req),
    state,
    nonce,
    codeChallenge: challenge,
  });
  return NextResponse.redirect(authUrl, 303);
}
