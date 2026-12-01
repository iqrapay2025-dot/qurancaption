import { beforeEach, describe, expect, it, vi } from "vitest";
import { RAMADAN_SETTINGS_KEY } from "./dates";
import { RAMADAN_KHATAM_KEY } from "./khatam";
import {
  adjustQada,
  computeTrackerStats,
  createEmptyDayLog,
  deleteAllRamadanData,
  exportTrackerJson,
  getIslamicNightInfo,
  loadTrackerStore,
  RAMADAN_TRACKER_KEY,
  toggleLastTenNightTask,
  upsertDayLog,
  type RamadanTrackerStore,
} from "./tracker";

function makeStore(
  statuses: Record<number, "yes" | "no" | "excused">,
  extra?: Partial<RamadanTrackerStore>,
): RamadanTrackerStore {
  const days: RamadanTrackerStore["days"] = {};
  for (const [dayStr, status] of Object.entries(statuses)) {
    const day = Number(dayStr);
    days[String(day)] = {
      ...createEmptyDayLog(day, `2026-03-${String(day).padStart(2, "0")}`),
      fasted: status,
      pagesRead: status === "yes" ? 20 : 0,
    };
  }
  return {
    version: 1,
    days,
    lastTenNights: {},
    qadaAdjustment: 0,
    updatedAt: "2026-03-10T00:00:00.000Z",
    ...extra,
  };
}

describe("ramadan tracker stats & streak logic", () => {
  it("preserves streaks across excused days without inflating fastsCompleted", () => {
    const store = makeStore({
      1: "yes",
      2: "yes",
      3: "excused",
      4: "yes",
      5: "yes",
    });

    const stats = computeTrackerStats(store, 5);
    expect(stats.fastsCompleted).toBe(4);
    expect(stats.excusedDays).toBe(1);
    expect(stats.missedDays).toBe(0);
    expect(stats.currentStreak).toBe(4);
    expect(stats.bestStreak).toBe(4);
    expect(stats.qadaOwed).toBe(1);
    expect(stats.totalPagesRead).toBe(80);
  });

  it("breaks streak on missed ('no') day and allows today to remain unlogged without penalty", () => {
    const store = makeStore({
      1: "yes",
      2: "yes",
      3: "no",
      4: "yes",
      5: "excused",
    });

    // Day 6 is still in progress (unlogged)
    const stats = computeTrackerStats(store, 6);
    expect(stats.fastsCompleted).toBe(3);
    expect(stats.excusedDays).toBe(1);
    expect(stats.missedDays).toBe(1);
    expect(stats.currentStreak).toBe(1); // Day 4 yes + Day 5 excused after Day 3 'no'
    expect(stats.bestStreak).toBe(2); // Days 1-2 before Day 3 'no'
    expect(stats.qadaOwed).toBe(2);
  });

  it("allows adjusting qada counter manually and never drops below 0", () => {
    let store = upsertDayLog(1, { fasted: "no" });
    store = upsertDayLog(2, { fasted: "excused" }, store);

    expect(computeTrackerStats(store, 2).qadaOwed).toBe(2);

    store = adjustQada(-1, store);
    expect(computeTrackerStats(store, 2).qadaOwed).toBe(1);

    // Adjusting way below 0 clamps cleanly at 0
    store = adjustQada(-5, store);
    expect(computeTrackerStats(store, 2).qadaOwed).toBe(0);

    // Adding back increments properly
    store = adjustQada(2, store);
    expect(computeTrackerStats(store, 2).qadaOwed).toBe(2);
  });
});

describe("Islamic Last 10 Nights Maghrib switching", () => {
  it("switches night number strictly at Maghrib", () => {
    // Day 20 before Maghrib (18:45): still Day 20, Last 10 Nights not active yet
    const day20Afternoon = new Date(2026, 2, 10, 15, 0, 0);
    const before = getIslamicNightInfo(20, day20Afternoon, "18:45");
    expect(before.isAfterMaghrib).toBe(false);
    expect(before.isLastTenActive).toBe(false);
    expect(before.tonightNumber).toBe(20);

    // Day 20 at Maghrib (18:45): Night 21 starts!
    const day20Maghrib = new Date(2026, 2, 10, 18, 45, 0);
    const atMaghrib = getIslamicNightInfo(20, day20Maghrib, "18:45");
    expect(atMaghrib.isAfterMaghrib).toBe(true);
    expect(atMaghrib.isLastTenActive).toBe(true);
    expect(atMaghrib.tonightNumber).toBe(21);
    expect(atMaghrib.isOddNight).toBe(true);

    // Day 26 at 19:00 -> Night 27 begins!
    const day26Evening = new Date(2026, 2, 16, 19, 0, 0);
    const night27 = getIslamicNightInfo(26, day26Evening, "18:48");
    expect(night27.isLastTenActive).toBe(true);
    expect(night27.tonightNumber).toBe(27);
    expect(night27.isOddNight).toBe(true);

    // Day 30 before Maghrib -> Night 30 active; Day 30 at/after Maghrib -> Ramadan ended
    const day30Afternoon = new Date(2026, 2, 20, 14, 0, 0);
    expect(getIslamicNightInfo(30, day30Afternoon, "18:50").isLastTenActive).toBe(true);

    const day30Evening = new Date(2026, 2, 20, 19, 0, 0);
    const eidEve = getIslamicNightInfo(30, day30Evening, "18:50");
    expect(eidEve.isLastTenActive).toBe(false);
    expect(eidEve.tonightNumber).toBeNull();
  });

  it("hides Last 10 Nights outside Ramadan", () => {
    const info = getIslamicNightInfo(null, new Date(2026, 5, 1, 20, 0, 0), "19:00");
    expect(info.isLastTenActive).toBe(false);
    expect(info.tonightNumber).toBeNull();
  });
});

describe("tracker persistence, night tasks, export, and delete all data", () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => {
          map.set(k, v);
        },
        removeItem: (k: string) => {
          map.delete(k);
        },
      },
    });
  });

  it("persists daily logs, Last 10 Nights checkboxes, exports JSON, and deletes all Ramadan data", () => {
    let store = upsertDayLog(21, {
      dateKey: "2026-03-11",
      fasted: "yes",
      suhoor: true,
      taraweeh: true,
      pagesRead: 22,
      sadaqah: true,
      sadaqahNote: "Iftar meal",
      journal: "Peaceful night prayer",
    });

    store = toggleLastTenNightTask(21, "laylatDua", store);
    store = toggleLastTenNightTask(21, "qiyamExtra", store);

    const reloaded = loadTrackerStore();
    expect(reloaded.days["21"].fasted).toBe("yes");
    expect(reloaded.days["21"].sadaqahNote).toBe("Iftar meal");
    expect(reloaded.lastTenNights["21"].laylatDua).toBe(true);
    expect(reloaded.lastTenNights["21"].qiyamExtra).toBe(true);
    expect(reloaded.lastTenNights["21"].extraDhikr).toBe(false);

    const exported = JSON.parse(exportTrackerJson(reloaded));
    expect(exported.days["21"].pagesRead).toBe(22);

    window.localStorage.setItem(RAMADAN_KHATAM_KEY, "{}");
    window.localStorage.setItem(RAMADAN_SETTINGS_KEY, "{}");

    deleteAllRamadanData();
    expect(window.localStorage.getItem(RAMADAN_TRACKER_KEY)).toBeNull();
    expect(window.localStorage.getItem(RAMADAN_KHATAM_KEY)).toBeNull();
    expect(window.localStorage.getItem(RAMADAN_SETTINGS_KEY)).toBeNull();
  });
});
