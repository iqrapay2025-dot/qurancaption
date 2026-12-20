import type { PrayerName, PrayerTimings } from "./types";

export type SalahPrayerName = Exclude<PrayerName, "Sunrise">;

export const SALAH_PRAYERS: SalahPrayerName[] = [
  "Fajr",
  "Dhuhr",
  "Asr",
  "Maghrib",
  "Isha",
];

export interface AdhanMuezzin {
  id: string;
  name: string;
  location: string;
  audioUrl: string;
  fajrAudioUrl?: string;
}

export const ADHAN_MUEZZINS: AdhanMuezzin[] = [
  {
    id: "makkah",
    name: "Makkah (Masjid al-Haram)",
    location: "Makkah, Saudi Arabia",
    audioUrl: "https://www.islamcan.com/audio/adhan/azan1.mp3",
    fajrAudioUrl: "https://www.islamcan.com/audio/adhan/azan2.mp3",
  },
  {
    id: "madinah",
    name: "Madinah (Al-Masjid an-Nabawi)",
    location: "Madinah, Saudi Arabia",
    audioUrl: "https://www.islamcan.com/audio/adhan/azan2.mp3",
  },
  {
    id: "afasy",
    name: "Mishary Rashid Alafasy",
    location: "Kuwait",
    audioUrl: "https://www.islamcan.com/audio/adhan/azan6.mp3",
  },
];

export interface AdhanSettings {
  enabled: boolean;
  muezzinId: string;
  volume: number; // 0.1 - 1.0
  prayers: Record<SalahPrayerName, boolean>;
}

export const DEFAULT_ADHAN_SETTINGS: AdhanSettings = {
  enabled: false,
  muezzinId: "makkah",
  volume: 0.85,
  prayers: {
    Fajr: true,
    Dhuhr: true,
    Asr: true,
    Maghrib: true,
    Isha: true,
  },
};

export const ADHAN_SETTINGS_KEY = "qcs-adhan-settings";
export const ADHAN_DISPATCHED_KEY = "qcs-adhan-dispatched";

export function getAdhanMuezzin(muezzinId?: string | null): AdhanMuezzin {
  return ADHAN_MUEZZINS.find((m) => m.id === muezzinId) ?? ADHAN_MUEZZINS[0];
}

export function getAdhanAudioUrl(muezzinId?: string | null, prayer?: string | null): string {
  const m = getAdhanMuezzin(muezzinId);
  if (prayer?.toLowerCase() === "fajr" && m.fajrAudioUrl) {
    return m.fajrAudioUrl;
  }
  return m.audioUrl;
}

export function loadAdhanSettings(): AdhanSettings {
  if (typeof window === "undefined") return DEFAULT_ADHAN_SETTINGS;
  try {
    const raw = window.localStorage.getItem(ADHAN_SETTINGS_KEY);
    if (!raw) return DEFAULT_ADHAN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AdhanSettings>;
    const volume =
      typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
        ? Math.max(0.1, Math.min(1, parsed.volume))
        : DEFAULT_ADHAN_SETTINGS.volume;
    return {
      enabled: Boolean(parsed.enabled),
      muezzinId: getAdhanMuezzin(parsed.muezzinId).id,
      volume,
      prayers: {
        Fajr: parsed.prayers?.Fajr ?? true,
        Dhuhr: parsed.prayers?.Dhuhr ?? true,
        Asr: parsed.prayers?.Asr ?? true,
        Maghrib: parsed.prayers?.Maghrib ?? true,
        Isha: parsed.prayers?.Isha ?? true,
      },
    };
  } catch {
    return DEFAULT_ADHAN_SETTINGS;
  }
}

export function saveAdhanSettings(patch: Partial<AdhanSettings>): AdhanSettings {
  const current = loadAdhanSettings();
  const next: AdhanSettings = {
    ...current,
    ...patch,
    prayers: {
      ...current.prayers,
      ...(patch.prayers ?? {}),
    },
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ADHAN_SETTINGS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("qcs-adhan-settings-changed", { detail: next }));
    } catch {}
  }
  return next;
}

export function getLocalDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function loadAdhanDispatchedMap(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ADHAN_DISPATCHED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markAdhanDispatched(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = loadAdhanDispatchedMap();
    const todayPrefix = `${getLocalDateKey(new Date())}_`;
    const next: Record<string, number> = {};
    for (const [k, v] of Object.entries(current)) {
      if (k.startsWith(todayPrefix)) next[k] = v;
    }
    next[key] = Date.now();
    window.localStorage.setItem(ADHAN_DISPATCHED_KEY, JSON.stringify(next));
  } catch {}
}

function parseMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const m = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Pure helper returning the due Salah prayer if its exact time is within `windowMinutes`
 * (default 2 minutes) and hasn't already rung today.
 */
export function findDueSalahAdhan(params: {
  timings: PrayerTimings;
  settings: AdhanSettings;
  now: Date;
  dispatchedMap?: Record<string, number>;
  windowMinutes?: number;
}): { prayer: SalahPrayerName; timeStr: string; key: string } | null {
  const { timings, settings, now, dispatchedMap = {}, windowMinutes = 2 } = params;
  if (!settings.enabled) return null;

  const dateKey = getLocalDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (const prayer of SALAH_PRAYERS) {
    if (!settings.prayers[prayer]) continue;
    const target = parseMinutes(timings[prayer]);
    if (target === null) continue;
    const diff = nowMinutes - target;
    const key = `${dateKey}_${prayer}`;
    if (diff >= 0 && diff <= windowMinutes && !dispatchedMap[key]) {
      return {
        prayer,
        timeStr: timings[prayer],
        key,
      };
    }
  }

  return null;
}
