import { addDays, diffDays } from "./spaced-repetition";

const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Extracts and validates a leading `YYYY-MM-DD` calendar date from a string.
 */
export function normalizePlanDate(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const match = raw.trim().match(DATE_PREFIX_RE);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));

  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Formats a `YYYY-MM-DD` (or ISO) plan date as e.g. `"Dec 4, 2026"`, or `"—"` when unavailable.
 */
export function formatPlanDate(dateStr?: string | null): string {
  const normalized = normalizePlanDate(dateStr);
  if (!normalized) return "—";

  const [y, m, d] = normalized.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

/**
 * Computes the inclusive end date (`YYYY-MM-DD`) of the active Manzil/Muraja'ah cycle
 * matching the scheduler's `diffDays(todayStr, createdAt) % cycleDays` rotation.
 */
export function getCurrentMurajaahCycleEndDate(
  createdAt: string | null | undefined,
  cycleDays: number,
  todayStr: string
): string | null {
  const startDate = normalizePlanDate(createdAt);
  const refToday = normalizePlanDate(todayStr);
  if (!startDate || !refToday) return null;

  const safeCycle = Math.max(1, Math.round(cycleDays || 30));
  const daysSinceStart = Math.max(0, diffDays(refToday, startDate));
  const cycleIndex = Math.floor(daysSinceStart / safeCycle);

  return addDays(startDate, (cycleIndex + 1) * safeCycle - 1);
}

/**
 * Helper to compute estimated memorization time and a suggested pace name
 * based on any custom line count.
 */
export function getPaceEstimate(lines: number): { timeEstimate: string; defaultPaceName: string } {
  const safeLines = Math.max(1, Math.round(lines));

  let defaultPaceName = "Custom Pace";
  if (safeLines <= 2) defaultPaceName = "Gentle Starter Pace";
  else if (safeLines <= 4) defaultPaceName = "Gentle Pace";
  else if (safeLines <= 6) defaultPaceName = "Balanced Pace";
  else if (safeLines <= 8) defaultPaceName = "Standard Pace (Half Page)";
  else if (safeLines <= 14) defaultPaceName = "Intensive Pace";
  else if (safeLines === 15) defaultPaceName = "Full Page Daily";
  else defaultPaceName = "Accelerated Pace";

  // Standard Quranic memorization: ~2.2 to 3.4 minutes per line for deep retention
  const minMins = Math.max(3, Math.round(safeLines * 2.2));
  const maxMins = Math.max(5, Math.round(safeLines * 3.4));
  const timeEstimate = `~${minMins}–${maxMins} mins`;

  return { timeEstimate, defaultPaceName };
}
