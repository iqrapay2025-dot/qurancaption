import { clientIp, csrf, fail, ok } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { sanitizePushSchedule } from "@/lib/app/push-scheduler";
import { isValidPushEndpoint } from "@/lib/app/web-push";
import { getPayloadClient } from "@/lib/payload";

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;

  const ip = clientIp(req);
  const rl = await rateLimit(`push:schedule:${ip}`, 60, 60_000, { failClosed: false });
  if (!rl.ok) {
    return fail("Too many requests. Please try again in a moment.", 429);
  }

  let body: { endpoint?: unknown; schedule?: unknown };
  try {
    body = (await req.json()) as { endpoint?: unknown; schedule?: unknown };
  } catch {
    return fail("Invalid JSON body.", 400);
  }

  if (!isValidPushEndpoint(body.endpoint)) {
    return fail("Invalid push subscription endpoint.", 400);
  }

  const schedule = sanitizePushSchedule(body.schedule);
  if (!schedule) {
    return fail("Invalid reminder schedule.", 400);
  }

  const payload = await getPayloadClient();
  const existing = await payload.find({
    collection: "push-subscriptions" as any,
    where: { endpoint: { equals: body.endpoint.trim() } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });

  if (!existing.docs?.[0]) {
    return fail("Subscription not found for this device.", 404);
  }

  await payload.update({
    collection: "push-subscriptions" as any,
    id: existing.docs[0].id,
    data: { schedule },
    overrideAccess: true,
    depth: 0,
  });

  return ok({ synced: true, timezone: schedule.timezone });
}
