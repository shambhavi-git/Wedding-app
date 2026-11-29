// Captures design-preview screenshots on phone and laptop sizes and reports page errors.
// Usage: node scripts/screenshots.mjs <baseUrl> <outDir>
import { chromium, devices } from "@playwright/test";

const [base = "http://localhost:3100", out = "screenshots"] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [];

const phone = await browser.newContext({ ...devices["Pixel 7"] });
const p = await phone.newPage();
p.on("pageerror", (e) => errors.push(`phone: ${e}`));
p.on("console", (m) => m.type() === "error" && errors.push(`phone console: ${m.text()}`));
await p.goto(base);
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/phone-intro.png` });
await p.waitForTimeout(3500);

for (const theme of ["Rajputana", "Mehendi"]) {
  await p.getByRole("radio", { name: theme }).click();
  await p.getByLabel("Main").getByRole("button", { name: "Home", exact: true }).click();
  await p.waitForTimeout(2600);
  await p.screenshot({ path: `${out}/phone-${theme}-home.png` });
  for (const [btn, name] of [["Plan", "itinerary"], ["Menu", "menu"], ["Gallery", "gallery"]]) {
    await p.getByLabel("Main").getByRole("button", { name: btn, exact: true }).click();
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/phone-${theme}-${name}.png`, fullPage: true });
  }
}

const laptop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const l = await laptop.newPage();
l.on("pageerror", (e) => errors.push(`laptop: ${e}`));
await l.goto(base);
await l.waitForTimeout(5500);
await l.screenshot({ path: `${out}/laptop.png` });

await browser.close();
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "No page errors");
