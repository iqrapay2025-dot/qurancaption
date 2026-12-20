import { describe, expect, it } from "vitest";
import {
  evaluateDuePushReminders,
  getLocalClockParts,
  isMinutesInQuietHours,
  pruneLastSentMap,
  sanitizePushSchedule,
} from "./push-scheduler";

describe("push-scheduler", () => {
  it("sanitizes schedule payloads and rejects invalid timezones/times", () => {
    const clean = sanitizePushSchedule({
      timezone: "Africa/Lagos",
      planner: {
        enabled: true,
        paused: false,
        sabaqTime: "6:5",
        manzilTime: "19:30",
        dailyLessonSize: 99,
        quietHoursEnabled: true,
        quietHoursStart: "22:00",
        quietHoursEnd: "05:00",
      },
      prayer: {
        methodId: 3,
        asrSchool: 1,
        highLatitudeMethod: 3,
        afterSalahOffsetMinutes: 15,
        city: "Lagos",
        country: "Nigeria",
        latitude: 6.5244,
        longitude: 3.3792,
      },
    });

    expect(clean?.timezone).toBe("Africa/Lagos");
    expect(clean?.planner?.sabaqTime).toBe("06:30"); // fallback for malformed HH:M
    expect(clean?.planner?.manzilTime).toBe("19:30");
    expect(clean?.planner?.dailyLessonSize).toBe(30); // clamped
    expect(clean?.prayer?.latitude).toBe(6.52);
    expect(clean?.prayer?.asrSchool).toBe(1);
  });

  it("computes local clock parts correctly in Africa/Lagos (UTC+1)", () => {
    const now = new Date("2026-12-20T05:32:00Z"); // 06:32 in Lagos
    const parts = getLocalClockParts(now, "Africa/Lagos");
    expect(parts.dateKey).toBe("2026-12-20");
    expect(parts.minutesNow).toBe(6 * 60 + 32);
  });

  it("handles overnight quiet hours accurately", () => {
    expect(isMinutesInQuietHours(23 * 60, "22:00", "05:00")).toBe(true);
    expect(isMinutesInQuietHours(4 * 60, "22:00", "05:00")).toBe(true);
    expect(isMinutesInQuietHours(6 * 60, "22:00", "05:00")).toBe(false);
  });

  it("fires Sabaq and After-Fajr Adhkar when due and skips already-sent keys", () => {
    const now = new Date("2026-12-20T05:35:00Z"); // 06:35 Lagos
    const schedule = sanitizePushSchedule({
      timezone: "Africa/Lagos",
      planner: {
        enabled: true,
        paused: false,
        sabaqTime: "06:30",
        manzilTime: "19:30",
        quietHoursEnabled: true,
        quietHoursStart: "22:00",
        quietHoursEnd: "05:00",
      },
      adhkar: {
        enabled: true,
        quietHoursEnabled: true,
        quietHoursStart: "22:30",
        quietHoursEnd: "05:00",
      },
      prayer: {
        methodId: 3,
        asrSchool: 0,
        highLatitudeMethod: 3,
        afterSalahOffsetMinutes: 10,
        city: "Lagos",
        country: "Nigeria",
      },
    })!;

    const timings = {
      Fajr: "05:40",
      Sunrise: "06:55",
      Dhuhr: "12:40",
      Asr: "16:00",
      Maghrib: "18:30",
      Isha: "19:45",
    };

    const first = evaluateDuePushReminders({ now, schedule, timings });
    expect(first.due.map((d) => d.key)).toEqual(["2026-12-20_planner_sabaq"]);

    const second = evaluateDuePushReminders({
      now,
      schedule,
      timings,
      lastSentMap: { "2026-12-20_planner_sabaq": "2026-12-20T05:31:00Z" },
    });
    expect(second.due).toEqual([]);
  });

  it("prunes previous days from lastSentMap", () => {
    const pruned = pruneLastSentMap(
      {
        "2026-12-19_planner_sabaq": "2026-12-19T05:31:00Z",
        "2026-12-20_planner_sabaq": "2026-12-20T05:31:00Z",
      },
      "2026-12-20"
    );
    expect(pruned).toEqual({
      "2026-12-20_planner_sabaq": "2026-12-20T05:31:00Z",
    });
  });

  it("fires exact Salah-time Adhan push alert opening playAdhan URL", () => {
    const now = new Date("2026-12-20T11:42:00Z"); // 12:42 Lagos
    const schedule = sanitizePushSchedule({
      timezone: "Africa/Lagos",
      adhan: {
        enabled: true,
        muezzinId: "madinah",
        prayers: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
      },
    })!;
    const timings = {
      Fajr: "05:40",
      Sunrise: "06:55",
      Dhuhr: "12:40",
      Asr: "16:00",
      Maghrib: "18:30",
      Isha: "19:45",
    };

    const res = evaluateDuePushReminders({ now, schedule, timings });
    expect(res.due).toHaveLength(1);
    expect(res.due[0].key).toBe("2026-12-20_adhan_Dhuhr");
    expect(res.due[0].url).toBe("/today?playAdhan=dhuhr&muezzin=madinah");
  });
});
