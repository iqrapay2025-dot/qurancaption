import "server-only";

import crypto from "node:crypto";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { getCategoryLabel } from "@/lib/blog/utils";
import { renderEmailSocialLinksHtml } from "./email-templates";
import { EMAIL_SCHEDULE_STATIC_TIME_LABEL } from "./schedule-time";

export const CONFIRM_EXPIRY_HOURS = 48;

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

export function normalizeNewsletterEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function hashConfirmToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createConfirmToken(): {
  rawToken: string;
  tokenHash: string;
  expiresAtIso: string;
} {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashConfirmToken(rawToken);
  const expiresAtIso = new Date(
    Date.now() + CONFIRM_EXPIRY_HOURS * 60 * 60 * 1000
  ).toISOString();
  return { rawToken, tokenHash, expiresAtIso };
}

export function verifyConfirmTokenHash(
  rawToken: string,
  expectedHash?: string | null
): boolean {
  if (!rawToken || !expectedHash || typeof rawToken !== "string" || typeof expectedHash !== "string") {
    return false;
  }
  const actual = Buffer.from(hashConfirmToken(rawToken));
  const expected = Buffer.from(expectedHash);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function signNewsletterUnsubscribeToken(email: string): string {
  const normalized = normalizeNewsletterEmail(email);
  return crypto
    .createHmac("sha256", signingSecret())
    .update(`blog-newsletter-unsub:${normalized}`)
    .digest("hex");
}

export function verifyNewsletterUnsubscribeToken(email: string, token: string): boolean {
  const normalized = normalizeNewsletterEmail(email);
  if (!normalized || !token || typeof token !== "string") {
    return false;
  }
  const expected = signNewsletterUnsubscribeToken(normalized);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildNewsletterConfirmUrl(
  baseUrl: string,
  email: string,
  rawToken: string
): string {
  const cleanBase = baseUrl.replace(/\/$/, "");
  return `${cleanBase}/api/newsletter/confirm?email=${encodeURIComponent(
    normalizeNewsletterEmail(email)
  )}&token=${encodeURIComponent(rawToken)}`;
}

export function buildNewsletterUnsubscribeUrl(
  baseUrl: string,
  email: string,
  list?: "all" | "journal" | "friday"
): string {
  const cleanBase = baseUrl.replace(/\/$/, "");
  const normalized = normalizeNewsletterEmail(email);
  const token = signNewsletterUnsubscribeToken(normalized);
  const listParam = list ? `&list=${encodeURIComponent(list)}` : "";
  return `${cleanBase}/api/newsletter/unsubscribe?email=${encodeURIComponent(
    normalized
  )}&token=${token}${listParam}`;
}

export type NewsletterRecipient = {
  email: string;
  subscriberId?: string | number;
  userId?: string | number;
};

export function dedupeNewsletterRecipients(
  guests: Array<{ id?: string | number; email?: string | null }>,
  users: Array<{ id?: string | number; email?: string | null }>
): NewsletterRecipient[] {
  const map = new Map<string, NewsletterRecipient>();

  for (const g of guests) {
    const email = normalizeNewsletterEmail(g?.email);
    if (!email) continue;
    const existing = map.get(email) ?? { email };
    if (g?.id !== undefined && g?.id !== null) {
      existing.subscriberId = g.id;
    }
    map.set(email, existing);
  }

  for (const u of users) {
    const email = normalizeNewsletterEmail(u?.email);
    if (!email) continue;
    const existing = map.get(email) ?? { email };
    if (u?.id !== undefined && u?.id !== null) {
      existing.userId = u.id;
    }
    map.set(email, existing);
  }

  return Array.from(map.values());
}

function formatSubscriptionSummary(opts: {
  blogNewsletter?: boolean;
  fridayReminder?: boolean;
}): { title: string; itemsHtml: string } {
  const blog = opts.blogNewsletter !== false;
  const friday = Boolean(opts.fridayReminder);
  const items: string[] = [];

  if (blog) {
    items.push(
      `<li style="margin: 0 0 8px 0;"><strong>Weekly Journal &amp; Guides</strong> — sent Mondays at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL} when new Quran guides are published.</li>`
    );
  }
  if (friday) {
    items.push(
      `<li style="margin: 0 0 8px 0;"><strong>Jumu&apos;ah Surah Al-Kahf Reminder</strong> — sent every Friday at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL} with Surah Al-Kahf links and an Ayah of the Day.</li>`
    );
  }

  const title =
    blog && friday
      ? `${BRAND_NAME} Weekly Journal & Friday Reminders`
      : friday
        ? `${BRAND_NAME} Friday Surah Al-Kahf Reminder`
        : `${BRAND_NAME} Weekly Journal & Guides`;

  return {
    title,
    itemsHtml: items.length
      ? `<ul style="margin: 0 0 20px 0; padding-left: 20px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">${items.join("")}</ul>`
      : "",
  };
}

export function buildNewsletterConfirmEmail(params: {
  baseUrl: string;
  confirmUrl: string;
  blogNewsletter?: boolean;
  fridayReminder?: boolean;
}): { subject: string; html: string } {
  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const logoUrl = `${cleanBase}/brand/ayah-badge-dark-96.png`;
  const safeConfirmUrl = escapeHtml(params.confirmUrl);
  const currentYear = new Date().getFullYear();
  const blog = params.blogNewsletter !== false;
  const friday = Boolean(params.fridayReminder);
  const summary = formatSubscriptionSummary({ blogNewsletter: blog, fridayReminder: friday });

  const subject =
    blog && friday
      ? `Confirm your ${BRAND_NAME} Weekly Journal & Friday Reminder emails`
      : friday
        ? `Confirm your ${BRAND_NAME} Friday Surah Al-Kahf Reminder`
        : `Confirm your ${BRAND_NAME} Journal subscription`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0c1329; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0; -webkit-font-smoothing: antialiased; word-break: break-word;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0c1329; width: 100%; min-height: 100%;">
    <tr>
      <td align="center" style="padding: 40px 16px 48px 16px;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background-color: #111a36; border: 1px solid #1e2d52; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4);">
          <tr>
            <td align="center" style="padding: 36px 32px 24px 32px; background-color: #0c142b; border-bottom: 1px solid #1a2747;">
              <a href="${escapeHtml(cleanBase)}" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="${escapeHtml(logoUrl)}" alt="${BRAND_NAME}" width="64" height="64" style="display: block; margin: 0 auto 14px auto; border-radius: 14px; border: 0;" />
              </a>
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: -0.02em;">${BRAND_NAME}</h1>
              <p style="margin: 6px 0 0 0; font-size: 13px; color: #10b981; font-weight: 500;">${BRAND_TAGLINE}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 36px 36px 28px 36px;">
              <h2 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 600; color: #ffffff; line-height: 1.4;">Assalamu Alaikum,</h2>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #cbd5e1;">
                Thank you for subscribing to <strong>${escapeHtml(summary.title)}</strong>:
              </p>
              ${summary.itemsHtml}
              <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 1.6; color: #cbd5e1;">
                Please confirm your email address below to activate your emails:
              </p>
              <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin: 28px auto; text-align: center;">
                <tr>
                  <td align="center" style="border-radius: 10px; background-color: #10b981;">
                    <a href="${safeConfirmUrl}" target="_blank" style="display: inline-block; background-color: #10b981; background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; padding: 15px 36px; border-radius: 10px; border: 1px solid #059669; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.4);">
                      Confirm Subscription
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 24px 0 8px 0; font-size: 13px; color: #94a3b8; line-height: 1.5;">
                Or copy and paste this confirmation link into your browser (expires in ${CONFIRM_EXPIRY_HOURS} hours):
              </p>
              <div style="background-color: #0c142b; border: 1px solid #1e2d52; border-radius: 8px; padding: 14px 16px; margin: 0 0 24px 0; word-break: break-all; font-family: ui-monospace, Menlo, Monaco, monospace; font-size: 12px; color: #38bdf8;">
                <a href="${safeConfirmUrl}" style="color: #38bdf8; text-decoration: underline;">${safeConfirmUrl}</a>
              </div>
              <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748b;">
                If you did not request this subscription, you can safely ignore this message.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 32px 32px 32px; background-color: #0c142b; border-top: 1px solid #1a2747; text-align: center;">
              <p style="margin: 0 0 12px 0; font-size: 13px; font-weight: 600; color: #cbd5e1;">${BRAND_NAME}</p>
              ${renderEmailSocialLinksHtml(cleanBase, "dark")}
              <p style="margin: 0; font-size: 11px; color: #475569;">
                &copy; ${currentYear} ${BRAND_NAME} &middot; Free for the Ummah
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

export function buildSubscriptionConfirmationEmail(params: {
  baseUrl: string;
  blogNewsletter: boolean;
  fridayReminder: boolean;
  unsubscribeUrl: string;
  settingsUrl: string;
}): { subject: string; html: string } {
  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const logoUrl = `${cleanBase}/brand/ayah-badge-dark-96.png`;
  const currentYear = new Date().getFullYear();

  const items: string[] = [];
  if (params.blogNewsletter) {
    items.push(
      `<li style="margin:0 0 8px 0;"><strong>Weekly Journal &amp; Guides</strong> — sent Mondays at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL} when new guides are published.</li>`
    );
  }
  if (params.fridayReminder) {
    items.push(
      `<li style="margin:0 0 8px 0;"><strong>Jumu&apos;ah Surah Al-Kahf Reminder</strong> — sent every Friday at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL} with Surah Al-Kahf links and an Ayah of the Day.</li>`
    );
  }

  const subject =
    params.blogNewsletter && params.fridayReminder
      ? `You're subscribed to ${BRAND_NAME} Weekly Journal & Friday Reminders`
      : params.fridayReminder
        ? `You're subscribed to ${BRAND_NAME} Friday Surah Al-Kahf Reminders`
        : `You're subscribed to ${BRAND_NAME} Weekly Journal & Guides`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0c1329; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0c1329; width: 100%;">
    <tr>
      <td align="center" style="padding: 40px 16px 48px 16px;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background-color: #111a36; border: 1px solid #1e2d52; border-radius: 16px; overflow: hidden;">
          <tr>
            <td align="center" style="padding: 32px; background-color: #0c142b; border-bottom: 1px solid #1a2747;">
              <img src="${escapeHtml(logoUrl)}" alt="${BRAND_NAME}" width="56" height="56" style="display: block; margin: 0 auto 12px auto; border-radius: 12px; border: 0;" />
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #ffffff;">${BRAND_NAME}</h1>
              <p style="margin: 6px 0 0 0; font-size: 13px; color: #10b981; font-weight: 500;">${BRAND_TAGLINE}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px;">
              <h2 style="margin: 0 0 14px 0; font-size: 20px; font-weight: 600; color: #ffffff;">Assalamu Alaikum,</h2>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #cbd5e1;">
                Your email subscription on <strong>${BRAND_NAME}</strong> is now active for:
              </p>
              <ul style="margin: 0 0 22px 0; padding-left: 20px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">
                ${items.join("")}
              </ul>
              <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
                <tr>
                  <td style="padding-right: 10px;">
                    <a href="${escapeHtml(`${cleanBase}/blog`)}" target="_blank" style="display: inline-block; background-color: #10b981; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 18px; border-radius: 8px;">Browse Journal</a>
                  </td>
                  <td>
                    <a href="${escapeHtml(`${cleanBase}/quran/18`)}" target="_blank" style="display: inline-block; background-color: #1e2d52; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 18px; border-radius: 8px;">Read Surah Al-Kahf</a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #94a3b8;">
                You can update your email preferences anytime in <a href="${escapeHtml(params.settingsUrl)}" style="color: #38bdf8; text-decoration: underline;">Account Settings</a> or <a href="${escapeHtml(params.unsubscribeUrl)}" style="color: #38bdf8; text-decoration: underline;">unsubscribe with one click</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 32px; background-color: #0c142b; border-top: 1px solid #1a2747; text-align: center;">
              ${renderEmailSocialLinksHtml(cleanBase, "dark")}
              <p style="margin: 0; font-size: 11px; color: #475569;">&copy; ${currentYear} ${BRAND_NAME}</p>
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

export type WeeklyDigestPostItem = {
  title: string;
  slug: string;
  excerpt: string;
  category?: string | null;
  readingTimeMinutes?: number | null;
  coverImageUrl?: string | null;
};

function resolveAbsoluteMediaUrl(baseUrl: string, rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) {
    return `${baseUrl.replace(/\/$/, "")}${trimmed}`;
  }
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

export function buildWeeklyBlogDigestEmail(params: {
  baseUrl: string;
  posts: WeeklyDigestPostItem[];
  unsubscribeUrl: string;
  settingsUrl: string;
}): { subject: string; html: string } {
  const cleanBase = params.baseUrl.replace(/\/$/, "");
  const primaryPost = params.posts[0];
  const subject =
    params.posts.length === 1 && primaryPost
      ? `New Guide: ${primaryPost.title}`
      : `This Week in ${BRAND_NAME} Journal (${params.posts.length} New Guides)`;

  const postCardsHtml = params.posts
    .map((post) => {
      const articleUrl = `${cleanBase}/blog/${encodeURIComponent(post.slug)}`;
      const categoryLabel = getCategoryLabel(post.category);
      const readingTime =
        typeof post.readingTimeMinutes === "number" && post.readingTimeMinutes > 0
          ? `${post.readingTimeMinutes} min read`
          : "Quick read";
      const coverUrl = resolveAbsoluteMediaUrl(cleanBase, post.coverImageUrl);

      return `<div style="margin: 0 0 22px 0; background-color: #f8faf9; border: 1px solid #e2ebe6; border-radius: 12px; overflow: hidden;">
        ${
          coverUrl
            ? `<a href="${escapeHtml(articleUrl)}" target="_blank" style="display: block; text-decoration: none;">
                <img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(post.title)}" width="512" style="display: block; width: 100%; max-height: 240px; object-fit: cover; border: 0;" />
              </a>`
            : ""
        }
        <div style="padding: 18px 20px;">
          <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #0c8a66; margin-bottom: 8px;">
            ${escapeHtml(categoryLabel)} &middot; ${escapeHtml(readingTime)}
          </div>
          <h2 style="margin: 0 0 8px 0; font-size: 18px; line-height: 1.35; font-weight: 700; color: #111827;">
            <a href="${escapeHtml(articleUrl)}" target="_blank" style="color: #111827; text-decoration: none;">${escapeHtml(post.title)}</a>
          </h2>
          <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #374151;">
            ${escapeHtml(post.excerpt)}
          </p>
          <a href="${escapeHtml(articleUrl)}" target="_blank" style="display: inline-block; background-color: #0c8a66; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 10px 18px; border-radius: 8px;">
            Read Full Guide &rarr;
          </a>
        </div>
      </div>`;
    })
    .join("");

  const blogIndexUrl = `${cleanBase}/blog`;
  const todayUrl = `${cleanBase}/today`;

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f7f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0c8a66;padding:20px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">${BRAND_NAME} &middot; Weekly Journal</div>
              <h1 style="margin:6px 0 0;font-size:21px;line-height:1.3;font-weight:700;color:#ffffff;">New Quran Guides &amp; Reflections</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#374151;">
                Assalamu alaikum — here is what is new this week in the <strong>${BRAND_NAME} Journal</strong> to support your Quran reading, memorization, and daily routine.
              </p>

              ${postCardsHtml}

              <div style="margin:0 0 6px;font-size:13px;text-align:center;">
                <a href="${escapeHtml(blogIndexUrl)}" style="color:#0c8a66;font-weight:600;text-decoration:none;">Browse All Guides &rarr;</a>
                &nbsp;&nbsp;&middot;&nbsp;&nbsp;
                <a href="${escapeHtml(todayUrl)}" style="color:#0c8a66;font-weight:600;text-decoration:none;">Open Today's Routine</a>
              </div>

              <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;" />
              <div style="text-align:center;margin:0 0 12px 0;">
                ${renderEmailSocialLinksHtml(cleanBase, "light")}
              </div>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280;text-align:center;">
                You received this weekly digest because you subscribed to the ${BRAND_NAME} Journal newsletter.
                <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#374151;text-decoration:underline;">Unsubscribe in one click</a>
                or update preferences in <a href="${escapeHtml(params.settingsUrl)}" style="color:#374151;text-decoration:underline;">Account Settings</a>.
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
