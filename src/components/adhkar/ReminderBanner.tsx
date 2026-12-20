"use client";

import { useEffect } from "react";
import {
  evaluateReminders,
  loadReminderSettings,
  markReminderDispatched,
} from "@/lib/adhkar/scheduler";
import { loadPrayerSettings, getTodayPrayerTimes } from "@/lib/prayer-times/client";
import { showRealNotification } from "@/lib/app/push-client";

/**
 * Evaluates Adhkar reminders and delivers them as real OS/browser notifications
 * branded with Aayah Studio (in-app banner UI has been replaced by real notifications).
 */
export function ReminderBanner() {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const checkReminders = async () => {
      try {
        const prayerSettings = loadPrayerSettings();
        const reminderSettings = loadReminderSettings();
        if (!reminderSettings.enabled) return;

        const timings = await getTodayPrayerTimes(prayerSettings);
        const trigger = evaluateReminders(
          timings,
          prayerSettings,
          reminderSettings,
          new Date()
        );

        if (trigger) {
          const shown = await showRealNotification({
            title: trigger.title,
            body: trigger.body,
            url: trigger.url,
            tag: `adhkar-${trigger.id}`,
          });
          if (shown) {
            markReminderDispatched(trigger.id);
          }
        }
      } catch {}
    };

    void checkReminders();

    const handleFocus = () => void checkReminders();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkReminders();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    timer = setInterval(() => void checkReminders(), 30_000);

    return () => {
      if (timer) clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return null;
}
