"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
} from "lucide-react";
import {
  estimateSpokenDurationSeconds,
  extractSpokenSegmentsFromLexical,
  formatSpokenDuration,
  pickBestSpeechVoice,
} from "@/lib/blog/speech";
import {
  notifyAudioPlaybackStarted,
  registerAudioPlayback,
} from "@/lib/audio/single-audio";
import { setMediaPlaybackActive } from "@/lib/app/session-policy";

const RATE_STORAGE_KEY = "qcs-blog-tts-rate";
const VOICE_STORAGE_KEY = "qcs-blog-tts-voice";
const SPEEDS = [0.85, 1, 1.25, 1.5] as const;

interface BlogAudioPlayerProps {
  title: string;
  excerpt: string;
  content: unknown;
  readingTimeMinutes: number;
}

export function BlogAudioPlayer({
  title,
  excerpt,
  content,
  readingTimeMinutes,
}: BlogAudioPlayerProps) {
  const segments = useMemo(
    () => extractSpokenSegmentsFromLexical(title, excerpt, content),
    [title, excerpt, content]
  );

  const [supported, setSupported] = useState<boolean>(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>("");
  const [rate, setRate] = useState<number>(1);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [announcement, setAnnouncement] = useState<string>("");
  const [playbackNotice, setPlaybackNotice] = useState<string>("");

  const playTokenRef = useRef<number>(0);
  const statusRef = useRef(status);
  statusRef.current = status;
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const selectedVoiceURIRef = useRef(selectedVoiceURI);
  selectedVoiceURIRef.current = selectedVoiceURI;
  const voicesRef = useRef<SpeechSynthesisVoice[]>(voices);
  voicesRef.current = voices;
  const playButtonRef = useRef<HTMLButtonElement | null>(null);
  const autoTriggeredRef = useRef<boolean>(false);

  const totalSeconds = useMemo(
    () => estimateSpokenDurationSeconds(segments, rate),
    [segments, rate]
  );

  // Sync media playback state for session policies
  useEffect(() => {
    setMediaPlaybackActive("blog-audio", status === "playing");
    return () => setMediaPlaybackActive("blog-audio", false);
  }, [status]);

  // Detect SpeechSynthesis support, saved prefs, and available system voices
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSupported(false);
      return;
    }

    try {
      const savedRate = Number(localStorage.getItem(RATE_STORAGE_KEY));
      if (SPEEDS.includes(savedRate as (typeof SPEEDS)[number])) {
        setRate(savedRate);
        rateRef.current = savedRate;
      }
      const savedVoice = localStorage.getItem(VOICE_STORAGE_KEY);
      if (savedVoice) {
        setSelectedVoiceURI(savedVoice);
        selectedVoiceURIRef.current = savedVoice;
      }
    } catch {}

    const synth = window.speechSynthesis;
    const syncVoices = () => {
      const list = synth.getVoices();
      if (list.length > 0) {
        setVoices(list);
        voicesRef.current = list;
      }
    };

    syncVoices();
    synth.addEventListener?.("voiceschanged", syncVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", syncVoices);
    };
  }, []);

  const stopSpeech = useCallback((resetIndex = false) => {
    playTokenRef.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setStatus("idle");
    if (resetIndex) {
      currentIndexRef.current = 0;
      setCurrentIndex(0);
    }
  }, []);

  const pauseSpeech = useCallback(() => {
    if (statusRef.current !== "playing") return;
    playTokenRef.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setStatus("paused");
    setAnnouncement(`Paused at part ${currentIndexRef.current + 1} of ${segments.length}`);
  }, [segments.length]);

  const speakFromIndex = useCallback(
    (index: number) => {
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        segments.length === 0
      ) {
        return;
      }

      const clamped = Math.max(0, Math.min(segments.length - 1, index));
      const token = ++playTokenRef.current;
      const synth = window.speechSynthesis;
      const wasBusy = Boolean(synth.speaking || synth.pending);

      if (wasBusy) {
        try {
          synth.cancel();
        } catch {}
      }

      setPlaybackNotice("");
      notifyAudioPlaybackStarted("blog");
      currentIndexRef.current = clamped;
      setCurrentIndex(clamped);
      setStatus("playing");
      setAnnouncement(`Playing part ${clamped + 1} of ${segments.length}`);

      const runSegment = (idx: number) => {
        if (token !== playTokenRef.current) return;
        if (idx >= segments.length) {
          setStatus("idle");
          currentIndexRef.current = 0;
          setCurrentIndex(0);
          setAnnouncement("Finished reading article aloud.");
          return;
        }

        currentIndexRef.current = idx;
        setCurrentIndex(idx);
        const seg = segments[idx];
        const utterance = new SpeechSynthesisUtterance(seg.text);
        utterance.lang = seg.lang;
        utterance.rate = rateRef.current;

        const chosenVoice = pickBestSpeechVoice(
          voicesRef.current.length ? voicesRef.current : synth.getVoices(),
          seg.lang,
          selectedVoiceURIRef.current
        );
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }

        const startedAt = Date.now();
        let didStart = false;

        utterance.onstart = () => {
          if (token !== playTokenRef.current) return;
          didStart = true;
        };

        utterance.onend = () => {
          if (token !== playTokenRef.current) return;
          if (!didStart && Date.now() - startedAt < 100) {
            setStatus("paused");
            setPlaybackNotice(
              "Audio voice could not start automatically in this browser. Try selecting a different voice or checking your device audio output."
            );
            setAnnouncement("Audio narration paused.");
            return;
          }
          runSegment(idx + 1);
        };

        utterance.onerror = (event) => {
          if (token !== playTokenRef.current) return;
          if (event?.error === "canceled" || event?.error === "interrupted") {
            return;
          }
          setStatus("paused");
          setPlaybackNotice(
            "Unable to start speech narration with the selected voice. Try another voice or browser."
          );
          setAnnouncement("Audio narration paused.");
        };

        try {
          if (synth.paused) {
            synth.resume();
          }
          synth.speak(utterance);
        } catch {
          if (token === playTokenRef.current) {
            setStatus("paused");
          }
        }
      };

      if (wasBusy) {
        window.setTimeout(() => runSegment(clamped), 40);
      } else {
        runSegment(clamped);
      }
    },
    [segments]
  );

  // Register with app-wide single-audio coordinator & clean up on leave
  useEffect(() => {
    const unregister = registerAudioPlayback("blog", () => {
      if (statusRef.current === "playing") {
        pauseSpeech();
      }
    });

    const handlePageHide = () => stopSpeech(false);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      unregister();
      window.removeEventListener("pagehide", handlePageHide);
      stopSpeech(false);
    };
  }, [pauseSpeech, stopSpeech]);

  // Support deep link `/blog/<slug>?listen=1#listen-player`
  useEffect(() => {
    if (autoTriggeredRef.current || typeof window === "undefined" || segments.length === 0) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("listen") === "1") {
      autoTriggeredRef.current = true;
      playButtonRef.current?.focus();
      if ("speechSynthesis" in window) {
        speakFromIndex(0);
      }
    }
  }, [segments.length, speakFromIndex]);

  const handleTogglePlay = () => {
    if (status === "playing") {
      pauseSpeech();
    } else {
      speakFromIndex(currentIndexRef.current);
    }
  };

  const handlePrev = () => {
    const prevIdx = Math.max(0, currentIndexRef.current - 1);
    if (statusRef.current === "playing") {
      speakFromIndex(prevIdx);
    } else {
      currentIndexRef.current = prevIdx;
      setCurrentIndex(prevIdx);
      setAnnouncement(`Moved to part ${prevIdx + 1} of ${segments.length}`);
    }
  };

  const handleNext = () => {
    const nextIdx = Math.min(segments.length - 1, currentIndexRef.current + 1);
    if (statusRef.current === "playing") {
      speakFromIndex(nextIdx);
    } else {
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      setAnnouncement(`Moved to part ${nextIdx + 1} of ${segments.length}`);
    }
  };

  const handleCycleSpeed = () => {
    const idx = SPEEDS.indexOf(rate as (typeof SPEEDS)[number]);
    const nextRate = SPEEDS[(idx + 1) % SPEEDS.length];
    setRate(nextRate);
    rateRef.current = nextRate;
    try {
      localStorage.setItem(RATE_STORAGE_KEY, String(nextRate));
    } catch {}
    if (statusRef.current === "playing") {
      speakFromIndex(currentIndexRef.current);
    }
  };

  const handleVoiceChange = (uri: string) => {
    setSelectedVoiceURI(uri);
    selectedVoiceURIRef.current = uri;
    try {
      if (uri) localStorage.setItem(VOICE_STORAGE_KEY, uri);
      else localStorage.removeItem(VOICE_STORAGE_KEY);
    } catch {}
    if (statusRef.current === "playing") {
      speakFromIndex(currentIndexRef.current);
    }
  };

  const englishVoices = useMemo(
    () => voices.filter((v) => v.lang.toLowerCase().startsWith("en")),
    [voices]
  );

  if (segments.length === 0) return null;

  const activeSegment = segments[currentIndex] ?? segments[0];
  const progressPct =
    segments.length > 1 ? Math.round((currentIndex / (segments.length - 1)) * 100) : 0;

  return (
    <section
      id="listen-player"
      aria-label="Listen to this article"
      className="scroll-mt-24 rounded-2xl border border-emerald-500/25 bg-card p-4 sm:p-5 shadow-xs space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`grid size-9 shrink-0 place-items-center rounded-xl transition-colors ${
              status === "playing"
                ? "bg-emerald-600 text-white"
                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {status === "playing" ? (
              <Volume2 size={17} aria-hidden="true" className="animate-pulse" />
            ) : (
              <Headphones size={17} aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-foreground">
              Listen to this article
            </div>
            <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
              {totalSeconds > 0
                ? `~${formatSpokenDuration(totalSeconds)} audio`
                : `${readingTimeMinutes} min`}
              {" · "}Part {currentIndex + 1} of {segments.length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            ref={playButtonRef}
            type="button"
            disabled={!supported}
            onClick={handleTogglePlay}
            aria-pressed={status === "playing"}
            aria-label={
              status === "playing"
                ? "Pause article narration"
                : status === "paused"
                  ? "Resume article narration"
                  : "Listen to article aloud"
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
          >
            {status === "playing" ? (
              <>
                <Pause size={14} aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play size={14} aria-hidden="true" className="ml-0.5" />
                <span>{status === "paused" ? "Resume" : "Listen to Article"}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!supported || currentIndex === 0}
            onClick={handlePrev}
            aria-label="Previous section"
            title="Previous section"
            className="grid size-9 place-items-center rounded-full border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 transition-colors cursor-pointer"
          >
            <SkipBack size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!supported || currentIndex >= segments.length - 1}
            onClick={handleNext}
            aria-label="Next section"
            title="Next section"
            className="grid size-9 place-items-center rounded-full border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 transition-colors cursor-pointer"
          >
            <SkipForward size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!supported}
            onClick={handleCycleSpeed}
            aria-label={`Narration speed ${rate}x. Click to change speed.`}
            title={`Playback speed: ${rate}x`}
            className="min-h-[36px] rounded-full border border-border bg-background px-2.5 py-1 font-mono text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 transition-colors cursor-pointer"
          >
            {rate}x
          </button>

          {(status !== "idle" || currentIndex > 0) && (
            <button
              type="button"
              onClick={() => {
                stopSpeech(true);
                setAnnouncement("Stopped and reset to the beginning.");
              }}
              aria-label="Stop and restart from beginning"
              title="Stop & Reset"
              className="grid size-9 place-items-center rounded-full border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              {status === "playing" ? (
                <Square size={13} aria-hidden="true" />
              ) : (
                <RotateCcw size={13} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {!supported ? (
        <p className="text-xs text-muted-foreground">
          Audio read-aloud is not available in this browser. Try opening this article in Chrome, Edge,
          or Safari to listen.
        </p>
      ) : (
        <>
          {/* Scrubbable Section Progress + Voice Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={Math.max(0, segments.length - 1)}
                value={currentIndex}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (statusRef.current === "playing") {
                    speakFromIndex(next);
                  } else {
                    currentIndexRef.current = next;
                    setCurrentIndex(next);
                  }
                }}
                aria-label="Article narration progress"
                className="h-1.5 w-full cursor-pointer accent-emerald-600 rounded-lg bg-muted"
              />
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground w-8 text-right shrink-0">
                {progressPct}%
              </span>
            </div>

            {englishVoices.length > 1 && (
              <div className="shrink-0">
                <label htmlFor="blog-voice-select" className="sr-only">
                  Narration voice
                </label>
                <select
                  id="blog-voice-select"
                  value={selectedVoiceURI}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="max-w-[200px] truncate rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                >
                  <option value="">Auto voice (Recommended)</option>
                  {englishVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Live snippet while listening or paused */}
          {status !== "idle" && activeSegment && (
            <div
              dir={activeSegment.lang === "ar-SA" ? "rtl" : "ltr"}
              className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-foreground/90 leading-relaxed"
            >
              <span className="font-semibold text-emerald-700 dark:text-emerald-300 mr-1.5">
                {status === "playing" ? "Reading now:" : "Paused at:"}
              </span>
              <span className="line-clamp-2">{activeSegment.text}</span>
            </div>
          )}

          {playbackNotice && (
            <p role="status" className="text-[11px] text-amber-700 dark:text-amber-300">
              {playbackNotice}
            </p>
          )}

          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {announcement}
          </div>
        </>
      )}
    </section>
  );
}
