import { getPayloadClient } from "@/lib/payload";
import { csrf, fail, ok, readJson, rateLimited } from "@/lib/app/http";
import { clearSession, currentUser } from "@/lib/app/session";
import { rateLimit } from "@/lib/app/rate-limit";
import { getAccount, paystackCancel, paystackDisable, siteUrl } from "@/lib/app/billing";
import { userWithPlan } from "@/lib/app/accountInfo";
import { sendMail } from "@/lib/app/mail";
import {
  buildNewsletterUnsubscribeUrl,
  buildSubscriptionConfirmationEmail,
  normalizeNewsletterEmail,
} from "@/lib/app/blog-newsletter";

// Updates user profile (name and/or avatarUrl)
export async function PATCH(req: Request) {
  const bad = csrf(req); if (bad) return bad;
  const user = await currentUser().catch(() => null);
  if (!user) return fail("Log in first.", 401);
  const uid = String(user.id);

  const rl = await rateLimit(`app:update-profile:${uid}`, 30, 60 * 1000);
  if (!rl.ok) return rateLimited(rl.retryAfter);

  const b = (await readJson(req)) as Record<string, unknown> | null;
  const payload = await getPayloadClient();

  const data: {
    name?: string;
    avatarUrl?: string | null;
    fridayReminderEnabled?: boolean;
    blogNewsletterEnabled?: boolean;
    ramadanDailyEnabled?: boolean;
  } = {};
  if (typeof b?.name === "string") {
    data.name = b.name.trim().slice(0, 80);
  }
  if (typeof b?.fridayReminderEnabled === "boolean") {
    data.fridayReminderEnabled = b.fridayReminderEnabled;
  }
  if (typeof b?.blogNewsletterEnabled === "boolean") {
    data.blogNewsletterEnabled = b.blogNewsletterEnabled;
  }
  if (typeof b?.ramadanDailyEnabled === "boolean") {
    data.ramadanDailyEnabled = b.ramadanDailyEnabled;
  }

  // Require verified email before enabling reminder or newsletter emails (prevents victim spam).
  const enablingAnyEmailPref =
    data.fridayReminderEnabled === true ||
    data.blogNewsletterEnabled === true ||
    data.ramadanDailyEnabled === true;
  if (enablingAnyEmailPref && (user as { emailVerified?: boolean }).emailVerified === false) {
    return fail("Please verify your email address before enabling email reminders or newsletters.", 403);
  }
  if (b?.avatarUrl === null) {
    data.avatarUrl = null;
  } else if (typeof b?.avatarUrl === "string") {
    const av = b.avatarUrl.trim();
    if (av) {
      const isSafeRasterDataUrl = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[^\s<>"]+$/i.test(av);
      const isHttpsUrl = /^https:\/\/[^\s<>"]+$/i.test(av);
      if (!isSafeRasterDataUrl && !isHttpsUrl) {
        return fail("Avatar must be a valid image (PNG, JPEG, WebP, GIF) or HTTPS URL.");
      }
      if (av.length > 500_000) {
        return fail("Avatar image is too large. Please select a smaller photo (under 500KB).");
      }
      data.avatarUrl = av;
    } else {
      data.avatarUrl = null;
    }
  }

  try {
    const prevFriday = Boolean((user as unknown as { fridayReminderEnabled?: boolean }).fridayReminderEnabled);
    const prevBlog = Boolean((user as unknown as { blogNewsletterEnabled?: boolean }).blogNewsletterEnabled);

    const updated = await payload.update({
      collection: "users",
      id: uid,
      data,
      overrideAccess: true,
    });

    if (
      (data.fridayReminderEnabled !== undefined ||
        data.blogNewsletterEnabled !== undefined ||
        data.ramadanDailyEnabled !== undefined) &&
      typeof user.email === "string" &&
      user.email &&
      typeof (payload as { find?: unknown }).find === "function"
    ) {
      try {
        const normalizedEmail = normalizeNewsletterEmail(user.email);
        const existingSubs = await payload.find({
          collection: "newsletter-subscribers" as any,
          where: { email: { equals: normalizedEmail } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        });
        const subDoc = existingSubs?.docs?.[0] as
          | {
              id?: string | number;
              blogNewsletterEnabled?: boolean | null;
              fridayReminderEnabled?: boolean | null;
              ramadanDailyEnabled?: boolean | null;
            }
          | undefined;
        const updatedFlags = updated as unknown as {
          blogNewsletterEnabled?: boolean | null;
          fridayReminderEnabled?: boolean | null;
          ramadanDailyEnabled?: boolean | null;
        };
        const nextBlog =
          data.blogNewsletterEnabled !== undefined
            ? data.blogNewsletterEnabled
            : Boolean(updatedFlags.blogNewsletterEnabled ?? subDoc?.blogNewsletterEnabled);
        const nextFriday =
          data.fridayReminderEnabled !== undefined
            ? data.fridayReminderEnabled
            : Boolean(updatedFlags.fridayReminderEnabled ?? subDoc?.fridayReminderEnabled);
        const nextRamadan =
          data.ramadanDailyEnabled !== undefined
            ? data.ramadanDailyEnabled
            : Boolean(updatedFlags.ramadanDailyEnabled ?? subDoc?.ramadanDailyEnabled);
        const anyActive = nextBlog || nextFriday || nextRamadan;

        if (subDoc?.id !== undefined) {
          await payload.update({
            collection: "newsletter-subscribers" as any,
            id: subDoc.id,
            data: {
              blogNewsletterEnabled: nextBlog,
              fridayReminderEnabled: nextFriday,
              ramadanDailyEnabled: nextRamadan,
              status: anyActive ? "active" : "unsubscribed",
              ...(anyActive ? {} : { unsubscribedAt: new Date().toISOString() }),
            } as any,
            overrideAccess: true,
          });
        } else if (anyActive && typeof (payload as { create?: unknown }).create === "function") {
          await payload.create({
            collection: "newsletter-subscribers" as any,
            data: {
              email: normalizedEmail,
              status: "active",
              source: "blog-index",
              blogNewsletterEnabled: nextBlog,
              fridayReminderEnabled: nextFriday,
              ramadanDailyEnabled: nextRamadan,
              confirmedAt: new Date().toISOString(),
            } as any,
            overrideAccess: true,
          });
        }
      } catch (syncErr) {
        console.warn(
          "[account] newsletter-subscribers sync failed:",
          syncErr instanceof Error ? syncErr.message : syncErr
        );
      }
    }

    const newlyEnabledFriday = data.fridayReminderEnabled === true && !prevFriday;
    const newlyEnabledBlog = data.blogNewsletterEnabled === true && !prevBlog;
    if ((newlyEnabledFriday || newlyEnabledBlog) && typeof user.email === "string" && user.email) {
      try {
        const baseUrl = siteUrl();
        const { subject, html } = buildSubscriptionConfirmationEmail({
          baseUrl,
          blogNewsletter: Boolean(
            (updated as unknown as { blogNewsletterEnabled?: boolean }).blogNewsletterEnabled
          ),
          fridayReminder: Boolean(
            (updated as unknown as { fridayReminderEnabled?: boolean }).fridayReminderEnabled
          ),
          unsubscribeUrl: buildNewsletterUnsubscribeUrl(baseUrl, user.email, "all"),
          settingsUrl: `${baseUrl.replace(/\/$/, "")}/#/settings`,
        });
        await sendMail(user.email, subject, html);
      } catch (mailErr) {
        console.warn(
          "[account] confirmation email failed:",
          mailErr instanceof Error ? mailErr.message : mailErr
        );
      }
    }

    return ok({ user: await userWithPlan(updated as any) });
  } catch (e) {
    console.error("[account] profile update failed:", e instanceof Error ? e.message : e);
    return fail("We couldn't update your profile. Please try again.", 500);
  }
}

// Permanently deletes the signed-in user's account and everything tied to it.
export async function DELETE(req: Request) {
  const bad = csrf(req); if (bad) return bad;
  const user = await currentUser().catch(() => null);
  if (!user) return fail("Log in first.", 401);
  const uid = String(user.id);
  const rl = await rateLimit(`app:delete-account:${uid}`, 5, 60 * 60 * 1000);
  if (!rl.ok) return rateLimited(rl.retryAfter);

  const b = (await readJson(req)) as Record<string, unknown> | null;
  const payload = await getPayloadClient();

  // Google-created accounts never chose a password, so they confirm by typing their email.
  const usesPassword = (user as unknown as { hasPassword?: boolean | null }).hasPassword !== false;
  if (usesPassword) {
    const password = typeof b?.password === "string" ? b.password : "";
    if (!password) return fail("Enter your password to confirm.");
    try {
      await payload.login({ collection: "users", data: { email: user.email, password } });
    } catch {
      return fail("That password is incorrect.", 401);
    }
  } else {
    const confirmEmail = typeof b?.confirmEmail === "string" ? b.confirmEmail.trim().toLowerCase() : "";
    if (!confirmEmail) return fail("Type your account email to confirm.");
    if (confirmEmail !== String(user.email).trim().toLowerCase()) {
      return fail("That email doesn't match your account.", 401);
    }
  }

  // Stop any auto-renewing Paystack subscription first so they are never charged again.
  const acc = await getAccount(uid);
  const autoRenews = acc.billing.provider === "paystack" && (!!acc.subscriptionRef || !!acc.customerRef) && !acc.billing.cancelAtPeriodEnd;
  if (autoRenews) {
    try {
      if (acc.subscriptionRef && acc.emailToken) await paystackDisable(acc.subscriptionRef, acc.emailToken);
      else await paystackCancel(acc);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      // "no subscription found" just means there is nothing to cancel.
      if (!/no subscription found/i.test(m)) {
        console.error("[account] could not cancel subscription before delete:", m);
        return fail("We couldn't cancel your subscription, so your account was not deleted. Please contact support and we will do it for you.", 502);
      }
    }
  }

  try {
    for (const collection of ["projects", "usage-projects", "usage-verses", "usage-auto-time"] as const) {
      await payload.delete({ collection, where: { [collection === "projects" ? "owner" : "user"]: { equals: uid } }, overrideAccess: true });
    }
    if (typeof user.email === "string" && user.email) {
      try {
        await payload.delete({
          collection: "newsletter-subscribers" as any,
          where: { email: { equals: normalizeNewsletterEmail(user.email) } },
          overrideAccess: true,
        });
      } catch {
        // Ignore if subscriber lookup/delete fails during account cleanup
      }
    }
    await payload.delete({ collection: "users", id: uid, overrideAccess: true });
  } catch (e) {
    console.error("[account] delete failed:", e instanceof Error ? e.message : e);
    return fail("We couldn't delete your account. Please contact support.", 500);
  }
  await clearSession();
  return ok();
}