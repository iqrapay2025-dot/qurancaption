import { RAMADAN_SETTINGS_KEY } from "./dates";
import { buildKhatamSchedule, loadKhatamStore, RAMADAN_KHATAM_KEY } from "./khatam";

export const RAMADAN_TRACKER_KEY = "qcs-ramadan-tracker";
export const LAST_TEN_NIGHTS = [21, 22, 23, 24, 25, 26, 27, 28, 29, 30] as const;

export type FastingStatus = "yes" | "no" | "excused" | null;

export interface RamadanDayLog {
  day: number;
  dateKey: string;
  fasted: FastingStatus;
  suhoor: boolean;
  taraweeh: boolean;
  pagesRead: number;
  sadaqah: boolean;
  sadaqahNote?: string;
  adhkarDone: boolean;
  journal?: string;
  updatedAt: string;
}

export type LastTenNightTaskKey = "qiyamExtra" | "extraDhikr" | "laylatDua";

export interface LastTenNightLog {
  night: number;
  qiyamExtra: boolean;
  extraDhikr: boolean;
  laylatDua: boolean;
  updatedAt: string;
}

export interface RamadanTrackerStore {
  version: 1;
  days: Record<string, RamadanDayLog>;
  lastTenNights: Record<string, LastTenNightLog>;
  qadaAdjustment: number;
  updatedAt: string;
}

export interface RamadanTrackerStats {
  fastsCompleted: number;
  excusedDays: number;
  missedDays: number;
  currentStreak: number;
  bestStreak: number;
  totalPagesRead: number;
  qadaOwed: number;
}

export interface IslamicNightInfo {
  tonightNumber: number | null;
  isAfterMaghrib: boolean;
  isLastTenActive: boolean;
  isOddNight: boolean;
  allLastTenNights: readonly number[];
}

const DEFAULT_STORE = (): RamadanTrackerStore => ({
  version: 1,
  days: {},
  lastTenNights: {},
  qadaAdjustment: 0,
  updatedAt: new Date().toISOString(),
});

export function createEmptyDayLog(day: number, dateKey: string): RamadanDayLog {
  return {
    day,
    dateKey,
    fasted: null,
    suhoor: false,
    taraweeh: false,
    pagesRead: 0,
    sadaqah: false,
    sadaqahNote: "",
    adhkarDone: false,
    journal: "",
    updatedAt: new Date().toISOString(),
  };
}

export function getDateKeyLocal(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getGregorianDateKeyForRamadanDay(expectedStartDate: Date, day: number): string {
  const target = new Date(
    expectedStartDate.getFullYear(),
    expectedStartDate.getMonth(),
    expectedStartDate.getDate() + (day - 1),
  );
  return getDateKeyLocal(target);
}

/**
 * Determine whether the Last 10 Nights mode is active and compute the current Islamic
 * night number, switching to Day+1 at Maghrib (sunset).
 * Hides automatically before Night 21 (e.g., Day 20 before Maghrib) and after Day 30 Maghrib.
 */
export function getIslamicNightInfo(
  dayOfRamadan: number | null,
  now: Date = new Date(),
  maghribTimeStr?: string | null,
): IslamicNightInfo {
  if (dayOfRamadan === null || !Number.isInteger(dayOfRamadan) || dayOfRamadan < 1 || dayOfRamadan > 30) {
    return {
      tonightNumber: null,
      isAfterMaghrib: false,
      isLastTenActive: false,
      isOddNight: false,
      allLastTenNights: LAST_TEN_NIGHTS,
    };
  }

  let maghribMinutes = 18 * 60 + 30;
  if (typeof maghribTimeStr === "string") {
    const m = maghribTimeStr.match(/(\d{1,2}):(\d{2})/);
    if (m) {
      const hh = Number(m[1]);
      const mm = Number(m[2]);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        maghribMinutes = hh * 60 + mm;
      }
    }
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const isAfterMaghrib = nowMinutes >= maghribMinutes;
  const candidateNight = isAfterMaghrib ? dayOfRamadan + 1 : dayOfRamadan;

  if (candidateNight > 30) {
    return {
      tonightNumber: null,
      isAfterMaghrib,
      isLastTenActive: false,
      isOddNight: false,
      allLastTenNights: LAST_TEN_NIGHTS,
    };
  }

  const isLastTenActive = candidateNight >= 21 && candidateNight <= 30;
  return {
    tonightNumber: candidateNight,
    isAfterMaghrib,
    isLastTenActive,
    isOddNight: isLastTenActive && candidateNight % 2 === 1,
    allLastTenNights: LAST_TEN_NIGHTS,
  };
}

/**
 * Compute aggregate fasting counts, streaks, Quran pages, and Qada owed.
 * Excused days ("excused") do NOT break streaks, though they do not increment fastsCompleted
 * and remain tracked for Qada awareness. Only "no" or an unlogged gap breaks a streak.
 */
export function computeTrackerStats(
  store: RamadanTrackerStore,
  referenceDay?: number | null,
): RamadanTrackerStats {
  let fastsCompleted = 0;
  let excusedDays = 0;
  let missedDays = 0;
  let totalPagesRead = 0;

  let runningBest = 0;
  let bestStreak = 0;
  let highestLoggedDay = 0;

  for (let day = 1; day <= 30; day++) {
    const entry = store.days[String(day)];
    if (!entry) {
      runningBest = 0;
      continue;
    }

    highestLoggedDay = day;
    totalPagesRead += Math.max(0, Number(entry.pagesRead) || 0);

    if (entry.fasted === "yes") {
      fastsCompleted += 1;
      runningBest += 1;
      if (runningBest > bestStreak) {
        bestStreak = runningBest;
      }
    } else if (entry.fasted === "excused") {
      excusedDays += 1;
      // Excused preserves the ongoing streak without incrementing fastsCompleted
    } else if (entry.fasted === "no") {
      missedDays += 1;
      runningBest = 0;
    } else {
      runningBest = 0;
    }
  }

  let currentStreak = 0;
  let anchor =
    typeof referenceDay === "number" && referenceDay >= 1 && referenceDay <= 30
      ? referenceDay
      : highestLoggedDay;

  if (anchor >= 1) {
    // Allow today-in-progress to remain unlogged without penalizing yesterday's ongoing streak
    const anchorEntry = store.days[String(anchor)];
    if (!anchorEntry || anchorEntry.fasted === null) {
      anchor -= 1;
    }

    for (let day = anchor; day >= 1; day--) {
      const entry = store.days[String(day)];
      if (!entry || entry.fasted === null || entry.fasted === "no") {
        break;
      }
      if (entry.fasted === "yes") {
        currentStreak += 1;
      }
      // If "excused", continue scanning backward without breaking currentStreak
    }
  }

  const qadaOwed = Math.max(0, missedDays + excusedDays + (store.qadaAdjustment || 0));

  return {
    fastsCompleted,
    excusedDays,
    missedDays,
    currentStreak,
    bestStreak,
    totalPagesRead,
    qadaOwed,
  };
}

/**
 * Look up the scheduled Khatam pages for a Ramadan day if the user created a Khatam plan.
 */
export function getPrefilledKhatamPages(day: number): number {
  const khatamStore = loadKhatamStore();
  if (!khatamStore.plan) return 0;
  const item = buildKhatamSchedule(khatamStore.plan, khatamStore).find((d) => d.day === day);
  return item ? item.pageCount : 0;
}

/**
 * Read whether the visitor completed at least one Adhkar item on the given local dateKey.
 */
export function isAdhkarDoneOnDate(dateKey: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(`qcs-adhkar-completed-${dateKey}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

function sanitizeStore(raw: unknown): RamadanTrackerStore | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const days: Record<string, RamadanDayLog> = {};
  if (obj.days && typeof obj.days === "object") {
    for (const [key, val] of Object.entries(obj.days as Record<string, unknown>)) {
      const dayNum = Number(key);
      if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 30 || !val || typeof val !== "object") {
        continue;
      }
      const d = val as Record<string, unknown>;
      const fasted: FastingStatus =
        d.fasted === "yes" || d.fasted === "no" || d.fasted === "excused" ? d.fasted : null;
      days[String(dayNum)] = {
        day: dayNum,
        dateKey: typeof d.dateKey === "string" ? d.dateKey : "",
        fasted,
        suhoor: Boolean(d.suhoor),
        taraweeh: Boolean(d.taraweeh),
        pagesRead: typeof d.pagesRead === "number" && Number.isFinite(d.pagesRead) ? Math.max(0, Math.floor(d.pagesRead)) : 0,
        sadaqah: Boolean(d.sadaqah),
        sadaqahNote: typeof d.sadaqahNote === "string" ? d.sadaqahNote.slice(0, 200) : "",
        adhkarDone: Boolean(d.adhkarDone),
        journal: typeof d.journal === "string" ? d.journal.slice(0, 400) : "",
        updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : new Date().toISOString(),
      };
    }
  }

  const lastTenNights: Record<string, LastTenNightLog> = {};
  if (obj.lastTenNights && typeof obj.lastTenNights === "object") {
    for (const [key, val] of Object.entries(obj.lastTenNights as Record<string, unknown>)) {
      const nightNum = Number(key);
      if (!Number.isInteger(nightNum) || nightNum < 21 || nightNum > 30 || !val || typeof val !== "object") {
        continue;
      }
      const n = val as Record<string, unknown>;
      lastTenNights[String(nightNum)] = {
        night: nightNum,
        qiyamExtra: Boolean(n.qiyamExtra),
        extraDhikr: Boolean(n.extraDhikr),
        laylatDua: Boolean(n.laylatDua),
        updatedAt: typeof n.updatedAt === "string" ? n.updatedAt : new Date().toISOString(),
      };
    }
  }

  return {
    version: 1,
    days,
    lastTenNights,
    qadaAdjustment:
      typeof obj.qadaAdjustment === "number" && Number.isFinite(obj.qadaAdjustment)
        ? Math.trunc(obj.qadaAdjustment)
        : 0,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

export function loadTrackerStore(): RamadanTrackerStore {
  if (typeof window === "undefined") return DEFAULT_STORE();
  try {
    const raw = window.localStorage.getItem(RAMADAN_TRACKER_KEY);
    if (!raw) return DEFAULT_STORE();
    return sanitizeStore(JSON.parse(raw)) ?? DEFAULT_STORE();
  } catch {
    return DEFAULT_STORE();
  }
}

export function saveTrackerStore(store: RamadanTrackerStore): RamadanTrackerStore {
  const next: RamadanTrackerStore = {
    ...store,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RAMADAN_TRACKER_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / private browsing errors
    }
  }
  return next;
}

export function upsertDayLog(
  day: number,
  patch: Partial<Omit<RamadanDayLog, "day" | "updatedAt">>,
  currentStore?: RamadanTrackerStore,
): RamadanTrackerStore {
  const store = currentStore ?? loadTrackerStore();
  const key = String(day);
  const existing = store.days[key] ?? createEmptyDayLog(day, patch.dateKey ?? "");
  const updated: RamadanDayLog = {
    ...existing,
    ...patch,
    day,
    pagesRead:
      patch.pagesRead !== undefined
        ? Math.max(0, Math.floor(Number(patch.pagesRead) || 0))
        : existing.pagesRead,
    updatedAt: new Date().toISOString(),
  };

  return saveTrackerStore({
    ...store,
    days: {
      ...store.days,
      [key]: updated,
    },
  });
}

export function adjustQada(delta: number, currentStore?: RamadanTrackerStore): RamadanTrackerStore {
  const store = currentStore ?? loadTrackerStore();
  let missedOrExcused = 0;
  for (let d = 1; d <= 30; d++) {
    const fasted = store.days[String(d)]?.fasted;
    if (fasted === "no" || fasted === "excused") {
      missedOrExcused += 1;
    }
  }

  const nextAdj = store.qadaAdjustment + Math.trunc(delta);
  const clampedAdj = Math.max(-missedOrExcused, nextAdj);

  return saveTrackerStore({
    ...store,
    qadaAdjustment: clampedAdj,
  });
}

export function toggleLastTenNightTask(
  night: number,
  task: LastTenNightTaskKey,
  currentStore?: RamadanTrackerStore,
): RamadanTrackerStore {
  const store = currentStore ?? loadTrackerStore();
  const key = String(night);
  const existing: LastTenNightLog = store.lastTenNights[key] ?? {
    night,
    qiyamExtra: false,
    extraDhikr: false,
    laylatDua: false,
    updatedAt: new Date().toISOString(),
  };

  const nextNight: LastTenNightLog = {
    ...existing,
    [task]: !existing[task],
    updatedAt: new Date().toISOString(),
  };

  return saveTrackerStore({
    ...store,
    lastTenNights: {
      ...store.lastTenNights,
      [key]: nextNight,
    },
  });
}

export function exportTrackerJson(store?: RamadanTrackerStore): string {
  const target = store ?? loadTrackerStore();
  return JSON.stringify(target, null, 2);
}

/**
 * Remove all client-stored Ramadan data (tracker, Khatam plan, and seasonal settings).
 */
export function deleteAllRamadanData(): RamadanTrackerStore {
  const empty = DEFAULT_STORE();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(RAMADAN_TRACKER_KEY);
      window.localStorage.removeItem(RAMADAN_KHATAM_KEY);
      window.localStorage.removeItem(RAMADAN_SETTINGS_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return empty;
}
