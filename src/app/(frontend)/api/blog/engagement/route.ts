import { clientIp, fail, rateLimited } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { getLikedPublishedPostSlugs, getPublishedPostEngagement } from "@/lib/blog/engagement-db";
import { unstable_cache } from "next/cache";

const validSlug = (slug: string) => slug.length <= 90 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
const validClientId = (clientId: string) =>
  clientId.length <= 64 &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId);

const getCachedCounts = unstable_cache(
  async (slugsKey: string) => getPublishedPostEngagement(slugsKey.split(",")),
  ["blog-engagement-counts"],
  { revalidate: 60 },
);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const slugs = [
    ...new Set((url.searchParams.get("slugs") ?? "").split(",").filter(Boolean)),
  ].sort();
  const clientId = url.searchParams.get("clientId") ?? "";
  if (!slugs.length || slugs.length > 50 || !slugs.every(validSlug)) {
    return fail("Provide between 1 and 50 valid article slugs.");
  }
  if (!validClientId(clientId)) return fail("A valid client ID is required.");

  const limited = await rateLimit(`blog:engagement:${clientIp(req)}`, 120, 60 * 60 * 1000);
  if (!limited.ok) return rateLimited(limited.retryAfter);

  try {
    const [counts, likedSlugs] = await Promise.all([
      getCachedCounts(slugs.join(",")),
      getLikedPublishedPostSlugs(slugs, clientId),
    ]);
    const liked = new Set(likedSlugs);
    const bySlug = new Map(counts.map((row) => [row.slug, row]));
    return Response.json(
      {
        posts: slugs.flatMap((slug) => {
          const row = bySlug.get(slug);
          return row ? [{ ...row, likedByMe: liked.has(slug) }] : [];
        }),
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("[blog/engagement] failed:", error instanceof Error ? error.message : error);
    return fail("We couldn't load article engagement right now.", 500);
  }
}
