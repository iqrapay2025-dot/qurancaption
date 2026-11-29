import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  TODAY_CHECKIN_PREFIX,
  TODAY_STREAK_KEY,
  getTodayDateKey,
  isFriday,
  getTimeOfDayWindow,
  wasActiveOnLocalDate,
  markDayActive,
  loadTodayCheckin,
  toggleTodayCheckinFlag,
  getDailyStreakSummary,
  clearTodayHabitData,
} from "./routine";

describe("Today daily routine helpers", () => {
  let store: Record<string, string> = {};
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;

  beforeEach(() => {
    store = {};
    const mockStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        store = {};
      },
      key: (i: number) => Object.keys(store)[i] ?? null,
      get length() {
        return Object.keys(store).length;
      },
    };
    (globalThis as any).window = globalThis;
    (globalThis as any).localStorage = mockStorage;
  });

  afterEach(() => {
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  it("maps local time of day to morning, afternoon, evening, and night adhkar windows", () => {
    expect(getTimeOfDayWindow(new Date(2026, 10, 29, 6, 0))).toMatchObject({
      window: "morning",
      greeting: "Good morning",
      suggestedAdhkar: { slug: "morning", href: "/adhkar/morning" },
    });

    expect(getTimeOfDayWindow(new Date(2026, 10, 29, 13, 0))).toMatchObject({
      window: "afternoon",
      greeting: "Peace be upon you",
      suggestedAdhkar: { slug: "after-salah", href: "/adhkar/after-salah" },
    });

    expect(getTimeOfDayWindow(new Date(2026, 10, 29, 17, 30))).toMatchObject({
      window: "evening",
      greeting: "Good evening",
      suggestedAdhkar: { slug: "evening", href: "/adhkar/evening" },
    });

    expect(getTimeOfDayWindow(new Date(2026, 10, 29, 22, 30))).toMatchObject({
      window: "night",
      greeting: "Peaceful night",
      suggestedAdhkar: { slug: "sleep", href: "/adhkar/sleep" },
    });

    expect(getTimeOfDayWindow(new Date(2026, 10, 29, 2, 0))).toMatchObject({
      window: "night",
      suggestedAdhkar: { slug: "sleep" },
    });
  });

  it("detects Fridays reliably", () => {
    expect(isFriday(new Date(2026, 10, 27, 10, 0))).toBe(true); // Friday Nov 27, 2026
    expect(isFriday(new Date(2026, 10, 29, 10, 0))).toBe(false); // Sunday Nov 29, 2026
  });

  it("checks whether activity timestamp occurred on a local date key", () => {
    const dt = new Date(2026, 10, 29, 9, 15);
    expect(wasActiveOnLocalDate(dt.getTime(), "2026-11-29")).toBe(true);
    expect(wasActiveOnLocalDate(dt.getTime(), "2026-11-28")).toBe(false);
    expect(wasActiveOnLocalDate(undefined, "2026-11-29")).toBe(false);
  });

  it("tracks streaks, preserves yesterday's active streak before today is checked in, and orders 7 days", () => {
    const day1 = new Date(2026, 10, 27, 9, 0);
    const day2 = new Date(2026, 10, 28, 9, 0);
    const day3 = new Date(2026, 10, 29, 9, 0);

    markDayActive(day1);
    markDayActive(day2);

    const beforeToday = getDailyStreakSummary(day3);
    expect(beforeToday.currentStreak).toBe(2);
    expect(beforeToday.bestStreak).toBe(2);
    expect(beforeToday.activeToday).toBe(false);
    expect(beforeToday.last7Days).toHaveLength(7);
    expect(beforeToday.last7Days[6]).toMatchObject({
      dateKey: getTodayDateKey(day3),
      shortDay: "Sun",
      active: false,
      isToday: true,
    });
    expect(beforeToday.last7Days[5].active).toBe(true);

    markDayActive(day3);
    const afterToday = getDailyStreakSummary(day3);
    expect(afterToday.currentStreak).toBe(3);
    expect(afterToday.bestStreak).toBe(3);
    expect(afterToday.activeToday).toBe(true);
    expect(afterToday.last7Days[6].active).toBe(true);
  });

  it("toggles daily check-in flags, activates streak on enable, and clears all habit data", () => {
    const today = new Date(2026, 10, 27, 12, 0);

    expect(loadTodayCheckin(today)).toEqual({});
    const enabled = toggleTodayCheckinFlag("kahfRead", today);
    expect(enabled.kahfRead).toBe(true);
    expect(loadTodayCheckin(today).kahfRead).toBe(true);
    expect(getDailyStreakSummary(today).activeToday).toBe(true);

    const disabled = toggleTodayCheckinFlag("kahfRead", today);
    expect(disabled.kahfRead).toBe(false);

    clearTodayHabitData();
    expect(store[TODAY_STREAK_KEY]).toBeUndefined();
    expect(store[`${TODAY_CHECKIN_PREFIX}${getTodayDateKey(today)}`]).toBeUndefined();
    expect(getDailyStreakSummary(today).currentStreak).toBe(0);
  });
});
