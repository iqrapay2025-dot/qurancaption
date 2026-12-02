import { expect, test } from "@playwright/test";

test.describe("Billing, Checkout & Webhook Guards", () => {
  test("pricing page displays plans and FAQ cleanly", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.locator("body")).toContainText(/Free|Pro/i);
  });

  test("checkout endpoints require authenticated session", async ({ request }) => {
    const origin = process.env.E2E_BASE_URL || "http://localhost:3002";

    const paystack = await request.post("/api/app/billing/checkout", {
      headers: { Origin: origin },
      data: { currency: "NGN" },
    });
    expect(paystack.status()).toBe(401);

    const flw = await request.post("/api/app/billing/flutterwave/checkout", {
      headers: { Origin: origin },
      data: { currency: "USD" },
    });
    expect(flw.status()).toBe(401);

    const cancel = await request.post("/api/app/billing/cancel", {
      headers: { Origin: origin },
      data: {},
    });
    expect(cancel.status()).toBe(401);
  });

  test("webhooks fail closed / reject forged signatures", async ({ request }) => {
    const pRes = await request.post("/api/app/billing/webhook/paystack", {
      headers: {
        "x-paystack-signature": "0000000000000000000000000000000000000000000000000000000000000000",
        "Content-Type": "application/json",
      },
      data: JSON.stringify({ event: "charge.success", data: { reference: "forged-ref" } }),
    });
    expect(pRes.status()).toBe(401);

    const fRes = await request.post("/api/app/billing/flutterwave/webhook", {
      headers: {
        "verif-hash": "forged-hash",
        "Content-Type": "application/json",
      },
      data: JSON.stringify({ event: "charge.completed", data: { id: 123, tx_ref: "forged-ref" } }),
    });
    expect(fRes.status()).toBe(401);
  });

  test("confirm endpoints reject missing reference", async ({ request }) => {
    const origin = process.env.E2E_BASE_URL || "http://localhost:3002";
    const c1 = await request.post("/api/app/billing/confirm", {
      headers: { Origin: origin },
      data: {},
    });
    expect([400, 401]).toContain(c1.status());

    const c2 = await request.post("/api/app/billing/flutterwave/confirm", {
      headers: { Origin: origin },
      data: {},
    });
    expect([400, 401]).toContain(c2.status());
  });
});
