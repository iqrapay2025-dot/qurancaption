import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  isPrematureTrackEnd,
  pickResumeTime,
  shouldIgnoreZeroTimeUpdate,
  saveReaderAudioProgress,
  loadReaderAudioProgress,
  getStallWatchdogDelayMs,
  canReloadMediaElement,
  resolveSyncListenUrl,
  READER_AUDIO_PROGRESS_KEY,
} from "./recovery";
import { resolveMediaArtwork, shouldSyncPositionState } from "./media-session";

describe("audio recovery helpers", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    });
  });

  describe("pickResumeTime", () => {
    it("prefers explicit positive pendingSeek over audioCurrentTime and savedTime", () => {
      expect(pickResumeTime(0, 42.5, 95.2)).toBe(95.2);
      expect(pickResumeTime(10, 42.5, 95.2)).toBe(95.2);
    });

    it("falls back to savedTime when audioCurrentTime resets to 0 after disconnect or reload", () => {
      expect(pickResumeTime(0, 128.4, null)).toBe(128.4);
      expect(pickResumeTime(Number.NaN, 64.1, 0)).toBe(64.1);
    });

    it("takes the higher of audioCurrentTime and savedTime when both are positive", () => {
      expect(pickResumeTime(150.7, 120.0, null)).toBe(150.7);
      expect(pickResumeTime(12.0, 120.0, null)).toBe(120.0);
    });
  });

  describe("shouldIgnoreZeroTimeUpdate", () => {
    it("ignores transient zero updates while pendingSeek, reload, error, or offline is active", () => {
      expect(
        shouldIgnoreZeroTimeUpdate(0, 80, {
          pendingSeek: 80,
          needsReload: false,
          hasError: false,
          isOffline: false,
        }),
      ).toBe(true);

      expect(
        shouldIgnoreZeroTimeUpdate(0, 80, {
          pendingSeek: null,
          needsReload: true,
          hasError: false,
          isOffline: false,
        }),
      ).toBe(true);

      expect(
        shouldIgnoreZeroTimeUpdate(0.1, 45, {
          pendingSeek: null,
          needsReload: false,
          hasError: false,
          isOffline: true,
        }),
      ).toBe(true);
    });

    it("allows normal zero updates when nothing was saved or playback is genuinely at start", () => {
      expect(
        shouldIgnoreZeroTimeUpdate(0, 0, {
          pendingSeek: null,
          needsReload: false,
          hasError: false,
          isOffline: true,
        }),
      ).toBe(false);

      expect(
        shouldIgnoreZeroTimeUpdate(32.5, 30, {
          pendingSeek: null,
          needsReload: false,
          hasError: false,
          isOffline: false,
        }),
      ).toBe(false);

      expect(
        shouldIgnoreZeroTimeUpdate(142.1, 142, {
          pendingSeek: 142,
          needsReload: false,
          hasError: false,
          isOffline: false,
        }),
      ).toBe(false);
    });
  });

  describe("isPrematureTrackEnd", () => {
    it("detects when a remote stream ends early before track completion", () => {
      expect(isPrematureTrackEnd(145, 600, 600, false)).toBe(true);
      expect(isPrematureTrackEnd(45, 0, 600, false)).toBe(true);
    });

    it("returns false for natural endings, blob URLs, or short/unknown tracks", () => {
      expect(isPrematureTrackEnd(598.5, 600, 600, false)).toBe(false);
      expect(isPrematureTrackEnd(145, 600, 600, true)).toBe(false);
      expect(isPrematureTrackEnd(0, 600, 600, false)).toBe(false);
      expect(isPrematureTrackEnd(5, 8, 8, false)).toBe(false);
    });
  });

  describe("reader audio progress persistence", () => {
    it("persists and restores ayah, timestamp, and continuous scope per surah", () => {
      saveReaderAudioProgress(2, 255, 14.37, "continuous");
      const restored = loadReaderAudioProgress(2, 286);
      expect(restored).toEqual({
        ayah: 255,
        time: 14.4,
        scope: "continuous",
      });
    });

    it("clamps restored ayah to surah verse count and rejects invalid surahs", () => {
      saveReaderAudioProgress(1, 50, 3.2, "single");
      expect(loadReaderAudioProgress(1, 7)).toEqual({
        ayah: 7,
        time: 3.2,
        scope: "single",
      });
      expect(loadReaderAudioProgress(999)).toBeNull();
    });

    it("caps stored surah entries at 20", () => {
      for (let s = 1; s <= 25; s++) {
        saveReaderAudioProgress(s, 2, 5, "continuous");
      }
      const raw = localStorage.getItem(READER_AUDIO_PROGRESS_KEY);
      expect(raw).toBeTruthy();
      expect(Object.keys(JSON.parse(raw!)).length).toBeLessThanOrEqual(20);
    });
  });

  describe("background playback & media session helpers", () => {
    it("uses a longer stall grace period when hidden on mobile", () => {
      expect(getStallWatchdogDelayMs(false)).toBe(6000);
      expect(getStallWatchdogDelayMs(true)).toBe(18000);
    });

    it("prevents tearing down active hidden audio elements unless errored or sourceless", () => {
      expect(canReloadMediaElement(false, false, 2)).toBe(true);
      expect(canReloadMediaElement(true, false, 2)).toBe(false);
      expect(canReloadMediaElement(true, false, 1)).toBe(false);
      expect(canReloadMediaElement(true, true, 2)).toBe(true);
      expect(canReloadMediaElement(true, false, 3)).toBe(true);
    });

    it("resolves synchronous listen stream URLs from primary, fallback, or default reciters", () => {
      expect(
        resolveSyncListenUrl(
          2,
          54,
          [{ id: 54, server: "https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/" }],
          [],
        ),
      ).toBe("https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/002.mp3");

      expect(
        resolveSyncListenUrl(
          114,
          31,
          [],
          [{ id: 31, server: "https://cdn.mp3quran.net/audio/saud-shuraim/r1/" }],
        ),
      ).toBe("https://cdn.mp3quran.net/audio/saud-shuraim/r1/114.mp3");

      expect(resolveSyncListenUrl(1, 123, [], [])).toBe(
        "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/001.mp3",
      );

      expect(resolveSyncListenUrl(1, 999999, [], [])).toBeNull();
    });

    it("resolves absolute artwork URLs when origin is provided", () => {
      expect(resolveMediaArtwork("https://aayahstudio.com")).toEqual([
        {
          src: "https://aayahstudio.com/brand/ayah-badge-dark.png",
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: "https://aayahstudio.com/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ]);
    });

    it("throttles position state syncs to 10s unless forced", () => {
      expect(shouldSyncPositionState(0, 1000)).toBe(true);
      expect(shouldSyncPositionState(1000, 5000)).toBe(false);
      expect(shouldSyncPositionState(1000, 11000)).toBe(true);
      expect(shouldSyncPositionState(1000, 1200, true)).toBe(true);
    });
  });
});
