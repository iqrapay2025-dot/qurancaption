import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { SOCIAL_LINKS } from "@/lib/brand";
import {
  renderBillingReminderEmailHtml,
  renderEmailSocialLinksHtml,
  renderPasswordResetEmailHtml,
  renderVerificationEmailHtml,
} from "./email-templates";
import { buildFridayReminderEmail } from "./friday-reminder";
import {
  buildNewsletterConfirmEmail,
  buildSubscriptionConfirmationEmail,
} from "./blog-newsletter";
import { EMAIL_SCHEDULE_STATIC_TIME_LABEL } from "./schedule-time";

vi.mock("server-only", () => ({}));

describe("email social assets and templates", () => {
  it("provides crisp non-empty PNG brand icons in public/brand/social/", () => {
    const socialDir = path.join(process.cwd(), "public", "brand", "social");
    const files = [
      "instagram-light.png",
      "instagram-dark.png",
      "x-light.png",
      "x-dark.png",
      "tiktok-light.png",
      "tiktok-dark.png",
    ];
    for (const file of files) {
      const fullPath = path.join(socialDir, file);
      expect(fs.existsSync(fullPath), `${file} should exist`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(200);
    }
  });

  it("renders email social table with official URLs and theme-appropriate PNGs", () => {
    const darkHtml = renderEmailSocialLinksHtml("https://example.com/", "dark");
    const lightHtml = renderEmailSocialLinksHtml("https://example.com/", "light");

    for (const social of SOCIAL_LINKS) {
      expect(darkHtml).toContain(social.href);
      expect(darkHtml).toContain(`https://example.com/brand/social/${social.platform}-light.png`);
      expect(lightHtml).toContain(social.href);
      expect(lightHtml).toContain(`https://example.com/brand/social/${social.platform}-dark.png`);
    }
  });

  it("includes social links and icons in verification, reset, billing, and Friday emails", () => {
    const darkEmails = [
      renderVerificationEmailHtml({ verifyUrl: "https://example.com/verify?t=1", name: "Aisha" }),
      renderPasswordResetEmailHtml({ resetUrl: "https://example.com/#/reset?t=1", name: "Bilal" }),
      renderBillingReminderEmailHtml({
        expiresOn: "December 5, 2026",
        settingsUrl: "https://example.com/#/settings",
        name: "Yusuf",
      }),
    ];

    for (const html of darkEmails) {
      for (const social of SOCIAL_LINKS) {
        expect(html).toContain(social.href);
        expect(html).toContain(`/brand/social/${social.platform}-light.png`);
      }
    }

    const friday = buildFridayReminderEmail({
      name: "Aisha",
      baseUrl: "https://example.com",
      surah: 18,
      ayah: 10,
      surahName: "Al-Kahf",
      arabic: "",
      translation: "",
      unsubscribeUrl: "https://example.com/api/app/unsubscribe/friday?uid=u1&token=abc",
    });

    for (const social of SOCIAL_LINKS) {
      expect(friday.html).toContain(social.href);
      expect(friday.html).toContain(`/brand/social/${social.platform}-dark.png`);
    }
  });

  it("uses updated Friday greeting and timezone-aware schedule note in email templates", () => {
    const friday = buildFridayReminderEmail({
      name: "Aisha",
      baseUrl: "https://example.com",
      surah: 18,
      ayah: 10,
      surahName: "Al-Kahf",
      arabic: "",
      translation: "",
      unsubscribeUrl: "https://example.com/api/app/unsubscribe/friday?uid=u1&token=abc",
    });

    expect(friday.subject).toBe(
      "It is Friday, the best day of the week — Surah Al-Kahf & Your Weekly Ayah"
    );
    expect(friday.html).toContain("It is Friday, the best day of the week");
    expect(friday.html).toContain("Aayah Studio · Friday Reminder");
    expect(friday.html).not.toContain("Jumu'ah Mubarak");

    const confirm = buildNewsletterConfirmEmail({
      baseUrl: "https://example.com",
      confirmUrl: "https://example.com/api/newsletter/confirm?t=1",
      blogNewsletter: true,
      fridayReminder: true,
    });
    expect(confirm.html).toContain(EMAIL_SCHEDULE_STATIC_TIME_LABEL);

    const subscribed = buildSubscriptionConfirmationEmail({
      baseUrl: "https://example.com",
      blogNewsletter: true,
      fridayReminder: true,
      unsubscribeUrl: "https://example.com/unsub",
      settingsUrl: "https://example.com/#/settings",
    });
    expect(subscribed.html).toContain(EMAIL_SCHEDULE_STATIC_TIME_LABEL);
  });
});
