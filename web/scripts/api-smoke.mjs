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
const quick = Boolean(r.json.quick);
check(quick ? "testing mode: no email, any code" : "send sign-in code", r.status === 200 && (quick || r.json.localCode === "123456"), r.json);
if (!quick) {
  r = await owner("POST", "/api/auth/verify", { email: "asha@example.com", code: "000000" });
  check("wrong code is refused", r.status === 400, r.json);
}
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
check("bundle: draft, owner, every feature greyed", r.json.wedding?.status === "draft" && r.json.me?.role === "owner" && r.json.features?.length === 13 && r.json.features.every((f) => !f.included), r.json);

r = await owner("GET", `/api/w/${W}/links`);
const weddingLink = r.json.links?.find((l) => l.role === "guest" && !l.function_id);
check("a wedding link exists from the start", Boolean(weddingLink?.token), r.json);

// Guest cannot join a draft
r = await guest("GET", `/api/join/${weddingLink.token}`);
check("join preview shows the couple", r.json.preview?.couple_one === "Asha" && r.json.preview?.status === "draft", r.json);
r = await guest("POST", `/api/join/${weddingLink.token}`, { name: "Meera" });
check("guests cannot join before payment", r.status === 403 && r.json.error === "wedding_not_open", r.json);

// Before payment the cockpit is browse-only: reads work, setting up and using are refused
r = await owner("GET", `/api/w/${W}/guests`);
check("unpaid: owner can still browse", r.status === 200, r.json);
for (const [m, path] of [["POST", "functions"], ["POST", "venues"], ["POST", "menus"], ["POST", "chat"], ["POST", "blessings"], ["POST", "media"], ["POST", "shagun/goals"]]) {
  r = await owner(m, `/api/w/${W}/${path}`, {});
  check(`unpaid: ${m} ${path} is refused`, r.status === 402 && r.json.error === "pay_to_unlock", r.json);
}
r = await owner("PATCH", `/api/w/${W}`, { coupleOne: "Asha", coupleTwo: "Vikram", city: "Udaipur" });
check("unpaid: the couple's details can still be saved", r.status === 200, r.json);

// Pay (simulated in local mode)
r = await owner("GET", `/api/w/${W}/checkout?pack=utsav&extra=1`);
check("quote: Utsav + 100 guests", r.json.amountPaise === 1499900 + 149900 && r.json.kind === "purchase", r.json);
r = await owner("POST", `/api/w/${W}/checkout`, { packId: "utsav", extraGuestBlocks: 1 });
check("create order (UPI or test mode)", r.status === 200 && ["demo", "upi"].includes(r.json.provider), r.json);
r = await owner("POST", "/api/payments/demo", { orderId: r.json.orderId });
check("demo payment", r.status === 200, r.json);
r = await owner("GET", `/api/w/${W}`);
check("wedding active on Utsav: 250+100 guests, 500 photos, 5 co-owners", r.json.wedding.status === "active" && r.json.wedding.pack_id === "utsav" && r.json.wedding.guest_cap === 350 && r.json.wedding.photo_cap === 500 && r.json.wedding.co_host_cap === 5, r.json.wedding);
check("Utsav unlocks shagun, photographer still greyed", r.json.features.find((f) => f.feature_id === "shagun")?.included && !r.json.features.find((f) => f.feature_id === "photographer")?.included);

// Setup (only possible once paid)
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


// Add-ons after going live: +500 photos only
r = await owner("GET", `/api/w/${W}/checkout?pack=utsav&extra=0&photos=1`);
check("quote: extra photo space only", r.json.kind === "addons" && r.json.amountPaise === 299900, r.json);
r = await owner("GET", `/api/w/${W}/checkout?pack=shahi&extra=0&photos=2`);
check("quote: upgrade to Shahi ignores photo blocks (unlimited)", r.json.kind === "upgrade" && r.json.amountPaise === 1899900 - 1499900, r.json);

// ---- Paying by UPI: buyer sends the transaction ID, founder confirms
r = await owner("POST", `/api/w/${W}/checkout`, { packId: "utsav", extraGuestBlocks: 1, extraPhotoBlocks: 0 });
if (r.json.provider === "upi") {
  check("UPI order has a payment link with amount and reference", r.json.upiLink?.startsWith("upi://pay?") && /am=1499\.00/.test(r.json.upiLink) && /^JH-[A-Z0-9]{6}$/.test(r.json.reference), r.json);
  check("the UPI link never shows a person's name", !/pn=(?!Jharokha)/.test(r.json.upiLink), r.json.upiLink);
  const upiOrder = r.json.orderId;
  r = await owner("POST", "/api/payments/upi-claim", { orderId: upiOrder, utr: "12345" });
  check("a short transaction ID is refused", r.status === 400, r.json);
  const utr = String(Date.now()).slice(-12).padStart(12, "4");
  r = await owner("POST", "/api/payments/upi-claim", { orderId: upiOrder, utr });
  check("buyer sends the 12-digit transaction ID", r.status === 200 && r.json.status === "claimed", r.json);
  const second = (await owner("POST", `/api/w/${W}/checkout`, { packId: "utsav", extraGuestBlocks: 1, extraPhotoBlocks: 0 })).json.orderId;
  r = await owner("POST", "/api/payments/upi-claim", { orderId: second, utr });
  check("the same transaction ID cannot pay twice", r.status === 409 && r.json.error === "utr_already_used", r.json);
  r = await stranger("POST", "/api/payments/upi-claim", { orderId: upiOrder, utr: "999999999999" });
  check("nobody else can claim your order", r.status === 401 || r.status === 404, r.json);
  const before = (await owner("GET", `/api/w/${W}`)).json.wedding.guest_cap;
  r = await owner("GET", "/api/founder");
  check("founder sees the payment to confirm", r.json.claims?.some((c) => c.id === upiOrder && c.utr === utr), r.json.claims);
  r = await owner("POST", `/api/founder/orders/${upiOrder}`, { action: "confirm" });
  check("founder confirms the money arrived", r.status === 200, r.json);
  r = await owner("GET", `/api/w/${W}`);
  check("+100 guests unlocked after confirmation", r.json.wedding.guest_cap === (before === null ? null : before + 100) || r.json.wedding.guest_cap === null, { before, after: r.json.wedding.guest_cap });
  r = await owner("POST", `/api/founder/orders/${second}`, { action: "reject" });
  check("an unclaimed order cannot be confirmed or rejected", r.status === 409, r.json);
} else {
  console.log("skip  UPI checks (PLATFORM_UPI_ID not set on the server)");
}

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

// ---- Utsav: our story, blessings, the couple's touch
r = await owner("PATCH", `/api/w/${W}`, { hashtag: "Asha Ki Vikram", tagline: "Two hearts, one forever" });
check("hashtag (spaces removed, # added) and tagline", r.status === 200, r.json);
r = await owner("PATCH", `/api/w/${W}`, { hashtag: "#no-dashes!" });
check("a bad hashtag is refused", r.status === 400, r.json);
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
r = await owner("POST", `/api/w/${W}/monogram`);
check("start initials upload", r.status === 200 && r.json.upload?.url, r.json);
put = await fetch(new URL(r.json.upload.url, base), { method: "PUT", headers: r.json.upload.headers, body: png });
check("upload initials file", put.ok, put.status);
r = await owner("PUT", `/api/w/${W}/monogram`, { action: "complete" });
check("initials saved", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}`);
check("guests get hashtag, tagline and initials", r.json.wedding.hashtag === "#AshaKiVikram" && r.json.wedding.tagline === "Two hearts, one forever" && Boolean(r.json.wedding.monogram_url), r.json.wedding);
r = await guest("POST", `/api/w/${W}/monogram`);
check("guests cannot change the initials", r.status === 403, r.json);

const cp = crypto.randomUUID();
r = await owner("POST", `/api/w/${W}/story`, { id: cp, width: 1, height: 1 });
check("start couple photo upload", r.status === 200 && r.json.upload?.url, r.json);
put = await fetch(new URL(r.json.upload.url, base), { method: "PUT", headers: r.json.upload.headers, body: jpeg });
check("upload couple photo", put.ok, put.status);
r = await owner("POST", `/api/w/${W}/story/${cp}`, { action: "complete" });
check("couple photo goes live", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}`);
check("guests get the couple photos", r.json.couplePhotos?.length === 1 && r.json.couplePhotos[0].url, r.json.couplePhotos);
r = await guest("POST", `/api/w/${W}/story`, { id: crypto.randomUUID(), width: 1, height: 1 });
check("guests cannot add couple photos", r.status === 403, r.json);

r = await guest("POST", `/api/w/${W}/blessings`, { body: "Bless you both \u{1F64F}" });
check("guest sends a blessing (emoji ok)", r.status === 200, r.json);
r = await owner("GET", `/api/w/${W}`);
check("owner sees 1 unread blessing", r.json.blessingsUnread === 1, r.json.blessingsUnread);
r = await owner("GET", `/api/w/${W}/blessings`);
check("owner reads it with the guest's name", r.json.blessings?.[0]?.sender_name === "Meera" && r.json.blessings[0].body === "Bless you both \u{1F64F}", r.json);
r = await owner("PATCH", `/api/w/${W}/blessings`);
check("owner marks blessings read", r.status === 200, r.json);

// ---- Couple quiz & games are Shahi: locked on Utsav
r = await owner("POST", `/api/w/${W}/games`, { action: "ensure" });
check("games: no standard questions on Utsav", r.status === 403 && r.json.error === "feature_locked", r.json);
r = await guest("GET", `/api/w/${W}/games`);
check("games: guests on Utsav are refused", r.status === 403 && r.json.error === "feature_locked", r.json);

// ---- Chat and rooms are Shahi
r = await owner("GET", `/api/w/${W}/chat`);
check("no chat on Utsav", r.json.rooms?.length === 0, r.json);
r = await owner("POST", `/api/w/${W}/checkout`, { packId: "shahi", extraGuestBlocks: 0, extraPhotoBlocks: 0 });
check("upgrade order to Shahi", r.status === 200, r.json);
r = await owner("POST", "/api/payments/demo", { orderId: r.json.orderId });
check("upgrade paid (test)", r.status === 200, r.json);

const guest2 = jar();
await guest2("POST", `/api/join/${weddingLink.token}`, { name: "Ravi" });
const people = (await owner("GET", `/api/w/${W}/guests`)).json.members;
const meeraId = people.find((m) => m.display_name === "Meera").user_id;
const raviId = people.find((m) => m.display_name === "Ravi").user_id;

// ---- Couple quiz & games (Shahi)
r = await owner("POST", `/api/w/${W}/games`, { action: "ensure" });
check("games: 15 standard questions the first time", r.status === 200 && r.json.added === 15 && r.json.questions?.length === 15, r.json);
r = await owner("POST", `/api/w/${W}/games`, { action: "ensure" });
check("games: opening again adds nothing", r.json.added === 0 && r.json.questions?.length === 15, r.json);
const kharcheela = r.json.questions.find((q) => q.standard_key === "kharcheela");
check("games: kharcheela is there, in Hindi too", kharcheela?.kind === "couple" && Boolean(kharcheela.prompt_hi), kharcheela);
r = await owner("POST", `/api/w/${W}/games/questions`, { kind: "trivia", prompt: "Where did they first meet?", options: ["College", "A wedding", "Office"], correct: 1 });
check("games: owner adds trivia with the right answer", r.status === 200 && r.json.questions?.length === 16, r.json);
const trivia = r.json.id;
r = await owner("PATCH", `/api/w/${W}/games/questions/${kharcheela.id}`, { prompt: "Who is more kharcheela - Asha or Vikram?" });
check("games: owner edits a standard question", r.status === 200 && r.json.questions.find((q) => q.id === kharcheela.id)?.prompt === "Who is more kharcheela - Asha or Vikram?", r.json);
r = await guest("GET", `/api/w/${W}/games`);
check("games: guest sees every question, no right answers, no votes before answering", r.status === 200 && r.json.questions?.length === 16 && r.json.questions.every((q) => q.correct === null && q.counts === null) && r.json.leaderboard === null, r.json);
r = await guest("POST", `/api/w/${W}/games/answer`, { questionId: kharcheela.id, choice: 0 });
check("games: guest answers once and sees the %", r.status === 200 && r.json.question?.my_choice === 0 && r.json.question.total === 1 && r.json.question.counts?.[0] === 1, r.json);
r = await guest("POST", `/api/w/${W}/games/answer`, { questionId: kharcheela.id, choice: 1 });
check("games: a second answer is refused", r.status === 409 && r.json.error === "already_answered", r.json);
r = await guest("POST", `/api/w/${W}/games/answer`, { questionId: trivia, choice: 3 });
check("games: an answer outside the options is refused", r.status === 400, r.json);
r = await guest("POST", `/api/w/${W}/games/answer`, { questionId: trivia, choice: 1 });
check("games: guest gets the trivia right", r.status === 200 && r.json.question?.correct === null, r.json);
r = await guest2("POST", `/api/w/${W}/games/answer`, { questionId: kharcheela.id, choice: 1 });
check("games: Ravi votes the other way - 50/50", r.status === 200 && r.json.question?.total === 2 && r.json.question.counts.join() === "1,1", r.json);
r = await guest("POST", `/api/w/${W}/games`, { action: "reveal", revealed: true });
check("games: guests cannot reveal", r.status === 403, r.json);
r = await guest("PATCH", `/api/w/${W}/games/questions/${trivia}`, { correct: 0 });
check("games: guests cannot change questions", r.status === 403, r.json);
r = await owner("PATCH", `/api/w/${W}/games/questions/${trivia}`, { options: ["A", "B"] });
check("games: options are fixed once answered", r.status === 400 && r.json.error === "question_answered", r.json);
r = await owner("POST", `/api/w/${W}/games`, { action: "reveal", revealed: true });
check("games: owner reveals", r.status === 200 && r.json.revealed === true, r.json);
r = await guest("GET", `/api/w/${W}/games`);
check("games: after the reveal, right answers and the leaderboard", r.json.questions.find((q) => q.id === trivia)?.correct === 1 && r.json.leaderboard?.[0]?.name === "Meera" && r.json.leaderboard[0].score === 1 && r.json.leaderboard[0].is_me, r.json.leaderboard);
r = await guest2("POST", `/api/w/${W}/games/answer`, { questionId: trivia, choice: 1 });
check("games: no answering after the reveal", r.status === 409 && r.json.error === "answers_revealed", r.json);
r = await owner("POST", `/api/w/${W}/games`, { action: "reveal", revealed: false });
r = await owner("POST", `/api/w/${W}/games`, { action: "remove_standard" });
check("games: remove all standard questions keeps your own", r.status === 200 && r.json.questions.length === 1 && r.json.questions[0].id === trivia, r.json);
r = await owner("POST", `/api/w/${W}/games`, { action: "restore" });
check("games: bring the standard ones back", r.status === 200 && r.json.added === 15 && r.json.questions.length === 16, r.json);
r = await stranger("GET", `/api/w/${W}/games`);
check("games: strangers get nothing", r.status === 401 || r.status === 404, r.json);

r = await guest("GET", `/api/w/${W}/chat`);
const ann = r.json.rooms?.find((x) => x.kind === "announcements");
check("guest sees Announcements, not Admins", Boolean(ann) && !r.json.rooms.some((x) => x.kind === "admins"), r.json);
r = await guest("POST", `/api/w/${W}/chat/${ann.id}`, { action: "send", body: "Hi all" });
check("guest cannot post in admin-only Announcements", r.status === 403, r.json);
r = await owner("POST", `/api/w/${W}/chat/${ann.id}`, { action: "send", body: "Buses leave at 6" });
check("owner posts an announcement", r.status === 200 && r.json.message?.sender_name, r.json);
r = await owner("POST", `/api/w/${W}/chat`, { action: "create_group", name: "Cousins", userIds: [meeraId] });
check("owner makes a group with Meera", r.status === 200 && r.json.roomId, r.json);
const G = r.json.roomId;
r = await guest("POST", `/api/w/${W}/chat/${G}`, { action: "send", body: "See you there \u{1F483}" });
check("Meera chats in the group", r.status === 200, r.json);
const since = r.json.message.created_at;
r = await guest2("GET", `/api/w/${W}/chat/${G}`);
check("Ravi (not in the group) cannot open it", r.status === 404, r.json);
r = await owner("POST", `/api/w/${W}/chat/${G}`, { action: "members", add: [raviId], remove: [] });
check("owner adds Ravi", r.status === 200, r.json);
r = await guest2("POST", `/api/w/${W}/chat/${G}`, { action: "send", body: "Count me in" });
check("Ravi replies", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}/chat/${G}?since=${encodeURIComponent(since)}`);
check("Meera's poll gets only the new message", r.json.messages?.length === 1 && r.json.messages[0].sender_name === "Ravi", r.json);
const msgId = r.json.messages?.[0]?.id;
r = await guest("POST", `/api/w/${W}/chat/${G}`, { action: "remove_message", messageId: msgId });
check("guests cannot remove messages", r.status === 403, r.json);
r = await owner("POST", `/api/w/${W}/chat/${G}`, { action: "remove_message", messageId: msgId });
check("admin removes a message", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}/chat/${G}?since=${encodeURIComponent(since)}`);
check("removed message is gone for everyone", r.json.messages?.length === 0 && !r.json.visible?.includes(msgId), r.json);

r = await owner("POST", `/api/w/${W}/members/${meeraId}`, { action: "stay", room: "214", note: "Check-in from 2 pm" });
check("owner gives Meera room 214", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}`);
check("Meera sees her room", r.json.me.stay_room === "214" && r.json.me.stay_note === "Check-in from 2 pm", r.json.me);
r = await guest2("GET", `/api/w/${W}/guests`);
check("Ravi cannot see anyone's room", r.json.members?.every((m) => m.display_name === "Ravi"), r.json);

// ---- Making an admin from the guest list
r = await owner("POST", `/api/w/${W}/members/${raviId}`, { action: "make_admin" });
check("owner invites Ravi to be an admin", r.status === 200 && r.json.result === "invited", r.json);
r = await guest2("GET", `/api/w/${W}`);
check("Ravi sees the invite", r.json.me.admin_invited === true, r.json.me);
r = await guest2("POST", `/api/w/${W}/admin-invite`, { step: "accept" });
check("cannot accept without confirming an email", r.status === 401, r.json);
const raviEmail = `ravi.${Date.now()}@example.com`;
r = await guest2("POST", `/api/w/${W}/admin-invite`, { step: "email", email: raviEmail });
check("Ravi asks for a code", r.status === 200 && r.json.localCode === "123456", r.json);
r = await guest2("POST", `/api/w/${W}/admin-invite`, { step: "code", email: raviEmail, code: "123456" });
check("Ravi confirms and becomes admin", r.status === 200, r.json);
r = await guest2("GET", `/api/w/${W}`);
check("Ravi is a co-owner now", r.json.me?.role === "co_host" && r.json.me.admin_permissions.length === 6, r.json.me);
r = await guest2("GET", `/api/w/${W}/chat`);
check("and sees the Admins room", r.json.rooms?.some((x) => x.kind === "admins"), r.json);
r = await guest("POST", `/api/w/${W}/admin-invite`, { step: "email", email: "meera@example.com" });
check("someone not invited cannot use the admin flow", r.status === 400, r.json);

// ---- Founder console (local mode: any signed-in host)
r = await owner("GET", "/api/founder");
check("founder console loads", r.status === 200 && r.json.totals?.weddings >= 1 && r.json.weddings.length >= 1, r.json);
r = await guest("GET", "/api/founder");
check("guests cannot open the founder console", r.status === 401, r.json);

// ---- Our story 2.0: chapters with words, photos or a video link
const SC = `/api/w/${W}/story/chapters`;
r = await owner("POST", SC, { title: "How we met", whenLabel: "Monsoon 2019", place: "Delhi", body: "It was raining.", icon: "heart", hidden: false });
check("owner adds a chapter", r.status === 200 && r.json.id, r.json);
const CH = r.json.id;
r = await owner("POST", SC, { starters: ["proposal", "shoot"] });
check("starter chapters are added as drafts", r.status === 200 && r.json.ids?.length === 2, r.json);
const [PROP, SHOOT] = r.json.ids ?? [];
r = await owner("POST", SC, { title: "   " });
check("a chapter needs a title", r.status === 400, r.json);
r = await owner("PATCH", `${SC}/${PROP}`, { video: "https://evil.example/watch?v=dQw4w9WgXcQ" });
check("a link to another site is refused", r.status === 400 && r.json.error === "invalid_video_link", r.json);
r = await owner("PATCH", `${SC}/${PROP}`, { video: "javascript:alert(1)" });
check("a script link is refused", r.status === 400 && r.json.error === "invalid_video_link", r.json);
r = await owner("PATCH", `${SC}/${PROP}`, { video: "https://youtu.be/dQw4w9WgXcQ?si=x", body: "On one knee at sunset.", hidden: false });
check("a YouTube link is accepted", r.status === 200, r.json);
r = await owner("PATCH", `${SC}/${SHOOT}`, { video: "https://www.instagram.com/reel/C1a2B3c4D5e/?igsh=x" });
check("an Instagram reel is accepted", r.status === 200, r.json);
r = await owner("PATCH", `${SC}/${SHOOT}`, { video: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing" });
check("a Google Drive link is accepted", r.status === 200, r.json);
const sp = crypto.randomUUID();
r = await owner("POST", `${SC}/${CH}/photos`, { id: sp, width: 1, height: 1 });
check("start a chapter photo upload", r.status === 200 && r.json.upload?.url, r.json);
put = await fetch(new URL(r.json.upload.url, base), { method: "PUT", headers: r.json.upload.headers, body: jpeg });
check("upload the chapter photo", put.ok, put.status);
r = await owner("POST", `${SC}/${CH}/photos/${sp}`, { action: "complete" });
check("chapter photo goes live", r.status === 200, r.json);
const ghost = crypto.randomUUID();
await owner("POST", `${SC}/${CH}/photos`, { id: ghost, width: 1, height: 1 });
r = await owner("POST", `${SC}/${CH}/photos/${ghost}`, { action: "complete" });
check("a photo that never arrived cannot go live", r.status === 400 && r.json.error === "upload_missing", r.json);
r = await owner("DELETE", `${SC}/${CH}/photos/${ghost}`);
check("and is cleared", r.status === 200, r.json);
r = await owner("PATCH", `${SC}/${CH}`, { video: "https://youtu.be/dQw4w9WgXcQ" });
check("a chapter with photos cannot also take a video", r.status === 400 && r.json.error === "chapter_has_photos", r.json);
r = await owner("POST", `${SC}/${PROP}/photos`, { id: crypto.randomUUID(), width: 1, height: 1 });
check("a chapter with a video cannot also take photos", r.status === 400 && r.json.error === "chapter_has_video", r.json);
r = await owner("PUT", SC, { order: [PROP, CH, SHOOT] });
check("owner reorders the chapters", r.status === 200, r.json);
r = await guest("GET", `/api/w/${W}/story`);
check(
  "guest reads published chapters in order, never drafts",
  r.status === 200 && r.json.chapters?.length === 2 && r.json.chapters[0].id === PROP && r.json.chapters[0].video?.kind === "youtube" &&
    r.json.chapters[0].video.ref === "dQw4w9WgXcQ" && r.json.chapters[1].photos?.length === 1 && Boolean(r.json.chapters[1].photos[0].url) &&
    !r.json.chapters.some((c) => c.id === SHOOT),
  r.json,
);
r = await guest("GET", `/api/w/${W}`);
check("guest home knows there are 2 chapters", r.json.storyChapters === 2, r.json.storyChapters);
r = await guest("POST", SC, { title: "Forged" });
check("guests cannot add chapters", r.status === 403, r.json);
r = await guest("PATCH", `${SC}/${CH}`, { title: "Forged" });
check("guests cannot edit chapters", r.status === 403, r.json);
r = await guest("DELETE", `${SC}/${CH}`);
check("guests cannot delete chapters", r.status === 403, r.json);
r = await guest("POST", `${SC}/${CH}/photos`, { id: crypto.randomUUID(), width: 1, height: 1 });
check("guests cannot add chapter photos", r.status === 403, r.json);
r = await owner("DELETE", `${SC}/${SHOOT}`);
check("owner deletes a draft chapter", r.status === 200, r.json);
r = await owner("GET", `/api/w/${W}/story`);
check("owner sees the remaining chapters", r.json.chapters?.length === 2, r.json.chapters?.length);

// Rasm has no story: a second wedding on the Rasm pack
r = await owner("POST", "/api/weddings", { coupleOne: "Riya", coupleTwo: "Kabir", displayName: "Riya", startsOn: "2027-03-01", endsOn: "2027-03-01", city: "Jaipur" });
const W2 = r.json.id;
r = await owner("POST", `/api/w/${W2}/checkout`, { packId: "shagun", extraGuestBlocks: 0, extraPhotoBlocks: 0 });
r = await owner("POST", "/api/payments/demo", { orderId: r.json.orderId });
r = await owner("GET", `/api/w/${W2}`);
check("second wedding is on Rasm", r.json.wedding?.pack_id === "shagun" && r.json.wedding.status === "active", r.json.wedding);
r = await owner("POST", `/api/w/${W2}/story/chapters`, { title: "How we met", hidden: false });
check("Rasm cannot add chapters", r.status === 403 && r.json.error === "feature_locked", r.json);
r = await owner("POST", `/api/w/${W2}/story/chapters`, { starters: ["met"] });
check("nor starter chapters", r.status === 403, r.json);
const link2 = (await owner("GET", `/api/w/${W2}/links`)).json.links?.find((l) => l.role === "guest" && !l.function_id);
const rasmGuest = jar();
await rasmGuest("POST", `/api/join/${link2?.token}`, { name: "Neha" });
r = await rasmGuest("GET", `/api/w/${W2}/story`);
check("Rasm guests get no story", r.status === 200 && r.json.chapters?.length === 0 && r.json.photos?.length === 0, r.json);
r = await rasmGuest("GET", `/api/w/${W}/story`);
check("a guest of another wedding reads nothing of this story", r.status === 200 ? r.json.chapters?.length === 0 : r.status >= 400, r.json);

// ---- Laptop -> phone: the QR signs the phone in once
r = await owner("POST", "/api/auth/handoff", { next: `/w/${W}/admin` });
check("laptop gets a one-time phone code", r.status === 200 && /\/h\/[0-9a-f-]{36}$/.test(r.json.url), r.json);
const code = r.json.url.split("/h/")[1];
const phone = jar();
r = await phone("PUT", "/api/auth/handoff", { code });
check("phone trades the code for a session", r.status === 200 && r.json.next === `/w/${W}/admin`, r.json);
r = await phone("GET", `/api/w/${W}`);
check("phone opens the cockpit as the owner", r.json.me?.role === "owner", r.json.me);
r = await stranger("PUT", "/api/auth/handoff", { code });
check("the code works only once", r.status === 410, r.json);
r = await guest("POST", "/api/auth/handoff", { next: "/weddings" });
check("guests cannot make phone codes", r.status === 401, r.json);

// ---- Test panel: switch packs freely (test mode only)
r = await owner("GET", "/api/config");
if (r.json.testMode) {
  r = await owner("POST", `/api/w/${W}/test-pack`, { pack: "shagun" });
  check("test panel: switch to Rasm", r.status === 200, r.json);
  r = await owner("GET", `/api/w/${W}`);
  check("now on Rasm, chat locked", r.json.wedding.pack_id === "shagun" && !r.json.features.find((f) => f.feature_id === "chat")?.included, r.json.wedding);
  r = await owner("POST", `/api/w/${W}/test-pack`, { pack: "shahi" });
  r = await owner("GET", `/api/w/${W}`);
  check("test panel: Shahi unlocks every feature", r.json.wedding.pack_id === "shahi" && r.json.features.every((f) => f.included), r.json.features.filter((f) => !f.included));
  r = await guest("POST", `/api/w/${W}/test-pack`, { pack: "shagun" });
  check("guests cannot switch packs", r.status === 401 || r.status === 403, r.json);
  r = await owner("POST", `/api/w/${W}/test-pack`, { pack: null });
  r = await owner("GET", `/api/w/${W}`);
  check("test panel: back to unpaid", r.json.wedding.status === "draft", r.json.wedding);
  await owner("POST", `/api/w/${W}/test-pack`, { pack: "shahi" });
} else {
  console.log("skip  test panel checks (test mode off)");
}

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
