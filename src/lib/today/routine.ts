import type { AdhkarCategory } from "@/lib/adhkar/types";

export const TODAY_CHECKIN_PREFIX = "qcs-today-checkin-";
export const TODAY_STREAK_KEY = "qcs-today-streak";

export type TimeWindow = "morning" | "afternoon" | "evening" | "night";

export interface TodayCheckin {
  ayahReflected?: boolean;
  kahfRead?: boolean;
  surahMulkRead?: boolean;
}

export interface TodayStreakData {
  activeDays: Record<string, boolean>;
  bestStreak: number;
}

export interface DaySummaryItem {
  dateKey: string;
  shortDay: string;
  active: boolean;
  isToday: boolean;
}

export interface DailyStreakSummary {
  currentStreak: number;
  bestStreak: number;
  activeToday: boolean;
  last7Days: DaySummaryItem[];
}

export interface TimeOfDayWindowInfo {
  window: TimeWindow;
  greeting: string;
  suggestedAdhkar: {
    slug: AdhkarCategory;
    title: string;
    subtitle: string;
    href: string;
  };
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Returns YYYY-MM-DD in the visitor's local timezone. */
export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Shifts a local Date by N calendar days without mutating the input. */
function shiftLocalDays(date: Date, deltaDays: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + deltaDays);
}

/** True when the given local date falls on Friday (Jumu'ah). */
export function isFriday(date: Date = new Date()): boolean {
  return date.getDay() === 5;
}

/** Maps local hour to a calm greeting and time-appropriate adhkar category. */
export function getTimeOfDayWindow(date: Date = new Date()): TimeOfDayWindowInfo {
  const hour = date.getHours();

  if (hour >= 4 && hour <= 11) {
    return {
      window: "morning",
      greeting: "Good morning",
      suggestedAdhkar: {
        slug: "morning",
        title: "Morning Adhkar",
        subtitle: "Remembrance from Fajr to sunrise",
        href: "/adhkar/morning",
      },
    };
  }

  if (hour >= 12 && hour <= 15) {
    return {
      window: "afternoon",
      greeting: "Peace be upon you",
      suggestedAdhkar: {
        slug: "after-salah",
        title: "After Salah Adhkar",
        subtitle: "Authentic supplications post prayer",
        href: "/adhkar/after-salah",
      },
    };
  }

  if (hour >= 16 && hour <= 20) {
    return {
      window: "evening",
      greeting: "Good evening",
      suggestedAdhkar: {
        slug: "evening",
        title: "Evening Adhkar",
        subtitle: "Remembrance from Asr to sunset",
        href: "/adhkar/evening",
      },
    };
  }

  return {
    window: "night",
    greeting: "Peaceful night",
    suggestedAdhkar: {
      slug: "sleep",
      title: "Before Sleep Adhkar",
      subtitle: "Night protection & Surah Al-Mulk",
      href: "/adhkar/sleep",
    },
  };
}

/** Checks whether an epoch timestamp fell on the given local YYYY-MM-DD key. */
export function wasActiveOnLocalDate(timestamp: number | undefined, dateKey: string): boolean {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp <= 0) {
    return false;
  }
  return getTodayDateKey(new Date(timestamp)) === dateKey;
}

function readStreakData(): TodayStreakData {
  if (typeof window === "undefined") return { activeDays: {}, bestStreak: 0 };
  try {
    const raw = localStorage.getItem(TODAY_STREAK_KEY);
    if (!raw) return { activeDays: {}, bestStreak: 0 };
    const parsed = JSON.parse(raw);
    const activeDays: Record<string, boolean> = {};
    if (parsed && typeof parsed.activeDays === "object" && parsed.activeDays !== null) {
      for (const [k, v] of Object.entries(parsed.activeDays)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v === true) {
          activeDays[k] = true;
        }
      }
    }
    const bestStreak = typeof parsed?.bestStreak === "number" && parsed.bestStreak >= 0 ? parsed.bestStreak : 0;
    return { activeDays, bestStreak };
  } catch {
    return { activeDays: {}, bestStreak: 0 };
  }
}

function computeStreakAtDate(activeDays: Record<string, boolean>, date: Date): number {
  const todayKey = getTodayDateKey(date);
  let cursor = activeDays[todayKey] ? date : shiftLocalDays(date, -1);
  let streak = 0;

  // Cap loop at 400 days (matches pruning window)
  for (let i = 0; i < 400; i++) {
    const key = getTodayDateKey(cursor);
    if (!activeDays[key]) break;
    streak++;
    cursor = shiftLocalDays(cursor, -1);
  }

  return streak;
}

/** Marks the local date active and updates persisted best streak (pruning >400 days old). */
export function markDayActive(date: Date = new Date()): void {
  if (typeof window === "undefined") return;
  try {
    const data = readStreakData();
    const todayKey = getTodayDateKey(date);
    const cutoffKey = getTodayDateKey(shiftLocalDays(date, -400));

    const pruned: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(data.activeDays)) {
      if (v === true && k >= cutoffKey) {
        pruned[k] = true;
      }
    }
    pruned[todayKey] = true;

    const current = computeStreakAtDate(pruned, date);
    const bestStreak = Math.max(data.bestStreak, current);

    localStorage.setItem(
      TODAY_STREAK_KEY,
      JSON.stringify({ activeDays: pruned, bestStreak })
    );
  } catch {}
}

/** Loads manual daily check-in flags for the given local date. */
export function loadTodayCheckin(date: Date = new Date()): TodayCheckin {
  if (typeof window === "undefined") return {};
  try {
    const key = `${TODAY_CHECKIN_PREFIX}${getTodayDateKey(date)}`;
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return {
      ayahReflected: Boolean(parsed.ayahReflected),
      kahfRead: Boolean(parsed.kahfRead),
      surahMulkRead: Boolean(parsed.surahMulkRead),
    };
  } catch {
    return {};
  }
}

/** Toggles a daily check-in flag and marks the day active when enabled. */
export function toggleTodayCheckinFlag(
  flag: keyof TodayCheckin,
  date: Date = new Date()
): TodayCheckin {
  const current = loadTodayCheckin(date);
  const next: TodayCheckin = {
    ...current,
    [flag]: !current[flag],
  };

  if (typeof window !== "undefined") {
    try {
      const key = `${TODAY_CHECKIN_PREFIX}${getTodayDateKey(date)}`;
      localStorage.setItem(key, JSON.stringify(next));
      if (next[flag]) {
        markDayActive(date);
      }
    } catch {}
  }

  return next;
}

/** Returns current streak, best streak, today's status, and ordered 7-day history ending today. */
export function getDailyStreakSummary(date: Date = new Date()): DailyStreakSummary {
  const data = readStreakData();
  const todayKey = getTodayDateKey(date);
  const currentStreak = computeStreakAtDate(data.activeDays, date);
  const bestStreak = Math.max(data.bestStreak, currentStreak);
  const activeToday = Boolean(data.activeDays[todayKey]);

  const last7Days: DaySummaryItem[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dayDate = shiftLocalDays(date, offset);
    const key = getTodayDateKey(dayDate);
    last7Days.push({
      dateKey: key,
      shortDay: SHORT_DAYS[dayDate.getDay()],
      active: Boolean(data.activeDays[key]),
      isToday: offset === 0,
    });
  }

  return {
    currentStreak,
    bestStreak,
    activeToday,
    last7Days,
  };
}

/** Deletes all daily check-in and streak data stored by /today. */
export function clearTodayHabitData(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(TODAY_STREAK_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(TODAY_CHECKIN_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {}
}
