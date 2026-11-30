import "server-only";

import { getPayloadClient } from "@/lib/payload";
import {
  normalizeNewsletterEmail,
  verifyNewsletterUnsubscribeToken,
} from "@/lib/app/blog-newsletter";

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

async function handleUnsubscribe(req: Request) {
  const q = new URL(req.url).searchParams;
  const email = normalizeNewsletterEmail(q.get("email"));
  const token = (q.get("token") || "").trim();
  const listParam = (q.get("list") || "").trim().toLowerCase();
  const list: "journal" | "friday" | "all" =
    listParam === "friday" ? "friday" : listParam === "all" ? "all" : "journal";

  if (!verifyNewsletterUnsubscribeToken(email, token)) {
    return htmlPage(
      "Invalid Unsubscribe Link",
      `<h1 style="margin:0 0 12px;font-size:20px;">Invalid unsubscribe link</h1>
       <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">This unsubscribe link is missing or invalid. You can manage email preferences anytime inside <a href="/#/settings" style="color:#0c8a66;">Account Settings</a>.</p>`,
      400
    );
  }

  try {
    const payload = await getPayloadClient();
    const nowIso = new Date().toISOString();

    const subRes = await payload.find({
      collection: "newsletter-subscribers" as any,
      where: { email: { equals: email } },
      limit: 10,
      depth: 0,
      overrideAccess: true,
    });
    for (const sub of subRes.docs ?? []) {
      const rec = sub as {
        id: string | number;
        blogNewsletterEnabled?: boolean | null;
        fridayReminderEnabled?: boolean | null;
      };
      const subPatch: Record<string, unknown> = {};
      if (list === "all") {
        subPatch.status = "unsubscribed";
        subPatch.unsubscribedAt = nowIso;
        subPatch.blogNewsletterEnabled = false;
        subPatch.fridayReminderEnabled = false;
      } else if (list === "friday") {
        subPatch.fridayReminderEnabled = false;
        if (rec.blogNewsletterEnabled === false) {
          subPatch.status = "unsubscribed";
          subPatch.unsubscribedAt = nowIso;
        }
      } else {
        subPatch.blogNewsletterEnabled = false;
        if (!rec.fridayReminderEnabled) {
          subPatch.status = "unsubscribed";
          subPatch.unsubscribedAt = nowIso;
        }
      }
      await payload.update({
        collection: "newsletter-subscribers" as any,
        id: rec.id,
        data: subPatch,
        overrideAccess: true,
      });
    }

    const userRes = await payload.find({
      collection: "users",
      where: { email: { equals: email } },
      limit: 10,
      depth: 0,
      overrideAccess: true,
    });
    const userPatch =
      list === "all"
        ? { blogNewsletterEnabled: false, fridayReminderEnabled: false }
        : list === "friday"
          ? { fridayReminderEnabled: false }
          : { blogNewsletterEnabled: false };
    for (const u of userRes.docs ?? []) {
      await payload.update({
        collection: "users",
        id: (u as any).id,
        data: userPatch as any,
        overrideAccess: true,
      });
    }
  } catch (e) {
    console.error("[newsletter/unsubscribe] update failed:", e instanceof Error ? e.message : e);
    return htmlPage(
      "Could Not Unsubscribe",
      `<h1 style="margin:0 0 12px;font-size:20px;">Something went wrong</h1>
       <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">We could not update your preference right now. Please try again or turn off emails in <a href="/#/settings" style="color:#0c8a66;">Account Settings</a>.</p>`,
      500
    );
  }

  const label =
    list === "all"
      ? "weekly Journal &amp; Friday Surah Al-Kahf reminder emails"
      : list === "friday"
        ? "weekly Friday Surah Al-Kahf reminder emails"
        : "weekly Journal &amp; Guides emails";

  return htmlPage(
    "Unsubscribed",
    `<h1 style="margin:0 0 12px;font-size:20px;">Unsubscribed</h1>
     <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4b5563;">You will no longer receive ${label} from Aayah Studio.</p>
     <p style="margin:0;font-size:14px;">
       <a href="/blog" style="color:#0c8a66;font-weight:600;text-decoration:none;">Browse Journal &amp; Guides</a>
       &nbsp;&middot;&nbsp;
       <a href="/#/settings" style="color:#374151;text-decoration:none;">Account Settings</a>
     </p>`,
    200
  );
}

export const GET = handleUnsubscribe;
export const POST = handleUnsubscribe;
