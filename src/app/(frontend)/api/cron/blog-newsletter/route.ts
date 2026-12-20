import "server-only";

import crypto from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { getPayloadClient } from "@/lib/payload";
import { sendMail } from "@/lib/app/mail";
import { sendPushToUser } from "@/lib/app/web-push";
import { claimEvent, releaseEvent, siteUrl } from "@/lib/app/billing";
import { isPostLive } from "@/lib/blog/utils";
import {
  buildNewsletterUnsubscribeUrl,
  buildWeeklyBlogDigestEmail,
  dedupeNewsletterRecipients,
  type WeeklyDigestPostItem,
} from "@/lib/app/blog-newsletter";

export const maxDuration = 60;

async function collectAllDocs<T = any>(
  fetcher: (page: number) => Promise<{ docs?: T[]; hasNextPage?: boolean }>,
  deadline: number
): Promise<{ docs: T[]; timedOut: boolean }> {
  const all: T[] = [];
  let page = 1;
  let hasNext = true;
  while (hasNext && Date.now() < deadline) {
    const res = await fetcher(page);
    if (res.docs?.length) all.push(...res.docs);
    hasNext = Boolean(res.hasNextPage);
    page++;
  }
  return { docs: all, timedOut: hasNext };
}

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
  // Monday is UTC day 1
  if (!force && nowDate.getUTCDay() !== 1) {
    return Response.json({ ok: true, skipped: "not_monday" });
  }

  const payload = await getPayloadClient();
  const baseUrl = siteUrl();
  const todayKey = nowDate.toISOString().slice(0, 10);
  const deadline = Date.now() + 50_000;

  const nowIso = nowDate.toISOString();
  const postsRes = await payload.find({
    collection: "posts" as any,
    where: {
      and: [
        { status: { equals: "published" } },
        { newsletterSentAt: { exists: false } },
        {
          or: [
            { publishedAt: { less_than_equal: nowIso } },
            { publishedAt: { exists: false } },
          ],
        },
      ],
    },
    sort: "-publishedAt",
    limit: 10,
    depth: 1,
    overrideAccess: true,
  });

  const pendingPosts = (postsRes.docs ?? []).filter(
    (p: any) => !p?.newsletterSentAt && isPostLive(p?.publishedAt, nowDate)
  );
  if (pendingPosts.length === 0) {
    return Response.json({ ok: true, skipped: "no_new_posts" });
  }

  try {
    revalidateTag("posts:list", { expire: 0 });
    revalidatePath("/blog");
    for (const p of pendingPosts) {
      if (p?.slug) {
        revalidateTag(`posts:slug:${p.slug}`, { expire: 0 });
        revalidatePath(`/blog/${p.slug}`);
      }
    }
  } catch {
    // Ignore outside Next.js request/cache context
  }

  const digestPosts: WeeklyDigestPostItem[] = pendingPosts.map((p: any) => ({
    title: String(p.title ?? ""),
    slug: String(p.slug ?? ""),
    excerpt: String(p.excerpt ?? ""),
    category: typeof p.category === "string" ? p.category : null,
    readingTimeMinutes: typeof p.readingTimeMinutes === "number" ? p.readingTimeMinutes : null,
    coverImageUrl:
      p.coverImage && typeof p.coverImage === "object" && typeof p.coverImage.url === "string"
        ? p.coverImage.url
        : null,
  }));

  const [guestsRes, usersRes] = await Promise.all([
    collectAllDocs(
      (page) =>
        payload.find({
          collection: "newsletter-subscribers" as any,
          where: {
            and: [
              { status: { equals: "active" } },
              { blogNewsletterEnabled: { not_equals: false } },
            ],
          },
          limit: 100,
          page,
          depth: 0,
          overrideAccess: true,
        }),
      deadline
    ),
    collectAllDocs(
      (page) =>
        payload.find({
          collection: "users",
          where: {
            and: [
              { blogNewsletterEnabled: { equals: true } },
              { emailVerified: { equals: true } },
            ],
          },
          limit: 100,
          page,
          depth: 0,
          overrideAccess: true,
        }),
      deadline
    ),
  ]);

  let timedOut = guestsRes.timedOut || usersRes.timedOut;
  const recipients = dedupeNewsletterRecipients(guestsRes.docs, usersRes.docs);
  if (recipients.length === 0) {
    return Response.json({
      ok: true,
      skipped: timedOut ? "deadline_exceeded" : "no_subscribers",
      postsFound: pendingPosts.length,
    });
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const settingsUrl = `${baseUrl.replace(/\/$/, "")}/#/settings`;

  for (const r of recipients) {
    if (Date.now() >= deadline) {
      timedOut = true;
      break;
    }

    const eventKey = `blog-newsletter:${todayKey}:${r.email}`;
    if (!(await claimEvent(eventKey, "email:blog-newsletter"))) {
      skipped++;
      continue;
    }

    const unsubscribeUrl = buildNewsletterUnsubscribeUrl(baseUrl, r.email);
    const { subject, html } = buildWeeklyBlogDigestEmail({
      baseUrl,
      posts: digestPosts,
      unsubscribeUrl,
      settingsUrl,
    });

    try {
      const ok = await sendMail(r.email, subject, html);
      if (!ok) {
        failed++;
        console.error("[cron/blog-newsletter] sendMail returned false for", r.email);
        await releaseEvent(eventKey);
        continue;
      }
      sent++;
      const nowIso = new Date().toISOString();
      if (r.subscriberId !== undefined) {
        try {
          await payload.update({
            collection: "newsletter-subscribers" as any,
            id: r.subscriberId,
            data: { lastNewsletterSentAt: nowIso },
            overrideAccess: true,
          });
        } catch {}
      }
      if (r.userId !== undefined) {
        try {
          await sendPushToUser(r.userId, {
            title: "Aayah Studio",
            body: "Today's weekly newsletter has been sent to your email.",
            url: "/blog",
            tag: `blog-mail-${todayKey}`,
          });
        } catch {}
        try {
          await payload.update({
            collection: "users",
            id: r.userId,
            data: { lastBlogNewsletterSentAt: nowIso } as any,
            overrideAccess: true,
          });
        } catch {}
      }
    } catch (e) {
      failed++;
      console.error(
        "[cron/blog-newsletter] send threw for",
        r.email,
        e instanceof Error ? e.message : e
      );
      await releaseEvent(eventKey);
    }
  }

  if (!timedOut && failed === 0 && (sent > 0 || skipped > 0)) {
    const stampedAt = new Date().toISOString();
    for (const p of pendingPosts) {
      try {
        await payload.update({
          collection: "posts" as any,
          id: p.id,
          data: { newsletterSentAt: stampedAt },
          overrideAccess: true,
        });
      } catch (e) {
        console.error(
          "[cron/blog-newsletter] failed to stamp newsletterSentAt for post",
          p.id,
          e instanceof Error ? e.message : e
        );
      }
    }
  }

  if (!process.env.BREVO_API_KEY && !process.env.RESEND_API_KEY) {
    console.error("[cron/blog-newsletter] no email provider configured (BREVO_API_KEY or RESEND_API_KEY)");
  }

  return Response.json({
    ok: true,
    date: todayKey,
    posts: pendingPosts.length,
    sent,
    skipped,
    failed,
    ...(timedOut ? { timedOut: true } : {}),
  });
}
