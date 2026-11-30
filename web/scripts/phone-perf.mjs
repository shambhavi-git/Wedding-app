// How the live app feels on a mid-range phone: CPU slowed 4x, 4G network.
// Signs in a temporary host, then measures taps between screens and the Back
// button, plus main-thread blocking ("long tasks"). Cleans up after.
// Usage: node scripts/phone-perf.mjs https://wedding-app-plum-eight.vercel.app
import { readFileSync } from "node:fs";
import { chromium, devices } from "playwright";
import postgres from "postgres";

const base = process.argv[2] ?? "http://localhost:3100";
const env = Object.fromEntries(
  readFileSync(new URL("../.env.supabase", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const SB = env.SUPABASE_URL;
const admin = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" };
const email = `phoneperf-${Date.now()}@example.com`;
let userId = null;
let W = null;
const browser = await chromium.launch();
try {
  let r = await fetch(`${SB}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, email_confirm: true }) });
  userId = (await r.json()).id;
  r = await fetch(`${SB}/auth/v1/admin/generate_link`, { method: "POST", headers: admin, body: JSON.stringify({ type: "magiclink", email, redirect_to: `${base}/auth/callback` }) });
  const hop = await fetch((await r.json()).action_link, { redirect: "manual" });
  const frag = new URLSearchParams((hop.headers.get("location") ?? "").split("#")[1] ?? "");

  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(base + "/signin");
  const api = (path, body, method = "POST") =>
    page.evaluate(async ([p, b, m]) => {
      const res = await fetch(p, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
      return res.json();
    }, [path, body, method]);
  await api("/api/auth/session", { access_token: frag.get("access_token"), refresh_token: frag.get("refresh_token"), profile: { fullName: "Phone Perf", email } });
  W = (await api("/api/weddings", { coupleOne: "Asha", coupleTwo: "Vikram", displayName: "Asha" })).id;
  const o = await api(`/api/w/${W}/checkout`, { packId: "shahi", extraGuestBlocks: 0 });
  await api("/api/payments/demo", { orderId: o.orderId });
  for (const n of ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception"]) await api(`/api/w/${W}/functions`, { name: n });

  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 });
  await page.addInitScript(() => {
    window.__long = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += e.duration; }).observe({ type: "longtask", buffered: true });
  });

  const reqs = [];
  page.on("request", (q) => reqs.push({ t: Date.now(), u: q.url().replace(base, ""), rsc: Boolean(q.headers()["rsc"]) }));
  page.on("requestfinished", (q) => { const r = reqs.find((x) => x.u === q.url().replace(base, "") && !x.done); if (r) r.done = Date.now(); });
  const ms = async (label, action, ready) => {
    await page.evaluate(() => (window.__long = 0)).catch(() => {});
    const t0 = Date.now();
    await action();
    await ready();
    const t = Date.now() - t0;
    if (process.env.TRACE) for (const r of reqs.filter((x) => x.t >= t0 - 5)) console.log(`      +${r.t - t0}ms ${r.rsc ? "RSC " : ""}${r.u.slice(0, 90)} ${r.done ? (r.done - r.t) + "ms" : "..."}`);
    const long = await page.evaluate(() => Math.round(window.__long)).catch(() => 0);
    console.log(`${label.padEnd(36)} ${String(t).padStart(5)} ms   main thread blocked ${long} ms`);
  };
  const heading = (name) => () => page.getByRole("heading", { name, exact: true }).first().waitFor({ timeout: 30000 });

  console.log(`\n${base} - Pixel 7, CPU 4x slower, 4G\n`);
  await ms("open cockpit (first load)", () => page.goto(`${base}/w/${W}/admin`), () => page.getByText("Getting ready").waitFor({ timeout: 30000 }));
  await page.waitForTimeout(1500);
  for (let round = 1; round <= 2; round++) {
    await ms(`tap Plan tab (${round})`, () => page.getByRole("link", { name: "Plan", exact: true }).click(), heading("Functions"));
    await ms(`tap a function (${round})`, () => page.getByRole("link", { name: /Sangeet/ }).first().click(), () => page.getByLabel("Dress code").waitFor());
    await ms(`Back to Plan (${round})`, () => page.goBack(), heading("Functions"));
    await ms(`tap More tab (${round})`, () => page.getByRole("link", { name: "More", exact: true }).click(), heading("More"));
    await ms(`Back to Plan (${round})`, () => page.goBack(), heading("Functions"));
    await ms(`Back to cockpit (${round})`, () => page.goBack(), () => page.getByText("Getting ready").waitFor());
  }
  await ms("open guest view", () => page.goto(`${base}/w/${W}`), () => page.getByText("स्वागत है").first().waitFor({ timeout: 30000 }));
  await page.waitForTimeout(3000);
  const idle = await page.evaluate(async () => {
    window.__long = 0;
    await new Promise((r) => setTimeout(r, 3000));
    return Math.round(window.__long);
  });
  console.log(`guest home, sitting idle 3 s: main thread blocked ${idle} ms`);
} finally {
  await browser.close();
  const sql = postgres(env.POSTGRES_URL_NON_POOLING.split("?")[0], { ssl: "require", max: 1, onnotice: () => {} });
  if (W) await sql`delete from public.weddings where id = ${W}`;
  await sql.end();
  if (userId) await fetch(`${SB}/auth/v1/admin/users/${userId}`, { method: "DELETE", headers: admin });
  console.log("\ncleaned up");
}
