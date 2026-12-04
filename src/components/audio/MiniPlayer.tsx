"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  Repeat,
  Repeat1,
} from "lucide-react";
import { useGlobalAudio } from "./GlobalAudioProvider";
import { useOptionalAdhkarAudio } from "@/lib/adhkar/audio-context";
import { formatTime } from "@/lib/listen/player";
import BadgeLoader from "@/components/BadgeLoader";

export function MiniPlayer() {
  const pathname = usePathname();
  const [closed, setClosed] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const adhkarAudio = useOptionalAdhkarAudio();

  const {
    surah,
    reciterId,
    isPlaying,
    hasEverPlayed,
    currentTime,
    duration,
    loading,
    error,
    currentChapter,
    currentReciter,
    isMuted,
    togglePlay,
    nextSurah,
    prevSurah,
    seek,
    toggleMute,
    retry,
    stop,
    speed,
    cycleSpeed,
    repeatMode,
    cycleRepeat,
  } = useGlobalAudio();

  useEffect(() => {
    if (isPlaying) setClosed(false);
  }, [isPlaying]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // Hide on /listen, /quran, and /editors pages to avoid overlapping bottom player controls
  if (
    pathname === "/listen" ||
    pathname?.startsWith("/listen/") ||
    pathname === "/quran" ||
    pathname?.startsWith("/quran/") ||
    pathname === "/editors" ||
    pathname?.startsWith("/editors/")
  ) {
    return null;
  }

  // Hide if never played, or closed, or no audio active, or Adhkar player is active
  if (closed || adhkarAudio?.isPlaying || (!hasEverPlayed && currentTime === 0 && !isPlaying)) {
    return null;
  }

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    stop();
    setClosed(true);
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <aside
      role="region"
      aria-label="Persistent Quran audio player"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 backdrop-blur-md shadow-2xl transition-transform animate-in slide-in-from-bottom duration-300 pb-[env(safe-area-inset-bottom)]"
    >
      {/* Interactive Progress Bar */}
      <div className="relative w-full h-1.5 bg-muted/70 group cursor-pointer">
        <div
          className="h-full bg-primary transition-all duration-150"
          style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
        />
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={currentTime}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Seek track"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>

      <div className="mx-auto max-w-6xl px-3 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Track Info (Click navigates to /listen) */}
        {(() => {
          const listenHref = `/listen?surah=${surah}&reciter=${reciterId}`;
          const infoClass =
            "flex items-center gap-3 min-w-0 flex-1 hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-ring rounded-md py-0.5";
          const infoBody = (
            <>
              {loading ? (
                <div className="shrink-0 size-9 grid place-items-center rounded-lg bg-muted">
                  <BadgeLoader size="inline" className="scale-60" />
                </div>
              ) : (
                <div className="shrink-0 size-9 rounded-lg border border-primary/20 bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                  {surah}
                </div>
              )}

              <div className="flex flex-col min-w-0 truncate" aria-live="polite">
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                    {currentChapter ? `${currentChapter.id}. ${currentChapter.nameSimple}` : `Surah ${surah}`}
                  </span>
                  {currentChapter?.nameArabic && (
                    <span className="text-xs font-quran text-foreground/80 hidden sm:inline shrink-0">
                      {currentChapter.nameArabic}
                    </span>
                  )}
                </div>
                {error ? (
                  <div className="flex items-center gap-2 text-[11px] text-destructive truncate">
                    <span className="truncate">{error}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        retry();
                      }}
                      className="shrink-0 underline font-semibold hover:opacity-80 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground truncate">
                    <span className="truncate">{currentReciter?.name || "Reciter"}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>
                  </div>
                )}
              </div>
            </>
          );

          return isOnline ? (
            <Link href={listenHref} className={infoClass} title="Open full audio player on /listen">
              {infoBody}
            </Link>
          ) : (
            <a href={listenHref} className={infoClass} title="Open full audio player on /listen">
              {infoBody}
            </a>
          );
        })()}

        {/* Center/Right: Playback Controls */}
        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={prevSurah}
            aria-label="Previous surah"
            title="Previous surah"
            className="grid size-9 place-items-center rounded-full text-foreground/80 hover:text-foreground hover:bg-muted transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-ring"
          >
            <SkipBack size={17} />
          </button>

          <button
            type="button"
            onClick={() => seek(Math.max(0, currentTime - 10))}
            aria-label="Rewind 10 seconds"
            title="Rewind 10s"
            className="grid size-9 place-items-center rounded-full text-foreground/80 hover:text-foreground hover:bg-muted transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RotateCcw size={16} />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause audio" : "Play audio"}
            title={isPlaying ? "Pause" : "Play"}
            className="grid size-10 sm:size-11 place-items-center rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-sm touch-manipulation focus-visible:outline-2 focus-visible:outline-ring"
          >
            {isPlaying ? <Pause size={19} /> : <Play size={19} className="ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => seek(Math.min(duration || currentTime + 10, currentTime + 10))}
            aria-label="Forward 10 seconds"
            title="Forward 10s"
            className="grid size-9 place-items-center rounded-full text-foreground/80 hover:text-foreground hover:bg-muted transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RotateCw size={16} />
          </button>

          <button
            type="button"
            onClick={nextSurah}
            aria-label="Next surah"
            title="Next surah"
            className="hidden sm:grid size-9 place-items-center rounded-full text-foreground/80 hover:text-foreground hover:bg-muted transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-ring"
          >
            <SkipForward size={17} />
          </button>

          {/* Repeat mode */}
          <button
            type="button"
            onClick={cycleRepeat}
            aria-label={`Repeat mode: ${repeatMode}`}
            title={`Repeat: ${repeatMode}`}
            className={`relative grid size-9 place-items-center rounded-full transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-ring ${
              repeatMode !== "off" ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            {repeatMode === "surah" ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </button>

          {/* Playback speed */}
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={`Playback speed ${speed}x`}
            title={`Speed: ${speed}x`}
            className="hidden sm:inline-flex h-8 min-w-10 items-center justify-center rounded-full border border-border px-2 text-[11px] font-mono font-semibold text-foreground hover:bg-muted transition-colors touch-manipulation"
          >
            {speed}x
          </button>

          {/* Mute button (hidden on very narrow screens) */}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            title={isMuted ? "Unmute" : "Mute"}
            className="hidden md:grid size-9 place-items-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors touch-manipulation"
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          {/* Close mini player */}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Stop audio and close player"
            title="Close player"
            className="grid size-9 place-items-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors ml-1 touch-manipulation focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
