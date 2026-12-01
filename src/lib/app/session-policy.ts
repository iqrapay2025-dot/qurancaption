/**
 * Pure client/server-safe policy helpers for Aayah Studio session lifetime,
 * public vs protected route classification, and PWA detection.
 */

export const WEB_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
export const LAST_ACTIVE_STORAGE_KEY = "qcs-auth-last-active";
export const PWA_CACHED_USER_KEY = "qcs-pwa-signed-in-user";
export const AUTH_SYNC_CHANNEL = "qcs-auth-sync";
export const AUTH_SYNC_STORAGE_KEY = "qcs-auth-sync-event";

const PUBLIC_EXACT_ROUTES = new Set([
  "/",
  "/home",
  "/today",
  "/quran",
  "/mushaf",
  "/listen",
  "/adhkar",
  "/ramadan",
  "/planner",
  "/offline",
  "/guide",
  "/editors",
  "/how-it-works",
  "/pricing",
  "/contact",
  "/donate",
  "/privacy",
  "/terms",
  "/refunds",
  "/sources",
  "/dashboard",
  "/blog",
]);

const PUBLIC_PREFIXES = [
  "/quran/",
  "/mushaf/",
  "/adhkar/",
  "/ramadan/",
  "/planner/",
  "/offline/",
  "/ayah/",
  "/donate/",
  "/dashboard/",
  "/admin",
  "/blog/",
];
const PROTECTED_STUDIO_HASH_PREFIXES = ["#/projects", "#/settings"];

/**
 * Returns true when running inside an installed PWA standalone window
 * (desktop or mobile). Regular browser tabs return false.
 */
export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(display-mode: standalone)")?.matches) return true;
    if (window.matchMedia?.("(display-mode: window-controls-overlay)")?.matches) return true;
    if ((window.navigator as { standalone?: boolean }).standalone === true) return true;
    if (typeof document !== "undefined" && document.referrer.startsWith("android-app://")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Classifies whether a route is accessible without signing in.
 * `/` and `/home` stay public for the landing/pricing/reset views and `#/editor`
 * (allowing 1 free guest export), while `#/editor/<id>`, `#/projects`, and `#/settings` are gated.
 */
export function isPublicPath(pathname: string, hash = ""): boolean {
  const cleanPath = (pathname || "/").split("?")[0] || "/";
  const normalized = cleanPath.length > 1 && cleanPath.endsWith("/") ? cleanPath.slice(0, -1) : cleanPath;

  if (normalized === "/" || normalized === "/home") {
    const cleanHash = (hash || "").trim();
    if (PROTECTED_STUDIO_HASH_PREFIXES.some((prefix) => cleanHash.startsWith(prefix))) {
      return false;
    }
    if (cleanHash.startsWith("#/editor/")) {
      const projectId = cleanHash.slice("#/editor/".length).split("?")[0]?.trim();
      if (projectId) return false;
    }
    return true;
  }

  if (PUBLIC_EXACT_ROUTES.has(normalized)) return true;
  return PUBLIC_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/**
 * Returns true for routes backed purely by local/offline storage (`/offline`,
 * `/offline/*`, `/adhkar`, `/adhkar/*`) so signed-in or cached users can always
 * open their downloaded Quran, Mushaf, and Adhkar when offline.
 */
export function isOfflineAccessiblePath(pathname: string): boolean {
  const cleanPath = (pathname || "/").split("?")[0] || "/";
  const normalized = cleanPath.length > 1 && cleanPath.endsWith("/") ? cleanPath.slice(0, -1) : cleanPath;
  return (
    normalized === "/offline" ||
    normalized.startsWith("/offline/") ||
    normalized === "/ramadan" ||
    normalized.startsWith("/ramadan/") ||
    normalized === "/adhkar" ||
    normalized.startsWith("/adhkar/")
  );
}

const activeMediaSources = new Set<string>();

/**
 * Registers or clears an active audio/media playback source (including detached
 * `new Audio()` players like Adhkar, Mushaf, and Hifz practice) so listening
 * sessions are never counted as idle.
 */
export function setMediaPlaybackActive(sourceId: string, active: boolean): void {
  if (active) {
    activeMediaSources.add(sourceId);
  } else {
    activeMediaSources.delete(sourceId);
  }
}

/**
 * Returns true if any registered player, MediaSession, or DOM `<audio>`/`<video>`
 * element is currently playing.
 */
export function isMediaPlaybackActive(): boolean {
  if (activeMediaSources.size > 0) return true;
  if (typeof navigator !== "undefined") {
    try {
      if (navigator.mediaSession?.playbackState === "playing") return true;
    } catch {}
  }
  if (typeof document !== "undefined") {
    try {
      const els = document.querySelectorAll("audio, video");
      for (let i = 0; i < els.length; i++) {
        const media = els[i] as HTMLMediaElement;
        if (!media.paused && !media.ended && media.readyState > 0) return true;
      }
    } catch {}
  }
  return false;
}

/**
 * Sessions persist across both regular browsers and installed PWAs until
 * the user explicitly signs out (or revokes their session on the server).
 */
export function shouldAutoLogoutForInactivity(_params: {
  isPwa: boolean;
  lastActiveMs: number | null;
  sessionIssuedAtMs?: number | null;
  isMediaPlaying?: boolean;
  nowMs?: number;
}): boolean {
  return false;
}
