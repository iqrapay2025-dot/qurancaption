import { describe, it, expect } from "vitest";
import {
  WEB_INACTIVITY_TIMEOUT_MS,
  isMediaPlaybackActive,
  isOfflineAccessiblePath,
  isPublicPath,
  setMediaPlaybackActive,
  shouldAutoLogoutForInactivity,
} from "./session-policy";

describe("isPublicPath", () => {
  it("allows landing, pricing, contact, donate, legal, and admin/dashboard routes", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/", "#/")).toBe(true);
    expect(isPublicPath("/", "#/pricing")).toBe(true);
    expect(isPublicPath("/", "#/reset/token-123")).toBe(true);
    expect(isPublicPath("/home")).toBe(true);
    expect(isPublicPath("/editors")).toBe(true);
    expect(isPublicPath("/how-it-works")).toBe(true);
    expect(isPublicPath("/pricing")).toBe(true);
    expect(isPublicPath("/contact")).toBe(true);
    expect(isPublicPath("/donate")).toBe(true);
    expect(isPublicPath("/donate/thank-you")).toBe(true);
    expect(isPublicPath("/privacy")).toBe(true);
    expect(isPublicPath("/terms")).toBe(true);
    expect(isPublicPath("/refunds")).toBe(true);
    expect(isPublicPath("/sources")).toBe(true);
    expect(isPublicPath("/dashboard")).toBe(true);
    expect(isPublicPath("/admin")).toBe(true);
    expect(isPublicPath("/blog")).toBe(true);
    expect(isPublicPath("/blog/getting-started")).toBe(true);
  });

  it("keeps new #/editor open for 1 free guest export while gating saved projects, projects list, and settings", () => {
    expect(isPublicPath("/", "#/editor")).toBe(true);
    expect(isPublicPath("/home", "#/editor")).toBe(true);
    expect(isPublicPath("/", "#/editor/proj-1")).toBe(false);
    expect(isPublicPath("/", "#/projects")).toBe(false);
    expect(isPublicPath("/", "#/settings")).toBe(false);
  });

  it("allows open exploration of worship, reading, listening, Ramadan, planner, offline, and guide pages", () => {
    for (const p of [
      "/today",
      "/quran",
      "/quran/18",
      "/quran/bookmarks",
      "/mushaf",
      "/mushaf/1",
      "/listen",
      "/adhkar",
      "/adhkar/morning",
      "/adhkar/ramadan",
      "/ramadan",
      "/ramadan/khatam",
      "/ramadan/tracker",
      "/planner",
      "/planner/progress",
      "/guide",
      "/ayah/2/255",
      "/offline",
      "/offline/read",
    ]) {
      expect(isPublicPath(p), p).toBe(true);
    }
  });

  it("gates billing, account settings, and cloud-saved projects", () => {
    for (const p of ["/billing/return", "/billing/checkout"]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });
});

describe("shouldAutoLogoutForInactivity", () => {
  const baseNow = 1_700_000_000_000;

  it("never logs out installed PWAs regardless of idle duration", () => {
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: true,
        lastActiveMs: baseNow - 10 * 24 * 60 * 60 * 1000,
        nowMs: baseNow,
      })
    ).toBe(false);
  });

  it("never logs out web or PWA users regardless of idle duration", () => {
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: false,
        lastActiveMs: baseNow - (WEB_INACTIVITY_TIMEOUT_MS - 1_000),
        nowMs: baseNow,
      })
    ).toBe(false);
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: false,
        lastActiveMs: baseNow - WEB_INACTIVITY_TIMEOUT_MS,
        nowMs: baseNow,
      })
    ).toBe(false);
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: false,
        lastActiveMs: baseNow - 365 * 24 * 60 * 60 * 1000,
        nowMs: baseNow,
      })
    ).toBe(false);
  });

  it("identifies offline-accessible routes accurately", () => {
    for (const p of ["/offline", "/offline/read", "/offline/mushaf", "/adhkar", "/adhkar/morning"]) {
      expect(isOfflineAccessiblePath(p), p).toBe(true);
    }
    for (const p of ["/", "/today", "/quran/1", "/planner", "/blog"]) {
      expect(isOfflineAccessiblePath(p), p).toBe(false);
    }
  });

  it("does not log out when a newer session was issued after an old lastActive timestamp", () => {
    const oldIdle = baseNow - 60 * 60 * 1000;
    const justLoggedIn = baseNow - 2_000;
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: false,
        lastActiveMs: oldIdle,
        sessionIssuedAtMs: justLoggedIn,
        nowMs: baseNow,
      })
    ).toBe(false);
  });

  it("returns false when lastActiveMs is null", () => {
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: false,
        lastActiveMs: null,
        nowMs: baseNow,
      })
    ).toBe(false);
  });

  it("never logs out while Quran or Adhkar audio is actively playing", () => {
    expect(
      shouldAutoLogoutForInactivity({
        isPwa: false,
        lastActiveMs: baseNow - 2 * 60 * 60 * 1000,
        isMediaPlaying: true,
        nowMs: baseNow,
      })
    ).toBe(false);
  });

  it("tracks registered playback sources accurately", () => {
    setMediaPlaybackActive("test-quran", false);
    setMediaPlaybackActive("test-adhkar", false);
    expect(isMediaPlaybackActive()).toBe(false);

    setMediaPlaybackActive("test-quran", true);
    expect(isMediaPlaybackActive()).toBe(true);

    setMediaPlaybackActive("test-adhkar", true);
    setMediaPlaybackActive("test-quran", false);
    expect(isMediaPlaybackActive()).toBe(true);

    setMediaPlaybackActive("test-adhkar", false);
    expect(isMediaPlaybackActive()).toBe(false);
  });
});
