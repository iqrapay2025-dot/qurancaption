import { TOTAL_MUSHAF_PAGES } from "@/lib/planner/mushaf-grid";
import { getJuzByPage, getSurahByPage } from "@/lib/mushaf/data";

export const RAMADAN_KHATAM_KEY = "qcs-ramadan-khatam";

export const KHATAM_PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;

export type KhatamPrayerKey = (typeof KHATAM_PRAYERS)[number];
export type KhatamCount = 1 | 2 | 3;
export type KhatamStyle = "per-day" | "per-prayer";
export type KhatamTargetEndDay = 30 | 27;

export interface KhatamPlan {
  id: string;
  khatams: KhatamCount;
  style: KhatamStyle;
  startDay: number;
  targetEndDay: KhatamTargetEndDay;
  startPage: number;
  createdAt: string;
}

export interface CreateKhatamPlanInput {
  khatams: KhatamCount;
  style: KhatamStyle;
  startDay?: number;
  targetEndDay?: KhatamTargetEndDay;
  startPage?: number;
}

export interface KhatamPrayerChunk {
  prayer: KhatamPrayerKey;
  linearStartPage: number;
  linearEndPage: number;
  mushafStartPage: number;
  mushafEndPage: number;
  pageCount: number;
  completed: boolean;
}

export interface KhatamDaySchedule {
  day: number;
  linearStartPage: number;
  linearEndPage: number;
  mushafStartPage: number;
  mushafEndPage: number;
  pageCount: number;
  juzStart: number;
  juzEnd: number;
  surahId: number;
  surahLabel: string;
  completed: boolean;
  chunks?: KhatamPrayerChunk[];
}

export interface KhatamStore {
  version: 1;
  plan: KhatamPlan | null;
  completedDays: number[];
  completedChunks: Record<string, KhatamPrayerKey[]>;
  updatedAt: string;
}

export interface KhatamStats {
  totalPages: number;
  pagesCompleted: number;
  pagesRemaining: number;
  percentComplete: number;
  daysCompleted: number;
  totalDays: number;
  streakDays: number;
  expectedPagesByToday: number;
  deltaPages: number;
  status: "ahead" | "on-track" | "behind";
  remainingDaysFromToday: number;
  catchUpPagesPerDay: number;
}

const DEFAULT_STORE = (): KhatamStore => ({
  version: 1,
  plan: null,
  completedDays: [],
  completedChunks: {},
  updatedAt: new Date().toISOString(),
});

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function isKhatamCount(value: unknown): value is KhatamCount {
  return value === 1 || value === 2 || value === 3;
}

function isKhatamStyle(value: unknown): value is KhatamStyle {
  return value === "per-day" || value === "per-prayer";
}

function isTargetEndDay(value: unknown): value is KhatamTargetEndDay {
  return value === 30 || value === 27;
}

function isPrayerKey(value: unknown): value is KhatamPrayerKey {
  return typeof value === "string" && (KHATAM_PRAYERS as readonly string[]).includes(value);
}

/**
 * Convert a 1-based linear Khatam page (which may exceed 604 across multi-khatam plans)
 * back to its Madani Mushaf page (1..604).
 */
export function toMushafPage(linearPage: number): number {
  const normalized = Math.floor(linearPage) - 1;
  const mod = ((normalized % TOTAL_MUSHAF_PAGES) + TOTAL_MUSHAF_PAGES) % TOTAL_MUSHAF_PAGES;
  return mod + 1;
}

/**
 * Sanitize and normalize a KhatamPlan payload.
 */
export function normalizeKhatamPlan(input: CreateKhatamPlanInput & { id?: string; createdAt?: string }): KhatamPlan {
  const khatams: KhatamCount = isKhatamCount(input.khatams) ? input.khatams : 1;
  const style: KhatamStyle = isKhatamStyle(input.style) ? input.style : "per-day";
  const targetEndDay: KhatamTargetEndDay = isTargetEndDay(input.targetEndDay) ? input.targetEndDay : 30;
  const startDay = clampInt(input.startDay ?? 1, 1, targetEndDay);
  const startPage = clampInt(input.startPage ?? 1, 1, TOTAL_MUSHAF_PAGES);

  return {
    id: typeof input.id === "string" && input.id.trim() ? input.id : `khatam-${Date.now()}`,
    khatams,
    style,
    startDay,
    targetEndDay,
    startPage,
    createdAt: typeof input.createdAt === "string" && input.createdAt ? input.createdAt : new Date().toISOString(),
  };
}

/**
 * Build the day-by-day Khatam reading schedule from startDay..targetEndDay.
 * Uses exact integer floor+remainder distribution so every page from startPage through
 * TOTAL_MUSHAF_PAGES * khatams is covered cleanly with no gaps or overlaps.
 */
export function buildKhatamSchedule(plan: KhatamPlan, store?: KhatamStore | null): KhatamDaySchedule[] {
  const normalizedPlan = normalizeKhatamPlan(plan);
  const completedDaySet = new Set(store?.completedDays ?? []);
  const completedChunksMap = store?.completedChunks ?? {};

  const startDay = normalizedPlan.startDay;
  const endDay = normalizedPlan.targetEndDay;
  const dayCount = Math.max(1, endDay - startDay + 1);

  const linearStartBoundary = normalizedPlan.startPage;
  const linearEndBoundary = TOTAL_MUSHAF_PAGES * normalizedPlan.khatams;
  const totalPagesToAssign = Math.max(1, linearEndBoundary - linearStartBoundary + 1);

  const basePagesPerDay = Math.floor(totalPagesToAssign / dayCount);
  const remainderPages = totalPagesToAssign % dayCount;

  const schedule: KhatamDaySchedule[] = [];
  let cursor = linearStartBoundary;

  for (let i = 0; i < dayCount; i++) {
    const day = startDay + i;
    const pagesForDay = basePagesPerDay + (i < remainderPages ? 1 : 0);

    if (pagesForDay <= 0) {
      continue;
    }

    const linearStartPage = cursor;
    const linearEndPage = cursor + pagesForDay - 1;
    cursor = linearEndPage + 1;

    const mushafStartPage = toMushafPage(linearStartPage);
    const mushafEndPage = toMushafPage(linearEndPage);
    const juzStart = getJuzByPage(mushafStartPage);
    const juzEnd = getJuzByPage(mushafEndPage);

    const startSurahs = getSurahByPage(mushafStartPage);
    const endSurahs = getSurahByPage(mushafEndPage);
    const firstSurah = startSurahs[0];
    const lastSurah = endSurahs[endSurahs.length - 1] ?? firstSurah;
    const surahId = firstSurah?.id ?? 1;
    const surahLabel =
      firstSurah && lastSurah && firstSurah.id !== lastSurah.id
        ? `${firstSurah.name_simple} – ${lastSurah.name_simple}`
        : firstSurah?.name_simple ?? "Al-Fatihah";

    const dayKey = String(day);
    const dayCompletedChunks = new Set<KhatamPrayerKey>(completedChunksMap[dayKey] ?? []);
    const isDayMarkedDone = completedDaySet.has(day);

    let chunks: KhatamPrayerChunk[] | undefined;
    if (normalizedPlan.style === "per-prayer") {
      const prayerCount = KHATAM_PRAYERS.length;
      const chunkBase = Math.floor(pagesForDay / prayerCount);
      const chunkRem = pagesForDay % prayerCount;
      let chunkCursor = linearStartPage;

      chunks = [];
      for (let p = 0; p < prayerCount; p++) {
        const chunkPages = chunkBase + (p < chunkRem ? 1 : 0);
        if (chunkPages <= 0) continue;

        const cLinearStart = chunkCursor;
        const cLinearEnd = chunkCursor + chunkPages - 1;
        chunkCursor = cLinearEnd + 1;

        const prayer = KHATAM_PRAYERS[p];
        chunks.push({
          prayer,
          linearStartPage: cLinearStart,
          linearEndPage: cLinearEnd,
          mushafStartPage: toMushafPage(cLinearStart),
          mushafEndPage: toMushafPage(cLinearEnd),
          pageCount: chunkPages,
          completed: isDayMarkedDone || dayCompletedChunks.has(prayer),
        });
      }
    }

    const allChunksDone = Boolean(chunks && chunks.length > 0 && chunks.every((c) => c.completed));
    const completed = isDayMarkedDone || allChunksDone;

    schedule.push({
      day,
      linearStartPage,
      linearEndPage,
      mushafStartPage,
      mushafEndPage,
      pageCount: pagesForDay,
      juzStart,
      juzEnd,
      surahId,
      surahLabel,
      completed,
      chunks,
    });
  }

  return schedule;
}

/**
 * Compute reading progress, streak, ahead/behind delta, and gentle catch-up pace
 * without discarding previously completed days or chunks.
 */
export function computeKhatamStats(
  plan: KhatamPlan,
  store: KhatamStore | null,
  currentRamadanDay: number | null,
): KhatamStats {
  const schedule = buildKhatamSchedule(plan, store);
  const totalPages = schedule.reduce((sum, item) => sum + item.pageCount, 0);

  let pagesCompleted = 0;
  let daysCompleted = 0;

  for (const item of schedule) {
    if (item.completed) {
      pagesCompleted += item.pageCount;
      daysCompleted += 1;
    } else if (item.chunks) {
      for (const chunk of item.chunks) {
        if (chunk.completed) {
          pagesCompleted += chunk.pageCount;
        }
      }
    }
  }

  const pagesRemaining = Math.max(0, totalPages - pagesCompleted);
  const percentComplete = totalPages > 0 ? Math.min(100, Math.round((pagesCompleted / totalPages) * 100)) : 0;

  // Streak calculation: consecutive completed schedule days ending at today (or yesterday if today isn't marked yet)
  let streakDays = 0;
  if (schedule.length > 0) {
    let anchorIndex = schedule.length - 1;
    if (currentRamadanDay !== null) {
      const todayIndex = schedule.findIndex((item) => item.day === currentRamadanDay);
      if (todayIndex >= 0) {
        anchorIndex = schedule[todayIndex].completed ? todayIndex : todayIndex - 1;
      } else if (currentRamadanDay < schedule[0].day) {
        anchorIndex = -1;
      }
    } else {
      // Find latest completed day if no currentRamadanDay is supplied
      anchorIndex = -1;
      for (let i = schedule.length - 1; i >= 0; i--) {
        if (schedule[i].completed) {
          anchorIndex = i;
          break;
        }
      }
    }

    for (let i = anchorIndex; i >= 0; i--) {
      if (schedule[i].completed) {
        streakDays += 1;
      } else {
        break;
      }
    }
  }

  let expectedPagesByToday = 0;
  if (currentRamadanDay !== null) {
    for (const item of schedule) {
      if (item.day <= currentRamadanDay) {
        expectedPagesByToday += item.pageCount;
      }
    }
  }

  const deltaPages = pagesCompleted - expectedPagesByToday;
  const status: KhatamStats["status"] =
    deltaPages > 0 ? "ahead" : deltaPages < 0 ? "behind" : "on-track";

  const effectiveToday =
    currentRamadanDay === null
      ? plan.startDay
      : clampInt(currentRamadanDay, plan.startDay, plan.targetEndDay);
  const remainingDaysFromToday = Math.max(1, plan.targetEndDay - effectiveToday + 1);
  const catchUpPagesPerDay = pagesRemaining > 0 ? Math.ceil(pagesRemaining / remainingDaysFromToday) : 0;

  return {
    totalPages,
    pagesCompleted,
    pagesRemaining,
    percentComplete,
    daysCompleted,
    totalDays: schedule.length,
    streakDays,
    expectedPagesByToday,
    deltaPages,
    status,
    remainingDaysFromToday,
    catchUpPagesPerDay,
  };
}

function sanitizeStore(raw: unknown): KhatamStore | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;

  let plan: KhatamPlan | null = null;
  if (candidate.plan !== null && candidate.plan !== undefined) {
    if (typeof candidate.plan !== "object") return null;
    const rawPlan = candidate.plan as Record<string, unknown>;
    if (!isKhatamCount(rawPlan.khatams) || !isKhatamStyle(rawPlan.style)) {
      return null;
    }
    plan = normalizeKhatamPlan({
      id: typeof rawPlan.id === "string" ? rawPlan.id : undefined,
      khatams: rawPlan.khatams,
      style: rawPlan.style,
      startDay: typeof rawPlan.startDay === "number" ? rawPlan.startDay : 1,
      targetEndDay: isTargetEndDay(rawPlan.targetEndDay) ? rawPlan.targetEndDay : 30,
      startPage: typeof rawPlan.startPage === "number" ? rawPlan.startPage : 1,
      createdAt: typeof rawPlan.createdAt === "string" ? rawPlan.createdAt : undefined,
    });
  }

  const completedDays = Array.isArray(candidate.completedDays)
    ? Array.from(
        new Set(
          candidate.completedDays
            .filter((d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= 30),
        ),
      ).sort((a, b) => a - b)
    : [];

  const completedChunks: Record<string, KhatamPrayerKey[]> = {};
  if (candidate.completedChunks && typeof candidate.completedChunks === "object") {
    for (const [key, val] of Object.entries(candidate.completedChunks as Record<string, unknown>)) {
      const dayNum = Number(key);
      if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 30 || !Array.isArray(val)) continue;
      const prayers = Array.from(new Set(val.filter(isPrayerKey)));
      if (prayers.length > 0) {
        completedChunks[String(dayNum)] = prayers;
      }
    }
  }

  return {
    version: 1,
    plan,
    completedDays,
    completedChunks,
    updatedAt: typeof candidate.updatedAt === "string" ? candidate.updatedAt : new Date().toISOString(),
  };
}

/**
 * Safely load the Khatam store from localStorage. Returns a default empty store during SSR
 * or when storage is unavailable/corrupt.
 */
export function loadKhatamStore(): KhatamStore {
  if (typeof window === "undefined") return DEFAULT_STORE();
  try {
    const raw = window.localStorage.getItem(RAMADAN_KHATAM_KEY);
    if (!raw) return DEFAULT_STORE();
    const parsed = JSON.parse(raw);
    return sanitizeStore(parsed) ?? DEFAULT_STORE();
  } catch {
    return DEFAULT_STORE();
  }
}

/**
 * Persist the Khatam store to localStorage safely.
 */
export function saveKhatamStore(store: KhatamStore): KhatamStore {
  const next: KhatamStore = {
    ...store,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RAMADAN_KHATAM_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / private-browsing storage errors
    }
  }
  return next;
}

/**
 * Create (or replace) the active Khatam plan while preserving or resetting progress cleanly.
 * By default starts fresh when creating a brand-new plan, or keeps existing progress when requested.
 */
export function createKhatamPlan(
  input: CreateKhatamPlanInput,
  options?: { preserveProgress?: boolean },
): KhatamStore {
  const existing = loadKhatamStore();
  const plan = normalizeKhatamPlan(input);
  const store: KhatamStore = {
    version: 1,
    plan,
    completedDays: options?.preserveProgress ? existing.completedDays : [],
    completedChunks: options?.preserveProgress ? existing.completedChunks : {},
    updatedAt: new Date().toISOString(),
  };
  return saveKhatamStore(store);
}

/**
 * Toggle completion for an entire Ramadan day in localStorage.
 * Syncs per-prayer chunks for that day so stats stay consistent.
 */
export function toggleKhatamDay(day: number, currentStore?: KhatamStore): KhatamStore {
  const store = currentStore ?? loadKhatamStore();
  const dayKey = String(day);
  const completedSet = new Set(store.completedDays);
  const nextChunks = { ...store.completedChunks };

  if (completedSet.has(day)) {
    completedSet.delete(day);
    delete nextChunks[dayKey];
  } else {
    completedSet.add(day);
    if (store.plan?.style === "per-prayer") {
      nextChunks[dayKey] = [...KHATAM_PRAYERS];
    }
  }

  return saveKhatamStore({
    ...store,
    completedDays: Array.from(completedSet).sort((a, b) => a - b),
    completedChunks: nextChunks,
  });
}

/**
 * Toggle a single prayer chunk on a given day. Automatically marks the day complete
 * when all scheduled prayer chunks on that day are completed.
 */
export function toggleKhatamChunk(
  day: number,
  prayer: KhatamPrayerKey,
  currentStore?: KhatamStore,
): KhatamStore {
  const store = currentStore ?? loadKhatamStore();
  const dayKey = String(day);

  const scheduleDay = store.plan
    ? buildKhatamSchedule(store.plan, store).find((d) => d.day === day)
    : undefined;
  const activePrayers: KhatamPrayerKey[] =
    scheduleDay?.chunks?.map((c) => c.prayer) ?? [...KHATAM_PRAYERS];

  const currentForDay = store.completedDays.includes(day)
    ? new Set<KhatamPrayerKey>(activePrayers)
    : new Set<KhatamPrayerKey>(store.completedChunks[dayKey] ?? []);

  if (currentForDay.has(prayer)) {
    currentForDay.delete(prayer);
  } else {
    currentForDay.add(prayer);
  }

  const nextChunks = { ...store.completedChunks };
  const arr = activePrayers.filter((p) => currentForDay.has(p));
  if (arr.length > 0) {
    nextChunks[dayKey] = arr;
  } else {
    delete nextChunks[dayKey];
  }

  const completedDaysSet = new Set(store.completedDays);
  const allDone = activePrayers.length > 0 && arr.length === activePrayers.length;
  if (allDone) {
    completedDaysSet.add(day);
  } else {
    completedDaysSet.delete(day);
  }

  return saveKhatamStore({
    ...store,
    completedDays: Array.from(completedDaysSet).sort((a, b) => a - b),
    completedChunks: nextChunks,
  });
}

/**
 * Reset the saved Khatam plan and progress.
 */
export function resetKhatamStore(): KhatamStore {
  const empty = DEFAULT_STORE();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(RAMADAN_KHATAM_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return empty;
}

/**
 * Export the current Khatam store as formatted JSON.
 */
export function exportKhatamJson(store?: KhatamStore): string {
  const target = store ?? loadKhatamStore();
  return JSON.stringify(target, null, 2);
}

/**
 * Validate and import a Khatam JSON backup, persisting it on success.
 */
export function importKhatamJson(raw: string): { ok: true; store: KhatamStore } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    const sanitized = sanitizeStore(parsed);
    if (!sanitized || !sanitized.plan) {
      return {
        ok: false,
        error: "Invalid Khatam backup file. Expected a saved Khatam plan object.",
      };
    }
    const saved = saveKhatamStore(sanitized);
    return { ok: true, store: saved };
  } catch {
    return {
      ok: false,
      error: "Could not parse JSON file. Please choose a valid Khatam export.",
    };
  }
}
