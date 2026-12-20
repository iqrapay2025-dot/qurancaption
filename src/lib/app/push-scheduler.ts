import type { PrayerName, PrayerTimings } from "@/lib/prayer-times/types";
import { getRamadanState, type RamadanOffset } from "@/lib/ramadan/dates";

export interface PushPlannerSchedule {
  enabled: boolean;
  paused: boolean;
  sabaqTime: string; // "HH:MM"
  manzilTime: string; // "HH:MM"
  dailyLessonSize?: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "HH:MM"
  quietHoursEnd: string; // "HH:MM"
}

export interface PushAdhkarSchedule {
  enabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface PushRamadanSchedule {
  suhoorEnabled: boolean;
  suhoorLeadMinutes: number;
  iftarEnabled: boolean;
  taraweehEnabled: boolean;
  khatamEnabled: boolean;
  startOffsetDays: RamadanOffset;
}

export interface PushPrayerSchedule {
  methodId: number;
  asrSchool: 0 | 1;
  highLatitudeMethod: number;
  afterSalahOffsetMinutes: number;
  city: string;
  country: string;
  latitude?: number;
  longitude?: number;
  useCustomTimes: boolean;
  customTimes?: Partial<Record<PrayerName, string>>;
  adjustments?: Partial<Record<PrayerName, number>>;
}

export interface PushAdhanSchedule {
  enabled: boolean;
  muezzinId: string;
  prayers: Record<"Fajr" | "Dhuhr" | "Asr" | "Maghrib" | "Isha", boolean>;
}

export interface PushScheduleSnapshot {
  timezone: string;
  planner?: PushPlannerSchedule;
  adhkar?: PushAdhkarSchedule;
  ramadan?: PushRamadanSchedule;
  prayer?: PushPrayerSchedule;
  adhan?: PushAdhanSchedule;
}

export interface DuePushReminder {
  key: string; // dedupe key for today e.g. "2026-12-20_sabaq"
  title: string;
  body: string;
  url: string;
  tag: string;
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeHHMM(raw: unknown, fallback = "08:00"): string {
  if (typeof raw !== "string") return fallback;
  const match = raw.trim().match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  const hh = match[1].padStart(2, "0");
  const mm = match[2];
  const candidate = `${hh}:${mm}`;
  return HHMM_RE.test(candidate) ? candidate : fallback;
}

export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz.trim() || tz.length > 80) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function parseHHMMToMinutes(timeStr: string): number | null {
  const match = timeStr.trim().match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampCoord(raw: unknown, min: number, max: number): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined;
  if (raw < min || raw > max) return undefined;
  return Math.round(raw * 100) / 100;
}

export function sanitizePushSchedule(input: unknown): PushScheduleSnapshot | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const timezone = isValidTimezone(raw.timezone) ? raw.timezone.trim() : "UTC";

  const snapshot: PushScheduleSnapshot = { timezone };

  if (raw.planner && typeof raw.planner === "object") {
    const p = raw.planner as Record<string, unknown>;
    snapshot.planner = {
      enabled: Boolean(p.enabled),
      paused: Boolean(p.paused),
      sabaqTime: normalizeHHMM(p.sabaqTime, "06:30"),
      manzilTime: normalizeHHMM(p.manzilTime, "19:30"),
      dailyLessonSize: clampInt(p.dailyLessonSize, 1, 30, 5),
      quietHoursEnabled: p.quietHoursEnabled !== false,
      quietHoursStart: normalizeHHMM(p.quietHoursStart, "22:00"),
      quietHoursEnd: normalizeHHMM(p.quietHoursEnd, "05:00"),
    };
  }

  if (raw.adhkar && typeof raw.adhkar === "object") {
    const a = raw.adhkar as Record<string, unknown>;
    snapshot.adhkar = {
      enabled: Boolean(a.enabled),
      quietHoursEnabled: a.quietHoursEnabled !== false,
      quietHoursStart: normalizeHHMM(a.quietHoursStart, "22:30"),
      quietHoursEnd: normalizeHHMM(a.quietHoursEnd, "05:00"),
    };
  }

  if (raw.ramadan && typeof raw.ramadan === "object") {
    const r = raw.ramadan as Record<string, unknown>;
    const rawLead = Number(r.suhoorLeadMinutes);
    const suhoorLeadMinutes =
      rawLead === 10 || rawLead === 20 || rawLead === 30 || rawLead === 45 ? rawLead : 30;
    snapshot.ramadan = {
      suhoorEnabled: Boolean(r.suhoorEnabled),
      suhoorLeadMinutes,
      iftarEnabled: Boolean(r.iftarEnabled),
      taraweehEnabled: Boolean(r.taraweehEnabled),
      khatamEnabled: Boolean(r.khatamEnabled),
      startOffsetDays: clampInt(r.startOffsetDays, -1, 1, 0) as RamadanOffset,
    };
  }

  if (raw.prayer && typeof raw.prayer === "object") {
    const pr = raw.prayer as Record<string, unknown>;
    const prayerNames: PrayerName[] = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
    const customTimes: Partial<Record<PrayerName, string>> = {};
    if (pr.customTimes && typeof pr.customTimes === "object") {
      const ct = pr.customTimes as Record<string, unknown>;
      for (const name of prayerNames) {
        if (typeof ct[name] === "string") {
          customTimes[name] = normalizeHHMM(ct[name], "05:00");
        }
      }
    }
    const adjustments: Partial<Record<PrayerName, number>> = {};
    if (pr.adjustments && typeof pr.adjustments === "object") {
      const adj = pr.adjustments as Record<string, unknown>;
      for (const name of prayerNames) {
        if (adj[name] !== undefined) {
          adjustments[name] = clampInt(adj[name], -30, 30, 0);
        }
      }
    }

    snapshot.prayer = {
      methodId: clampInt(pr.methodId, 0, 20, 3),
      asrSchool: pr.asrSchool === 1 ? 1 : 0,
      highLatitudeMethod: clampInt(pr.highLatitudeMethod, 1, 3, 3),
      afterSalahOffsetMinutes: clampInt(pr.afterSalahOffsetMinutes, 0, 60, 10),
      city: typeof pr.city === "string" ? pr.city.trim().slice(0, 80) : "Makkah",
      country: typeof pr.country === "string" ? pr.country.trim().slice(0, 80) : "Saudi Arabia",
      latitude: clampCoord(pr.latitude, -90, 90),
      longitude: clampCoord(pr.longitude, -180, 180),
      useCustomTimes: Boolean(pr.useCustomTimes),
      customTimes,
      adjustments,
    };
  }

  if (raw.adhan && typeof raw.adhan === "object") {
    const ad = raw.adhan as Record<string, unknown>;
    const prObj =
      ad.prayers && typeof ad.prayers === "object"
        ? (ad.prayers as Record<string, unknown>)
        : {};
    snapshot.adhan = {
      enabled: Boolean(ad.enabled),
      muezzinId:
        typeof ad.muezzinId === "string" && /^[a-z0-9_-]{1,32}$/i.test(ad.muezzinId)
          ? ad.muezzinId
          : "makkah",
      prayers: {
        Fajr: prObj.Fajr !== false,
        Dhuhr: prObj.Dhuhr !== false,
        Asr: prObj.Asr !== false,
        Maghrib: prObj.Maghrib !== false,
        Isha: prObj.Isha !== false,
      },
    };
  }

  return snapshot;
}

export function getLocalClockParts(
  now: Date,
  timezone: string
): { dateKey: string; year: number; month: number; day: number; minutesNow: number } {
  const safeTz = isValidTimezone(timezone) ? timezone : "UTC";
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { dateKey, year, month, day, minutesNow: hour * 60 + minute };
}

export function isMinutesInQuietHours(
  minutesNow: number,
  startStr: string,
  endStr: string
): boolean {
  const start = parseHHMMToMinutes(startStr);
  const end = parseHHMMToMinutes(endStr);
  if (start === null || end === null) return false;
  if (start > end) {
    return minutesNow >= start || minutesNow < end;
  }
  return minutesNow >= start && minutesNow < end;
}

function isWithinWindow(minutesNow: number, targetMinutes: number, windowMinutes = 10): boolean {
  const diff = minutesNow - targetMinutes;
  return diff >= 0 && diff <= windowMinutes;
}

export function pruneLastSentMap(
  lastSentMap: Record<string, string> | null | undefined,
  dateKey: string
): Record<string, string> {
  const next: Record<string, string> = {};
  if (!lastSentMap || typeof lastSentMap !== "object") return next;
  for (const [k, v] of Object.entries(lastSentMap)) {
    if (k.startsWith(`${dateKey}_`) && typeof v === "string") {
      next[k] = v;
    }
  }
  return next;
}

/**
 * Evaluates all due reminders for one device at `now`.
 * Fires each reminder inside a 0..10 minute window after its scheduled local time
 * and skips any reminder already present in `lastSentMap`.
 */
export function evaluateDuePushReminders(params: {
  now: Date;
  schedule: PushScheduleSnapshot;
  timings: PrayerTimings | null;
  lastSentMap?: Record<string, string> | null;
  windowMinutes?: number;
}): { dateKey: string; due: DuePushReminder[] } {
  const { now, schedule, timings, lastSentMap, windowMinutes = 10 } = params;
  const { dateKey, minutesNow } = getLocalClockParts(now, schedule.timezone);
  const sent = lastSentMap && typeof lastSentMap === "object" ? lastSentMap : {};
  const due: DuePushReminder[] = [];

  const pushIfDue = (reminder: DuePushReminder, targetMinutes: number | null) => {
    if (targetMinutes === null) return;
    const normalizedTarget = ((targetMinutes % 1440) + 1440) % 1440;
    if (sent[reminder.key]) return;
    if (isWithinWindow(minutesNow, normalizedTarget, windowMinutes)) {
      due.push(reminder);
    }
  };

  // 1. Hifz / Muraja'ah Planner reminders
  if (schedule.planner && schedule.planner.enabled && !schedule.planner.paused) {
    const p = schedule.planner;
    const quiet =
      p.quietHoursEnabled &&
      isMinutesInQuietHours(minutesNow, p.quietHoursStart, p.quietHoursEnd);
    if (!quiet) {
      pushIfDue(
        {
          key: `${dateKey}_planner_sabaq`,
          title: "Time for your Sabaq",
          body: `Ready for today's new lesson (${p.dailyLessonSize ?? 5} lines)?`,
          url: "/planner",
          tag: `planner-sabaq-${dateKey}`,
        },
        parseHHMMToMinutes(p.sabaqTime)
      );
      pushIfDue(
        {
          key: `${dateKey}_planner_manzil`,
          title: "Time to revise your Manzil",
          body: "Strengthen your memorization with today's revision slice.",
          url: "/planner",
          tag: `planner-manzil-${dateKey}`,
        },
        parseHHMMToMinutes(p.manzilTime)
      );
    }
  }

  // 2. Adhkar & After-Salah reminders
  if (schedule.adhkar && schedule.adhkar.enabled && timings) {
    const a = schedule.adhkar;
    const quiet =
      a.quietHoursEnabled &&
      isMinutesInQuietHours(minutesNow, a.quietHoursStart, a.quietHoursEnd);
    if (!quiet) {
      pushIfDue(
        {
          key: `${dateKey}_adhkar_morning`,
          title: "Morning Adhkar Time",
          body: "Start your day with remembrance and protection.",
          url: "/adhkar/morning",
          tag: `adhkar-morning-${dateKey}`,
        },
        parseHHMMToMinutes(timings.Fajr)
      );

      const offset = schedule.prayer?.afterSalahOffsetMinutes ?? 10;
      const prayers: PrayerName[] = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
      for (const prayer of prayers) {
        const base = parseHHMMToMinutes(timings[prayer]);
        if (base === null) continue;
        pushIfDue(
          {
            key: `${dateKey}_after_salah_${prayer}`,
            title: `After ${prayer} Adhkar`,
            body: `Recite your post-prayer supplications and tasbih for ${prayer}.`,
            url: `/adhkar/after-salah?prayer=${prayer.toLowerCase()}`,
            tag: `after-salah-${prayer}-${dateKey}`,
          },
          base + offset
        );
      }

      pushIfDue(
        {
          key: `${dateKey}_adhkar_evening`,
          title: "Evening Adhkar Time",
          body: "Protect your evening with authentic remembrances before Maghrib.",
          url: "/adhkar/evening",
          tag: `adhkar-evening-${dateKey}`,
        },
        parseHHMMToMinutes(timings.Asr)
      );
    }
  }

  // 3. Exact Salah-time Adhan alerts
  if (schedule.adhan && schedule.adhan.enabled && timings) {
    const prayers: Array<"Fajr" | "Dhuhr" | "Asr" | "Maghrib" | "Isha"> = [
      "Fajr",
      "Dhuhr",
      "Asr",
      "Maghrib",
      "Isha",
    ];
    for (const prayer of prayers) {
      if (!schedule.adhan.prayers[prayer]) continue;
      const base = parseHHMMToMinutes(timings[prayer]);
      if (base === null) continue;
      pushIfDue(
        {
          key: `${dateKey}_adhan_${prayer}`,
          title: `Time for ${prayer} (${timings[prayer]})`,
          body: `It is time for ${prayer} prayer. Tap to hear the Adhan.`,
          url: `/today?playAdhan=${prayer.toLowerCase()}&muezzin=${encodeURIComponent(
            schedule.adhan.muezzinId
          )}`,
          tag: `adhan-${prayer}-${dateKey}`,
        },
        base
      );
    }
  }

  // 4. Ramadan reminders (only during Ramadan)
  if (schedule.ramadan && timings) {
    const r = schedule.ramadan;
    const state = getRamadanState(now, r.startOffsetDays);
    if (state.phase === "during") {
      if (r.suhoorEnabled) {
        const fajr = parseHHMMToMinutes(timings.Fajr);
        if (fajr !== null) {
          pushIfDue(
            {
              key: `${dateKey}_ramadan_suhoor`,
              title: `Suhoor ends in ${r.suhoorLeadMinutes} minutes`,
              body: "Fajr is approaching — finish eating and drink water.",
              url: "/ramadan",
              tag: `ramadan-suhoor-${dateKey}`,
            },
            fajr - r.suhoorLeadMinutes
          );
        }
      }
      if (r.iftarEnabled) {
        const maghrib = parseHHMMToMinutes(timings.Maghrib);
        if (maghrib !== null) {
          pushIfDue(
            {
              key: `${dateKey}_ramadan_iftar`,
              title: "Iftar in 15 minutes",
              body: "These moments before Maghrib are a precious time for du'a.",
              url: "/adhkar/ramadan",
              tag: `ramadan-iftar-${dateKey}`,
            },
            maghrib - 15
          );
        }
      }
      if (r.taraweehEnabled) {
        const isha = parseHHMMToMinutes(timings.Isha);
        if (isha !== null) {
          pushIfDue(
            {
              key: `${dateKey}_ramadan_taraweeh`,
              title: "Time for Taraweeh & Qiyam",
              body: "Stand calmly in night prayer or read your Khatam portion.",
              url: "/ramadan/khatam",
              tag: `ramadan-taraweeh-${dateKey}`,
            },
            isha + 10
          );
        }
      }
    }
  }

  return { dateKey, due };
}
