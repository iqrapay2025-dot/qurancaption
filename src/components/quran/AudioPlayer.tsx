"use client";

import { useEffect, useRef, useState, useImperativeHandle, forwardRef, useCallback, useMemo } from "react";
import { Play, Pause, SkipBack, SkipForward, AlertCircle, Loader2, Search, ChevronDown, Check, X, Volume2, VolumeX } from "lucide-react";
import type { Chapter } from "@/lib/quran/server";
import { DEFAULT_RECITER, type AyahFile, type SurahAudio, type Reciter } from "@/lib/quran/types";
import { findStartIndex, nextFile, prevFile, shouldAdvanceAyah, type PlaybackScope } from "@/lib/quran/player";
import { formatTime } from "@/lib/listen/player";
import audioCoverage from "@/lib/quran/audio-coverage.json";
import { registerAudioPlayback, notifyAudioPlaybackStarted } from "@/lib/audio/single-audio";
import { getOfflineSurahAudio } from "@/lib/offline/db";
import {
  isPrematureTrackEnd,
  pickResumeTime,
  shouldIgnoreZeroTimeUpdate,
  loadReaderAudioProgress,
  saveReaderAudioProgress,
  getStallWatchdogDelayMs,
  canReloadMediaElement,
} from "@/lib/audio/recovery";
import { resolveMediaArtwork } from "@/lib/audio/media-session";

const COMPLETE_RECITER_IDS = new Set(
  audioCoverage.filter((entry) => entry.complete).map((entry) => entry.reciterId)
);

export type AudioPlayerHandle = {
  playAyah: (ayah: number, scope?: PlaybackScope) => void;
  playFromAyah: (ayah: number) => void;
  playEntireSurah: (startAyah?: number) => void;
  stop: () => void;
  getAudioFiles: () => AyahFile[];
  getReciters: () => Reciter[];
  getReciterId: () => number;
  getPlaybackScope: () => PlaybackScope;
  setPlaybackScope: (scope: PlaybackScope) => void;
  isPlaying: () => boolean;
};

type Props = {
  chapter: Chapter;
  onActiveAyahChange: (ayah: number | null) => void;
  onReciterChange?: (reciterId: number, reciterName: string) => void;
};

export const AudioPlayer = forwardRef<AudioPlayerHandle, Props>(function AudioPlayer(
  { chapter, onActiveAyahChange, onReciterChange },
  ref
) {
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [reciterId, setReciterId] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_RECITER;
    try {
      const saved = localStorage.getItem("qcs-quran-reciter");
      if (saved) {
        const parsed = Number(saved);
        if (Number.isInteger(parsed) && parsed > 0 && COMPLETE_RECITER_IDS.has(parsed)) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_RECITER;
  });

  const [currentAyah, setCurrentAyah] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(() => {
    if (typeof window === "undefined") return 1;
    try {
      const raw = localStorage.getItem("qcs-quran-volume");
      if (raw !== null && raw.trim() !== "") {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          return parsed;
        }
      }
    } catch {}
    return 1;
  });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackScope, setPlaybackScope] = useState<PlaybackScope>("single");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reciterMenuOpen, setReciterMenuOpen] = useState(false);
  const [reciterSearch, setReciterSearch] = useState("");
  const reciterDropdownRef = useRef<HTMLDivElement | null>(null);
  const reciterSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Close reciter menu on click outside
  useEffect(() => {
    if (!reciterMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        reciterDropdownRef.current &&
        !reciterDropdownRef.current.contains(e.target as Node)
      ) {
        setReciterMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [reciterMenuOpen]);

  const filteredReciters = useMemo(() => {
    if (!reciterSearch.trim()) return reciters;
    const q = reciterSearch.toLowerCase().trim();
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/ss/g, "s")
        .replace(/y/g, "i")
        .replace(/['-]/g, "")
        .replace(/\s+/g, " ");
    const nq = normalize(q);

    return reciters.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        normalize(r.name).includes(nq) ||
        (r.nameArabic && r.nameArabic.includes(q)) ||
        (r.style && (r.style.toLowerCase().includes(q) || normalize(r.style).includes(nq)))
    );
  }, [reciters, reciterSearch]);

  const currentReciter = useMemo(
    () => reciters.find((r) => r.id === reciterId) || null,
    [reciters, reciterId]
  );

  useEffect(() => {
    onReciterChange?.(reciterId, currentReciter?.name || "Mishary Rashid Alafasy");
  }, [reciterId, currentReciter?.name, onReciterChange]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioDataRef = useRef<SurahAudio | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;

  const playbackScopeRef = useRef<PlaybackScope>("single");
  playbackScopeRef.current = playbackScope;

  const currentAyahRef = useRef<number>(1);
  currentAyahRef.current = currentAyah;

  const currentSurahRef = useRef<number>(chapter.id);
  currentSurahRef.current = chapter.id;

  const currentReciterRef = useRef<number>(reciterId);
  currentReciterRef.current = reciterId;

  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;

  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;

  const lastTimeUiUpdateRef = useRef<number>(0);

  const loadedVerseKeyRef = useRef<string | null>(null);
  const savedTimeRef = useRef<number>(0);
  const pendingSeekRef = useRef<number | null>(null);
  const needsReloadRef = useRef<boolean>(false);
  const interruptedByNetworkRef = useRef<boolean>(false);
  const lastSavedAtRef = useRef<number>(0);
  const knownDurationRef = useRef<number>(0);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRetryCountRef = useRef<number>(0);
  const fetchSeqRef = useRef<number>(0);
  const wasPlayingBeforeHiddenRef = useRef<boolean>(false);
  const userPausedRef = useRef<boolean>(false);

  const clearStallWatchdog = useCallback(() => {
    if (stallTimerRef.current) {
      clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const persistReaderProgress = useCallback(
    (ayahNum: number, timeVal: number) => {
      saveReaderAudioProgress(chapter.id, ayahNum, timeVal, playbackScopeRef.current);
    },
    [chapter.id]
  );

  // Restore saved ayah + position for this surah (so users can resume after disconnect or reload)
  useEffect(() => {
    const saved = loadReaderAudioProgress(chapter.id, chapter.versesCount);
    loadedVerseKeyRef.current = null;
    needsReloadRef.current = false;
    interruptedByNetworkRef.current = false;
    if (saved) {
      setCurrentAyah(saved.ayah);
      currentAyahRef.current = saved.ayah;
      setPlaybackScope(saved.scope);
      playbackScopeRef.current = saved.scope;
      savedTimeRef.current = saved.time;
      pendingSeekRef.current = saved.time > 0 ? saved.time : null;
    } else {
      setCurrentAyah(1);
      currentAyahRef.current = 1;
      savedTimeRef.current = 0;
      pendingSeekRef.current = null;
    }
  }, [chapter.id, chapter.versesCount]);

  // Scroll ayah into view helper
  const scrollToAyah = useCallback((ayahNum: number) => {
    if (typeof window === "undefined") return;
    const el = document.getElementById(`ayah-${ayahNum}`);
    if (!el) return;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "center",
    });
  }, []);

  // Preload next audio file helper
  const preloadNext = useCallback((files: AyahFile[], verseKey: string) => {
    const next = nextFile(files, verseKey);
    if (next?.audioUrl) {
      const img = new Audio();
      img.preload = "auto";
      img.src = next.audioUrl;
    }
  }, []);

  // Fetch reciters catalog on mount
  useEffect(() => {
    let active = true;
    fetch("/api/quran/reciters")
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data?.reciters)) {
          const available = data.reciters.filter((r: Reciter) => COMPLETE_RECITER_IDS.has(r.id));
          setReciters(available);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Clean up audio element on unmount
  useEffect(() => {
    return () => {
      clearStallWatchdog();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
      }
      onActiveAyahChange(null);
    };
  }, [clearStallWatchdog, onActiveAyahChange]);

  // Single-audio coordination
  useEffect(() => {
    const unregister = registerAudioPlayback("reader", () => {
      userPausedRef.current = true;
      wasPlayingBeforeHiddenRef.current = false;
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
        onActiveAyahChange(null);
      }
    });
    return unregister;
  }, [onActiveAyahChange]);

  const handlePlayEvent = useCallback(() => {
    notifyAudioPlaybackStarted("reader");
  }, []);

  // Sync volume & mute state to the audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
    audio.muted = isMuted || volume === 0;
  }, [volume, isMuted]);

  const handleVolumeChange = useCallback((newVol: number) => {
    const clamped = Math.max(0, Math.min(1, newVol));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    setIsMuted(clamped === 0);
    isMutedRef.current = clamped === 0;
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
    try {
      localStorage.setItem("qcs-quran-volume", String(clamped));
    } catch {}
  }, []);

  const toggleMute = useCallback(() => {
    if (isMutedRef.current || volumeRef.current === 0) {
      const targetVol = volumeRef.current > 0 ? volumeRef.current : 1;
      setIsMuted(false);
      isMutedRef.current = false;
      if (volumeRef.current === 0) {
        setVolumeState(targetVol);
        volumeRef.current = targetVol;
        try {
          localStorage.setItem("qcs-quran-volume", String(targetVol));
        } catch {}
      }
      if (audioRef.current) {
        audioRef.current.muted = false;
        audioRef.current.volume = targetVol;
      }
    } else {
      setIsMuted(true);
      isMutedRef.current = true;
      if (audioRef.current) {
        audioRef.current.muted = true;
      }
    }
  }, []);

  const handleSeek = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) return;
      const audio = audioRef.current;
      const maxDur =
        audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : knownDurationRef.current;
      const clamped = maxDur > 0 ? Math.max(0, Math.min(seconds, maxDur)) : Math.max(0, seconds);
      savedTimeRef.current = clamped;
      setCurrentTime(clamped);
      if (audio && audio.readyState >= 1) {
        pendingSeekRef.current = null;
        try {
          audio.currentTime = clamped;
        } catch {}
      } else {
        pendingSeekRef.current = clamped;
      }
      persistReaderProgress(currentAyahRef.current, clamped);
    },
    [persistReaderProgress]
  );

  // Fetch audio for given surah and reciter
  const fetchAudioData = useCallback(async (surah: number, reciter: number, opts?: { silent?: boolean }): Promise<SurahAudio | null> => {
    const seq = ++fetchSeqRef.current;
    if (!opts?.silent) {
      setIsLoading(true);
      setErrorMsg(null);
    }
    try {
      // 1. Check offline storage first
      try {
        const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
        const offline = await getOfflineSurahAudio(surah, reciter, {
          allowAnyReciterFallback: isOffline,
        });
        if (seq !== fetchSeqRef.current || surah !== currentSurahRef.current || reciter !== currentReciterRef.current) {
          return null;
        }
        if (offline && offline.files.length > 0) {
          const offlineData: SurahAudio = {
            surah,
            reciterId: reciter,
            audioUrl: offline.fullAudioUrl || "",
            files: offline.files,
          };
          audioDataRef.current = offlineData;
          return offlineData;
        }
      } catch {}

      if (seq !== fetchSeqRef.current || surah !== currentSurahRef.current || reciter !== currentReciterRef.current) {
        return null;
      }

      // 2. Fall back to online API
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (!opts?.silent) {
          setErrorMsg("Verse audio for this Surah is not downloaded offline yet. Tap Download offline while connected.");
          setIsPlaying(false);
          onActiveAyahChange(null);
        }
        return null;
      }

      const res = await fetch(`/api/quran/audio?surah=${surah}&reciter=${reciter}`);
      if (!res.ok) {
        throw new Error("Failed to load audio");
      }
      const data: SurahAudio = await res.json();
      // Ignore if state changed while fetching
      if (seq !== fetchSeqRef.current || data.surah !== currentSurahRef.current || data.reciterId !== currentReciterRef.current) {
        return null;
      }
      audioDataRef.current = data;
      return data;
    } catch {
      if (seq !== fetchSeqRef.current) return null;
      if (!opts?.silent) {
        setErrorMsg("Failed to load recitation audio");
        setIsPlaying(false);
        onActiveAyahChange(null);
      }
      return null;
    } finally {
      if (seq === fetchSeqRef.current && !opts?.silent) {
        setIsLoading(false);
      }
    }
  }, [onActiveAyahChange]);

  // Prefetch surah audio manifest on mount/surah/reciter change so first Play click
  // runs synchronously inside the user gesture (prevents mobile autoplay blocks).
  useEffect(() => {
    const existing = audioDataRef.current;
    if (existing && existing.surah === chapter.id && existing.reciterId === reciterId) {
      return;
    }
    void fetchAudioData(chapter.id, reciterId, { silent: true });
  }, [chapter.id, reciterId, fetchAudioData]);

  // Play a specific ayah
  const playAyah = useCallback(
    async (ayahNum: number, startPlaying: boolean = true, scope?: PlaybackScope) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (startPlaying) {
        userPausedRef.current = false;
      }
      if (scope) {
        setPlaybackScope(scope);
        playbackScopeRef.current = scope;
      }

      let data = audioDataRef.current;
      const targetReciter = currentReciterRef.current;
      if (!data || data.surah !== chapter.id || data.reciterId !== targetReciter) {
        data = await fetchAudioData(chapter.id, targetReciter);
      }
      if (!data || data.reciterId !== currentReciterRef.current) return;

      const verseKey = `${chapter.id}:${ayahNum}`;
      const fileIdx = findStartIndex(data.files, verseKey);
      if (fileIdx === null) {
        setErrorMsg(`Audio for ayah ${verseKey} not found`);
        setIsPlaying(false);
        onActiveAyahChange(null);
        return;
      }

      const file = data.files[fileIdx];
      const isSameAyah =
        loadedVerseKeyRef.current === verseKey ||
        (loadedVerseKeyRef.current === null &&
          ayahNum === currentAyahRef.current &&
          savedTimeRef.current > 0);
      if (!isSameAyah) {
        savedTimeRef.current = 0;
        pendingSeekRef.current = null;
        needsReloadRef.current = false;
        knownDurationRef.current = 0;
        autoRetryCountRef.current = 0;
        setCurrentTime(0);
        setDuration(0);
      }
      clearStallWatchdog();

      const resumePos = isSameAyah
        ? pickResumeTime(audio.currentTime, savedTimeRef.current, pendingSeekRef.current)
        : 0;

      setCurrentAyah(ayahNum);
      currentAyahRef.current = ayahNum;
      setErrorMsg(null);
      interruptedByNetworkRef.current = false;

      let targetHref = file.audioUrl;
      try {
        targetHref = new URL(file.audioUrl, window.location.href).href;
      } catch {}

      const isSourceChange = audio.src !== targetHref;
      const isErrorReload =
        needsReloadRef.current ||
        Boolean(audio.error) ||
        audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE;

      if (isSourceChange || isErrorReload) {
        if (isSourceChange) {
          audio.src = file.audioUrl;
        }
        needsReloadRef.current = false;
        loadedVerseKeyRef.current = verseKey;
        // Avoid tearing down the active OS background session with explicit
        // audio.load() during normal ayah transitions unless error/seek requires it.
        if (isErrorReload || resumePos > 0) {
          try {
            audio.load();
          } catch {}
        }
        if (resumePos > 0) {
          pendingSeekRef.current = resumePos;
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 3000);
            const onReady = () => {
              clearTimeout(timer);
              audio.removeEventListener("loadedmetadata", onReady);
              audio.removeEventListener("canplay", onReady);
              const clamped =
                Number.isFinite(audio.duration) && audio.duration > 0
                  ? Math.min(resumePos, Math.max(0, audio.duration - 0.25))
                  : resumePos;
              try {
                audio.currentTime = clamped;
                savedTimeRef.current = clamped;
                pendingSeekRef.current = null;
              } catch {}
              resolve();
            };
            audio.addEventListener("loadedmetadata", onReady, { once: true });
            audio.addEventListener("canplay", onReady, { once: true });
          });
        }
      } else {
        loadedVerseKeyRef.current = verseKey;
        if (resumePos > 0.5 && audio.currentTime < 0.5 && audio.readyState >= 1) {
          const clamped =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? Math.min(resumePos, Math.max(0, audio.duration - 0.25))
              : resumePos;
          try {
            audio.currentTime = clamped;
            pendingSeekRef.current = null;
          } catch {}
        }
      }

      if (startPlaying) {
        try {
          audio.volume = isMutedRef.current ? 0 : volumeRef.current;
          audio.muted = isMutedRef.current || volumeRef.current === 0;
          notifyAudioPlaybackStarted("reader");
          await audio.play();
          setIsPlaying(true);
          onActiveAyahChange(ayahNum);
          scrollToAyah(ayahNum);
          preloadNext(data.files, verseKey);
        } catch (err: any) {
          if (err?.name === "AbortError") return;
          const preservedPos = pickResumeTime(
            audio.currentTime,
            Math.max(savedTimeRef.current, resumePos),
            pendingSeekRef.current
          );
          savedTimeRef.current = preservedPos;
          pendingSeekRef.current = preservedPos > 0 ? preservedPos : null;
          persistReaderProgress(ayahNum, preservedPos);

          if (typeof navigator !== "undefined" && !navigator.onLine) {
            needsReloadRef.current = true;
            interruptedByNetworkRef.current = true;
            setErrorMsg(`Connection lost — will resume from Ayah ${ayahNum} when back online`);
            setIsPlaying(false);
            return;
          }

          // Auto-recovery attempt: reload stream and restore position once metadata/canplay arrives
          try {
            needsReloadRef.current = false;
            audio.load();
            if (preservedPos > 0) {
              await new Promise<void>((resolve) => {
                const timer = setTimeout(resolve, 3000);
                const onMeta = () => {
                  clearTimeout(timer);
                  audio.removeEventListener("loadedmetadata", onMeta);
                  audio.removeEventListener("canplay", onMeta);
                  const clamped =
                    Number.isFinite(audio.duration) && audio.duration > 0
                      ? Math.min(preservedPos, Math.max(0, audio.duration - 0.25))
                      : preservedPos;
                  try {
                    audio.currentTime = clamped;
                    pendingSeekRef.current = null;
                  } catch {}
                  resolve();
                };
                audio.addEventListener("loadedmetadata", onMeta, { once: true });
                audio.addEventListener("canplay", onMeta, { once: true });
              });
            }
            await audio.play();
            setIsPlaying(true);
            onActiveAyahChange(ayahNum);
            scrollToAyah(ayahNum);
            preloadNext(data.files, verseKey);
          } catch {
            needsReloadRef.current = true;
            setErrorMsg("Playback failed. Tap play to resume from where you stopped.");
            setIsPlaying(false);
            onActiveAyahChange(null);
          }
        }
      }
    },
    [chapter.id, reciterId, fetchAudioData, onActiveAyahChange, persistReaderProgress, scrollToAyah, preloadNext]
  );

  // Expose imperative handle for single ayah play, entire surah play, and practice mode
  useImperativeHandle(
    ref,
    () => ({
      playAyah: (ayah: number, scope: PlaybackScope = "single") => {
        if (currentAyahRef.current === ayah && isPlayingRef.current) {
          if (audioRef.current) {
            userPausedRef.current = true;
            wasPlayingBeforeHiddenRef.current = false;
            audioRef.current.pause();
            setIsPlaying(false);
            onActiveAyahChange(null);
          }
        } else {
          playAyah(ayah, true, scope);
        }
      },
      playFromAyah: (ayah: number) => {
        playAyah(ayah, true, "single");
      },
      playEntireSurah: (startAyah?: number) => {
        playAyah(startAyah ?? currentAyahRef.current, true, "continuous");
      },
      stop: () => {
        if (audioRef.current) {
          userPausedRef.current = true;
          wasPlayingBeforeHiddenRef.current = false;
          const pos = pickResumeTime(
            audioRef.current.currentTime,
            savedTimeRef.current,
            pendingSeekRef.current
          );
          savedTimeRef.current = pos;
          persistReaderProgress(currentAyahRef.current, pos);
          interruptedByNetworkRef.current = false;
          audioRef.current.pause();
          setIsPlaying(false);
          onActiveAyahChange(null);
        }
      },
      getAudioFiles: () => audioDataRef.current?.files ?? [],
      getReciters: () => reciters,
      getReciterId: () => reciterId,
      getPlaybackScope: () => playbackScopeRef.current,
      setPlaybackScope: (scope: PlaybackScope) => {
        setPlaybackScope(scope);
        playbackScopeRef.current = scope;
      },
      isPlaying: () => isPlayingRef.current,
    }),
    [playAyah, onActiveAyahChange, persistReaderProgress, reciters, reciterId]
  );

  // Audio event handlers
  const handleTimeUpdate = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    if (
      shouldIgnoreZeroTimeUpdate(audio.currentTime, savedTimeRef.current, {
        pendingSeek: pendingSeekRef.current,
        needsReload: needsReloadRef.current,
        hasError: Boolean(audio.error),
        isOffline,
      })
    ) {
      return;
    }
    if (pendingSeekRef.current !== null && Math.abs(audio.currentTime - pendingSeekRef.current) <= 2) {
      pendingSeekRef.current = null;
    }
    if (audio.currentTime > 0) {
      clearStallWatchdog();
    }
    savedTimeRef.current = audio.currentTime;
    const now = performance.now();
    if (now - lastTimeUiUpdateRef.current >= 200) {
      lastTimeUiUpdateRef.current = now;
      setCurrentTime(audio.currentTime);
    }
    if (now - lastSavedAtRef.current >= 2000) {
      lastSavedAtRef.current = now;
      persistReaderProgress(currentAyahRef.current, audio.currentTime);
    }
  }, [clearStallWatchdog, persistReaderProgress]);

  const handleLoadedMetadataOrDuration = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      knownDurationRef.current = Math.max(knownDurationRef.current, audio.duration);
      setDuration(audio.duration);
    }
  }, []);

  const handlePlaying = useCallback(() => {
    clearStallWatchdog();
    needsReloadRef.current = false;
    autoRetryCountRef.current = 0;
  }, [clearStallWatchdog]);

  const startStallWatchdog = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || stallTimerRef.current || !isPlayingRef.current) return;
    const isBlobUrl = typeof audio.src === "string" && audio.src.startsWith("blob:");
    if (isBlobUrl) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    const isHidden =
      typeof document !== "undefined" && document.visibilityState === "hidden";
    const delayMs = getStallWatchdogDelayMs(isHidden);
    const baseline = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

    stallTimerRef.current = setTimeout(() => {
      stallTimerRef.current = null;
      const el = audioRef.current;
      if (!el || !isPlayingRef.current) return;
      if (typeof el.src === "string" && el.src.startsWith("blob:")) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (el.currentTime >= baseline + 0.25) return;

      const preservedPos = pickResumeTime(el.currentTime, savedTimeRef.current, pendingSeekRef.current);
      savedTimeRef.current = preservedPos;
      if (preservedPos > 0) pendingSeekRef.current = preservedPos;
      persistReaderProgress(currentAyahRef.current, preservedPos);

      const hiddenNow =
        typeof document !== "undefined" && document.visibilityState === "hidden";
      if (!canReloadMediaElement(hiddenNow, Boolean(el.error), el.networkState)) {
        wasPlayingBeforeHiddenRef.current = !userPausedRef.current;
        void el.play().catch(() => {
          interruptedByNetworkRef.current = true;
        });
        return;
      }

      if (autoRetryCountRef.current < 2) {
        autoRetryCountRef.current += 1;
        needsReloadRef.current = true;
        void playAyah(currentAyahRef.current, true, playbackScopeRef.current);
      } else {
        needsReloadRef.current = true;
        if (hiddenNow) {
          wasPlayingBeforeHiddenRef.current = !userPausedRef.current;
        }
        setErrorMsg("Audio connection interrupted. Tap play to continue from where you stopped.");
        setIsPlaying(false);
      }
    }, delayMs);
  }, [persistReaderProgress, playAyah]);

  const handleStalled = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const isBlobUrl = typeof audio.src === "string" && audio.src.startsWith("blob:");
    if (isBlobUrl) return;
    const preservedPos = pickResumeTime(audio.currentTime, savedTimeRef.current, pendingSeekRef.current);
    savedTimeRef.current = preservedPos;
    persistReaderProgress(currentAyahRef.current, preservedPos);
    if (isPlayingRef.current) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        needsReloadRef.current = true;
        interruptedByNetworkRef.current = true;
      } else {
        startStallWatchdog();
      }
    }
  }, [persistReaderProgress, startStallWatchdog]);

  const handleEnded = useCallback(() => {
    clearStallWatchdog();
    const audio = audioRef.current;
    const isBlobUrl = typeof audio?.src === "string" && audio.src.startsWith("blob:");

    if (
      audio &&
      isPrematureTrackEnd(audio.currentTime, audio.duration, knownDurationRef.current, isBlobUrl)
    ) {
      const preservedPos = pickResumeTime(audio.currentTime, savedTimeRef.current, pendingSeekRef.current);
      savedTimeRef.current = preservedPos;
      if (preservedPos > 0) pendingSeekRef.current = preservedPos;
      persistReaderProgress(currentAyahRef.current, preservedPos);

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        needsReloadRef.current = true;
        interruptedByNetworkRef.current = true;
        setErrorMsg(`Connection lost — will resume from Ayah ${currentAyahRef.current} when back online`);
        setIsPlaying(false);
        return;
      }

      if (autoRetryCountRef.current < 2) {
        autoRetryCountRef.current += 1;
        needsReloadRef.current = true;
        void playAyah(currentAyahRef.current, true, playbackScopeRef.current);
        return;
      }

      needsReloadRef.current = true;
      setErrorMsg("Audio connection interrupted. Tap play to continue from where you stopped.");
      setIsPlaying(false);
      return;
    }

    savedTimeRef.current = 0;
    pendingSeekRef.current = null;
    knownDurationRef.current = 0;
    autoRetryCountRef.current = 0;

    // If playing in "single" ayah mode, stop immediately after this ayah finishes!
    if (!shouldAdvanceAyah(playbackScopeRef.current)) {
      persistReaderProgress(currentAyahRef.current, 0);
      setIsPlaying(false);
      onActiveAyahChange(null);
      return;
    }

    const data = audioDataRef.current;
    if (!data) {
      setIsPlaying(false);
      onActiveAyahChange(null);
      return;
    }

    const currentKey = `${chapter.id}:${currentAyahRef.current}`;
    const next = nextFile(data.files, currentKey);

    if (next) {
      const parts = next.verseKey.split(":");
      const nextAyahNum = Number(parts[1]);
      if (nextAyahNum) {
        persistReaderProgress(nextAyahNum, 0);
        playAyah(nextAyahNum, true, "continuous");
      }
    } else {
      // Reached end of surah
      persistReaderProgress(1, 0);
      setIsPlaying(false);
      onActiveAyahChange(null);
    }
  }, [chapter.id, onActiveAyahChange, persistReaderProgress, playAyah]);

  const handleError = useCallback(() => {
    const audio = audioRef.current;
    // Ignore MEDIA_ERR_ABORTED (code 1) - e.g. normal navigation, pause, or source swap
    if (audio?.error?.code === 1) return;

    const preservedPos = pickResumeTime(
      audio?.currentTime ?? 0,
      savedTimeRef.current,
      pendingSeekRef.current
    );
    savedTimeRef.current = preservedPos;
    if (preservedPos > 0) pendingSeekRef.current = preservedPos;
    persistReaderProgress(currentAyahRef.current, preservedPos);
    needsReloadRef.current = true;

    // If not actively playing, do not show error on idle socket timeouts
    if (!isPlayingRef.current) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      interruptedByNetworkRef.current = true;
      setErrorMsg(`Connection lost — will resume from Ayah ${currentAyahRef.current} when back online`);
      setIsPlaying(false);
      return;
    }

    setErrorMsg("Audio connection interrupted. Tap play to continue from where you stopped.");
    setIsPlaying(false);
  }, [persistReaderProgress]);

  // Persist reader progress & resume interrupted background playback on visibility change
  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibility = () => {
      const audio = audioRef.current;
      if (document.visibilityState === "hidden") {
        wasPlayingBeforeHiddenRef.current = isPlayingRef.current && !userPausedRef.current;
        const pos = pickResumeTime(
          audio?.currentTime ?? 0,
          savedTimeRef.current,
          pendingSeekRef.current
        );
        savedTimeRef.current = pos;
        persistReaderProgress(currentAyahRef.current, pos);
        return;
      }

      if (document.visibilityState === "visible" && audio) {
        if (!audio.paused) {
          wasPlayingBeforeHiddenRef.current = false;
          return;
        }
        if (
          (wasPlayingBeforeHiddenRef.current || interruptedByNetworkRef.current) &&
          !userPausedRef.current
        ) {
          wasPlayingBeforeHiddenRef.current = false;
          interruptedByNetworkRef.current = false;
          const isBlobUrl = typeof audio.src === "string" && audio.src.startsWith("blob:");
          if (isBlobUrl || (!audio.error && !needsReloadRef.current && audio.readyState >= 2)) {
            audio
              .play()
              .then(() => {
                setIsPlaying(true);
                onActiveAyahChange(currentAyahRef.current);
              })
              .catch(() => {
                void playAyah(currentAyahRef.current, true, playbackScopeRef.current);
              });
            return;
          }
          if (typeof navigator === "undefined" || navigator.onLine) {
            void playAyah(currentAyahRef.current, true, playbackScopeRef.current);
          }
        } else {
          wasPlayingBeforeHiddenRef.current = false;
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [onActiveAyahChange, persistReaderProgress, playAyah]);

  // Network disconnect / reconnect auto-resume for Reader audio
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOffline = () => {
      clearStallWatchdog();
      const audio = audioRef.current;
      const isBlobUrl = typeof audio?.src === "string" && audio.src.startsWith("blob:");
      if (isBlobUrl) return;

      const preservedPos = pickResumeTime(
        audio?.currentTime ?? 0,
        savedTimeRef.current,
        pendingSeekRef.current
      );
      savedTimeRef.current = preservedPos;
      if (preservedPos > 0) pendingSeekRef.current = preservedPos;
      persistReaderProgress(currentAyahRef.current, preservedPos);
      needsReloadRef.current = true;
      if (isPlayingRef.current) {
        interruptedByNetworkRef.current = true;
        try {
          audio?.pause();
        } catch {}
        setIsPlaying(false);
        setErrorMsg(`Connection lost — will resume from Ayah ${currentAyahRef.current} when back online`);
      }
    };

    const handleOnline = () => {
      if (!interruptedByNetworkRef.current) return;
      interruptedByNetworkRef.current = false;
      setErrorMsg(null);
      playAyah(currentAyahRef.current, true, playbackScopeRef.current);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [clearStallWatchdog, persistReaderProgress, playAyah]);

  // Reciter change
  const handleReciterChange = async (newReciterId: number) => {
    const currentlyPlaying = isPlayingRef.current;
    const activeAyah = currentAyahRef.current;

    userPausedRef.current = !currentlyPlaying;
    wasPlayingBeforeHiddenRef.current = false;
    clearStallWatchdog();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    onActiveAyahChange(null);

    currentReciterRef.current = newReciterId;
    audioDataRef.current = null;
    loadedVerseKeyRef.current = null;
    savedTimeRef.current = 0;
    pendingSeekRef.current = null;
    setReciterId(newReciterId);
    try {
      localStorage.setItem("qcs-quran-reciter", String(newReciterId));
    } catch {}

    // Fetch new reciter's audio
    const data = await fetchAudioData(chapter.id, newReciterId);
    if (!data || currentReciterRef.current !== newReciterId) return;

    const verseKey = `${chapter.id}:${activeAyah}`;
    const fileIdx = findStartIndex(data.files, verseKey);
    if (fileIdx !== null && audioRef.current) {
      audioRef.current.src = data.files[fileIdx].audioUrl;
      loadedVerseKeyRef.current = verseKey;
      if (currentlyPlaying) {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
          onActiveAyahChange(activeAyah);
        } catch {
          setErrorMsg("Playback failed");
          setIsPlaying(false);
          onActiveAyahChange(null);
        }
      }
    }
  };

  // Play/Pause button (continuous playback across ayahs & exact resume when paused mid-ayah)
  const togglePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      userPausedRef.current = true;
      wasPlayingBeforeHiddenRef.current = false;
      const pos = pickResumeTime(audio.currentTime, savedTimeRef.current, pendingSeekRef.current);
      savedTimeRef.current = pos;
      persistReaderProgress(currentAyah, pos);
      interruptedByNetworkRef.current = false;
      audio.pause();
      setIsPlaying(false);
    } else {
      userPausedRef.current = false;
      if (playbackScopeRef.current === "single") {
        setPlaybackScope("continuous");
        playbackScopeRef.current = "continuous";
      }
      const verseKey = `${chapter.id}:${currentAyah}`;
      if (
        audio.src &&
        loadedVerseKeyRef.current === verseKey &&
        !needsReloadRef.current &&
        !audio.error &&
        audio.readyState >= 2 &&
        !audio.ended &&
        audio.currentTime > 0
      ) {
        try {
          await audio.play();
          setIsPlaying(true);
          onActiveAyahChange(currentAyah);
          return;
        } catch (err: any) {
          if (err?.name === "AbortError") return;
        }
      }
      playAyah(currentAyah, true, playbackScopeRef.current);
    }
  };

  // Prev Ayah
  const handlePrev = () => {
    const data = audioDataRef.current;
    if (!data) {
      if (currentAyah > 1) {
        playAyah(currentAyah - 1, isPlaying);
      }
      return;
    }
    const currentKey = `${chapter.id}:${currentAyah}`;
    const prev = prevFile(data.files, currentKey);
    if (prev) {
      const prevAyahNum = Number(prev.verseKey.split(":")[1]);
      if (prevAyahNum) playAyah(prevAyahNum, isPlaying);
    }
  };

  // Next Ayah
  const handleNext = () => {
    const data = audioDataRef.current;
    if (!data) {
      if (currentAyah < chapter.versesCount) {
        playAyah(currentAyah + 1, isPlaying);
      }
      return;
    }
    const currentKey = `${chapter.id}:${currentAyah}`;
    const next = nextFile(data.files, currentKey);
    if (next) {
      const nextAyahNum = Number(next.verseKey.split(":")[1]);
      if (nextAyahNum) playAyah(nextAyahNum, isPlaying);
    }
  };

  const mediaHandlersRef = useRef({ togglePlayPause, handlePrev, handleNext });
  mediaHandlersRef.current = { togglePlayPause, handlePrev, handleNext };

  // Media Session API integration (separate handlers, metadata, and playbackState)
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!isPlaying) return;

    const currentReciter = reciters.find((r) => r.id === reciterId);
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${chapter.nameSimple} ${chapter.id}:${currentAyah}`,
        artist: currentReciter?.name || "Aayah Studio Recitation",
        album: `Surah ${chapter.nameSimple}`,
        artwork: resolveMediaArtwork(),
      });
    } catch {}
  }, [isPlaying, reciters, reciterId, chapter.id, chapter.nameSimple, currentAyah]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!isPlaying) return;

    try {
      navigator.mediaSession.setActionHandler("play", () => mediaHandlersRef.current.togglePlayPause());
      navigator.mediaSession.setActionHandler("pause", () => mediaHandlersRef.current.togglePlayPause());
      navigator.mediaSession.setActionHandler("previoustrack", () => mediaHandlersRef.current.handlePrev());
      navigator.mediaSession.setActionHandler("nexttrack", () => mediaHandlersRef.current.handleNext());
    } catch {}
  }, [isPlaying]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (isPlaying || navigator.mediaSession.playbackState === "playing") {
      try {
        navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
      } catch {}
    }
  }, [isPlaying]);

  const isFirstAyah = currentAyah <= 1;
  const isLastAyah = currentAyah >= chapter.versesCount;

  return (
    <>
      {/* HTML Audio element */}
      <audio
        ref={audioRef}
        id="quran-audio-player"
        preload="auto"
        playsInline
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadataOrDuration}
        onDurationChange={handleLoadedMetadataOrDuration}
        onStalled={handleStalled}
        onWaiting={startStallWatchdog}
        onPlaying={handlePlaying}
        onPlay={() => {
          userPausedRef.current = false;
          handlePlayEvent();
        }}
        onPause={() => {
          clearStallWatchdog();
          const audio = audioRef.current;
          if (
            typeof document !== "undefined" &&
            document.visibilityState === "hidden" &&
            !userPausedRef.current &&
            audio &&
            !audio.ended
          ) {
            wasPlayingBeforeHiddenRef.current = true;
            setIsPlaying(false);
          }
          if (audio) {
            const pos = pickResumeTime(audio.currentTime, savedTimeRef.current, pendingSeekRef.current);
            savedTimeRef.current = pos;
            persistReaderProgress(currentAyahRef.current, pos);
          }
        }}
        onEnded={handleEnded}
        onError={handleError}
        className="hidden"
      />

      {/* Sticky Player Bar */}
      <aside
        data-tour="quran-audio-player"
        aria-label="Quran audio player"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-md px-3 py-2 sm:px-6 sm:py-2.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-lg"
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-1.5">
          {/* Short error message with Retry if audio fails */}
          {errorMsg && (
            <div className="text-center text-xs text-destructive flex items-center justify-center gap-2">
              <AlertCircle size={12} className="shrink-0" />
              <span className="truncate">{errorMsg}</span>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  needsReloadRef.current = true;
                  void playAyah(currentAyah, true, playbackScopeRef.current);
                }}
                className="shrink-0 rounded-sm border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-muted"
              >
                Retry
              </button>
            </div>
          )}

          {/* Seek Bar Row */}
          <div className="flex w-full items-center gap-2">
            <span className="w-9 text-right font-mono text-[10px] sm:text-[11px] text-muted-foreground shrink-0">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.1}
              value={Math.min(currentTime, duration > 0 ? duration : 100)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Seek ayah audio"
              className="h-1.5 w-full cursor-pointer accent-primary rounded-lg bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-ring touch-manipulation"
            />
            <span className="w-9 text-left font-mono text-[10px] sm:text-[11px] text-muted-foreground shrink-0">
              {formatTime(duration)}
            </span>
          </div>

          {/* Main Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            {/* Left: Current Ayah Label */}
            <div className="flex items-center gap-2 shrink-0">
              <span
                className="font-mono text-xs sm:text-sm font-semibold rounded bg-muted px-2 py-1 text-foreground"
                aria-label={`Current ayah ${chapter.id}:${currentAyah}`}
              >
                {chapter.id}:{currentAyah}
              </span>

              {isLoading && (
                <span className="inline-flex items-center text-xs text-muted-foreground gap-1">
                  <Loader2 size={13} className="animate-spin text-primary" />
                  <span className="hidden sm:inline">Loading...</span>
                </span>
              )}
            </div>

            {/* Center: Controls (Prev, Play/Pause, Next, Scope) */}
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={handlePrev}
                disabled={isFirstAyah}
                aria-label="Previous ayah"
                className="rounded-full p-1.5 text-foreground hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent transition-colors focus-visible:outline-2 focus-visible:outline-ring touch-manipulation"
              >
                <SkipBack size={18} />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                disabled={isLoading}
                aria-label={isPlaying ? "Pause audio" : "Play audio"}
                className="flex size-9 sm:size-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-ring touch-manipulation"
              >
                {isPlaying ? <Pause size={18} /> : <Play size={18} className="translate-x-0.5" />}
              </button>

              <button
                type="button"
                onClick={handleNext}
                disabled={isLastAyah}
                aria-label="Next ayah"
                className="rounded-full p-1.5 text-foreground hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent transition-colors focus-visible:outline-2 focus-visible:outline-ring touch-manipulation"
              >
                <SkipForward size={18} />
              </button>

              {/* Scope toggle: Single Ayah vs Entire Surah */}
              <button
                type="button"
                onClick={() => {
                  const nextScope = playbackScope === "single" ? "continuous" : "single";
                  setPlaybackScope(nextScope);
                  playbackScopeRef.current = nextScope;
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-ring ${
                  playbackScope === "continuous"
                    ? "border-primary/40 bg-primary/10 text-primary font-semibold"
                    : "border-border bg-muted/60 text-muted-foreground hover:text-foreground"
                }`}
                title={
                  playbackScope === "continuous"
                    ? "Entire Surah: Playing verses continuously"
                    : "Single Ayah: Playing just one ayah and stopping"
                }
                aria-label={`Playback mode: ${playbackScope === "continuous" ? "Entire Surah" : "Single Ayah"}. Click to toggle.`}
              >
                <span className="hidden sm:inline">
                  {playbackScope === "continuous" ? "Entire Surah" : "Single Ayah"}
                </span>
                <span className="sm:hidden text-[11px] font-mono">
                  {playbackScope === "continuous" ? "All" : "1 Ayah"}
                </span>
              </button>
            </div>

            {/* Right: Mute/Volume + Searchable Reciter Selector */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Mute/Unmute & Volume Slider */}
              <div className="flex items-center gap-1 pr-1.5 sm:pr-2 border-r border-border/60">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted || volume === 0 ? "Unmute audio" : "Mute audio"}
                  title={isMuted || volume === 0 ? "Unmute" : "Mute"}
                  className="grid size-7 place-items-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-ring touch-manipulation"
                >
                  {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume slider"
                  className="h-1.5 w-14 sm:w-20 cursor-pointer accent-primary rounded bg-muted focus-visible:outline-2 focus-visible:outline-ring touch-manipulation"
                />
              </div>

              {/* Searchable Reciter Selector */}
              <div className="relative flex items-center shrink-0" ref={reciterDropdownRef}>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={reciterMenuOpen}
                  aria-label="Choose reciter"
                  onClick={() => {
                    const next = !reciterMenuOpen;
                    setReciterMenuOpen(next);
                    if (next) {
                      setTimeout(() => reciterSearchInputRef.current?.focus(), 50);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/50 transition-colors focus-visible:outline-2 focus-visible:outline-ring max-w-32 sm:max-w-52 truncate cursor-pointer"
                >
                  <span className="truncate">
                    {currentReciter?.name || "Choose reciter"}
                  </span>
                  <ChevronDown size={13} className={`shrink-0 text-muted-foreground transition-transform ${reciterMenuOpen ? "rotate-180" : ""}`} />
                </button>

                {reciterMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute bottom-full right-0 z-50 mb-1.5 w-64 sm:w-72 max-h-72 rounded-md border border-border bg-card shadow-xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-100"
                  >
                    {/* Search input header */}
                    <div className="p-2 border-b border-border bg-muted/30 shrink-0">
                      <div className="relative w-full">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                        <input
                          ref={reciterSearchInputRef}
                          type="text"
                          value={reciterSearch}
                          onChange={(e) => setReciterSearch(e.target.value)}
                          placeholder="Search reciters..."
                          className="w-full rounded-sm border border-border bg-card pl-8 pr-7 py-1 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        />
                        {reciterSearch && (
                          <button
                            type="button"
                            onClick={() => setReciterSearch("")}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Reciters list */}
                    <div className="overflow-y-auto max-h-56 p-1 divide-y divide-border/20">
                      {filteredReciters.length > 0 ? (
                        filteredReciters.map((r) => {
                          const isSelected = r.id === reciterId;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                handleReciterChange(r.id);
                                setReciterMenuOpen(false);
                                setReciterSearch("");
                              }}
                              className={`flex items-center justify-between gap-2 w-full px-2.5 py-1.5 text-left rounded-sm transition-colors text-xs cursor-pointer ${
                                isSelected
                                  ? "bg-primary/10 text-primary font-semibold"
                                  : "hover:bg-muted/60 text-foreground"
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="truncate">{r.name}</span>
                                {r.style && (
                                  <span className="text-[10px] text-muted-foreground truncate">{r.style}</span>
                                )}
                              </div>
                              {isSelected && <Check size={13} className="shrink-0 text-primary ml-1" />}
                            </button>
                          );
                        })
                      ) : (
                        <div className="py-6 text-center text-xs text-muted-foreground">
                          No reciters found matching &ldquo;{reciterSearch}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
});
