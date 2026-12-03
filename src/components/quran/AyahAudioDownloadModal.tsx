"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { zipSync } from "fflate";
import {
  AlertCircle,
  Clapperboard,
  Download,
  Files,
  Loader2,
  Music2,
  Waves,
  X,
} from "lucide-react";
import type { Chapter } from "@/lib/quran/server";
import {
  DEFAULT_RECITER,
  type Reciter,
  type SurahAudio,
} from "@/lib/quran/types";
import audioCoverage from "@/lib/quran/audio-coverage.json";
import { getOfflineSurahAudio } from "@/lib/offline/db";
import { buildEditorLink } from "@/lib/editor-link";
import {
  buildAudioFilename,
  buildSeamlessAudioFilename,
  buildSingleAyahAudioFilename,
  concatenateSeamlessSamples,
  createWavBlobBuilder,
  encodeWav,
  type AudioSamples,
} from "@/lib/audioExport";

const COMPLETE_RECITER_IDS = new Set(
  audioCoverage.filter((entry) => entry.complete).map((entry) => entry.reciterId),
);

export type AyahDownloadMode = "seamless" | "combined" | "separate";

interface AyahAudioDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapter: Chapter;
  selectedAyahs: number[];
  initialReciterId: number;
  reciters: Reciter[];
}

function formatAyahList(ayahs: number[]): string {
  if (ayahs.length === 0) return "";
  if (ayahs.length === 1) return `Ayah ${ayahs[0]}`;
  const isContiguous = ayahs.every((n, i) => i === 0 || n === ayahs[i - 1] + 1);
  if (isContiguous) return `Ayahs ${ayahs[0]}–${ayahs[ayahs.length - 1]}`;
  if (ayahs.length <= 5) return `Ayahs ${ayahs.join(", ")}`;
  return `${ayahs.length} ayahs (${ayahs[0]}…${ayahs[ayahs.length - 1]})`;
}

async function fetchSafeAudioBytes(url: string): Promise<ArrayBuffer> {
  let parsed: URL;
  try {
    parsed = new URL(url, window.location.href);
  } catch {
    throw new Error("The recitation audio URL is invalid.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "blob:") {
    throw new Error("Recitation audio must use HTTPS or local offline cache.");
  }
  const res = await fetch(parsed, {
    mode: parsed.protocol === "https:" ? "cors" : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Audio host returned HTTP ${res.status}.`);
  }
  return res.arrayBuffer();
}

function triggerDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
}

export function AyahAudioDownloadModal({
  isOpen,
  onClose,
  chapter,
  selectedAyahs,
  initialReciterId,
  reciters: propReciters,
}: AyahAudioDownloadModalProps) {
  const sortedAyahs = useMemo(
    () => Array.from(new Set(selectedAyahs)).filter((n) => n >= 1 && n <= chapter.versesCount).sort((a, b) => a - b),
    [selectedAyahs, chapter.versesCount],
  );

  const [fetchedReciters, setFetchedReciters] = useState<Reciter[]>([]);
  const [selectedReciterId, setSelectedReciterId] = useState<number>(
    COMPLETE_RECITER_IDS.has(initialReciterId) ? initialReciterId : DEFAULT_RECITER,
  );
  const [mode, setMode] = useState<AyahDownloadMode>(
    sortedAyahs.length > 1 ? "seamless" : "separate",
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setProgress(null);
    setSelectedReciterId(
      COMPLETE_RECITER_IDS.has(initialReciterId) ? initialReciterId : DEFAULT_RECITER,
    );
    setMode(sortedAyahs.length > 1 ? "seamless" : "separate");
  }, [isOpen, initialReciterId, sortedAyahs.length]);

  useEffect(() => {
    if (!isOpen || propReciters.length > 0 || fetchedReciters.length > 0) return;
    let active = true;
    fetch("/api/quran/reciters")
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data?.reciters)) {
          setFetchedReciters(
            data.reciters.filter((r: Reciter) => COMPLETE_RECITER_IDS.has(r.id)),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, propReciters.length, fetchedReciters.length]);

  const reciters = propReciters.length > 0 ? propReciters : fetchedReciters;
  const activeReciter = reciters.find((r) => r.id === selectedReciterId);
  const reciterLabel = activeReciter?.name || "Mishary Rashid Alafasy";

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen || sortedAyahs.length === 0) return null;

  const editorHref = buildEditorLink({
    surah: chapter.id,
    ayahs: sortedAyahs,
    reciter: selectedReciterId,
    audioMode: "ayah",
  });

  const handleDownload = async () => {
    if (busy || sortedAyahs.length === 0) return;
    setBusy(true);
    setError(null);
    setProgress("Loading reciter audio links…");

    try {
      let audioData: SurahAudio | null = null;
      try {
        const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
        const offline = await getOfflineSurahAudio(chapter.id, selectedReciterId, {
          allowAnyReciterFallback: isOffline,
        });
        if (offline && offline.files.length > 0) {
          audioData = {
            surah: chapter.id,
            reciterId: selectedReciterId,
            audioUrl: offline.fullAudioUrl || "",
            files: offline.files,
          };
        }
      } catch {}

      if (!audioData) {
        const res = await fetch(
          `/api/quran/audio?surah=${chapter.id}&reciter=${selectedReciterId}`,
        );
        if (!res.ok) {
          throw new Error("Could not load audio catalog for this reciter.");
        }
        audioData = (await res.json()) as SurahAudio;
      }

      const byKey = new Map(audioData.files.map((f) => [f.verseKey, f]));
      const items = sortedAyahs.map((n) => {
        const key = `${chapter.id}:${n}`;
        const file = byKey.get(key);
        if (!file) {
          throw new Error(`Audio is missing for ${chapter.nameSimple} ${key} with this reciter.`);
        }
        return { n, key, file };
      });

      if (mode === "separate") {
        if (items.length === 1) {
          setProgress(`Downloading ${chapter.nameSimple} ${items[0].key}…`);
          const bytes = await fetchSafeAudioBytes(items[0].file.audioUrl);
          const name = buildSingleAyahAudioFilename(
            chapter.nameSimple,
            items[0].n,
            reciterLabel,
            "mp3",
          );
          triggerDownload(name, new Blob([bytes], { type: "audio/mpeg" }));
          onClose();
          return;
        }

        const entries: Record<string, Uint8Array> = {};
        for (const [i, item] of items.entries()) {
          setProgress(`Downloading ayah ${i + 1} of ${items.length}…`);
          const bytes = await fetchSafeAudioBytes(item.file.audioUrl);
          const entryName = buildSingleAyahAudioFilename(
            chapter.nameSimple,
            item.n,
            reciterLabel,
            "mp3",
          );
          entries[entryName] = new Uint8Array(bytes);
        }
        setProgress("Packaging separate files into ZIP…");
        const zip = zipSync(entries, { level: 0 });
        const zipName = buildAudioFilename(
          chapter.nameSimple,
          sortedAyahs[0],
          sortedAyahs[sortedAyahs.length - 1],
          reciterLabel,
        ).replace(/\.wav$/, "-separate-ayahs.zip");
        triggerDownload(zipName, new Blob([zip as BlobPart], { type: "application/zip" }));
        onClose();
        return;
      }

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const context = new AudioCtx();
      try {
        if (mode === "seamless") {
          const decodedChunks: AudioSamples[] = [];
          for (const [i, item] of items.entries()) {
            setProgress(`Downloading & decoding ayah ${i + 1} of ${items.length}…`);
            const bytes = await fetchSafeAudioBytes(item.file.audioUrl);
            const buf = await context.decodeAudioData(bytes);
            decodedChunks.push({
              sampleRate: buf.sampleRate,
              channels: Array.from(
                { length: Math.min(buf.numberOfChannels, 2) },
                (_, ch) => buf.getChannelData(ch).slice(),
              ),
            });
          }
          setProgress("Joining ayahs continuously without breaks…");
          const seamless = concatenateSeamlessSamples(decodedChunks);
          const wavBytes = encodeWav(seamless);
          const filename = buildSeamlessAudioFilename(
            chapter.nameSimple,
            sortedAyahs,
            reciterLabel,
          );
          triggerDownload(filename, new Blob([wavBytes], { type: "audio/wav" }));
          onClose();
          return;
        }

        // Combined all-together WAV (full ayah clips end-to-end)
        const wav = createWavBlobBuilder(0);
        for (const [i, item] of items.entries()) {
          setProgress(`Preparing ayah ${i + 1} of ${items.length}…`);
          const bytes = await fetchSafeAudioBytes(item.file.audioUrl);
          const buf = await context.decodeAudioData(bytes);
          await wav.append({
            sampleRate: buf.sampleRate,
            channels: Array.from(
              { length: Math.min(buf.numberOfChannels, 2) },
              (_, ch) => buf.getChannelData(ch),
            ),
          });
        }
        setProgress("Encoding combined WAV…");
        const wavBlob = await wav.finish();
        if (!wavBlob) throw new Error("Failed to assemble audio file.");
        const filename =
          items.length === 1
            ? buildSingleAyahAudioFilename(chapter.nameSimple, items[0].n, reciterLabel, "wav")
            : buildAudioFilename(
                chapter.nameSimple,
                sortedAyahs[0],
                sortedAyahs[sortedAyahs.length - 1],
                reciterLabel,
              );
        triggerDownload(filename, wavBlob);
        onClose();
      } finally {
        await context.close().catch(() => {});
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not download the selected recitation audio.",
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ayah-audio-download-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card text-foreground shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 id="ayah-audio-download-title" className="text-base font-bold">
              Download Recitation Audio
            </h2>
            <p className="text-xs text-muted-foreground">
              {chapter.nameSimple} ({chapter.id}) · {formatAyahList(sortedAyahs)}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close download modal"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Reciter selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="download-reciter-select"
              className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Reciter
            </label>
            <select
              id="download-reciter-select"
              value={selectedReciterId}
              disabled={busy}
              onChange={(e) => setSelectedReciterId(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-primary"
            >
              {reciters.length > 0 ? (
                reciters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.style ? ` (${r.style})` : ""}
                  </option>
                ))
              ) : (
                <option value={selectedReciterId}>{reciterLabel}</option>
              )}
            </select>
          </div>

          {/* Download format mode */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Download Format
            </span>

            {sortedAyahs.length > 1 && (
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  mode === "seamless"
                    ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <input
                  type="radio"
                  name="ayah-download-mode"
                  checked={mode === "seamless"}
                  disabled={busy}
                  onChange={() => setMode("seamless")}
                  className="mt-1 size-4 accent-primary"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <Waves size={14} className="text-primary shrink-0" />
                    <span>Together — Seamless flow (no breaks)</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Trims silent pauses between ayahs and blends them smoothly into one unbroken WAV file.
                  </p>
                </div>
              </label>
            )}

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                mode === "combined"
                  ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                  : "border-border hover:bg-muted/40"
              }`}
            >
              <input
                type="radio"
                name="ayah-download-mode"
                checked={mode === "combined"}
                disabled={busy}
                onChange={() => setMode("combined")}
                className="mt-1 size-4 accent-primary"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Music2 size={14} className="text-primary shrink-0" />
                  <span>
                    {sortedAyahs.length > 1
                      ? "Together — Full timing (caption-synced WAV)"
                      : "Single WAV file (for video editors)"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {sortedAyahs.length > 1
                    ? "Joins all selected ayahs with original pauses intact so timestamps match exported captions."
                    : "Uncompressed WAV file ready to drop on any video editor timeline."}
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                mode === "separate"
                  ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                  : "border-border hover:bg-muted/40"
              }`}
            >
              <input
                type="radio"
                name="ayah-download-mode"
                checked={mode === "separate"}
                disabled={busy}
                onChange={() => setMode("separate")}
                className="mt-1 size-4 accent-primary"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Files size={14} className="text-primary shrink-0" />
                  <span>
                    {sortedAyahs.length > 1
                      ? `Separate files (${sortedAyahs.length} MP3s in ZIP)`
                      : "Original MP3 file"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {sortedAyahs.length > 1
                    ? "Downloads each ayah as its own separate MP3 clip packaged in a single ZIP."
                    : "Lightweight native MP3 recording for this single ayah."}
                </p>
              </div>
            </label>
          </div>

          {progress && (
            <p
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground"
            >
              <Loader2 size={14} className="animate-spin text-primary shrink-0" />
              <span>{progress}</span>
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-5 py-3.5">
          <Link
            href={editorHref}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
          >
            <Clapperboard size={14} className="text-primary" />
            <span>Open in Caption Editor</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-90 disabled:opacity-50"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>{busy ? "Preparing…" : "Download audio"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
