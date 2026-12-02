"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Flame, HeartHandshake, Moon, Sun } from "lucide-react";
import {
  computeTrackerStats,
  createEmptyDayLog,
  getGregorianDateKeyForRamadanDay,
  getPrefilledKhatamPages,
  isAdhkarDoneOnDate,
  loadTrackerStore,
  upsertDayLog,
  type FastingStatus,
  type RamadanTrackerStore,
} from "@/lib/ramadan/tracker";

export function TodayChecklistCard({
  dayOfRamadan,
  expectedStartDate,
  onStoreChange,
}: {
  dayOfRamadan: number | null;
  expectedStartDate: Date;
  onStoreChange?: (next: RamadanTrackerStore) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [store, setStore] = useState<RamadanTrackerStore | null>(null);

  useEffect(() => {
    setStore(loadTrackerStore());
    setMounted(true);
  }, []);

  if (!mounted || !store) {
    return (
      <section className="rounded-xl border border-border bg-card p-5 shadow-xs animate-pulse">
        <div className="h-4 w-36 rounded bg-muted" />
        <div className="h-12 w-full rounded bg-muted mt-3" />
      </section>
    );
  }

  const stats = computeTrackerStats(store, dayOfRamadan);

  if (dayOfRamadan === null) {
    return (
      <section
        aria-labelledby="ramadan-checklist-heading"
        className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Daily Worship Tracker
          </p>
          <h2 id="ramadan-checklist-heading" className="font-display text-lg font-bold text-foreground">
            Fasting, Worship &amp; Qada Log
          </h2>
          <p className="text-xs text-muted-foreground">
            {stats.fastsCompleted > 0 || stats.qadaOwed > 0
              ? `${stats.fastsCompleted} fasts logged · ${stats.qadaOwed} qada days owed`
              : "Log fasting (with non-judgmental excused days), suhoor, taraweeh, sadaqah, and private notes."}
          </p>
        </div>

        <Link
          href="/ramadan/tracker"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2.5 min-h-[44px] text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors shrink-0"
        >
          <span>Open Tracker</span>
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const dateKey = getGregorianDateKeyForRamadanDay(expectedStartDate, dayOfRamadan);
  const existing = store.days[String(dayOfRamadan)];
  const dayLog = existing ?? {
    ...createEmptyDayLog(dayOfRamadan, dateKey),
    pagesRead: getPrefilledKhatamPages(dayOfRamadan),
    adhkarDone: isAdhkarDoneOnDate(dateKey),
  };

  const patchToday = (patch: Parameters<typeof upsertDayLog>[1]) => {
    const payload = existing
      ? { dateKey, ...patch }
      : {
          dateKey,
          pagesRead: getPrefilledKhatamPages(dayOfRamadan),
          adhkarDone: isAdhkarDoneOnDate(dateKey),
          ...patch,
        };
    const next = upsertDayLog(dayOfRamadan, payload, store);
    setStore(next);
    onStoreChange?.(next);
  };

  return (
    <section
      aria-labelledby="ramadan-checklist-heading"
      className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-gold">
              Today&apos;s Checklist · Day {dayOfRamadan}
            </span>
            {stats.currentStreak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                <Flame size={11} aria-hidden="true" />
                {stats.currentStreak}d streak
              </span>
            )}
          </div>
          <h2 id="ramadan-checklist-heading" className="font-display text-lg font-bold text-foreground mt-0.5">
            Fasting &amp; Daily Worship
          </h2>
        </div>

        <Link
          href="/ramadan/tracker"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline self-start sm:self-auto"
        >
          <span>Full 30-Day Tracker</span>
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </div>

      {/* Fasting status pills */}
      <div className="grid grid-cols-3 gap-2">
        {([
          { val: "yes" as const, label: "Fasted" },
          { val: "excused" as const, label: "Excused" },
          { val: "no" as const, label: "Missed" },
        ]).map((opt) => {
          const active = dayLog.fasted === opt.val;
          return (
            <button
              key={opt.val}
              type="button"
              onClick={() => patchToday({ fasted: active ? (null as FastingStatus) : opt.val })}
              className={`rounded-lg border px-3 py-2 min-h-[42px] text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? opt.val === "yes"
                    ? "border-primary bg-primary/10 text-primary"
                    : opt.val === "excused"
                      ? "border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                      : "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-border bg-background/60 text-foreground hover:border-primary/40"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Quick habit toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([
          { key: "suhoor" as const, label: "Suhoor", icon: Sun, checked: dayLog.suhoor },
          { key: "taraweeh" as const, label: "Taraweeh", icon: Moon, checked: dayLog.taraweeh },
          { key: "sadaqah" as const, label: "Sadaqah", icon: HeartHandshake, checked: dayLog.sadaqah },
        ]).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => patchToday({ [item.key]: !item.checked })}
            className={`rounded-lg border px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              item.checked
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <item.icon size={13} className="text-primary" aria-hidden="true" />
              {item.label}
            </span>
            <span
              className={`flex size-4 items-center justify-center rounded border ${
                item.checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-transparent"
              }`}
            >
              <Check size={11} aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
