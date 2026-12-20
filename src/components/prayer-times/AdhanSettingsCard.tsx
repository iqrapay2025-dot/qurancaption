"use client";

import React, { useEffect, useRef, useState } from "react";
import { Square, Volume2, VolumeX } from "lucide-react";
import {
  ADHAN_MUEZZINS,
  DEFAULT_ADHAN_SETTINGS,
  getAdhanAudioUrl,
  loadAdhanSettings,
  SALAH_PRAYERS,
  saveAdhanSettings,
  type AdhanSettings,
  type SalahPrayerName,
} from "@/lib/prayer-times/adhan";
import { syncPushSchedule } from "@/lib/app/push-schedule-sync";
import { notifyAudioPlaybackStarted, registerAudioPlayback } from "@/lib/audio/single-audio";

export function AdhanSettingsCard({ compact = false }: { compact?: boolean }) {
  const [settings, setSettings] = useState<AdhanSettings>(DEFAULT_ADHAN_SETTINGS);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSettings(loadAdhanSettings());
  }, []);

  useEffect(() => {
    return registerAudioPlayback("adhan-test", () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setTesting(false);
    });
  }, []);

  const update = (patch: Partial<AdhanSettings>) => {
    const next = saveAdhanSettings(patch);
    setSettings(next);
    void syncPushSchedule(undefined, true);
  };

  const togglePrayer = (prayer: SalahPrayerName) => {
    update({
      prayers: {
        ...settings.prayers,
        [prayer]: !settings.prayers[prayer],
      },
    });
  };

  const handleTest = async () => {
    setError(null);
    if (testing) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setTesting(false);
      return;
    }

    notifyAudioPlaybackStarted("adhan-test");
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.src = getAdhanAudioUrl(settings.muezzinId, "Dhuhr");
    audio.volume = settings.volume;
    audio.onended = () => setTesting(false);
    audio.onerror = () => {
      setTesting(false);
      setError("Could not load Adhan audio right now. Check your connection and try again.");
    };

    try {
      setTesting(true);
      await audio.play();
    } catch {
      setTesting(false);
      setError("Browser blocked audio playback. Tap again to play.");
    }
  };

  return (
    <div
      className={
        compact
          ? "rounded-xl border border-border bg-background/60 p-3.5 space-y-3"
          : "rounded-sm border border-border bg-background/60 p-4 space-y-3"
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
            {settings.enabled ? (
              <Volume2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <VolumeX size={15} className="text-muted-foreground shrink-0" />
            )}
            <span>Salah Adhan Alarm</span>
            {settings.enabled && (
              <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                On
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            Rings the Adhan automatically while Aayah Studio is open. When closed, sends a Salah-time push alert — tap it to play the Adhan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => update({ enabled: !settings.enabled })}
            aria-pressed={settings.enabled}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              settings.enabled
                ? "border border-border bg-card text-foreground hover:bg-muted"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            {settings.enabled ? "Turn off" : "Enable Adhan"}
          </button>

          <button
            type="button"
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            {testing ? <Square size={12} /> : <Volume2 size={13} />}
            <span>{testing ? "Stop" : "Test Adhan"}</span>
          </button>
        </div>
      </div>

      {/* Muezzin & Volume */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label
            htmlFor="adhan-muezzin-select"
            className="block text-[11px] font-semibold text-muted-foreground mb-1"
          >
            Adhan Voice (Muezzin)
          </label>
          <select
            id="adhan-muezzin-select"
            value={settings.muezzinId}
            onChange={(e) => update({ muezzinId: e.target.value })}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:outline-2 focus:outline-primary"
          >
            {ADHAN_MUEZZINS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground mb-1">
            <label htmlFor="adhan-volume-slider">Volume</label>
            <span>{Math.round(settings.volume * 100)}%</span>
          </div>
          <input
            id="adhan-volume-slider"
            type="range"
            min={10}
            max={100}
            step={5}
            value={Math.round(settings.volume * 100)}
            onChange={(e) => {
              const nextVol = Number(e.target.value) / 100;
              if (audioRef.current) audioRef.current.volume = nextVol;
              update({ volume: nextVol });
            }}
            className="w-full accent-primary h-2 bg-muted rounded-lg cursor-pointer mt-2"
          />
        </div>
      </div>

      {/* Per-prayer toggles */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {SALAH_PRAYERS.map((prayer) => {
          const active = settings.prayers[prayer];
          return (
            <button
              key={prayer}
              type="button"
              onClick={() => togglePrayer(prayer)}
              aria-pressed={active}
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border bg-card text-muted-foreground hover:bg-muted"
              }`}
            >
              {prayer}
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
