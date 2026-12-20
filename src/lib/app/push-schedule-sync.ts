"use client";

import { getCurrentPushEndpoint } from "./push-client";
import { loadPlan } from "@/lib/planner/storage";
import { loadPlannerReminderSettings } from "@/lib/planner/reminders";
import { loadReminderSettings } from "@/lib/adhkar/scheduler";
import { loadPrayerSettings } from "@/lib/prayer-times/client";
import { loadRamadanSettings } from "@/lib/ramadan/dates";
import { loadRamadanReminderSettings } from "@/lib/ramadan/reminders";
import { loadAdhanSettings } from "@/lib/prayer-times/adhan";

export function buildLocalPushScheduleSnapshot() {
  let timezone = "UTC";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {}

  const plan = loadPlan();
  const plannerReminders = loadPlannerReminderSettings();
  const adhkarReminders = loadReminderSettings();
  const prayerSettings = loadPrayerSettings();
  const ramadanSettings = loadRamadanSettings();
  const ramadanReminders = loadRamadanReminderSettings();
  const adhanSettings = loadAdhanSettings();

  return {
    timezone: prayerSettings.location?.timezone || timezone,
    planner: plan
      ? {
          enabled: plannerReminders.enabled,
          paused: Boolean(plan.paused),
          sabaqTime: plan.reminderTimes.sabaq,
          manzilTime: plan.reminderTimes.murajaah,
          dailyLessonSize: plan.dailyLessonSize,
          quietHoursEnabled: plannerReminders.quietHoursEnabled,
          quietHoursStart: plannerReminders.quietHoursStart,
          quietHoursEnd: plannerReminders.quietHoursEnd,
        }
      : undefined,
    adhkar: {
      enabled: adhkarReminders.enabled,
      quietHoursEnabled: adhkarReminders.quietHoursEnabled,
      quietHoursStart: adhkarReminders.quietHoursStart,
      quietHoursEnd: adhkarReminders.quietHoursEnd,
    },
    ramadan: {
      suhoorEnabled: ramadanReminders.suhoorEnabled,
      suhoorLeadMinutes: ramadanReminders.suhoorLeadMinutes,
      iftarEnabled: ramadanReminders.iftarEnabled,
      taraweehEnabled: ramadanReminders.taraweehEnabled,
      khatamEnabled: ramadanReminders.khatamEnabled,
      startOffsetDays: ramadanSettings.startOffsetDays,
    },
    prayer: {
      methodId: prayerSettings.methodId,
      asrSchool: prayerSettings.asrSchool,
      highLatitudeMethod: prayerSettings.highLatitudeMethod,
      afterSalahOffsetMinutes: prayerSettings.afterSalahOffsetMinutes,
      city: prayerSettings.location.city,
      country: prayerSettings.location.country,
      latitude: prayerSettings.location.latitude,
      longitude: prayerSettings.location.longitude,
      useCustomTimes: prayerSettings.useCustomTimes,
      customTimes: prayerSettings.customTimes,
      adjustments: prayerSettings.adjustments,
    },
    adhan: {
      enabled: adhanSettings.enabled,
      muezzinId: adhanSettings.muezzinId,
      prayers: adhanSettings.prayers,
    },
  };
}

let lastSyncedHash = "";

/**
 * Syncs this device's local reminder schedules (Hifz/Muraja'ah, Adhkar, Salah, Ramadan)
 * and timezone to the server so background VAPID push notifications fire even when closed.
 */
export async function syncPushSchedule(explicitEndpoint?: string, force = false): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;

  const endpoint = explicitEndpoint || (await getCurrentPushEndpoint());
  if (!endpoint) return false;

  const schedule = buildLocalPushScheduleSnapshot();
  const hash = JSON.stringify({ endpoint, schedule });
  if (!force && hash === lastSyncedHash) return true;

  try {
    const res = await fetch("/api/push/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, schedule }),
    });
    if (res.ok) {
      lastSyncedHash = hash;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
