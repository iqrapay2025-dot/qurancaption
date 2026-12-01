import { getPayloadClient } from "@/lib/payload";
import { csrf, fail, ok, readJson, rateLimited, clientIp } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { currentUser } from "@/lib/app/session";
import { validEmail } from "@/lib/app/validate";
import { sendMail } from "@/lib/app/mail";
import { siteUrl } from "@/lib/site";
import {
  buildNewsletterConfirmEmail,
  buildNewsletterConfirmUrl,
  buildNewsletterUnsubscribeUrl,
  buildSubscriptionConfirmationEmail,
  createConfirmToken,
  normalizeNewsletterEmail,
} from "@/lib/app/blog-newsletter";

const ALLOWED_SOURCES = new Set(["blog-index", "blog-post", "tour-modal"]);

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;

  const b = (await readJson(req)) as Record<string, unknown> | null;
  const ip = clientIp(req);
  const rl = await rateLimit(`newsletter:subscribe:${ip}`, 10, 60 * 60 * 1000);
  if (!rl.ok) return rateLimited(rl.retryAfter);

  // Silent honeypot for bots
  if (typeof b?.website === "string" && b.website.trim()) {
    return ok({ status: "pending", message: "Check your inbox to confirm your subscription." });
  }

  const email = normalizeNewsletterEmail(b?.email);
  if (!validEmail(email)) {
    return fail("Enter a valid email address.");
  }

  const hasExplicitBlog = typeof b?.blogNewsletter === "boolean";
  const hasExplicitFriday = typeof b?.fridayReminder === "boolean";
  const blogNewsletter = hasExplicitBlog ? (b.blogNewsletter as boolean) : true;
  const fridayReminder = hasExplicitFriday ? (b.fridayReminder as boolean) : false;

  if (!blogNewsletter && !fridayReminder) {
    return fail("Select at least one subscription option (Weekly Journal or Friday Reminder).");
  }

  const rawSource = typeof b?.source === "string" ? b.source.trim() : "blog-index";
  const source = ALLOWED_SOURCES.has(rawSource) ? rawSource : "blog-index";

  try {
    const payload = await getPayloadClient();
    const authUser = await currentUser().catch(() => null);
    const authEmail = authUser ? normalizeNewsletterEmail(authUser.email) : "";
    const isVerifiedOwner = Boolean(
      authUser &&
        authEmail === email &&
        ((authUser as { emailVerified?: boolean | null; emailVerifiedAt?: string | null }).emailVerified ??
          Boolean((authUser as { emailVerifiedAt?: string | null }).emailVerifiedAt))
    );

    const existing = await payload.find({
      collection: "newsletter-subscribers" as any,
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });

    const doc = existing.docs?.[0] as
      | {
          id?: string | number;
          status?: string;
          blogNewsletterEnabled?: boolean | null;
          fridayReminderEnabled?: boolean | null;
        }
      | undefined;

    const alreadyActive = isVerifiedOwner;

    // Merge when omitted so subscribing from blog-index doesn't erase an existing Friday opt-in.
    const nextBlog = hasExplicitBlog
      ? blogNewsletter
      : doc?.blogNewsletterEnabled ?? true;
    const nextFriday = hasExplicitFriday
      ? fridayReminder
      : Boolean(doc?.fridayReminderEnabled);

    const baseUrl = siteUrl();

    if (alreadyActive) {
      const nowIso = new Date().toISOString();
      if (doc?.id !== undefined) {
        await payload.update({
          collection: "newsletter-subscribers" as any,
          id: doc.id,
          data: {
            status: "active",
            source,
            blogNewsletterEnabled: nextBlog,
            fridayReminderEnabled: nextFriday,
            confirmedAt: nowIso,
            confirmTokenHash: null,
            confirmTokenExpires: null,
          },
          overrideAccess: true,
        });
      } else {
        await payload.create({
          collection: "newsletter-subscribers" as any,
          data: {
            email,
            status: "active",
            source,
            blogNewsletterEnabled: nextBlog,
            fridayReminderEnabled: nextFriday,
            confirmedAt: nowIso,
          },
          overrideAccess: true,
        });
      }

      if (isVerifiedOwner && authUser) {
        const userPatch: Record<string, boolean> = {};
        if (hasExplicitBlog) userPatch.blogNewsletterEnabled = nextBlog;
        if (hasExplicitFriday) userPatch.fridayReminderEnabled = nextFriday;
        if (Object.keys(userPatch).length > 0) {
          await payload.update({
            collection: "users",
            id: String(authUser.id),
            data: userPatch as any,
            overrideAccess: true,
          });
        }
      }

      const { subject, html } = buildSubscriptionConfirmationEmail({
        baseUrl,
        blogNewsletter: nextBlog,
        fridayReminder: nextFriday,
        unsubscribeUrl: buildNewsletterUnsubscribeUrl(baseUrl, email, "all"),
        settingsUrl: `${baseUrl.replace(/\/$/, "")}/#/settings`,
      });
      const sent = await sendMail(email, subject, html);
      if (!sent) {
        return fail("Subscription saved, but we couldn't send your confirmation email right now.", 502);
      }

      return ok({
        status: "active",
        message: "Subscribed! We sent a confirmation email to your inbox.",
      });
    }

    const { rawToken, tokenHash, expiresAtIso } = createConfirmToken();

    if (doc?.id !== undefined) {
      await payload.update({
        collection: "newsletter-subscribers" as any,
        id: doc.id,
        data: {
          status: doc.status === "active" ? "active" : "pending",
          source,
          ...(doc.status === "active"
            ? {}
            : {
                blogNewsletterEnabled: nextBlog,
                fridayReminderEnabled: nextFriday,
              }),
          confirmTokenHash: tokenHash,
          confirmTokenExpires: expiresAtIso,
        },
        overrideAccess: true,
      });
    } else {
      await payload.create({
        collection: "newsletter-subscribers" as any,
        data: {
          email,
          status: "pending",
          source,
          blogNewsletterEnabled: nextBlog,
          fridayReminderEnabled: nextFriday,
          confirmTokenHash: tokenHash,
          confirmTokenExpires: expiresAtIso,
        },
        overrideAccess: true,
      });
    }

    const confirmUrl = buildNewsletterConfirmUrl(baseUrl, email, rawToken);
    const { subject, html } = buildNewsletterConfirmEmail({
      baseUrl,
      confirmUrl,
      blogNewsletter: nextBlog,
      fridayReminder: nextFriday,
    });
    const sent = await sendMail(email, subject, html);
    if (!sent) {
      return fail("We couldn't send the confirmation email right now. Please try again later.", 502);
    }

    return ok({
      status: "pending",
      message: "Check your inbox to confirm your email subscription.",
    });
  } catch (e) {
    console.error("[newsletter/subscribe] failed:", e instanceof Error ? e.message : e);
    return fail("We couldn't process your subscription right now. Please try again.", 500);
  }
}
