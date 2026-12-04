import "server-only";

import crypto from "node:crypto";
import { renderEmailSocialLinksHtml } from "./email-templates";

function signingSecret(): string {
  const secret =
    process.env.UNSUBSCRIBE_SECRET?.trim() ||
    process.env.PAYLOAD_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("UNSUBSCRIBE_SECRET or PAYLOAD_SECRET must be set in production");
  }
  return "dev-only-unsubscribe-secret-not-for-prod";
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function signFridayUnsubscribeToken(userId: string): string {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(`friday-unsub:${userId}`)
    .digest("hex");
}

export function verifyFridayUnsubscribeToken(userId: string, token: string): boolean {
  if (!userId || !token || typeof userId !== "string" || typeof token !== "string") {
    return false;
  }
  const expected = signFridayUnsubscribeToken(userId);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildFridayUnsubscribeUrl(baseUrl: string, userId: string): string {
  const cleanBase = baseUrl.replace(/\/$/, "");
  const token = signFridayUnsubscribeToken(userId);
  return `${cleanBase}/api/app/unsubscribe/friday?uid=${encodeURIComponent(userId)}&token=${token}`;
}

export function buildFridayReminderEmail(params: {
  name?: string | null;
  baseUrl: string;
  surah: number;
  ayah: number;
  surahName: string;
  arabic: string;
  translation: string;
  unsubscribeUrl: string;
}): { subject: string; html: string } {
  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const firstName = params.name ? params.name.trim().split(/\s+/)[0] : "";
  const greeting = firstName ? `Assalamu alaikum ${escapeHtml(firstName)},` : "Assalamu alaikum,";

  const kahfReadUrl = `${cleanBase}/quran/18`;
  const kahfMushafUrl = `${cleanBase}/mushaf/293`;
  const kahfListenUrl = `${cleanBase}/listen?surah=18`;
  const todayUrl = `${cleanBase}/today`;
  const studioUrl = `${cleanBase}/#/editor?surah=${params.surah}&from=${params.ayah}&to=${params.ayah}`;
  const settingsUrl = `${cleanBase}/#/settings`;

  const subject = "It is Friday, the best day of the week — Surah Al-Kahf & Your Weekly Ayah";

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f7f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0c8a66;padding:20px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Aayah Studio · Friday Reminder</div>
              <h1 style="margin:6px 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">It is Friday, the best day of the week</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">${greeting}</p>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#374151;">
                Here is your gentle Friday reminder to recite <strong>Surah Al-Kahf</strong>, send salawat upon the Prophet (peace and blessings be upon him), and take a quiet moment with the Quran.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                <tr>
                  <td style="padding-right:8px;padding-bottom:8px;">
                    <a href="${escapeHtml(kahfReadUrl)}" style="display:inline-block;background-color:#0c8a66;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 16px;border-radius:8px;">Read Surah Al-Kahf</a>
                  </td>
                  <td style="padding-right:8px;padding-bottom:8px;">
                    <a href="${escapeHtml(kahfMushafUrl)}" style="display:inline-block;background-color:#eef6f2;color:#065f46;text-decoration:none;font-size:14px;font-weight:600;padding:10px 14px;border-radius:8px;border:1px solid #cce7da;">Mushaf p. 293</a>
                  </td>
                  <td style="padding-bottom:8px;">
                    <a href="${escapeHtml(kahfListenUrl)}" style="display:inline-block;background-color:#eef6f2;color:#065f46;text-decoration:none;font-size:14px;font-weight:600;padding:10px 14px;border-radius:8px;border:1px solid #cce7da;">Listen</a>
                  </td>
                </tr>
              </table>

              ${
                params.arabic || params.translation
                  ? `<div style="margin:0 0 22px;padding:18px;background-color:#f8faf9;border:1px solid #e2ebe6;border-radius:10px;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0c8a66;margin-bottom:10px;">Featured Ayah · ${escapeHtml(params.surahName)} ${params.surah}:${params.ayah}</div>
                ${
                  params.arabic
                    ? `<p dir="rtl" lang="ar" style="margin:0 0 12px;font-size:22px;line-height:1.9;text-align:right;color:#111827;">${escapeHtml(params.arabic)}</p>`
                    : ""
                }
                ${
                  params.translation
                    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">“${escapeHtml(params.translation)}”</p>`
                    : ""
                }
                <div style="font-size:13px;">
                  <a href="${escapeHtml(todayUrl)}" style="color:#0c8a66;font-weight:600;text-decoration:none;">Open Today's Check-in →</a>
                  &nbsp;&nbsp;·&nbsp;&nbsp;
                  <a href="${escapeHtml(studioUrl)}" style="color:#0c8a66;font-weight:600;text-decoration:none;">Create Caption Reel</a>
                </div>
              </div>`
                  : `<p style="margin:0 0 20px;"><a href="${escapeHtml(todayUrl)}" style="color:#0c8a66;font-weight:600;text-decoration:none;">Open Today's Routine →</a></p>`
              }

              <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;" />
              <div style="text-align:center;margin:0 0 12px 0;">
                ${renderEmailSocialLinksHtml(cleanBase, "light")}
              </div>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280;text-align:center;">
                You received this because you opted in to Friday reminders on Aayah Studio.
                <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#374151;text-decoration:underline;">Unsubscribe in one click</a>
                or manage preferences in <a href="${escapeHtml(settingsUrl)}" style="color:#374151;text-decoration:underline;">Account Settings</a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
