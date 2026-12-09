export const MEDIA_SESSION_POSITION_SYNC_INTERVAL_MS = 10_000;

/**
 * Resolves MediaMetadata artwork URLs as absolute origin-qualified URLs in the
 * browser so Android Chrome and iOS Safari attach lock-screen notifications reliably.
 */
export function resolveMediaArtwork(origin?: string): MediaImage[] {
  const base =
    origin ??
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "");

  const qualify = (path: string): string => {
    if (!base) return path;
    try {
      return new URL(path, base).href;
    } catch {
      return path;
    }
  };

  return [
    {
      src: qualify("/brand/ayah-badge-dark.png"),
      sizes: "512x512",
      type: "image/png",
    },
    {
      src: qualify("/apple-touch-icon.png"),
      sizes: "180x180",
      type: "image/png",
    },
  ];
}

/**
 * Limits Media Session `setPositionState` calls so we never thrash the OS media
 * notification on every `timeupdate` tick while still keeping scrubbing accurate.
 */
export function shouldSyncPositionState(
  lastSyncMs: number,
  nowMs: number,
  force: boolean = false,
): boolean {
  if (force || lastSyncMs <= 0) return true;
  return nowMs - lastSyncMs >= MEDIA_SESSION_POSITION_SYNC_INTERVAL_MS;
}

/**
 * Safely calls `navigator.mediaSession.setPositionState` with finite, clamped values.
 */
export function safeSetPositionState(
  duration: number,
  position: number,
  playbackRate: number = 1,
): boolean {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return false;
  }
  if (typeof navigator.mediaSession.setPositionState !== "function") {
    return false;
  }
  if (!Number.isFinite(duration) || duration <= 0) {
    return false;
  }
  const safeRate =
    Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
  const safePosition = Number.isFinite(position)
    ? Math.min(duration, Math.max(0, position))
    : 0;

  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: safeRate,
      position: safePosition,
    });
    return true;
  } catch {
    return false;
  }
}
