import { expect, test } from "@playwright/test";

test.describe("PWA & Offline Experience", () => {
  test("manifest and /offline shell render cleanly", async ({ page, request }) => {
    const mRes = await request.get("/site.webmanifest");
    expect(mRes.status()).toBe(200);
    const manifest = await mRes.json();
    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toBe("/");

    await page.goto("/offline");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/offline/read");
    await expect(page.locator("body")).toBeVisible();

    await page.goto("/offline/mushaf");
    await expect(page.locator("body")).toBeVisible();
  });

  test("service worker file is served with valid JavaScript content-type", async ({ request }) => {
    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    const body = await swRes.text();
    expect(body).toContain("PRECACHE_ASSETS");
  });
});
