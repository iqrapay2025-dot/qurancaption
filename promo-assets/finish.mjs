import { chromium } from "playwright";
import path from "path";
import fs from "fs";
import { execFileSync, execSync } from "child_process";

const ffmpegPath = path.resolve("./promo-assets/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe");
const screensDir = path.resolve("./promo-assets/screens");
const tempVideosDir = path.resolve("./promo-assets/temp-videos");

if (!fs.existsSync(screensDir)) fs.mkdirSync(screensDir, { recursive: true });
if (!fs.existsSync(tempVideosDir)) fs.mkdirSync(tempVideosDir, { recursive: true });

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const baseUrl = "http://127.0.0.1:3000";

const samplePlan = {
  id: "plan-sample-1",
  name: "Daily Hifz Schedule",
  paceName: "1 Page / Day",
  startPoint: { page: 1, line: 1, surah: 1, ayah: 1 },
  direction: "forward",
  dailyLessonSize: 7,
  studyDays: [0, 1, 2, 3, 4, 5, 6],
  sabqiDays: 5,
  manzilCycleDays: 30,
  reminderTimes: { sabaq: "07:00", murajaah: "19:00" },
  createdAt: "2026-11-01",
  paused: false,
  skippedDates: []
};

const sampleRecords = [];
for (let p = 1; p <= 20; p++) {
  sampleRecords.push({
    id: `p${p}-l1-7`,
    status: "memorized",
    learnedOn: "2026-11-10",
    lastRevised: "2026-11-27",
    nextDue: "2026-12-05",
    interval: 8,
    strength: "strong",
    history: [
      { date: "2026-11-10", type: "sabaq", rating: "yes" },
      { date: "2026-11-20", type: "sabqi", rating: "strong" }
    ]
  });
}

async function setupPageContext(page, theme = "dark") {
  await page.route("**/api/app/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "usr_mallik_01",
          email: "mallik@example.com",
          name: "Mallik",
          plan: "pro",
          emailVerified: true
        }
      })
    });
  });

  await page.addInitScript(({ theme, samplePlan, sampleRecords }) => {
    localStorage.setItem("theme", theme);
    localStorage.setItem("qcs-theme", theme);
    localStorage.setItem("qcs-qari-name", "Mallik");
    localStorage.setItem("aayah_hifz_plan", JSON.stringify(samplePlan));
    localStorage.setItem("aayah_hifz_records", JSON.stringify(sampleRecords));
  }, { theme, samplePlan, sampleRecords });
}

async function cleanOverlays(page) {
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.innerHTML = `
      nextjs-portal, [data-nextjs-toast], [data-nextjs-dialog-overlay], #nextjs-dev-overlay {
        display: none !important;
        visibility: hidden !important;
      }
      * {
        caret-color: transparent !important;
      }
    `;
    document.head.appendChild(style);
  });
}

async function captureMobileNav() {
  console.log("Capturing 12-navbar-quran-dropdown-mobile.png...");
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark"
  });
  const page = await context.newPage();
  await setupPageContext(page, "dark");
  await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  await cleanOverlays(page);

  // Click hamburger
  await page.evaluate(() => {
    const btn = document.querySelector("button[aria-controls='mobile-navigation']") || document.querySelector("header button:last-child");
    if (btn) btn.click();
  });
  await page.waitForTimeout(600);

  // Click Quran section in mobile menu
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("#mobile-navigation button, header button, nav button"));
    const quran = btns.find(b => b.textContent && b.textContent.includes("Quran"));
    if (quran) quran.click();
  });
  await page.waitForTimeout(600);
  await cleanOverlays(page);

  await page.screenshot({ path: path.join(screensDir, "12-navbar-quran-dropdown-mobile.png") });
  await browser.close();
  console.log("Captured 12-navbar-quran-dropdown-mobile.png");
}

async function recordVideo(vt) {
  console.log(`Recording video: ${vt.name}...`);
  const oldFiles = fs.readdirSync(tempVideosDir).filter(f => f.endsWith(".webm"));
  for (const f of oldFiles) fs.unlinkSync(path.join(tempVideosDir, f));

  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    recordVideo: {
      dir: tempVideosDir,
      size: { width: 1280, height: 720 }
    }
  });

  const page = await context.newPage();
  await setupPageContext(page, "dark");
  await page.goto(vt.url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  await cleanOverlays(page);

  await vt.action(page);

  await page.close();
  await context.close();
  await browser.close();

  const webmFiles = fs.readdirSync(tempVideosDir).filter(f => f.endsWith(".webm"));
  if (webmFiles.length > 0) {
    const latestWebm = path.join(tempVideosDir, webmFiles[0]);
    const targetMp4 = path.join(screensDir, `${vt.name}.mp4`);

    console.log(`Encoding ${vt.name}.mp4 at 30 fps...`);
    try {
      execFileSync(ffmpegPath, [
        "-y",
        "-i", latestWebm,
        "-r", "30",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-preset", "fast",
        targetMp4
      ], { stdio: "inherit" });
      console.log(`Done: ${targetMp4}`);
      fs.unlinkSync(latestWebm);
    } catch (e) {
      console.error(`Failed to encode ${vt.name}:`, e.message);
    }
  }
}

async function runAll() {
  await captureMobileNav();

  // Video 1: Adhkar counter
  await recordVideo({
    name: "video-01-adhkar-counter",
    url: `${baseUrl}/adhkar/morning`,
    async action(page) {
      await page.waitForTimeout(800);
      for (let i = 1; i <= 12; i++) {
        await page.evaluate(() => {
          const btn = document.querySelector("button[aria-label*='Tap counter for']");
          if (btn) btn.click();
        });
        await page.waitForTimeout(400);
      }
      await page.waitForTimeout(2000);
    }
  });

  // Video 2: Adhkar audio play
  await recordVideo({
    name: "video-02-adhkar-audio-play",
    url: `${baseUrl}/adhkar/morning`,
    async action(page) {
      await page.waitForTimeout(1000);
      await page.evaluate(() => {
        const btn = document.querySelector("button[aria-label*='Play ']");
        if (btn) btn.click();
      });
      await page.waitForTimeout(6500);
    }
  });

  // Video 3: Mushaf opening
  await recordVideo({
    name: "video-03-mushaf-open",
    url: `${baseUrl}/quran`,
    async action(page) {
      await page.waitForTimeout(1200);
      await page.goto(`${baseUrl}/mushaf/1`, { waitUntil: "domcontentloaded" });
      await cleanOverlays(page);
      await page.waitForTimeout(6000);
    }
  });

  // Video 4: Planner task ticking & rating
  await recordVideo({
    name: "video-04-planner-task-tick",
    url: `${baseUrl}/planner`,
    async action(page) {
      await page.waitForTimeout(1200);
      await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent && b.textContent.includes("Rate"));
        if (btn) btn.click();
      });
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const strong = Array.from(document.querySelectorAll("button")).find(b => b.textContent && (b.textContent.includes("Strong") || b.textContent.includes("Yes")));
        if (strong) strong.click();
      });
      await page.waitForTimeout(2500);
    }
  });

  console.log("\nAll screenshots and videos successfully finished!");
}

runAll().catch(console.error);
