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

// Seeded 86 pages memorized with mixed Strong / Okay / Weak
const records = {};
for (let p = 1; p <= 86; p++) {
  const strength = (p % 8 === 0) ? "weak" : (p % 3 === 0) ? "okay" : "strong";
  const status = strength === "weak" ? "weak" : "memorized";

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
    nextDue: "2026-11-28",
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
  startPoint: { page: 87, line: 1 },
  direction: "forward",
  dailyLessonSize: 15,
  studyDays: [0, 1, 2, 3, 4, 5, 6],
  sabqiDays: 5,
  manzilCycleDays: 30,
  reminderTimes: { sabaq: "07:00", murajaah: "19:00" },
  createdAt: "2026-10-01",
  paused: false,
  skippedDates: []
};

async function setupPageContext(page) {
  await page.route("**/api/app/auth/me", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        user: {
          id: "usr_demo",
          name: "Demo",
          email: "demo@aayahstudio.app",
          plan: "pro",
          emailVerified: true
        }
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

// Visual cursor click indicator for videos
async function injectClickHelper(page) {
  await page.evaluate(() => {
    const dot = document.createElement("div");
    dot.id = "promo-click-dot";
    dot.style.position = "fixed";
    dot.style.width = "28px";
    dot.style.height = "28px";
    dot.style.borderRadius = "50%";
    dot.style.background = "rgba(46, 189, 110, 0.4)";
    dot.style.border = "2px solid #2ebd6e";
    dot.style.pointerEvents = "none";
    dot.style.zIndex = "999999";
    dot.style.transition = "transform 0.15s ease, opacity 0.15s ease";
    dot.style.opacity = "0";
    dot.style.transform = "scale(0.5)";
    document.body.appendChild(dot);

    window.showClickAt = (x, y) => {
      dot.style.left = `${x - 14}px`;
      dot.style.top = `${y - 14}px`;
      dot.style.opacity = "1";
      dot.style.transform = "scale(1.2)";
      setTimeout(() => {
        dot.style.opacity = "0";
        dot.style.transform = "scale(0.5)";
      }, 300);
    };
  });
}

async function animatedClick(page, selectorOrElement) {
  let el = typeof selectorOrElement === "string" ? await page.$(selectorOrElement) : selectorOrElement;
  if (!el) return;
  const box = await el.boundingBox();
  if (box) {
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.evaluate(({ x, y }) => window.showClickAt && window.showClickAt(x, y), { x, y });
  }
  await el.click();
}

async function reshootScreenshots() {
  console.log("=== RE-SHOOTING SCREENSHOTS 06, 07, 09, 10, 11 ===");
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });

  const tasks = [
    {
      name: "06-adhkar-card-play",
      url: `${baseUrl}/adhkar/morning`,
      async prepare(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1000);
        // Scroll to card 1 so the Play button is prominently visible
        const card = await page.$("button[aria-label*='Play ']");
        if (card) await card.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
      }
    },
    {
      name: "07-adhkar-counter",
      url: `${baseUrl}/adhkar/after-salah`,
      async prepare(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1000);
        // Find Tasbih 33 times card
        const tapBtn = await page.$("button[aria-label*='Tap counter for Tasbih']");
        if (tapBtn) {
          await tapBtn.scrollIntoViewIfNeeded();
          for (let i = 0; i < 12; i++) {
            await tapBtn.click();
            await page.waitForTimeout(50);
          }
          await page.waitForTimeout(600);
        }
      }
    },
    {
      name: "09-planner-today",
      url: `${baseUrl}/planner`,
      async prepare(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1500);
      }
    },
    {
      name: "10-planner-rating",
      url: `${baseUrl}/planner`,
      async prepare(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(1500);
        // Click Rate on a Sabqi or Manzil unit
        const rateBtn = await page.$("button:has-text('Rate')");
        if (rateBtn) {
          await rateBtn.click();
          await page.waitForTimeout(800);
        }
      }
    },
    {
      name: "11-planner-progress",
      url: `${baseUrl}/planner/progress`,
      async prepare(page) {
        await page.waitForSelector("main");
        await page.waitForTimeout(2000);
      }
    }
  ];

  for (const t of tasks) {
    console.log(`Capturing: ${t.name}...`);
    // Desktop
    {
      const context = await browser.newContext({
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 2,
        colorScheme: "dark"
      });
      const page = await context.newPage();
      await setupPageContext(page);
      await page.goto(t.url, { waitUntil: "domcontentloaded" });
      await cleanOverlays(page);
      await t.prepare(page);
      await cleanOverlays(page);
      await page.screenshot({ path: path.join(screensDir, `${t.name}-desktop.png`) });
      await context.close();
    }

    // Mobile
    {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: "dark"
      });
      const page = await context.newPage();
      await setupPageContext(page);
      await page.goto(t.url, { waitUntil: "domcontentloaded" });
      await cleanOverlays(page);
      await t.prepare(page);
      await cleanOverlays(page);
      await page.screenshot({ path: path.join(screensDir, `${t.name}-mobile.png`) });
      await context.close();
    }
  }

  await browser.close();
  console.log("Screenshots 06, 07, 09, 10, 11 re-captured!");
}

async function recordCleanVideos() {
  console.log("\n=== RE-RECORDING 4 PROMO VIDEOS (10s @ 30fps with visible taps, no blank start) ===");
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });

  const videoSpecs = [
    {
      name: "video-01-adhkar-counter",
      url: `${baseUrl}/adhkar/after-salah`,
      async action(page) {
        await injectClickHelper(page);
        const tapBtn = await page.$("button[aria-label*='Tap counter for Tasbih']");
        if (tapBtn) {
          await tapBtn.scrollIntoViewIfNeeded();
          await page.waitForTimeout(1000);
          for (let i = 1; i <= 12; i++) {
            await animatedClick(page, tapBtn);
            await page.waitForTimeout(500); // 12 * 500ms = 6s
          }
          await page.waitForTimeout(3000);
        }
      }
    },
    {
      name: "video-02-adhkar-audio-play",
      url: `${baseUrl}/adhkar/morning`,
      async action(page) {
        await injectClickHelper(page);
        const playBtn = await page.$("button[aria-label*='Play ']");
        if (playBtn) {
          await playBtn.scrollIntoViewIfNeeded();
          await page.waitForTimeout(1500);
          await animatedClick(page, playBtn);
          await page.waitForTimeout(7500);
        }
      }
    },
    {
      name: "video-03-mushaf-open",
      url: `${baseUrl}/quran`,
      async action(page) {
        await injectClickHelper(page);
        await page.waitForTimeout(1500);
        // Click on the Mushaf link in navigation or page
        const mushafLink = await page.$("a[href*='/mushaf/']");
        if (mushafLink) {
          await animatedClick(page, mushafLink);
        } else {
          await page.goto(`${baseUrl}/mushaf/1`, { waitUntil: "domcontentloaded" });
        }
        await cleanOverlays(page);
        await page.waitForTimeout(7500);
      }
    },
    {
      name: "video-04-planner-task-tick",
      url: `${baseUrl}/planner`,
      async action(page) {
        await injectClickHelper(page);
        await page.waitForTimeout(1500);
        const rateBtn = await page.$("button:has-text('Rate')");
        if (rateBtn) {
          await animatedClick(page, rateBtn);
          await page.waitForTimeout(2000);
          const strongBtn = await page.$("button:has-text('Strong ⭐'), button:has-text('Strong')");
          if (strongBtn) {
            await animatedClick(page, strongBtn);
            await page.waitForTimeout(4500);
          }
        }
      }
    }
  ];

  for (const vs of videoSpecs) {
    console.log(`Recording ${vs.name}...`);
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
    await setupPageContext(page);

    // Navigate and ensure DOM is completely ready BEFORE action starts
    await page.goto(vs.url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main");
    await cleanOverlays(page);

    await vs.action(page);

    await page.close();
    await context.close();

    const webmFiles = fs.readdirSync(tempVideosDir).filter(f => f.endsWith(".webm"));
    if (webmFiles.length > 0) {
      const latestWebm = path.join(tempVideosDir, webmFiles[0]);
      const targetMp4 = path.join(screensDir, `${vs.name}.mp4`);

      console.log(`Transcoding ${vs.name}.mp4 to 30 fps via FFmpeg...`);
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
        console.log(`Created: ${targetMp4}`);
        fs.unlinkSync(latestWebm);
      } catch (e) {
        console.error(`FFmpeg error on ${vs.name}:`, e.message);
      }
    }
  }

  await browser.close();
  console.log("All 4 videos re-recorded successfully!");
}

async function run() {
  await reshootScreenshots();
  await recordCleanVideos();
}

run().catch(console.error);
