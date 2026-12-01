import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOTAL_MUSHAF_PAGES } from "@/lib/planner/mushaf-grid";
import {
  buildKhatamSchedule,
  computeKhatamStats,
  createKhatamPlan,
  exportKhatamJson,
  importKhatamJson,
  KHATAM_PRAYERS,
  loadKhatamStore,
  normalizeKhatamPlan,
  RAMADAN_KHATAM_KEY,
  resetKhatamStore,
  toggleKhatamChunk,
  toggleKhatamDay,
  toMushafPage,
  type KhatamPlan,
  type KhatamStore,
} from "./khatam";

function createPlan(overrides: Partial<KhatamPlan> = {}): KhatamPlan {
  return normalizeKhatamPlan({
    id: "test-plan",
    khatams: 1,
    style: "per-day",
    startDay: 1,
    targetEndDay: 30,
    startPage: 1,
    createdAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  });
}

describe("ramadan khatam planner math", () => {
  it("maps linear pages modulo 604 back to Madani Mushaf pages 1..604", () => {
    expect(toMushafPage(1)).toBe(1);
    expect(toMushafPage(604)).toBe(604);
    expect(toMushafPage(605)).toBe(1);
    expect(toMushafPage(1208)).toBe(604);
    expect(toMushafPage(1812)).toBe(604);
  });

  it.each([1, 2, 3] as const)(
    "distributes %i khatam(s) cleanly across 30 days with zero gaps or overlaps",
    (khatams) => {
      const plan = createPlan({ khatams, targetEndDay: 30 });
      const schedule = buildKhatamSchedule(plan);

      expect(schedule).toHaveLength(30);
      expect(schedule[0].day).toBe(1);
      expect(schedule[0].linearStartPage).toBe(1);
      expect(schedule[0].mushafStartPage).toBe(1);

      const expectedTotal = TOTAL_MUSHAF_PAGES * khatams;
      const last = schedule[schedule.length - 1];
      expect(last.day).toBe(30);
      expect(last.linearEndPage).toBe(expectedTotal);
      expect(last.mushafEndPage).toBe(TOTAL_MUSHAF_PAGES);

      const sumPages = schedule.reduce((sum, d) => sum + d.pageCount, 0);
      expect(sumPages).toBe(expectedTotal);

      for (let i = 1; i < schedule.length; i++) {
        expect(schedule[i].linearStartPage).toBe(schedule[i - 1].linearEndPage + 1);
      }

      // Metadata sanity
      expect(schedule[0].juzStart).toBe(1);
      expect(last.juzEnd).toBe(30);
      expect(schedule[0].surahId).toBe(1);
      expect(schedule[0].surahLabel.length).toBeGreaterThan(0);
    },
  );

  it("supports finishing on Night 27", () => {
    const plan = createPlan({ khatams: 1, targetEndDay: 27 });
    const schedule = buildKhatamSchedule(plan);

    expect(schedule).toHaveLength(27);
    expect(schedule[0].day).toBe(1);
    expect(schedule[schedule.length - 1].day).toBe(27);
    expect(schedule[schedule.length - 1].linearEndPage).toBe(604);
    expect(schedule[schedule.length - 1].mushafEndPage).toBe(604);
    expect(schedule.reduce((s, d) => s + d.pageCount, 0)).toBe(604);
  });

  it("supports starting mid-Ramadan from a custom Mushaf page", () => {
    const plan = createPlan({ khatams: 1, startDay: 11, targetEndDay: 30, startPage: 202 });
    const schedule = buildKhatamSchedule(plan);

    expect(schedule).toHaveLength(20);
    expect(schedule[0].day).toBe(11);
    expect(schedule[0].mushafStartPage).toBe(202);
    expect(schedule[schedule.length - 1].mushafEndPage).toBe(604);
    expect(schedule.reduce((s, d) => s + d.pageCount, 0)).toBe(604 - 202 + 1);
  });

  it("splits each day into 5 contiguous prayer chunks when style is per-prayer", () => {
    const plan = createPlan({ khatams: 1, style: "per-prayer", targetEndDay: 30 });
    const schedule = buildKhatamSchedule(plan);

    for (const day of schedule) {
      expect(day.chunks).toBeDefined();
      expect(day.chunks).toHaveLength(KHATAM_PRAYERS.length);
      const chunks = day.chunks!;
      expect(chunks.map((c) => c.prayer)).toEqual([...KHATAM_PRAYERS]);
      expect(chunks[0].linearStartPage).toBe(day.linearStartPage);
      expect(chunks[chunks.length - 1].linearEndPage).toBe(day.linearEndPage);
      expect(chunks.reduce((s, c) => s + c.pageCount, 0)).toBe(day.pageCount);

      for (let i = 1; i < chunks.length; i++) {
        expect(chunks[i].linearStartPage).toBe(chunks[i - 1].linearEndPage + 1);
      }
    }
  });

  it("computes behind/catch-up pace accurately without losing completed history", () => {
    const plan = createPlan({ khatams: 1, targetEndDay: 30 });
    const store: KhatamStore = {
      version: 1,
      plan,
      completedDays: [1, 2],
      completedChunks: {},
      updatedAt: "2026-02-25T00:00:00.000Z",
    };

    const stats = computeKhatamStats(plan, store, 10);
    expect(stats.daysCompleted).toBe(2);
    expect(stats.pagesCompleted).toBe(21 + 21);
    expect(stats.pagesRemaining).toBe(604 - 42);
    expect(stats.status).toBe("behind");
    expect(stats.deltaPages).toBeLessThan(0);
    expect(stats.remainingDaysFromToday).toBe(21); // days 10..30 inclusive
    expect(stats.catchUpPagesPerDay).toBe(Math.ceil((604 - 42) / 21));
    expect(stats.streakDays).toBe(0); // day 9 and 10 not yet completed

    // Completed days up to today give healthy streak and ahead/on-track status
    const onTrackStore: KhatamStore = {
      ...store,
      completedDays: [1, 2, 3, 4, 5],
    };
    const day5Stats = computeKhatamStats(plan, onTrackStore, 5);
    expect(day5Stats.status).toBe("on-track");
    expect(day5Stats.streakDays).toBe(5);
  });
});

describe("ramadan khatam storage, toggles, and JSON backup", () => {
  beforeEach(() => {
    const storeMap = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storeMap.set(k, v);
        },
        removeItem: (k: string) => {
          storeMap.delete(k);
        },
      },
    });
  });

  it("creates plans, toggles days & prayer chunks, and resets cleanly", () => {
    const created = createKhatamPlan({ khatams: 1, style: "per-prayer", targetEndDay: 30 });
    expect(created.plan?.khatams).toBe(1);
    expect(window.localStorage.getItem(RAMADAN_KHATAM_KEY)).toBeTruthy();

    // Toggle individual chunks for day 1
    let current = created;
    for (const prayer of KHATAM_PRAYERS.slice(0, 4)) {
      current = toggleKhatamChunk(1, prayer, current);
      expect(current.completedDays).not.toContain(1);
    }
    current = toggleKhatamChunk(1, "Isha", current);
    expect(current.completedDays).toContain(1);

    // Toggling full day 2 adds it and syncs chunks
    current = toggleKhatamDay(2, current);
    expect(current.completedDays).toContain(2);
    expect(current.completedChunks["2"]).toHaveLength(5);

    const loaded = loadKhatamStore();
    expect(loaded.completedDays).toEqual([1, 2]);

    const cleared = resetKhatamStore();
    expect(cleared.plan).toBeNull();
    expect(loadKhatamStore().plan).toBeNull();
  });

  it("exports valid JSON and rejects malformed imports", () => {
    const store = createKhatamPlan({ khatams: 2, style: "per-day", targetEndDay: 27 });
    const withDay = toggleKhatamDay(1, store);
    const json = exportKhatamJson(withDay);

    resetKhatamStore();
    expect(loadKhatamStore().plan).toBeNull();

    const imported = importKhatamJson(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.store.plan?.khatams).toBe(2);
      expect(imported.store.plan?.targetEndDay).toBe(27);
      expect(imported.store.completedDays).toEqual([1]);
    }

    expect(importKhatamJson("not-json").ok).toBe(false);
    expect(importKhatamJson(JSON.stringify({ version: 1, plan: null })).ok).toBe(false);
    expect(importKhatamJson(JSON.stringify({ plan: { khatams: 99, style: "bad" } })).ok).toBe(false);
  });
});
