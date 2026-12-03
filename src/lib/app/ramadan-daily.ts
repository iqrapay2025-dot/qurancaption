import "server-only";

import crypto from "node:crypto";
import type { AdhkarItem } from "@/lib/adhkar/types";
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

/**
 * Target encoding: "u:<userId>" or "s:<normalizedEmail>"
 */
export function signRamadanUnsubscribeToken(target: string): string {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(`ramadan-daily-unsub:${target}`)
    .digest("hex");
}

export function verifyRamadanUnsubscribeToken(target: string, token: string): boolean {
  if (!target || !token || typeof target !== "string" || typeof token !== "string") {
    return false;
  }
  const expected = signRamadanUnsubscribeToken(target);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildRamadanUnsubscribeUrl(baseUrl: string, target: string): string {
  const cleanBase = baseUrl.replace(/\/$/, "");
  const token = signRamadanUnsubscribeToken(target);
  return `${cleanBase}/api/ramadan/unsubscribe?target=${encodeURIComponent(target)}&token=${token}`;
}

export function buildRamadanDailyEmail(params: {
  name?: string | null;
  baseUrl: string;
  dayOfRamadan: number;
  dua: AdhkarItem;
  unsubscribeUrl: string;
}): { subject: string; html: string } {
  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const firstName = params.name ? params.name.trim().split(/\s+/)[0] : "";
  const greeting = firstName ? `Assalamu alaikum ${escapeHtml(firstName)},` : "Assalamu alaikum,";

  const hubUrl = `${cleanBase}/ramadan`;
  const khatamUrl = `${cleanBase}/ramadan/khatam`;
  const adhkarUrl = `${cleanBase}/adhkar/ramadan`;

  const subject = `Ramadan Day ${params.dayOfRamadan} — Daily Du'a & Khatam Check-In`;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f7f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#178f4a;padding:20px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Aayah Studio · Ramadan Daily</div>
              <h1 style="margin:6px 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">Ramadan Day ${params.dayOfRamadan} of 30</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">${greeting}</p>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#374151;">
                Here is your gentle companion for <strong>Ramadan Day ${params.dayOfRamadan}</strong>. Open your Hub for local Suhoor &amp; Iftar times and today&apos;s Quran pages.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                <tr>
                  <td style="padding-right:8px;padding-bottom:8px;">
                    <a href="${escapeHtml(hubUrl)}" style="display:inline-block;background-color:#178f4a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 16px;border-radius:8px;">Open Ramadan Hub</a>
                  </td>
                  <td style="padding-bottom:8px;">
                    <a href="${escapeHtml(khatamUrl)}" style="display:inline-block;background-color:#eef6f2;color:#065f46;text-decoration:none;font-size:14px;font-weight:600;padding:10px 14px;border-radius:8px;border:1px solid #cce7da;">Today&apos;s Khatam Plan</a>
                  </td>
                </tr>
              </table>

              <div style="margin:0 0 22px;padding:18px;background-color:#f8faf9;border:1px solid #e2ebe6;border-radius:10px;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#178f4a;margin-bottom:10px;">Featured Du&apos;a · ${escapeHtml(params.dua.title)}</div>
                <p dir="rtl" lang="ar" style="margin:0 0 12px;font-size:22px;line-height:1.9;text-align:right;color:#111827;">${escapeHtml(params.dua.arabic)}</p>
                <p style="margin:0 0 8px;font-size:13px;font-style:italic;color:#4b5563;">${escapeHtml(params.dua.transliteration)}</p>
                <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#374151;">“${escapeHtml(params.dua.translation_en)}”</p>
                <div style="font-size:12px;color:#6b7280;">
                  Source: ${escapeHtml(params.dua.source.book)} (${escapeHtml(params.dua.source.hadith_reference)}) · <a href="${escapeHtml(adhkarUrl)}" style="color:#178f4a;font-weight:600;text-decoration:none;">More Ramadan Du&apos;as →</a>
                </div>
              </div>

              ${renderEmailSocialLinksHtml(cleanBase, "light")}

              <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:14px;">
                You opted in to daily Ramadan emails from Aayah Studio. Prayer, Suhoor, and Iftar times are intentionally left on the Hub so they match your exact city timezone.<br />
                <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#178f4a;">Unsubscribe from daily Ramadan emails</a>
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
