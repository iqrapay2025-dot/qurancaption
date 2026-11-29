import { chromium } from "playwright";
import path from "path";

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const baseUrl = "http://127.0.0.1:3000";

// Construct 86 memorized pages
const records = {};
for (let p = 1; p <= 86; p++) {
  // Mixed strengths: some weak, some okay, most strong
  const strength = (p % 8 === 0) ? "weak" : (p % 3 === 0) ? "okay" : "strong";
  const status = strength === "weak" ? "weak" : "memorized";
  
  // Learned dates: most earlier, but 82-85 in last 5 days for Sabqi
  let learnedOn = "2026-10-15";
  if (p === 82) learnedOn = "2026-11-24";
  if (p === 83) learnedOn = "2026-11-25";
  if (p === 84) learnedOn = "2026-11-26";
  if (p === 85) learnedOn = "2026-11-27";
  if (p === 86) learnedOn = "2026-11-28";

  records[`p${p}-l1-15`] = {
    id: `p${p}-l1-15`,
    status,
    learnedOn,
    lastRevised: "2026-11-27",
    nextDue: "2026-11-28", // due for revision today
    interval: 8,
    strength,
    history: [
      { date: "2026-11-23", type: "manzil", rating: "strong" },
      { date: "2026-11-24", type: "sabqi", rating: "okay" },
      { date: "2026-11-25", type: "sabqi", rating: "strong" },
      { date: "2026-11-26", type: "sabqi", rating: "strong" },
      { date: "2026-11-27", type: "sabqi", rating: "strong" },
      { date: "2026-11-28", type: "sabaq", rating: "yes" }
    ]
  };
}

const plan = {
  id: "plan-demo-1",
  name: "Daily Hifz Plan",
  paceName: "1 Page / Day",
  startPoint: { page: 87, line: 1, surah: 4, ayah: 1 },
  direction: "forward",
  dailyLessonSize: 15, // 1 page per unit
  studyDays: [0, 1, 2, 3, 4, 5, 6],
  sabqiDays: 5,
  manzilCycleDays: 30,
  reminderTimes: { sabaq: "07:00", murajaah: "19:00" },
  createdAt: "2026-10-01",
  paused: false,
  skippedDates: []
};

async function test() {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.route("**/api/app/auth/me", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: { id: "usr_demo", name: "Demo", email: "demo@aayahstudio.app", plan: "pro" }
      })
    });
  });

  await page.addInitScript(({ plan, records }) => {
    localStorage.setItem("theme", "dark");
    localStorage.setItem("qcs-theme", "dark");
    localStorage.setItem("cookie_consent_choice", "accepted");
    localStorage.setItem("qcs-guide-hint-dismissed", "true");
    localStorage.setItem("qcs-qari-name", "Demo");
    localStorage.setItem("aayah_planner_reminder_settings", JSON.stringify({ enabled: false }));
    localStorage.setItem("qcs-adhkar-reminder-settings", JSON.stringify({ enabled: false }));
    localStorage.setItem("aayah_hifz_plan", JSON.stringify(plan));
    localStorage.setItem("aayah_hifz_records", JSON.stringify(records));
  }, { plan, records });

  await page.goto(`${baseUrl}/planner`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);

  const text = await page.evaluate(() => document.body.innerText);
  console.log("Has Demo:", text.includes("Demo"));
  console.log("Has streak:", text.includes("streak"));
  console.log("Has Sabaq:", text.includes("Sabaq"));
  console.log("Has Sabqi:", text.includes("Sabqi"));
  console.log("Has Manzil:", text.includes("Manzil"));
  console.log("Has Create Your Plan:", text.includes("Create Your Plan"));

  await page.goto(`${baseUrl}/planner/progress`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  const progressText = await page.evaluate(() => document.body.innerText);
  console.log("Progress has 86 pages:", progressText.includes("86"));

  await browser.close();
}

test().catch(console.error);
