import { describe, expect, it } from "vitest";
import {
  isValidPushEndpoint,
  normalizeVapidSubject,
  sanitizePushUrl,
} from "./web-push";

describe("web-push helpers", () => {
  describe("normalizeVapidSubject", () => {
    it("strips display name and angle brackets for iOS/Firefox compatibility", () => {
      expect(normalizeVapidSubject("Aayah Studio <hello@aayahstudio.com>")).toBe(
        "mailto:hello@aayahstudio.com"
      );
    });

    it("adds mailto: prefix to bare email addresses", () => {
      expect(normalizeVapidSubject("admin@aayahstudio.com")).toBe(
        "mailto:admin@aayahstudio.com"
      );
    });

    it("preserves already bare mailto: and https:// subjects", () => {
      expect(normalizeVapidSubject("mailto:team@aayahstudio.com")).toBe(
        "mailto:team@aayahstudio.com"
      );
      expect(normalizeVapidSubject("https://aayahstudio.vercel.app")).toBe(
        "https://aayahstudio.vercel.app"
      );
    });

    it("falls back to default bare mailto: when empty or invalid", () => {
      expect(normalizeVapidSubject("")).toBe("mailto:support@aayahstudio.com");
      expect(normalizeVapidSubject("not-an-email")).toBe("mailto:support@aayahstudio.com");
    });
  });

  describe("isValidPushEndpoint", () => {
    it("accepts https endpoints and localhost http endpoints", () => {
      expect(isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abc123")).toBe(true);
      expect(isValidPushEndpoint("https://web.push.apple.com/QAbc")).toBe(true);
      expect(isValidPushEndpoint("http://localhost:3002/push")).toBe(true);
      expect(isValidPushEndpoint("http://127.0.0.1:8080/push")).toBe(true);
    });

    it("rejects insecure remote http, non-http schemes, and invalid input", () => {
      expect(isValidPushEndpoint("http://example.com/push")).toBe(false);
      expect(isValidPushEndpoint("javascript:alert(1)")).toBe(false);
      expect(isValidPushEndpoint("")).toBe(false);
      expect(isValidPushEndpoint(null)).toBe(false);
    });
  });

  describe("sanitizePushUrl", () => {
    it("keeps safe same-origin relative URLs", () => {
      expect(sanitizePushUrl("/quran/2#ayah-186")).toBe("/quran/2#ayah-186");
      expect(sanitizePushUrl("/#/settings")).toBe("/#/settings");
    });

    it("blocks protocol-relative and external URLs", () => {
      expect(sanitizePushUrl("//evil.example")).toBe("/");
      expect(sanitizePushUrl("https://evil.example")).toBe("/");
      expect(sanitizePushUrl(undefined)).toBe("/");
    });
  });
});
