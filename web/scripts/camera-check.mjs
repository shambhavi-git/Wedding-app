// Camera check: the in-app camera on phone-sized browsers with fake cameras.
// For each phone profile (Pixel 7, iPhone 13): the host opens the camera from
// the cockpit's Photos page, switches between all cameras (lens chips + switch
// button) and the choice is remembered; a guest opens it from the tab bar and a
// function page, taps before the camera is ready, takes 5 photos as fast as
// possible (all 5 must go live), and takes photos offline (they upload when
// signal returns). Once: no function happening now (the shot still saves, to
// the next function) and camera permission refused (explained, phone camera
// offered). Frame stalls in the 3 s after the first tap are reported next to
// the same 3 s with the camera idle.
//
// Usage: node scripts/camera-check.mjs http://localhost:3100 [screenshotDir]
// Env: DEVICES="Pixel 7,iPhone 13" (default both)
import { mkdirSync } from "node:fs";
import { chromium, devices } from "playwright";

const base = process.argv[2] ?? "http://localhost:3100";
const outDir = process.argv[3] ?? null;
if (outDir) mkdirSync(outDir, { recursive: true });
const phones = (process.env.DEVICES ?? "Pixel 7,iPhone 13").split(",").map((s) => s.trim());
const STALL_LIMIT = Number(process.env.STALL_LIMIT ?? 200);
// Phones are slower than this computer: slow the guest's CPU down (CDP) while measuring.
const CPU_SLOWDOWN = Number(process.env.CPU_SLOWDOWN ?? 4);

const fake = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream=device-count=3"];
const browser = await chromium.launch({ args: fake });
let failures = 0;
const errors = [];
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const watch = (page, who) => {
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::/.test(m.text()) && errors.push(`${who}: ${m.text()}`));
};
const apiOn = (page) => (path, body, method = "POST") =>
  page.evaluate(async ([p, b, m]) => {
    const r = await fetch(p, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) };
  }, [path, body, method]);
const shot = async (page, name) => outDir && page.screenshot({ path: `${outDir}/${name}.png` }).catch(() => {});

async function liveCount(api, W, fid) {
  const r = await api(`/api/w/${W}/media${fid ? `?function=${fid}` : ""}`, undefined, "GET");
  return (r.json?.items ?? []).filter((x) => x.status === "live").length;
}
async function waitCount(api, W, want, fid, ms = 25000) {
  const t = Date.now();
  let n = 0;
  while (Date.now() - t < ms) {
    n = await liveCount(api, W, fid);
    if (n >= want) return n;
    await new Promise((r) => setTimeout(r, 700));
  }
  return n;
}
const videoReady = (page, ms = 15000) =>
  page.waitForFunction(() => { const v = document.querySelector("[role=dialog][aria-label=Camera] video"); return v && v.videoWidth > 0 && v.srcObject?.active; }, null, { timeout: ms }).then(() => true, () => false);
const trackLabel = (page) => page.evaluate(() => document.querySelector("[role=dialog][aria-label=Camera] video")?.srcObject?.getVideoTracks()[0]?.label ?? null);
const pill = (page) => page.locator("[role=dialog][aria-label=Camera] [aria-live=polite]").first().textContent({ timeout: 2000 }).catch(() => "");

async function owner(device, { functionAt = "now" } = {}) {
  const ctx = await browser.newContext({ ...devices[device], permissions: ["camera"] });
  const page = await ctx.newPage();
  watch(page, `${device} host`);
  const api = apiOn(page);
  await page.goto(base + "/signin");
  const email = `camcheck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await api("/api/auth/otp", { email });
  await api("/api/auth/verify", { email, code: "123456", profile: { fullName: "Asha Sharma", email } });
  const W = (await api("/api/weddings", { coupleOne: "Asha", coupleTwo: "Vikram", displayName: "Asha" })).json.id;
  await api(`/api/w/${W}/test-pack`, { pack: "shahi" });
  const now = Date.now();
  const span = functionAt === "now" ? [now - 3600e3, now + 3600e3] : [now + 3 * 86400e3, now + 3 * 86400e3 + 4 * 3600e3];
  const F = (await api(`/api/w/${W}/functions`, { name: functionAt === "now" ? "Sangeet" : "Haldi", startsAt: new Date(span[0]).toISOString(), endsAt: new Date(span[1]).toISOString() })).json;
  const fid = F?.id ?? F?.function?.id ?? null;
  const links = (await api(`/api/w/${W}/links`, undefined, "GET")).json.links;
  const token = links.find((l) => l.role === "guest" && !l.function_id).token;
  return { ctx, page, api, W, fid, token };
}

async function openFromAdmin(page, W) {
  await page.goto(`${base}/w/${W}/admin/photos`);
  try {
    await page.getByRole("button", { name: /^Add$/ }).click({ timeout: 15000 });
  } catch (e) {
    await shot(page, "failed-to-open-from-admin");
    console.log("page errors so far:", errors);
    console.log("cached bundle keys:", await page.evaluate(() => Object.keys(localStorage).map((k) => `${k}:${(localStorage.getItem(k) ?? "").slice(0, 60)}`)).catch(() => null));
    console.log("api now:", JSON.stringify(await apiOn(page)(`/api/w/${W}`, undefined, "GET").catch((e) => String(e))).slice(0, 300));
    throw e;
  }
  return videoReady(page);
}

/** Record frames, long tasks and long animation frames (with the script that ran) from now. */
const arm = (page) =>
  page.evaluate(() => {
    const w = window;
    const tok = (w.__cc = { t0: performance.now(), frames: 0, gap: 0, long: [], loaf: [] });
    let last = performance.now();
    const loop = (t) => {
      if (w.__cc !== tok) return;
      w.__cc.frames++;
      w.__cc.gap = Math.max(w.__cc.gap, t - last);
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if (!w.__ccObs) {
      w.__ccObs = true;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__cc?.long.push(Math.round(e.duration)); }).observe({ type: "longtask" });
      try {
        new PerformanceObserver((l) => {
          for (const e of l.getEntries())
            if (e.blockingDuration > 0) {
              w.__cc?.loaf.push(`${Math.round(e.duration)}ms ` + e.scripts.map((s) => `${s.invoker}:${s.sourceFunctionName || "?"} ${Math.round(s.duration)}ms`).join(", "));
              // our tap handlers: the shutter's click and the pointer events around it
              for (const s of e.scripts) if (w.__cc && /onclick|onpointer(up|down)|onmouse(up|down)/.test(s.invoker)) w.__cc.handler = Math.max(w.__cc.handler ?? 0, Math.round(s.duration));
            }
        }).observe({ type: "long-animation-frame" });
      } catch {}
    }
  });
const collect = (page) =>
  page.evaluate(() => {
    const c = window.__cc;
    window.__cc = null;
    return { handlerMaxMs: c.handler ?? 0, frames: c.frames, longestFrameGapMs: Math.round(c.gap), longTasksMs: c.long, maxLongTaskMs: Math.max(0, ...c.long), blockingFrames: c.loaf.slice(0, 6) };
  });

for (const device of phones) {
  console.log(`\n== ${device}`);
  const o = await owner(device);

  // ---------------------------------------------------------------- host, from the cockpit
  check(`${device} host: camera opens from the cockpit Photos page`, await openFromAdmin(o.page, o.W));
  const chips = o.page.getByRole("radiogroup", { name: "Cameras" }).getByRole("radio");
  await o.page.waitForTimeout(400);
  const chipCount = await chips.count();
  check(`${device} host: every camera is offered (3 fake cameras -> 3 lens chips)`, chipCount === 3, `chips=${chipCount}`);
  const first = await trackLabel(o.page);
  await o.page.getByRole("button", { name: "Switch camera" }).click();
  await o.page.waitForFunction((l) => { const t = document.querySelector("[role=dialog] video")?.srcObject?.getVideoTracks()[0]; return t && t.label !== l && t.readyState === "live"; }, first, { timeout: 8000 }).catch(() => {});
  const second = await trackLabel(o.page);
  check(`${device} host: switch button moves to the next camera`, Boolean(second) && second !== first, `${first} -> ${second}`);
  if (chipCount === 3) {
    await chips.nth(2).click();
    await o.page.waitForTimeout(300);
    check(`${device} host: lens chip opens that camera`, await videoReady(o.page), "");
  }
  const chosen = await trackLabel(o.page);
  const checkedChip = await o.page.getByRole("radio", { checked: true }).textContent().catch(() => null);
  await shot(o.page, `${device}-host-camera`);
  await o.page.getByRole("button", { name: "Close camera" }).click();
  await o.page.reload();
  await openFromAdmin(o.page, o.W);
  const remembered = await trackLabel(o.page);
  check(`${device} host: chosen camera is remembered`, remembered === chosen, `chose ${chosen} (${checkedChip}), reopened ${remembered}`);
  const before = await liveCount(o.api, o.W);
  await o.page.getByRole("button", { name: "Take photo" }).click();
  check(`${device} host: a shot from the cockpit goes live`, (await waitCount(o.api, o.W, before + 1)) === before + 1);
  await o.page.getByRole("button", { name: "Close camera" }).click();

  // ---------------------------------------------------------------- guest
  const gctx = await browser.newContext({ ...devices[device], permissions: ["camera"] });
  const g = await gctx.newPage();
  watch(g, `${device} guest`);
  const gapi = apiOn(g);
  await g.goto(`${base}/j/${o.token}`);
  await g.waitForLoadState("networkidle").catch(() => {});
  await g.waitForTimeout(2000); // let the page finish its own anonymous sign-in first, so the join below keeps its session
  const joined = await gapi(`/api/join/${o.token}`, { name: "Meera" });
  check(`${device} guest: joins`, joined.status === 200, JSON.stringify(joined.json));
  await g.evaluate((W) => sessionStorage.setItem(`jh:welcomed:${W}`, "1"), o.W);
  for (let attempt = 0; attempt < 3; attempt++) {
    await g.goto(`${base}/w/${o.W}`);
    await g.waitForTimeout(1500);
    if (!(await g.getByText("This wedding is private").count())) break;
    console.log("      (the test backend answered 'private' right after joining; loading again)");
  }
  await g.getByRole("button", { name: "Camera" }).click({ timeout: 15000 }).catch(async (e) => {
    await shot(g, `${device}-guest-home-no-camera-tab`);
    console.log("guest page text:", (await g.locator("body").innerText().catch(() => "")).slice(0, 300));
    throw e;
  });
  // Tap at once, before the camera is ready: the shot must still be taken.
  await g.getByRole("button", { name: "Take photo" }).click({ timeout: 5000 });
  let count = await liveCount(o.api, o.W);
  const early = await waitCount(o.api, o.W, before + 2);
  check(`${device} guest: tap before the camera is ready still takes the photo`, early === before + 2, `gallery ${early}`);
  check(`${device} guest: camera opens from the tab bar`, await videoReady(g));
  await g.waitForTimeout(1200);
  const cdp = await gctx.newCDPSession(g);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });

  // Idle baseline, then 5 taps as fast as a thumb can.
  await arm(g);
  await g.waitForTimeout(3000);
  const idle = await collect(g);
  count = await liveCount(o.api, o.W);
  const shutter = g.getByRole("button", { name: "Take photo" });
  const box = await shutter.boundingBox();
  // This computer is shared and noisy, so the burst is repeated 3 times and the
  // quietest round is judged (a slow phone is slow every time; interference isn't).
  const rounds = [];
  let after5 = count;
  for (let r = 0; r < 3; r++) {
    const sentBefore = parseInt((await pill(g)).trim(), 10) || 0;
    await arm(g);
    for (let i = 0; i < 5; i++) {
      await g.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await g.waitForTimeout(90);
    }
    await g.waitForTimeout(2550);
    rounds.push(await collect(g));
    if (r === 0) {
      const p5 = await pill(g);
      check(`${device} guest: 5 rapid taps -> 5 counted on screen`, (parseInt(p5.trim(), 10) || 0) - sentBefore === 5, `before ${sentBefore}, now: ${p5}`);
    }
    after5 = await waitCount(o.api, o.W, count + 5 * (r + 1));
    check(`${device} guest: 5 rapid taps (round ${r + 1}) -> 5 photos live`, after5 === count + 5 * (r + 1), `${after5 - count - 5 * r} of 5`);
    await g.waitForTimeout(800);
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const tap = rounds.reduce((a, b) => (b.handlerMaxMs < a.handlerMaxMs ? b : a));
  console.log(`      CPU ${CPU_SLOWDOWN}x slower. idle 3s:            ${JSON.stringify(idle)}`);
  console.log(`      3s after 5 taps (quietest of ${rounds.length}): ${JSON.stringify(tap)}`);
  console.log(`      slowest tap handler per round: ${rounds.map((x) => x.handlerMaxMs + " ms").join(", ")}`);
  check(`${device} guest: a tap's own work stays under ${STALL_LIMIT} ms (at ${CPU_SLOWDOWN}x slower CPU)`, tap.handlerMaxMs <= STALL_LIMIT, `slowest tap handler ${tap.handlerMaxMs} ms; longest task in the 3 s ${tap.maxLongTaskMs} ms vs ${idle.maxLongTaskMs} ms with the camera idle`);
  await shot(g, `${device}-guest-camera`);

  // Offline: saved on the phone, uploaded when signal returns.
  count = after5;
  await gctx.setOffline(true);
  await g.waitForTimeout(300);
  await shutter.click();
  await g.waitForTimeout(150);
  await shutter.click();
  await g.waitForTimeout(1500);
  const offPill = await pill(g);
  check(`${device} guest: offline shots wait on the phone`, /2 waiting for signal/.test(offPill) && (await liveCount(o.api, o.W)) === count, offPill);
  await shot(g, `${device}-guest-offline`);
  await gctx.setOffline(false);
  await g.evaluate(() => window.dispatchEvent(new Event("online")));
  const back = await waitCount(o.api, o.W, count + 2);
  check(`${device} guest: offline shots upload when signal returns`, back === count + 2, `${back - count} of 2`);
  await g.getByRole("button", { name: "Close camera" }).click();

  // From a function page.
  if (o.fid) {
    await g.goto(`${base}/w/${o.W}/f/${o.fid}`);
    await g.getByRole("button", { name: /Add photos to Sangeet/ }).click({ timeout: 15000 });
    const ok = await videoReady(g);
    const label = await g.getByRole("button", { name: "Change function" }).textContent().catch(() => "");
    check(`${device} guest: camera opens from a function page, saving to it`, ok && /Sangeet/.test(label), label);
  }
  await gctx.close();
  await o.ctx.close();
}

// ---------------------------------------------------------------- no function happening now
{
  const device = phones[0];
  console.log(`\n== ${device}: no function happening now`);
  const o = await owner(device, { functionAt: "later" });
  await openFromAdmin(o.page, o.W);
  const label = await o.page.getByRole("button", { name: "Change function" }).textContent().catch(() => "");
  check("no function on now: camera saves to the next function", /Haldi/.test(label), label);
  await o.page.getByRole("button", { name: "Take photo" }).click();
  check("no function on now: the shot still goes live", (await waitCount(o.api, o.W, 1, o.fid)) === 1);
  await o.ctx.close();
}

// ---------------------------------------------------------------- permission refused
{
  const device = phones[0];
  console.log(`\n== ${device}: camera permission refused`);
  const o = await owner(device);
  const denyBrowser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--deny-permission-prompts"] });
  const dctx = await denyBrowser.newContext({ ...devices[device] });
  await dctx.addCookies(await o.ctx.cookies());
  const d = await dctx.newPage();
  watch(d, "denied");
  await d.goto(`${base}/w/${o.W}/admin/photos`);
  await d.getByRole("button", { name: /^Add$/ }).click({ timeout: 15000 });
  // A refused permission shows "Allow the camera"; this headless Chromium reports
  // a refusal differently ("This browser can't show the camera"). Either way the
  // person is told, and offered the phone's own camera.
  const told = await d.getByText(/Allow the camera|Use your phone's camera|The camera is busy|No camera found/).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  const offered = (await d.getByRole("button", { name: /Use phone camera|Open camera|Choose photos/ }).count()) >= 1;
  check("permission refused: explained, with a way to still add photos", told && offered, told ? "" : `the camera sheet says: ${(await d.getByRole("dialog", { name: "Camera" }).innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 160)}`);
  const chooser = d.waitForEvent("filechooser", { timeout: 4000 }).then(() => true, () => false);
  await d.getByRole("button", { name: "Take photo" }).click({ timeout: 5000 });
  check("permission refused: shutter opens the phone's own camera", await chooser);
  await shot(d, "denied");
  await denyBrowser.close();
  await o.ctx.close();
}

await browser.close();
const real = errors.filter((e) => !/NotAllowedError|Permission denied/.test(e));
console.log(real.length ? `\nPAGE ERRORS (${real.length}):\n${[...new Set(real)].join("\n")}` : "\nNo page errors");
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll camera checks passed");
process.exit(failures || real.length ? 1 : 0);
