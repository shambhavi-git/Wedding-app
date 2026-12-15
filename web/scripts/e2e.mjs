// End-to-end walkthrough of the real app on phone viewports, with screenshots.
// Owner (Pixel 7) signs up, pays (test mode), curates; a guest (iPhone 13)
// joins with the link, takes a photo, opens the gallery and shagun.
// Requires a server in local mode. Usage: node scripts/e2e.mjs http://localhost:3100 screenshots
import { chromium, devices } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const [base = "http://localhost:3100", out = "screenshots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const errors = [];
// A fake camera feed lets the in-app camera run headless.
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const shot = async (page, name, full = false) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log(`shot  ${name}`);
};
const watch = (page, who) => {
  page.on("pageerror", (e) => errors.push(`${who} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource: the server responded with a status of 40[134]/.test(m.text())) errors.push(`${who} console: ${m.text()}`);
  });
};
const step = (s) => console.log(`\n== ${s}`);

// India time helpers for the "live now" function.
const ist = (d) => new Date(d.getTime() + 5.5 * 3600e3).toISOString();
const now = new Date();
// The function starts an hour ago: take its date from that moment (just after midnight it is yesterday).
const today = ist(new Date(now.getTime() - 3600e3)).slice(0, 10);
const startT = ist(new Date(now.getTime() - 3600e3)).slice(11, 16);
const endT = ist(new Date(now.getTime() + 3 * 3600e3)).slice(11, 16);

// ------------------------------------------------------------------ owner
const ownerCtx = await browser.newContext({ ...devices["Pixel 7"] });
const o = await ownerCtx.newPage();
watch(o, "owner");

step("landing");
await o.goto(base);
// First visit: the website asks for a look once.
await o.getByRole("dialog", { name: "Choose your look" }).waitFor({ timeout: 10000 });
await shot(o, "01-look-chooser");
await o.getByRole("button", { name: "Choose Royal" }).click();
await o.getByRole("dialog", { name: "Choose your look" }).waitFor({ state: "detached" });
await shot(o, "01-landing-phone");
await shot(o, "01-landing-phone-full", true);

step("sign up");
await o.getByRole("link", { name: "Begin your wedding" }).first().click();
await o.getByLabel("Your full name").fill("Asha Sharma");
await o.getByLabel("Email").fill("asha@example.com");
await o.getByLabel("Mobile number").fill("98765 43210");
await shot(o, "02-start-you");
await o.getByRole("button", { name: "Send my code" }).click();
await o.getByLabel("Your code").fill("123456");
await shot(o, "03-start-code");
await o.getByRole("button", { name: "Continue" }).click();

step("pack + pay");
await o.getByRole("radio", { name: /Utsav/ }).click();
await shot(o, "05-start-pack");
await o.getByRole("button", { name: /Continue ·/ }).click();
await shot(o, "06-start-review");
await o.getByRole("button", { name: /^Pay ₹/ }).click();
await o.getByRole("button", { name: "Complete test payment" }).click();

step("couple (after payment)");
await o.getByLabel("First name").fill("Asha");
await o.getByLabel("Second name").fill("Vikram");
await o.getByLabel("First day").fill(today);
await o.getByLabel("Last day").fill(today);
await o.getByLabel("City").fill("Udaipur");
await shot(o, "04-start-couple");
await o.getByRole("button", { name: "Open my app" }).click();
await o.waitForTimeout(1200);
await shot(o, "07-celebration");
await o.getByRole("button", { name: "Open my cockpit" }).click();
await o.waitForURL(/\/admin/);
await o.waitForTimeout(1500);
await shot(o, "08-cockpit-home");
const weddingId = o.url().match(/\/w\/([0-9a-f-]{36})/)[1];

step("plan: add a function live now");
await o.goto(`${base}/w/${weddingId}/admin/plan`);
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").getByLabel("Another function's name").fill("Sangeet");
await o.getByRole("dialog").getByLabel("Date").fill(today);
await o.getByRole("dialog").getByLabel("Starts").fill(startT);
await o.getByRole("button", { name: "Add and add details" }).click();
await o.waitForURL(/\/plan\/[0-9a-f-]{36}/);
await o.getByLabel("Ends").fill(endT);
await o.getByRole("button", { name: "Add venue" }).click();
await o.getByRole("dialog").getByLabel("Name").fill("City Palace");
await o.getByRole("dialog").getByLabel("Address").fill("Old City, Udaipur");
await o.getByRole("button", { name: "Save venue" }).click();
await o.waitForTimeout(800);
await o.getByLabel("Dress code").fill("Indo-western glam");
await o.getByRole("button", { name: "Save", exact: true }).click();
// Saving closes the editor and offers to add the menu.
await o.getByRole("button", { name: "Add the menu" }).waitFor({ timeout: 10000 });
await shot(o, "09a-menu-prompt");
await o.getByRole("button", { name: "Add the menu" }).click();
await o.getByRole("dialog").getByRole("button", { name: "Dinner" }).click();
await o.getByLabel("Dish 1").fill("Dal Baati Churma");
await o.getByRole("button", { name: "Add a dish" }).click();
await o.getByLabel("Dish 2").fill("Laal Maas");
await o.getByRole("dialog").getByRole("button", { name: "Non-veg" }).nth(1).click();
// Enter adds the next dish row; pasting a list makes one row per dish.
await o.getByLabel("Dish 2").press("Enter");
await o.getByLabel("Dish 3").waitFor();
await o.getByLabel("Dish 3").evaluate((el) => {
  const dt = new DataTransfer();
  dt.setData("text/plain", "Ghevar\nMoong Dal Halwa\n");
  el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
await o.getByLabel("Dish 4").waitFor({ timeout: 5000 });
if ((await o.getByLabel("Dish 3").inputValue()) !== "Ghevar" || (await o.getByLabel("Dish 4").inputValue()) !== "Moong Dal Halwa") throw new Error("Pasting a dish list did not make one row per dish");
await o.getByRole("dialog").getByRole("button", { name: "Sweet" }).nth(2).click();
await o.getByRole("dialog").getByRole("button", { name: "Sweet" }).nth(3).click();
await shot(o, "09b-menu-dishes");
await o.getByRole("button", { name: "Save menu" }).click();
await o.waitForURL(/\/admin\/plan$/, { timeout: 10000 });
await o.waitForTimeout(600);
await shot(o, "09-plan-after-menu", true);
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").getByRole("button", { name: "Haldi" }).click();
await o.getByRole("dialog").getByLabel("Date").fill(today);
await o.getByRole("dialog").getByLabel("Starts").fill("10:00");
await o.getByRole("button", { name: "Add and add details" }).click();
await o.waitForURL(/\/plan\/[0-9a-f-]{36}/);
await o.goto(`${base}/w/${weddingId}/admin/plan`);
// Several functions in one go, with a venue picked inline (dates far ahead so
// they never count as "happening now" for the photo steps below).
const later = ist(new Date(now.getTime() + 200 * 86400e3)).slice(0, 10);
await o.getByRole("button", { name: "Add", exact: true }).first().click();
await o.getByRole("dialog").getByRole("button", { name: "Ganesh Puja" }).click();
await o.getByRole("dialog").getByRole("button", { name: "Tilak" }).click();
await o.getByRole("dialog").getByLabel("Date for Ganesh Puja").fill(later);
await o.getByRole("dialog").getByLabel("Date for Tilak").fill(later);
await o.getByRole("dialog").getByLabel("Venue").selectOption({ label: "City Palace" });
await shot(o, "09c-add-several");
await o.getByRole("button", { name: "Add 2 functions" }).click();
await o.getByRole("link", { name: /Tilak/ }).waitFor({ timeout: 10000 });
await o.waitForTimeout(800);
await shot(o, "10-plan");

step("details + shagun");
await o.goto(`${base}/w/${weddingId}/admin/details`);
await o.getByLabel("Family line").fill("Sharma & Rathore families");
await o.getByLabel("Welcome note").fill("We can't wait to celebrate with you. Everything you need for the celebrations is right here.");
await o.getByRole("button", { name: "Save", exact: true }).click();
await o.waitForTimeout(700);
await o.goto(`${base}/w/${weddingId}/admin/shagun`);
await o.getByLabel("UPI ID").fill("asha.vikram@okaxis");
await o.getByLabel("Name on the account").fill("Asha Sharma");
await o.getByRole("button", { name: "Save", exact: true }).click();
await o.waitForTimeout(700);
await o.getByRole("button", { name: "Honeymoon" }).click();
await o.getByLabel("Dream amount (₹)").fill("300000");
await o.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
await o.waitForTimeout(900);
await shot(o, "11-shagun-admin", true);

step("sections + share");
await o.goto(`${base}/w/${weddingId}/admin/sections`);
await o.waitForTimeout(600);
await shot(o, "12-sections", true);
await o.goto(`${base}/w/${weddingId}/admin/share`);
await o.waitForTimeout(1200);
await shot(o, "13-share", true);
const links = await o.evaluate(async (id) => (await (await fetch(`/api/w/${id}/links`)).json()).links, weddingId);
const token = links.find((l) => l.role === "guest" && !l.function_id).token;

step("team: co-owner invite");
await o.goto(`${base}/w/${weddingId}/admin/team`);
await o.getByRole("button", { name: /Invite a co-owner/ }).click();
await o.waitForTimeout(600);
await shot(o, "14-team-invite");

// ------------------------------------------------------------------ guest
step("guest joins");
const guestCtx = await browser.newContext({ ...devices["iPhone 13"], permissions: ["camera"] });
const g = await guestCtx.newPage();
watch(g, "guest");
await g.goto(`${base}/j/${token}`);
await g.waitForTimeout(1200);
await shot(g, "20-guest-invitation");
await g.getByRole("radio", { name: "Ms" }).click();
await g.getByLabel("Your name").fill("Meera Kapoor");
await g.getByRole("button", { name: "Enter the celebration" }).click();
await g.waitForTimeout(2100);
await shot(g, "21-guest-doors-opening");
await g.waitForTimeout(1500);
await shot(g, "22-guest-install");
await g.getByRole("button", { name: "Maybe later" }).click();
await g.waitForURL(new RegExp(`/w/${weddingId}$`));
await g.waitForTimeout(1800);
await shot(g, "23-guest-home");
await shot(g, "23-guest-home-full", true);

step("guest itinerary + function");
await g.getByRole("link", { name: "Plan" }).click();
await g.waitForTimeout(900);
await shot(g, "24-guest-itinerary", true);
await g.getByRole("link", { name: /Sangeet/ }).first().click();
await g.waitForTimeout(900);
await shot(g, "25-guest-function", true);

step("guest camera upload");
const jpeg = await g.evaluate(() => {
  const c = document.createElement("canvas");
  c.width = 1600;
  c.height = 1200;
  const x = c.getContext("2d");
  const grd = x.createLinearGradient(0, 0, 1600, 1200);
  grd.addColorStop(0, "#9b1b33");
  grd.addColorStop(1, "#e3c07a");
  x.fillStyle = grd;
  x.fillRect(0, 0, 1600, 1200);
  x.fillStyle = "#fffaf1";
  x.font = "bold 120px serif";
  x.fillText("Sangeet night", 380, 640);
  return c.toDataURL("image/jpeg", 0.9).split(",")[1];
});
writeFileSync(`${out}/_test-photo.jpg`, Buffer.from(jpeg, "base64"));
await g.getByRole("button", { name: "Camera" }).click();
await g.waitForFunction(() => { const v = document.querySelector("video"); return v && v.videoWidth > 0; }, null, { timeout: 15000 });
await g.waitForTimeout(600);
await shot(g, "26-guest-camera");
await g.getByRole("button", { name: "Take photo" }).click();
await g.waitForTimeout(400);
await g.getByRole("button", { name: "Take photo" }).click();
await g.waitForTimeout(900);
await shot(g, "27-guest-camera-after-shots");
// "Choose from gallery" path too
await g.locator('input[type="file"][multiple]').first().setInputFiles(`${out}/_test-photo.jpg`);
await g.waitForTimeout(500);
await g.getByRole("button", { name: "Close camera" }).click();
await g.waitForFunction(() => !document.body.innerText.includes("waiting to upload"), null, { timeout: 30000 });
await g.goto(`${base}/w/${weddingId}/gallery`);
await g.waitForSelector("img[alt^='Photo by']", { timeout: 15000 });
await g.waitForTimeout(800);
await shot(g, "28-guest-gallery");
await g.locator("img[alt^='Photo by']").first().click();
await g.waitForTimeout(900);
await shot(g, "29-guest-lightbox");
await g.getByRole("button", { name: "Close" }).first().click();

step("guest shagun");
await g.goto(`${base}/w/${weddingId}/shagun`);
await g.waitForTimeout(1000);
await shot(g, "30-guest-shagun", true);
await g.getByRole("button", { name: /Contribute/ }).first().click();
await g.waitForTimeout(500);
await shot(g, "31-guest-shagun-amount");
await g.keyboard.press("Escape");
await g.evaluate(async (id) => {
  await fetch(`/api/w/${id}/shagun/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amountPaise: 510100, message: "Wishing you a lifetime of love!" }) });
}, weddingId);

step("guest 'You'");
await g.goto(`${base}/w/${weddingId}/me`);
await g.waitForTimeout(800);
await shot(g, "32-guest-me");

// ------------------------------------------------------------------ owner sees guest activity
step("owner sees guest, photo, shagun");
await o.goto(`${base}/w/${weddingId}/admin/guests`);
await o.waitForTimeout(1000);
await shot(o, "40-owner-guests");
await o.goto(`${base}/w/${weddingId}/admin/photos`);
await o.waitForSelector("img[alt^='Photo by']", { timeout: 15000 });
await shot(o, "41-owner-photos");
await o.goto(`${base}/w/${weddingId}/admin/shagun`);
await o.waitForTimeout(1000);
await shot(o, "42-owner-shagun-received", true);
await o.goto(`${base}/w/${weddingId}/admin`);
await o.waitForTimeout(1500);
await shot(o, "43-owner-cockpit-live", true);
await o.goto(`${base}/w/${weddingId}/admin/activity`);
await o.waitForTimeout(1000);
await shot(o, "44-owner-activity");
await o.goto(`${base}/w/${weddingId}/admin/invite`);
await o.waitForTimeout(600);
await shot(o, "45-owner-invite-reader");

// ------------------------------------------------------------------ the couple's touch, story, blessings
step("owner: wedding's touch");
const monoPng = await o.evaluate(() => {
  const c = document.createElement("canvas");
  c.width = 600;
  c.height = 400;
  const x = c.getContext("2d");
  x.fillStyle = "#fffdf8";
  x.fillRect(0, 0, 600, 400);
  x.fillStyle = "#8a1c2b";
  x.font = "italic bold 220px serif";
  x.fillText("A", 90, 290);
  x.fillStyle = "#b8862f";
  x.font = "italic 120px serif";
  x.fillText("&", 260, 270);
  x.fillStyle = "#8a1c2b";
  x.font = "italic bold 220px serif";
  x.fillText("V", 350, 290);
  return c.toDataURL("image/png").split(",")[1];
});
writeFileSync(`${out}/_monogram.png`, Buffer.from(monoPng, "base64"));
await o.goto(`${base}/w/${weddingId}/admin/touch`);
await o.getByLabel("Your hashtag").fill("#AshaKiVikram");
await o.getByLabel("A line of your own").fill("Two hearts, one forever");
await o.getByRole("button", { name: "Save", exact: true }).click();
await o.waitForTimeout(800);
await o.locator('input[type="file"]').setInputFiles(`${out}/_monogram.png`);
await o.waitForTimeout(800);
await shot(o, "60-owner-touch-preview", true);
await o.getByRole("button", { name: "Use these initials" }).click();
await o.waitForTimeout(1500);

step("owner: our story");
await o.goto(`${base}/w/${weddingId}/admin/story`);
await o.waitForTimeout(800);
const storyFiles = [];
for (const [n, colors] of [["a", ["#5b0f1e", "#e3c07a"]], ["b", ["#1f3b4d", "#f4d9a8"]], ["c", ["#3d1f4d", "#f0b8c8"]]]) {
  const b64 = await o.evaluate(([c1, c2, label]) => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 1600;
    const x = c.getContext("2d");
    const grd = x.createRadialGradient(600, 700, 50, 600, 800, 900);
    grd.addColorStop(0, c2);
    grd.addColorStop(1, c1);
    x.fillStyle = grd;
    x.fillRect(0, 0, 1200, 1600);
    x.fillStyle = "rgba(255,250,241,0.85)";
    x.font = "italic 110px serif";
    x.fillText(label, 360, 800);
    return c.toDataURL("image/jpeg", 0.88).split(",")[1];
  }, [colors[0], colors[1], `Moment ${n.toUpperCase()}`]);
  writeFileSync(`${out}/_story-${n}.jpg`, Buffer.from(b64, "base64"));
  storyFiles.push(`${out}/_story-${n}.jpg`);
}
await o.locator('input[aria-label="Add photos of the two of you"]').setInputFiles(storyFiles);
await o.waitForFunction(() => document.body.innerText.includes("3 of 12"), null, { timeout: 30000 });
await o.waitForTimeout(1200);
await shot(o, "61-owner-story", true);

step("guest home: story, touch, blessing");
await g.goto(`${base}/w/${weddingId}`);
await g.waitForTimeout(2500);
await shot(g, "62-guest-home-story", true);
await g.getByRole("button", { name: /Leave a blessing/ }).click();
await g.getByRole("textbox", { name: "Write your blessing" }).fill("May your home always be full of laughter and music.");
await shot(g, "63-guest-blessing");
await g.getByRole("button", { name: "Send with love" }).click();
await g.waitForTimeout(800);
await g.getByRole("button", { name: "Open our story" }).click();
await g.waitForTimeout(1200);
await shot(g, "64-guest-story-viewer");
await g.getByRole("button", { name: "Close" }).first().click();

step("owner: blessings inbox");
await o.goto(`${base}/w/${weddingId}/admin/blessings`);
await o.waitForTimeout(1000);
await shot(o, "65-owner-blessings");

// ------------------------------------------------------------------ Shahi: chat, rooms, admins
step("upgrade to Shahi (test payment)");
await o.goto(`${base}/w/${weddingId}/admin/billing`);
await o.waitForTimeout(800);
await o.evaluate(async (id) => {
  const r = await (await fetch(`/api/w/${id}/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ packId: "shahi", extraGuestBlocks: 0, extraPhotoBlocks: 0 }) })).json();
  await fetch("/api/payments/demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderId: r.orderId }) });
}, weddingId);

step("owner: announcement + group");
await o.goto(`${base}/w/${weddingId}/chat`);
await o.waitForTimeout(1000);
await o.getByRole("link", { name: /Announcements/ }).click();
await o.waitForURL(/\/chat\/[0-9a-f-]{36}/);
await o.getByLabel("Message").fill("Buses to the palace leave at 6 pm from the lobby.");
await o.getByRole("button", { name: "Send" }).click();
await o.waitForTimeout(800);
await o.goto(`${base}/w/${weddingId}/chat`);
await o.getByRole("button", { name: /New group/ }).click();
await o.getByLabel("Group name").fill("Bride's cousins");
await o.getByRole("button", { name: /Meera/ }).click();
await shot(o, "66-owner-new-group");
await o.getByRole("button", { name: /Create group/ }).click();
await o.waitForURL(/\/chat\/[0-9a-f-]{36}/);
await o.getByLabel("Message").fill("Sangeet practice at 4 in the courtyard!");
await o.getByRole("button", { name: "Send" }).click();
await o.waitForTimeout(800);

step("guest: chat");
await g.goto(`${base}/w/${weddingId}/chat`);
await g.waitForTimeout(1200);
await shot(g, "67-guest-chat-list");
await g.getByRole("link", { name: /Bride's cousins/ }).click();
await g.waitForURL(/\/chat\/[0-9a-f-]{36}/);
await g.getByLabel("Message").fill("Coming! \u{1F483}");
await g.getByRole("button", { name: "Send" }).click();
await g.waitForTimeout(800);
await shot(g, "68-guest-chat-room");
await o.waitForTimeout(4500);
await shot(o, "69-owner-chat-room-polled");

step("owner: room + make admin");
await o.goto(`${base}/w/${weddingId}/admin/guests`);
await o.waitForTimeout(1000);
await o.getByRole("button", { name: /Meera/ }).first().click();
await o.getByLabel("Room number").fill("214");
await o.getByLabel("Note").fill("Check-in from 2 pm");
await shot(o, "70-owner-guest-sheet");
await o.getByRole("button", { name: "Save room" }).click();
await o.waitForTimeout(800);
await o.getByRole("button", { name: /Meera/ }).first().click();
await o.getByRole("button", { name: "Make admin" }).click();
await o.getByRole("button", { name: "Make admin" }).last().click();
await o.waitForTimeout(1000);

step("guest: room + admin invite");
await g.goto(`${base}/w/${weddingId}`);
await g.waitForTimeout(2000);
await shot(g, "71-guest-home-room-invite", true);
await g.getByRole("button", { name: /You've been made an admin/ }).click();
await g.getByLabel("Your email").fill(`meera.${Date.now()}@example.com`);
await g.getByRole("button", { name: "Send me a code" }).click();
await g.getByLabel("Code").fill("123456");
await shot(g, "72-guest-admin-code");
await g.getByRole("button", { name: /Confirm and become admin/ }).click();
await g.waitForURL(/\/admin/, { timeout: 15000 });
await g.waitForTimeout(1200);
await shot(g, "73-new-admin-cockpit");

step("owner: more + founder console");
await o.goto(`${base}/w/${weddingId}/admin/more`);
await o.waitForTimeout(800);
await shot(o, "74-owner-more", true);
await o.goto(`${base}/founder`);
await o.waitForTimeout(1500);
await shot(o, "75-founder-console", true);

// ------------------------------------------------------------------ Hindi
step("guest switches to Hindi");
await g.goto(`${base}/w/${weddingId}/me`);
await g.getByRole("button", { name: "हिंदी" }).click();
await g.waitForTimeout(500);
await shot(g, "80-hi-you");
await g.goto(`${base}/w/${weddingId}`);
await g.waitForTimeout(1800);
await shot(g, "81-hi-home", true);
await g.goto(`${base}/w/${weddingId}/itinerary`);
await g.waitForTimeout(900);
await shot(g, "82-hi-itinerary", true);
await g.goto(`${base}/w/${weddingId}/shagun`);
await g.waitForTimeout(900);
await shot(g, "83-hi-shagun", true);
await g.goto(`${base}/w/${weddingId}/chat`);
await g.waitForTimeout(900);
await shot(g, "84-hi-chat");
await g.goto(`${base}/w/${weddingId}/me`);
await g.getByRole("button", { name: "English" }).click();

// ------------------------------------------------------------------ function looks
step("function looks (royal)");
const fnIds = await o.evaluate(async (id) => {
  const mk = async (name, h) => {
    const at = new Date(Date.now() + h * 3600e3).toISOString();
    return (await (await fetch(`/api/w/${id}/functions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, startsAt: at }) })).json()).id;
  };
  return { mehendi: await mk("Mehendi", 26), wedding: await mk("Pheras", 50), reception: await mk("Reception", 74) };
}, weddingId);
await g.goto(`${base}/w/${weddingId}/itinerary`);
await g.waitForTimeout(1500);
await shot(g, "97-fn-itinerary-royal", true);
const haldiId = await g.evaluate(() => [...document.querySelectorAll("a[href*='/f/']")].find((a) => a.textContent.includes("Haldi"))?.getAttribute("href"));
if (haldiId) { await g.goto(base + haldiId); await g.waitForTimeout(1600); await shot(g, "98-fn-haldi"); }
await g.goto(`${base}/w/${weddingId}/f/${fnIds.mehendi}`);
await g.waitForTimeout(1600);
await shot(g, "99-fn-mehendi");
const sangeetId = await g.evaluate(async (id) => (await (await fetch(`/api/w/${id}`)).json()).functions.find((f) => f.name === "Sangeet")?.id, weddingId);
await g.goto(`${base}/w/${weddingId}/f/${sangeetId}`);
await g.waitForTimeout(1600);
await shot(g, "100-fn-sangeet");
await g.goto(`${base}/w/${weddingId}/f/${fnIds.wedding}`);
await g.waitForTimeout(1600);
await shot(g, "101-fn-pheras");

// ------------------------------------------------------------------ Blossom look
step("owner picks the Blossom look");
await o.goto(`${base}/w/${weddingId}/admin/touch`);
await o.getByRole("button", { name: /Blossom/ }).click();
await o.waitForTimeout(1200);
await shot(o, "90-blossom-picker");
await o.goto(`${base}/w/${weddingId}/admin`);
await o.waitForTimeout(1200);
await shot(o, "91-blossom-cockpit");
await g.goto(`${base}/w/${weddingId}`);
await g.waitForTimeout(2500);
await shot(g, "92-blossom-home", true);
await g.goto(`${base}/w/${weddingId}/itinerary`);
await g.waitForTimeout(900);
await shot(g, "93-blossom-itinerary", true);
await g.goto(`${base}/w/${weddingId}/shagun`);
await g.waitForTimeout(900);
await shot(g, "94-blossom-shagun");
const fresh = await browser.newContext({ ...devices["iPhone 13"] });
const fg = await fresh.newPage();
watch(fg, "blossom-guest");
await fg.goto(`${base}/j/${token}`);
await fg.waitForTimeout(1800);
await shot(fg, "95-blossom-join");
await fg.getByPlaceholder("Your name").fill("Ravi");
await fg.getByRole("button", { name: "Enter the celebration" }).click();
await fg.waitForTimeout(1600);
await shot(fg, "96-blossom-doors");
await fresh.close();
await o.goto(`${base}/w/${weddingId}/admin/touch`);
await o.getByRole("button", { name: /Royal/ }).click();
await o.waitForTimeout(800);

// ------------------------------------------------------------------ our story 2.0 (chapters)
step("owner: story chapters");
const scrollThrough = async (p) => {
  const h = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.querySelector(".app-scroll")?.scrollHeight ?? 0));
  for (let y = 0; y <= h; y += 280) {
    await p.evaluate((yy) => { window.scrollTo(0, yy); document.querySelector(".app-scroll")?.scrollTo(0, yy); }, y);
    await p.waitForTimeout(90);
  }
  await p.waitForTimeout(700);
  await p.evaluate(() => { window.scrollTo(0, 0); document.querySelector(".app-scroll")?.scrollTo(0, 0); });
  await p.waitForTimeout(500);
};
await o.goto(`${base}/w/${weddingId}/admin/story`);
await o.getByRole("button", { name: "Use these four" }).click();
await o.getByRole("button", { name: "Edit How we met" }).waitFor({ timeout: 10000 });
await shot(o, "110-owner-story-starters", true);
const sheet = o.getByRole("dialog");
await o.getByRole("button", { name: "Edit How we met" }).click();
await sheet.getByLabel("When").fill("Monsoon 2019");
await sheet.getByLabel("Where").fill("Hauz Khas, Delhi");
await sheet.getByLabel("Your words").fill("It was pouring, the metro was late, and she was holding the wrong umbrella. Mine. Six years later, she still has it.");
await o.locator('input[aria-label="Add chapter photos"]').setInputFiles(storyFiles.slice(0, 2));
await o.waitForFunction(() => document.body.innerText.includes("Photos (2)"), null, { timeout: 30000 });
await sheet.getByRole("switch", { name: "Guests can read this" }).click();
await shot(o, "111-owner-chapter-editor");
await sheet.getByRole("button", { name: "Save chapter" }).click();
await sheet.waitFor({ state: "detached", timeout: 10000 });
await o.getByRole("button", { name: "Edit The proposal" }).click();
await sheet.getByLabel("When").fill("New Year's Eve, 2023");
await sheet.getByLabel("Where").fill("Udaipur");
await sheet.getByLabel("Your words").fill("On a boat on Lake Pichola, with a ring hidden in a box of kaju katli.");
await sheet.getByRole("tab", { name: "Video link" }).click();
await sheet.getByLabel("Video link").fill("https://evil.example/video");
await shot(o, "112-owner-chapter-bad-link");
await sheet.getByLabel("Video link").fill("https://youtu.be/dQw4w9WgXcQ");
await sheet.getByText("YouTube video found").waitFor();
await sheet.getByRole("switch", { name: "Guests can read this" }).click();
await shot(o, "113-owner-chapter-video");
await sheet.getByRole("button", { name: "Save chapter" }).click();
await sheet.waitFor({ state: "detached", timeout: 10000 });
await o.getByRole("button", { name: "Edit Pre-wedding shoot" }).click();
await sheet.getByLabel("Your words").fill("Three cities, two outfit changes and one very patient photographer.");
await o.locator('input[aria-label="Add chapter photos"]').setInputFiles(storyFiles);
await o.waitForFunction(() => document.body.innerText.includes("Photos (3)"), null, { timeout: 30000 });
await sheet.getByRole("switch", { name: "Guests can read this" }).click();
await sheet.getByRole("button", { name: "Save chapter" }).click();
await sheet.waitFor({ state: "detached", timeout: 10000 });
await o.getByRole("button", { name: "Move up" }).nth(2).click();
await o.waitForTimeout(1200);
await shot(o, "114-owner-story-chapters", true);

step("guest: our story");
const storyCtx = await browser.newContext({ ...devices["iPhone 13"] });
const sg = await storyCtx.newPage();
watch(sg, "story-guest");
await sg.goto(`${base}/j/${token}`);
await sg.getByPlaceholder("Your name").fill("Kavya");
await sg.getByRole("button", { name: "Enter the celebration" }).click();
await sg.waitForTimeout(2500);
await sg.goto(`${base}/w/${weddingId}`);
await sg.waitForTimeout(4000);
await shot(sg, "115a-guest-home-story-tile", true);
await sg.getByRole("link", { name: /Our story/ }).first().click();
await sg.waitForURL(/\/story$/);
await sg.waitForTimeout(1500);
await shot(sg, "115-guest-story-cover");
await scrollThrough(sg);
await shot(sg, "116-guest-story-full", true);
await sg.getByRole("article", { name: "The proposal" }).scrollIntoViewIfNeeded();
await sg.waitForTimeout(900);
await shot(sg, "117-guest-story-chapter");
await sg.getByRole("button", { name: "Open photo" }).first().click();
await sg.waitForTimeout(900);
await shot(sg, "118-guest-story-photo");
await sg.getByRole("button", { name: "Close" }).first().click();

step("our story in Blossom");
await o.goto(`${base}/w/${weddingId}/admin/touch`);
await o.getByRole("button", { name: /Blossom/ }).click();
await o.waitForTimeout(1200);
await sg.goto(`${base}/w/${weddingId}/story`);
await sg.waitForTimeout(1500);
await shot(sg, "119-blossom-story-cover");
await scrollThrough(sg);
await shot(sg, "120-blossom-story-full", true);
await o.goto(`${base}/w/${weddingId}/story`);
await o.waitForTimeout(1500);
await scrollThrough(o);
await shot(o, "121-owner-story-preview", true);
await o.goto(`${base}/w/${weddingId}/admin/touch`);
await o.getByRole("button", { name: /Royal/ }).click();
await o.waitForTimeout(800);
await storyCtx.close();
// ------------------------------------------------------------------ couple quiz & games (Shahi)
step("owner: couple quiz & games");
await o.goto(`${base}/w/${weddingId}/admin/more`);
await o.getByRole("link", { name: /Couple quiz & games/ }).click();
await o.waitForURL(/\/admin\/games$/);
await o.getByText("Who is more kharcheela").first().waitFor({ timeout: 15000 });
await shot(o, "110-owner-games", true);
await o.getByRole("button", { name: "Trivia" }).click();
await o.getByRole("dialog").getByRole("button", { name: "Where did they first meet?" }).click();
await o.getByLabel("Option 1", { exact: true }).fill("College");
await o.getByLabel("Option 2", { exact: true }).fill("A cousin's wedding");
await o.getByRole("button", { name: "Option 2 is the right answer" }).click();
await shot(o, "111-owner-games-new-trivia");
await o.getByRole("button", { name: "Add question" }).click();
await o.getByText("Question added").waitFor({ timeout: 10000 });

step("guest: plays two questions");
const quizCtx = await browser.newContext({ ...devices["iPhone 13"] });
const qg = await quizCtx.newPage();
watch(qg, "quiz-guest");
await qg.goto(`${base}/j/${token}`);
await qg.getByPlaceholder("Your name").fill("Kiran");
await qg.getByRole("button", { name: "Enter the celebration" }).click();
await qg.getByRole("button", { name: "Maybe later" }).click({ timeout: 15000 });
await qg.waitForURL(new RegExp(`/w/${weddingId}$`), { timeout: 15000 });
await qg.waitForTimeout(1200);
await qg.getByRole("link", { name: /Games/ }).click();
await qg.waitForURL(/\/games$/);
await qg.locator(".game-side").first().waitFor({ timeout: 15000 });
await shot(qg, "112-guest-games-question");
await qg.locator(".game-side").first().click();
await qg.getByText("1 vote so far").waitFor({ timeout: 10000 });
await qg.waitForTimeout(900);
await shot(qg, "113-guest-games-votes");
await qg.getByRole("button", { name: "Next question" }).first().click();
await qg.locator(".game-side").nth(1).click();
await qg.waitForTimeout(1100);
await shot(qg, "114-guest-games-second");
await qg.getByRole("button", { name: "Question 16" }).click();
await qg.getByRole("button", { name: /A cousin's wedding/ }).click();
await qg.getByText("1 vote so far").waitFor({ timeout: 10000 });
await o.evaluate(async (id) => {
  await fetch(`/api/w/${id}/games`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reveal", revealed: true }) });
}, weddingId);
await qg.reload();
await qg.getByText("THE ANSWERS ARE OUT").waitFor({ timeout: 15000 });
await qg.getByText("You scored 1 of 1").waitFor({ timeout: 10000 });
await qg.waitForTimeout(900);
await shot(qg, "115-guest-games-revealed", true);
await qg.getByRole("button", { name: "Question 16" }).click();
await qg.waitForTimeout(1200);
await shot(qg, "115b-guest-games-right-answer");
await o.goto(`${base}/w/${weddingId}/admin/games`);
await o.getByText("Reveal answers").waitFor({ timeout: 15000 });
await o.waitForTimeout(900);
await shot(o, "116-owner-games-revealed", true);
await quizCtx.close();

// ------------------------------------------------------------------ laptop
step("laptop");
const lap = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const l = await lap.newPage();
watch(l, "laptop");
await l.goto(base);
await l.waitForTimeout(1500);
await shot(l, "50-landing-laptop");
await shot(l, "50-landing-laptop-full", true);
await l.goto(`${base}/j/${token}`);
await l.waitForTimeout(1500);
await shot(l, "51-join-laptop-frame");

await browser.close();
console.log(errors.length ? `\nERRORS (${errors.length}):\n` + [...new Set(errors)].join("\n") : "\nNo page errors");
console.log(`wedding ${weddingId}`);
process.exit(errors.length ? 1 : 0);
