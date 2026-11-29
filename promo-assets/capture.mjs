import { chromium } from "playwright";
import path from "path";
import fs from "fs";
import { execFileSync } from "child_process";

const ffmpegPath = path.resolve("./promo-assets/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe");
const screensDir = path.resolve("./promo-assets/screens");
const tempVideosDir = path.resolve("./promo-assets/temp-videos");

if (!fs.existsSync(screensDir)) fs.mkdirSync(screensDir, { recursive: true });
if (!fs.existsSync(tempVideosDir)) fs.mkdirSync(tempVideosDir, { recursive: true });

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const baseUrl = "http://localhost:3000";

// Sample plan & records data for realistic Planner display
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

// Generate records for pages 1 through 20 as memorized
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

// Helper to inject theme and mock user session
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

async function captureMissingScreenshots() {
  console.log("=== CAPTURING 07 (COUNTER 12/33) & 12 (NAVBAR DROPDOWN) ===");
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true
  });

  // 07-adhkar-counter (After Salah 33x tasbih at 12 of 33)
  for (const isMobile of [false, true]) {
    const suffix = isMobile ? "mobile" : "desktop";
    console.log(`Capturing 07-adhkar-counter-${suffix}...`);
    const context = await browser.newContext({
      viewport: isMobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 },
      deviceScaleFactor: 2,
      isMobile,
      hasTouch: isMobile,
      colorScheme: "dark"
    });
    const page = await context.newPage();
    await setupPageContext(page, "dark");
    await page.goto(`${baseUrl}/adhkar/after-salah`, { waitUntil: "networkidle" });
    await cleanOverlays(page);

    // Find the tap button on the first 33x card
    const tapBtn = await page.$("button[aria-label*='Tap counter for'], button:has-text('remaining'), button:has-text('/ 33')");
    if (tapBtn) {
      await tapBtn.scrollIntoViewIfNeeded();
      for (let i = 0; i < 12; i++) {
        await tapBtn.click();
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(500);
    }
    await cleanOverlays(page);
    await page.screenshot({ path: path.join(screensDir, `07-adhkar-counter-${suffix}.png`) });
    await context.close();
  }

  // 12-navbar-quran-dropdown
  // Desktop
  {
    console.log("Capturing 12-navbar-quran-dropdown-desktop...");
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 2,
      colorScheme: "dark"
    });
    const page = await context.newPage();
    await setupPageContext(page, "dark");
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await cleanOverlays(page);
    const quranBtn = await page.$("header button:has-text('Quran')");
    if (quranBtn) {
      await quranBtn.click();
      await page.waitForTimeout(600);
    }
    await cleanOverlays(page);
    await page.screenshot({ path: path.join(screensDir, "12-navbar-quran-dropdown-desktop.png") });
    await context.close();
  }

  // Mobile
  {
    console.log("Capturing 12-navbar-quran-dropdown-mobile...");
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      colorScheme: "dark"
    });
    const page = await context.newPage();
    await setupPageContext(page, "dark");
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await cleanOverlays(page);

    const hamburgerBtn = await page.$("button[aria-controls='mobile-navigation'], button[aria-label*='Open navigation menu'], header button:has(svg)");
    if (hamburgerBtn) {
      await hamburgerBtn.click();
      await page.waitForTimeout(800);
      const quranAccordion = await page.$("button:has-text('Quran')");
      if (quranAccordion) {
        await quranAccordion.click();
        await page.waitForTimeout(600);
      }
    }
    await cleanOverlays(page);
    await page.screenshot({ path: path.join(screensDir, "12-navbar-quran-dropdown-mobile.png") });
    await context.close();
  }

  await browser.close();
}

async function recordVideos() {
  console.log("\n=== RECORDING 4 PROMO CLIPS (8-10s @ 30fps mp4) ===");
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true
  });

  const videoTargets = [
    {
      name: "video-01-adhkar-counter",
      desc: "Tapping smoothly through the Adhkar repetition counter (1 to 12 of 33)",
      url: `${baseUrl}/adhkar/after-salah`,
      async action(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1000);
        const tapBtn = await page.$("button[aria-label*='Tap counter for'], button:has-text('remaining'), button:has-text('/ 33')");
        if (tapBtn) {
          await tapBtn.scrollIntoViewIfNeeded();
          await page.waitForTimeout(800);
          for (let i = 1; i <= 12; i++) {
            await tapBtn.click();
            await page.waitForTimeout(450); // smooth deliberate taps
          }
        }
        await page.waitForTimeout(2000);
      }
    },
    {
      name: "video-02-adhkar-audio-play",
      desc: "Playing morning adhkar recitation with audio animation",
      url: `${baseUrl}/adhkar/morning`,
      async action(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1200);
        const playBtn = await page.$("button[aria-label*='Play ']");
        if (playBtn) {
          await playBtn.scrollIntoViewIfNeeded();
          await page.waitForTimeout(1000);
          await playBtn.click();
          await page.waitForTimeout(7000); // let recitation play
        } else {
          await page.waitForTimeout(7000);
        }
      }
    },
    {
      name: "video-03-mushaf-open",
      desc: "Navigating smoothly into 604-page Madani Mushaf with Tajweed colors",
      url: `${baseUrl}/quran`,
      async action(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1500);
        await page.goto(`${baseUrl}/mushaf/1`, { waitUntil: "networkidle" });
        await cleanOverlays(page);
        await page.waitForTimeout(6500);
      }
    },
    {
      name: "video-04-planner-task-tick",
      desc: "Ticking Sabqi task in Planner and grading recitation as Strong ⭐",
      url: `${baseUrl}/planner`,
      async action(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1500);
        const rateBtn = await page.$("button:has-text('Rate')");
        if (rateBtn) {
          await rateBtn.click();
          await page.waitForTimeout(1800);
          const strongBtn = await page.$("button:has-text('Strong ⭐'), button:has-text('Strong')");
          if (strongBtn) {
            await strongBtn.click();
            await page.waitForTimeout(3000);
          }
        } else {
          await page.waitForTimeout(6000);
        }
      }
    }
  ];

  for (const vt of videoTargets) {
    console.log(`Recording video: ${vt.name}...`);
    // Clear out old webm files in temp folder
    const oldFiles = fs.readdirSync(tempVideosDir).filter(f => f.endsWith(".webm"));
    for (const f of oldFiles) fs.unlinkSync(path.join(tempVideosDir, f));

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
    await page.goto(vt.url, { waitUntil: "networkidle" });
    await cleanOverlays(page);

    await vt.action(page);

    await page.close();
    await context.close();

    // Check generated webm
    const webmFiles = fs.readdirSync(tempVideosDir).filter(f => f.endsWith(".webm"));
    if (webmFiles.length > 0) {
      const latestWebm = path.join(tempVideosDir, webmFiles[0]);
      const targetMp4 = path.join(screensDir, `${vt.name}.mp4`);

      console.log(`Transcoding ${vt.name}.mp4 at 30 fps using FFmpeg...`);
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
        console.log(`Successfully created: ${targetMp4}`);
        fs.unlinkSync(latestWebm);
      } catch (err) {
        console.error(`Transcoding error for ${vt.name}:`, err.message);
      }
    }
  }

  await browser.close();
  console.log("All videos recorded and processed!");
}

async function run() {
  await captureMissingScreenshots();
  await recordVideos();
}

run().catch(console.error);
