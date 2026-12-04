import { describe, expect, it } from "vitest";
import {
  formatPlanDate,
  getCurrentMurajaahCycleEndDate,
  normalizePlanDate,
} from "./pace";
import { generateMushafUnits } from "./mushaf-grid";
import { calculatePlannerStats } from "./storage";
import type { PlannerPlan } from "./types";

describe("planner pace & forecast date helpers", () => {
  it("normalizes valid YYYY-MM-DD and ISO dates and rejects invalid ones", () => {
    expect(normalizePlanDate("2026-12-04")).toBe("2026-12-04");
    expect(normalizePlanDate("2026-12-04T10:00:00.000Z")).toBe("2026-12-04");
    expect(normalizePlanDate("2026-02-31")).toBeNull();
    expect(normalizePlanDate("")).toBeNull();
    expect(normalizePlanDate(null)).toBeNull();
  });

  it("formats dates cleanly with fallback for missing values", () => {
    expect(formatPlanDate("2026-12-04")).toBe("Dec 4, 2026");
    expect(formatPlanDate("2026-01-09T07:00:00Z")).toBe("Jan 9, 2026");
    expect(formatPlanDate(null)).toBe("—");
    expect(formatPlanDate("not-a-date")).toBe("—");
  });

  it("computes the inclusive end date of the active Muraja'ah cycle", () => {
    // Day 1 of a 30-day cycle starting 2026-01-01 ends 2026-01-30
    expect(getCurrentMurajaahCycleEndDate("2026-01-01", 30, "2026-01-01")).toBe("2026-01-30");
    // Day 30 is still inside cycle 1
    expect(getCurrentMurajaahCycleEndDate("2026-01-01", 30, "2026-01-30")).toBe("2026-01-30");
    // Day 31 rolls into cycle 2 (2026-01-31 .. 2026-03-01)
    expect(getCurrentMurajaahCycleEndDate("2026-01-01", 30, "2026-01-31")).toBe("2026-03-01");
    // 15-day cycle starting 2026-12-04 ends 2026-12-18
    expect(getCurrentMurajaahCycleEndDate("2026-12-04", 15, "2026-12-04")).toBe("2026-12-18");
  });

  it("populates planStartDate, estimatedCompletionDate, and currentCycleEndDate in calculatePlannerStats", () => {
    const plan: PlannerPlan = {
      id: "plan-1",
      name: "My Hifz Plan",
      startPoint: { page: 1 },
      direction: "forward",
      dailyLessonSize: 7,
      studyDays: [0, 1, 2, 3, 4, 5, 6],
      sabqiDays: 5,
      manzilCycleDays: 30,
      reminderTimes: { sabaq: "07:00", murajaah: "19:00" },
      createdAt: "2026-12-04",
      paused: false,
      skippedDates: [],
    };
    const units = generateMushafUnits(plan.dailyLessonSize, plan.direction);
    const stats = calculatePlannerStats(plan, units, {}, "2026-12-04");

    expect(stats.planStartDate).toBe("2026-12-04");
    expect(stats.currentCycleEndDate).toBe("2027-01-02");
    expect(stats.estimatedCompletionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
