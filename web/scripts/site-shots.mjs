// Screenshots of the public website on phones, in both looks: the look
// chooser, the landing page (full), the product tour mid-animation and the
// sign-in code step. Usage: node scripts/site-shots.mjs http://localhost:3100 out-dir
import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3100", out = "site-shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const errors = [];
const browser = await chromium.launch();

for (const [dev, tag] of [["iPhone 13", "iphone"], ["Pixel 7", "pixel"]]) {
  for (const look of ["royal", "blossom"]) {
    const ctx = await browser.newContext({ ...devices[dev] });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${tag}/${look} pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !/favicon|status of 40[134]/.test(m.text()) && errors.push(`${tag}/${look} console: ${m.text()}`));
    const name = (s) => `${out}/${tag}-${look}-${s}.png`;

    await page.goto(base);
    const dialog = page.getByRole("dialog", { name: "Choose your look" });
    await dialog.waitFor({ timeout: 10000 });
    if (look === "blossom") await page.getByRole("radio", { name: /^Blossom/ }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: name("01-chooser") });
    await page.getByRole("button", { name: look === "blossom" ? "Choose Blossom" : "Choose Royal" }).click();
    await dialog.waitFor({ state: "detached" });
    const theme = await page.evaluate(() => document.documentElement.dataset.theme ?? "royal");
    if (theme !== look) errors.push(`${tag}/${look}: page look is ${theme}`);
    await page.waitForTimeout(600);
    await page.screenshot({ path: name("02-hero") });
    await page.screenshot({ path: name("03-landing-full"), fullPage: true });

    // The tour, a few seconds into a few scenes.
    const tour = page.locator("#tour");
    await tour.scrollIntoViewIfNeeded();
    await page.locator(".tour").scrollIntoViewIfNeeded();
    for (const [i, wait] of [[0, 3200], [1, 2600], [2, 2200], [3, 2000], [4, 2000], [5, 2200], [6, 2600], [7, 3600], [8, 3400], [9, 2400], [10, 5400]]) {
      await page.getByRole("button", { name: /^Show:/ }).nth(i).click();
      await page.waitForTimeout(wait);
      await page.locator(".tour").screenshot({ path: name(`04-tour-${String(i + 1).padStart(2, "0")}`) });
    }

    // Reloading keeps the look, without asking again.
    await page.reload();
    await page.waitForTimeout(1500);
    if (await dialog.count()) errors.push(`${tag}/${look}: chooser shown again after reload`);
    const again = await page.evaluate(() => document.getElementById("jh-site")?.dataset.theme ?? "royal");
    if (again !== look) errors.push(`${tag}/${look}: look lost after reload (${again})`);

    // Sign-in, code step.
    await page.goto(`${base}/signin`);
    await page.getByLabel("Email").fill("asha.sharma.longname@example.com");
    await page.getByRole("button", { name: "Send my code" }).click();
    await page.getByLabel("Your code").waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: name("05-signin-code") });

    // Sign-up first step.
    await page.goto(`${base}/start`);
    await page.getByLabel("Your full name").waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: name("06-start") });
    await ctx.close();
  }
}

// Reduced motion: the tour becomes a storyboard.
const rctx = await browser.newContext({ ...devices["iPhone 13"], reducedMotion: "reduce" });
const r = await rctx.newPage();
await r.addInitScript(() => localStorage.setItem("jh:look", "royal"));
await r.goto(base);
await r.locator("#tour").scrollIntoViewIfNeeded();
await r.waitForTimeout(800);
await r.locator("#tour").screenshot({ path: `${out}/reduced-tour.png` });
await rctx.close();

await browser.close();
if (errors.length) {
  console.log("\nPROBLEMS:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("\nSite shots done. No page errors.");
