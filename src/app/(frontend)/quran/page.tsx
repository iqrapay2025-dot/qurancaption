import type { Metadata } from "next";
import Link from "next/link";
import { getChapters } from "@/lib/quran/server";
import { QuranShell } from "@/components/quran/QuranShell";
import { SurahList } from "@/components/quran/SurahList";
import { ContinueCard } from "@/components/quran/ContinueCard";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { MushafRehalIllustration } from "@/components/illustrations/RedesignMedia";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Read the Quran",
  description: "Read the Holy Quran with Arabic script, translations, and tafsir commentary.",
  alternates: { canonical: "/quran" },
};

export default async function QuranPage() {
  let chapters: any[] = [];
  let error: string | null = null;

  try {
    const data = await getChapters();
    chapters = data.chapters;
  } catch (e) {
    error = e instanceof Error ? e.message : "Failed to load surah list. Please check your connection.";
  }

  return (
    <QuranShell>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <ContinueCard className="mb-6 sm:mb-8" />
        <div className="editorial-arrive mb-8 grid items-center gap-6 rounded-2xl border border-border bg-card p-6 shadow-xs md:grid-cols-12">
          <div className="space-y-3 md:col-span-7 text-center sm:text-left">
            <EditorialEyebrow>AUDITED UTHMANI CORPUS • 114 SURAHS</EditorialEyebrow>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Read the Quran
            </h1>
            <p className="text-xs text-muted-foreground">
              Reading and listening are free. No account needed.
            </p>
            <p className="text-sm text-muted-foreground sm:text-base">
              Browse all 114 surahs with Arabic recitation, authentic translations, and tafsir.
            </p>
            <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 pt-1">
              <Link
                href="/mushaf"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                Open 604-Page Mushaf →
              </Link>
              <Link
                href="/listen"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                Listen to Surahs →
              </Link>
            </div>
          </div>
          <div className="md:col-span-5">
            <div className="overflow-hidden rounded-xl border border-border h-44 sm:h-48">
              <MushafRehalIllustration className="h-full w-full" />
            </div>
          </div>
        </div>

        {error ? (
          <div className="rounded-lg border border-border bg-card p-8 text-center">
            <p className="text-base text-foreground font-medium">{error}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Unable to fetch the surah list from UmmahAPI.
            </p>
            <Link
              href="/quran"
              className="mt-4 inline-block rounded-sm bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Try again
            </Link>
          </div>
        ) : (
          <SurahList chapters={chapters} />
        )}
      </div>
    </QuranShell>
  );
}
