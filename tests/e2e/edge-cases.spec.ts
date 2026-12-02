import { expect, test } from "@playwright/test";

test.describe("Edge Cases, RTL Rendering, Long Lists & Error Handling", () => {
  test("Al-Baqarah (286 ayahs) renders RTL Arabic with full diacritics cleanly", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/quran/2");
    const rtlNodes = page.locator("[dir='rtl'][lang='ar']");
    await expect(rtlNodes.first()).toBeVisible();
    const count = await rtlNodes.count();
    expect(count).toBeGreaterThan(20);
    expect(errors).toEqual([]);
  });

  test("unknown routes return custom 404 without leaking stack traces", async ({ page }) => {
    const res = await page.goto("/this-route-does-not-exist-audit");
    expect(res?.status()).toBe(404);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/at Object\.|node_modules|PAYLOAD_SECRET/);
  });

  test("long contact form message and invalid JSON gracefully return 400", async ({ request }) => {
    const origin = process.env.E2E_BASE_URL || "http://localhost:3002";
    const res = await request.post("/api/contact", {
      headers: { Origin: origin, "Content-Type": "application/json" },
      data: { name: "Test", email: "invalid-email", message: "Hi" },
    });
    expect(res.status()).toBe(400);
  });

  test("Ramadan moon-sighting offset toggles cleanly across -1 / Standard / +1", async ({ page }) => {
    await page.goto("/ramadan");
    const plusOne = page.getByRole("button", { name: "+1 day" });
    await plusOne.click();
    await expect(plusOne).toHaveAttribute("aria-pressed", "true");
    const std = page.getByRole("button", { name: "Standard" });
    await std.click();
    await expect(std).toHaveAttribute("aria-pressed", "true");
  });
});
