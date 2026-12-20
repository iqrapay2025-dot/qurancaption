import { clientIp, csrf, fail, ok } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { currentUser } from "@/lib/app/session";
import { isValidPushEndpoint } from "@/lib/app/web-push";
import { getPayloadClient } from "@/lib/payload";

interface SubscribeBody {
  endpoint?: unknown;
  keys?: {
    p256dh?: unknown;
    auth?: unknown;
  };
}

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;

  const ip = clientIp(req);
  const rl = await rateLimit(`push:subscribe:${ip}`, 30, 60_000, { failClosed: false });
  if (!rl.ok) {
    return fail("Too many requests. Please try again in a moment.", 429);
  }

  let body: SubscribeBody;
  try {
    body = (await req.json()) as SubscribeBody;
  } catch {
    return fail("Invalid JSON body.", 400);
  }

  const endpoint = body.endpoint;
  const p256dh = body.keys?.p256dh;
  const auth = body.keys?.auth;

  if (!isValidPushEndpoint(endpoint)) {
    return fail("Invalid push subscription endpoint.", 400);
  }
  if (typeof p256dh !== "string" || p256dh.trim().length < 16 || p256dh.length > 512) {
    return fail("Invalid push subscription p256dh key.", 400);
  }
  if (typeof auth !== "string" || auth.trim().length < 8 || auth.length > 256) {
    return fail("Invalid push subscription auth key.", 400);
  }

  const user = await currentUser().catch(() => null);
  const userAgent = (req.headers.get("user-agent") || "").slice(0, 500) || null;
  const cleanEndpoint = endpoint.trim();

  const payload = await getPayloadClient();
  const existing = await payload.find({
    collection: "push-subscriptions" as any,
    where: { endpoint: { equals: cleanEndpoint } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });

  const data = {
    user: user ? user.id : null,
    endpoint: cleanEndpoint,
    p256dh: p256dh.trim(),
    auth: auth.trim(),
    userAgent,
    enabled: true,
    lastUsedAt: new Date().toISOString(),
  };

  if (existing.docs?.[0]) {
    await payload.update({
      collection: "push-subscriptions" as any,
      id: existing.docs[0].id,
      data,
      overrideAccess: true,
      depth: 0,
    });
    return ok({ replaced: true });
  }

  await payload.create({
    collection: "push-subscriptions" as any,
    data,
    overrideAccess: true,
    depth: 0,
  });
  return ok({ created: true });
}
