import type { PrayerTimings } from "@/lib/prayer-times/types";
import type { RamadanState } from "./dates";

export const RAMADAN_REMINDERS_KEY = "qcs-ramadan-reminders";

export type SuhoorLeadMinutes = 10 | 20 | 30 | 45;
export type RamadanReminderId = "suhoor" | "iftar" | "taraweeh" | "khatam" | "countdown";

export interface RamadanReminderSettings {
  suhoorEnabled: boolean;
  suhoorLeadMinutes: SuhoorLeadMinutes;
  iftarEnabled: boolean;
  taraweehEnabled: boolean;
  khatamEnabled: boolean;
  countdown7d: boolean;
  countdown3d: boolean;
  countdown1d: boolean;
  dismissedToday: Record<string, string>;
}

export const DEFAULT_RAMADAN_REMINDER_SETTINGS: RamadanReminderSettings = {
  suhoorEnabled: true,
  suhoorLeadMinutes: 30,
  iftarEnabled: true,
  taraweehEnabled: false,
  khatamEnabled: true,
  countdown7d: false,
  countdown3d: false,
  countdown1d: false,
  dismissedToday: {},
};

export interface ActiveRamadanReminder {
  id: RamadanReminderId;
  title: string;
  body: string;
  href: string;
  ctaLabel: string;
}

function getLocalDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function loadRamadanReminderSettings(): RamadanReminderSettings {
  if (typeof window === "undefined") return DEFAULT_RAMADAN_REMINDER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(RAMADAN_REMINDERS_KEY);
    if (!raw) return DEFAULT_RAMADAN_REMINDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RamadanReminderSettings>;
    const lead = parsed.suhoorLeadMinutes;
    const validLead: SuhoorLeadMinutes =
      lead === 10 || lead === 20 || lead === 30 || lead === 45 ? lead : 30;
    return {
      suhoorEnabled: parsed.suhoorEnabled ?? true,
      suhoorLeadMinutes: validLead,
      iftarEnabled: parsed.iftarEnabled ?? true,
      taraweehEnabled: parsed.taraweehEnabled ?? false,
      khatamEnabled: parsed.khatamEnabled ?? true,
      countdown7d: Boolean(parsed.countdown7d),
      countdown3d: Boolean(parsed.countdown3d),
      countdown1d: Boolean(parsed.countdown1d),
      dismissedToday:
        parsed.dismissedToday && typeof parsed.dismissedToday === "object"
          ? parsed.dismissedToday
          : {},
    };
  } catch {
    return DEFAULT_RAMADAN_REMINDER_SETTINGS;
  }
}

export function saveRamadanReminderSettings(
  patch: Partial<RamadanReminderSettings>,
): RamadanReminderSettings {
  const current = loadRamadanReminderSettings();
  const next: RamadanReminderSettings = { ...current, ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RAMADAN_REMINDERS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function dismissRamadanReminder(id: RamadanReminderId, now: Date = new Date()): RamadanReminderSettings {
  const current = loadRamadanReminderSettings();
  const todayKey = getLocalDateKey(now);
  return saveRamadanReminderSettings({
    dismissedToday: {
      ...current.dismissedToday,
      [id]: todayKey,
    },
  });
}

function isDismissed(settings: RamadanReminderSettings, id: RamadanReminderId, todayKey: string): boolean {
  return settings.dismissedToday[id] === todayKey;
}

/**
 * Pure evaluator returning the single highest-priority active in-app reminder banner
 * for the current minute while the user has Aayah Studio open.
 */
export function getActiveRamadanReminder(params: {
  now: Date;
  ramadanState: RamadanState;
  timings: Pick<PrayerTimings, "Fajr" | "Maghrib" | "Isha"> | null;
  settings: RamadanReminderSettings;
  hasPendingKhatamToday: boolean;
}): ActiveRamadanReminder | null {
  const { now, ramadanState, timings, settings, hasPendingKhatamToday } = params;
  const todayKey = getLocalDateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (ramadanState.phase === "during") {
    // 1. Suhoor ending soon
    if (settings.suhoorEnabled && !isDismissed(settings, "suhoor", todayKey)) {
      const fajrMin = parseMinutes(timings?.Fajr);
      if (fajrMin !== null) {
        const diff = fajrMin - nowMin;
        if (diff > 0 && diff <= settings.suhoorLeadMinutes) {
          return {
            id: "suhoor",
            title: `Suhoor ends in ${diff} ${diff === 1 ? "minute" : "minutes"}`,
            body: "Fajr is approaching — finish eating, drink water, and make your intention in your heart.",
            href: "/ramadan",
            ctaLabel: "View Suhoor time",
          };
        }
      }
    }

    // 2. Iftar in 15 minutes
    if (settings.iftarEnabled && !isDismissed(settings, "iftar", todayKey)) {
      const maghribMin = parseMinutes(timings?.Maghrib);
      if (maghribMin !== null) {
        const diff = maghribMin - nowMin;
        if (diff > 0 && diff <= 15) {
          return {
            id: "iftar",
            title: `Iftar in ${diff} ${diff === 1 ? "minute" : "minutes"}`,
            body: "These moments before Maghrib are a precious time for sincere du'a.",
            href: "/adhkar/ramadan",
            ctaLabel: "Iftar du'as",
          };
        }
      }
    }

    // 3. Taraweeh (10m–90m after Isha)
    if (settings.taraweehEnabled && !isDismissed(settings, "taraweeh", todayKey)) {
      const ishaMin = parseMinutes(timings?.Isha);
      if (ishaMin !== null) {
        const elapsed = nowMin - ishaMin;
        if (elapsed >= 10 && elapsed <= 90) {
          return {
            id: "taraweeh",
            title: "Time for Taraweeh & Qiyam",
            body: "Stand calmly in night prayer or recite from your daily Khatam portion.",
            href: "/ramadan/khatam",
            ctaLabel: "Open Khatam",
          };
        }
      }
    }

    // 4. Today's Khatam reading due
    if (settings.khatamEnabled && hasPendingKhatamToday && !isDismissed(settings, "khatam", todayKey)) {
      return {
        id: "khatam",
        title: "Today's Quran reading is due",
        body: "Your Ramadan Khatam schedule has today's assigned pages ready.",
        href: "/ramadan/khatam",
        ctaLabel: "Read now",
      };
    }
  }

  // Pre-Ramadan Countdown Reminders ("Remind me")
  if (ramadanState.phase === "before" && !isDismissed(settings, "countdown", todayKey)) {
    const daysLeft = ramadanState.daysUntilRamadan;
    if (
      (daysLeft === 1 && settings.countdown1d) ||
      (daysLeft <= 3 && daysLeft > 1 && settings.countdown3d) ||
      (daysLeft <= 7 && daysLeft > 3 && settings.countdown7d)
    ) {
      return {
        id: "countdown",
        title:
          daysLeft === 1
            ? "Ramadan begins tomorrow evening"
            : `${daysLeft} days until Ramadan`,
        body: "Dates may shift by a day with moon sighting. Prepare your Khatam and daily routine.",
        href: "/ramadan",
        ctaLabel: "Prepare Hub",
      };
    }
  }

  return null;
}
