import { chromium } from "playwright";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const screensDir = path.join(__dirname, "screens");
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function check() {
  const files = [
    "01-home-desktop.png",
    "01-home-mobile.png",
    "02-quran-reader-desktop.png",
    "02-quran-reader-mobile.png",
    "03-mushaf-tajweed-desktop.png",
    "03-mushaf-tajweed-mobile.png",
    "04-listen-desktop.png",
    "04-listen-mobile.png",
    "05-adhkar-categories-desktop.png",
    "05-adhkar-categories-mobile.png",
    "06-adhkar-card-play-desktop.png",
    "06-adhkar-card-play-mobile.png",
    "07-adhkar-counter-desktop.png",
    "07-adhkar-counter-mobile.png",
    "08-prayer-times-desktop.png",
    "08-prayer-times-mobile.png",
    "09-planner-today-desktop.png",
    "09-planner-today-mobile.png",
    "10-planner-rating-desktop.png",
    "10-planner-rating-mobile.png",
    "11-planner-progress-desktop.png",
    "11-planner-progress-mobile.png",
    "12-navbar-quran-dropdown-desktop.png",
    "12-navbar-quran-dropdown-mobile.png",
    "video-01-adhkar-counter.mp4",
    "video-02-adhkar-audio-play.mp4",
    "video-03-mushaf-open.mp4",
    "video-04-planner-task-tick.mp4"
  ];

  console.log("=== FILE VERIFICATION AUDIT ===");
  for (const f of files) {
    const fullPath = path.join(screensDir, f);
    if (!fs.existsSync(fullPath)) {
      console.log(`${f} -> MISSING`);
      continue;
    }
    const stat = fs.statSync(fullPath);
    console.log(`${f} -> EXISTS (${(stat.size / 1024).toFixed(1)} KB)`);
  }
}

check().catch(console.error);
