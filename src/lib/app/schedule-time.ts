export const EMAIL_SCHEDULE_UTC_HOUR = 7;
export const EMAIL_SCHEDULE_UTC_MINUTE = 0;

export const EMAIL_SCHEDULE_STATIC_TIME_LABEL =
  "7:00 AM UTC (8:00 AM Nigerian time / WAT — local time varies by timezone)";

export type WeeklyScheduleWeekday = "monday" | "friday";

const UTC_WEEKDAY_NUMBER: Record<WeeklyScheduleWeekday, number> = {
  monday: 1,
  friday: 5,
};

const UTC_WEEKDAY_CAPITALIZED: Record<WeeklyScheduleWeekday, string> = {
  monday: "Monday",
  friday: "Friday",
};

const UTC_WEEKDAY_SHORT: Record<WeeklyScheduleWeekday, string> = {
  monday: "Mon",
  friday: "Fri",
};

/**
 * Deterministic SSR/fallback label for weekly 07:00 UTC sends before client timezone resolution.
 */
export function formatWeeklyUtcScheduleFallback(utcWeekday: WeeklyScheduleWeekday): string {
  return `${UTC_WEEKDAY_CAPITALIZED[utcWeekday]} at 7:00 AM UTC (8:00 AM WAT)`;
}

/**
 * Formats the weekly 07:00 UTC schedule in the visitor's local timezone (or `options.timeZone`).
 */
export function formatWeeklyUtcSchedule(
  utcWeekday: WeeklyScheduleWeekday,
  options?: { timeZone?: string; now?: Date }
): string {
  try {
    const now = options?.now ?? new Date();
    const targetUtcDay = UTC_WEEKDAY_NUMBER[utcWeekday];
    const currentUtcDay = now.getUTCDay();
    const daysAhead = (targetUtcDay - currentUtcDay + 7) % 7;

    const refDate = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + daysAhead,
        EMAIL_SCHEDULE_UTC_HOUR,
        EMAIL_SCHEDULE_UTC_MINUTE,
        0,
        0
      )
    );

    const formatter = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
    });

    const parts = formatter.formatToParts(refDate);
    const weekday = parts.find((p) => p.type === "weekday")?.value;
    const hour = parts.find((p) => p.type === "hour")?.value;
    const minute = parts.find((p) => p.type === "minute")?.value;
    const dayPeriod = parts.find((p) => p.type === "dayPeriod")?.value;

    if (!weekday || !hour || !minute || !dayPeriod) {
      return formatWeeklyUtcScheduleFallback(utcWeekday);
    }

    const localTime = `${hour}:${minute} ${dayPeriod}`;
    if (weekday.toLowerCase() === utcWeekday) {
      return `${weekday} at ${localTime} your time (7:00 AM UTC)`;
    }

    return `${weekday} at ${localTime} your time (${UTC_WEEKDAY_SHORT[utcWeekday]} 7:00 AM UTC)`;
  } catch {
    return formatWeeklyUtcScheduleFallback(utcWeekday);
  }
}
