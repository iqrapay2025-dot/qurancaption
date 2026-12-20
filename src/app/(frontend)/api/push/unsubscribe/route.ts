import { csrf, fail, ok } from "@/lib/app/http";
import { deleteSubscriptionByEndpoint, isValidPushEndpoint } from "@/lib/app/web-push";

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;

  let body: { endpoint?: unknown };
  try {
    body = (await req.json()) as { endpoint?: unknown };
  } catch {
    return fail("Invalid JSON body.", 400);
  }

  if (!isValidPushEndpoint(body.endpoint)) {
    return fail("Invalid push subscription endpoint.", 400);
  }

  const deleted = await deleteSubscriptionByEndpoint(body.endpoint);
  return ok({ deleted });
}
