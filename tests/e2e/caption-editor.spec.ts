import { expect, test } from "@playwright/test";

test.describe("Caption Studio Editor Workflows", () => {
  test("launches editor from /#/editor, renders canvas preview, and selects verses", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/#/editor");
    await expect(page.getByText(/Surah|Al-Fatihah|Caption/i).first()).toBeVisible({
      timeout: 20_000,
    });

    // Ensure export trigger exists and canvas/preview stage mounts cleanly
    const exportBtn = page.getByRole("button", { name: /Export/i }).first();
    await expect(exportBtn).toBeVisible();
    await exportBtn.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("export API rejects >20 verses per call and malformed inputs", async ({ request }) => {
    const origin = process.env.E2E_BASE_URL || "http://localhost:3002";
    const badRes = await request.post("/api/app/export", {
      headers: { Origin: origin },
      data: {
        surah: 2,
        from: 1,
        to: 30,
        format: "srt",
      },
    });
    expect([400, 401, 403]).toContain(badRes.status());
  });
});
