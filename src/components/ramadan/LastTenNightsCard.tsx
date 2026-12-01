"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Moon, Share2, Sparkles } from "lucide-react";
import { getDhikrById } from "@/lib/adhkar/data";
import { cleanTimeStr, getTodayPrayerTimes, loadPrayerSettings } from "@/lib/prayer-times/client";
import { ShareRamadanModal } from "./ShareRamadanModal";
import {
  getIslamicNightInfo,
  LAST_TEN_NIGHTS,
  loadTrackerStore,
  toggleLastTenNightTask,
  type LastTenNightTaskKey,
  type RamadanTrackerStore,
} from "@/lib/ramadan/tracker";

export function LastTenNightsCard({ dayOfRamadan }: { dayOfRamadan: number | null }) {
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [maghribTime, setMaghribTime] = useState<string | null>(null);
  const [store, setStore] = useState<RamadanTrackerStore | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    setStore(loadTrackerStore());

    let active = true;
    const prayerSettings = loadPrayerSettings();
    getTodayPrayerTimes(prayerSettings, new Date())
      .then((timings) => {
        if (!active || !timings) return;
        setMaghribTime(cleanTimeStr(timings.Maghrib));
      })
      .catch(() => {});

    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const nightInfo = useMemo(
    () => getIslamicNightInfo(dayOfRamadan, now, maghribTime),
    [dayOfRamadan, now, maghribTime],
  );

  // Automatic activation: hide cleanly before Night 21 and after Ramadan
  if (!mounted || !store || !nightInfo.isLastTenActive || nightInfo.tonightNumber === null) {
    return null;
  }

  const tonight = nightInfo.tonightNumber;
  const nightLog = store.lastTenNights[String(tonight)];
  const laylatDua = getDhikrById("ramadan-2");

  const handleToggleTask = (task: LastTenNightTaskKey) => {
    setStore(toggleLastTenNightTask(tonight, task, store));
  };

  return (
    <section
      aria-labelledby="last-ten-nights-heading"
      className="rounded-xl border border-primary/40 bg-card p-5 sm:p-6 shadow-xs space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-0.5 text-xs font-semibold text-primary">
              <Moon size={12} aria-hidden="true" />
              Last 10 Nights Mode
            </span>
            <span className="font-mono text-xs font-bold text-foreground">
              Tonight is Night {tonight}
              {nightInfo.isOddNight ? " · Odd Night" : ""}
            </span>
          </div>
          <h2 id="last-ten-nights-heading" className="font-display text-xl font-bold text-foreground">
            Seeking Laylat al-Qadr
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 min-h-[38px] text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
          >
            <Share2 size={13} aria-hidden="true" />
            <span>Share Card</span>
          </button>
          <Link
            href="/ramadan/tracker"
            className="text-xs font-semibold text-primary hover:underline"
          >
            View all nights in Tracker →
          </Link>
        </div>
      </div>

      {/* 10 Nights Row (Odd Nights Highlighted) */}
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
        {LAST_TEN_NIGHTS.map((n) => {
          const isCurrent = n === tonight;
          const isOdd = n % 2 === 1;
          return (
            <div
              key={n}
              className={`rounded-lg border p-2 text-center transition-colors ${
                isCurrent
                  ? "border-primary bg-primary text-primary-foreground font-bold"
                  : isOdd
                    ? "border-primary/40 bg-primary/10 text-foreground font-semibold"
                    : "border-border bg-background/60 text-muted-foreground"
              }`}
            >
              <div className="font-mono text-xs tabular-nums">{n}</div>
              <div className="text-[9px] uppercase tracking-wider mt-0.5">
                {isCurrent ? "Tonight" : isOdd ? "Odd" : "Night"}
              </div>
            </div>
          );
        })}
      </div>

      {/* Laylat al-Qadr Dua from Ramadan Adhkar */}
      {laylatDua && (
        <div className="rounded-xl border border-border bg-background/70 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-gold inline-flex items-center gap-1.5">
              <Sparkles size={13} aria-hidden="true" />
              Du&apos;a for Laylat al-Qadr
            </span>
            <span className="text-[11px] text-muted-foreground">
              {laylatDua.source.hadith_reference} ({laylatDua.source.grading})
            </span>
          </div>

          <p
            dir="rtl"
            lang="ar"
            className="font-quran text-2xl sm:text-3xl leading-[1.9] text-right text-foreground"
          >
            {laylatDua.arabic}
          </p>
          <p className="text-xs italic text-muted-foreground">{laylatDua.transliteration}</p>
          <p className="text-sm text-foreground">{laylatDua.translation_en}</p>
        </div>
      )}

      {/* Clarity & Worship Reminder */}
      <div className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
        <p>
          <strong className="text-foreground">Note:</strong> Laylat al-Qadr is sought across all of
          the last ten nights—especially the odd nights (21, 23, 25, 27, 29)—and its exact night is
          not known. The Islamic night begins at Maghrib{maghribTime ? ` (${maghribTime})` : ""}.
        </p>
        <p>
          <strong className="text-foreground">Qiyam &amp; I&apos;tikaf:</strong> Dedicate quiet
          moments tonight for Tahajjud prayer, sincere repentance, Quran recitation, and—if able—a
          spiritual retreat (I&apos;tikaf) in the masjid.
        </p>
      </div>

      {/* Optional Last-10-Nights Extra Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([
          { key: "qiyamExtra" as const, label: "Qiyam al-Layl / Tahajjud" },
          { key: "extraDhikr" as const, label: "Extra Istighfar & Dhikr" },
          { key: "laylatDua" as const, label: "Recited Laylat al-Qadr Du'a" },
        ]).map((task) => {
          const checked = Boolean(nightLog?.[task.key]);
          return (
            <button
              key={task.key}
              type="button"
              onClick={() => handleToggleTask(task.key)}
              className={`rounded-lg border px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                checked
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{task.label}</span>
              <span
                className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                  checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-transparent"
                }`}
              >
                <Check size={11} aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>

      <ShareRamadanModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        initialTemplate="laylat"
        initialDay={tonight}
      />
    </section>
  );
}
