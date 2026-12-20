import "server-only";

import crypto from "node:crypto";
import { getPayloadClient } from "@/lib/payload";
import { sendMail } from "@/lib/app/mail";
import { sendPushToUser } from "@/lib/app/web-push";
import { claimEvent, releaseEvent, siteUrl } from "@/lib/app/billing";
import {
  buildFridayReminderEmail,
  buildFridayUnsubscribeUrl,
} from "@/lib/app/friday-reminder";
import {
  buildNewsletterUnsubscribeUrl,
  normalizeNewsletterEmail,
} from "@/lib/app/blog-newsletter";
import { pickDailyKey, parseDailyKey } from "@/lib/daily-ayah";
import { getVerses } from "@/lib/quran/server";
import { SURAH_NAMES_SIMPLE } from "@/lib/quran/reader";

export const maxDuration = 60;

async function loadFeaturedAyah(now: Date): Promise<{
  surah: number;
  ayah: number;
  surahName: string;
  arabic: string;
  translation: string;
}> {
  const parsed = parseDailyKey(pickDailyKey(now)) ?? { surah: 18, ayah: 10 };
  const surahName = SURAH_NAMES_SIMPLE[parsed.surah - 1] ?? `Surah ${parsed.surah}`;
  try {
    const res = await getVerses(parsed.surah, parsed.ayah, parsed.ayah, ["sahih_international"]);
    const verse = res.verses[0];
    if (verse) {
      return {
        surah: parsed.surah,
        ayah: parsed.ayah,
        surahName,
        arabic: verse.arabic || "",
        translation: verse.translations?.sahih_international || "",
      };
    }
  } catch (e) {
    console.warn("[cron/friday] could not load featured ayah:", e instanceof Error ? e.message : e);
  }
  return {
    surah: parsed.surah,
    ayah: parsed.ayah,
    surahName,
    arabic: "",
    translation: "",
  };
}

export async function GET(req: Request) {
  // Vercel Cron sends Authorization: Bearer <CRON_SECRET>.
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("Unauthorized", { status: 401 });
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
  const token = auth.slice("Bearer ".length);
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const nowDate = new Date();
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (!force && nowDate.getUTCDay() !== 5) {
    return Response.json({ ok: true, skipped: "not_friday" });
  }

  const payload = await getPayloadClient();
  const baseUrl = siteUrl();
  const todayKey = nowDate.toISOString().slice(0, 10);
  const deadline = Date.now() + 50_000;

  const featured = await loadFeaturedAyah(nowDate);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let page = 1;
  let hasNext = true;

  type FridayRecipient = {
    email: string;
    name: string | null;
    userId?: string | number;
    subscriberId?: string | number;
  };

  const recipientsByEmail = new Map<string, FridayRecipient>();

  while (hasNext && Date.now() < deadline) {
    const users = await payload.find({
      collection: "users",
      where: {
        fridayReminderEnabled: { equals: true },
        emailVerified: { equals: true },
      },
      limit: 100,
      page,
      depth: 0,
      overrideAccess: true,
    });
    hasNext = Boolean(users.hasNextPage);
    page++;

    for (const u of users.docs) {
      const email = normalizeNewsletterEmail(u.email);
      if (!email) continue;
      recipientsByEmail.set(email, {
        email,
        name: typeof u.name === "string" ? u.name : null,
        userId: u.id,
      });
    }
  }

  let subPage = 1;
  let subHasNext = true;
  while (subHasNext && Date.now() < deadline) {
    const subs = await payload.find({
      collection: "newsletter-subscribers" as any,
      where: {
        and: [
          { status: { equals: "active" } },
          { fridayReminderEnabled: { equals: true } },
        ],
      },
      limit: 100,
      page: subPage,
      depth: 0,
      overrideAccess: true,
    });
    subHasNext = Boolean(subs.hasNextPage);
    subPage++;

    for (const s of subs.docs ?? []) {
      const rec = s as { id?: string | number; email?: string | null };
      const email = normalizeNewsletterEmail(rec.email);
      if (!email) continue;
      const existing = recipientsByEmail.get(email);
      if (existing) {
        existing.subscriberId = rec.id;
      } else {
        recipientsByEmail.set(email, {
          email,
          name: null,
          subscriberId: rec.id,
        });
      }
    }
  }

  for (const r of recipientsByEmail.values()) {
    if (Date.now() >= deadline) break;

    const eventKey =
      r.userId !== undefined
        ? `friday:${r.userId}:${todayKey}`
        : `friday-sub:${r.email}:${todayKey}`;
    if (!(await claimEvent(eventKey, "email:friday-reminder"))) {
      skipped++;
      continue;
    }

    const unsubscribeUrl =
      r.userId !== undefined
        ? buildFridayUnsubscribeUrl(baseUrl, String(r.userId))
        : buildNewsletterUnsubscribeUrl(baseUrl, r.email, "friday");

    const { subject, html } = buildFridayReminderEmail({
      name: r.name,
      baseUrl,
      surah: featured.surah,
      ayah: featured.ayah,
      surahName: featured.surahName,
      arabic: featured.arabic,
      translation: featured.translation,
      unsubscribeUrl,
    });

    try {
      const ok = await sendMail(r.email, subject, html);
      if (!ok) {
        failed++;
        console.error("[cron/friday] sendMail returned false for", r.email);
        await releaseEvent(eventKey);
        continue;
      }
      sent++;
      const nowIso = new Date().toISOString();
      if (r.userId !== undefined) {
        try {
          await sendPushToUser(r.userId, {
            title: "Aayah Studio",
            body: "Today's Friday reminder has been sent to your email.",
            url: `/quran/${featured.surah}#ayah-${featured.ayah}`,
            tag: `friday-mail-${todayKey}`,
          });
        } catch {}
        try {
          await payload.update({
            collection: "users",
            id: r.userId,
            data: { lastFridayReminderSentAt: nowIso } as any,
            overrideAccess: true,
          });
        } catch {}
      }
      if (r.subscriberId !== undefined) {
        try {
          await payload.update({
            collection: "newsletter-subscribers" as any,
            id: r.subscriberId,
            data: { lastFridayReminderSentAt: nowIso } as any,
            overrideAccess: true,
          });
        } catch {}
      }
    } catch (e) {
      failed++;
      console.error("[cron/friday] send threw for", r.email, e instanceof Error ? e.message : e);
      await releaseEvent(eventKey);
    }
  }

  if (!process.env.BREVO_API_KEY && !process.env.RESEND_API_KEY) {
    console.error("[cron/friday] no email provider configured (BREVO_API_KEY or RESEND_API_KEY)");
  }

  return Response.json({ ok: true, date: todayKey, sent, skipped, failed });
}
