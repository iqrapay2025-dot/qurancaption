"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  X,
  AlertCircle,
  RefreshCw,
  Info,
  Copy,
  Check,
  Share2,
  Printer,
  ExternalLink,
  BookOpen,
} from "lucide-react";
import {
  LEGACY_TAFSIR_STORAGE_KEY,
  TAFSIR_API_VERSION,
  TAFSIR_DISCLAIMER,
  TAFSIR_STORAGE_KEY,
  getDefaultTafsirSlug,
} from "@/lib/tafsir/editions";
import type { ApiErr, TafsirEntry, TafsirInfo } from "@/lib/quran/types";

const TafsirContent = dynamic(
  () => import("./TafsirContent").then((m) => m.TafsirContent),
  { ssr: false },
);

type Props = {
  surah: number;
  surahName?: string;
  ayah: number;
  totalVerses: number;
  arabicText?: string;
  initialTafsirSlug?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigateAyah: (ayah: number) => void;
};

const FONT_SIZE_KEY = "qcs-tafsir-font-size";
const FONT_SIZES = ["sm", "md", "lg", "xl"] as const;
type FontSize = (typeof FONT_SIZES)[number];

const CLIENT_CACHE_MAX = 20;
const entryClientCache = new Map<string, TafsirEntry>();

function getCacheKey(tafsir: string, surah: number, ayah: number): string {
  return `${tafsir}:${surah}:${ayah}`;
}

function setBoundedClientCache(key: string, value: TafsirEntry) {
  if (entryClientCache.has(key)) entryClientCache.delete(key);
  entryClientCache.set(key, value);
  if (entryClientCache.size > CLIENT_CACHE_MAX) {
    const oldest = entryClientCache.keys().next().value;
    if (oldest) entryClientCache.delete(oldest);
  }
}

function buildApiUrl(tafsir: string, surah: number, ayah: number, version: string = TAFSIR_API_VERSION): string {
  return `/api/quran/tafsir?tafsir=${encodeURIComponent(tafsir)}&surah=${surah}&ayah=${ayah}&v=${encodeURIComponent(version)}`;
}

export function TafsirDrawer({
  surah,
  surahName,
  ayah,
  totalVerses,
  arabicText,
  initialTafsirSlug,
  isOpen,
  onClose,
  onNavigateAyah,
}: Props) {
  const [catalog, setCatalog] = useState<TafsirInfo[]>([]);
  const [selectedTafsir, setSelectedTafsir] = useState<string>("ibn_kathir");
  const [selectionReady, setSelectionReady] = useState(false);
  const [fontSize, setFontSize] = useState<FontSize>("md");
  const [infoOpen, setInfoOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showCoveredHere, setShowCoveredHere] = useState(false);
  const [copiedMode, setCopiedMode] = useState<"text" | "link" | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const [data, setData] = useState<TafsirEntry | null>(null);
  const [error, setError] = useState<ApiErr | null>(null);
  const [loading, setLoading] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const drawerRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const prevActiveElement = useRef<HTMLElement | null>(null);

  // Load saved font size + persisted tafsir edition ("qcs-tafsir-edition") + catalog
  useEffect(() => {
    let active = true;
    const uiLang =
      (typeof document !== "undefined" && document.documentElement.lang) ||
      (typeof navigator !== "undefined" && navigator.language) ||
      "en";

    try {
      const savedSize = localStorage.getItem(FONT_SIZE_KEY) as FontSize | null;
      if (savedSize && FONT_SIZES.includes(savedSize)) setFontSize(savedSize);
    } catch {}

    fetch("/api/quran/tafsirs")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { tafsirs?: TafsirInfo[] } | null) => {
        if (!active) return;
        const list = Array.isArray(json?.tafsirs) && json.tafsirs.length > 0
          ? json.tafsirs
          : [
              {
                id: "ibn_kathir",
                slug: "en-tafisr-ibn-kathir",
                name: "Ibn Kathir (Abridged)",
                language: "english",
              },
              {
                id: "muyassar",
                slug: "ar-tafsir-muyassar",
                name: "Tafsir al-Muyassar",
                language: "arabic",
              },
            ];
        setCatalog(list);
        const validIds = new Set(list.flatMap((t) => [t.id, t.slug].filter(Boolean) as string[]));

        let initialChoice = getDefaultTafsirSlug(
          uiLang,
          list.map((t) => t.id),
        );

        try {
          const savedNew = localStorage.getItem(TAFSIR_STORAGE_KEY);
          const savedOld = localStorage.getItem(LEGACY_TAFSIR_STORAGE_KEY);
          const stored = savedNew || savedOld;
          if (stored && stored !== "maarif") {
            const matched = list.find((t) => t.id === stored || t.slug === stored);
            if (matched) initialChoice = matched.id;
          }
          if (savedOld && !savedNew && initialChoice) {
            localStorage.setItem(TAFSIR_STORAGE_KEY, initialChoice);
          }
        } catch {}

        if (initialTafsirSlug) {
          const matchedFromQuery = list.find(
            (t) => t.id === initialTafsirSlug || t.slug === initialTafsirSlug,
          );
          initialChoice = matchedFromQuery ? matchedFromQuery.id : initialTafsirSlug;
        }

        if (!validIds.has(initialChoice) && !initialTafsirSlug && list[0]) {
          initialChoice = list[0].id;
        }

        setSelectedTafsir(initialChoice);
        setSelectionReady(true);
      })
      .catch(() => {
        if (!active) return;
        setSelectionReady(true);
      });

    return () => {
      active = false;
    };
  }, [initialTafsirSlug]);

  // Reset per-ayah view toggles on ayah or edition switch
  useEffect(() => {
    setExpanded(false);
    setShowCoveredHere(false);
    setCopiedMode(null);
  }, [surah, ayah, selectedTafsir]);

  // Fetch active tafsir entry + prefetch next ayah cleanly
  useEffect(() => {
    if (!isOpen || !selectionReady || !selectedTafsir) return;

    const currentInfo = catalog.find((t) => t.id === selectedTafsir || t.slug === selectedTafsir);
    const cacheKey = getCacheKey(selectedTafsir, surah, ayah);
    const cachedHit = entryClientCache.get(cacheKey);
    if (cachedHit) {
      setData(cachedHit);
      setError(null);
      setLoading(false);
    } else {
      setLoading(true);
      setError(null);
    }

    const ctrl = new AbortController();
    const url = buildApiUrl(selectedTafsir, surah, ayah, currentInfo?.version ?? TAFSIR_API_VERSION);

    if (!cachedHit) {
      fetch(url, { signal: ctrl.signal })
        .then(async (res) => {
          const body = await res.json().catch(() => null);
          if (!res.ok) {
            const e: ApiErr = body?.error ?? {
              code: "upstream",
              message: `Could not load commentary (HTTP ${res.status}).`,
            };
            throw e;
          }
          const entry = body as TafsirEntry;
          setBoundedClientCache(cacheKey, entry);
          setData(entry);
        })
        .catch((e) => {
          if (ctrl.signal.aborted) return;
          const err: ApiErr = e?.code
            ? e
            : { code: "network", message: "Could not reach the server. Check your connection." };
          setError(err);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }

    // Prefetch next ayah in background (one ayah ahead)
    let prefetchCtrl: AbortController | null = null;
    if (ayah < totalVerses) {
      const nextKey = getCacheKey(selectedTafsir, surah, ayah + 1);
      if (!entryClientCache.has(nextKey)) {
        prefetchCtrl = new AbortController();
        const nextUrl = buildApiUrl(
          selectedTafsir,
          surah,
          ayah + 1,
          currentInfo?.version ?? TAFSIR_API_VERSION,
        );
        fetch(nextUrl, { signal: prefetchCtrl.signal })
          .then((res) => (res.ok ? res.json() : null))
          .then((nextEntry: TafsirEntry | null) => {
            if (nextEntry && Array.isArray(nextEntry.paragraphs)) {
              setBoundedClientCache(nextKey, nextEntry);
            }
          })
          .catch(() => {});
      }
    }

    return () => {
      ctrl.abort();
      prefetchCtrl?.abort();
    };
  }, [isOpen, selectionReady, selectedTafsir, surah, ayah, totalVerses, catalog, retryNonce]);

  // Focus management & Escape key handling
  useEffect(() => {
    if (!isOpen) return;
    prevActiveElement.current = document.activeElement as HTMLElement;
    drawerRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (infoOpen) {
          setInfoOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      prevActiveElement.current?.focus();
    };
  }, [isOpen, infoOpen, onClose]);

  const handleTafsirChange = (id: string) => {
    setSelectedTafsir(id);
    setInfoOpen(false);
    try {
      localStorage.setItem(TAFSIR_STORAGE_KEY, id);
      localStorage.setItem(LEGACY_TAFSIR_STORAGE_KEY, id);
    } catch {}
  };

  const stepFontSize = (delta: number) => {
    const curIdx = FONT_SIZES.indexOf(fontSize);
    const nextIdx = Math.max(0, Math.min(FONT_SIZES.length - 1, curIdx + delta));
    const nextSize = FONT_SIZES[nextIdx];
    setFontSize(nextSize);
    try {
      localStorage.setItem(FONT_SIZE_KEY, nextSize);
    } catch {}
  };

  const handleToggleExpand = useCallback(() => {
    const prevTop = scrollBodyRef.current?.scrollTop ?? 0;
    setExpanded((prev) => !prev);
    requestAnimationFrame(() => {
      if (scrollBodyRef.current) {
        scrollBodyRef.current.scrollTop = prevTop;
      }
    });
  }, []);

  const currentEdition = useMemo(
    () =>
      data?.edition ??
      catalog.find((t) => t.id === selectedTafsir || t.slug === selectedTafsir) ?? {
        id: selectedTafsir,
        name: selectedTafsir,
        language: "english",
      },
    [data?.edition, catalog, selectedTafsir],
  );

  const isArabic = (data?.language ?? currentEdition.language) === "arabic";
  const englishEditions = catalog.filter((t) => t.language === "english");
  const arabicEditions = catalog.filter((t) => t.language === "arabic");

  const blocks = useMemo(() => {
    if (data?.blocks && data.blocks.length > 0) return data.blocks;
    if (data?.paragraphs && data.paragraphs.length > 0) {
      return data.paragraphs.map((p) => ({
        type: "paragraph" as const,
        text: p,
        inlines: [{ type: "text" as const, text: p }],
      }));
    }
    return [];
  }, [data]);

  const totalChars = data?.plainText?.length ?? blocks.reduce((acc, b) => acc + (b.type !== "divider" && b.type !== "list" ? b.text.length : 120), 0);
  const isLongEntry = blocks.length > 5 || totalChars > 1400;
  const visibleBlocks = isLongEntry && !expanded ? blocks.slice(0, 4) : blocks;

  const rangeLabel =
    data?.range && data.range.start !== data.range.end
      ? `${data.range.start}-${data.range.end}`
      : String(ayah);

  const handleCopyWithAttribution = async () => {
    if (!data) return;
    const bodyText =
      data.plainText ||
      data.paragraphs.join("\n\n");
    const attribution = `\n\n— ${currentEdition.name}, Surah ${surahName ? `${surahName} (${surah})` : surah}:${rangeLabel}, via Aayah Studio\nSource: ${currentEdition.sourceUrl ?? "https://qul.tarteel.ai"}`;
    try {
      await navigator.clipboard.writeText(`${bodyText}${attribution}`);
      setCopiedMode("text");
      setLiveStatus("Copied tafsir with attribution.");
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {}
  };

  const handleShareLink = async () => {
    try {
      const shareUrl = `${window.location.origin}/quran/${surah}?tafsir=${encodeURIComponent(selectedTafsir)}#ayah-${ayah}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedMode("link");
      setLiveStatus("Copied share link with edition selected.");
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {}
  };

  if (!isOpen) return null;

  const fontClass = isArabic
    ? fontSize === "sm"
      ? "font-amiri text-[19px] leading-[2.05]"
      : fontSize === "md"
        ? "font-amiri text-[22px] sm:text-[23px] leading-[2.1]"
        : fontSize === "lg"
          ? "font-amiri text-[24px] sm:text-[26px] leading-[2.15]"
          : "font-amiri text-[27px] sm:text-[29px] leading-[2.2]"
    : fontSize === "sm"
      ? "text-[15px] leading-[1.65]"
      : fontSize === "md"
        ? "text-[17px] sm:text-[17.5px] leading-[1.72]"
        : fontSize === "lg"
          ? "text-[18.5px] sm:text-[19.5px] leading-[1.75]"
          : "text-[20px] sm:text-[21px] leading-[1.8]";

  const fallbackEditions = catalog.filter((t) => t.id !== selectedTafsir).slice(0, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tafsir for Surah ${surah}, Ayah ${ayah}`}
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="tafsir-no-print fixed inset-0 bg-background/80 backdrop-blur-xs transition-opacity motion-reduce:transition-none"
      />

      {/* Drawer Container */}
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="tafsir-print-dialog relative z-50 flex h-full w-full flex-col bg-card border-border shadow-2xl outline-none md:max-w-2xl md:border-l max-md:max-h-[90vh] max-md:mt-auto max-md:rounded-t-2xl max-md:border-t"
      >
        <span className="sr-only" aria-live="polite">
          {liveStatus}
        </span>

        {/* Header */}
        <div className="tafsir-no-print flex items-center justify-between border-b border-border px-4 sm:px-5 py-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-semibold text-base sm:text-lg text-foreground truncate">
              Tafsir — {surahName ? `${surahName} ` : "Surah "}
              {surah}:{ayah}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateAyah(ayah - 1)}
              disabled={ayah <= 1}
              aria-label="Previous ayah tafsir"
              className="grid size-11 place-items-center rounded-md border border-border text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none touch-manipulation"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => onNavigateAyah(ayah + 1)}
              disabled={ayah >= totalVerses}
              aria-label="Next ayah tafsir"
              className="grid size-11 place-items-center rounded-md border border-border text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none touch-manipulation"
            >
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tafsir panel"
              className="grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground touch-manipulation"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Edition Selector, Info Popover Trigger & Font Controls */}
        <div className="tafsir-no-print relative border-b border-border bg-muted/30 px-4 sm:px-5 py-2.5 shrink-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <label
                htmlFor="tafsir-select"
                className="text-xs font-medium text-muted-foreground shrink-0 hidden sm:inline"
              >
                Edition:
              </label>
              <select
                id="tafsir-select"
                value={selectedTafsir}
                onChange={(e) => handleTafsirChange(e.target.value)}
                className="min-h-[44px] flex-1 min-w-[160px] max-w-xs rounded-md border border-border bg-card px-3 py-2 text-xs sm:text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring truncate"
              >
                {englishEditions.length > 0 && (
                  <optgroup label="English">
                    {englishEditions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {arabicEditions.length > 0 && (
                  <optgroup label="العربية (Arabic)">
                    {arabicEditions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nativeName ? `${t.nativeName} — ${t.name}` : t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {catalog.length === 0 && (
                  <option value={selectedTafsir}>{currentEdition.name}</option>
                )}
              </select>

              <button
                type="button"
                onClick={() => setInfoOpen((prev) => !prev)}
                aria-expanded={infoOpen}
                aria-label="About this tafsir edition"
                title="About this tafsir edition"
                className={`grid size-11 shrink-0 place-items-center rounded-md border transition-colors touch-manipulation ${
                  infoOpen
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                <Info size={16} />
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => stepFontSize(-1)}
                disabled={fontSize === "sm"}
                aria-label="Decrease text size"
                title="Decrease text size"
                className="grid size-11 place-items-center rounded-md border border-border bg-card text-foreground hover:bg-muted text-xs font-semibold disabled:opacity-30 transition-colors motion-reduce:transition-none touch-manipulation"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => stepFontSize(1)}
                disabled={fontSize === "xl"}
                aria-label="Increase text size"
                title="Increase text size"
                className="grid size-11 place-items-center rounded-md border border-border bg-card text-foreground hover:bg-muted text-xs font-semibold disabled:opacity-30 transition-colors motion-reduce:transition-none touch-manipulation"
              >
                A+
              </button>
            </div>
          </div>

          {/* DRAFT-FOR-SCHOLAR-REVIEW: "About This Tafsir" Compact Card under Edition Picker */}
          {currentEdition.author && (
            <div className="rounded-lg border border-border/70 bg-card/90 px-3 py-2 text-xs text-muted-foreground space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-semibold text-foreground">
                  {currentEdition.author}
                  {currentEdition.eraHijri ? ` (${currentEdition.eraHijri})` : ""}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium capitalize text-foreground/80">
                    {currentEdition.language}
                  </span>
                  {currentEdition.method && (
                    <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium capitalize">
                      {currentEdition.method}
                    </span>
                  )}
                </div>
              </div>
              {currentEdition.note && (
                <p className="leading-relaxed text-muted-foreground">{currentEdition.note}</p>
              )}
              {currentEdition.cautionNote && (
                <p className="rounded bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                  {currentEdition.cautionNote}
                </p>
              )}
            </div>
          )}

          {/* Small Info Popover (Full Provenance & Source Link) */}
          {infoOpen && (
            <div
              role="region"
              aria-label="Edition details and source"
              className="rounded-xl border border-border bg-popover p-4 text-xs shadow-lg space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm text-foreground">{currentEdition.name}</p>
                  {currentEdition.nativeName && currentEdition.nativeName !== currentEdition.name && (
                    <p dir="rtl" lang="ar" className="font-amiri text-base text-muted-foreground">
                      {currentEdition.nativeName}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setInfoOpen(false)}
                  aria-label="Close edition info"
                  className="grid size-9 place-items-center rounded text-muted-foreground hover:bg-muted"
                >
                  <X size={14} />
                </button>
              </div>
              <dl className="grid grid-cols-[90px_1fr] gap-y-1 text-muted-foreground">
                <dt className="font-medium text-foreground/80">Author:</dt>
                <dd>{currentEdition.author ?? "—"}</dd>
                <dt className="font-medium text-foreground/80">Era:</dt>
                <dd>{currentEdition.eraHijri ?? "—"}</dd>
                <dt className="font-medium text-foreground/80">Language:</dt>
                <dd className="capitalize">{currentEdition.language}</dd>
                <dt className="font-medium text-foreground/80">Method:</dt>
                <dd className="capitalize">{currentEdition.method ?? "—"}</dd>
              </dl>
              {currentEdition.sourceUrl && (
                <a
                  href={currentEdition.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-primary font-medium hover:underline"
                >
                  <span>Original source ({currentEdition.sourceName ?? "QUL"})</span>
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div
          ref={scrollBodyRef}
          className="tafsir-print-body flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-5"
        >
          {/* Ayah Uthmani Header */}
          <div className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-mono font-semibold text-foreground">
                {surahName ? `${surahName} ` : ""}
                {surah}:{ayah}
              </span>
              {data?.range && data.range.start !== data.range.end && (
                <span className="rounded-full bg-primary/10 text-primary px-2.5 py-0.5 font-medium">
                  Commentary on verses {data.range.start} to {data.range.end}
                </span>
              )}
            </div>
            {arabicText && (
              <p
                dir="rtl"
                lang="ar"
                className="font-quran text-xl sm:text-2xl text-right leading-[2] text-foreground"
              >
                {arabicText}
              </p>
            )}
          </div>

          {/* Tools Row (Copy with Attribution, Share Link, Print, Source Link) */}
          {data && !loading && !error && (
            <div className="tafsir-no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWithAttribution}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors touch-manipulation"
              >
                {copiedMode === "text" ? (
                  <>
                    <Check size={14} className="text-emerald-600" /> Copied attribution
                  </>
                ) : (
                  <>
                    <Copy size={14} /> Copy with source
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShareLink}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors touch-manipulation"
              >
                {copiedMode === "link" ? (
                  <>
                    <Check size={14} className="text-emerald-600" /> Link copied
                  </>
                ) : (
                  <>
                    <Share2 size={14} /> Share link
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors touch-manipulation"
              >
                <Printer size={14} /> Print
              </button>

              {currentEdition.sourceUrl && (
                <a
                  href={currentEdition.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors touch-manipulation"
                >
                  Source <ExternalLink size={13} />
                </a>
              )}
            </div>
          )}

          {/* Skeleton Loader */}
          {loading && (
            <div role="status" aria-label="Loading tafsir commentary" className="space-y-4 py-2">
              <div className="h-5 w-1/3 rounded bg-muted animate-pulse motion-reduce:animate-none" />
              <div className="space-y-2.5">
                <div className="h-4 w-full rounded bg-muted animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-11/12 rounded bg-muted animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-4/5 rounded bg-muted animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="space-y-2.5 pt-2">
                <div className="h-4 w-full rounded bg-muted animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-10/12 rounded bg-muted animate-pulse motion-reduce:animate-none" />
              </div>
            </div>
          )}

          {/* Graceful Error & Other Editions Fallback */}
          {error && !loading && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-center space-y-3">
              <AlertCircle className="mx-auto text-destructive size-6" />
              <p className="text-sm font-medium text-foreground">{error.message}</p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  <RefreshCw size={13} /> Retry
                </button>
                {fallbackEditions.map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => handleTafsirChange(alt.id)}
                    className="inline-flex min-h-[44px] items-center rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    Switch to {alt.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Grouped Range Pointer (when ayah belongs to a preceding multi-ayah commentary) */}
          {data && !loading && !error && data.isCoveredByOtherAyah && (
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <BookOpen className="size-4 text-primary shrink-0 mt-0.5" />
                <p className="text-sm text-foreground/90 leading-relaxed">
                  Commentary for Ayah {surah}:{ayah} is grouped with{" "}
                  <strong>
                    verses {data.range?.start ?? data.primaryAyah} to {data.range?.end ?? ayah}
                  </strong>
                  .
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.primaryAyah && (
                  <button
                    type="button"
                    onClick={() => onNavigateAyah(data.primaryAyah!)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                  >
                    Go to Ayah {surah}:{data.primaryAyah}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCoveredHere((prev) => !prev)}
                  className="inline-flex min-h-[44px] items-center rounded-md border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  {showCoveredHere ? "Hide commentary" : "Show commentary here"}
                </button>
              </div>
            </div>
          )}

          {/* Main Commentary Blocks (Rendered safely via React elements) */}
          {data &&
            !loading &&
            !error &&
            (!data.isCoveredByOtherAyah || showCoveredHere) && (
              <div className="space-y-4">
                <div className={isLongEntry && !expanded ? "relative" : undefined}>
                  <TafsirContent
                    blocks={visibleBlocks}
                    footnotes={isLongEntry && !expanded ? [] : (data.footnotes ?? [])}
                    isArabic={isArabic}
                    fontClass={fontClass}
                    surah={surah}
                    ayah={ayah}
                  />
                  {isLongEntry && !expanded && (
                    <div
                      aria-hidden="true"
                      className="tafsir-no-print pointer-events-none h-12 -mt-12 bg-gradient-to-t from-card to-transparent relative"
                    />
                  )}
                </div>

                {isLongEntry && (
                  <div className="tafsir-no-print flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={handleToggleExpand}
                      aria-expanded={expanded}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border bg-card px-5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors touch-manipulation"
                    >
                      {expanded ? "Collapse" : `Read more (${blocks.length} sections)`}
                    </button>
                  </div>
                )}
              </div>
            )}

          {/* DRAFT-FOR-SCHOLAR-REVIEW: Required Scholarly Disclaimer Footer */}
          <footer className="pt-4 border-t border-border/60 text-xs text-muted-foreground leading-relaxed">
            {data?.disclaimer ?? TAFSIR_DISCLAIMER}
          </footer>
        </div>
      </div>
    </div>
  );
}
