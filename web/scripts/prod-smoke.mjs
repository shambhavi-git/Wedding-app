// End-to-end check against the REAL Supabase project (auth, database, storage)
// through a running app server. Creates a test host via the admin API, signs in
// with a real sign-in link, runs the core flow, then deletes everything it made.
// Usage: node scripts/prod-smoke.mjs http://localhost:3100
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
let failures = 0;
const check = (label, cond, extra) => {
  console.log(`${cond ? "ok  " : "FAIL"}  ${label}${cond ? "" : "  " + JSON.stringify(extra ?? "").slice(0, 300)}`);
  if (!cond) failures++;
};
function jar() {
  const cookies = new Map();
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const kv = c.split(";")[0];
      cookies.set(kv.slice(0, kv.indexOf("=")), kv.slice(kv.indexOf("=") + 1));
    }
    const t = await res.text();
    let j;
    try { j = JSON.parse(t); } catch { j = t; }
    return { status: res.status, json: j };
  };
}

const email = `smoke-${Date.now()}@example.com`;
const owner = jar();
const guest = jar();
let weddingId = null;
const userIds = [];

try {
  // 1. Test host + real sign-in link
  let r = await fetch(`${SB}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, email_confirm: true }) });
  const u = await r.json();
  check("admin creates a test host", r.ok, u);
  userIds.push(u.id);
  r = await fetch(`${SB}/auth/v1/admin/generate_link`, { method: "POST", headers: admin, body: JSON.stringify({ type: "magiclink", email, redirect_to: `${base}/auth/callback` }) });
  const link = (await r.json()).action_link;
  check("sign-in link generated", Boolean(link), link);
  const hop = await fetch(link, { redirect: "manual" });
  const loc = hop.headers.get("location") ?? "";
  const frag = new URLSearchParams(loc.split("#")[1] ?? "");
  check("link verifies and returns tokens", Boolean(frag.get("access_token")), loc.slice(0, 200));
  let a = await owner("POST", "/api/auth/session", { access_token: frag.get("access_token"), refresh_token: frag.get("refresh_token"), profile: { fullName: "Smoke Test", email } });
  check("app accepts the link sign-in (JWT verified)", a.status === 200, a.json);
  a = await owner("GET", "/api/me");
  check("signed in as a host with a profile", a.json.user && !a.json.user.isAnonymous && a.json.user.profile?.full_name === "Smoke Test", a.json);

  // 1b. Laptop QR -> phone: one-time code signs the phone in as the same host
  a = await owner("POST", "/api/auth/handoff", { next: "/weddings" });
  check("laptop gets a one-time phone code", a.status === 200 && a.json.url?.includes("/h/"), a.json);
  const phone = jar();
  const hp = await phone("PUT", "/api/auth/handoff", { code: a.json.url.split("/h/")[1] });
  check("phone signs in with the code", hp.status === 200, hp.json);
  const pm = await phone("GET", "/api/me");
  check("phone is the same host", pm.json.user?.id === u.id && !pm.json.user.isAnonymous, pm.json.user);
  const again = await jar()("PUT", "/api/auth/handoff", { code: a.json.url.split("/h/")[1] });
  check("the code works only once", again.status === 410, again.json);

  // 2. Wedding, payment (test mode), function
  a = await owner("POST", "/api/weddings", { coupleOne: "Test", coupleTwo: "Couple", displayName: "Smoke" });
  weddingId = a.json.id;
  check("create wedding (live database, RLS)", Boolean(weddingId), a.json);
  a = await owner("POST", `/api/w/${weddingId}/checkout`, { packId: "utsav", extraGuestBlocks: 0 });
  check("checkout in test mode", a.json.provider === "demo", a.json);
  a = await owner("POST", "/api/payments/demo", { orderId: a.json.orderId });
  check("test payment unlocks the wedding", a.status === 200, a.json);
  const now = Date.now();
  a = await owner("POST", `/api/w/${weddingId}/functions`, { name: "Sangeet", startsAt: new Date(now - 3600e3).toISOString(), endsAt: new Date(now + 3600e3).toISOString() });
  check("add a function", a.status === 200, a.json);
  const links = (await owner("GET", `/api/w/${weddingId}/links`)).json.links;
  const token = links.find((l) => l.role === "guest" && !l.function_id).token;

  // 3. Guest joins via real anonymous sign-in
  a = await guest("GET", `/api/join/${token}`);
  check("guest gets a real anonymous session + preview", a.json.preview?.couple_one === "Test", a.json);
  a = await guest("POST", `/api/join/${token}`, { name: "Smoke Guest" });
  check("guest joins with a name", a.json.weddingId === weddingId, a.json);
  const me = await fetch(`${SB}/auth/v1/admin/users?per_page=50`, { headers: admin }).then((x) => x.json());
  for (const x of me.users ?? []) if (x.is_anonymous && Date.parse(x.created_at) > now - 600e3) userIds.push(x.id);

  // 4. Photo to real storage
  const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");
  const pid = crypto.randomUUID();
  a = await guest("POST", `/api/w/${weddingId}/media`, { id: pid, contentType: "image/jpeg", bytes: jpeg.length, hasThumb: true });
  check("photo registered and filed under the live function", a.json.functionName === "Sangeet", a.json);
  for (const part of ["orig", "thumb"]) {
    const t = a.json.uploads?.[part];
    const put = await fetch(t.url, { method: "PUT", headers: t.headers, body: jpeg });
    check(`upload ${part} straight to Supabase Storage`, put.ok, `${put.status} ${await put.text()}`);
  }
  a = await guest("POST", `/api/w/${weddingId}/media/${pid}/complete`);
  check("server verifies the file and publishes it", a.json.status === "live", a.json);
  a = await owner("GET", `/api/w/${weddingId}/media`);
  check("owner sees it in the gallery", a.json.items?.length === 1, a.json);
  const img = await fetch(a.json.items[0].thumbUrl);
  check("signed photo URL serves the image", img.ok && (img.headers.get("content-type") ?? "").startsWith("image/"), img.status);
} finally {
  // 5. Clean up everything this test created.
  const sql = postgres(env.POSTGRES_URL_NON_POOLING.split("?")[0], { ssl: "require", max: 1 });
  if (weddingId) {
    const keys = await sql`select r2_key, thumb_key from public.media where wedding_id = ${weddingId}`;
    const paths = keys.flatMap((k) => [k.r2_key, k.thumb_key]).filter(Boolean);
    if (paths.length) await fetch(`${SB}/storage/v1/object/media`, { method: "DELETE", headers: admin, body: JSON.stringify({ prefixes: paths }) });
    await sql`delete from public.weddings where id = ${weddingId}`;
  }
  await sql.end();
  for (const id of userIds) await fetch(`${SB}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: admin });
  console.log("cleaned up test data");
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll production checks passed");
process.exit(failures ? 1 : 0);
