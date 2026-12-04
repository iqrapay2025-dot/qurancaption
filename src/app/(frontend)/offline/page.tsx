"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  HardDrive,
  Download,
  Trash2,
  CheckCircle2,
  Play,
  Pause,
  BookOpen,
  Volume2,
  FileText,
  AlertTriangle,
  RotateCcw,
  Loader2,
  Wifi,
  WifiOff,
  Home,
  ChevronLeft,
  ShieldCheck,
} from "lucide-react";
import { useGlobalAudio } from "@/components/audio/GlobalAudioProvider";
import { OfflineAdhkarSection } from "@/components/offline/OfflineAdhkarSection";
import { DuaHandsIcon } from "@/components/icons/DuaHandsIcon";
import {
  getOfflineOverview,
  deleteOfflineSurah,
  deleteOfflineSurahReciterAudio,
  clearAllOfflineData,
  ensurePersistentStorage,
  formatBytes,
  subscribeOfflineStorage,
  type OfflineDownloadSummary,
  type StorageUsageSummary,
} from "@/lib/offline/db";
import { readerToListenReciterId } from "@/lib/listen/mp3quran";
import {
  downloadCompleteQuranText,
  downloadMushafRange,
} from "@/lib/offline/downloader";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { OfflineVaultIllustration } from "@/components/illustrations/RedesignMedia";

const EMPTY_STORAGE_SUMMARY: StorageUsageSummary = {
  totalBytes: 0,
  textBytes: 0,
  audioBytes: 0,
  mushafBytes: 0,
  adhkarTextBytes: 0,
  adhkarBytes: 0,
  surahsCount: 0,
  mushafPagesCount: 0,
  adhkarCategoriesCount: 0,
};

export default function OfflinePage() {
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

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [downloads, setDownloads] = useState<OfflineDownloadSummary[]>([]);
  const [mushafPages, setMushafPages] = useState<number[]>([]);
  const [storageSummary, setStorageSummary] = useState<StorageUsageSummary>(EMPTY_STORAGE_SUMMARY);

  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [filterTab, setFilterTab] = useState<"all" | "surahs" | "recitations" | "mushaf">("all");

  // Batch download state
  const [textDownloadStatus, setTextDownloadStatus] = useState<"idle" | "downloading" | "complete" | "error">("idle");
  const [textProgress, setTextProgress] = useState<{ done: number; total: number }>({ done: 0, total: 114 });
  const [textError, setTextError] = useState<string | null>(null);

  const [juz30Status, setJuz30Status] = useState<"idle" | "downloading" | "complete" | "error">("idle");
  const [juz30Progress, setJuz30Progress] = useState<{ done: number; total: number }>({ done: 0, total: 23 });
  const [juz30Error, setJuz30Error] = useState<string | null>(null);

  const textAbortRef = useRef<AbortController | null>(null);
  const juz30AbortRef = useRef<AbortController | null>(null);

  const refreshData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const overview = await getOfflineOverview();
      setDownloads(overview.downloads);
      setMushafPages(overview.mushafPages);
      setStorageSummary(overview.storageSummary);
    } catch {
      // Keep existing state on unexpected error
    } finally {
      setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Online / offline, focus, visibility, and storage-change listeners
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleFocus = () => refreshData();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshData();
    };
    const unsubStorage = subscribeOfflineStorage(refreshData);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      unsubStorage();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshData]);

  useEffect(() => {
    refreshData();
    void ensurePersistentStorage().then(({ persisted, supported }) => {
      if (supported) setStoragePersisted(persisted);
    });
  }, [refreshData]);

  // Download All 114 Surahs Text
  const handleDownloadAllText = async () => {
    if (textDownloadStatus === "downloading") {
      textAbortRef.current?.abort();
      setTextDownloadStatus("idle");
      return;
    }

    setTextDownloadStatus("downloading");
    setTextError(null);
    setTextProgress({ done: storageSummary.surahsCount, total: 114 });
    textAbortRef.current = new AbortController();

    try {
      await downloadCompleteQuranText(
        (done, total) => setTextProgress({ done, total }),
        textAbortRef.current.signal
      );
      setTextDownloadStatus("complete");
      await refreshData();
    } catch (err: any) {
      if (err?.message !== "Download aborted" && err?.name !== "AbortError") {
        setTextDownloadStatus("error");
        setTextError(err?.message || "Failed to download Quran text. Please retry.");
        await refreshData();
      }
    }
  };

  // Download Juz 30 (Mushaf Pages 582 to 604)
  const handleDownloadJuz30 = async () => {
    if (juz30Status === "downloading") {
      juz30AbortRef.current?.abort();
      setJuz30Status("idle");
      return;
    }

    setJuz30Status("downloading");
    setJuz30Error(null);
    setJuz30Progress({ done: 0, total: 23 });
    juz30AbortRef.current = new AbortController();

    try {
      await downloadMushafRange(
        582,
        604,
        (done, total) => setJuz30Progress({ done, total }),
        juz30AbortRef.current.signal
      );
      setJuz30Status("complete");
      await refreshData();
    } catch (err: any) {
      if (err?.message !== "Download aborted" && err?.name !== "AbortError") {
        setJuz30Status("error");
        setJuz30Error(err?.message || "Failed to download Juz 30 Mushaf pages. Please retry.");
        await refreshData();
      }
    }
  };

  const handleDeleteSurah = async (surah: number, mushafPageList?: number[]) => {
    await deleteOfflineSurah(surah, undefined, { deleteMushafPages: mushafPageList });
    await refreshData();
  };

  const handleDeleteReciterAudio = async (surah: number, reciterId: number) => {
    await deleteOfflineSurahReciterAudio(surah, reciterId);
    await refreshData();
  };

  const handleClearAll = async () => {
    await clearAllOfflineData();
    setConfirmClear(false);
    setTextDownloadStatus("idle");
    setJuz30Status("idle");
    await refreshData();
  };

  const juz30PagesComplete = Array.from({ length: 23 }, (_, i) => 582 + i).every((p) =>
    mushafPages.includes(p)
  );

  const renderNavLink = (href: string, className: string, children: React.ReactNode, title?: string) =>
    isOnline ? (
      <Link href={href} className={className} title={title}>
        {children}
      </Link>
    ) : (
      <a href={href} className={className} title={title}>
        {children}
      </a>
    );

  const hasAnyStoredData = downloads.length > 0 || storageSummary.adhkarCategoriesCount > 0;

  return (
    <div className="min-h-screen bg-background text-foreground py-6 px-3.5 sm:px-6 pb-32 overflow-x-hidden">
      <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
        {/* Top Back to Home navigation */}
        <div className="flex items-center justify-between pb-1">
          {renderNavLink(
            "/",
            "inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1 -ml-2 rounded-lg hover:bg-muted",
            <>
              <ChevronLeft size={16} className="text-primary" />
              <span>Back to Home</span>
            </>,
            "Go back to Home"
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshData}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted transition-colors"
              title="Refresh offline storage list"
              aria-label="Refresh offline storage list"
            >
              <RotateCcw size={13} className={isRefreshing ? "animate-spin text-primary" : ""} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <span className="text-xs font-medium text-muted-foreground">Aayah Studio Offline</span>
          </div>
        </div>

        {/* Header Bar */}
        <div className="editorial-arrive grid items-center gap-6 rounded-2xl border border-[#263662] bg-[#0c1329] p-5 sm:p-7 text-white shadow-xl md:grid-cols-12">
          <div className="md:col-span-7 space-y-3">
            <EditorialEyebrow darkSurface>OFFLINE VAULT • ZERO-DATA MODE</EditorialEyebrow>
            <div className="flex items-center flex-wrap gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                isOnline ? "bg-[#2ebd6e]/20 text-[#4cd68a] border border-[#2ebd6e]/30" : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
              }`}>
                {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
                {isOnline ? "Online" : "Offline Mode"}
              </span>
              <span
                title={
                  storagePersisted === false
                    ? "Stored in browser IndexedDB on this device until you remove it"
                    : "Browser persistent storage keeps your downloads until you delete them"
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#141e3d] text-[#eef2fb] border border-[#263662] shrink-0"
              >
                <ShieldCheck size={13} className="text-[#4cd68a]" aria-hidden="true" />
                <span>Saved permanently until you delete</span>
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Offline Downloads &amp; Storage
            </h1>
            <p className="text-sm text-[#9aa6c4]">
              {isOnline
                ? "Download Surahs, audio recitations, Mushaf pages, and Adhkar to read and listen without internet."
                : "You are currently offline. Access your downloaded Surahs, recitations, Mushaf pages, and Adhkar with 0 KB data usage."}
            </p>
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {renderNavLink(
                "/",
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#263662] bg-[#141e3d] text-xs font-medium text-white hover:border-[#2ebd6e] transition-colors",
                <>
                  <Home size={14} className="text-[#4cd68a]" /> Home
                </>,
                "Return to Home"
              )}
              {renderNavLink(
                isOnline ? "/quran" : "/offline/read",
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#263662] bg-[#141e3d] text-xs font-medium text-white hover:border-[#2ebd6e] transition-colors",
                <>
                  <BookOpen size={14} /> Read
                </>
              )}
              {renderNavLink(
                isOnline ? "/mushaf/1" : "/offline/mushaf",
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#263662] bg-[#141e3d] text-xs font-medium text-white hover:border-[#2ebd6e] transition-colors",
                <>
                  <BookOpen size={14} /> Mushaf
                </>
              )}
              {renderNavLink(
                "/listen",
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#263662] bg-[#141e3d] text-xs font-medium text-white hover:border-[#2ebd6e] transition-colors",
                <>
                  <Volume2 size={14} /> Listen
                </>
              )}
              {renderNavLink(
                "/adhkar",
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#263662] bg-[#141e3d] text-xs font-medium text-white hover:border-[#2ebd6e] transition-colors",
                <>
                  <DuaHandsIcon size={14} /> Adhkar
                </>
              )}
            </div>
          </div>
          <div className="md:col-span-5">
            <div className="overflow-hidden rounded-xl border border-[#263662] h-44 sm:h-48">
              <OfflineVaultIllustration className="h-full w-full" />
            </div>
          </div>
        </div>

        {/* Storage Summary Dashboard */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
              <HardDrive size={16} className="text-primary" />
              <span>Total Used</span>
            </div>
            <p className="text-xl font-bold text-foreground mt-2">
              {formatBytes(storageSummary.totalBytes)}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {storageSummary.availableBytes ? `${formatBytes(storageSummary.availableBytes)} free` : "IndexedDB"}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
              <Volume2 size={16} className="text-primary" />
              <span>Audio</span>
            </div>
            <p className="text-xl font-bold text-foreground mt-2">
              {formatBytes(storageSummary.audioBytes)}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {storageSummary.adhkarCategoriesCount > 0
                ? `Quran & ${storageSummary.adhkarCategoriesCount} Adhkar`
                : "Recitations saved"}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
              <FileText size={16} className="text-primary" />
              <span>Quran Text</span>
            </div>
            <p className="text-xl font-bold text-foreground mt-2">
              {storageSummary.surahsCount} / 114
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {formatBytes(storageSummary.textBytes)}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
              <BookOpen size={16} className="text-primary" />
              <span>Mushaf Pages</span>
            </div>
            <p className="text-xl font-bold text-foreground mt-2">
              {storageSummary.mushafPagesCount} / 604
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {formatBytes(storageSummary.mushafBytes)}
            </p>
          </div>
        </div>

        {/* 1-Tap Quick Download Packs */}
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Download size={18} className="text-primary" />
            Quick Offline Download Packs
          </h2>
          <p className="text-xs text-muted-foreground">
            Download entire collections in a single tap so you can read and listen anywhere, anytime.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {/* Pack 1: Complete Quran Text */}
            <div className="p-4 rounded-xl border border-border/80 bg-background flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-foreground">
                    Complete Quran Text (All 114 Surahs)
                  </h3>
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0 whitespace-nowrap">~4.5 MB</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Downloads all 6,236 verses in Arabic with English translation into local storage.
                </p>
              </div>

              {textError && textDownloadStatus === "error" && (
                <div className="flex items-center gap-1.5 text-xs text-destructive bg-destructive/10 rounded-lg px-2.5 py-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{textError}</span>
                </div>
              )}

              {textDownloadStatus === "downloading" ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Downloading...</span>
                    <span>{textProgress.done} / {textProgress.total} Surahs</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{ width: `${Math.round((textProgress.done / Math.max(1, textProgress.total)) * 100)}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadAllText}
                    className="text-[11px] text-destructive hover:underline font-medium"
                  >
                    Cancel download
                  </button>
                </div>
              ) : storageSummary.surahsCount === 114 ? (
                <div className="flex items-center gap-1.5 text-xs text-primary font-semibold">
                  <CheckCircle2 size={16} /> All 114 Surahs stored offline
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleDownloadAllText}
                  disabled={!isOnline}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  <Download size={14} />
                  {textDownloadStatus === "error"
                    ? `Retry (${storageSummary.surahsCount}/114 saved)`
                    : storageSummary.surahsCount > 0
                    ? `Finish Remaining (${storageSummary.surahsCount}/114 saved)`
                    : "Download All 114 Surahs Text"}
                </button>
              )}
            </div>

            {/* Pack 2: Juz 'Amma Mushaf Pages */}
            <div className="p-4 rounded-xl border border-border/80 bg-background flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-foreground">
                    Juz &apos;Amma (Juz 30) Mushaf Pages
                  </h3>
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0 whitespace-nowrap">~2.2 MB</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Downloads Madani Mushaf pages 582 to 604 (Surah An-Naba to An-Nas) with QCF fonts.
                </p>
              </div>

              {juz30Error && juz30Status === "error" && (
                <div className="flex items-center gap-1.5 text-xs text-destructive bg-destructive/10 rounded-lg px-2.5 py-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{juz30Error}</span>
                </div>
              )}

              {juz30Status === "downloading" ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Downloading...</span>
                    <span>{juz30Progress.done} / {juz30Progress.total} Pages</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{ width: `${Math.round((juz30Progress.done / Math.max(1, juz30Progress.total)) * 100)}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadJuz30}
                    className="text-[11px] text-destructive hover:underline font-medium"
                  >
                    Cancel download
                  </button>
                </div>
              ) : juz30PagesComplete ? (
                <div className="flex items-center gap-1.5 text-xs text-primary font-semibold">
                  <CheckCircle2 size={16} /> All 23 Juz 30 pages stored offline
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleDownloadJuz30}
                  disabled={!isOnline}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-foreground hover:bg-muted text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <Download size={14} />
                  {juz30Status === "error" ? "Retry Juz 30 Mushaf Pages" : "Download Juz 30 Mushaf Pages"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Downloaded Surahs & Content List */}
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4">
          {audioError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive font-medium"
            >
              <AlertTriangle size={14} className="shrink-0" />
              <span>{audioError}</span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/80 pb-4">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Downloaded Surahs &amp; Recitations ({downloads.length})
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Saved locally in browser IndexedDB for zero-data offline reading, listening, and revision.
              </p>
            </div>
            {hasAnyStoredData && (
              <div>
                {confirmClear ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="px-2.5 py-1 rounded bg-destructive text-destructive-foreground text-xs font-semibold hover:opacity-90"
                    >
                      Yes, Clear All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2.5 py-1 rounded border border-border bg-card text-xs hover:bg-muted"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-xs text-destructive hover:underline flex items-center gap-1"
                  >
                    <Trash2 size={13} /> Clear all downloads
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Filter Tabs */}
          <div role="tablist" aria-label="Filter downloads" className="flex border-b border-border/60 gap-2 sm:gap-4 overflow-x-auto pb-px text-xs font-semibold">
            <button
              type="button"
              role="tab"
              aria-selected={filterTab === "all"}
              onClick={() => setFilterTab("all")}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                filterTab === "all"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>All Downloads</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                filterTab === "all" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
              }`}>
                {downloads.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterTab === "surahs"}
              onClick={() => setFilterTab("surahs")}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                filterTab === "surahs"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileText size={13} />
              <span>Quran Surahs</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                filterTab === "surahs" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
              }`}>
                {downloads.filter((d) => d.hasText).length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterTab === "recitations"}
              onClick={() => setFilterTab("recitations")}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                filterTab === "recitations"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Volume2 size={13} />
              <span>Recitations</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                filterTab === "recitations" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
              }`}>
                {downloads.filter((d) => d.hasAudio).length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterTab === "mushaf"}
              onClick={() => setFilterTab("mushaf")}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                filterTab === "mushaf"
                  ? "border-gold text-gold-dark dark:text-gold"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <BookOpen size={13} className={filterTab === "mushaf" ? "text-gold" : "text-muted-foreground"} />
              <span>Madani Mushaf</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                filterTab === "mushaf"
                  ? "bg-gold/20 text-gold-dark dark:text-gold"
                  : "bg-muted text-muted-foreground"
              }`}>
                {mushafPages.length > 0 ? `${mushafPages.length} p.` : downloads.filter((d) => d.hasMushaf).length}
              </span>
            </button>
          </div>

          {isInitialLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-primary" /> Loading offline records...
            </div>
          ) : (() => {
            const filtered = downloads.filter((d) => {
              if (filterTab === "surahs") return d.hasText;
              if (filterTab === "recitations") return d.hasAudio;
              if (filterTab === "mushaf") return d.hasMushaf;
              return true;
            });

            if (filtered.length === 0) {
              const emptyLabel =
                filterTab === "surahs"
                  ? "No Quran Surah texts downloaded yet"
                  : filterTab === "recitations"
                  ? "No Recitations downloaded yet"
                  : filterTab === "mushaf"
                  ? "No Madani Mushaf pages downloaded yet"
                  : "No Surahs downloaded yet";

              return (
                <div className="py-12 text-center text-sm text-muted-foreground border border-dashed border-border rounded-xl p-6">
                  <HardDrive size={32} className="mx-auto text-muted-foreground/50 mb-2" />
                  <p className="font-semibold text-foreground">{emptyLabel}</p>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                    Use the quick download packs above, or tap the download button on any Surah in the Listen or Read page.
                  </p>
                </div>
              );
            }

            return (
              <div className="divide-y divide-border/60">
                {filtered.map((d) => {
                  const recitersList =
                    d.reciters && d.reciters.length > 0
                      ? d.reciters
                      : d.hasAudio && d.reciterId
                      ? [{ reciterId: d.reciterId, reciterName: d.reciterName || "Reciter", totalBytes: d.totalBytes, hasVerseAudio: true, hasFullAudio: true }]
                      : [];
                  const primaryReciter = recitersList[0];
                  const primaryReciterId = primaryReciter?.reciterId || d.reciterId || 123;
                  const isReciterMatching = (targetRecId: number, isListenFull?: boolean) => {
                    if (isListenFull === false) {
                      return readerToListenReciterId(targetRecId) === currentReciterId;
                    }
                    return currentReciterId === targetRecId;
                  };
                  const isThisSurah = currentSurah === d.surah;
                  const matchesActiveReciter = isReciterMatching(primaryReciterId, primaryReciter?.hasFullAudio);
                  const isPlayingThis = isThisSurah && matchesActiveReciter && isAudioPlaying;

                  const playForReciter = (targetReciterId: number, isListenFull?: boolean) => {
                    const isMatchingRec = isThisSurah && isReciterMatching(targetReciterId, isListenFull);
                    const sameTrackLoaded =
                      isMatchingRec &&
                      Boolean(audioUrl) &&
                      !audioError;

                    if (isMatchingRec && isAudioPlaying) {
                      audioPause();
                    } else if (sameTrackLoaded) {
                      audioPlay();
                    } else {
                      audioLoadSurah(d.surah, targetReciterId, {
                        autoplay: true,
                        reciterNamespace: isListenFull === false ? "legacy" : "mp3quran",
                      });
                    }
                  };

                  const readHref = isOnline ? `/quran/${d.surah}` : `/offline/read?surah=${d.surah}`;
                  const mushafPageTarget = d.mushafPages?.[0] || 1;
                  const mushafHref = isOnline ? `/mushaf/${mushafPageTarget}` : `/offline/mushaf?page=${mushafPageTarget}`;

                  return (
                    <div
                      key={d.surah}
                      className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group transition-colors rounded-lg px-2 -mx-2 ${
                        isPlayingThis ? "bg-primary/5" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`size-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                          isPlayingThis
                            ? "bg-primary text-primary-foreground shadow-xs animate-pulse"
                            : "bg-primary/10 text-primary"
                        }`}>
                          {d.surah}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-foreground">{d.surahName}</span>
                            {d.surahNameArabic && (
                              <span className="font-quran text-base text-foreground/80">
                                {d.surahNameArabic}
                              </span>
                            )}
                            {isPlayingThis && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary text-primary-foreground">
                                <Volume2 size={10} className="animate-bounce" /> Playing
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                            {d.hasAudio && recitersList.length <= 1 && (
                              <span className="flex items-center gap-1 text-primary font-medium">
                                <Volume2 size={12} /> {recitersList[0]?.reciterName || d.reciterName || "Reciter"}
                              </span>
                            )}
                            {d.hasText && (
                              <span className="flex items-center gap-1 text-muted-foreground">
                                <FileText size={12} /> {d.versesCount} verses
                              </span>
                            )}
                            {d.hasMushaf && (
                              <span className="flex items-center gap-1 text-gold-dark dark:text-gold font-medium">
                                <BookOpen size={12} /> KFGQPC Mushaf {d.mushafPages?.length ? `(p. ${d.mushafPages[0]}${d.mushafPages.length > 1 ? `–${d.mushafPages[d.mushafPages.length - 1]}` : ""})` : ""}
                              </span>
                            )}
                            <span>•</span>
                            <span className="font-mono">{formatBytes(d.totalBytes)}</span>
                          </div>

                          {recitersList.length > 1 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {recitersList.map((rec) => {
                                const isPlayingRec =
                                  isThisSurah &&
                                  isReciterMatching(rec.reciterId, rec.hasFullAudio) &&
                                  isAudioPlaying;
                                return (
                                  <div
                                    key={`${rec.reciterId}_${rec.hasFullAudio ? "f" : "v"}`}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[11px]"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => playForReciter(rec.reciterId, rec.hasFullAudio)}
                                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                                    >
                                      {isPlayingRec ? <Pause size={11} className="fill-current" /> : <Play size={11} className="fill-current" />}
                                      <span>{rec.reciterName}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteReciterAudio(d.surah, rec.reciterId)}
                                      aria-label={`Remove ${rec.reciterName} audio for ${d.surahName}`}
                                      title={`Remove ${rec.reciterName} audio`}
                                      className="text-muted-foreground hover:text-destructive p-0.5"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 self-start sm:self-center flex-wrap shrink-0 mt-1 sm:mt-0">
                        {d.hasAudio && recitersList.length <= 1 && (
                          <button
                            type="button"
                            onClick={() => playForReciter(primaryReciterId, primaryReciter?.hasFullAudio)}
                            className={`px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 text-xs font-semibold ${
                              isPlayingThis
                                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                : isThisSurah
                                ? "bg-primary/10 text-primary border-primary/40 hover:bg-primary/20"
                                : "bg-card border-border text-foreground hover:bg-muted hover:border-primary/50"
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
                        )}
                        {d.hasText &&
                          renderNavLink(
                            readHref,
                            "px-2.5 py-1.5 rounded-lg border border-border bg-card text-foreground hover:bg-muted hover:border-primary transition-colors flex items-center gap-1 text-xs font-semibold",
                            <>
                              <BookOpen size={13} />
                              <span>Read</span>
                            </>,
                            "Read offline text"
                          )}
                        {d.hasMushaf &&
                          renderNavLink(
                            mushafHref,
                            "px-2.5 py-1.5 rounded-lg border border-gold/40 bg-gold/10 text-gold-dark dark:text-gold hover:bg-gold/20 transition-colors flex items-center gap-1 text-xs font-semibold",
                            <>
                              <BookOpen size={13} className="text-gold" />
                              <span>Mushaf</span>
                            </>,
                            "Read offline in Madani Mushaf"
                          )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSurah(d.surah, d.mushafPages)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title="Delete from offline storage"
                          aria-label={`Delete offline download for Surah ${d.surahName}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* Downloaded Adhkar & Du'as Section */}
        <OfflineAdhkarSection onChange={refreshData} />
      </div>
    </div>
  );
}
