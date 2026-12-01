import { describe, it, expect } from "vitest";
import {
  getHijriDate,
  getRamadanState,
  shouldShowRamadanNav,
  RAMADAN_1448_APPROX_START,
} from "./dates";

function findGregorianForHijri(targetMonth: number, targetDay: number, yearHint = 1448): Date {
  const start = new Date(2026, 11, 1, 12, 0, 0, 0);
  for (let i = 0; i < 450; i++) {
    const candidate = new Date(start);
    candidate.setDate(start.getDate() + i);
    const h = getHijriDate(candidate);
    if (h.year === yearHint && h.month === targetMonth && h.day === targetDay) {
      return candidate;
    }
  }
  throw new Error(`Could not find Gregorian date for ${targetDay}/${targetMonth}/${yearHint}`);
}

describe("ramadan date engine", () => {
  it("resolves Hijri date and has a documented fallback start constant", () => {
    expect(RAMADAN_1448_APPROX_START).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const h = getHijriDate(new Date(2026, 11, 1, 12, 0, 0, 0));
    expect(h.year).toBeGreaterThanOrEqual(1448);
    expect(h.month).toBeGreaterThanOrEqual(1);
    expect(h.month).toBeLessThanOrEqual(12);
    expect(h.formatted).toContain("AH");
  });

  it("handles before Ramadan, Day 1, Day 15, Night 21, Day 30, and after Eid", () => {
    const day1 = findGregorianForHijri(9, 1, 1448);

    const before5 = new Date(day1);
    before5.setDate(day1.getDate() - 5);
    const sBefore = getRamadanState(before5, 0);
    expect(sBefore.phase).toBe("before");
    expect(sBefore.dayOfRamadan).toBeNull();
    expect(sBefore.daysUntilRamadan).toBe(5);
    expect(sBefore.showSeasonalBanner).toBe(true);

    const sDay1 = getRamadanState(day1, 0);
    expect(sDay1.phase).toBe("during");
    expect(sDay1.dayOfRamadan).toBe(1);
    expect(sDay1.daysUntilRamadan).toBe(0);
    expect(sDay1.daysUntilEid).toBe(30);
    expect(sDay1.isLastTenNights).toBe(false);
    expect(sDay1.isOddNightOfLastTen).toBe(false);

    const day15 = findGregorianForHijri(9, 15, 1448);
    const sDay15 = getRamadanState(day15, 0);
    expect(sDay15.phase).toBe("during");
    expect(sDay15.dayOfRamadan).toBe(15);
    expect(sDay15.daysUntilEid).toBe(16);
    expect(sDay15.isLastTenNights).toBe(false);

    const night21 = findGregorianForHijri(9, 21, 1448);
    const sNight21 = getRamadanState(night21, 0);
    expect(sNight21.phase).toBe("during");
    expect(sNight21.dayOfRamadan).toBe(21);
    expect(sNight21.isLastTenNights).toBe(true);
    expect(sNight21.isOddNightOfLastTen).toBe(true);

    const day22 = findGregorianForHijri(9, 22, 1448);
    const sDay22 = getRamadanState(day22, 0);
    expect(sDay22.isLastTenNights).toBe(true);
    expect(sDay22.isOddNightOfLastTen).toBe(false);

    const shawwal1 = findGregorianForHijri(10, 1, 1448);
    const dayBeforeEid = new Date(shawwal1);
    dayBeforeEid.setDate(shawwal1.getDate() - 1);
    const sLastDay = getRamadanState(dayBeforeEid, 0);
    expect(sLastDay.phase).toBe("during");
    expect(sLastDay.dayOfRamadan).toBeGreaterThanOrEqual(29);
    expect(sLastDay.daysUntilEid).toBe(31 - (sLastDay.dayOfRamadan ?? 30));

    const sEid = getRamadanState(shawwal1, 0);
    expect(sEid.phase).toBe("after");
    expect(sEid.dayOfRamadan).toBeNull();
    expect(sEid.daysUntilEid).toBe(0);
    expect(sEid.showSeasonalBanner).toBe(true);

    const lateShawwal = new Date(shawwal1);
    lateShawwal.setDate(shawwal1.getDate() + 10);
    const sLateShawwal = getRamadanState(lateShawwal, 0);
    expect(sLateShawwal.phase).toBe("after");
    expect(sLateShawwal.showSeasonalBanner).toBe(false);
    expect(shouldShowRamadanNav(lateShawwal, 0)).toBe(false);
  });

  it("shifts start and current day accurately with -1 / 0 / +1 moon-sighting offsets", () => {
    const day1 = findGregorianForHijri(9, 1, 1448);
    const dayBefore = new Date(day1);
    dayBefore.setDate(day1.getDate() - 1);

    // +1 offset: Ramadan starts 1 day later, so nominal day 1 is still "before" (1 day left)
    const sPlus1 = getRamadanState(day1, 1);
    expect(sPlus1.phase).toBe("before");
    expect(sPlus1.daysUntilRamadan).toBe(1);

    // -1 offset: Ramadan starts 1 day earlier, so day before nominal day 1 is already Day 1
    const sMinus1 = getRamadanState(dayBefore, -1);
    expect(sMinus1.phase).toBe("during");
    expect(sMinus1.dayOfRamadan).toBe(1);
  });
});
