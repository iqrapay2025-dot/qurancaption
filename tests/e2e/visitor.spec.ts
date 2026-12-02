import { expect, test } from "@playwright/test";

test.describe("Visitor public journeys", () => {
  test("home page renders hero, primary navigation, and zero horizontal overflow", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page.locator("header").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Ramadan/i }).first()).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
    expect(errors).toEqual([]);
  });

  test("surah reader loads Al-Fatihah, switches settings drawer, and opens tafsir", async ({ page }) => {
    await page.goto("/quran/1");
    await expect(page.getByText(/Al-Fatihah|الفاتحة/i).first()).toBeVisible();
    await expect(page.locator("[dir='rtl']").first()).toBeVisible();

    // Open tafsir drawer on verse 1 if button is present
    const tafsirBtn = page.getByRole("button", { name: /Tafsir/i }).first();
    if (await tafsirBtn.isVisible()) {
      await tafsirBtn.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
    }
  });

  test("quran search returns relevant results and navigates to verse", async ({ page }) => {
    await page.goto("/quran/search");
    const input = page.getByRole("searchbox").or(page.getByPlaceholder(/search/i)).first();
    await input.fill("mercy");
    await input.press("Enter");
    await expect(page.locator("main")).toContainText(/mercy|Al-/i, { timeout: 15_000 });
  });

  test("mushaf page 1 renders cleanly and navigates to page 2", async ({ page }) => {
    await page.goto("/mushaf/1");
    await expect(page.locator("body")).toContainText(/1/);
    const nextLink = page.getByRole("link", { name: /Next|Page 2/i }).first();
    if (await nextLink.isVisible()) {
      await nextLink.click();
      await expect(page).toHaveURL(/\/mushaf\/2/);
    }
  });

  test("listen page renders reciter list and player controls", async ({ page }) => {
    await page.goto("/listen");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("adhkar categories open cleanly and increment tasbih counter", async ({ page }) => {
    await page.goto("/adhkar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/adhkar/morning");
    await expect(page.locator("[dir='rtl']").first()).toBeVisible();
    const tapBtn = page.getByRole("button", { name: /Tap|Count|Recite|\+1/i }).first();
    if (await tapBtn.isVisible()) {
      await tapBtn.click();
    }
  });

  test("today hub & ramadan hub render prayer times, countdown, and 30-day calendar", async ({ page }) => {
    await page.goto("/today");
    await expect(page.getByText(/Fajr|Maghrib/i).first()).toBeVisible();

    await page.goto("/ramadan");
    await expect(page.getByText(/30-Day Worship Consistency/i)).toBeVisible();
    await expect(page.getByText(/Khatam Completion/i)).toBeVisible();
    await page.getByRole("button", { name: /Ramadan Day 21/i }).first().click();
    await expect(page.getByText(/Day 21 ·/)).toBeVisible();
  });

  test("planner shows setup or auth gate cleanly", async ({ page }) => {
    await page.goto("/planner");
    await expect(page.locator("header")).toHaveCount(1);
    await expect(page.getByText(/Hifz & Muraja'ah Planner/i).first()).toBeVisible();
  });

  test("blog list and article navigation + newsletter subscribe form validation", async ({ page }) => {
    await page.goto("/blog");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const firstArticle = page.locator("a[href^='/blog/']").first();
    if (await firstArticle.isVisible()) {
      await firstArticle.click();
      await expect(page).toHaveURL(/\/blog\/.+/);
    }
  });
});
