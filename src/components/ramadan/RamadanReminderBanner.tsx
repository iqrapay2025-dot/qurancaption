"use client";

import { useEffect } from "react";
import { getTodayPrayerTimes, loadPrayerSettings } from "@/lib/prayer-times/client";
import { getRamadanState, loadRamadanSettings } from "@/lib/ramadan/dates";
import { buildKhatamSchedule, loadKhatamStore } from "@/lib/ramadan/khatam";
import {
  dismissRamadanReminder,
  getActiveRamadanReminder,
  loadRamadanReminderSettings,
} from "@/lib/ramadan/reminders";
import { showRealNotification } from "@/lib/app/push-client";

/**
 * Evaluates Ramadan reminders and delivers them as real OS/browser notifications
 * branded with Aayah Studio (in-app banner UI has been replaced by real notifications).
 */
export function RamadanReminderBanner({
  refreshKey = 0,
}: {
  onOpenSettings?: () => void;
  refreshKey?: number;
}) {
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

      const reminder = getActiveRamadanReminder({
        now,
        ramadanState,
        timings,
        settings: reminderSettings,
        hasPendingKhatamToday,
      });

      if (!reminder) return;

      const shown = await showRealNotification({
        title: reminder.title,
        body: reminder.body,
        url: reminder.href,
        tag: `ramadan-${reminder.id}`,
      });
      if (shown) {
        dismissRamadanReminder(reminder.id, now);
      }
    };

    void evaluate();
    const id = window.setInterval(() => void evaluate(), 30_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [refreshKey]);

  return null;
}
