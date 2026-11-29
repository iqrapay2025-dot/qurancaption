"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, ChevronLeft, HardDrive, Loader2, WifiOff } from "lucide-react";
import { MushafView } from "@/components/mushaf/MushafView";
import type { MushafPageData } from "@/lib/mushaf/types";
import {
  getOfflineMushafPage,
  listOfflineDownloads,
  listOfflineMushafPages,
  type OfflineDownloadSummary,
} from "@/lib/offline/db";

function OfflineMushafContent() {
  const searchParams = useSearchParams();
  const rawPage = searchParams.get("page");
  const parsedPage = rawPage ? Number(rawPage) : NaN;
  const requestedPage =
    Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= 604
      ? parsedPage
      : null;

  const [loading, setLoading] = useState(true);
  const [resolvedPage, setResolvedPage] = useState<number | null>(null);
  const [pageData, setPageData] = useState<MushafPageData | null>(null);
  const [downloadedPages, setDownloadedPages] = useState<number[]>([]);
  const [surahSummaries, setSurahSummaries] = useState<OfflineDownloadSummary[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPageData(null);

    async function load() {
      try {
        const allPages = await listOfflineMushafPages();
        const targetPage = requestedPage ?? (allPages.length > 0 ? allPages[0] : null);

        if (targetPage !== null) {
          const cached = await getOfflineMushafPage(targetPage);
          if (active && cached && cached.lines && cached.lines.length > 0) {
            setResolvedPage(targetPage);
            setPageData(cached);
            setLoading(false);
            return;
          }
        }

        const summaries = await listOfflineDownloads();
        if (active) {
          setDownloadedPages(allPages);
          setSurahSummaries(summaries.filter((s) => s.hasMushaf && s.mushafPages?.length));
        }
      } catch {
        if (active) setDownloadedPages([]);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [requestedPage]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-3">
        <Loader2 size={28} className="animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">Loading offline Mushaf page...</p>
      </div>
    );
  }

  if (pageData && resolvedPage !== null) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <div className="border-b border-border bg-card/80 px-4 py-1.5">
          <div className="mx-auto max-w-5xl flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
              <WifiOff size={13} />
              <span>Offline Mushaf Mode</span>
            </span>
            <Link
              href="/offline"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <ChevronLeft size={14} />
              <span>Offline Downloads</span>
            </Link>
          </div>
        </div>
        <MushafView initialPageData={pageData} initialPageNumber={resolvedPage} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/offline"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft size={16} className="text-primary" />
            <span>Back to Offline Downloads</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 text-center space-y-3 shadow-xs">
          <div className="mx-auto size-12 rounded-full bg-gold/15 text-gold-dark dark:text-gold flex items-center justify-center">
            <BookOpen size={22} />
          </div>
          <h1 className="text-xl font-bold text-foreground">
            {requestedPage
              ? `Mushaf Page ${requestedPage} is not downloaded offline`
              : "Offline Madani Mushaf"}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
            {requestedPage
              ? "This Mushaf page has not been saved to offline storage yet. Choose one of your downloaded Mushaf pages below."
              : "No Mushaf pages are downloaded yet. Download Juz 30 or browse Mushaf pages while online to save them."}
          </p>
          <div className="pt-2">
            <Link
              href="/offline"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <HardDrive size={14} />
              <span>Manage Offline Downloads</span>
            </Link>
          </div>
        </div>

        {surahSummaries.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-3 shadow-xs">
            <h2 className="text-sm font-bold text-foreground">
              Downloaded Mushaf Pages by Surah ({downloadedPages.length} pages)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {surahSummaries.map((s) => {
                const pages = s.mushafPages || [];
                const firstPage = pages[0] || 1;
                const lastPage = pages[pages.length - 1] || firstPage;
                return (
                  <Link
                    key={s.surah}
                    href={`/offline/mushaf?page=${firstPage}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 hover:border-gold/50 hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-8 rounded-lg bg-gold/15 text-gold-dark dark:text-gold font-bold text-xs flex items-center justify-center shrink-0">
                        {s.surah}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{s.surahName}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          p. {firstPage}
                          {lastPage > firstPage ? `–${lastPage}` : ""}
                        </p>
                      </div>
                    </div>
                    {s.surahNameArabic && (
                      <span dir="rtl" lang="ar" className="font-quran text-base text-foreground/80 shrink-0">
                        {s.surahNameArabic}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OfflineMushafPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">Loading offline Mushaf...</p>
        </div>
      }
    >
      <OfflineMushafContent />
    </Suspense>
  );
}
