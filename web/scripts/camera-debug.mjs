// Camera check: as a guest on a phone-sized browser with a fake camera, open
// the in-app camera, take photos, and confirm they reach the gallery.
// Usage: node scripts/camera-debug.mjs http://localhost:3100
import { chromium, devices } from "playwright";

const base = process.argv[2] ?? "http://localhost:3100";
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ctx = await browser.newContext({ ...devices[process.env.DEVICE ?? "Pixel 7"], permissions: ["camera"] });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const api = (path, body, method = "POST") =>
  page.evaluate(async ([p, b, m]) => {
    const r = await fetch(p, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) };
  }, [path, body, method]);

await page.goto(base + "/signin");
const email = `cam-${Date.now()}@example.com`;
await api("/api/auth/otp", { email });
await api("/api/auth/verify", { email, code: "123456", profile: { fullName: "Cam Test", email } });
const W = (await api("/api/weddings", { coupleOne: "Asha", coupleTwo: "Vikram", displayName: "Asha" })).json.id;
await api(`/api/w/${W}/test-pack`, { pack: "shahi" });
const now = Date.now();
await api(`/api/w/${W}/functions`, { name: "Sangeet", startsAt: new Date(now - 3600e3).toISOString(), endsAt: new Date(now + 3600e3).toISOString() });

await page.goto(`${base}/w/${W}`);
await page.waitForTimeout(2500);
await page.getByRole("button", { name: "Camera" }).click();
await page.waitForFunction(() => { const v = document.querySelector("video"); return v && v.videoWidth > 0; }, null, { timeout: 15000 });
const shutter = page.getByRole("button", { name: "Take photo" });
for (let i = 0; i < 4; i++) {
  const box = await shutter.boundingBox();
  const state = await shutter.evaluate((el) => ({ disabled: el.disabled, cls: el.className.slice(0, 60), anim: getComputedStyle(el).animationName, transform: getComputedStyle(el).transform }));
  console.log("shutter", JSON.stringify(box), JSON.stringify(state));
  await page.waitForTimeout(250);
}
const top = await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.getAttribute("aria-label") === "Take photo");
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return el ? `${el.tagName}.${String(el.className).slice(0, 80)} aria=${el.getAttribute("aria-label")}` : "none";
});
console.log("element on top of the shutter:", top);
await page.screenshot({ path: process.argv[3] ?? "camera-debug.png" });
await page.evaluate(() => {
  window.__frames = 0; window.__long = []; window.__maxGap = 0; let last = performance.now();
  const loop = (t) => { window.__frames++; window.__maxGap = Math.max(window.__maxGap, t - last); last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: "longtask" });
});
try {
  await shutter.click({ timeout: 5000 });
  console.log("click ok");
  await page.waitForTimeout(3000);
  console.log("in 3s after tap:", JSON.stringify(await page.evaluate(() => ({ frames: window.__frames, longestFrameGapMs: Math.round(window.__maxGap), longTasksMs: window.__long.slice(0, 12) }))));
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(200);
    const st = await shutter.evaluate((el) => ({ disabled: el.disabled, box: JSON.stringify(el.getBoundingClientRect()) }));
    const topEl = await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.getAttribute("aria-label") === "Take photo"); const r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el ? `${el.tagName}.${String(el.className).slice(0, 70)}` : "none"; });
    console.log("after tap", JSON.stringify(st), "top:", topEl);
  }
  await shutter.click({ timeout: 5000 });
  console.log("second click ok");
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(1000);
    const pill = await page.locator("[aria-live=polite]").allTextContents();
    const list = await api(`/api/w/${W}/media`, undefined, "GET");
    console.log(`${i + 1}s`, "on screen:", JSON.stringify(pill.filter(Boolean)), "| in gallery:", list.json?.items?.length, list.json?.items?.map((x) => x.status).join(","));
    if (list.json?.items?.length >= 2) break;
  }
} catch (e) {
  console.log("click failed:", e.message.split("\n")[0]);
}
console.log("errors:", errors.slice(0, 5));
await browser.close();
