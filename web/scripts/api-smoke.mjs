// End-to-end API check against a running server in local mode.
// Two separate "phones" (cookie jars): an owner and a guest.
// Usage: node scripts/api-smoke.mjs http://localhost:3100
const base = process.argv[2] ?? "http://localhost:3100";
let failures = 0;

function jar() {
  const cookies = new Map();
  return async function call(method, path, body, raw) {
    const headers = { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; ") };
    if (body !== undefined && !raw) headers["content-type"] = "application/json";
    const res = await fetch(base + path, {
      method,
      headers: raw ? { ...headers, "content-type": raw } : headers,
      body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      const k = kv.slice(0, i);
      const v = kv.slice(i + 1);
      if (!v || /Max-Age=0/i.test(c)) cookies.delete(k);
      else cookies.set(k, v);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, json, headers: res.headers };
  };
}

function check(label, cond, extra) {
  if (cond) console.log(`ok    ${label}`);
  else {
    failures++;
    console.log(`FAIL  ${label}`, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : "");
  }
}

const owner = jar();
const guest = jar();
const stranger = jar();

// Owner signs up
let r = await owner("POST", "/api/auth/otp", { email: "asha@example.com" });
check("send sign-in code", r.status === 200 && r.json.localCode === "123456", r.json);
r = await owner("POST", "/api/auth/verify", { email: "asha@example.com", code: "000000" });
check("wrong code is refused", r.status === 400, r.json);
r = await owner("POST", "/api/auth/verify", {
  email: "asha@example.com",
  code: "123456",
  profile: { fullName: "Asha Sharma", email: "asha@example.com", phone: "+919800000001" },
});
check("verify code + save profile", r.status === 200, r.json);
r = await owner("GET", "/api/me");
check("me: host profile", r.json.user?.profile?.full_name === "Asha Sharma" && r.json.user.isAnonymous === false, r.json);

// Create wedding
r = await owner("POST", "/api/weddings", { coupleOne: "Asha", coupleTwo: "Vikram", displayName: "Asha", startsOn: "2027-02-12", endsOn: "2027-02-14", city: "Udaipur" });
check("create wedding", r.status === 200 && r.json.id, r.json);
const W = r.json.id;

r = await owner("GET", `/api/w/${W}`);
check("bundle: draft, owner, every feature greyed", r.json.wedding?.status === "draft" && r.json.me?.role === "owner" && r.json.features?.length === 10 && r.json.features.every((f) => !f.included), r.json);

r = await owner("GET", `/api/w/${W}/links`);
const weddingLink = r.json.links?.find((l) => l.role === "guest" && !l.function_id);
check("a wedding link exists from the start", Boolean(weddingLink?.token), r.json);

// Guest cannot join a draft
r = await guest("GET", `/api/join/${weddingLink.token}`);
check("join preview shows the couple", r.json.preview?.couple_one === "Asha" && r.json.preview?.status === "draft", r.json);
r = await guest("POST", `/api/join/${weddingLink.token}`, { name: "Meera" });
check("guests cannot join before payment", r.status === 403 && r.json.error === "wedding_not_open", r.json);

// Setup before paying
r = await owner("POST", `/api/w/${W}/venues`, { name: "City Palace", address: "Udaipur", mapUrl: "https://maps.google.com/?q=City+Palace" });
check("add venue", r.status === 200, r.json);
const V = r.json.id;
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
r = await owner("POST", `/api/w/${W}/functions`, { name: "Sangeet", startsAt: iso(now - 3600e3), endsAt: iso(now + 3 * 3600e3), venueId: V, dressCode: "Indo-western" });
check("add function (live now)", r.status === 200, r.json);
const F = r.json.id;
r = await owner("POST", `/api/w/${W}/menus`, { functionId: F, meal: "Dinner", items: [{ name: "Dal Baati", tag: "veg" }, { name: "Laal Maas", tag: "nonveg" }] });
check("add menu", r.status === 200, r.json);
r = await owner("PATCH", `/api/w/${W}`, { welcomeNote: "Welcome to our wedding!", familyLine: "Sharma & Rathore families" });
check("edit wedding details", r.status === 200, r.json);

// Rasm covers 3 functions: buying it with 4 is refused; Utsav is fine.
const extraFns = [];
for (const n of ["Haldi", "Mehendi", "Reception"]) extraFns.push((await owner("POST", `/api/w/${W}/functions`, { name: n })).json.id);
r = await owner("GET", `/api/w/${W}/checkout?pack=shagun`);
check("Rasm refused for a wedding with 4 functions", r.status === 409 && r.json.error === "too_many_functions_for_pack", r.json);
for (const id of extraFns) await owner("DELETE", `/api/w/${W}/functions/${id}`);

// Pay (simulated in local mode)
r = await owner("GET", `/api/w/${W}/checkout?pack=utsav&extra=1`);
check("quote: Utsav + 100 guests", r.json.amountPaise === 1499900 + 149900 && r.json.kind === "purchase", r.json);
r = await owner("POST", `/api/w/${W}/checkout`, { packId: "utsav", extraGuestBlocks: 1 });
check("create order", r.status === 200 && r.json.provider === "demo", r.json);
r = await owner("POST", "/api/payments/demo", { orderId: r.json.orderId });
check("demo payment", r.status === 200, r.json);
r = await owner("GET", `/api/w/${W}`);
check("wedding active on Utsav: 250+100 guests, 500 photos, 5 co-owners", r.json.wedding.status === "active" && r.json.wedding.pack_id === "utsav" && r.json.wedding.guest_cap === 350 && r.json.wedding.photo_cap === 500 && r.json.wedding.co_host_cap === 5, r.json.wedding);
check("Utsav unlocks shagun, photographer still greyed", r.json.features.find((f) => f.feature_id === "shagun")?.included && !r.json.features.find((f) => f.feature_id === "photographer")?.included);

// Add-ons after going live: +500 photos only
r = await owner("GET", `/api/w/${W}/checkout?pack=utsav&extra=0&photos=1`);
check("quote: extra photo space only", r.json.kind === "addons" && r.json.amountPaise === 299900, r.json);
r = await owner("GET", `/api/w/${W}/checkout?pack=shahi&extra=0&photos=2`);
check("quote: upgrade to Shahi ignores photo blocks (unlimited)", r.json.kind === "upgrade" && r.json.amountPaise === 1899900 - 1499900, r.json);

// Shagun setup
r = await owner("PUT", `/api/w/${W}/shagun/settings`, { upiId: "asha.vikram@okaxis", payeeName: "Asha Sharma" });
check("set UPI ID", r.status === 200, r.json);
r = await owner("POST", `/api/w/${W}/shagun/goals`, { title: "Honeymoon in Kyoto", icon: "travel", targetPaise: 30000000, suggestedPaise: [110100, 510100] });
check("add shagun goal", r.status === 200, r.json);

// Guest joins
r = await guest("POST", `/api/join/${weddingLink.token}`, { name: "Meera" });
check("guest joins with a name", r.status === 200 && r.json.weddingId === W, r.json);
r = await guest("GET", `/api/w/${W}`);
check("guest sees itinerary, menu, shagun", r.json.functions?.length === 1 && r.json.menus?.length === 1 && r.json.goals?.length === 1 && r.json.shagun?.upi_id === "asha.vikram@okaxis", r.json);
check("guest does not get tools or locked features", r.json.features.every((f) => f.kind === "section" && f.live), r.json.features);
r = await guest("GET", `/api/w/${W}/guests`);
check("guest list hides other guests", r.json.members?.length === 1, r.json);
r = await guest("GET", `/api/w/${W}/links`);
check("guest cannot read share links", r.json.links?.length === 0, r.json);
r = await guest("POST", `/api/w/${W}/functions`, { name: "Hack" });
check("guest cannot edit itinerary", r.status === 403, r.json);

// Photo upload: register, PUT, complete
const pid = crypto.randomUUID();
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");
r = await guest("POST", `/api/w/${W}/media`, { id: pid, contentType: "image/jpeg", bytes: jpeg.length, takenAt: iso(now - 600e3), hasThumb: true });
check("register photo: auto-filed under the live function", r.status === 200 && r.json.functionId === F && r.json.functionName === "Sangeet", r.json);
const up = r.json.uploads;
let put = await fetch(base + up.orig.url, { method: "PUT", headers: up.orig.headers, body: jpeg });
check("upload original", put.ok, put.status);
put = await fetch(base + up.thumb.url, { method: "PUT", headers: up.thumb.headers, body: jpeg });
check("upload thumbnail", put.ok, put.status);
r = await guest("POST", `/api/w/${W}/media/${pid}/complete`);
check("complete -> live", r.status === 200 && r.json.status === "live", r.json);
r = await guest("POST", `/api/w/${W}/media`, { id: pid, contentType: "image/jpeg", bytes: jpeg.length });
check("retrying registration is safe", r.status === 200, r.json);

r = await owner("GET", `/api/w/${W}/media`);
check("owner sees the photo in the gallery", r.json.items?.length === 1 && r.json.items[0].uploaderName === "Meera", r.json);
const img = await fetch(base + r.json.items[0].thumbUrl);
check("signed thumbnail URL serves the image", img.ok && img.headers.get("content-type") === "image/jpeg", img.status);
r = await owner("GET", `/api/w/${W}/media/${pid}`);
check("download redirects to a signed file URL", r.status === 302, r.status);

// Shagun note
r = await guest("POST", `/api/w/${W}/shagun/notes`, { amountPaise: 510100, message: "Have a lovely trip!" });
check("guest leaves a shagun note", r.status === 200, r.json);
r = await owner("GET", `/api/w/${W}/shagun/notes`);
check("owner sees the note", r.json.notes?.length === 1 && r.json.notes[0].giver_name === "Meera", r.json);

// Admin pieces
r = await owner("GET", `/api/w/${W}/guests`);
check("owner sees everyone who joined", r.json.members?.length === 2, r.json);
r = await owner("GET", `/api/w/${W}/stats`);
check("stats", r.json.guests === 1 && r.json.photos === 1, r.json);
r = await owner("POST", `/api/w/${W}/features`, { featureId: "menus", enabled: false });
check("switch menus off", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}`);
check("guest no longer gets menus", r.json.menus.length === 0 && !r.json.features.some((f) => f.feature_id === "menus"), r.json.features);
r = await owner("POST", `/api/w/${W}/co-host-invite`);
check("co-owner invite", r.status === 200 && r.json.token, r.json);
r = await owner("GET", `/api/w/${W}/audit`);
check("activity log", r.json.activity?.length > 3, r.json);

// Strangers
r = await stranger("GET", `/api/w/${W}`);
check("no session -> 401", r.status === 401, r.json);
r = await stranger("GET", `/api/join/${weddingLink.token}`);
r = await stranger("GET", `/api/w/${W}`);
check("anonymous non-member -> 404", r.status === 404, r.json);

// Remove guest
const meera = (await owner("GET", `/api/w/${W}/guests`)).json.members.find((m) => m.display_name === "Meera");
r = await owner("POST", `/api/w/${W}/members/${meera.user_id}`, { action: "remove" });
check("remove guest", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}`);
check("removed guest loses access immediately", r.status === 404, r.json);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll API checks passed");
process.exit(failures ? 1 : 0);
