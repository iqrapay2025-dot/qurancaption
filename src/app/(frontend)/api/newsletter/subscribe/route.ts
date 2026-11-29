import { getPayloadClient } from "@/lib/payload";
import { csrf, fail, ok, readJson, rateLimited, clientIp } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import { validEmail } from "@/lib/app/validate";
import { sendMail } from "@/lib/app/mail";
import { siteUrl } from "@/lib/site";
import {
  buildNewsletterConfirmEmail,
  buildNewsletterConfirmUrl,
  createConfirmToken,
  normalizeNewsletterEmail,
} from "@/lib/app/blog-newsletter";

const ALLOWED_SOURCES = new Set(["blog-index", "blog-post"]);

export async function POST(req: Request) {
  const bad = csrf(req);
  if (bad) return bad;

  const b = (await readJson(req)) as Record<string, unknown> | null;
  const ip = clientIp(req);
  const rl = await rateLimit(`newsletter:subscribe:${ip}`, 5, 60 * 60 * 1000);
  if (!rl.ok) return rateLimited(rl.retryAfter);

  // Silent honeypot for bots
  if (typeof b?.website === "string" && b.website.trim()) {
    return ok({ status: "pending", message: "Check your inbox to confirm your subscription." });
  }

  const email = normalizeNewsletterEmail(b?.email);
  if (!validEmail(email)) {
    return fail("Enter a valid email address.");
  }

  const rawSource = typeof b?.source === "string" ? b.source.trim() : "blog-index";
  const source = ALLOWED_SOURCES.has(rawSource) ? rawSource : "blog-index";

  try {
    const payload = await getPayloadClient();
    const existing = await payload.find({
      collection: "newsletter-subscribers" as any,
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });

    const doc = existing.docs?.[0] as { id?: string | number; status?: string } | undefined;
    if (doc?.status === "active") {
      return ok({
        status: "already_subscribed",
        message: "You are already subscribed to the weekly Journal newsletter.",
      });
    }

    const { rawToken, tokenHash, expiresAtIso } = createConfirmToken();

    if (doc?.id !== undefined) {
      await payload.update({
        collection: "newsletter-subscribers" as any,
        id: doc.id,
        data: {
          status: "pending",
          source,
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
          confirmTokenHash: tokenHash,
          confirmTokenExpires: expiresAtIso,
        },
        overrideAccess: true,
      });
    }

    const baseUrl = siteUrl();
    const confirmUrl = buildNewsletterConfirmUrl(baseUrl, email, rawToken);
    const { subject, html } = buildNewsletterConfirmEmail({ baseUrl, confirmUrl });
    const sent = await sendMail(email, subject, html);
    if (!sent) {
      return fail("We couldn't send the confirmation email right now. Please try again later.", 502);
    }

    return ok({
      status: "pending",
      message: "Check your inbox to confirm your subscription.",
    });
  } catch (e) {
    console.error("[newsletter/subscribe] failed:", e instanceof Error ? e.message : e);
    return fail("We couldn't process your subscription right now. Please try again.", 500);
  }
}
