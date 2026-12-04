import { describe, expect, it } from "vitest";
import {
  formatWeeklyUtcSchedule,
  formatWeeklyUtcScheduleFallback,
} from "./schedule-time";

describe("schedule-time", () => {
  const now = new Date("2026-12-04T00:00:00Z");

  it("formats Nigeria (Africa/Lagos) time as 8:00 AM", () => {
    expect(formatWeeklyUtcSchedule("friday", { timeZone: "Africa/Lagos", now })).toBe(
      "Friday at 8:00 AM your time (7:00 AM UTC)"
    );
    expect(formatWeeklyUtcSchedule("monday", { timeZone: "Africa/Lagos", now })).toBe(
      "Monday at 8:00 AM your time (7:00 AM UTC)"
    );
  });

  it("formats UTC and other same-day timezones cleanly", () => {
    expect(formatWeeklyUtcSchedule("friday", { timeZone: "UTC", now })).toBe(
      "Friday at 7:00 AM your time (7:00 AM UTC)"
    );
    expect(formatWeeklyUtcSchedule("friday", { timeZone: "Asia/Riyadh", now })).toBe(
      "Friday at 10:00 AM your time (7:00 AM UTC)"
    );
    expect(formatWeeklyUtcSchedule("friday", { timeZone: "America/New_York", now })).toBe(
      "Friday at 2:00 AM your time (7:00 AM UTC)"
    );
  });

  it("handles day rollover when local time falls on the previous day", () => {
    expect(formatWeeklyUtcSchedule("friday", { timeZone: "America/Los_Angeles", now })).toBe(
      "Thursday at 11:00 PM your time (Fri 7:00 AM UTC)"
    );
    expect(formatWeeklyUtcSchedule("monday", { timeZone: "America/Los_Angeles", now })).toBe(
      "Sunday at 11:00 PM your time (Mon 7:00 AM UTC)"
    );
  });

  it("provides deterministic SSR fallback labels", () => {
    expect(formatWeeklyUtcScheduleFallback("friday")).toBe(
      "Friday at 7:00 AM UTC (8:00 AM WAT)"
    );
    expect(formatWeeklyUtcScheduleFallback("monday")).toBe(
      "Monday at 7:00 AM UTC (8:00 AM WAT)"
    );
  });
});
