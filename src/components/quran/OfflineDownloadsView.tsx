"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  HardDrive,
  Trash2,
  BookOpen,
  Volume2,
  CheckCircle2,
  Play,
  Pause,
  Loader2,
} from "lucide-react";
import { useGlobalAudio } from "@/components/audio/GlobalAudioProvider";
import { OfflineAdhkarSection } from "@/components/offline/OfflineAdhkarSection";
import {
  getOfflineOverview,
  deleteOfflineSurah,
  clearAllOfflineData,
  formatBytes,
  subscribeOfflineStorage,
  type OfflineDownloadSummary,
} from "@/lib/offline/db";
import { readerToListenReciterId } from "@/lib/listen/mp3quran";

export function OfflineDownloadsView() {
  const {
    surah: currentSurah,
    reciterId: currentReciterId,
    audioUrl,
    error: audioError,
    isPlaying: isAudioPlaying,
    play: audioPlay,
    pause: audioPause,
    loadSurah: audioLoadSurah,
  } = useGlobalAudio();

  const [downloads, setDownloads] = useState<OfflineDownloadSummary[]>([]);
  const [totalStorage, setTotalStorage] = useState(0);
  const [adhkarCount, setAdhkarCount] = useState(0);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const loadDownloads = useCallback(async () => {
    try {
      const overview = await getOfflineOverview();
      setDownloads(overview.downloads);
      setTotalStorage(overview.storageSummary.totalBytes);
      setAdhkarCount(overview.storageSummary.adhkarCategoriesCount);
    } catch {
      setDownloads([]);
    } finally {
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDownloads();
    setIsOnline(navigator.onLine);
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    const unsubStorage = subscribeOfflineStorage(loadDownloads);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      unsubStorage();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [loadDownloads]);

  const handleDelete = async (item: OfflineDownloadSummary) => {
    try {
      await deleteOfflineSurah(item.surah, undefined, { deleteMushafPages: item.mushafPages });
      await loadDownloads();
    } catch {}
  };

  const handleClearAll = async () => {
    try {
      await clearAllOfflineData();
      setConfirmClear(false);
      await loadDownloads();
    } catch {}
  };

  if (isInitialLoading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
        <Loader2 size={16} className="animate-spin text-primary" />
        <span>Loading offline storage...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Storage Summary Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
            <HardDrive size={20} />
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">
              Offline Storage: <span className="text-primary">{formatBytes(totalStorage)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {downloads.length} {downloads.length === 1 ? "Surah" : "Surahs"}
              {adhkarCount > 0 ? ` · ${adhkarCount} Adhkar ${adhkarCount === 1 ? "category" : "categories"}` : ""} downloaded on this device.
            </p>
          </div>
        </div>

        {(downloads.length > 0 || adhkarCount > 0) && (
          <div>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="rounded-sm bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground hover:opacity-90"
                >
                  Yes, delete all
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-sm border border-border px-3 py-1.5 text-xs text-foreground hover:bg-muted"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-border px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors"
              >
                <Trash2 size={13} /> Clear all downloads
              </button>
            )}
          </div>
        )}
      </div>

      {/* Downloads List */}
      {downloads.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
            <CheckCircle2 size={24} />
          </div>
          <h2 className="text-base font-semibold text-foreground">No offline Surahs downloaded</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-xs text-muted-foreground leading-relaxed">
            Open any Surah in the Quran reader and tap <strong>&quot;Download offline&quot;</strong> in the header to save its text and recitation audio for offline reading and practice.
          </p>
          <div className="mt-5">
            <Link
              href="/quran"
              className="inline-flex items-center gap-1.5 rounded-sm bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <BookOpen size={14} /> Browse Quran
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {downloads.map((item) => {
            const readHref = isOnline ? `/quran/${item.surah}` : `/offline/read?surah=${item.surah}`;
            const mushafPage = item.mushafPages?.[0] || 1;
            const mushafHref = isOnline ? `/mushaf/${mushafPage}` : `/offline/mushaf?page=${mushafPage}`;
            const primaryReciter = item.reciters?.[0];
            const targetReciter = primaryReciter?.reciterId || item.reciterId || 123;
            const isListenStore = primaryReciter ? primaryReciter.hasFullAudio : !primaryReciter;

            return (
              <div
                key={`${item.surah}_${item.reciterId || 0}`}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-foreground/30 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-lg bg-muted text-xs font-bold text-foreground">
                      {item.surah}
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-foreground">{item.surahName}</h3>
                      <p className="text-xs text-muted-foreground font-mono">
                        {item.versesCount} verses · {formatBytes(item.totalBytes)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    title="Remove from offline"
                    aria-label={`Delete download for Surah ${item.surahName}`}
                    className="rounded-sm p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {item.reciterName && (
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted/50 rounded-md px-2.5 py-1">
                    <Volume2 size={12} className="text-primary shrink-0" />
                    <span className="truncate">{item.reciterName}</span>
                  </div>
                )}

                {item.hasMushaf && (
                  <div className="mt-2 flex items-center gap-1.5 text-[11px] text-gold-dark dark:text-gold bg-gold/10 rounded-md px-2.5 py-1">
                    <BookOpen size={12} className="text-gold shrink-0" />
                    <span className="truncate font-medium">
                      Madani Mushaf (KFGQPC) {item.mushafPages?.length ? `p. ${item.mushafPages[0]}${item.mushafPages.length > 1 ? `–${item.mushafPages[item.mushafPages.length - 1]}` : ""}` : ""}
                    </span>
                  </div>
                )}

                <div className="mt-4 flex items-center gap-2 border-t border-border/60 pt-3 flex-wrap">
                  {item.hasText && (
                    isOnline ? (
                      <Link
                        href={readHref}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-sm bg-primary py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
                      >
                        <BookOpen size={13} /> Read
                      </Link>
                    ) : (
                      <a
                        href={readHref}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-sm bg-primary py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
                      >
                        <BookOpen size={13} /> Read
                      </a>
                    )
                  )}
                  {item.hasAudio && (() => {
                    const reciterMatches = isListenStore
                      ? currentReciterId === targetReciter
                      : readerToListenReciterId(targetReciter) === currentReciterId;
                    const isThisSurah = currentSurah === item.surah && reciterMatches;
                    const isPlayingThis = isThisSurah && isAudioPlaying;
                    const sameTrackLoaded =
                      isThisSurah &&
                      Boolean(audioUrl) &&
                      !audioError;

                    const handleAudio = () => {
                      if (isPlayingThis) {
                        audioPause();
                      } else if (sameTrackLoaded) {
                        audioPlay();
                      } else {
                        audioLoadSurah(item.surah, targetReciter, {
                          autoplay: true,
                          reciterNamespace: isListenStore ? "mp3quran" : "legacy",
                        });
                      }
                    };

                    return (
                      <button
                        type="button"
                        onClick={handleAudio}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold transition-all ${
                          isPlayingThis
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : isThisSurah
                            ? "border border-primary/40 bg-primary/10 text-primary"
                            : "border border-border bg-card text-foreground hover:bg-muted hover:border-primary/50"
                        }`}
                        title={isPlayingThis ? "Pause offline recitation" : "Play offline recitation"}
                      >
                        {isPlayingThis ? (
                          <>
                            <Pause size={13} className="fill-current" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play size={13} className="text-primary fill-primary" />
                            <span>{isThisSurah ? "Resume" : "Play"}</span>
                          </>
                        )}
                      </button>
                    );
                  })()}
                  {item.hasMushaf && (
                    isOnline ? (
                      <Link
                        href={mushafHref}
                        className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold-dark dark:text-gold hover:bg-gold/20 transition-colors"
                      >
                        <BookOpen size={13} className="text-gold" /> Mushaf
                      </Link>
                    ) : (
                      <a
                        href={mushafHref}
                        className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold-dark dark:text-gold hover:bg-gold/20 transition-colors"
                      >
                        <BookOpen size={13} className="text-gold" /> Mushaf
                      </a>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Downloaded Adhkar & Du'as Section */}
      <OfflineAdhkarSection onChange={loadDownloads} />
    </div>
  );
}
