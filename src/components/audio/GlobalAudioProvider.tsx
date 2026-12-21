"use client";

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import type { Chapter } from "@/lib/quran/server";
import {
  type Reciter,
  DEFAULT_RECITER,
} from "@/lib/quran/types";
import {
  type RepeatMode,
  type PlaybackSpeed,
  ALLOWED_SPEEDS,
  nextSurah as getNextSurah,
  prevSurah as getPrevSurah,
  computeTrackEndTransition,
} from "@/lib/listen/player";
import {
  mapLegacyReciterId,
  readerToListenReciterId,
  DEFAULT_LISTEN_RECITER_ID,
  buildListenAudioUrl,
} from "@/lib/listen/mp3quran";
import { setMediaPlaybackActive } from "@/lib/app/session-policy";
import {
  parseSavedAudioState,
  serializeAudioState,
  GLOBAL_AUDIO_STORAGE_KEY,
} from "@/lib/audio/saved-state";
import {
  registerAudioPlayback,
  notifyAudioPlaybackStarted,
  getCurrentAudioSource,
} from "@/lib/audio/single-audio";
import { saveContinueListening } from "@/lib/library/storage";
import {
  getOfflineFullAudio,
  listOfflineDownloads,
  subscribeOfflineStorage,
} from "@/lib/offline/db";
import { SURAHS_META } from "@/lib/mushaf/data";
import {
  isPrematureTrackEnd,
  pickResumeTime,
  shouldIgnoreZeroTimeUpdate,
  getStallWatchdogDelayMs,
  canReloadMediaElement,
  resolveSyncListenUrl,
} from "@/lib/audio/recovery";
import {
  resolveMediaArtwork,
  safeSetPositionState,
  shouldSyncPositionState,
} from "@/lib/audio/media-session";

const FALLBACK_LISTEN_RECITERS: Reciter[] = [
  {
    id: 123,
    name: "Mishary Alafasi",
    nameArabic: "مشاري العفاسي",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/",
  },
  {
    id: 54,
    name: "Abdulrahman Alsudaes",
    nameArabic: "عبدالرحمن السديس",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/",
  },
  {
    id: 31,
    name: "Saud Al-Shuraim",
    nameArabic: "سعود الشريم",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/saud-shuraim/r1/",
  },
  {
    id: 102,
    name: "Maher Al Meaqli",
    nameArabic: "ماهر المعيقلي",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/maher-muaiqly/r3/",
  },
  {
    id: 30,
    name: "Saad Al-Ghamdi",
    nameArabic: "سعد الغامدي",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/saad-ghamdi/r1/",
  },
  {
    id: 51,
    name: "Abdulbasit Abdulsamad",
    nameArabic: "عبدالباسط عبدالصمد",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r3/",
  },
  {
    id: 118,
    name: "Mahmoud Khalil Al-Hussary (Murattal)",
    nameArabic: "محمود خليل الحصري - مرتل",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/mahmoud-husary/r1/",
  },
  {
    id: 11802,
    name: "Mahmoud Khalil Al-Hussary (Mujawwad)",
    nameArabic: "محمود خليل الحصري - مجود",
    style: "Hafs A'n Assem - Almusshaf Al Mojawwad",
    server: "https://cdn.mp3quran.net/audio/mahmoud-husary/r2/",
  },
  {
    id: 112,
    name: "Mohammed Siddiq Al-Minshawi",
    nameArabic: "محمد صديق المنشاوي",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/muhammad-minshawi/r3/",
  },
  {
    id: 92,
    name: "Yasser Al-Dosari",
    nameArabic: "ياسر الدوسري",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/yasser-dosari/r1/",
  },
  {
    id: 4,
    name: "Shaik Abu Bakr Al Shatri",
    nameArabic: "شيخ أبو بكر الشاطري",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/abubakr-shatri/r1/",
  },
  {
    id: 86,
    name: "Nasser Alqatami",
    nameArabic: "ناصر القطامي",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/nasser-qatami/r1/",
  },
  {
    id: 221,
    name: "Raad Al Kurdi",
    nameArabic: "رعد محمد الكردي",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/raad-kurdi/r1/",
  },
  {
    id: 12,
    name: "Idrees Abkr",
    nameArabic: "إدريس أبكر",
    style: "Hafs A'n Assem - Murattal",
    server: "https://cdn.mp3quran.net/audio/idrees-abkar/r1/",
  },
];

const LEGACY_STORAGE_KEYS = {
  reciter: "ayah-listen-reciter",
  speed: "ayah-listen-speed",
  repeat: "ayah-listen-repeat",
  volume: "ayah-listen-volume",
  surah: "ayah-listen-surah",
} as const;

export interface GlobalAudioContextValue {
  // State
  surah: number;
  reciterId: number;
  isPlaying: boolean;
  hasEverPlayed: boolean;
  currentTime: number;
  duration: number;
  loading: boolean;
  error: string | null;
  speed: PlaybackSpeed;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  sleepTimerMinutes: number | null;
  currentChapter: Chapter | null;
  currentReciter: Reciter | null;
  chapters: Chapter[];
  availableReciters: Reciter[];
  audioUrl: string | null;

  // Actions
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  nextSurah: () => void;
  prevSurah: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  cycleSpeed: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  setRepeatMode: (mode: RepeatMode) => void;
  cycleRepeat: () => void;
  setSleepTimer: (minutes: number | null) => void;
  loadSurah: (
    surahNum: number,
    reciterId?: number,
    options?: {
      autoplay?: boolean;
      initialTime?: number;
      preserveIfSame?: boolean;
      reciterNamespace?: "mp3quran" | "legacy";
    }
  ) => void;
  selectReciter: (newReciterId: number) => void;
  retry: () => void;
  stop: () => void;
}

const GlobalAudioContext = createContext<GlobalAudioContextValue | null>(null);

export function useGlobalAudio() {
  const ctx = useContext(GlobalAudioContext);
  if (!ctx) {
    throw new Error("useGlobalAudio must be used within a GlobalAudioProvider");
  }
  return ctx;
}

export function useOptionalGlobalAudio() {
  return useContext(GlobalAudioContext);
}

export function GlobalAudioProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Chapters & reciters catalog
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [reciters, setReciters] = useState<Reciter[]>([]);
  const [recitersLoaded, setRecitersLoaded] = useState<boolean>(false);
  const recitersRef = useRef<Reciter[]>([]);
  recitersRef.current = reciters;
  const recitersLoadedRef = useRef<boolean>(false);
  recitersLoadedRef.current = recitersLoaded;

  // Core playback state
  const [surah, setSurah] = useState<number>(1);
  const [reciterId, setReciterId] = useState<number>(DEFAULT_LISTEN_RECITER_ID);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasEverPlayed, setHasEverPlayed] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1);
  const [volume, setVolumeState] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [repeatMode, setRepeatModeState] = useState<RepeatMode>("off");
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);

  const currentTimeRef = useRef<number>(0);
  const lastTimeUpdateRef = useRef<number>(0);
  const shouldAutoPlayRef = useRef<boolean>(false);
  const pendingSeekRef = useRef<number | null>(null);
  const sleepTimerIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;

  const surahRef = useRef<number>(surah);
  surahRef.current = surah;
  const reciterIdRef = useRef<number>(reciterId);
  reciterIdRef.current = reciterId;
  const audioUrlRef = useRef<string | null>(audioUrl);
  audioUrlRef.current = audioUrl;
  const chaptersRef = useRef<Chapter[]>(chapters);
  chaptersRef.current = chapters;
  const speedRef = useRef<PlaybackSpeed>(speed);
  speedRef.current = speed;
  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  repeatModeRef.current = repeatMode;
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const durationRef = useRef<number>(duration);
  durationRef.current = duration;

  const autoRetryCountRef = useRef<number>(0);
  const needsReloadRef = useRef<boolean>(false);
  const interruptedByNetworkRef = useRef<boolean>(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const knownDurationRef = useRef<number>(0);
  const wasPlayingBeforeHiddenRef = useRef<boolean>(false);
  const userPausedRef = useRef<boolean>(false);
  const lastPositionSyncRef = useRef<number>(0);
  const nextSurahOfflineCacheRef = useRef<{ key: string; url: string } | null>(null);
  const loadedKeyRef = useRef<string>("");
  const fetchSeqRef = useRef<number>(0);
  const [restored, setRestored] = useState<boolean>(false);

  const syncAudioElementSrc = useCallback((audio: HTMLAudioElement, nextUrl: string | null) => {
    if (!nextUrl) {
      if (audio.hasAttribute("src")) {
        audio.removeAttribute("src");
        try {
          audio.load();
        } catch {}
      }
      return;
    }

    let resolvedTarget = nextUrl;
    if (typeof window !== "undefined" && !nextUrl.startsWith("blob:")) {
      try {
        resolvedTarget = new URL(nextUrl, window.location.href).href;
      } catch {}
    }

    if (audio.src !== resolvedTarget) {
      audio.src = nextUrl;
    }
  }, []);

  const clearStallWatchdog = useCallback(() => {
    if (stallTimerRef.current) {
      clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const persistPosition = useCallback((explicitTime?: number) => {
    try {
      const timeToSave =
        typeof explicitTime === "number" && Number.isFinite(explicitTime) && explicitTime >= 0
          ? explicitTime
          : currentTimeRef.current;
      const json = serializeAudioState({
        surah: surahRef.current,
        reciterId: reciterIdRef.current,
        reciterNamespace: "mp3quran",
        currentTime: timeToSave,
        speed: speedRef.current,
        repeatMode: repeatModeRef.current,
        volume: volumeRef.current,
      });
      localStorage.setItem(GLOBAL_AUDIO_STORAGE_KEY, json);
      localStorage.setItem(LEGACY_STORAGE_KEYS.surah, String(surahRef.current));
      localStorage.setItem(LEGACY_STORAGE_KEYS.reciter, String(reciterIdRef.current));
      const chap = chaptersRef.current.find((c) => c.id === surahRef.current);
      saveContinueListening({
        surah: surahRef.current,
        surahName: chap?.nameSimple || `Surah ${surahRef.current}`,
        reciterId: reciterIdRef.current,
        time: timeToSave,
      });
    } catch {}
  }, []);

  const applyPendingSeek = useCallback((audio: HTMLAudioElement) => {
    const target = pendingSeekRef.current;
    if (target === null || !Number.isFinite(target) || target <= 0) {
      pendingSeekRef.current = null;
      return;
    }
    if (audio.readyState < 1) return;
    const clamped =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.min(target, Math.max(0, audio.duration - 0.25))
        : target;
    try {
      audio.currentTime = clamped;
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
    } catch {}
    if (Math.abs(audio.currentTime - clamped) <= 1.5) {
      pendingSeekRef.current = null;
    }
  }, []);

  const reloadAndRestore = useCallback(
    (audio: HTMLAudioElement, savedPos: number, autoplayAfter: boolean) => {
      clearStallWatchdog();
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      pendingSeekRef.current = savedPos > 0 ? savedPos : null;
      if (savedPos > 0) {
        currentTimeRef.current = savedPos;
      }
      shouldAutoPlayRef.current = autoplayAfter;
      try {
        audio.load();
      } catch {}
    },
    [clearStallWatchdog]
  );

  const startStallWatchdog = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || stallTimerRef.current) return;
    if (!isPlayingRef.current && !shouldAutoPlayRef.current) return;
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
      if (!el || (!isPlayingRef.current && !shouldAutoPlayRef.current)) return;
      if (typeof el.src === "string" && el.src.startsWith("blob:")) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (el.currentTime >= baseline + 0.25) return;

      const savedPos = pickResumeTime(
        el.currentTime,
        currentTimeRef.current,
        pendingSeekRef.current,
      );
      persistPosition(savedPos);

      const hiddenNow =
        typeof document !== "undefined" && document.visibilityState === "hidden";

      // Never destroy the OS background audio session with audio.load() on a
      // locked/hidden mobile screen unless the element has actually errored.
      if (!canReloadMediaElement(hiddenNow, Boolean(el.error), el.networkState)) {
        wasPlayingBeforeHiddenRef.current = !userPausedRef.current;
        void el.play().catch(() => {
          interruptedByNetworkRef.current = true;
        });
        return;
      }

      if (autoRetryCountRef.current < 3) {
        autoRetryCountRef.current += 1;
        reloadAndRestore(el, savedPos, true);
      } else {
        needsReloadRef.current = true;
        interruptedByNetworkRef.current = true;
        if (hiddenNow) {
          wasPlayingBeforeHiddenRef.current = !userPausedRef.current;
        }
        setIsPlaying(false);
        setError("Audio connection interrupted. Tap play or retry to continue from where you stopped.");
      }
    }, delayMs);
  }, [persistPosition, reloadAndRestore]);

  useEffect(() => {
    setMediaPlaybackActive("global-audio", isPlaying);
    return () => setMediaPlaybackActive("global-audio", false);
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      clearStallWatchdog();
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      const cached = nextSurahOfflineCacheRef.current;
      if (cached && cached.url.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(cached.url);
        } catch {}
        nextSurahOfflineCacheRef.current = null;
      }
    };
  }, [clearStallWatchdog]);

  // Available reciters from MP3Quran catalog
  const availableReciters = useMemo(() => {
    return reciters;
  }, [reciters]);

  const currentChapter = useMemo(() => {
    return chapters.find((c) => c.id === surah) || null;
  }, [chapters, surah]);

  const currentReciter = useMemo(() => {
    return availableReciters.find((r) => r.id === reciterId) || availableReciters[0] || null;
  }, [availableReciters, reciterId]);

  // Load catalogs on mount
  useEffect(() => {
    let active = true;

    fetch("/api/quran/chapters")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.chapters) && d.chapters.length > 0) {
          setChapters(d.chapters);
        } else if (active) {
          setChapters(
            SURAHS_META.map((s) => ({
              id: s.id,
              nameSimple: s.name_simple,
              nameArabic: s.name_arabic,
              meaning: s.name_english,
              versesCount: s.verses_count,
              available: true,
            }))
          );
        }
      })
      .catch(() => {
        // Fallback to static Surah metadata if offline
        if (active) {
          setChapters(
            SURAHS_META.map((s) => ({
              id: s.id,
              nameSimple: s.name_simple,
              nameArabic: s.name_arabic,
              meaning: s.name_english,
              versesCount: s.verses_count,
              available: true,
            }))
          );
        }
      });

    fetch("/api/listen/reciters")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.reciters) && d.reciters.length > 0) {
          setReciters(d.reciters);
          recitersRef.current = d.reciters;
        } else if (active) {
          setReciters(FALLBACK_LISTEN_RECITERS);
          recitersRef.current = FALLBACK_LISTEN_RECITERS;
        }
      })
      .catch(async () => {
        // Fallback to top offline reciters + any reciters saved in IndexedDB
        const offlineList = await listOfflineDownloads().catch(() => []);
        const merged = [...FALLBACK_LISTEN_RECITERS];
        const seenIds = new Set(merged.map((r) => r.id));
        for (const d of offlineList) {
          for (const rec of d.reciters || []) {
            if (rec.reciterId && !seenIds.has(rec.reciterId)) {
              seenIds.add(rec.reciterId);
              merged.push({
                id: rec.reciterId,
                name: rec.reciterName || `Reciter ${rec.reciterId}`,
                nameArabic: null,
                style: "Offline Saved",
              });
            }
          }
        }
        if (active) {
          setReciters(merged);
          recitersRef.current = merged;
        }
      })
      .finally(() => {
        if (active) {
          recitersLoadedRef.current = true;
          setRecitersLoaded(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Restore saved state paused on client mount
  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const raw = localStorage.getItem(GLOBAL_AUDIO_STORAGE_KEY);
      const parsed = parseSavedAudioState(raw);
      const hasUnified = raw !== null;

      const rawLegacySurah = localStorage.getItem(LEGACY_STORAGE_KEYS.surah);
      const rawLegacyReciter = localStorage.getItem(LEGACY_STORAGE_KEYS.reciter);
      const rawLegacySpeed = localStorage.getItem(LEGACY_STORAGE_KEYS.speed);
      const legacyRepeat = localStorage.getItem(LEGACY_STORAGE_KEYS.repeat) as RepeatMode;
      const rawLegacyVol = localStorage.getItem(LEGACY_STORAGE_KEYS.volume);

      const legacySurah = rawLegacySurah !== null && rawLegacySurah.trim() !== "" ? Number(rawLegacySurah) : NaN;
      const legacyReciter = rawLegacyReciter !== null && rawLegacyReciter.trim() !== "" ? Number(rawLegacyReciter) : NaN;
      const legacySpeed = rawLegacySpeed !== null && rawLegacySpeed.trim() !== "" ? Number(rawLegacySpeed) : NaN;
      const legacyVol = rawLegacyVol !== null && rawLegacyVol.trim() !== "" ? Number(rawLegacyVol) : NaN;

      const parsedReciter =
        parsed.reciterNamespace === "mp3quran"
          ? parsed.reciterId
          : mapLegacyReciterId(parsed.reciterId);
      const mappedLegacyReciter =
        Number.isInteger(legacyReciter) && legacyReciter > 0 ? legacyReciter : null;

      const finalSurah = hasUnified
        ? parsed.surah
        : Number.isInteger(legacySurah) && legacySurah >= 1 && legacySurah <= 114
          ? legacySurah
          : parsed.surah;

      const finalReciter = hasUnified
        ? parsedReciter > 0
          ? parsedReciter
          : mappedLegacyReciter ?? DEFAULT_LISTEN_RECITER_ID
        : mappedLegacyReciter ?? (parsedReciter > 0 ? parsedReciter : DEFAULT_LISTEN_RECITER_ID);

      const finalSpeed = hasUnified
        ? parsed.speed
        : ALLOWED_SPEEDS.includes(legacySpeed as any)
          ? (legacySpeed as PlaybackSpeed)
          : parsed.speed;

      const finalRepeat = hasUnified
        ? parsed.repeatMode
        : legacyRepeat === "surah" || legacyRepeat === "all" || legacyRepeat === "off"
          ? legacyRepeat
          : parsed.repeatMode;

      // Auto-heal volume === 0 caused by a previous bug where Number(null) evaluated to 0
      // when the user had never explicitly saved a volume preference.
      const rawFinalVol = hasUnified
        ? parsed.volume
        : Number.isFinite(legacyVol) && legacyVol >= 0 && legacyVol <= 1
          ? legacyVol
          : parsed.volume;
      const finalVol = rawFinalVol === 0 && rawLegacyVol === null ? 1 : rawFinalVol;

      surahRef.current = finalSurah;
      reciterIdRef.current = finalReciter;
      speedRef.current = finalSpeed;
      repeatModeRef.current = finalRepeat;
      volumeRef.current = finalVol;

      setSurah(finalSurah);
      setReciterId(finalReciter);
      setSpeedState(finalSpeed);
      setRepeatModeState(finalRepeat);
      setVolumeState(finalVol);

      if (parsed.currentTime > 0) {
        currentTimeRef.current = parsed.currentTime;
        pendingSeekRef.current = parsed.currentTime;
        setCurrentTime(parsed.currentTime);
      }
    } catch {}
    setRestored(true);
  }, []);

  // Fetch audio url whenever surah, reciter, or catalog readiness changes
  const fetchAudio = useCallback(async (surahNum: number, reciterNum: number) => {
    const seq = ++fetchSeqRef.current;
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    const targetKey = `${surahNum}_${reciterNum}`;
    if (
      loadedKeyRef.current === targetKey &&
      audioUrlRef.current &&
      (!isOffline || audioUrlRef.current.startsWith("blob:"))
    ) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // 1. Check offline storage first (strict reciter match online; allow any downloaded reciter fallback when offline)
      try {
        const fullOffline = await getOfflineFullAudio(surahNum, reciterNum, {
          allowAnyReciterFallback: isOffline,
        });
        if (seq !== fetchSeqRef.current) return;
        if (fullOffline?.audioUrl) {
          const resolvedOfflineReciter =
            fullOffline.sourceStore === "reader"
              ? readerToListenReciterId(fullOffline.reciterId)
              : fullOffline.reciterId;
          loadedKeyRef.current = `${surahNum}_${resolvedOfflineReciter}`;
          setAudioUrl(fullOffline.audioUrl);
          if (resolvedOfflineReciter > 0 && resolvedOfflineReciter !== reciterNum) {
            reciterIdRef.current = resolvedOfflineReciter;
            setReciterId(resolvedOfflineReciter);
          }
          setLoading(false);
          return;
        }
      } catch {}

      if (seq !== fetchSeqRef.current) return;

      // If offline and not saved locally, show clean informative message instead of remote CDN error
      if (isOffline) {
        loadedKeyRef.current = "";
        setError(`Surah ${surahNum} is not downloaded for offline listening. Connect to the internet or open a downloaded Surah.`);
        setAudioUrl(null);
        setIsPlaying(false);
        shouldAutoPlayRef.current = false;
        setLoading(false);
        return;
      }

      // 2. Direct MP3Quran CDN stream URL if reciter server is known (or in featured fallback list)
      let server =
        recitersRef.current.find((r) => r.id === reciterNum)?.server ??
        FALLBACK_LISTEN_RECITERS.find((r) => r.id === reciterNum)?.server;
      if (!server && reciterNum === DEFAULT_LISTEN_RECITER_ID) {
        server = "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/";
      }
      if (server) {
        const url = buildListenAudioUrl(server, surahNum);
        loadedKeyRef.current = targetKey;
        setAudioUrl(url);
        setLoading(false);
        return;
      }

      // 3. Wait for /api/listen/reciters catalog before deciding stream is unavailable
      // (Never query /api/quran/audio with low MP3Quran IDs 1..49 while catalog loads, as IDs collide!)
      if (!recitersLoadedRef.current) {
        return;
      }

      // 4. Only allow /api/quran/audio fallback for unambiguous IDs > 49 not present in the catalog
      if (reciterNum > 49) {
        const res = await fetch(`/api/quran/audio?surah=${surahNum}&reciter=${reciterNum}`);
        if (seq !== fetchSeqRef.current) return;
        if (res.ok) {
          const data = await res.json();
          if (seq !== fetchSeqRef.current) return;
          const url = typeof data?.audioUrl === "string" ? data.audioUrl : null;
          if (url) {
            loadedKeyRef.current = targetKey;
            setAudioUrl(url);
            setLoading(false);
            return;
          }
        }
      }
      throw new Error("Recitation stream for this reciter could not be loaded.");
    } catch (e) {
      if (seq !== fetchSeqRef.current) return;
      loadedKeyRef.current = "";
      setError(e instanceof Error ? e.message : "Failed to load audio stream.");
      setAudioUrl(null);
      setIsPlaying(false);
      shouldAutoPlayRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!restored) return;
    fetchAudio(surah, reciterId);
  }, [restored, surah, reciterId, recitersLoaded, reciters.length, fetchAudio]);

  // Prefetch next Surah offline blob URL while playing so lock-screen transitions are synchronous
  useEffect(() => {
    if (!restored || !isPlaying) return;
    const nextTarget = getNextSurah(surah, repeatMode);
    if (!nextTarget || nextTarget === surah) return;
    const targetReciter = reciterId;
    const cacheKey = `${nextTarget}_${targetReciter}`;
    if (nextSurahOfflineCacheRef.current?.key === cacheKey) return;

    let active = true;
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    getOfflineFullAudio(nextTarget, targetReciter, {
      allowAnyReciterFallback: isOffline,
    })
      .then((res) => {
        if (!active || !res?.audioUrl) return;
        const prev = nextSurahOfflineCacheRef.current;
        if (prev && prev.url !== audioUrlRef.current && prev.url.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(prev.url);
          } catch {}
        }
        nextSurahOfflineCacheRef.current = { key: cacheKey, url: res.audioUrl };
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [restored, isPlaying, surah, reciterId, repeatMode]);

  // Refresh audio source when offline storage changes (e.g. a Surah is downloaded)
  useEffect(() => {
    if (!restored) return;
    return subscribeOfflineStorage(() => {
      const currentUrl = audioUrlRef.current;
      if (currentUrl && currentUrl.startsWith("blob:")) return;
      if (isPlayingRef.current) return;
      loadedKeyRef.current = "";
      void fetchAudio(surahRef.current, reciterIdRef.current);
    });
  }, [restored, fetchAudio]);

  // Audio Playback Actions
  const play = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    userPausedRef.current = false;
    setError(null);
    autoRetryCountRef.current = 0;

    // If audio stream was cleared while offline, re-fetch stream URL and preserve resume offset
    if (!audioUrlRef.current) {
      const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
      pendingSeekRef.current = savedPos > 0 ? savedPos : null;
      if (savedPos > 0) {
        currentTimeRef.current = savedPos;
      }
      shouldAutoPlayRef.current = true;
      needsReloadRef.current = false;
      loadedKeyRef.current = "";
      await fetchAudio(surahRef.current, reciterIdRef.current);
      return;
    }

    syncAudioElementSrc(audio, audioUrlRef.current);
    const isBlobUrl = typeof audio.src === "string" && audio.src.startsWith("blob:");

    // When offline on a remote URL, check IndexedDB in case the Surah was downloaded offline
    if (typeof navigator !== "undefined" && !navigator.onLine && !isBlobUrl) {
      const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
      pendingSeekRef.current = savedPos > 0 ? savedPos : null;
      if (savedPos > 0) {
        currentTimeRef.current = savedPos;
      }
      shouldAutoPlayRef.current = true;
      needsReloadRef.current = false;
      loadedKeyRef.current = "";
      await fetchAudio(surahRef.current, reciterIdRef.current);
      return;
    }

    // If socket timed out while idle, or audio element is in an error/stale state on a remote stream, reload cleanly.
    // For blob: URLs, do not call audio.load() as that tears down the decoded blob buffer.
    if (
      !isBlobUrl &&
      (needsReloadRef.current ||
        audio.error ||
        audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE)
    ) {
      needsReloadRef.current = false;
      const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
      reloadAndRestore(audio, savedPos, true);
      return;
    }

    // Apply any queued seek position once metadata is available, or restore paused position if reset to 0
    if (audio.readyState >= 1) {
      if (pendingSeekRef.current !== null) {
        applyPendingSeek(audio);
      } else if (audio.currentTime < 0.5 && currentTimeRef.current > 1) {
        const clamped =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.min(currentTimeRef.current, Math.max(0, audio.duration - 0.25))
            : currentTimeRef.current;
        try {
          audio.currentTime = clamped;
        } catch {}
      }
    }

    // For local blob URLs: ensure browser has parsed headers before play() to prevent race conditions
    if (isBlobUrl && audio.readyState === 0) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 80);
        const onRdy = () => {
          clearTimeout(timer);
          audio.removeEventListener("loadedmetadata", onRdy);
          audio.removeEventListener("canplay", onRdy);
          resolve();
        };
        audio.addEventListener("loadedmetadata", onRdy, { once: true });
        audio.addEventListener("canplay", onRdy, { once: true });
      });
      if (pendingSeekRef.current !== null) {
        applyPendingSeek(audio);
      }
    }

    try {
      audio.playbackRate = speedRef.current;
      audio.volume = isMutedRef.current ? 0 : volumeRef.current;
      audio.muted = isMutedRef.current || volumeRef.current === 0;
      notifyAudioPlaybackStarted("global");
      await audio.play();
      interruptedByNetworkRef.current = false;
      setIsPlaying(true);
      setHasEverPlayed(true);
      setError(null);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : knownDurationRef.current;
      if (dur > 0) {
        lastPositionSyncRef.current = performance.now();
        safeSetPositionState(dur, audio.currentTime, speedRef.current);
      }
    } catch (err: any) {
      // Ignore AbortError caused by rapid clicks or navigation
      if (err?.name === "AbortError") {
        return;
      }

      // If playback failed due to a stale socket or offline drop on remote streams, preserve position cleanly
      if (!isBlobUrl) {
        const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
        persistPosition(savedPos);
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          pendingSeekRef.current = savedPos > 0 ? savedPos : null;
          interruptedByNetworkRef.current = true;
          needsReloadRef.current = true;
          setIsPlaying(false);
          setError("Connection lost — playback will resume from where you stopped once reconnected.");
          return;
        }
        reloadAndRestore(audio, savedPos, true);
        return;
      }

      // If still buffering, attach a one-time canplay listener
      if (audio.readyState < 2) {
        const onCanPlayOnce = async () => {
          audio.removeEventListener("canplay", onCanPlayOnce);
          try {
            if (pendingSeekRef.current !== null) {
              applyPendingSeek(audio);
            }
            notifyAudioPlaybackStarted("global");
            await audio.play();
            interruptedByNetworkRef.current = false;
            setIsPlaying(true);
            setHasEverPlayed(true);
            setError(null);
          } catch {
            setIsPlaying(false);
          }
        };
        audio.addEventListener("canplay", onCanPlayOnce, { once: true });
      } else {
        setIsPlaying(false);
        setError("Audio playback error occurred.");
      }
    }
  }, [applyPendingSeek, fetchAudio, persistPosition, reloadAndRestore]);

  const pause = useCallback(() => {
    clearStallWatchdog();
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    userPausedRef.current = true;
    interruptedByNetworkRef.current = false;
    wasPlayingBeforeHiddenRef.current = false;
    const audio = audioRef.current;
    let timeToSave = pickResumeTime(audio?.currentTime ?? 0, currentTimeRef.current, pendingSeekRef.current);
    if (audio) {
      if (Number.isFinite(audio.currentTime) && audio.currentTime > 0 && pendingSeekRef.current === null) {
        timeToSave = audio.currentTime;
        currentTimeRef.current = timeToSave;
        setCurrentTime(timeToSave);
      }
      audio.pause();
    }
    setIsPlaying(false);
    persistPosition(timeToSave);
  }, [clearStallWatchdog, persistPosition]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, play, pause]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!Number.isFinite(seconds)) return;
    const clamped = Math.max(0, seconds);
    currentTimeRef.current = clamped;
    setCurrentTime(clamped);
    if (audio && audio.readyState >= 1) {
      pendingSeekRef.current = null;
      audio.currentTime = clamped;
    } else {
      pendingSeekRef.current = clamped;
    }
    const dur = durationRef.current || knownDurationRef.current;
    if (dur > 0) {
      lastPositionSyncRef.current = performance.now();
      safeSetPositionState(dur, clamped, speedRef.current);
    }
    persistPosition(clamped);
  }, [persistPosition]);

  const setSpeed = useCallback((newSpeed: PlaybackSpeed) => {
    setSpeedState(newSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = newSpeed;
    }
    try {
      localStorage.setItem(LEGACY_STORAGE_KEYS.speed, String(newSpeed));
    } catch {}
  }, []);

  const cycleSpeed = useCallback(() => {
    const currentIndex = ALLOWED_SPEEDS.indexOf(speed);
    const nextIndex = (currentIndex + 1) % ALLOWED_SPEEDS.length;
    setSpeed(ALLOWED_SPEEDS[nextIndex]);
  }, [speed, setSpeed]);

  const setVolume = useCallback((newVolume: number) => {
    const clamped = Math.max(0, Math.min(1, newVolume));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
    try {
      localStorage.setItem(LEGACY_STORAGE_KEYS.volume, String(clamped));
    } catch {}
  }, []);

  const toggleMute = useCallback(() => {
    if (isMuted || volume === 0) {
      setIsMuted(false);
      const targetVol = volume > 0 ? volume : 1;
      if (volume === 0) {
        setVolumeState(targetVol);
        try {
          localStorage.setItem(LEGACY_STORAGE_KEYS.volume, String(targetVol));
        } catch {}
      }
      if (audioRef.current) {
        audioRef.current.muted = false;
        audioRef.current.volume = targetVol;
      }
    } else {
      setIsMuted(true);
      if (audioRef.current) {
        audioRef.current.muted = true;
      }
    }
  }, [isMuted, volume]);

  const setRepeatMode = useCallback((mode: RepeatMode) => {
    setRepeatModeState(mode);
    try {
      localStorage.setItem(LEGACY_STORAGE_KEYS.repeat, mode);
    } catch {}
  }, []);

  const cycleRepeat = useCallback(() => {
    const modes: RepeatMode[] = ["off", "surah", "all"];
    const nextIdx = (modes.indexOf(repeatMode) + 1) % modes.length;
    setRepeatMode(modes[nextIdx]);
  }, [repeatMode, setRepeatMode]);

  const transitionToSurahSync = useCallback(
    (targetSurah: number, autoPlay: boolean) => {
      clearStallWatchdog();
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      interruptedByNetworkRef.current = false;
      needsReloadRef.current = false;
      pendingSeekRef.current = null;
      knownDurationRef.current = 0;
      autoRetryCountRef.current = 0;

      const currentRec = reciterIdRef.current;
      const targetKey = `${targetSurah}_${currentRec}`;
      let syncUrl: string | null = null;
      if (nextSurahOfflineCacheRef.current?.key === targetKey) {
        syncUrl = nextSurahOfflineCacheRef.current.url;
        nextSurahOfflineCacheRef.current = null;
      } else if (typeof navigator === "undefined" || navigator.onLine) {
        syncUrl = resolveSyncListenUrl(
          targetSurah,
          currentRec,
          recitersRef.current,
          FALLBACK_LISTEN_RECITERS,
        );
      }

      surahRef.current = targetSurah;
      currentTimeRef.current = 0;
      setCurrentTime(0);
      try {
        localStorage.setItem(LEGACY_STORAGE_KEYS.surah, String(targetSurah));
      } catch {}

      const audio = audioRef.current;
      if (syncUrl && audio && autoPlay) {
        userPausedRef.current = false;
        loadedKeyRef.current = targetKey;
        audioUrlRef.current = syncUrl;
        shouldAutoPlayRef.current = false;
        syncAudioElementSrc(audio, syncUrl);
        audio.playbackRate = speedRef.current;
        audio.volume = isMutedRef.current ? 0 : volumeRef.current;
        notifyAudioPlaybackStarted("global");
        void audio.play().catch(() => {
          // If OS rejects immediate background play, preserve resume intent
          shouldAutoPlayRef.current = true;
          wasPlayingBeforeHiddenRef.current = !userPausedRef.current;
        });
        setAudioUrl(syncUrl);
        setSurah(targetSurah);
        return;
      }

      if (autoPlay) {
        userPausedRef.current = false;
      }
      shouldAutoPlayRef.current = autoPlay;
      setSurah(targetSurah);
    },
    [clearStallWatchdog, syncAudioElementSrc]
  );

  const nextSurah = useCallback(() => {
    const next = getNextSurah(surahRef.current, repeatModeRef.current);
    transitionToSurahSync(next, isPlayingRef.current);
  }, [transitionToSurahSync]);

  const prevSurah = useCallback(() => {
    const prev = getPrevSurah(surahRef.current, repeatModeRef.current);
    transitionToSurahSync(prev, isPlayingRef.current);
  }, [transitionToSurahSync]);

  const loadSurah = useCallback(
    (
      surahNum: number,
      newReciterId?: number,
      options?: {
        autoplay?: boolean;
        initialTime?: number;
        preserveIfSame?: boolean;
        reciterNamespace?: "mp3quran" | "legacy";
      }
    ) => {
      if (surahNum < 1 || surahNum > 114) return;
      const mappedReciter =
        newReciterId && newReciterId > 0
          ? options?.reciterNamespace === "legacy"
            ? readerToListenReciterId(newReciterId)
            : newReciterId
          : undefined;
      const targetReciter = mappedReciter ?? reciterIdRef.current;
      const sameTrack =
        surahNum === surahRef.current && targetReciter === reciterIdRef.current;

      let preservedSavedTime = 0;
      if (options?.preserveIfSame && options.initialTime === undefined) {
        try {
          const saved = parseSavedAudioState(localStorage.getItem(GLOBAL_AUDIO_STORAGE_KEY));
          if (saved.surah === surahNum && saved.currentTime > 0) {
            preservedSavedTime = saved.currentTime;
          }
        } catch {}
      }

      if (sameTrack) {
        const targetPos =
          options?.initialTime !== undefined &&
          Number.isFinite(options.initialTime) &&
          options.initialTime > 0
            ? options.initialTime
            : options?.preserveIfSame
              ? currentTimeRef.current === 0 && preservedSavedTime > 0
                ? preservedSavedTime
                : undefined
              : 0;
        if (targetPos !== undefined && (targetPos > 0 || !options?.preserveIfSame)) {
          seek(targetPos);
        }
        if (options?.autoplay && !isPlayingRef.current) {
          play();
        }
        return;
      }

      clearStallWatchdog();
      loadedKeyRef.current = "";
      knownDurationRef.current = 0;
      const nextTime =
        options?.initialTime !== undefined &&
        Number.isFinite(options.initialTime) &&
        options.initialTime > 0
          ? options.initialTime
          : preservedSavedTime;
      pendingSeekRef.current = nextTime > 0 ? nextTime : null;
      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);

      surahRef.current = surahNum;
      if (mappedReciter) {
        reciterIdRef.current = mappedReciter;
      }

      // Start playback synchronously inside the user click gesture when online and a direct URL is known
      const audio = audioRef.current;
      const syncUrl =
        options?.autoplay && (typeof navigator === "undefined" || navigator.onLine)
          ? resolveSyncListenUrl(
              surahNum,
              targetReciter,
              recitersRef.current,
              FALLBACK_LISTEN_RECITERS
            )
          : null;

      if (syncUrl && audio && options?.autoplay) {
        userPausedRef.current = false;
        loadedKeyRef.current = `${surahNum}_${targetReciter}`;
        audioUrlRef.current = syncUrl;
        shouldAutoPlayRef.current = false;
        setError(null);
        syncAudioElementSrc(audio, syncUrl);
        audio.playbackRate = speedRef.current;
        audio.volume = isMutedRef.current ? 0 : volumeRef.current;
        audio.muted = isMutedRef.current || volumeRef.current === 0;
        notifyAudioPlaybackStarted("global");
        void audio
          .play()
          .then(() => {
            interruptedByNetworkRef.current = false;
            setIsPlaying(true);
            setHasEverPlayed(true);
            setError(null);
          })
          .catch((err: any) => {
            if (err?.name === "AbortError") return;
            shouldAutoPlayRef.current = true;
          });
        setAudioUrl(syncUrl);
      } else if (options?.autoplay) {
        userPausedRef.current = false;
        shouldAutoPlayRef.current = true;
      }

      setSurah(surahNum);
      if (mappedReciter) {
        setReciterId(mappedReciter);
        try {
          localStorage.setItem(LEGACY_STORAGE_KEYS.reciter, String(mappedReciter));
        } catch {}
      }
      try {
        localStorage.setItem(LEGACY_STORAGE_KEYS.surah, String(surahNum));
        localStorage.setItem(
          GLOBAL_AUDIO_STORAGE_KEY,
          serializeAudioState({
            surah: surahNum,
            reciterId: targetReciter,
            reciterNamespace: "mp3quran",
            currentTime: nextTime,
            speed: speedRef.current,
            repeatMode: repeatModeRef.current,
            volume: volumeRef.current,
          })
        );
      } catch {}
    },
    [play, seek, clearStallWatchdog, syncAudioElementSrc]
  );

  const selectReciter = useCallback((newReciterId: number) => {
    if (!newReciterId || newReciterId <= 0) return;
    clearStallWatchdog();
    loadedKeyRef.current = "";
    knownDurationRef.current = 0;
    shouldAutoPlayRef.current = isPlaying;
    reciterIdRef.current = newReciterId;
    setReciterId(newReciterId);
    try {
      localStorage.setItem(LEGACY_STORAGE_KEYS.reciter, String(newReciterId));
      localStorage.setItem(
        GLOBAL_AUDIO_STORAGE_KEY,
        serializeAudioState({
          surah: surahRef.current,
          reciterId: newReciterId,
          reciterNamespace: "mp3quran",
          currentTime: currentTimeRef.current,
          speed: speedRef.current,
          repeatMode: repeatModeRef.current,
          volume: volumeRef.current,
        })
      );
    } catch {}
  }, [isPlaying, clearStallWatchdog]);

  const stop = useCallback(() => {
    pause();
    userPausedRef.current = true;
    interruptedByNetworkRef.current = false;
    needsReloadRef.current = false;
    pendingSeekRef.current = null;
    setHasEverPlayed(false);
    currentTimeRef.current = 0;
    setCurrentTime(0);
  }, [pause]);

  const retry = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    userPausedRef.current = false;
    const audio = audioRef.current;
    const savedPos = pickResumeTime(audio?.currentTime ?? 0, currentTimeRef.current, pendingSeekRef.current);
    pendingSeekRef.current = savedPos > 0 ? savedPos : null;
    if (savedPos > 0) {
      currentTimeRef.current = savedPos;
    }
    setError(null);
    autoRetryCountRef.current = 0;
    interruptedByNetworkRef.current = false;
    needsReloadRef.current = false;

    const url = audioUrlRef.current;
    if (audio && url && !url.startsWith("blob:")) {
      reloadAndRestore(audio, savedPos, true);
      return;
    }

    loadedKeyRef.current = "";
    shouldAutoPlayRef.current = true;
    fetchAudio(surah, reciterId);
  }, [surah, reciterId, fetchAudio, reloadAndRestore]);

  const setSleepTimer = useCallback(
    (minutes: number | null) => {
      if (sleepTimerIdRef.current) {
        clearTimeout(sleepTimerIdRef.current);
        sleepTimerIdRef.current = null;
      }

      setSleepTimerMinutes(minutes);

      if (minutes && minutes > 0) {
        sleepTimerIdRef.current = setTimeout(() => {
          pause();
          setSleepTimerMinutes(null);
        }, minutes * 60 * 1000);
      }
    },
    [pause]
  );

  // Single-Audio Rule: Pause if another player begins playing
  useEffect(() => {
    return registerAudioPlayback("global", () => {
      pause();
    });
  }, [pause]);

  // Handle Autoplay when new audioUrl loads
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    syncAudioElementSrc(audio, audioUrl);
    if (!audioUrl) return;

    audio.playbackRate = speed;
    audio.volume = isMuted ? 0 : volume;
    audio.muted = isMuted || volume === 0;

    if (shouldAutoPlayRef.current) {
      shouldAutoPlayRef.current = false;
      play();
    }
  }, [audioUrl, speed, volume, isMuted, play, syncAudioElementSrc]);

  // Audio Event Handlers
  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const nowTime = audio.currentTime;
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    if (
      shouldIgnoreZeroTimeUpdate(nowTime, currentTimeRef.current, {
        pendingSeek: pendingSeekRef.current,
        needsReload: needsReloadRef.current,
        hasError: Boolean(audio.error),
        isOffline,
      })
    ) {
      return;
    }
    if (pendingSeekRef.current !== null && Math.abs(nowTime - pendingSeekRef.current) <= 2) {
      pendingSeekRef.current = null;
    }
    if (nowTime > 0) {
      clearStallWatchdog();
    }
    currentTimeRef.current = nowTime;
    const now = performance.now();
    // Sync OS lock-screen position at most every 10s so Media Session stays stable
    const activeDur =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : knownDurationRef.current;
    if (
      isPlayingRef.current &&
      activeDur > 0 &&
      shouldSyncPositionState(lastPositionSyncRef.current, now)
    ) {
      lastPositionSyncRef.current = now;
      safeSetPositionState(activeDur, nowTime, speedRef.current);
    }
    // Throttle React state update to at most once per 250ms (4 fps) to prevent mobile re-render storms
    if (now - lastTimeUpdateRef.current >= 250) {
      lastTimeUpdateRef.current = now;
      setCurrentTime(nowTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      const dur = audioRef.current.duration || 0;
      if (Number.isFinite(dur) && dur > 0) {
        knownDurationRef.current = Math.max(knownDurationRef.current, dur);
      }
      setDuration(dur);
      audioRef.current.playbackRate = speed;
      audioRef.current.volume = isMuted ? 0 : volume;
      applyPendingSeek(audioRef.current);
    }
  };

  const handleDurationChange = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      knownDurationRef.current = Math.max(knownDurationRef.current, audio.duration);
      setDuration(audio.duration);
      applyPendingSeek(audio);
    }
  };

  const handleSeeked = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (pendingSeekRef.current !== null && Math.abs(audio.currentTime - pendingSeekRef.current) <= 1.5) {
      pendingSeekRef.current = null;
    }
  };

  const handlePlaying = () => {
    clearStallWatchdog();
    needsReloadRef.current = false;
    autoRetryCountRef.current = 0;
    if (audioRef.current && pendingSeekRef.current !== null) {
      applyPendingSeek(audioRef.current);
    }
    setIsPlaying(true);
  };

  const handleWaiting = () => {
    if (isPlayingRef.current || shouldAutoPlayRef.current) {
      startStallWatchdog();
    }
  };

  const handleCanPlay = () => {
    if (audioRef.current) {
      applyPendingSeek(audioRef.current);
    }
    if (shouldAutoPlayRef.current) {
      shouldAutoPlayRef.current = false;
      play();
    }
  };

  const handleEnded = () => {
    clearStallWatchdog();
    const audio = audioRef.current;
    const isBlobUrl = typeof audio?.src === "string" && audio.src.startsWith("blob:");

    // Guard against premature `ended` fired by a dropped HTTP stream before the end of the Surah
    if (
      audio &&
      isPrematureTrackEnd(audio.currentTime, audio.duration, knownDurationRef.current, isBlobUrl)
    ) {
      const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
      persistPosition(savedPos);
      pendingSeekRef.current = savedPos > 0 ? savedPos : null;
      currentTimeRef.current = savedPos;
      setCurrentTime(savedPos);

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        interruptedByNetworkRef.current = true;
        needsReloadRef.current = true;
        setIsPlaying(false);
        setError("Connection lost — playback will resume from where you stopped once reconnected.");
        return;
      }

      if (autoRetryCountRef.current < 3) {
        autoRetryCountRef.current += 1;
        reloadAndRestore(audio, savedPos, true);
        return;
      }

      needsReloadRef.current = true;
      interruptedByNetworkRef.current = true;
      setIsPlaying(false);
      setError("Audio stream stopped early. Tap play or retry to continue from where you stopped.");
      return;
    }

    const transition = computeTrackEndTransition(surah, repeatMode);
    if (transition.action === "replay") {
      if (audioRef.current) {
        userPausedRef.current = false;
        audioRef.current.currentTime = 0;
        currentTimeRef.current = 0;
        setCurrentTime(0);
        notifyAudioPlaybackStarted("global");
        void audioRef.current.play().catch(() => {
          play();
        });
      }
    } else if (transition.action === "advance") {
      transitionToSurahSync(transition.nextSurah, true);
    } else {
      setIsPlaying(false);
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }
  };

  // Throttled position saving to localStorage (every 5 seconds)
  useEffect(() => {
    if (!hasEverPlayed) return;

    const interval = setInterval(() => {
      try {
        const timeToSave = currentTimeRef.current;
        const json = serializeAudioState({
          surah,
          reciterId,
          reciterNamespace: "mp3quran",
          currentTime: timeToSave,
          speed,
          repeatMode,
          volume,
        });
        localStorage.setItem(GLOBAL_AUDIO_STORAGE_KEY, json);

        // Save continue listening card in library
        const chap = chapters.find((c) => c.id === surah);
        saveContinueListening({
          surah,
          surahName: chap?.nameSimple || `Surah ${surah}`,
          reciterId,
          time: timeToSave,
        });
      } catch {}
    }, 5000);

    return () => clearInterval(interval);
  }, [surah, reciterId, speed, repeatMode, volume, hasEverPlayed, chapters]);

  // Save on pagehide / beforeunload
  useEffect(() => {
    const handleBeforeUnload = () => {
      try {
        const json = serializeAudioState({
          surah,
          reciterId,
          reciterNamespace: "mp3quran",
          currentTime: currentTimeRef.current,
          speed,
          repeatMode,
          volume,
        });
        localStorage.setItem(GLOBAL_AUDIO_STORAGE_KEY, json);
      } catch {}
    };

    window.addEventListener("pagehide", handleBeforeUnload);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", handleBeforeUnload);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [surah, reciterId, speed, repeatMode, volume]);

  // Media Session API Integration (split to avoid metadata/handler thrashing every 250ms)
  const mediaHandlersRef = useRef({ play, pause, prevSurah, nextSurah, seek });
  mediaHandlersRef.current = { play, pause, prevSurah, nextSurah, seek };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!isPlaying && !hasEverPlayed) return;
    const activeSource = getCurrentAudioSource();
    if (!isPlaying && activeSource && activeSource !== "global") return;

    if (isPlaying || activeSource === "global") {
      const chap = currentChapter;
      const rec = currentReciter;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: chap ? `${chap.id}. ${chap.nameSimple} (${chap.nameArabic})` : `Surah ${surah}`,
          artist: rec ? rec.name : "Aayah Studio Reciter",
          album: "Aayah Studio",
          artwork: resolveMediaArtwork(),
        });
      } catch {}
    }
  }, [
    hasEverPlayed,
    isPlaying,
    surah,
    reciterId,
    currentChapter?.id,
    currentChapter?.nameSimple,
    currentChapter?.nameArabic,
    currentReciter?.name,
  ]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!isPlaying && !hasEverPlayed) return;
    const activeSource = getCurrentAudioSource();
    if (!isPlaying && activeSource && activeSource !== "global") return;

    if (isPlaying || activeSource === "global") {
      try {
        navigator.mediaSession.setActionHandler("play", () => mediaHandlersRef.current.play());
        navigator.mediaSession.setActionHandler("pause", () => mediaHandlersRef.current.pause());
        navigator.mediaSession.setActionHandler("previoustrack", () => mediaHandlersRef.current.prevSurah());
        navigator.mediaSession.setActionHandler("nexttrack", () => mediaHandlersRef.current.nextSurah());
        navigator.mediaSession.setActionHandler("seekto", (details) => {
          if (details.seekTime !== undefined) mediaHandlersRef.current.seek(details.seekTime);
        });
        navigator.mediaSession.setActionHandler("seekbackward", (details) => {
          const offset = details.seekOffset || 10;
          mediaHandlersRef.current.seek(Math.max(0, currentTimeRef.current - offset));
        });
        navigator.mediaSession.setActionHandler("seekforward", (details) => {
          const offset = details.seekOffset || 10;
          const maxDur = durationRef.current || knownDurationRef.current || Infinity;
          mediaHandlersRef.current.seek(Math.min(maxDur, currentTimeRef.current + offset));
        });
      } catch {}
    }
  }, [hasEverPlayed, isPlaying]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!isPlaying && !hasEverPlayed) return;
    const activeSource = getCurrentAudioSource();
    if (!isPlaying && activeSource && activeSource !== "global") return;

    if (isPlaying || navigator.mediaSession.playbackState === "playing") {
      try {
        navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
      } catch {}
    }
  }, [hasEverPlayed, isPlaying]);

  useEffect(() => {
    if (!hasEverPlayed) return;
    const activeSource = getCurrentAudioSource();
    if (!isPlaying && activeSource && activeSource !== "global") return;
    if (duration > 0) {
      lastPositionSyncRef.current = performance.now();
      safeSetPositionState(duration, currentTimeRef.current, speed);
    }
  }, [hasEverPlayed, isPlaying, surah, duration, speed]);

  const value = useMemo(
    () => ({
      surah,
      reciterId,
      isPlaying,
      hasEverPlayed,
      currentTime,
      duration,
      loading,
      error,
      speed,
      volume,
      isMuted,
      repeatMode,
      sleepTimerMinutes,
      currentChapter,
      currentReciter,
      chapters,
      availableReciters,
      audioUrl,
      play,
      pause,
      togglePlay,
      seek,
      nextSurah,
      prevSurah,
      setSpeed,
      cycleSpeed,
      setVolume,
      toggleMute,
      setRepeatMode,
      cycleRepeat,
      setSleepTimer,
      loadSurah,
      selectReciter,
      retry,
      stop,
    }),
    [
      surah,
      reciterId,
      isPlaying,
      hasEverPlayed,
      currentTime,
      duration,
      loading,
      error,
      speed,
      volume,
      isMuted,
      repeatMode,
      sleepTimerMinutes,
      currentChapter,
      currentReciter,
      chapters,
      availableReciters,
      audioUrl,
      play,
      pause,
      togglePlay,
      seek,
      nextSurah,
      prevSurah,
      setSpeed,
      cycleSpeed,
      setVolume,
      toggleMute,
      setRepeatMode,
      cycleRepeat,
      setSleepTimer,
      loadSurah,
      selectReciter,
      retry,
      stop,
    ]
  );

  const handleAudioStalled = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const isBlobUrl = typeof audio.src === "string" && audio.src.startsWith("blob:");
    if (isBlobUrl) return;
    const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
    if (savedPos > 0) {
      currentTimeRef.current = savedPos;
    }
    persistPosition(savedPos);
    if (isPlayingRef.current || shouldAutoPlayRef.current) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        needsReloadRef.current = true;
        interruptedByNetworkRef.current = true;
      } else {
        startStallWatchdog();
      }
    }
  }, [persistPosition, startStallWatchdog]);

  const handleAudioError = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;

    const mediaErr = audio.error;
    // 1. Ignore MEDIA_ERR_ABORTED (code 1) - e.g. normal navigation, pause, or source swap
    if (mediaErr && mediaErr.code === 1) {
      return;
    }

    const savedPos = pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current);
    if (savedPos > 0) {
      pendingSeekRef.current = savedPos;
      currentTimeRef.current = savedPos;
    }
    persistPosition(savedPos);

    // 2. If offline, preserve position and resume cleanly when connection returns (do not burn retry attempts)
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      interruptedByNetworkRef.current = isPlayingRef.current || shouldAutoPlayRef.current;
      needsReloadRef.current = true;
      setIsPlaying(false);
      if (interruptedByNetworkRef.current) {
        setError("Connection lost — playback will resume from where you stopped once reconnected.");
      }
      return;
    }

    // 3. If audio was idle/not actively playing (e.g. idle socket closed while user was on video feed):
    // Do NOT display an error banner to the user. Simply mark that it needs a reload when play is called.
    if (!isPlayingRef.current && !shouldAutoPlayRef.current) {
      needsReloadRef.current = true;
      return;
    }

    const isHidden =
      typeof document !== "undefined" && document.visibilityState === "hidden";

    // 4. If actively playing, attempt delayed automatic recovery before surfacing error to user
    if (autoRetryCountRef.current < 2) {
      const attempt = autoRetryCountRef.current + 1;
      autoRetryCountRef.current = attempt;
      if (isHidden && !userPausedRef.current) {
        wasPlayingBeforeHiddenRef.current = true;
        interruptedByNetworkRef.current = true;
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        const el = audioRef.current;
        if (!el) return;
        const pos = pickResumeTime(el.currentTime, currentTimeRef.current, pendingSeekRef.current);
        reloadAndRestore(el, pos, true);
      }, attempt === 1 ? 800 : 1800);
      return;
    }

    // 5. True unrecoverable error after retries (keep saved position for manual retry / reconnect)
    needsReloadRef.current = true;
    interruptedByNetworkRef.current = true;
    if (isHidden && !userPausedRef.current) {
      wasPlayingBeforeHiddenRef.current = true;
    }
    setError("Audio connection interrupted. Tap play or retry to continue from where you stopped.");
    setIsPlaying(false);
  }, [audioUrl, persistPosition, reloadAndRestore]);

  // Visibility change persistence & return recovery (e.g. mobile tab switch / screen lock)
  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibilityChange = () => {
      const audio = audioRef.current;
      const isBlobUrl = typeof audio?.src === "string" && audio.src.startsWith("blob:");

      if (document.visibilityState === "hidden") {
        wasPlayingBeforeHiddenRef.current =
          (isPlayingRef.current || shouldAutoPlayRef.current) && !userPausedRef.current;
        const savedPos = pickResumeTime(
          audio?.currentTime ?? 0,
          currentTimeRef.current,
          pendingSeekRef.current
        );
        if (savedPos > 0) {
          currentTimeRef.current = savedPos;
        }
        persistPosition(savedPos);
        return;
      }

      if (document.visibilityState === "visible" && audio) {
        // Audio continued playing smoothly in the background/lock screen — do not disturb it
        if (!audio.paused) {
          wasPlayingBeforeHiddenRef.current = false;
          return;
        }

        const savedPos = pickResumeTime(
          audio.currentTime,
          currentTimeRef.current,
          pendingSeekRef.current
        );

        if (
          (wasPlayingBeforeHiddenRef.current || interruptedByNetworkRef.current) &&
          !userPausedRef.current
        ) {
          wasPlayingBeforeHiddenRef.current = false;
          interruptedByNetworkRef.current = false;

          if (isBlobUrl) {
            void play();
            return;
          }

          if (typeof navigator === "undefined" || navigator.onLine) {
            const healthyBuffered =
              !audio.error &&
              !needsReloadRef.current &&
              audio.readyState >= 2 &&
              (savedPos <= 1 || audio.currentTime >= 0.5);

            if (healthyBuffered) {
              notifyAudioPlaybackStarted("global");
              audio
                .play()
                .then(() => {
                  setIsPlaying(true);
                  setHasEverPlayed(true);
                  setError(null);
                })
                .catch(() => {
                  needsReloadRef.current = false;
                  reloadAndRestore(audio, savedPos, true);
                });
            } else {
              if (savedPos > 1) {
                pendingSeekRef.current = savedPos;
              }
              needsReloadRef.current = false;
              reloadAndRestore(audio, savedPos, true);
            }
          }
          return;
        }

        if (!isBlobUrl && savedPos > 1 && (audio.currentTime < 0.5 || Boolean(audio.error))) {
          pendingSeekRef.current = savedPos;
          needsReloadRef.current = true;
        }
        wasPlayingBeforeHiddenRef.current = false;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [persistPosition, reloadAndRestore, play]);

  // Network disconnect / reconnect recovery
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOffline = () => {
      clearStallWatchdog();
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      const audio = audioRef.current;
      const isBlobUrl = typeof audio?.src === "string" && audio.src.startsWith("blob:");
      if (isBlobUrl) return;

      const savedPos = pickResumeTime(
        audio?.currentTime ?? 0,
        currentTimeRef.current,
        pendingSeekRef.current
      );
      if (savedPos > 0) {
        pendingSeekRef.current = savedPos;
        currentTimeRef.current = savedPos;
      }
      persistPosition(savedPos);

      needsReloadRef.current = true;
      if (isPlayingRef.current || shouldAutoPlayRef.current) {
        interruptedByNetworkRef.current = true;
      }
    };

    const handleOnline = () => {
      const audio = audioRef.current;
      const shouldResume = interruptedByNetworkRef.current;
      if (!shouldResume && !needsReloadRef.current && audioUrlRef.current) {
        return;
      }

      const savedPos = pickResumeTime(
        audio?.currentTime ?? 0,
        currentTimeRef.current,
        pendingSeekRef.current
      );
      pendingSeekRef.current = savedPos > 0 ? savedPos : null;
      if (savedPos > 0) {
        currentTimeRef.current = savedPos;
      }
      autoRetryCountRef.current = 0;
      interruptedByNetworkRef.current = false;
      setError(null);

      if (!audioUrlRef.current) {
        shouldAutoPlayRef.current = shouldResume;
        loadedKeyRef.current = "";
        fetchAudio(surahRef.current, reciterIdRef.current);
        return;
      }

      const isBlobUrl = typeof audio?.src === "string" && audio.src.startsWith("blob:");
      if (audio && !isBlobUrl && (shouldResume || audio.error || needsReloadRef.current)) {
        needsReloadRef.current = false;
        reloadAndRestore(audio, savedPos, shouldResume);
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [clearStallWatchdog, fetchAudio, persistPosition, reloadAndRestore]);

  return (
    <GlobalAudioContext.Provider value={value}>
      {children}
      {/* Single persistent audio element in root */}
      <audio
        ref={audioRef}
        preload={hasEverPlayed || isPlaying ? "auto" : "metadata"}
        playsInline
        data-duration={duration}
        data-current-time={currentTime}
        data-paused={!isPlaying}
        data-error={error || ""}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={handleDurationChange}
        onSeeked={handleSeeked}
        onCanPlay={handleCanPlay}
        onPlaying={handlePlaying}
        onWaiting={handleWaiting}
        onEnded={handleEnded}
        onPlay={() => {
          userPausedRef.current = false;
          setIsPlaying(true);
        }}
        onPause={() => {
          clearStallWatchdog();
          setIsPlaying(false);
          const audio = audioRef.current;
          if (
            typeof document !== "undefined" &&
            document.visibilityState === "hidden" &&
            !userPausedRef.current &&
            audio &&
            !audio.ended
          ) {
            wasPlayingBeforeHiddenRef.current = true;
          }
          if (audio && (audio.currentTime > 0 || currentTimeRef.current > 0)) {
            persistPosition(
              pickResumeTime(audio.currentTime, currentTimeRef.current, pendingSeekRef.current)
            );
          }
        }}
        onStalled={handleAudioStalled}
        onError={handleAudioError}
      />
    </GlobalAudioContext.Provider>
  );
}
