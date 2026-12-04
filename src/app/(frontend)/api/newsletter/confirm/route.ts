import "server-only";

import { getPayloadClient } from "@/lib/payload";
import {
  normalizeNewsletterEmail,
  verifyConfirmTokenHash,
} from "@/lib/app/blog-newsletter";
import { EMAIL_SCHEDULE_STATIC_TIME_LABEL } from "@/lib/app/schedule-time";

function htmlPage(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title} | Aayah Studio</title>
</head>
<body style="margin:0;padding:40px 16px;background:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <main style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:28px;">
    ${body}
  </main>
</body>
</html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const email = normalizeNewsletterEmail(q.get("email"));
  const token = (q.get("token") || "").trim();

  if (!email || !token) {
    return htmlPage(
      "Invalid Confirmation Link",
      `<h1 style="margin:0 0 12px;font-size:20px;">Invalid confirmation link</h1>
       <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">This confirmation link is incomplete or invalid. You can subscribe again from the <a href="/blog" style="color:#0c8a66;">Journal &amp; Guides</a> page.</p>`,
      400
    );
  }

  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "newsletter-subscribers" as any,
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });

    const doc = res.docs?.[0] as
      | {
          id?: string | number;
          status?: string;
          blogNewsletterEnabled?: boolean | null;
          fridayReminderEnabled?: boolean | null;
          confirmTokenHash?: string | null;
          confirmTokenExpires?: string | null;
        }
      | undefined;

    if (!doc?.id) {
      return htmlPage(
        "Subscription Not Found",
        `<h1 style="margin:0 0 12px;font-size:20px;">Confirmation link expired</h1>
         <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">Please submit your email again on the <a href="/blog" style="color:#0c8a66;">Journal &amp; Guides</a> page.</p>`,
        400
      );
    }

    const expiresMs = doc.confirmTokenExpires ? Date.parse(doc.confirmTokenExpires) : NaN;
    const isExpired = !Number.isFinite(expiresMs) || expiresMs < Date.now();
    if (!doc.confirmTokenHash || isExpired || !verifyConfirmTokenHash(token, doc.confirmTokenHash)) {
      return htmlPage(
        "Confirmation Link Expired",
        `<h1 style="margin:0 0 12px;font-size:20px;">Confirmation link invalid or expired</h1>
         <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">Please re-enter your email on the <a href="/blog" style="color:#0c8a66;">Journal &amp; Guides</a> page to receive a fresh link.</p>`,
        400
      );
    }

    if (doc.status === "active") {
      await payload.update({
        collection: "newsletter-subscribers" as any,
        id: doc.id,
        data: {
          confirmTokenHash: null,
          confirmTokenExpires: null,
        },
        overrideAccess: true,
      });
      return htmlPage(
        "Already Confirmed",
        `<h1 style="margin:0 0 12px;font-size:20px;">You&apos;re subscribed</h1>
         <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4b5563;">Your email is already confirmed for weekly Aayah Studio Journal guides every Monday at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL}.</p>
         <p style="margin:0;font-size:14px;">
           <a href="/blog" style="color:#0c8a66;font-weight:600;text-decoration:none;">Browse Journal &amp; Guides</a>
           &nbsp;&middot;&nbsp;
           <a href="/today" style="color:#374151;text-decoration:none;">Open Today&apos;s Routine</a>
         </p>`,
        200
      );
    }

    await payload.update({
      collection: "newsletter-subscribers" as any,
      id: doc.id,
      data: {
        status: "active",
        confirmedAt: new Date().toISOString(),
        confirmTokenHash: null,
        confirmTokenExpires: null,
      },
      overrideAccess: true,
    });

    const blogActive = doc.blogNewsletterEnabled !== false;
    const fridayActive = Boolean(doc.fridayReminderEnabled);

    try {
      const matchingUsers = await payload.find({
        collection: "users",
        where: { email: { equals: email } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      });
      const matchingUser = matchingUsers.docs?.[0];
      if (matchingUser?.id !== undefined) {
        await payload.update({
          collection: "users",
          id: matchingUser.id,
          data: {
            blogNewsletterEnabled: blogActive,
            fridayReminderEnabled: fridayActive,
          } as any,
          overrideAccess: true,
        });
      }
    } catch (syncErr) {
      console.warn(
        "[newsletter/confirm] user preference sync failed:",
        syncErr instanceof Error ? syncErr.message : syncErr
      );
    }

    const confirmedLabel =
      blogActive && fridayActive
        ? `the Aayah Studio Weekly Journal (Mondays) and Friday Surah Al-Kahf Reminders (Fridays) at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL}`
        : fridayActive
          ? `weekly Friday Surah Al-Kahf Reminders at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL}`
          : `newly published guides from the Aayah Studio Journal, sent Mondays at ${EMAIL_SCHEDULE_STATIC_TIME_LABEL}`;

    return htmlPage(
      "Subscription Confirmed",
      `<h1 style="margin:0 0 12px;font-size:20px;">Subscription confirmed</h1>
       <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4b5563;">Assalamu alaikum! You are now subscribed to ${confirmedLabel}.</p>
       <p style="margin:0;font-size:14px;">
         <a href="/blog" style="color:#0c8a66;font-weight:600;text-decoration:none;">Browse Journal &amp; Guides</a>
         &nbsp;&middot;&nbsp;
         <a href="/today" style="color:#374151;text-decoration:none;">Open Today&apos;s Routine</a>
       </p>`,
      200
    );
  } catch (e) {
    console.error("[newsletter/confirm] failed:", e instanceof Error ? e.message : e);
    return htmlPage(
      "Confirmation Error",
      `<h1 style="margin:0 0 12px;font-size:20px;">Something went wrong</h1>
       <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">We could not confirm your subscription right now. Please try again in a moment.</p>`,
      500
    );
  }
}
