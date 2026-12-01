import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import { BlogListClient } from "@/components/blog/BlogListClient";
import { NewsletterSubscribeCard } from "@/components/blog/NewsletterSubscribeCard";
import { TourReplayButton } from "@/components/tour/TourReplayButton";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { MushafRehalIllustration } from "@/components/illustrations/RedesignMedia";
import { getPublishedPosts } from "@/lib/blog/posts";
import { siteUrl } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Journal & Guides",
  description:
    "Practical guides on Quran memorization, daily adhkar, Surah reflections, and creating captioned Quran videos with Aayah Studio.",
  alternates: { canonical: "/blog" },
};

export default async function BlogIndexPage() {
  const posts = await getPublishedPosts();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        <header data-tour="blog-header" className="editorial-arrive grid items-center gap-6 rounded-2xl border border-[#263662] bg-[#0c1329] p-6 sm:p-8 text-white shadow-xl md:grid-cols-12">
          <div className="space-y-3 md:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <EditorialEyebrow darkSurface>AAYAH EDITORIAL JOURNAL</EditorialEyebrow>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#2ebd6e]/15 px-3 py-1 text-xs font-semibold text-[#4cd68a]">
                <BookOpen size={13} aria-hidden="true" />
                <span>Aayah Studio Journal</span>
              </div>
              <TourReplayButton tourId="blog" label="Take Tour" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">Journal &amp; Guides</h1>
            <p className="text-sm sm:text-base text-[#9aa6c4] leading-relaxed">
              Practical guides on Quran memorization, daily adhkar, Surah reflections, and crafting
              calm, readable Quran videos.
            </p>
          </div>
          <div className="md:col-span-4">
            <div className="overflow-hidden rounded-xl border border-[#263662] h-40">
              <MushafRehalIllustration className="h-full w-full" />
            </div>
          </div>
        </header>

        <BlogListClient posts={posts} baseUrl={siteUrl()} />

        <NewsletterSubscribeCard source="blog-index" />
      </main>

      <footer className="border-t border-border bg-card/40 px-4 sm:px-6 lg:px-8 py-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>© Aayah Studio</span>
          <SocialLinks className="justify-center sm:justify-end" />
        </div>
      </footer>
    </div>
  );
}
