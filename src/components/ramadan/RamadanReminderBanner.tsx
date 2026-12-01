"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, SlidersHorizontal, X } from "lucide-react";
import { getTodayPrayerTimes, loadPrayerSettings } from "@/lib/prayer-times/client";
import { getRamadanState, loadRamadanSettings } from "@/lib/ramadan/dates";
import { buildKhatamSchedule, loadKhatamStore } from "@/lib/ramadan/khatam";
import {
  dismissRamadanReminder,
  getActiveRamadanReminder,
  loadRamadanReminderSettings,
  type ActiveRamadanReminder,
} from "@/lib/ramadan/reminders";

export function RamadanReminderBanner({
  onOpenSettings,
  refreshKey = 0,
}: {
  onOpenSettings?: () => void;
  refreshKey?: number;
}) {
  const [reminder, setReminder] = useState<ActiveRamadanReminder | null>(null);

  useEffect(() => {
    let active = true;

    const evaluate = async () => {
      const now = new Date();
      const ramadanSettings = loadRamadanSettings();
      const ramadanState = getRamadanState(now, ramadanSettings.startOffsetDays);
      const reminderSettings = loadRamadanReminderSettings();

      const khatamStore = loadKhatamStore();
      let hasPendingKhatamToday = false;
      if (khatamStore.plan && ramadanState.phase === "during" && ramadanState.dayOfRamadan) {
        const sched = buildKhatamSchedule(khatamStore.plan, khatamStore);
        const todayEntry = sched.find((d) => d.day === ramadanState.dayOfRamadan);
        hasPendingKhatamToday = Boolean(todayEntry && !todayEntry.completed);
      }

      const timings = await getTodayPrayerTimes(loadPrayerSettings(), now).catch(() => null);
      if (!active) return;

      setReminder(
        getActiveRamadanReminder({
          now,
          ramadanState,
          timings,
          settings: reminderSettings,
          hasPendingKhatamToday,
        }),
      );
    };

    void evaluate();
    const id = window.setInterval(() => void evaluate(), 30_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [refreshKey]);

  if (!reminder) return null;

  const handleDismiss = () => {
    dismissRamadanReminder(reminder.id);
    setReminder(null);
  };

  return (
    <div
      role="status"
      className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary mt-0.5">
          <Bell size={15} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-foreground">{reminder.title}</div>
          <p className="text-xs text-muted-foreground mt-0.5">{reminder.body}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-auto">
        <Link
          href={reminder.href}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-95"
        >
          <span>{reminder.ctaLabel}</span>
          <ArrowRight size={12} aria-hidden="true" />
        </Link>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ramadan reminder settings"
            className="grid size-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss reminder for today"
          className="grid size-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
