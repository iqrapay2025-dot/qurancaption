"use client";

import { useEffect, useState } from "react";
import {
  formatWeeklyUtcSchedule,
  formatWeeklyUtcScheduleFallback,
  type WeeklyScheduleWeekday,
} from "@/lib/app/schedule-time";

/**
 * Returns the weekly 07:00 UTC schedule formatted for the visitor's browser timezone
 * after hydration, avoiding SSR/client mismatches.
 */
export function useWeeklyScheduleTime(utcWeekday: WeeklyScheduleWeekday): string {
  const [label, setLabel] = useState(() => formatWeeklyUtcScheduleFallback(utcWeekday));

  useEffect(() => {
    setLabel(formatWeeklyUtcSchedule(utcWeekday));
  }, [utcWeekday]);

  return label;
}
