"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, CheckCircle2, Download, Loader2, Pause, Play, Trash2, Volume2, FileText } from "lucide-react";
import { ADHKAR_CATEGORIES, type AdhkarCategory } from "@/lib/adhkar/types";
import { getAdhkarByCategory } from "@/lib/adhkar/data";
import { useOptionalAdhkarAudio } from "@/lib/adhkar/audio-context";
import {
  CATEGORY_AUDIO_SIZE_ESTIMATES,
  downloadCategoryAudio,
  revokeResolvedAudioUrl,
} from "@/lib/adhkar/audio-downloader";
import {
  formatBytes,
  listOfflineAdhkarByCategory,
  saveOfflineAdhkar,
  deleteOfflineAdhkarCategory,
  subscribeOfflineStorage,
  type OfflineAdhkarCategorySummary,
} from "@/lib/offline/db";
import { cachePagesForOffline } from "@/lib/offline/precache-pages";
import { DuaHandsIcon } from "@/components/icons/DuaHandsIcon";

type Props = {
  /** Called after any download/delete so the parent can refresh storage totals. */
  onChange?: () => void;
};

export function OfflineAdhkarSection({ onChange }: Props) {
  const adhkarAudio = useOptionalAdhkarAudio();
  const [summaries, setSummaries] = useState<Record<string, OfflineAdhkarCategorySummary>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Record<string, number | null>>({});
  const [isOnline, setIsOnline] = useState(true);

  const refresh = useCallback(async () => {
    const list = await listOfflineAdhkarByCategory();
    const map: Record<string, OfflineAdhkarCategorySummary> = {};
    for (const s of list) map[s.category] = s;
    setSummaries(map);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
    setIsOnline(navigator.onLine);
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    const unsubStorage = subscribeOfflineStorage(refresh);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      unsubStorage();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [refresh]);

  const downloadCategory = async (slug: AdhkarCategory) => {
    if (busy[slug] != null) return;
    setBusy((b) => ({ ...b, [slug]: 0 }));
    try {
      const items = getAdhkarByCategory(slug);
      await saveOfflineAdhkar(items);
      await downloadCategoryAudio(slug, items, (p) => setBusy((b) => ({ ...b, [slug]: p.percent })));
      cachePagesForOffline([`/adhkar/${slug}`, "/adhkar", "/offline"]);
    } catch {
      // Partial downloads are still listed below.
    } finally {
      setBusy((b) => ({ ...b, [slug]: null }));
      await refresh();
      onChange?.();
    }
  };

  const downloadAll = async () => {
    for (const cat of ADHKAR_CATEGORIES) {
      const s = summaries[cat.slug];
      if (s && s.audioCount > 0 && s.textItemsCount > 0) continue;
      // eslint-disable-next-line no-await-in-loop
      await downloadCategory(cat.slug);
    }
  };

  const removeCategory = async (slug: AdhkarCategory) => {
    const items = getAdhkarByCategory(slug);
    for (const it of items) {
      if (it.audioUrl) revokeResolvedAudioUrl(it.audioUrl);
    }
    await deleteOfflineAdhkarCategory(slug);
    await refresh();
    onChange?.();
  };

  const savedCount = ADHKAR_CATEGORIES.filter(
    (c) => (summaries[c.slug]?.audioCount || 0) > 0 || (summaries[c.slug]?.textItemsCount || 0) > 0
  ).length;
  const allHaveAudio = ADHKAR_CATEGORIES.every((c) => (summaries[c.slug]?.audioCount || 0) > 0);
  const anyBusy = Object.values(busy).some((v) => v != null);

  return (
    <section
      aria-labelledby="offline-adhkar-heading"
      className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/80 pb-4">
        <div>
          <h2 id="offline-adhkar-heading" className="text-base font-bold text-foreground flex items-center gap-2">
            <DuaHandsIcon size={18} />
            Downloaded Adhkar &amp; Du&apos;as ({savedCount}/{ADHKAR_CATEGORIES.length})
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Read, count and listen to your adhkar with full audio controls, even with no internet.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadAll}
          disabled={anyBusy || !isOnline || allHaveAudio}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {anyBusy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {allHaveAudio ? "All Adhkar audio saved" : "Download all Adhkar"}
        </button>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin text-primary" /> Loading saved adhkar...
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {ADHKAR_CATEGORIES.map((cat) => {
            const s = summaries[cat.slug];
            const hasText = (s?.textItemsCount || 0) > 0;
            const hasAudio = (s?.audioCount || 0) > 0;
            const saved = hasText || hasAudio;
            const progress = busy[cat.slug];
            const est = CATEGORY_AUDIO_SIZE_ESTIMATES[cat.slug]?.formatted;
            const catHref = `/adhkar/${cat.slug}`;
            const isPlayingCategory = Boolean(
              adhkarAudio?.activeItem?.category === cat.slug && adhkarAudio.isPlaying
            );

            return (
              <li key={cat.slug} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-foreground">{cat.title}</span>
                    <span dir="rtl" lang="ar" className="font-quran text-base text-foreground/80">
                      {cat.titleArabic}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {saved ? (
                      <>
                        {hasText && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 text-primary px-2 py-0.5 font-medium">
                            <FileText size={11} /> Text saved
                          </span>
                        )}
                        {hasAudio && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 text-primary px-2 py-0.5 font-medium">
                            <Volume2 size={11} /> {s!.audioCount} audio · {formatBytes(s!.audioBytes)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Not downloaded{est ? ` · audio ~${est}` : ""}</span>
                    )}
                  </div>
                  {progress != null && (
                    <div className="mt-2 w-full sm:w-64 h-1.5 rounded-full bg-muted overflow-hidden" aria-label={`Downloading ${progress}%`}>
                      <div className="h-full bg-primary transition-all duration-200" style={{ width: `${progress}%` }} />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {hasAudio && adhkarAudio && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isPlayingCategory) {
                          adhkarAudio.pause();
                        } else {
                          void adhkarAudio.playAll(getAdhkarByCategory(cat.slug));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      {isPlayingCategory ? (
                        <>
                          <Pause size={13} className="fill-current" /> Pause
                        </>
                      ) : (
                        <>
                          <Play size={13} className="fill-current" /> Play
                        </>
                      )}
                    </button>
                  )}
                  {saved && (
                    isOnline ? (
                      <Link
                        href={catHref}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          hasAudio && adhkarAudio
                            ? "border border-border bg-background text-foreground hover:bg-muted"
                            : "bg-primary text-primary-foreground hover:opacity-90"
                        }`}
                      >
                        <BookOpen size={13} /> Read
                      </Link>
                    ) : (
                      <a
                        href={catHref}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          hasAudio && adhkarAudio
                            ? "border border-border bg-background text-foreground hover:bg-muted"
                            : "bg-primary text-primary-foreground hover:opacity-90"
                        }`}
                      >
                        <BookOpen size={13} /> Read
                      </a>
                    )
                  )}
                  {!hasAudio && (
                    <button
                      type="button"
                      onClick={() => downloadCategory(cat.slug)}
                      disabled={progress != null || !isOnline}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      {progress != null ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                      {progress != null ? `${progress}%` : "Download"}
                    </button>
                  )}
                  {saved && (
                    <>
                      {hasAudio && (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-primary font-semibold">
                          <CheckCircle2 size={13} /> Offline
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeCategory(cat.slug)}
                        aria-label={`Delete offline data for ${cat.title}`}
                        title="Remove downloaded adhkar"
                        className="rounded-md p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
