import "server-only";

import { getPayloadClient } from "@/lib/payload";
import { verifyFridayUnsubscribeToken } from "@/lib/app/friday-reminder";
import { normalizeNewsletterEmail } from "@/lib/app/blog-newsletter";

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
  const uid = (q.get("uid") || "").trim();
  const token = (q.get("token") || "").trim();

  if (!verifyFridayUnsubscribeToken(uid, token)) {
    return htmlPage(
      "Invalid Unsubscribe Link",
      `<h1 style="margin:0 0 12px;font-size:20px;">Invalid unsubscribe link</h1>
       <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">This unsubscribe link is missing or expired. You can turn off Friday reminders anytime inside your <a href="/#/settings" style="color:#0c8a66;">Account Settings</a>.</p>`,
      400
    );
  }

  try {
    const payload = await getPayloadClient();
    const updatedUser = await payload.update({
      collection: "users",
      id: uid,
      data: { fridayReminderEnabled: false } as any,
      overrideAccess: true,
    });
    const email = normalizeNewsletterEmail((updatedUser as { email?: unknown })?.email);
    if (email) {
      const subs = await payload.find({
        collection: "newsletter-subscribers" as any,
        where: { email: { equals: email } },
        limit: 10,
        depth: 0,
        overrideAccess: true,
      });
      for (const sub of subs.docs ?? []) {
        await payload.update({
          collection: "newsletter-subscribers" as any,
          id: (sub as { id: string | number }).id,
          data: { fridayReminderEnabled: false } as any,
          overrideAccess: true,
        });
      }
    }
  } catch (e) {
    console.error("[unsubscribe/friday] update failed:", e instanceof Error ? e.message : e);
    return htmlPage(
      "Could Not Unsubscribe",
      `<h1 style="margin:0 0 12px;font-size:20px;">Something went wrong</h1>
       <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4b5563;">We could not update your preference right now. Please try again or turn off Friday reminders in <a href="/#/settings" style="color:#0c8a66;">Account Settings</a>.</p>`,
      500
    );
  }

  return htmlPage(
    "Unsubscribed",
    `<h1 style="margin:0 0 12px;font-size:20px;">Friday reminders turned off</h1>
     <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4b5563;">You will no longer receive weekly Friday Surah Al-Kahf reminder emails from Aayah Studio.</p>
     <p style="margin:0;font-size:14px;">
       <a href="/today" style="color:#0c8a66;font-weight:600;text-decoration:none;">Open Today's Routine</a>
       &nbsp;·&nbsp;
       <a href="/#/settings" style="color:#374151;text-decoration:none;">Account Settings</a>
     </p>`,
    200
  );
}

export const GET = handleUnsubscribe;
export const POST = handleUnsubscribe;
