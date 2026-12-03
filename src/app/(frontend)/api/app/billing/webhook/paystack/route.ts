import "server-only";

import { ok, fail, rateLimited } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";
import {
  grantProPeriod,
  PAYSTACK_MANUAL_KIND,
  findUserId,
  getAccount,
  paystackSignatureOk,
  setBilling,
  claimEvent,
  releaseEvent,
  DAY,
  INVOICE_GRACE_DAYS,
} from "@/lib/app/billing";
import { PRO_PRICE_NGN_KOBO } from "@/lib/app/plans";

type Ev = { event: string; data: Record<string, any> };

async function runClaimed(key: string, type: string, fn: () => Promise<void>) {
  if (!(await claimEvent(key, type))) return;
  try {
    await fn();
  } catch (e) {
    await releaseEvent(key);
    throw e;
  }
}

export async function POST(req: Request) {
  const rl = await rateLimit("paystack:webhook", 1000, 60 * 60 * 1000, { failClosed: false });
  if (!rl.ok) return rateLimited(rl.retryAfter);

  const raw = await req.text();
  if (!paystackSignatureOk(raw, req.headers.get("x-paystack-signature"))) return fail("Invalid signature.", 401);
  let ev: Ev;
  try {
    ev = JSON.parse(raw);
  } catch {
    return fail("Bad payload.", 400);
  }
  const d = ev.data ?? {};
  const meta = typeof d.metadata === "object" && d.metadata ? d.metadata : {};
  const uid = await findUserId({ userId: meta.userId, email: d.customer?.email ?? d.email });
  if (!uid) return ok();
  try {
    switch (ev.event) {
      case "charge.success": {
        if (!d.reference) {
          console.warn("[billing] paystack webhook charge.success missing reference");
          break;
        }
        const kind = typeof meta.kind === "string" ? meta.kind : null;
        await grantProPeriod({
          userId: uid,
          provider: "paystack",
          reference: d.reference,
          customerRef: kind !== PAYSTACK_MANUAL_KIND ? d.customer?.customer_code : null,
          validate: () => {
            const currency = String(d.currency ?? "").toUpperCase();
            const amount = Number(d.amount ?? 0);
            const planCode = typeof d.plan === "string" ? d.plan : d.plan?.plan_code ?? null;
            const reasons: string[] = [];
            if (d.status !== "success") reasons.push("status is not success");
            if (currency !== "NGN") reasons.push(`currency is not NGN (received "${d.currency ?? ""}")`);
            if (amount !== PRO_PRICE_NGN_KOBO) reasons.push(`amount is ${amount}, expected ${PRO_PRICE_NGN_KOBO} kobo`);
            if (kind === PAYSTACK_MANUAL_KIND) {
              if (planCode) reasons.push("manual charge must not have a plan");
            } else if (planCode && planCode !== process.env.PAYSTACK_PLAN_CODE) {
              reasons.push(`plan is ${planCode ?? "(none)"}, expected ${process.env.PAYSTACK_PLAN_CODE ?? "(none)"}`);
            }
            return reasons;
          },
        });
        break;
      }
      case "subscription.create": {
        if (!d.subscription_code) break;
        const key = `paystack:subscription:create:${d.subscription_code}`;
        await runClaimed(key, "paystack.subscription.create", () =>
          setBilling(uid, {
            provider: "paystack",
            billingStatus: "active",
            subscriptionRef: d.subscription_code,
            emailToken: d.email_token ?? null,
            cancelAtPeriodEnd: false,
          }),
        );
        break;
      }
      case "subscription.not_renew": {
        const subRef = d.subscription_code ?? d.id ?? d.reference;
        if (!subRef) break;
        const key = `paystack:subscription:not_renew:${subRef}`;
        await runClaimed(key, "paystack.subscription.not_renew", () =>
          setBilling(uid, { cancelAtPeriodEnd: true }),
        );
        break;
      }
      case "subscription.disable": {
        const subRef = d.subscription_code ?? d.id ?? d.reference;
        if (!subRef) break;
        const key = `paystack:subscription:disable:${subRef}`;
        await runClaimed(key, "paystack.subscription.disable", () =>
          setBilling(uid, { billingStatus: "canceled", cancelAtPeriodEnd: true }),
        );
        break;
      }
      case "invoice.payment_failed": {
        const invRef = d.id ?? d.reference ?? d.invoice_code;
        if (!invRef) break;
        const key = `paystack:invoice:payment_failed:${invRef}`;
        await runClaimed(key, "paystack.invoice.payment_failed", async () => {
          const acc = await getAccount(uid);
          if (acc.plan === "pro") {
            const cap = new Date(Date.now() + INVOICE_GRACE_DAYS * DAY);
            const until = acc.billing.proUntil ? new Date(acc.billing.proUntil) : cap;
            await setBilling(uid, {
              billingStatus: "past_due",
              proUntil: new Date(Math.min(until.getTime(), cap.getTime())).toISOString(),
            });
          } else {
            await setBilling(uid, { billingStatus: "past_due" });
          }
        });
        break;
      }
      case "refund.processed": {
        const refId = d.id ?? d.transaction_reference ?? d.reference;
        if (!refId) break;
        const key = `paystack:refund:processed:${refId}`;
        await runClaimed(key, "paystack.refund.processed", async () => {
          await setBilling(uid, {
            billingStatus: "canceled",
            cancelAtPeriodEnd: true,
            proUntil: new Date().toISOString(),
          });
          console.warn("[billing] paystack webhook refund.processed: Pro revoked for user", uid);
        });
        break;
      }
    }
  } catch (e) {
    console.error("[billing] paystack webhook failed:", e instanceof Error ? e.message : e);
    return fail("Processing failed.", 500);
  }
  return ok();
}
