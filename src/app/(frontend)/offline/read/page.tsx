"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, ChevronLeft, HardDrive, Loader2, WifiOff } from "lucide-react";
import { QuranShell } from "@/components/quran/QuranShell";
import { Reader } from "@/components/quran/Reader";
import type { Chapter, ApiVerse } from "@/lib/quran/server";
import {
  getOfflineSurahContent,
  listOfflineDownloads,
  formatBytes,
  type OfflineDownloadSummary,
} from "@/lib/offline/db";

function OfflineReadContent() {
  const searchParams = useSearchParams();
  const rawSurah = searchParams.get("surah");
  const parsedSurah = rawSurah ? Number(rawSurah) : NaN;
  const surahNum =
    Number.isInteger(parsedSurah) && parsedSurah >= 1 && parsedSurah <= 114
      ? parsedSurah
      : null;

  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState<{ chapter: Chapter; verses: ApiVerse[] } | null>(null);
  const [availableSurahs, setAvailableSurahs] = useState<OfflineDownloadSummary[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setContent(null);

    async function load() {
      try {
        if (surahNum !== null) {
          const cached = await getOfflineSurahContent(surahNum);
          if (active && cached && cached.verses.length > 0) {
            setContent({ chapter: cached.chapter, verses: cached.verses });
            setLoading(false);
            return;
          }
        }
        const all = await listOfflineDownloads();
        if (active) {
          setAvailableSurahs(all.filter((d) => d.hasText));
        }
      } catch {
        if (active) setAvailableSurahs([]);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [surahNum]);

  if (loading) {
    return (
      <QuranShell>
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 size={28} className="animate-spin text-primary" />
          <p className="text-sm font-medium">Loading offline Surah...</p>
        </div>
      </QuranShell>
    );
  }

  if (content) {
    return (
      <QuranShell>
        <div className="border-b border-border bg-card/80 px-4 py-2">
          <div className="mx-auto max-w-4xl flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
              <WifiOff size={13} />
              <span>Reading from Offline Storage</span>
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
        <Reader chapter={content.chapter} initialVerses={content.verses} />
      </QuranShell>
    );
  }

  return (
    <QuranShell>
      <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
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
          <div className="mx-auto size-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <BookOpen size={22} />
          </div>
          <h1 className="text-xl font-bold text-foreground">
            {surahNum
              ? `Surah ${surahNum} is not downloaded offline`
              : "Offline Quran Reader"}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
            {surahNum
              ? "This Surah hasn't been saved to offline storage yet. Choose one of your downloaded Surahs below or return to Offline Downloads."
              : "Pick one of your downloaded Surahs below to read without an internet connection."}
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

        {availableSurahs.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-3 shadow-xs">
            <h2 className="text-sm font-bold text-foreground">
              Downloaded Surahs Ready to Read ({availableSurahs.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {availableSurahs.map((s) => (
                <Link
                  key={s.surah}
                  href={`/offline/read?surah=${s.surah}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 hover:border-primary/50 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="size-8 rounded-lg bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                      {s.surah}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">{s.surahName}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {s.versesCount} verses · {formatBytes(s.totalBytes)}
                      </p>
                    </div>
                  </div>
                  {s.surahNameArabic && (
                    <span dir="rtl" lang="ar" className="font-quran text-base text-foreground/80 shrink-0">
                      {s.surahNameArabic}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </QuranShell>
  );
}

export default function OfflineReadPage() {
  return (
    <Suspense
      fallback={
        <QuranShell>
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 size={28} className="animate-spin text-primary" />
            <p className="text-sm font-medium">Loading offline reader...</p>
          </div>
        </QuranShell>
      }
    >
      <OfflineReadContent />
    </Suspense>
  );
}
