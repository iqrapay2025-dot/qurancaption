"use client";

import React, { useEffect, useState } from "react";
import { Clock, MapPin, Settings2, Sunrise, Sunset } from "lucide-react";
import {
  applyMinuteAdjustment,
  cleanTimeStr,
  formatPrayerDisplayTime,
  getTodayPrayerTimes,
  loadPrayerSettings,
  savePrayerSettings,
} from "@/lib/prayer-times/client";
import {
  DEFAULT_PRAYER_SETTINGS,
  type PrayerLocation,
  type PrayerSettings,
  type PrayerTimings,
} from "@/lib/prayer-times/types";
import { LocationPrePromptCard } from "@/components/prayer-times/LocationPrePromptCard";
import { PrayerSettingsSheet } from "@/components/prayer-times/PrayerSettingsSheet";
import { loadRamadanSettings, saveRamadanSettings } from "@/lib/ramadan/dates";

function parseTimeOnDate(timeStr: string, base: Date): Date {
  const cleaned = cleanTimeStr(timeStr);
  const [h, m] = cleaned.split(":").map(Number);
  const d = new Date(base);
  d.setHours(Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0, 0, 0);
  return d;
}

function formatDurationHm(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, "0")}m`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

export function SuhoorIftarCard() {
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<PrayerSettings>(DEFAULT_PRAYER_SETTINGS);
  const [imsakMinutes, setImsakMinutes] = useState(10);
  const [todayTimings, setTodayTimings] = useState<PrayerTimings | null>(null);
  const [tomorrowTimings, setTomorrowTimings] = useState<PrayerTimings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    setSettings(loadPrayerSettings());
    setImsakMinutes(loadRamadanSettings().imsakOffsetMinutes);
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    Promise.all([
      getTodayPrayerTimes(settings, today),
      getTodayPrayerTimes(settings, tomorrow),
    ])
      .then(([t1, t2]) => {
        if (!active) return;
        setTodayTimings(t1);
        setTomorrowTimings(t2);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [mounted, settings]);

  const handleLocationSaved = (loc: PrayerLocation) => {
    const next = savePrayerSettings({ location: loc });
    setSettings(next);
  };

  const handleUpdateSettings = (partial: Partial<PrayerSettings>) => {
    const next = savePrayerSettings(partial);
    setSettings(next);
  };

  const handleImsakChange = (minutes: number) => {
    const updated = saveRamadanSettings({ imsakOffsetMinutes: minutes });
    setImsakMinutes(updated.imsakOffsetMinutes);
  };

  const fajrToday = todayTimings ? cleanTimeStr(todayTimings.Fajr) : "--:--";
  const maghribToday = todayTimings ? cleanTimeStr(todayTimings.Maghrib) : "--:--";
  const imsakToday = todayTimings
    ? applyMinuteAdjustment(todayTimings.Fajr, -imsakMinutes)
    : "--:--";
  const fajrTomorrow = tomorrowTimings ? cleanTimeStr(tomorrowTimings.Fajr) : "--:--";
  const maghribTomorrow = tomorrowTimings ? cleanTimeStr(tomorrowTimings.Maghrib) : "--:--";

  let statusHeadline = "Loading fasting times…";
  let statusBadge = "Daily schedule";
  let fastProgress = 0;

  if (mounted && now && todayTimings) {
    const fajrDate = parseTimeOnDate(todayTimings.Fajr, now);
    const maghribDate = parseTimeOnDate(todayTimings.Maghrib, now);

    if (now.getTime() < fajrDate.getTime()) {
      const rem = fajrDate.getTime() - now.getTime();
      statusHeadline = `Suhoor ends in ${formatDurationHm(rem)}`;
      statusBadge = "Before Fajr";
      fastProgress = 0;
    } else if (now.getTime() < maghribDate.getTime()) {
      const total = Math.max(1, maghribDate.getTime() - fajrDate.getTime());
      const elapsed = now.getTime() - fajrDate.getTime();
      const rem = maghribDate.getTime() - now.getTime();
      fastProgress = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
      statusHeadline = `Iftar in ${formatDurationHm(rem)}`;
      statusBadge = "Fasting";
    } else {
      const tomorrowBase = new Date(now);
      tomorrowBase.setDate(now.getDate() + 1);
      const nextFajr = parseTimeOnDate(tomorrowTimings?.Fajr ?? todayTimings.Fajr, tomorrowBase);
      const rem = nextFajr.getTime() - now.getTime();
      statusHeadline = `Fast completed · Next Suhoor in ${formatDurationHm(rem)}`;
      statusBadge = "After Maghrib";
      fastProgress = 100;
    }
  }

  return (
    <>
      <section
        aria-labelledby="suhoor-iftar-heading"
        className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Clock size={14} className="text-primary" aria-hidden="true" />
              <span>Suhoor &amp; Iftar · {statusBadge}</span>
            </div>
            <h2
              id="suhoor-iftar-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground"
            >
              {statusHeadline}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors cursor-pointer"
            >
              <MapPin size={13} className="text-primary" aria-hidden="true" />
              <span>
                {settings.location.city}, {settings.location.country}
              </span>
              <Settings2 size={12} className="text-muted-foreground ml-0.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {mounted && !settings.location.isSaved && (
          <LocationPrePromptCard
            settings={settings}
            onLocationSaved={handleLocationSaved}
            onOpenCityPicker={() => setSettingsOpen(true)}
          />
        )}

        {/* Fast progress indicator between Fajr and Maghrib */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-500 rounded-full"
              style={{ width: `${fastProgress}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-muted-foreground">
            <span>
              Fajr: {todayTimings ? formatPrayerDisplayTime(fajrToday) : "--:--"}
            </span>
            <span>{fastProgress}% of daylight fast</span>
            <span>
              Maghrib: {todayTimings ? formatPrayerDisplayTime(maghribToday) : "--:--"}
            </span>
          </div>
        </div>

        {/* Today's key times */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {imsakMinutes > 0 && (
            <div className="rounded-lg border border-border bg-background/60 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Imsak (optional caution)</span>
                <span className="font-mono">-{imsakMinutes}m</span>
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-foreground">
                {todayTimings ? formatPrayerDisplayTime(imsakToday) : "--:--"}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-border bg-background/60 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sunrise size={13} className="text-primary" aria-hidden="true" />
              <span>Suhoor ends (Fajr)</span>
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-foreground">
              {todayTimings ? formatPrayerDisplayTime(fajrToday) : "--:--"}
            </div>
          </div>

          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
              <Sunset size={13} aria-hidden="true" />
              <span>Iftar (Maghrib)</span>
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-foreground">
              {todayTimings ? formatPrayerDisplayTime(maghribToday) : "--:--"}
            </div>
          </div>
        </div>

        {/* Tomorrow preview + Imsak preference */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-border/70 pt-3.5 text-xs text-muted-foreground">
          <div className="font-mono tabular-nums">
            <span className="font-sans font-medium text-foreground">Tomorrow:</span>{" "}
            Fajr {tomorrowTimings ? formatPrayerDisplayTime(fajrTomorrow) : "--:--"}
            {" · "}
            Maghrib{" "}
            {tomorrowTimings ? formatPrayerDisplayTime(maghribTomorrow) : "--:--"}
          </div>

          <div className="flex items-center gap-1.5">
            <span>Imsak buffer:</span>
            {[0, 10, 15].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleImsakChange(m)}
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                  imsakMinutes === m
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background hover:bg-muted text-foreground"
                }`}
              >
                {m === 0 ? "Off" : `${m}m`}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          Times are calculated; confirm with your local masjid or moonsighting authority.
        </p>
      </section>

      <PrayerSettingsSheet
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />
    </>
  );
}
