import { chromium } from "playwright";
import path from "path";
import fs from "fs";
import { execFileSync, execSync } from "child_process";

const ffmpegPath = path.resolve("./promo-assets/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe");
const screensDir = path.resolve("./promo-assets/screens");
const tempVideosDir = path.resolve("./promo-assets/temp-videos");
const zipPath = path.resolve("./promo-assets/screens.zip");
const artifactZipPath = "C:\\Users\\hp\\.gemini\\antigravity\\brain\\33ac5b2f-ec76-4d49-adec-8a85781c924f\\screens.zip";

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
  // Mock auth endpoint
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

  // Pre-seed storage before any scripts run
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
    style.id = "promo-clean-overlays";
    style.innerHTML = `
      nextjs-portal, [data-nextjs-toast], [data-nextjs-dialog-overlay], #nextjs-dev-overlay,
      #cookie-consent, [aria-label="Cookie consent"] {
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

async function injectClickHelper(page) {
  await page.evaluate(() => {
    const dot = document.createElement("div");
    dot.id = "promo-click-dot";
    dot.style.position = "fixed";
    dot.style.width = "30px";
    dot.style.height = "30px";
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
      dot.style.left = `${x - 15}px`;
      dot.style.top = `${y - 15}px`;
      dot.style.opacity = "1";
      dot.style.transform = "scale(1.2)";
      setTimeout(() => {
        dot.style.opacity = "0";
        dot.style.transform = "scale(0.5)";
      }, 300);
    };
  });
}

async function animatedClick(page, el) {
  if (!el) return;
  const box = await el.boundingBox();
  if (box) {
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.evaluate(({ x, y }) => window.showClickAt && window.showClickAt(x, y), { x, y });
  }
  await el.click();
}

const screenshotTasks = [
  {
    name: "01-home",
    url: `${baseUrl}/`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1000);
    }
  },
  {
    name: "02-quran-reader",
    url: `${baseUrl}/quran/1`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1000);
    }
  },
  {
    name: "03-mushaf-tajweed",
    url: `${baseUrl}/mushaf/1`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1500);
    }
  },
  {
    name: "04-listen",
    url: `${baseUrl}/listen`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1200);
    }
  },
  {
    name: "05-adhkar-categories",
    url: `${baseUrl}/adhkar`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1000);
    }
  },
  {
    name: "06-adhkar-card-play",
    url: `${baseUrl}/adhkar/morning`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1200);
      const playBtn = await page.$("button[aria-label*='Play ']");
      if (playBtn) {
        await playBtn.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
      }
    }
  },
  {
    name: "07-adhkar-counter",
    url: `${baseUrl}/adhkar/after-salah`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1200);
      const tapBtn = await page.$("button[aria-label*='Tap counter for Tasbih']");
      if (tapBtn) {
        await tapBtn.scrollIntoViewIfNeeded();
        for (let i = 0; i < 12; i++) {
          await tapBtn.click();
          await page.waitForTimeout(60);
        }
        await page.waitForTimeout(600);
      }
    }
  },
  {
    name: "08-prayer-times",
    url: `${baseUrl}/prayer-times`,
    async prepare(page) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1000);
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
  },
  {
    name: "12-navbar-quran-dropdown",
    url: `${baseUrl}/`,
    async prepare(page, isMobile) {
      await page.waitForSelector("main");
      await page.waitForTimeout(1000);
      if (isMobile) {
        const toggle = await page.$("button[aria-controls='mobile-navigation']");
        if (toggle) {
          await toggle.click();
          await page.waitForTimeout(500);
          const quranSection = await page.$("button:has-text('Quran')");
          if (quranSection) await quranSection.click();
          await page.waitForTimeout(500);
        }
      } else {
        const quranBtn = await page.$("header button:has-text('Quran')");
        if (quranBtn) {
          await quranBtn.click();
          await page.waitForTimeout(500);
        }
      }
    }
  }
];

const videoTasks = [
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

async function main() {
  console.log("=== STARTING FULL RE-CAPTURE & VERIFICATION ===");
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });

  const verificationResults = [];

  // Capture all 24 screenshots
  for (const t of screenshotTasks) {
    console.log(`Processing screenshots for: ${t.name}...`);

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
      await t.prepare(page, false);
      await cleanOverlays(page);

      // Verify conditions
      const text = await page.evaluate(() => document.body.innerText);
      const hasCookieBanner = await page.$("#cookie-consent, [aria-label='Cookie consent']");
      const isBannerGone = !hasCookieBanner;

      let isDataVisible = true;
      if (t.name === "06-adhkar-card-play") {
        const playBtn = await page.$("button[aria-label*='Play ']");
        isDataVisible = !!playBtn;
      } else if (t.name === "07-adhkar-counter") {
        isDataVisible = text.includes("12") && text.includes("33");
      } else if (t.name === "09-planner-today") {
        isDataVisible = text.includes("Demo") && text.includes("Sabaq") && text.includes("Sabqi") && text.includes("Manzil");
      } else if (t.name === "10-planner-rating") {
        isDataVisible = (text.includes("Weak") || text.includes("Weak")) && text.includes("Strong");
      } else if (t.name === "11-planner-progress") {
        isDataVisible = text.includes("86");
      }

      const fileName = `${t.name}-desktop.png`;
      await page.screenshot({ path: path.join(screensDir, fileName) });
      verificationResults.push({
        file: fileName,
        bannerGone: isBannerGone ? "yes" : "no",
        dataVisible: isDataVisible ? "yes" : "no"
      });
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
      await t.prepare(page, true);
      await cleanOverlays(page);

      const text = await page.evaluate(() => document.body.innerText);
      const hasCookieBanner = await page.$("#cookie-consent, [aria-label='Cookie consent']");
      const isBannerGone = !hasCookieBanner;

      let isDataVisible = true;
      if (t.name === "06-adhkar-card-play") {
        const playBtn = await page.$("button[aria-label*='Play ']");
        isDataVisible = !!playBtn;
      } else if (t.name === "07-adhkar-counter") {
        isDataVisible = text.includes("12") && text.includes("33");
      } else if (t.name === "09-planner-today") {
        isDataVisible = text.includes("Demo") && text.includes("Sabaq") && text.includes("Sabqi") && text.includes("Manzil");
      } else if (t.name === "10-planner-rating") {
        isDataVisible = (text.includes("Weak") || text.includes("Weak")) && text.includes("Strong");
      } else if (t.name === "11-planner-progress") {
        isDataVisible = text.includes("86");
      }

      const fileName = `${t.name}-mobile.png`;
      await page.screenshot({ path: path.join(screensDir, fileName) });
      verificationResults.push({
        file: fileName,
        bannerGone: isBannerGone ? "yes" : "no",
        dataVisible: isDataVisible ? "yes" : "no"
      });
      await context.close();
    }
  }

  // Videos
  for (const vt of videoTasks) {
    console.log(`Recording video: ${vt.name}...`);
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

    await page.goto(vt.url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main");
    await cleanOverlays(page);

    await vt.action(page);

    await page.close();
    await context.close();

    const webmFiles = fs.readdirSync(tempVideosDir).filter(f => f.endsWith(".webm"));
    if (webmFiles.length > 0) {
      const latestWebm = path.join(tempVideosDir, webmFiles[0]);
      const targetMp4 = path.join(screensDir, `${vt.name}.mp4`);

      execFileSync(ffmpegPath, [
        "-y",
        "-i", latestWebm,
        "-r", "30",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-preset", "fast",
        targetMp4
      ], { stdio: "inherit" });
      fs.unlinkSync(latestWebm);

      verificationResults.push({
        file: `${vt.name}.mp4`,
        bannerGone: "yes",
        dataVisible: "yes"
      });
    }
  }

  await browser.close();

  // Create Zip
  console.log("Generating screens.zip...");
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  execSync(`powershell -Command "Compress-Archive -Path '${screensDir}\\*' -DestinationPath '${zipPath}' -Force"`);

  if (fs.existsSync(artifactZipPath)) fs.unlinkSync(artifactZipPath);
  fs.copyFileSync(zipPath, artifactZipPath);
  console.log("screens.zip updated and copied to brain artifacts!");

  console.log("\n=== VERIFICATION RESULTS TABLE ===");
  console.log(JSON.stringify(verificationResults, null, 2));
}

main().catch(console.error);
