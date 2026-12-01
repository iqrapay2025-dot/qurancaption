import { clientIp, csrf, fail, ok, rateLimited, readJson } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { incrementPublishedPostView } from "@/lib/blog/engagement-db";
import { getPayloadClient } from "@/lib/payload";

const validSlug = (slug: unknown): slug is string =>
  typeof slug === "string" && slug.length <= 90 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;
  const body = (await readJson(req)) as Record<string, unknown> | null;
  if (!validSlug(body?.slug)) return fail("Enter a valid article slug.");

  const ip = clientIp(req);
  const limited = await rateLimit(`blog:view:${ip}`, 60, 60 * 60 * 1000);
  if (!limited.ok) return rateLimited(limited.retryAfter);

  if (
    /(bot|crawler|spider|slurp|headless|preview|facebookexternalhit|whatsapp)/i.test(
      req.headers.get("user-agent") ?? "",
    )
  ) {
    return ok({ counted: false });
  }

  try {
    const payload = await getPayloadClient();
    const auth = await payload.auth({ headers: req.headers });
    if (auth.user?.collection === "admins") return ok({ counted: false });

    const viewCount = await incrementPublishedPostView(body.slug);
    if (viewCount === null) return fail("Article not found.", 404);
    return ok({ counted: true, viewCount });
  } catch (error) {
    console.error("[blog/view] failed:", error instanceof Error ? error.message : error);
    return fail("We couldn't record this view right now.", 500);
  }
}
