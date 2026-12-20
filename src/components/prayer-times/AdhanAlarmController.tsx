"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, Square, Volume2 } from "lucide-react";
import {
  getAdhanAudioUrl,
  getAdhanMuezzin,
  findDueSalahAdhan,
  loadAdhanDispatchedMap,
  loadAdhanSettings,
  markAdhanDispatched,
} from "@/lib/prayer-times/adhan";
import { getTodayPrayerTimes, loadPrayerSettings } from "@/lib/prayer-times/client";
import { showRealNotification } from "@/lib/app/push-client";
import { notifyAudioPlaybackStarted, registerAudioPlayback } from "@/lib/audio/single-audio";

interface ActiveAdhan {
  prayer: string;
  muezzinId: string;
  timeStr?: string;
  needsTap?: boolean;
}

function capitalizePrayer(raw: string): string {
  const clean = raw.trim().toLowerCase();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "Salah";
}

export function AdhanAlarmController() {
  const [active, setActive] = useState<ActiveAdhan | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAdhan = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setActive(null);
  }, []);

  const playAdhan = useCallback(
    async (prayer: string, muezzinId: string, volume: number, timeStr?: string) => {
      const url = getAdhanAudioUrl(muezzinId, prayer);
      notifyAudioPlaybackStarted("adhan");

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      audio.src = url;
      audio.volume = Math.max(0.1, Math.min(1, volume));
      audio.onended = () => setActive(null);
      audio.onerror = () => setActive(null);

      setActive({ prayer, muezzinId, timeStr, needsTap: false });

      try {
        await audio.play();
      } catch {
        // Browser autoplay blocked automatic playback until a user tap.
        setActive({ prayer, muezzinId, timeStr, needsTap: true });
      }
    },
    []
  );

  // Coordinate with Quran / Adhkar single-audio playback
  useEffect(() => {
    return registerAudioPlayback("adhan", stopAdhan);
  }, [stopAdhan]);

  // Handle ?playAdhan=<prayer>&muezzin=<id> when opening from a Salah push notification
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const playParam = params.get("playAdhan");
    if (!playParam) return;

    const settings = loadAdhanSettings();
    const muezzinId = params.get("muezzin") || settings.muezzinId;
    const prayer = capitalizePrayer(playParam);

    // Strip query params so reload doesn't replay the Adhan
    params.delete("playAdhan");
    params.delete("muezzin");
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);

    void playAdhan(prayer, muezzinId, settings.volume);
  }, [playAdhan]);

  // Poll every 20s for due Salah times while the app/PWA is open
  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      const settings = loadAdhanSettings();
      if (!settings.enabled) return;

      const prayerSettings = loadPrayerSettings();
      const timings = await getTodayPrayerTimes(prayerSettings).catch(() => null);
      if (cancelled || !timings) return;

      const hit = findDueSalahAdhan({
        timings,
        settings,
        now: new Date(),
        dispatchedMap: loadAdhanDispatchedMap(),
      });
      if (!hit) return;

      markAdhanDispatched(hit.key);
      void showRealNotification({
        title: `Time for ${hit.prayer} (${hit.timeStr})`,
        body: "It is time for prayer. Tap to open Aayah Studio.",
        url: `/today?playAdhan=${hit.prayer.toLowerCase()}&muezzin=${encodeURIComponent(settings.muezzinId)}`,
        tag: `adhan-${hit.key}`,
      });
      void playAdhan(hit.prayer, settings.muezzinId, settings.volume, hit.timeStr);
    };

    void check();
    const interval = window.setInterval(() => void check(), 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [playAdhan]);

  if (!active) return null;

  const muezzin = getAdhanMuezzin(active.muezzinId);

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md rounded-2xl border border-emerald-500/40 bg-card/95 backdrop-blur-md p-3.5 shadow-2xl flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Volume2 size={18} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground truncate">
            {active.prayer} Adhan{active.timeStr ? ` · ${active.timeStr}` : ""}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {active.needsTap ? "Tap Play to hear the Adhan" : muezzin.name}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {active.needsTap && (
          <button
            type="button"
            onClick={() => void playAdhan(active.prayer, active.muezzinId, loadAdhanSettings().volume, active.timeStr)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Play size={13} /> Play
          </button>
        )}
        <button
          type="button"
          onClick={stopAdhan}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
        >
          <Square size={12} /> Stop
        </button>
      </div>
    </div>
  );
}
