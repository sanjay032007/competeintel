import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.DEMO_URL || "http://localhost:3000/interactup";
const OUT_DIR = path.resolve("public/interactup/demo");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function smoothScrollTo(page, y, durationMs = 1200) {
  await page.evaluate(
    async ({ targetY, dur }) => {
      const startY = window.scrollY;
      const dist = targetY - startY;
      const start = performance.now();
      await new Promise((resolve) => {
        function step(now) {
          const t = Math.min(1, (now - start) / dur);
          const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          window.scrollTo(0, startY + dist * ease);
          if (t < 1) requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });
    },
    { targetY: y, dur: durationMs }
  );
}

const run = async () => {
  console.log("Launching Chromium to record InteractUp demo from:", BASE_URL);
  let browser;
  try {
    browser = await chromium.launch({ headless: true, channel: "chrome" });
  } catch {
    browser = await chromium.launch({ headless: true, channel: "msedge" });
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: {
      dir: OUT_DIR,
      size: { width: 1440, height: 900 },
    },
  });

  const page = await context.newPage();
  const video = page.video();

  await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForTimeout(2400);

  // 1. Hero carousel next slide & back
  const nextBtn = page.getByRole("button", { name: "Next slide" });
  if (await nextBtn.isVisible()) {
    await nextBtn.click();
    await page.waitForTimeout(1800);
    await page.getByRole("button", { name: "Previous slide" }).click();
    await page.waitForTimeout(1400);
  }

  // 2. Scroll to About
  const aboutY = await page.locator("#about").evaluate((el) => el.offsetTop - 70);
  await smoothScrollTo(page, aboutY, 1300);
  await page.waitForTimeout(2000);

  // 3. Scroll to Programs & open Learn More modal
  const progY = await page.locator("#programs").evaluate((el) => el.offsetTop - 70);
  await smoothScrollTo(page, progY, 1300);
  await page.waitForTimeout(1400);
  const learnMore = page.getByRole("button", { name: "Learn More" }).first();
  if (await learnMore.isVisible()) {
    await learnMore.click();
    await page.waitForTimeout(1800);
    const closeBtn = page.getByRole("button", { name: "Close", exact: true });
    if (await closeBtn.isVisible()) await closeBtn.click();
    await page.waitForTimeout(700);
  }

  // 4. Scroll to Opportunities & test category filtering
  const oppY = await page.locator("#opportunities").evaluate((el) => el.offsetTop - 70);
  await smoothScrollTo(page, oppY, 1300);
  await page.waitForTimeout(1200);
  await page.getByRole("tab", { name: "Competitions" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("tab", { name: "Workshops & Events" }).click();
  await page.waitForTimeout(1400);
  await page.getByRole("tab", { name: "All" }).click();
  await page.waitForTimeout(1100);

  // 5. Scroll to 3D Campus Network & click interactive pillars
  const netY = await page.locator("#campus-network").evaluate((el) => el.offsetTop - 70);
  await smoothScrollTo(page, netY, 1400);
  await page.waitForTimeout(2200);
  const box = await page.locator(".iu-network-canvas").boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.45, { steps: 18 });
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.52, { steps: 18 });
    await page.waitForTimeout(600);
  }
  await page.getByRole("button", { name: "Campus Chapters" }).click();
  await page.waitForTimeout(1600);
  await page.getByRole("button", { name: "Connect Circles" }).click();
  await page.waitForTimeout(1600);
  await page.getByRole("button", { name: "International Delegations" }).click();
  await page.waitForTimeout(1500);

  // 6. Scroll to Partners, Stories, Final CTA & Footer
  const partnersY = await page.locator("#partners").evaluate((el) => el.offsetTop - 70);
  await smoothScrollTo(page, partnersY, 1300);
  await page.waitForTimeout(1500);

  const docH = await page.evaluate(() => document.documentElement.scrollHeight);
  await smoothScrollTo(page, docH, 2400);
  await page.waitForTimeout(2500);

  await context.close();
  const savedPath = await video.path();
  const finalPath = path.join(OUT_DIR, "interactup-nexus-demo.webm");
  fs.renameSync(savedPath, finalPath);
  await browser.close();
  console.log("DEMO_VIDEO_SAVED:", finalPath);
};

run().catch((err) => {
  console.error("Demo recording failed:", err);
  process.exit(1);
});
