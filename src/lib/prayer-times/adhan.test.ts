import { describe, expect, it } from "vitest";
import {
  DEFAULT_ADHAN_SETTINGS,
  findDueSalahAdhan,
  getAdhanAudioUrl,
} from "./adhan";

describe("adhan alarm helpers", () => {
  const timings = {
    Fajr: "05:30",
    Sunrise: "06:45",
    Dhuhr: "12:30",
    Asr: "15:45",
    Maghrib: "18:15",
    Isha: "19:30",
  };

  it("returns null when Adhan alarm is disabled", () => {
    const now = new Date(2026, 11, 20, 12, 30);
    expect(
      findDueSalahAdhan({
        timings,
        settings: { ...DEFAULT_ADHAN_SETTINGS, enabled: false },
        now,
      })
    ).toBeNull();
  });

  it("triggers within the 2-minute window for an enabled prayer and skips once dispatched", () => {
    const now = new Date(2026, 11, 20, 12, 31);
    const settings = { ...DEFAULT_ADHAN_SETTINGS, enabled: true };
    const hit = findDueSalahAdhan({ timings, settings, now });
    expect(hit).toEqual({
      prayer: "Dhuhr",
      timeStr: "12:30",
      key: "2026-12-20_Dhuhr",
    });

    expect(
      findDueSalahAdhan({
        timings,
        settings,
        now,
        dispatchedMap: { "2026-12-20_Dhuhr": Date.now() },
      })
    ).toBeNull();
  });

  it("respects per-prayer toggles and skips outside window", () => {
    const settings = {
      ...DEFAULT_ADHAN_SETTINGS,
      enabled: true,
      prayers: { ...DEFAULT_ADHAN_SETTINGS.prayers, Fajr: false },
    };
    expect(
      findDueSalahAdhan({
        timings,
        settings,
        now: new Date(2026, 11, 20, 5, 30),
      })
    ).toBeNull();

    expect(
      findDueSalahAdhan({
        timings,
        settings: { ...DEFAULT_ADHAN_SETTINGS, enabled: true },
        now: new Date(2026, 11, 20, 12, 35),
      })
    ).toBeNull();
  });

  it("picks Fajr audio variant when available", () => {
    expect(getAdhanAudioUrl("makkah", "Fajr")).toContain("azan2.mp3");
    expect(getAdhanAudioUrl("makkah", "Dhuhr")).toContain("azan1.mp3");
    expect(getAdhanAudioUrl("unknown", "Asr")).toContain("azan1.mp3");
  });
});
