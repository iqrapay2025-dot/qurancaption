"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BookOpen, Calendar, Clock, CalendarCheck } from "lucide-react";
import { BLOG_CATEGORIES, getCategoryLabel } from "@/lib/blog/utils";
import type { BlogPostSummary } from "@/lib/blog/types";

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

export function BlogListClient({ posts }: { posts: BlogPostSummary[] }) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    if (selectedCategory === "all") return posts;
    return posts.filter((p) => p.category === selectedCategory);
  }, [posts, selectedCategory]);

  if (posts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 sm:p-12 text-center space-y-5">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
          <BookOpen size={22} aria-hidden="true" />
        </div>
        <div className="space-y-2 max-w-lg mx-auto">
          <h2 className="text-xl font-bold tracking-tight">Guides &amp; articles are on the way</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            New articles on Quran memorization, daily adhkar, and creating Quran videos will appear here once published.
            In the meantime, explore our daily tools below.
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
              <Link
                key={post.id}
                href={`/blog/${post.slug}`}
                className="group rounded-xl border border-border bg-card overflow-hidden shadow-xs hover:border-emerald-500/50 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-video w-full bg-muted overflow-hidden border-b border-border/60">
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

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        {getCategoryLabel(post.category)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} aria-hidden="true" /> {post.readingTimeMinutes} min read
                      </span>
                    </div>

                    <h2 className="text-lg font-bold tracking-tight text-foreground group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors line-clamp-2">
                      {post.title}
                    </h2>

                    <p className="text-xs sm:text-sm text-muted-foreground line-clamp-3 leading-relaxed">
                      {post.excerpt}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-4 pt-2 flex items-center justify-between text-xs text-muted-foreground border-t border-border/40">
                  <span className="inline-flex items-center gap-1.5">
                    {formattedDate && (
                      <>
                        <Calendar size={12} aria-hidden="true" />
                        <span>{formattedDate}</span>
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300 group-hover:translate-x-0.5 transition-transform">
                    Read article <ArrowRight size={12} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
