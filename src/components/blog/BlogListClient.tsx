"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BookOpen, Calendar, Clock, CalendarCheck, Headphones } from "lucide-react";
import { BLOG_CATEGORIES, buildBlogShareUrl, getCategoryLabel } from "@/lib/blog/utils";
import type { BlogPostSummary } from "@/lib/blog/types";
import { BlogEngagementBar, getBlogClientId } from "./BlogEngagementBar";

function formatPublishedDate(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function BlogListClient({ posts, baseUrl }: { posts: BlogPostSummary[]; baseUrl: string }) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [engagement, setEngagement] = useState<
    Record<string, { viewCount: number; likeCount: number; likedByMe: boolean }>
  >({});

  const filtered = useMemo(() => {
    if (selectedCategory === "all") return posts;
    return posts.filter((p) => p.category === selectedCategory);
  }, [posts, selectedCategory]);

  const visibleSlugs = filtered
    .map((post) => post.slug)
    .sort()
    .join(",");
  useEffect(() => {
    if (!visibleSlugs) return;
    let active = true;
    const clientId = getBlogClientId();
    void fetch(
      `/api/blog/engagement?slugs=${encodeURIComponent(visibleSlugs)}&clientId=${encodeURIComponent(clientId)}`,
    )
      .then(async (response) => {
        const result = (await response.json()) as {
          posts?: Array<{ slug: string; viewCount: number; likeCount: number; likedByMe: boolean }>;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || "Couldn't refresh article engagement.");
        if (!active) return;
        setEngagement((current) => ({
          ...current,
          ...Object.fromEntries((result.posts ?? []).map((post) => [post.slug, post])),
        }));
      })
      .catch((reason: unknown) => {
        console.warn(
          "[blog/engagement] list refresh failed:",
          reason instanceof Error ? reason.message : reason,
        );
      });
    return () => {
      active = false;
    };
  }, [visibleSlugs]);

  if (posts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 sm:p-12 text-center space-y-5">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
          <BookOpen size={22} aria-hidden="true" />
        </div>
        <div className="space-y-2 max-w-lg mx-auto">
          <h2 className="text-xl font-bold tracking-tight">Guides &amp; articles are on the way</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            New articles on Quran memorization, daily adhkar, and creating Quran videos will appear
            here once published. In the meantime, explore our daily tools below.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Link
            href="/today"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <CalendarCheck size={14} aria-hidden="true" /> Open Today&apos;s Routine
          </Link>
          <Link
            href="/quran"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            Read Quran
          </Link>
          <Link
            href="/adhkar"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            Daily Adhkar
          </Link>
          <Link
            href="/planner"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            Hifz Planner
          </Link>
          <Link
            href="/guide"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            Studio Guide
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Category Filter Pills */}
      <div data-tour="blog-categories" className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            selectedCategory === "all"
              ? "bg-emerald-600 text-white"
              : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          All ({posts.length})
        </button>
        {BLOG_CATEGORIES.map((cat) => {
          const count = posts.filter((p) => p.category === cat.value).length;
          if (count === 0) return null;
          const active = selectedCategory === cat.value;
          return (
            <button
              key={cat.value}
              type="button"
              onClick={() => setSelectedCategory(cat.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-emerald-600 text-white"
                  : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Article Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No articles in this category yet.
        </div>
      ) : (
        <div data-tour="blog-grid" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((post) => {
            const formattedDate = formatPublishedDate(post.publishedAt);
            return (
              <article
                key={post.id}
                className="group relative flex flex-col justify-between rounded-xl border border-border bg-card shadow-xs transition-all hover:border-emerald-500/50 hover:shadow-md"
              >
                <Link
                  href={`/blog/${post.slug}`}
                  aria-label={`Read ${post.title}`}
                  className="absolute inset-0 z-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500"
                />
                <div className="relative z-10 flex flex-1 flex-col justify-between pointer-events-none">
                  <div>
                    <div className="relative aspect-video w-full overflow-hidden rounded-t-xl border-b border-border/60 bg-muted">
                      {post.coverImage ? (
                        <Image
                          src={post.coverImage.url}
                          alt={post.coverImage.alt}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="size-full flex items-center justify-center bg-gradient-to-br from-emerald-500/10 to-emerald-700/15 text-emerald-700 dark:text-emerald-300">
                          <BookOpen size={28} aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 p-5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                          {getCategoryLabel(post.category)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} aria-hidden="true" /> {post.readingTimeMinutes} min read
                        </span>
                      </div>

                      <h2 className="text-lg font-bold tracking-tight text-foreground transition-colors line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                        {post.title}
                      </h2>

                      <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3 sm:text-sm">
                        {post.excerpt}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-border/40 px-4 pb-2.5 pt-1.5 text-xs text-muted-foreground pointer-events-none">
                  <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                    <BlogEngagementBar
                      slug={post.slug}
                      title={post.title}
                      excerpt={post.excerpt}
                      shareUrl={buildBlogShareUrl(post.slug, baseUrl)}
                      viewCount={engagement[post.slug]?.viewCount ?? post.viewCount}
                      likeCount={engagement[post.slug]?.likeCount ?? post.likeCount}
                      likedByMe={engagement[post.slug]?.likedByMe ?? post.likedByMe}
                    />
                    <Link
                      href={`/blog/${post.slug}?listen=1#listen-player`}
                      aria-label={`Listen to ${post.title}`}
                      title={`Listen to ${post.title}`}
                      className="relative z-20 shrink-0 inline-flex min-h-8 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 transition-colors"
                    >
                      <Headphones size={11} aria-hidden="true" />
                      <span>Listen</span>
                    </Link>
                  </div>
                  <span className="inline-flex items-center gap-1.5">
                    {formattedDate && (
                      <>
                        <Calendar size={12} aria-hidden="true" />
                        <span>{formattedDate}</span>
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 transition-transform group-hover:translate-x-0.5 dark:text-emerald-300">
                    Read article <ArrowRight size={12} />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
