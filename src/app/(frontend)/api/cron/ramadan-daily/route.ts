import "server-only";

import crypto from "node:crypto";
import { getAdhkarByCategory } from "@/lib/adhkar/data";
import { normalizeNewsletterEmail } from "@/lib/app/blog-newsletter";
import { claimEvent, releaseEvent, siteUrl } from "@/lib/app/billing";
import { sendMail } from "@/lib/app/mail";
import { sendPushToUser } from "@/lib/app/web-push";
import {
  buildRamadanDailyEmail,
  buildRamadanUnsubscribeUrl,
} from "@/lib/app/ramadan-daily";
import { getPayloadClient } from "@/lib/payload";
import { getRamadanState } from "@/lib/ramadan/dates";

export const maxDuration = 60;

export async function GET(req: Request) {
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

  // Check standard Ramadan progress (or +1 day moonsighting buffer when active)
  const standardState = getRamadanState(nowDate, 0);
  const plusBufferState = getRamadanState(nowDate, 1);
  const inRamadan = standardState.phase === "during" || plusBufferState.phase === "during";

  if (!force && !inRamadan) {
    return Response.json({ ok: true, skipped: "not_ramadan" });
  }

  const dayOfRamadan =
    standardState.phase === "during" && standardState.dayOfRamadan
      ? standardState.dayOfRamadan
      : plusBufferState.phase === "during" && plusBufferState.dayOfRamadan
        ? plusBufferState.dayOfRamadan
        : 1;

  const ramadanDuas = getAdhkarByCategory("ramadan");
  const featuredDua = ramadanDuas[(dayOfRamadan - 1) % ramadanDuas.length] ?? ramadanDuas[0];

  const payload = await getPayloadClient();
  const baseUrl = siteUrl();
  const todayKey = nowDate.toISOString().slice(0, 10);
  const deadline = Date.now() + 50_000;

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  type Recipient = {
    email: string;
    name: string | null;
    userId?: string | number;
    subscriberId?: string | number;
  };
  const recipientsByEmail = new Map<string, Recipient>();

  let page = 1;
  let hasNext = true;
  while (hasNext && Date.now() < deadline) {
    const users = await payload.find({
      collection: "users",
      where: {
        ramadanDailyEnabled: { equals: true },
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
          { ramadanDailyEnabled: { equals: true } },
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
        ? `ramadan:${r.userId}:${todayKey}`
        : `ramadan-sub:${r.email}:${todayKey}`;

    if (!(await claimEvent(eventKey, "email:ramadan-daily"))) {
      skipped++;
      continue;
    }

    const unsubTarget = r.userId !== undefined ? `u:${r.userId}` : `s:${r.email}`;
    const unsubscribeUrl = buildRamadanUnsubscribeUrl(baseUrl, unsubTarget);
    const { subject, html } = buildRamadanDailyEmail({
      name: r.name,
      baseUrl,
      dayOfRamadan,
      dua: featuredDua,
      unsubscribeUrl,
    });

    try {
      const ok = await sendMail(r.email, subject, html);
      if (!ok) {
        failed++;
        await releaseEvent(eventKey);
        continue;
      }
      sent++;
      const nowIso = new Date().toISOString();
      if (r.userId !== undefined) {
        try {
          await sendPushToUser(r.userId, {
            title: "Aayah Studio",
            body: "Today's Ramadan reminder has been sent to your email.",
            url: "/ramadan",
            tag: `ramadan-mail-${todayKey}`,
          });
        } catch {}
        try {
          await payload.update({
            collection: "users",
            id: r.userId,
            data: { lastRamadanDailySentAt: nowIso } as any,
            overrideAccess: true,
          });
        } catch {}
      }
      if (r.subscriberId !== undefined) {
        try {
          await payload.update({
            collection: "newsletter-subscribers" as any,
            id: r.subscriberId,
            data: { lastRamadanDailySentAt: nowIso } as any,
            overrideAccess: true,
          });
        } catch {}
      }
    } catch {
      failed++;
      await releaseEvent(eventKey);
    }
  }

  return Response.json({
    ok: true,
    date: todayKey,
    dayOfRamadan,
    sent,
    skipped,
    failed,
  });
}
