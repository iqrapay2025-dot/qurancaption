import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Calendar, Clock, User } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import { BlogRichText } from "@/components/blog/BlogRichText";
import { NewsletterSubscribeCard } from "@/components/blog/NewsletterSubscribeCard";
import { BlogEngagementBar } from "@/components/blog/BlogEngagementBar";
import { BlogViewTracker } from "@/components/blog/BlogViewTracker";
import { BlogAudioPlayer } from "@/components/blog/BlogAudioPlayer";
import { getPublishedPostBySlug, getPublishedPostSlugs } from "@/lib/blog/posts";
import { buildBlogShareUrl, getCategoryLabel } from "@/lib/blog/utils";
import { siteUrl } from "@/lib/site";

export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await getPublishedPostSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPostBySlug(slug);
  if (!post) {
    return { title: "Article Not Found" };
  }

  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      publishedTime: post.publishedAt ?? undefined,
      images: post.coverImage
        ? [{ url: post.coverImage.url, alt: post.coverImage.alt }]
        : undefined,
    },
  };
}

function formatArticleDate(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPostBySlug(slug);
  if (!post) notFound();

  const formattedDate = formatArticleDate(post.publishedAt);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 py-8 sm:py-12">
        <BlogViewTracker slug={post.slug} />
        <div className="mb-6">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={14} /> All Articles
          </Link>
        </div>

        <article className="space-y-6">
          <header className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {getCategoryLabel(post.category)}
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
              {post.title}
            </h1>

            <p className="text-base text-muted-foreground leading-relaxed">{post.excerpt}</p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border/70 py-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <User size={13} aria-hidden="true" /> {post.authorName}
              </span>
              {formattedDate && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={13} aria-hidden="true" /> {formattedDate}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock size={13} aria-hidden="true" /> {post.readingTimeMinutes} min read
              </span>
              <BlogEngagementBar
                slug={post.slug}
                title={post.title}
                excerpt={post.excerpt}
                shareUrl={buildBlogShareUrl(post.slug, siteUrl())}
                viewCount={post.viewCount}
                likeCount={post.likeCount}
                likedByMe={post.likedByMe}
                density="article"
                refreshOnMount
              />
            </div>
          </header>

          <BlogAudioPlayer
            title={post.title}
            excerpt={post.excerpt}
            content={post.content}
            readingTimeMinutes={post.readingTimeMinutes}
          />

          {post.coverImage && (
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-muted">
              <Image
                src={post.coverImage.url}
                alt={post.coverImage.alt}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 768px"
                className="object-cover"
              />
            </div>
          )}

          <div className="pt-2">
            <BlogRichText data={post.content} />
          </div>

          {/* Related Action Card */}
          <aside className="mt-10 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <BookOpen size={13} aria-hidden="true" /> Keep practicing
              </div>
              <p className="text-sm text-muted-foreground">
                Put what you read into practice inside Aayah Studio.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {post.relatedLinkLabel && post.relatedLinkHref ? (
                <Link
                  href={post.relatedLinkHref}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
                >
                  {post.relatedLinkLabel} <ArrowRight size={13} />
                </Link>
              ) : (
                <Link
                  href="/today"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Open Today&apos;s Routine <ArrowRight size={13} />
                </Link>
              )}
              <Link
                href="/quran"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:bg-muted px-3.5 py-2 text-xs font-semibold transition-colors"
              >
                Read Quran
              </Link>
            </div>
          </aside>

          <div className="mt-8">
            <NewsletterSubscribeCard source="blog-post" />
          </div>
        </article>
      </main>

      <footer className="border-t border-border bg-card/40 px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-3xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>© Aayah Studio</span>
          <SocialLinks className="justify-center sm:justify-end" />
        </div>
      </footer>
    </div>
  );
}
