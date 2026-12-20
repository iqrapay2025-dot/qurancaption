import { clientIp, csrf, fail, ok } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { currentUser } from "@/lib/app/session";
import {
  isPushConfigured,
  isValidPushEndpoint,
  sendPushToSubscription,
  sendPushToUser,
  type StoredPushSubscription,
} from "@/lib/app/web-push";
import { getPayloadClient } from "@/lib/payload";

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;

  const ip = clientIp(req);
  const rl = await rateLimit(`push:test:${ip}`, 10, 60_000, { failClosed: false });
  if (!rl.ok) {
    return fail("Too many test requests. Please wait a minute.", 429);
  }

  if (!isPushConfigured()) {
    return fail(
      "Push notifications are not configured on the server yet (missing VAPID keys).",
      503
    );
  }

  let body: { endpoint?: unknown } = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text) as { endpoint?: unknown };
  } catch {
    return fail("Invalid JSON body.", 400);
  }

  const user = await currentUser().catch(() => null);
  const testMessage = {
    title: "Aayah Studio",
    body: "Push notifications are working on this device.",
    url: "/#/settings",
    tag: "aayah-push-test",
  };

  if (body.endpoint && isValidPushEndpoint(body.endpoint)) {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "push-subscriptions" as any,
      where: { endpoint: { equals: body.endpoint.trim() } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    const sub = res.docs?.[0] as StoredPushSubscription | undefined;
    if (!sub) {
      return fail("This device is not subscribed yet. Turn notifications on first.", 404);
    }
    const result = await sendPushToSubscription(sub, testMessage);
    if (!result.ok) {
      return Response.json(
        {
          ok: false,
          sent: 0,
          failed: 1,
          deleted: result.deleted ? 1 : 0,
          error: result.error || "Could not deliver test notification.",
        },
        { status: result.deleted ? 410 : 502 }
      );
    }
    return ok({
      sent: 1,
      failed: 0,
      deleted: 0,
      message: "Test notification sent to this device.",
    });
  }

  if (!user) {
    return fail("Sign in or enable notifications on this device to send a test.", 401);
  }

  const result = await sendPushToUser(user.id, testMessage);
  if (result.sent === 0 && result.failed === 0) {
    return fail("No subscribed devices found for your account yet.", 404);
  }
  if (result.sent === 0) {
    return Response.json(
      {
        ok: false,
        ...result,
        error: result.errors[0] || "Could not deliver test notification.",
      },
      { status: 502 }
    );
  }

  return ok({
    ...result,
    message: `Test notification sent to ${result.sent} ${result.sent === 1 ? "device" : "devices"}.`,
  });
}
