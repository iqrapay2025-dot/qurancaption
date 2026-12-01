import { csrf, fail, ok, readJson, rateLimited } from "@/lib/app/http";
import { currentUser } from "@/lib/app/session";
import { getAccount, paystackCheckout, paystackCheckoutManual, paystackConfigured, flutterwaveCheckout } from "@/lib/app/billing";
import { rateLimit } from "@/lib/app/rate-limit";

type Mode = "auto" | "manual";

export async function POST(req: Request) {
  const bad = csrf(req); if (bad) return bad;
  const user = await currentUser().catch(() => null);
  if (!user) return fail("Log in or create an account to upgrade.", 401);
  // Unverified users cannot upgrade/checkout
  if (!user.emailVerified) return fail("Please verify your email address before upgrading.", 403);

  const rl = await rateLimit(`app:checkout:${String(user.id)}`, 10, 60 * 60 * 1000);
  if (!rl.ok) return rateLimited(rl.retryAfter);
  const b = (await readJson(req)) as { provider?: string; mode?: Mode } | null;
  const provider = b?.provider;
  const mode = b?.mode ?? "auto";
  if (provider !== "paystack" && provider !== "flutterwave") return fail("Choose Paystack or Flutterwave.");
  if (mode !== "auto" && mode !== "manual") return fail("Invalid checkout mode.");
  if (mode === "manual" && provider !== "paystack") return fail("Pay monthly is only available with Paystack.");
  const acc = await getAccount(String(user.id));
  if (acc.plan === "pro" && !acc.billing.cancelAtPeriodEnd) return fail("You're already on Pro.", 409);
  if (provider === "paystack" ? !paystackConfigured() : !process.env.FLUTTERWAVE_SECRET_KEY)
    return fail(`Payments with ${provider === "paystack" ? "Paystack" : "Flutterwave"} aren't set up yet. Please try the other option or check back soon.`, 503);
  try {
    let url: string;
    if (provider === "paystack") {
      url = mode === "manual" ? await paystackCheckoutManual({ id: String(user.id), email: user.email }) : await paystackCheckout({ id: String(user.id), email: user.email });
    } else {
      url = await flutterwaveCheckout(
        { id: String(user.id), email: user.email, name: user.name },
        req.headers.get("x-vercel-ip-country"),
      );
    }
    return ok({ url });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[billing] checkout failed:", msg);
    return fail("Could not start checkout right now. Please try again.", 502);
  }
}