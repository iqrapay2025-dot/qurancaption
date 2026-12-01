import { clientIp, csrf, fail, ok, rateLimited, readJson } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { togglePublishedPostLike } from "@/lib/blog/engagement-db";

const validSlug = (slug: unknown): slug is string =>
  typeof slug === "string" && slug.length <= 90 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
const validClientId = (clientId: unknown): clientId is string =>
  typeof clientId === "string" &&
  clientId.length <= 64 &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId);

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;
  const body = (await readJson(req)) as Record<string, unknown> | null;
  if (!validSlug(body?.slug)) return fail("Enter a valid article slug.");
  if (!validClientId(body?.clientId)) return fail("A valid client ID is required.");
  if (typeof body?.liked !== "boolean") return fail("Choose whether to like the article.");

  const ip = clientIp(req);
  const limited = await rateLimit(`blog:like:${ip}`, 60, 60 * 60 * 1000);
  if (!limited.ok) return rateLimited(limited.retryAfter);

  try {
    const result = await togglePublishedPostLike(body.slug, body.clientId, body.liked);
    if (!result) return fail("Article not found.", 404);
    return ok(result);
  } catch (error) {
    console.error("[blog/like] failed:", error instanceof Error ? error.message : error);
    return fail("We couldn't update your like right now.", 500);
  }
}
