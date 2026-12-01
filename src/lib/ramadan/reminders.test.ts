import { describe, expect, it } from "vitest";
import { getRamadanState } from "./dates";
import {
  DEFAULT_RAMADAN_REMINDER_SETTINGS,
  getActiveRamadanReminder,
} from "./reminders";

const SAMPLE_TIMINGS = {
  Fajr: "05:10",
  Maghrib: "18:45",
  Isha: "20:00",
};

describe("in-app Ramadan reminders evaluator", () => {
  it("triggers suhoor reminder within configurable lead window (10/20/30/45 min)", () => {
    const ramadanState = getRamadanState(new Date(2026, 1, 20, 12, 0, 0), 0); // Day 3 during Ramadan
    expect(ramadanState.phase).toBe("during");

    const at445 = new Date(2026, 1, 20, 4, 45, 0); // 25m before Fajr 05:10
    const res30 = getActiveRamadanReminder({
      now: at445,
      ramadanState,
      timings: SAMPLE_TIMINGS,
      settings: { ...DEFAULT_RAMADAN_REMINDER_SETTINGS, suhoorLeadMinutes: 30 },
      hasPendingKhatamToday: false,
    });
    expect(res30?.id).toBe("suhoor");
    expect(res30?.title).toContain("25 minutes");

    // Not triggered when lead is tightened to 20 minutes
    const res20 = getActiveRamadanReminder({
      now: at445,
      ramadanState,
      timings: SAMPLE_TIMINGS,
      settings: { ...DEFAULT_RAMADAN_REMINDER_SETTINGS, suhoorLeadMinutes: 20 },
      hasPendingKhatamToday: false,
    });
    expect(res20).toBeNull();
  });

  it("triggers iftar reminder within 15 minutes before Maghrib", () => {
    const ramadanState = getRamadanState(new Date(2026, 1, 20, 12, 0, 0), 0);
    const at1835 = new Date(2026, 1, 20, 18, 35, 0); // 10m before 18:45
    const res = getActiveRamadanReminder({
      now: at1835,
      ramadanState,
      timings: SAMPLE_TIMINGS,
      settings: DEFAULT_RAMADAN_REMINDER_SETTINGS,
      hasPendingKhatamToday: false,
    });
    expect(res?.id).toBe("iftar");
    expect(res?.title).toContain("10 minutes");
  });

  it("triggers optional taraweeh reminder after Isha when enabled", () => {
    const ramadanState = getRamadanState(new Date(2026, 1, 20, 12, 0, 0), 0);
    const at2030 = new Date(2026, 1, 20, 20, 30, 0);

    const off = getActiveRamadanReminder({
      now: at2030,
      ramadanState,
      timings: SAMPLE_TIMINGS,
      settings: { ...DEFAULT_RAMADAN_REMINDER_SETTINGS, taraweehEnabled: false },
      hasPendingKhatamToday: false,
    });
    expect(off).toBeNull();

    const on = getActiveRamadanReminder({
      now: at2030,
      ramadanState,
      timings: SAMPLE_TIMINGS,
      settings: { ...DEFAULT_RAMADAN_REMINDER_SETTINGS, taraweehEnabled: true },
      hasPendingKhatamToday: false,
    });
    expect(on?.id).toBe("taraweeh");
  });

  it("respects dismissedToday and shows pre-Ramadan countdown reminders when enabled", () => {
    const preState = getRamadanState(new Date(2026, 1, 15, 12, 0, 0), 0);
    expect(preState.phase).toBe("before");
    expect(preState.daysUntilRamadan).toBe(3);

    const active = getActiveRamadanReminder({
      now: new Date(2026, 1, 15, 12, 0, 0),
      ramadanState: preState,
      timings: null,
      settings: { ...DEFAULT_RAMADAN_REMINDER_SETTINGS, countdown3d: true },
      hasPendingKhatamToday: false,
    });
    expect(active?.id).toBe("countdown");

    const dismissed = getActiveRamadanReminder({
      now: new Date(2026, 1, 15, 12, 0, 0),
      ramadanState: preState,
      timings: null,
      settings: {
        ...DEFAULT_RAMADAN_REMINDER_SETTINGS,
        countdown3d: true,
        dismissedToday: { countdown: "2026-02-15" },
      },
      hasPendingKhatamToday: false,
    });
    expect(dismissed).toBeNull();
  });
});
