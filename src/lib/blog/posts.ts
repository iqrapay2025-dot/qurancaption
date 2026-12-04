import "server-only";

import { unstable_cache } from "next/cache";
import { findBySlug, getPayloadClient } from "@/lib/payload";
import { estimateReadingTimeMinutes, isPostLive, sanitizeRelatedHref } from "./utils";
import type { BlogCoverImage, BlogPostDetail, BlogPostSummary } from "./types";

function hasDatabaseConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL ||
      process.env.NEON_DATABASE_URL ||
      process.env.POSTGRES_URL
  );
}

function normalizeCoverImage(raw: unknown, fallbackAlt: string): BlogCoverImage | null {
  if (!raw || typeof raw !== "object") return null;
  const img = raw as Record<string, unknown>;
  if (typeof img.url !== "string" || !img.url.trim()) return null;
  let url = img.url.trim();
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith("/api/media/file/")) {
        url = `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // Keep original URL if parsing fails.
    }
  }
  return {
    url,
    alt: typeof img.alt === "string" && img.alt.trim() ? img.alt.trim() : fallbackAlt,
    width: typeof img.width === "number" ? img.width : null,
    height: typeof img.height === "number" ? img.height : null,
  };
}

function normalizeCount(value: unknown): number {
  const count = typeof value === "number" ? value : Number(value);
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

function normalizePostSummary(doc: any): BlogPostSummary {
  const title = typeof doc?.title === "string" ? doc.title : "Untitled Article";
  const slug = typeof doc?.slug === "string" ? doc.slug : String(doc?.id ?? "");
  const reading =
    typeof doc?.readingTimeMinutes === "number" && doc.readingTimeMinutes > 0
      ? doc.readingTimeMinutes
      : estimateReadingTimeMinutes(doc?.content ?? doc?.excerpt);

  return {
    id: String(doc?.id ?? slug),
    title,
    slug,
    excerpt: typeof doc?.excerpt === "string" ? doc.excerpt : "",
    category: typeof doc?.category === "string" ? doc.category : "guides",
    authorName:
      typeof doc?.authorName === "string" && doc.authorName.trim()
        ? doc.authorName.trim()
        : "Aayah Studio Team",
    readingTimeMinutes: reading,
    publishedAt: typeof doc?.publishedAt === "string" ? doc.publishedAt : null,
    coverImage: normalizeCoverImage(doc?.coverImage, title),
    viewCount: normalizeCount(doc?.viewCount),
    likeCount: normalizeCount(doc?.likeCount),
    likedByMe: false,
  };
}

function normalizePostDetail(doc: any): BlogPostDetail {
  const summary = normalizePostSummary(doc);
  return {
    ...summary,
    content: doc?.content ?? null,
    relatedLinkLabel:
      typeof doc?.relatedLinkLabel === "string" && doc.relatedLinkLabel.trim()
        ? doc.relatedLinkLabel.trim()
        : null,
    relatedLinkHref: sanitizeRelatedHref(doc?.relatedLinkHref),
    updatedAt: typeof doc?.updatedAt === "string" ? doc.updatedAt : null,
  };
}

async function fetchPublishedPostsRaw(cacheKey: string): Promise<BlogPostSummary[]> {
  const payload = await getPayloadClient();
  const where: Record<string, any> = {
    status: { equals: "published" },
  };
  if (cacheKey !== "all") {
    where.category = { equals: cacheKey };
  }
  const res = await payload.find({
    collection: "posts" as any,
    overrideAccess: false,
    where,
    sort: "-publishedAt",
    limit: 50,
    depth: 1,
  });
  return (res.docs ?? [])
    .filter((doc: any) => isPostLive(doc?.publishedAt))
    .map(normalizePostSummary);
}

async function fetchPublishedPostBySlugRaw(slug: string): Promise<BlogPostDetail | null> {
  const doc = await findBySlug("posts" as any, slug, { depth: 2 });
  if (!doc || !isPostLive((doc as any).publishedAt)) return null;
  return normalizePostDetail(doc);
}

export async function getPublishedPosts(category?: string): Promise<BlogPostSummary[]> {
  if (!hasDatabaseConfigured()) return [];

  const cacheKey = category && category.trim() ? category.trim() : "all";
  try {
    if (process.env.NODE_ENV !== "production") {
      return await fetchPublishedPostsRaw(cacheKey);
    }
    const loader = unstable_cache(
      () => fetchPublishedPostsRaw(cacheKey),
      ["posts:list", cacheKey],
      { tags: ["posts:list"], revalidate: 300 }
    );
    return await loader();
  } catch (e) {
    console.warn(
      "[blog] failed to fetch published posts:",
      e instanceof Error ? e.message : e
    );
    return [];
  }
}

export async function getPublishedPostBySlug(slug: string): Promise<BlogPostDetail | null> {
  if (!hasDatabaseConfigured() || !slug || typeof slug !== "string") return null;

  try {
    if (process.env.NODE_ENV !== "production") {
      return await fetchPublishedPostBySlugRaw(slug);
    }
    const loader = unstable_cache(
      () => fetchPublishedPostBySlugRaw(slug),
      ["posts:slug", slug],
      { tags: ["posts:list", `posts:slug:${slug}`], revalidate: 300 }
    );
    return await loader();
  } catch (e) {
    console.warn(
      `[blog] failed to fetch post "${slug}":`,
      e instanceof Error ? e.message : e
    );
    return null;
  }
}

export async function getPublishedPostSlugs(): Promise<string[]> {
  if (!hasDatabaseConfigured()) return [];
  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "posts" as any,
      overrideAccess: false,
      where: { status: { equals: "published" } },
      limit: 200,
      depth: 0,
      select: { slug: true, publishedAt: true },
    });
    return (res.docs ?? [])
      .filter((d: any) => isPostLive(d?.publishedAt))
      .map((d: any) => (typeof d?.slug === "string" ? d.slug : null))
      .filter((s: string | null): s is string => Boolean(s));
  } catch {
    return [];
  }
}
