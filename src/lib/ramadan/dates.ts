/**
 * Hijri & Ramadan date calculations with client-side localStorage settings.
 * Uses built-in Intl Islamic calendars (no external dependencies) plus an
 * optional -1 / 0 / +1 day moon-sighting offset.
 */

export const RAMADAN_SETTINGS_KEY = "qcs-ramadan-settings";

/** Documented fallback if Intl Islamic calendar formatting is unavailable. */
export const RAMADAN_1448_APPROX_START = "2027-02-08";

export type RamadanOffset = -1 | 0 | 1;

export interface RamadanSettings {
  startOffsetDays: RamadanOffset;
  imsakOffsetMinutes: number;
}

export const DEFAULT_RAMADAN_SETTINGS: RamadanSettings = {
  startOffsetDays: 0,
  imsakOffsetMinutes: 10,
};

export interface HijriDateInfo {
  day: number;
  month: number;
  year: number;
  monthName: string;
  formatted: string;
}

export type RamadanPhase = "before" | "during" | "after";

export interface RamadanState {
  phase: RamadanPhase;
  dayOfRamadan: number | null;
  daysUntilRamadan: number;
  daysUntilEid: number;
  isLastTenNights: boolean;
  isOddNightOfLastTen: boolean;
  hijriYear: number;
  hijriDate: HijriDateInfo;
  expectedStartDate: Date;
  showSeasonalBanner: boolean;
}

const HIJRI_MONTH_NAMES = [
  "Muharram",
  "Safar",
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  "Jumada al-Awwal",
  "Jumada al-Akhirah",
  "Rajab",
  "Sha'ban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qi'dah",
  "Dhu al-Hijjah",
] as const;

const DAY_MS = 86_400_000;

function toLocalNoon(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
}

function addDaysLocal(d: Date, days: number): Date {
  const copy = toLocalNoon(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function diffDaysLocal(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcA - utcB) / DAY_MS);
}

function sanitizeOffset(value: unknown): RamadanOffset {
  if (value === -1 || value === 0 || value === 1) return value;
  return 0;
}

export function loadRamadanSettings(): RamadanSettings {
  if (typeof window === "undefined") return DEFAULT_RAMADAN_SETTINGS;
  try {
    const raw = window.localStorage.getItem(RAMADAN_SETTINGS_KEY);
    if (!raw) return DEFAULT_RAMADAN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RamadanSettings>;
    return {
      startOffsetDays: sanitizeOffset(parsed.startOffsetDays),
      imsakOffsetMinutes:
        typeof parsed.imsakOffsetMinutes === "number" &&
        Number.isFinite(parsed.imsakOffsetMinutes)
          ? Math.max(0, Math.min(30, Math.round(parsed.imsakOffsetMinutes)))
          : DEFAULT_RAMADAN_SETTINGS.imsakOffsetMinutes,
    };
  } catch {
    return DEFAULT_RAMADAN_SETTINGS;
  }
}

export function saveRamadanSettings(partial: Partial<RamadanSettings>): RamadanSettings {
  if (typeof window === "undefined") return DEFAULT_RAMADAN_SETTINGS;
  try {
    const current = loadRamadanSettings();
    const updated: RamadanSettings = {
      startOffsetDays:
        partial.startOffsetDays !== undefined
          ? sanitizeOffset(partial.startOffsetDays)
          : current.startOffsetDays,
      imsakOffsetMinutes:
        partial.imsakOffsetMinutes !== undefined &&
        Number.isFinite(partial.imsakOffsetMinutes)
          ? Math.max(0, Math.min(30, Math.round(partial.imsakOffsetMinutes)))
          : current.imsakOffsetMinutes,
    };
    window.localStorage.setItem(RAMADAN_SETTINGS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return DEFAULT_RAMADAN_SETTINGS;
  }
}

function parseHijriWithIntl(date: Date, calendar: "islamic-umalqura" | "islamic-civil"): HijriDateInfo | null {
  try {
    const fmt = new Intl.DateTimeFormat(`en-u-ca-${calendar}`, {
      day: "numeric",
      month: "numeric",
      year: "numeric",
    });
    const parts = fmt.formatToParts(date);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    const month = Number(parts.find((p) => p.type === "month")?.value);
    const year = Number(parts.find((p) => p.type === "year")?.value);

    if (
      !Number.isInteger(day) ||
      !Number.isInteger(month) ||
      !Number.isInteger(year) ||
      month < 1 ||
      month > 12 ||
      year < 1300
    ) {
      return null;
    }

    const monthName = HIJRI_MONTH_NAMES[month - 1] ?? `Month ${month}`;
    return {
      day,
      month,
      year,
      monthName,
      formatted: `${day} ${monthName} ${year} AH`,
    };
  } catch {
    return null;
  }
}

/**
 * Returns the Hijri calendar date for a given Gregorian Date.
 * Uses `islamic-umalqura` with fallback to `islamic-civil` and `RAMADAN_1448_APPROX_START`.
 */
export function getHijriDate(date: Date = new Date()): HijriDateInfo {
  const safeDate = toLocalNoon(date);
  const uq = parseHijriWithIntl(safeDate, "islamic-umalqura");
  if (uq) return uq;

  const civil = parseHijriWithIntl(safeDate, "islamic-civil");
  if (civil) return civil;

  // Fallback relative to RAMADAN_1448_APPROX_START
  const [y, m, d] = RAMADAN_1448_APPROX_START.split("-").map(Number);
  const approxStart = new Date(y, m - 1, d, 12, 0, 0, 0);
  const diff = diffDaysLocal(safeDate, approxStart);

  if (diff >= 0 && diff < 30) {
    const day = diff + 1;
    return {
      day,
      month: 9,
      year: 1448,
      monthName: "Ramadan",
      formatted: `${day} Ramadan 1448 AH`,
    };
  }
  if (diff >= 30 && diff < 60) {
    const day = diff - 29;
    return {
      day,
      month: 10,
      year: 1448,
      monthName: "Shawwal",
      formatted: `${day} Shawwal 1448 AH`,
    };
  }
  const approxDay = Math.max(1, Math.min(29, 29 + diff));
  return {
    day: approxDay,
    month: 8,
    year: 1448,
    monthName: "Sha'ban",
    formatted: `${approxDay} Sha'ban 1448 AH`,
  };
}

function findNextBaseRamadanStart(fromDate: Date): Date {
  const cursorStart = toLocalNoon(fromDate);
  for (let i = 0; i <= 370; i++) {
    const candidate = addDaysLocal(cursorStart, i);
    const h = getHijriDate(candidate);
    if (h.month === 9 && h.day === 1) {
      return candidate;
    }
  }
  const [y, m, d] = RAMADAN_1448_APPROX_START.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Computes the complete Ramadan phase, day counter, Eid countdown, Last 10 Nights
 * flags, and moon-sighting shifted start date for any date & user offset (-1/0/+1).
 */
export function getRamadanState(
  date: Date = new Date(),
  startOffsetDays: RamadanOffset = 0
): RamadanState {
  const offset = sanitizeOffset(startOffsetDays);
  const todayLocal = toLocalNoon(date);
  const shiftedDate = addDaysLocal(todayLocal, -offset);
  const hijri = getHijriDate(shiftedDate);

  if (hijri.month === 9) {
    const dayOfRamadan = Math.max(1, Math.min(30, hijri.day));
    const expectedStartDate = addDaysLocal(todayLocal, -(dayOfRamadan - 1));
    const daysUntilEid = Math.max(1, 31 - dayOfRamadan);
    const isLastTenNights = dayOfRamadan >= 21;
    const isOddNightOfLastTen = isLastTenNights && dayOfRamadan % 2 === 1;

    return {
      phase: "during",
      dayOfRamadan,
      daysUntilRamadan: 0,
      daysUntilEid,
      isLastTenNights,
      isOddNightOfLastTen,
      hijriYear: hijri.year,
      hijriDate: hijri,
      expectedStartDate,
      showSeasonalBanner: true,
    };
  }

  if (hijri.month === 10) {
    const nextStart = addDaysLocal(findNextBaseRamadanStart(shiftedDate), offset);
    return {
      phase: "after",
      dayOfRamadan: null,
      daysUntilRamadan: Math.max(1, diffDaysLocal(nextStart, todayLocal)),
      daysUntilEid: 0,
      isLastTenNights: false,
      isOddNightOfLastTen: false,
      hijriYear: hijri.year,
      hijriDate: hijri,
      expectedStartDate: nextStart,
      showSeasonalBanner: hijri.day <= 3,
    };
  }

  const nextStart = addDaysLocal(findNextBaseRamadanStart(shiftedDate), offset);
  const daysUntilRamadan = Math.max(1, diffDaysLocal(nextStart, todayLocal));
  const targetHijriYear = getHijriDate(addDaysLocal(nextStart, -offset)).year;

  return {
    phase: "before",
    dayOfRamadan: null,
    daysUntilRamadan,
    daysUntilEid: daysUntilRamadan + 30,
    isLastTenNights: false,
    isOddNightOfLastTen: false,
    hijriYear: targetHijriYear,
    hijriDate: hijri,
    expectedStartDate: nextStart,
    showSeasonalBanner: daysUntilRamadan <= 30,
  };
}

/**
 * Shows the Ramadan link in top navigation during pre-Ramadan season (up to 90 days out)
 * through Eid, and quietly hides afterwards while keeping /ramadan directly accessible.
 */
export function shouldShowRamadanNav(
  date: Date = new Date(),
  startOffsetDays: RamadanOffset = 0
): boolean {
  const state = getRamadanState(date, startOffsetDays);
  if (state.phase === "during") return true;
  if (state.phase === "after") return state.hijriDate.day <= 3;
  return state.daysUntilRamadan <= 90;
}
