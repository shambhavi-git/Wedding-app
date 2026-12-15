// QA regression checks (items from the QA pass): function editor keeps unsaved
// input when a venue is added, Back closes overlays, greeting never uses a bare
// title, "happening now" agrees everywhere, share link fits the card.
// Requires a server in local mode. Usage: node scripts/qa-regressions.mjs http://localhost:3450 [outDir]
import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3450", out = "qa-shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const failures = [];
const ok = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failures.push(msg);
};
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ist = (d) => new Date(d.getTime() + 5.5 * 3600e3).toISOString();
const now = new Date();
const today = ist(now).slice(0, 10);

// ---- owner signs up, pays (test mode) ----
const ownerCtx = await browser.newContext({ ...devices["Pixel 7"] });
const o = await ownerCtx.newPage();
await o.goto(base + "/start");
// First visit to the website asks which look to use.
await o.getByRole("button", { name: "Choose Royal" }).click();
await o.getByLabel("Your full name").fill("Dr Asha Sharma");
await o.getByLabel("Email").fill(`qa-${Date.now()}@example.com`);
await o.getByLabel("Mobile number").fill("98765 43210");
await o.getByRole("button", { name: "Send my code" }).click();
await o.getByLabel("Your code").fill("123456");
await o.getByRole("button", { name: "Continue" }).click();
await o.getByRole("radio", { name: /Utsav/ }).click();
await o.getByRole("button", { name: /Continue ·/ }).click();
await o.getByRole("button", { name: /^Pay ₹/ }).click();
await o.getByRole("button", { name: "Complete test payment" }).click();
await o.getByLabel("First name").fill("Anaya");
await o.getByLabel("Second name").fill("Rudraveer Singh Rathore");
await o.getByLabel("First day").fill(today);
await o.getByLabel("Last day").fill(today);
await o.getByLabel("City").fill("Jaipur");
await o.getByRole("button", { name: "Open my app" }).click();
await o.getByRole("button", { name: "Open my cockpit" }).click();
await o.waitForURL(/\/admin/);
await o.waitForTimeout(1200);
const W = o.url().match(/\/w\/([0-9a-f-]{36})/)[1];
const apiGet = (p, page = o) => page.evaluate(async (u) => (await fetch(u)).json(), p);

// ---- 1. function editor keeps unsaved input when a venue is added ----
await o.goto(`${base}/w/${W}/admin/plan`);
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").getByLabel("Another function's name").fill("Cocktail");
await o.getByRole("dialog").getByLabel("Date").fill(today);
await o.getByRole("dialog").getByLabel("Starts").fill("19:00");
await o.getByRole("button", { name: "Add and add details" }).click();
await o.waitForURL(/\/plan\/[0-9a-f-]{36}/);
await o.waitForTimeout(1200);
const fid = o.url().split("/").pop();
await o.getByLabel("Ends").fill("23:30");
await o.getByLabel("Dress code").fill("Black tie");
await o.getByRole("button", { name: "Add venue" }).click();
await o.getByRole("dialog").getByLabel("Name").fill("Jai Mahal Terrace");
await o.getByRole("dialog").getByLabel("Address").fill("Jacob Road, Jaipur");
await o.getByRole("button", { name: "Save venue" }).click();
await o.waitForTimeout(1500);
ok((await o.getByLabel("Ends").inputValue()) === "23:30", "item1: end time survives adding a venue");
ok((await o.getByLabel("Dress code").inputValue()) === "Black tie", "item1: dress code survives adding a venue");
ok(((await o.locator("select").first().evaluate((s) => s.selectedOptions[0]?.textContent)) ?? "") === "Jai Mahal Terrace", "item1: the new venue is selected");
await o.getByRole("button", { name: "Save", exact: true }).click();
await o.waitForTimeout(1500);
const w1 = await apiGet(`/api/w/${W}`);
const saved = w1.functions.find((x) => x.id === fid);
ok(Boolean(saved?.ends_at) && saved?.dress_code === "Black tie" && Boolean(saved?.venue_id), "item1: Save stores end time, dress code and venue");


// ---- an unmistakably "live now" function (for the camera and gallery) ----
const nowIst = (d) => ist(d);
const liveStart = nowIst(new Date(now.getTime() - 3600e3));
const liveEnd = nowIst(new Date(now.getTime() + 3 * 3600e3));
const post = (page, url, body) =>
  page.evaluate(async ([u, b]) => (await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(), [url, body]);
await post(o, `/api/w/${W}/functions`, { name: "Mehfil", startsAt: liveStart.slice(0, 19) + "+05:30", endsAt: liveEnd.slice(0, 19) + "+05:30", sort: 5 });
// ---- Haldi 10:00 and Sangeet 11:10 on a far day, no end times (item 4) ----
const far = ist(new Date(now.getTime() + 40 * 86400e3)).slice(0, 10);
await post(o, `/api/w/${W}/functions`, { name: "Haldi", startsAt: `${far}T10:00:00+05:30`, sort: 6 });
await post(o, `/api/w/${W}/functions`, { name: "Sangeet", startsAt: `${far}T11:10:00+05:30`, sort: 7 });

// ---- 5. share page: the link fits the card, the table-card button is one line ----
await o.goto(`${base}/w/${W}/admin/share`);
await o.waitForTimeout(1500);
const share = await o.evaluate(() => {
  const el = document.querySelector("[title*='/j/']");
  const card = el.closest(".card-dark");
  const r = el.getBoundingClientRect();
  const c = card.getBoundingClientRect();
  const btn = [...document.querySelectorAll("button")].find((b) => /Table card with QR/.test(b.textContent));
  return { text: el.textContent, full: el.getAttribute("title"), inside: r.left >= c.left && r.right <= c.right + 0.5, pageW: document.documentElement.scrollWidth, vw: innerWidth, btnH: btn.getBoundingClientRect().height };
});
ok(share.inside, `item5: share link text sits inside its card (${share.text})`);
ok(share.text.includes("…") && /\/j\/[0-9a-f]{64}$/.test(share.full), "item5: link is cut in the middle with an ellipsis, the full link stays in the title");
ok(share.pageW <= share.vw, "item5: share page does not scroll sideways");
ok(share.btnH < 64, `item5: "Table card with QR" is on one line (height ${Math.round(share.btnH)})`);
await o.screenshot({ path: `${out}/share.png` });

// ---- 2a. Back closes a sheet and stays on the page ----
await o.goto(`${base}/w/${W}/admin`);
await o.waitForTimeout(1000);
await o.getByRole("link", { name: "Plan", exact: true }).click();
await o.waitForURL(/\/admin\/plan$/);
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").waitFor();
await o.goBack();
await o.waitForTimeout(600);
ok((await o.getByRole("dialog").count()) === 0 && /\/admin\/plan$/.test(o.url()), "item2: Back closes the Add-function sheet and stays on Plan");
// closed by tapping: no leftover history entry, so one Back leaves the page
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").waitFor();
await o.getByRole("dialog").getByRole("button", { name: "Close" }).last().click();
await o.waitForTimeout(600);
ok((await o.getByRole("dialog").count()) === 0, "item2: tapping close closes the sheet");
await o.goBack();
await o.waitForTimeout(800);
ok(/\/admin$/.test(o.url()), `item2: after closing by tap, one Back leaves the page (${o.url().replace(/.*\/w\/[^/]+/, "")})`);
// nested: a confirm sheet on top of a sheet; Back closes only the top one
await o.getByRole("link", { name: "Plan", exact: true }).click();
await o.waitForURL(/\/admin\/plan$/);
await o.getByRole("link", { name: /Mehfil/ }).first().click();
await o.waitForURL(/\/plan\/[0-9a-f-]{36}$/);
await o.getByRole("button", { name: "Add a meal" }).first().click();
await o.getByRole("dialog").waitFor();
await o.getByLabel("Dish 1").fill("Kachori");
await o.getByRole("dialog").getByRole("button", { name: "Close" }).last().waitFor();
await o.goBack();
await o.waitForTimeout(600);
ok((await o.getByRole("dialog").count()) === 0 && /\/plan\/[0-9a-f-]{36}$/.test(o.url()), "item2: Back closes the meal sheet and stays on the function editor");
// a sheet that navigates when it submits: Add and add details
await o.goto(`${base}/w/${W}/admin/plan`);
await o.waitForTimeout(800);
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").getByLabel("Another function's name").fill("Nikah");
await o.getByRole("dialog").getByLabel("Date").fill(far);
await o.getByRole("dialog").getByLabel("Starts").fill("09:00");
await o.getByRole("button", { name: "Add and add details" }).click();
await o.waitForURL(/\/plan\/[0-9a-f-]{36}$/);
await o.waitForTimeout(800);
ok(/\/plan\/[0-9a-f-]{36}$/.test(o.url()) && (await o.getByRole("dialog").count()) === 0, "item2: submit-then-navigate ends on the new function with no sheet");
await o.goBack();
await o.waitForTimeout(800);
const afterNav = o.url();
console.log(`      (Back from the new function lands on ${afterNav.replace(/.*\/w\/[^/]+/, "")})`);
ok(/\/admin\/plan$/.test(afterNav) && (await o.getByRole("dialog").count()) === 0, "item2: Back from the new function returns to Plan, no sheet re-opened");

// ---- 3. greeting: a typed title is the salutation ----
const links = await apiGet(`/api/w/${W}/links`);
const token = links.links.find((l) => l.role === "guest" && !l.function_id).token;
const gctx = await browser.newContext({ ...devices["Pixel 7"], permissions: ["camera"] });
const g = await gctx.newPage();
await g.goto(`${base}/j/${token}`);
await g.getByLabel("Your name").fill("Dr Kavita Raghunathan-Iyer");
await g.getByRole("button", { name: "Enter the celebration" }).click();
await g.waitForTimeout(2200);
const splash = await g.locator(".script.foil").last().textContent();
ok(splash?.trim() === "Dr Kavita", `item3: welcome says "Dr Kavita" (got "${splash?.trim()}")`);
await g.getByRole("button", { name: "Maybe later" }).click();
await g.waitForURL(new RegExp(`/w/${W}$`));
await g.waitForTimeout(1500);
const greet = await g.locator("p.font-display.italic").first().textContent();
ok(greet?.trim() === "Dr Kavita", `item3: home greeting is "Dr Kavita" (got "${greet?.trim()}")`);
await g.screenshot({ path: `${out}/guest-home.png` });

// ---- 2b. Back closes the camera and the photo viewer ----
await g.getByRole("button", { name: "Camera" }).click();
await g.waitForFunction(() => { const v = document.querySelector("video"); return v && v.videoWidth > 0; }, null, { timeout: 15000 });
await g.goBack();
await g.waitForTimeout(600);
ok((await g.getByRole("dialog", { name: "Camera" }).count()) === 0 && new RegExp(`/w/${W}$`).test(g.url()), "item2: Back closes the camera and stays on the page");
const jpeg = await g.evaluate(() => {
  const c = document.createElement("canvas");
  c.width = 1200; c.height = 900;
  const x = c.getContext("2d");
  x.fillStyle = "#9b1b33"; x.fillRect(0, 0, 1200, 900);
  x.fillStyle = "#fffaf1"; x.font = "bold 90px serif"; x.fillText("Mehfil", 420, 470);
  return c.toDataURL("image/jpeg", 0.9).split(",")[1];
});
const { writeFileSync } = await import("node:fs");
writeFileSync(`${out}/_photo.jpg`, Buffer.from(jpeg, "base64"));
await g.getByRole("button", { name: "Camera" }).click();
await g.locator('input[type="file"][multiple]').first().setInputFiles(`${out}/_photo.jpg`);
await g.waitForTimeout(600);
await g.getByRole("button", { name: "Close camera" }).click();
await g.waitForFunction(() => !document.body.innerText.includes("waiting to upload"), null, { timeout: 30000 });
await g.goto(`${base}/w/${W}/gallery`);
await g.waitForSelector("img[alt^='Photo by']", { timeout: 15000 });
const galleryUrl = g.url();
await g.locator("img[alt^='Photo by']").first().click();
await g.getByRole("dialog", { name: "Photo" }).waitFor();
await g.goBack();
await g.waitForTimeout(900);
ok((await g.getByRole("dialog", { name: "Photo" }).count()) === 0 && g.url() === galleryUrl, "item2: Back closes the photo viewer and stays on the gallery");

// ---- 7 (bonus). offline gallery keeps showing the photos seen before ----
await gctx.setOffline(true);
await g.reload().catch(() => {});
await g.waitForTimeout(2500);
ok((await g.locator("img[alt^='Photo by']").count()) > 0, "item7: gallery still shows the photos with no signal");
ok(/No signal/.test(await g.locator("body").innerText()), "item7: and says there is no signal");
await g.screenshot({ path: `${out}/gallery-offline.png` });
await gctx.setOffline(false);

// ---- 4. "Happening now": same function on home, itinerary and camera at 12:10 ----
const state = await gctx.storageState();
const g2ctx = await browser.newContext({ ...devices["Pixel 7"], permissions: ["camera"], storageState: state });
const g2 = await g2ctx.newPage();
await g2ctx.clock.setFixedTime(new Date(`${far}T12:10:00+05:30`));
await g2.goto(`${base}/w/${W}`);
await g2.waitForTimeout(2000);
const nowCard = await g2.locator("a:has-text('HAPPENING NOW')").first().innerText();
ok(/Sangeet/.test(nowCard) && !/Haldi/.test(nowCard), `item4: home says Sangeet is happening now (${nowCard.replace(/\s+/g, " ").slice(0, 40)})`);
await g2.goto(`${base}/w/${W}/itinerary`);
await g2.waitForTimeout(1500);
const liveBadge = await g2.locator("a:has-text('Sangeet')").first().innerText();
const haldiCard = await g2.locator("a:has-text('Haldi')").first().innerText();
ok(/NOW/i.test(liveBadge) && !/NOW/i.test(haldiCard), "item4: itinerary marks Sangeet (not Haldi) as live");
await g2.getByRole("button", { name: "Camera" }).click();
await g2.waitForTimeout(1200);
ok(/Saving to Sangeet/.test(await g2.getByRole("dialog", { name: "Camera" }).innerText()), "item4: the camera files to Sangeet");
await g2ctx.close();

// ---- 8. the Activity page records and words host changes ----
const act = (await apiGet(`/api/w/${W}/audit`)).activity.map((r) => r.action);
ok(["function.add", "function.update", "venue.add"].every((a) => act.includes(a)), `item8: functions and venues are recorded (${[...new Set(act)].join(", ")})`);
await o.goto(`${base}/w/${W}/admin/activity`);
await o.waitForTimeout(1500);
const actText = await o.locator("main").innerText();
ok(/added the function/.test(actText) && /added the venue "Jai Mahal Terrace"/.test(actText), "item8: the page describes them in plain words");
ok(!/\b(function|venue|test)\.[a-z_]+/.test(actText), "item8: no raw action codes on the page");

console.log(failures.length ? `\n${failures.length} FAILED` : "\nAll regression checks passed");
await browser.close();
process.exit(failures.length ? 1 : 0);
