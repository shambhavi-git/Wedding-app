// Speed check against a deployment: signs in a temporary host (admin API), makes
// a wedding, then times the calls and page loads the app makes. Cleans up after.
// Usage: node scripts/perf.mjs https://wedding-app-plum-eight.vercel.app
import { readFileSync } from "node:fs";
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
const cookies = new Map();
async function call(method, path, body, headers = {}) {
  const t0 = performance.now();
  const res = await fetch(base + path, {
    method,
    headers: { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const kv = c.split(";")[0];
    cookies.set(kv.slice(0, kv.indexOf("=")), kv.slice(kv.indexOf("=") + 1));
  }
  const text = await res.text();
  const ms = performance.now() - t0;
  let json;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json, ms, bytes: text.length, region: res.headers.get("x-vercel-id")?.split("::")[0] };
}
async function time(label, method, path, n = 5, headers) {
  const all = [];
  let last;
  for (let i = 0; i < n; i++) {
    last = await call(method, path, undefined, headers);
    all.push(last.ms);
  }
  all.sort((a, b) => a - b);
  console.log(`${label.padEnd(34)} first ${Math.round(all.length ? last && all[0] : 0)}..${Math.round(all.at(-1))} ms  median ${Math.round(all[Math.floor(n / 2)])} ms  ${(last.bytes / 1024).toFixed(1)} KB  ${last.status} ${last.region ?? ""}`);
}

const email = `perf-${Date.now()}@example.com`;
let userId = null;
let W = null;
try {
  let r = await fetch(`${SB}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, email_confirm: true }) });
  userId = (await r.json()).id;
  r = await fetch(`${SB}/auth/v1/admin/generate_link`, { method: "POST", headers: admin, body: JSON.stringify({ type: "magiclink", email, redirect_to: `${base}/auth/callback` }) });
  const hop = await fetch((await r.json()).action_link, { redirect: "manual" });
  const frag = new URLSearchParams((hop.headers.get("location") ?? "").split("#")[1] ?? "");
  await call("POST", "/api/auth/session", { access_token: frag.get("access_token"), refresh_token: frag.get("refresh_token"), profile: { fullName: "Perf Test", email } });
  W = (await call("POST", "/api/weddings", { coupleOne: "Perf", coupleTwo: "Test", displayName: "Perf" })).json.id;
  const o = await call("POST", `/api/w/${W}/checkout`, { packId: "shahi", extraGuestBlocks: 0 });
  await call("POST", "/api/payments/demo", { orderId: o.json.orderId });
  for (const n of ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception"]) await call("POST", `/api/w/${W}/functions`, { name: n });

  console.log(`\n${base}\n`);
  await time("API  wedding bundle", "GET", `/api/w/${W}`);
  await time("API  me", "GET", "/api/me");
  await time("API  stats", "GET", `/api/w/${W}/stats`);
  await time("API  guests", "GET", `/api/w/${W}/guests`);
  await time("API  links", "GET", `/api/w/${W}/links`);
  await time("API  gallery page", "GET", `/api/w/${W}/media`);
  await time("API  chat rooms", "GET", `/api/w/${W}/chat`);
  await time("API  config (no database)", "GET", "/api/config");
  await time("PAGE cockpit (full HTML)", "GET", `/w/${W}/admin`, 3);
  await time("NAV  cockpit -> plan (RSC)", "GET", `/w/${W}/admin/plan`, 5, { RSC: "1", "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(["", {}])) });
  await time("NAV  plan -> more (RSC)", "GET", `/w/${W}/admin/more`, 5, { RSC: "1" });
} finally {
  const sql = postgres(env.POSTGRES_URL_NON_POOLING.split("?")[0], { ssl: "require", max: 1, onnotice: () => {} });
  if (W) await sql`delete from public.weddings where id = ${W}`;
  await sql.end();
  if (userId) await fetch(`${SB}/auth/v1/admin/users/${userId}`, { method: "DELETE", headers: admin });
  console.log("\ncleaned up");
}
