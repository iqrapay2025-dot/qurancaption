/**
 * Ask the service worker to store full pages (HTML + their JS/CSS chunks) so
 * they can be opened later with no internet connection.
 *
 * Safe to call anywhere: it silently does nothing when service workers are
 * unavailable (e.g. local development, unsupported browsers).
 */
export const OFFLINE_ASSETS_CACHE = "ayah-studio-offline-v1";

export const CORE_OFFLINE_PAGES = [
  "/offline",
  "/offline/read",
  "/offline/mushaf",
  "/today",
  "/ramadan",
  "/ramadan/khatam",
  "/ramadan/tracker",
  "/quran",
  "/listen",
  "/planner",
  "/planner/progress",
  "/planner/settings",
  "/adhkar",
  "/adhkar/morning",
  "/adhkar/evening",
  "/adhkar/after-salah",
  "/adhkar/sleep",
  "/adhkar/waking",
  "/adhkar/general",
];

export async function cachePagesForOffline(urls: string[]): Promise<boolean> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);
    const worker = reg?.active;
    if (!worker) return false;
    const unique = Array.from(new Set(urls.filter((u) => typeof u === "string" && u.startsWith("/"))));
    if (unique.length === 0) return false;
    worker.postMessage({ type: "CACHE_PAGES", urls: unique });
    return true;
  } catch {
    return false;
  }
}
