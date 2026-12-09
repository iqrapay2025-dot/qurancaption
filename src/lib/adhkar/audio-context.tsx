"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import type { AdhkarItem } from "./types";
import {
  loadAdhkarAudioSettings,
  saveAdhkarAudioSettings,
  type AdhkarAudioSettings,
} from "./storage";
import {
  resolveAudioUrl,
  preloadAudioIfUnmetered,
} from "./audio-downloader";
import {
  registerAudioPlayback,
  notifyAudioPlaybackStarted,
  getCurrentAudioSource,
} from "@/lib/audio/single-audio";
import { getOfflineSurahAudio } from "@/lib/offline/db";
import { setMediaPlaybackActive } from "@/lib/app/session-policy";
import {
  resolveMediaArtwork,
  safeSetPositionState,
  shouldSyncPositionState,
} from "@/lib/audio/media-session";

export interface AdhkarAudioState {
  activeItem: AdhkarItem | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  progress: number; // 0 - 100
  settings: AdhkarAudioSettings;
  currentRepeat: number; // 1 .. settings.repeat
  repeatPhase: "playing" | "user-turn" | "idle";
  userTurnCountdown: number; // seconds left for user to repeat
  showListenRepeatTip: boolean;
  reciterName: string;
  isQuranAudio: boolean;
}

export interface AdhkarAudioContextType extends AdhkarAudioState {
  play: (item: AdhkarItem, allItems?: AdhkarItem[]) => Promise<void>;
  pause: () => void;
  resume: () => Promise<void>;
  stop: () => void;
  togglePlay: (item: AdhkarItem, allItems?: AdhkarItem[]) => Promise<void>;
  retry: () => Promise<void>;
  updateSettings: (partial: Partial<AdhkarAudioSettings>) => void;
  dismissListenRepeatTip: () => void;
  reportAudioItem: AdhkarItem | null;
  setReportAudioItem: (item: AdhkarItem | null) => void;
  isCardVisible: boolean;
  setCardVisible: (visible: boolean) => void;
  playAll: (items: AdhkarItem[]) => Promise<void>;
  nextDhikr: () => void;
  previousDhikr: () => void;
  skipSeconds: (delta: number) => void;
  cycleSpeed: () => void;
  cycleRepeat: () => void;
  toggleAutoAdvance: () => void;
  registerOnItemCounted: (cb: ((id: string) => void) | null) => void;
}

const AdhkarAudioContext = createContext<AdhkarAudioContextType | null>(null);

export function useAdhkarAudio() {
  const ctx = useContext(AdhkarAudioContext);
  if (!ctx) {
    throw new Error("useAdhkarAudio must be used within an AdhkarAudioProvider");
  }
  return ctx;
}

export function useOptionalAdhkarAudio() {
  return useContext(AdhkarAudioContext);
}

interface AdhkarAudioProviderProps {
  children: ReactNode;
  onItemCounted?: (id: string) => void;
}

export function AdhkarAudioProvider({ children, onItemCounted }: AdhkarAudioProviderProps) {
  const [activeItem, setActiveItem] = useState<AdhkarItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [settings, setSettings] = useState<AdhkarAudioSettings>(() => loadAdhkarAudioSettings());
  const [currentRepeat, setCurrentRepeat] = useState(1);
  const [repeatPhase, setRepeatPhase] = useState<"playing" | "user-turn" | "idle">("idle");
  const [userTurnCountdown, setUserTurnCountdown] = useState(0);
  const [showListenRepeatTip, setShowListenRepeatTip] = useState(false);
  const [reciterName, setReciterName] = useState("Muhammad Jumah (OpenDua)");
  const [isQuranAudio, setIsQuranAudio] = useState(false);
  const [reportAudioItem, setReportAudioItem] = useState<AdhkarItem | null>(null);
  const [isCardVisible, setCardVisible] = useState(true);

  // Single persistent audio element and state refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeItemRef = useRef<AdhkarItem | null>(null);
  const settingsRef = useRef<AdhkarAudioSettings>(settings);
  const currentRepeatRef = useRef(1);
  const repeatPhaseRef = useRef<"playing" | "user-turn" | "idle">("idle");
  const userTurnTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const allCategoryItemsRef = useRef<AdhkarItem[]>([]);
  const onItemCountedRef = useRef<((id: string) => void) | null>(onItemCounted ?? null);
  const playRef = useRef<((item: AdhkarItem, allItems?: AdhkarItem[]) => Promise<void>) | null>(null);
  const playRequestIdRef = useRef(0);
  const lastPositionSyncRef = useRef(0);

  // Quran playlist state if dhikr uses Quran verses
  const isQuranRef = useRef(false);
  const quranPlaylistRef = useRef<string[]>([]);
  const quranPlaylistIndexRef = useRef(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    repeatPhaseRef.current = repeatPhase;
  }, [repeatPhase]);

  useEffect(() => {
    setMediaPlaybackActive("adhkar", isPlaying || repeatPhase === "user-turn");
    return () => setMediaPlaybackActive("adhkar", false);
  }, [isPlaying, repeatPhase]);

  useEffect(() => {
    activeItemRef.current = activeItem;
  }, [activeItem]);

  useEffect(() => {
    currentRepeatRef.current = currentRepeat;
  }, [currentRepeat]);

  useEffect(() => {
    if (onItemCounted) {
      onItemCountedRef.current = onItemCounted;
    }
  }, [onItemCounted]);

  const registerOnItemCounted = useCallback((cb: ((id: string) => void) | null) => {
    onItemCountedRef.current = cb;
  }, []);

  const clearUserTurnInterval = useCallback(() => {
    if (userTurnTimerRef.current) {
      clearInterval(userTurnTimerRef.current);
      userTurnTimerRef.current = null;
    }
  }, []);

  const pauseAudioInternal = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    clearUserTurnInterval();
    repeatPhaseRef.current = "idle";
    setIsPlaying(false);
    setIsLoading(false);
    setRepeatPhase("idle");
  }, [clearUserTurnInterval]);

  // Register with single-audio coordination so opening player elsewhere pauses this
  useEffect(() => {
    const unregister = registerAudioPlayback("adhkar", () => {
      pauseAudioInternal();
    });
    return () => {
      unregister();
      clearUserTurnInterval();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [clearUserTurnInterval, pauseAudioInternal]);

  // Fetch Quran Ayah audio URLs for Quranic dhikr items
  const resolveQuranAudioUrls = async (
    item: AdhkarItem
  ): Promise<{ urls: string[]; reciterTitle: string }> => {
    if (!item.quranAudio || !item.quranAudio.verses.length) {
      return { urls: [], reciterTitle: "Selected Reciter" };
    }

    let reciterId = 7; // Mishari Rashid al-`Afasy by default
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("qcs-quran-reciter");
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed > 0) reciterId = parsed;
      }
    }

    const firstVerse = item.quranAudio.verses[0];
    const surah = parseInt(firstVerse.split(":")[0], 10) || 1;

    try {
      // 1. Check offline Surah audio first (allows fallback to any downloaded reciter)
      try {
        const offline = await getOfflineSurahAudio(surah, reciterId, {
          allowAnyReciterFallback: true,
        });
        if (offline && offline.files.length > 0) {
          const offlineMatched: string[] = [];
          for (const vKey of item.quranAudio.verses) {
            const file = offline.files.find((f) => f.verseKey === vKey);
            if (file?.audioUrl) offlineMatched.push(file.audioUrl);
          }
          if (offlineMatched.length === item.quranAudio.verses.length) {
            return {
              urls: offlineMatched,
              reciterTitle: offline.reciterName || "Offline Reciter",
            };
          }
        }
      } catch {}

      const res = await fetch(`/api/quran/audio?surah=${surah}&reciter=${reciterId}`);
      if (!res.ok) throw new Error("Could not load Quran recitation");
      const data = await res.json();
      const files = data?.files || [];
      const reciterTitle = data?.reciterName || "Quran Reciter";

      const matchedUrls: string[] = [];
      for (const vKey of item.quranAudio.verses) {
        const file = files.find((f: any) => f.verseKey === vKey);
        if (file?.audioUrl) {
          matchedUrls.push(file.audioUrl);
        }
      }

      if (matchedUrls.length === 0) {
        throw new Error("No verse audio found for this reciter");
      }

      return { urls: matchedUrls, reciterTitle };
    } catch (e: any) {
      throw new Error(e?.message || "Failed to load Quran ayah audio");
    }
  };

  // Preload next playable item on unmetered connection
  const preloadNextPlayable = (current: AdhkarItem, allItems: AdhkarItem[]) => {
    const currentIndex = allItems.findIndex((it) => it.id === current.id);
    if (currentIndex >= 0 && currentIndex < allItems.length - 1) {
      for (let i = currentIndex + 1; i < allItems.length; i++) {
        const next = allItems[i];
        if (next.audioUrl) {
          preloadAudioIfUnmetered(next.audioUrl);
          break;
        }
      }
    }
  };

  const advanceToNextPlayableItem = useCallback(() => {
    const all = allCategoryItemsRef.current;
    const cur = activeItemRef.current;
    if (!all.length || !cur) return;
    const idx = all.findIndex((x) => x.id === cur.id);
    if (idx < 0) return;
    for (let i = idx + 1; i < all.length; i++) {
      const candidate = all[i];
      if (candidate.audioUrl || (candidate.quranAudio && candidate.quranAudio.verses?.length)) {
        void playRef.current?.(candidate, all);
        return;
      }
    }
  }, []);

  const playCurrentMedia = useCallback(async (isFirstStart: boolean) => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      setIsLoading(true);
      setError(null);
      audio.playbackRate = settingsRef.current.speed;
      await audio.play();
      setIsPlaying(true);
      setIsLoading(false);
      repeatPhaseRef.current = "playing";
      setRepeatPhase("playing");
      notifyAudioPlaybackStarted("adhkar");

      if (isFirstStart && !settingsRef.current.firstPlayedAt) {
        const updated = saveAdhkarAudioSettings({ firstPlayedAt: Date.now() });
        setSettings(updated);
      }
    } catch (err: any) {
      setIsPlaying(false);
      setIsLoading(false);
      if (err?.name !== "AbortError") {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setError("Offline and audio not saved. Download for offline first.");
        } else {
          setError("Couldn't load audio. Check your connection.");
        }
      }
    }
  }, []);

  const handlePlaybackFinished = useCallback(() => {
    const curSettings = settingsRef.current;
    const curRepeat = currentRepeatRef.current;
    const targetRepeat = curSettings.repeat;
    const item = activeItemRef.current;

    if (curSettings.autoCount && item && onItemCountedRef.current) {
      onItemCountedRef.current(item.id);
    }

    const replayFromStart = () => {
      const audio = audioRef.current;
      if (audio) {
        if (isQuranRef.current && quranPlaylistRef.current.length > 1) {
          quranPlaylistIndexRef.current = 0;
          audio.src = quranPlaylistRef.current[0];
        }
        try {
          audio.currentTime = 0;
        } catch {}
      }
      void playCurrentMedia(false);
    };

    if (curSettings.listenAndRepeat) {
      repeatPhaseRef.current = "user-turn";
      setRepeatPhase("user-turn");
      const rawDuration = audioRef.current?.duration;
      const validDuration =
        typeof rawDuration === "number" && Number.isFinite(rawDuration) && rawDuration > 0
          ? rawDuration
          : item?.audioDuration || 5;
      const pauseDurationSec = Math.max(2, Math.min(45, Math.round(validDuration)));
      setUserTurnCountdown(pauseDurationSec);

      let remainingSec = pauseDurationSec;
      clearUserTurnInterval();

      userTurnTimerRef.current = setInterval(() => {
        remainingSec -= 1;
        setUserTurnCountdown(remainingSec);
        if (remainingSec <= 0) {
          clearUserTurnInterval();
          if (curRepeat < targetRepeat) {
            const nextRepeat = curRepeat + 1;
            setCurrentRepeat(nextRepeat);
            currentRepeatRef.current = nextRepeat;
            repeatPhaseRef.current = "playing";
            setRepeatPhase("playing");
            replayFromStart();
          } else {
            repeatPhaseRef.current = "idle";
            setRepeatPhase("idle");
            setIsPlaying(false);
            setCurrentRepeat(1);
            currentRepeatRef.current = 1;

            if (curSettings.autoAdvance) {
              advanceToNextPlayableItem();
            }
          }
        }
      }, 1000);
    } else if (curRepeat < targetRepeat) {
      const nextRepeat = curRepeat + 1;
      setCurrentRepeat(nextRepeat);
      currentRepeatRef.current = nextRepeat;
      replayFromStart();
    } else {
      repeatPhaseRef.current = "idle";
      setRepeatPhase("idle");
      setIsPlaying(false);
      setCurrentRepeat(1);
      currentRepeatRef.current = 1;

      if (curSettings.autoAdvance) {
        advanceToNextPlayableItem();
      }
    }
  }, [advanceToNextPlayableItem, clearUserTurnInterval, playCurrentMedia]);

  const handleAudioTimeUpdate = useCallback((e: React.SyntheticEvent<HTMLAudioElement>) => {
    const audio = e.currentTarget;
    setCurrentTime(audio.currentTime);
    if (audio.duration && !isNaN(audio.duration)) {
      setDuration(audio.duration);
      const now = performance.now();
      if (shouldSyncPositionState(lastPositionSyncRef.current, now)) {
        lastPositionSyncRef.current = now;
        safeSetPositionState(audio.duration, audio.currentTime, settingsRef.current.speed);
      }
    }
  }, []);

  const handleAudioLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLAudioElement>) => {
    const audio = e.currentTarget;
    if (audio.duration && !isNaN(audio.duration)) {
      setDuration(audio.duration);
    }
    setIsLoading(false);
  }, []);

  const handleAudioError = useCallback(() => {
    if (!activeItemRef.current) return;
    setIsLoading(false);
    setIsPlaying(false);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("Offline and audio not saved. Download for offline first.");
    } else {
      setError("Couldn't load audio. Check your connection.");
    }
  }, []);

  const handleAudioEnded = useCallback(
    (e: React.SyntheticEvent<HTMLAudioElement>) => {
      const audio = e.currentTarget;
      if (isQuranRef.current && quranPlaylistRef.current.length > 1) {
        const nextIdx = quranPlaylistIndexRef.current + 1;
        if (nextIdx < quranPlaylistRef.current.length) {
          quranPlaylistIndexRef.current = nextIdx;
          audio.src = quranPlaylistRef.current[nextIdx];
          audio.playbackRate = settingsRef.current.speed;
          audio.play().catch(() => {});
          return;
        }
        quranPlaylistIndexRef.current = 0;
      }

      handlePlaybackFinished();
    },
    [handlePlaybackFinished]
  );

  // Start playback for a given item using the single persistent <audio> element
  const play = useCallback(
    async (item: AdhkarItem, allItems?: AdhkarItem[]) => {
      const reqId = ++playRequestIdRef.current;
      pauseAudioInternal();
      clearUserTurnInterval();

      if (allItems && allItems.length > 0) {
        allCategoryItemsRef.current = allItems;
      }

      setActiveItem(item);
      activeItemRef.current = item;
      setCurrentRepeat(1);
      currentRepeatRef.current = 1;
      setIsLoading(true);
      setError(null);
      setCurrentTime(0);
      setDuration(item.audioDuration || 0);

      try {
        let directUrl = "";
        let isQuran = false;

        if (item.audioUrl) {
          directUrl = await resolveAudioUrl(item.audioUrl);
          isQuran = false;
          quranPlaylistRef.current = [];
          quranPlaylistIndexRef.current = 0;
          setReciterName("Muhammad Jumah (OpenDua)");
          setIsQuranAudio(false);
        } else if (item.quranAudio && item.quranAudio.verses.length > 0) {
          isQuran = true;
          setIsQuranAudio(true);
          const { urls, reciterTitle } = await resolveQuranAudioUrls(item);
          quranPlaylistRef.current = urls;
          quranPlaylistIndexRef.current = 0;
          directUrl = urls[0];
          setReciterName(`${reciterTitle} (Quran audio)`);
        } else {
          if (reqId === playRequestIdRef.current) {
            setIsLoading(false);
            setError("Audio coming soon");
          }
          return;
        }

        if (reqId !== playRequestIdRef.current) return;

        isQuranRef.current = isQuran;

        let audio = audioRef.current;
        if (!audio && typeof Audio !== "undefined") {
          audio = new Audio();
          audio.preload = "auto";
          audioRef.current = audio;
        }
        if (!audio) return;

        audio.preload = "auto";
        audio.playbackRate = settingsRef.current.speed;
        audio.src = directUrl;
        try {
          audio.currentTime = 0;
        } catch {}

        await playCurrentMedia(true);

        if (allCategoryItemsRef.current.length > 0) {
          preloadNextPlayable(item, allCategoryItemsRef.current);
        }
      } catch (err: any) {
        if (reqId === playRequestIdRef.current) {
          setIsLoading(false);
          setIsPlaying(false);
          setError(err?.message || "Couldn't load audio. Check your connection.");
        }
      }
    },
    [clearUserTurnInterval, pauseAudioInternal, playCurrentMedia]
  );

  useEffect(() => {
    playRef.current = play;
  }, [play]);

  const pause = useCallback(() => {
    pauseAudioInternal();
  }, [pauseAudioInternal]);

  const resume = useCallback(async () => {
    if (!audioRef.current?.src && activeItemRef.current) {
      await play(activeItemRef.current, allCategoryItemsRef.current);
      return;
    }
    if (audioRef.current) {
      await playCurrentMedia(false);
    }
  }, [play, playCurrentMedia]);

  const stop = useCallback(() => {
    playRequestIdRef.current += 1;
    pauseAudioInternal();
    isQuranRef.current = false;
    quranPlaylistRef.current = [];
    quranPlaylistIndexRef.current = 0;
    if (audioRef.current) {
      audioRef.current.removeAttribute("src");
      try {
        audioRef.current.load();
      } catch {}
    }
    setActiveItem(null);
    activeItemRef.current = null;
    setCurrentTime(0);
    setDuration(0);
    setError(null);
    setCurrentRepeat(1);
    currentRepeatRef.current = 1;
  }, [pauseAudioInternal]);

  const togglePlay = useCallback(
    async (item: AdhkarItem, allItems?: AdhkarItem[]) => {
      if (activeItem?.id === item.id) {
        if (isPlaying) {
          pause();
        } else {
          await resume();
        }
      } else {
        await play(item, allItems);
      }
    },
    [activeItem, isPlaying, pause, resume, play]
  );

  const retry = useCallback(async () => {
    if (activeItem) {
      await play(activeItem, allCategoryItemsRef.current);
    }
  }, [activeItem, play]);

  const updateSettings = useCallback((partial: Partial<AdhkarAudioSettings>) => {
    const next = saveAdhkarAudioSettings(partial);
    setSettings(next);

    if (partial.listenAndRepeat && !next.hasSeenTip) {
      setShowListenRepeatTip(true);
    }

    if (audioRef.current && typeof partial.speed === "number") {
      audioRef.current.playbackRate = partial.speed;
    }
  }, []);

  const dismissListenRepeatTip = useCallback(() => {
    setShowListenRepeatTip(false);
    updateSettings({ hasSeenTip: true });
  }, [updateSettings]);

  const nextDhikr = useCallback(() => {
    advanceToNextPlayableItem();
  }, [advanceToNextPlayableItem]);

  const previousDhikr = useCallback(() => {
    const all = allCategoryItemsRef.current;
    const cur = activeItemRef.current;
    if (!all.length || !cur) return;
    const idx = all.findIndex((x) => x.id === cur.id);
    if (idx <= 0) return;
    for (let i = idx - 1; i >= 0; i--) {
      const candidate = all[i];
      if (candidate.audioUrl || (candidate.quranAudio && candidate.quranAudio.verses?.length)) {
        void playRef.current?.(candidate, all);
        return;
      }
    }
  }, []);

  const skipSeconds = useCallback((delta: number) => {
    if (!audioRef.current) return;
    const cur = audioRef.current.currentTime;
    const maxDur = audioRef.current.duration || 9999;
    const newTime = Math.max(0, Math.min(maxDur, cur + delta));
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  }, []);

  const cycleSpeed = useCallback(() => {
    const speeds: (0.75 | 1 | 1.25 | 1.5)[] = [0.75, 1, 1.25, 1.5];
    const cur = settingsRef.current.speed;
    const nextIdx = (speeds.indexOf(cur) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx >= 0 ? nextIdx : 1];
    updateSettings({ speed: nextSpeed });
  }, [updateSettings]);

  const cycleRepeat = useCallback(() => {
    const repeats: (1 | 3 | 5)[] = [1, 3, 5];
    const cur = settingsRef.current.repeat;
    const nextIdx = (repeats.indexOf(cur) + 1) % repeats.length;
    const nextRepeat = repeats[nextIdx >= 0 ? nextIdx : 0];
    updateSettings({ repeat: nextRepeat });
  }, [updateSettings]);

  const toggleAutoAdvance = useCallback(() => {
    const cur = settingsRef.current.autoAdvance !== false;
    updateSettings({ autoAdvance: !cur });
  }, [updateSettings]);

  const playAll = useCallback(
    async (items: AdhkarItem[]) => {
      if (!items || items.length === 0) return;
      allCategoryItemsRef.current = items;
      updateSettings({ autoAdvance: true });
      const firstPlayable = items.find(
        (it) => Boolean(it.audioUrl) || Boolean(it.quranAudio?.verses?.length)
      );
      if (firstPlayable) {
        await play(firstPlayable, items);
      }
    },
    [play, updateSettings]
  );

  // Media Session API integration for background & lock-screen playback
  // (split so metadata/action handlers never thrash on every currentTime tick)
  const mediaHandlersRef = useRef({ resume, pause, stop, previousDhikr, nextDhikr, skipSeconds });
  mediaHandlersRef.current = { resume, pause, stop, previousDhikr, nextDhikr, skipSeconds };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!activeItem) return;

    const currentSource = getCurrentAudioSource();
    if (!isPlaying && currentSource && currentSource !== "adhkar") {
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeItem.title,
        artist: reciterName,
        album: "Aayah Studio · Adhkar",
        artwork: resolveMediaArtwork(),
      });
    } catch {}
  }, [activeItem, isPlaying, reciterName]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!activeItem) return;

    const currentSource = getCurrentAudioSource();
    if (!isPlaying && currentSource && currentSource !== "adhkar") {
      return;
    }

    try {
      navigator.mediaSession.setActionHandler("play", () => {
        void mediaHandlersRef.current.resume();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        mediaHandlersRef.current.pause();
      });
      navigator.mediaSession.setActionHandler("stop", () => {
        mediaHandlersRef.current.stop();
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => {
        mediaHandlersRef.current.previousDhikr();
      });
      navigator.mediaSession.setActionHandler("nexttrack", () => {
        mediaHandlersRef.current.nextDhikr();
      });
      navigator.mediaSession.setActionHandler("seekbackward", (details) => {
        mediaHandlersRef.current.skipSeconds(-(details.seekOffset || 5));
      });
      navigator.mediaSession.setActionHandler("seekforward", (details) => {
        mediaHandlersRef.current.skipSeconds(details.seekOffset || 5);
      });
    } catch {}
  }, [activeItem, isPlaying]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!activeItem) return;

    const currentSource = getCurrentAudioSource();
    if (!isPlaying && currentSource && currentSource !== "adhkar") {
      return;
    }

    try {
      navigator.mediaSession.playbackState =
        isPlaying || repeatPhase === "user-turn" ? "playing" : "paused";
    } catch {}
  }, [activeItem, isPlaying, repeatPhase]);

  useEffect(() => {
    if (!activeItem || duration <= 0) return;
    const currentSource = getCurrentAudioSource();
    if (!isPlaying && currentSource && currentSource !== "adhkar") return;
    lastPositionSyncRef.current = performance.now();
    safeSetPositionState(duration, audioRef.current?.currentTime ?? 0, settings.speed);
  }, [activeItem, isPlaying, duration, settings.speed]);

  const progress = duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <AdhkarAudioContext.Provider
      value={{
        activeItem,
        isPlaying,
        isLoading,
        error,
        currentTime,
        duration,
        progress,
        settings,
        currentRepeat,
        repeatPhase,
        userTurnCountdown,
        showListenRepeatTip,
        reciterName,
        isQuranAudio,
        play,
        pause,
        resume,
        stop,
        togglePlay,
        retry,
        updateSettings,
        dismissListenRepeatTip,
        reportAudioItem,
        setReportAudioItem,
        isCardVisible,
        setCardVisible,
        playAll,
        nextDhikr,
        previousDhikr,
        skipSeconds,
        cycleSpeed,
        cycleRepeat,
        toggleAutoAdvance,
        registerOnItemCounted,
      }}
    >
      {children}
      {/* Persistent root audio element so background & lock-screen playback survives route changes */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        className="hidden"
        onTimeUpdate={handleAudioTimeUpdate}
        onLoadedMetadata={handleAudioLoadedMetadata}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
        onPlay={() => {
          setIsPlaying(true);
          notifyAudioPlaybackStarted("adhkar");
        }}
        onPause={(e) => {
          if (!e.currentTarget.ended && repeatPhaseRef.current === "playing") {
            setIsPlaying(false);
          }
        }}
      />
    </AdhkarAudioContext.Provider>
  );
}
