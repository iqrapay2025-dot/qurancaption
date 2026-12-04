export const READER_AUDIO_PROGRESS_KEY = "qcs-reader-audio-progress";
const MAX_READER_PROGRESS_ENTRIES = 20;

export interface ReaderAudioProgress {
  ayah: number;
  time: number;
  scope: "single" | "continuous";
  updatedAt?: number;
}

/**
 * Choose the safest playback position to resume from after a disconnect,
 * stalled stream, or element reload. A browser often resets `audio.currentTime`
 * to `0` on media reload or network drop, so keep the highest known position
 * or an explicit pending seek.
 */
export function pickResumeTime(
  audioCurrentTime: number,
  savedTime: number,
  pendingSeek: number | null,
): number {
  if (pendingSeek !== null && Number.isFinite(pendingSeek) && pendingSeek > 0) {
    return pendingSeek;
  }
  const safeAudio = Number.isFinite(audioCurrentTime) && audioCurrentTime > 0 ? audioCurrentTime : 0;
  const safeSaved = Number.isFinite(savedTime) && savedTime > 0 ? savedTime : 0;
  return Math.max(safeAudio, safeSaved);
}

/**
 * Guard against transient `timeupdate` events firing with `0` while an
 * interrupted stream is reloading or offline, which would otherwise erase the
 * last known playback position.
 */
export function shouldIgnoreZeroTimeUpdate(
  nowTime: number,
  savedTime: number,
  opts: {
    pendingSeek: number | null;
    needsReload: boolean;
    hasError: boolean;
    isOffline: boolean;
  },
): boolean {
  if (opts.pendingSeek !== null) {
    return Math.abs(nowTime - opts.pendingSeek) > 2;
  }
  if (savedTime > 1 && nowTime < 0.25 && (opts.needsReload || opts.hasError || opts.isOffline)) {
    return true;
  }
  return false;
}

/**
 * Detects when a remote stream fires `ended` prematurely due to a dropped HTTP chunk
 * or range truncation before reaching the end of the file, preventing accidental
 * jumps to the next surah or resetting the user's progress to 0.
 */
export function isPrematureTrackEnd(
  currentTime: number,
  duration: number,
  knownDuration: number,
  isBlobUrl: boolean,
): boolean {
  if (isBlobUrl) return false;
  const finiteDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const finiteKnown = Number.isFinite(knownDuration) && knownDuration > 0 ? knownDuration : 0;
  const effectiveDuration = Math.max(finiteDuration, finiteKnown);
  return effectiveDuration > 10 && Number.isFinite(currentTime) && currentTime > 1 && currentTime < effectiveDuration - 3;
}

export function saveReaderAudioProgress(
  surah: number,
  ayah: number,
  time: number,
  scope: "single" | "continuous",
): void {
  if (typeof window === "undefined") return;
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return;
  if (!Number.isInteger(ayah) || ayah < 1) return;

  const safeTime =
    typeof time === "number" && Number.isFinite(time) && time >= 0
      ? Math.round(time * 10) / 10
      : 0;
  const safeScope: "single" | "continuous" = scope === "continuous" ? "continuous" : "single";

  try {
    const raw = localStorage.getItem(READER_AUDIO_PROGRESS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, ReaderAudioProgress>) : {};
    const map: Record<string, ReaderAudioProgress> =
      parsed && typeof parsed === "object" && !Array.isArray(parsed) ? { ...parsed } : {};

    map[String(surah)] = {
      ayah,
      time: safeTime,
      scope: safeScope,
      updatedAt: Date.now(),
    };

    const entries = Object.entries(map);
    if (entries.length > MAX_READER_PROGRESS_ENTRIES) {
      entries.sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0));
      const trimmed = Object.fromEntries(entries.slice(0, MAX_READER_PROGRESS_ENTRIES));
      localStorage.setItem(READER_AUDIO_PROGRESS_KEY, JSON.stringify(trimmed));
      return;
    }

    localStorage.setItem(READER_AUDIO_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadReaderAudioProgress(
  surah: number,
  maxAyah?: number,
): { ayah: number; time: number; scope: "single" | "continuous" } | null {
  if (typeof window === "undefined") return null;
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;

  try {
    const raw = localStorage.getItem(READER_AUDIO_PROGRESS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, Partial<ReaderAudioProgress> | undefined>;
    const entry = map?.[String(surah)];
    if (!entry || typeof entry !== "object") return null;

    const rawAyah = Number(entry.ayah);
    if (!Number.isInteger(rawAyah) || rawAyah < 1) return null;
    const ayah =
      typeof maxAyah === "number" && Number.isInteger(maxAyah) && maxAyah >= 1
        ? Math.min(rawAyah, maxAyah)
        : rawAyah;

    const rawTime = Number(entry.time);
    const time = Number.isFinite(rawTime) && rawTime > 0 ? Math.round(rawTime * 10) / 10 : 0;
    const scope: "single" | "continuous" = entry.scope === "continuous" ? "continuous" : "single";

    return { ayah, time, scope };
  } catch {
    return null;
  }
}
