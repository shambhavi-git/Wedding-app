# 04 - Reliability, operations, payments, AI parsing, distribution

Review date: 2026-11-29. Scope: SRE / platform review of the brief (`docs/00-product-brief.md`) before code. Every vendor, price, policy and tax figure has its source URL next to it. Anything marked **[unverified]** was not confirmed on a page opened during this review.

## Summary

- **The stack is fine, but no free tier anywhere in production.** Vercel Hobby is contractually "personal or non-commercial use" only (https://vercel.com/legal/terms, s.4) and Supabase Free projects "are paused after 1 week of inactivity" with no automatic backups (https://supabase.com/pricing). None of Vercel Pro, Supabase Pro or Cloudflare R2 gives us an uptime SLA; SLAs are Enterprise-only (https://supabase.com/sla, https://vercel.com/pricing, https://www.cloudflare.com/r2-service-level-agreement/). We must design to survive vendor incidents, not rely on contracts.
- **The biggest single trap: Supabase Realtime limits.** Pro *with the default spend cap on* allows 500 concurrent Realtime connections and 500 messages/s per project; "Pro (no spend cap)" allows 10,000 and 2,500 (https://supabase.com/docs/guides/realtime/limits). One 600-guest wedding would hit the capped limit by itself. Turn the spend cap off and/or make the gallery work by polling, with Realtime only as a speed-up.
- **The event-day experience must be "offline-first, upload-later".** Venues have poor networks, and every vendor had incidents in the last 8 weeks (Supabase 42, Vercel 34 incl. 15 major/critical, R2 several incl. "Elevated R2 errors for buckets in APAC region" on 25 Nov 2026). Itinerary/menus cached on the phone, photos queued on the device and uploaded with retries, gallery served via CDN.
- **Phone OTP for guests is the weakest link.** Indian SMS needs TRAI DLT compliance (flagged by https://supabase.com/docs/guides/auth/phone-login) and fails in venues with bad signal. Recommend: guests enter via a signed per-wedding link/QR plus their name; OTP only for hosts (and optional for guests).
- **AI parsing is cheap and safe if a human always confirms.** About $0.05 per invite on Claude Sonnet 5.5 ($2 / $10 per MTok, https://platform.claude.com/docs/en/about-claude/pricing), using schema-constrained structured output; the host must review and confirm every field before the wedding goes live. Payments: Razorpay Orders + server-side signature check + idempotent webhooks. GST at 18% from day one is likely only if turnover passes ₹20 lakh, but get an accountant's view before the first paid wedding.

## Failure-mode table (during a live function)

L = likelihood, I = impact (H/M/L).

| # | Failure | L | I | Detection | Mitigation |
|---|---|---|---|---|---|
| 1 | Venue has weak/no mobile data | **H** | H | Client-side offline flag, upload queue length in telemetry | Itinerary/menu/venue cached on phone (service worker + IndexedDB); photos saved locally and queued; "will upload when online" banner; venue Wi-Fi QR in pre-event checklist |
| 2 | Supabase Realtime limit hit (`too_many_connections`, `tenant_events`) | **H** if capped | M | Realtime logs; Sentry breadcrumb on disconnect | Spend cap off (10k conns); gallery refreshes by polling a cached endpoint every 10-20 s; Realtime optional |
| 3 | Supabase API/DB incident (e.g. "Elevated Error rates for All Supabase project APIs", 13 Nov 2026, https://status.supabase.com/history) | M | H | Uptime check on health endpoint; Sentry spike | Cached reads keep working; uploads go straight to R2 with presigned URLs fetched in batches ahead of time; metadata writes queued and replayed |
| 4 | DB connection exhaustion from serverless functions | M | H | Pooler errors in Sentry | Transaction pooler on port 6543, `max: 1` per client, prepared statements off (https://supabase.com/docs/guides/database/connecting-to-postgres); Small compute (400 pooler conns, https://supabase.com/pricing) |
| 5 | R2 errors/latency (e.g. 25 Nov 2026 APAC errors, https://www.cloudflarestatus.com/history) | M | M | Upload failure rate metric | Client retries with backoff; photo stays on phone until upload confirmed; never delete local copy on failure |
| 6 | Cloudflare global edge outage (18 Nov 2025, ~6 h, CDN 5xx, https://blog.cloudflare.com/18-november-2025-outage/) | L | H | External uptime check | Cached app shell still opens; accept that the gallery is degraded; status banner |
| 7 | Vercel incident (15 major/critical Jul-Nov 2026, mostly builds/dashboard, https://www.vercel-status.com/api/v2/incidents.json) | M | M-H | Uptime check | Change freeze means no deploys on event days; app shell served from service-worker cache |
| 8 | Bad deploy mid-event | M | **H** | Sentry release health; synthetic E2E after deploy | Freeze 48 h before to 24 h after any booked function; Instant Rollback (Hobby and Pro, https://vercel.com/pricing); Skew Protection (Pro) |
| 9 | Bad DB migration | L-M | H | Migration CI against staging copy | Expand/contract migrations only; no destructive migration during freeze; daily backups (Pro: 7 days, https://supabase.com/docs/guides/platform/backups) |
| 10 | Expired/rotated keys (Razorpay, Claude, R2, SMS) | L | H | Daily synthetic check of each integration; calendar reminders | Key inventory with expiry dates; staging uses separate keys |
| 11 | Domain/DNS expiry or misconfig | L | H | Uptime check; registrar auto-renew alerts | Auto-renew + 2-year registration; DNS change only outside freezes |
| 12 | OTP SMS not delivered (DLT, operator filtering, no signal) | **H** | H | OTP request vs. verify ratio | Guests use signed link; OTP only for hosts; WhatsApp OTP only via Twilio/Twilio Verify in Supabase (https://supabase.com/docs/guides/auth/phone-login) |
| 13 | Payment webhook missed / delayed | M | M (before event) | Reconciliation job | Unlock on verified signature **or** webhook **or** API fetch; webhook retries for 24 h then the webhook is disabled (https://razorpay.com/docs/webhooks/best-practices/) |
| 14 | Guest phone storage full | M | M | `QuotaExceededError` caught | Compress before saving; show clear message; upload-then-free queue (Safari throws `QuotaExceededError`, https://webkit.org/blog/14403/updates-to-storage-policy/) |
| 15 | Browser kills tab / evicts storage | **H** (iOS) | M | Queue resumes on reopen | Persist queue in IndexedDB; request `navigator.storage.persist()`; Safari may delete script-created data after 7 days without interaction (https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), so never rely on the phone as long-term storage |
| 16 | Usage cap / spend cap pauses service | M | **H** | Billing alerts | Vercel Pro default on-demand budget $200 and optional hard pause (https://vercel.com/pricing): set alerts, never "pause on limit"; Supabase spend cap off with billing alerts |
| 17 | Data leaks across weddings/functions (RLS bug) | L-M | **H** | RLS test suite in CI | Every table keyed by `wedding_id`; R2 keys prefixed `wedding/function/`; signed URLs with short expiry; automated cross-tenant tests |
| 18 | Claude API down/slow during setup | L-M | L (not event-day) | Parse job status | Parsing happens days before; manual entry form always available |

## Findings by section

### 1. Plan tiers needed (verified)

- **Vercel Pro required.** Hobby: "You shall only use the Services under a Hobby plan for your personal or non-commercial use" (https://vercel.com/legal/terms). Pro is $20/month per developer seat with $20 included credit (https://vercel.com/pricing). Vercel's 99.99% SLA (https://vercel.com/legal/sla) is listed only under Enterprise on the pricing page.
- **Supabase Pro required.** Free pauses after 1 week of inactivity and has no automatic backups; Pro from $25/month, daily backups kept 7 days; PITR is an add-on at ~$100/month per 7 days (https://supabase.com/pricing, https://supabase.com/docs/guides/platform/backups). Uptime SLA (99.9%) is Enterprise only (https://supabase.com/sla). Status history shows 42 incidents 6 Oct-27 Nov 2026, none named for ap-south-1 except a planned pooler maintenance on 10 Dec 2026, 11:00-13:00 UTC (https://status.supabase.com/history). **Action: put the project in ap-south-1 (Mumbai) and check every planned maintenance against booked weddings.**
- **R2:** $0.015/GB-month, Class A $4.50/M, Class B $0.36/M, free tier 10 GB, "no charges for egress" (https://developers.cloudflare.com/r2/pricing/). Zero egress matters a lot here, since downloads are the product. The R2 99.9% SLA reads as an Enterprise document (https://www.cloudflare.com/r2-service-level-agreement/).
- **Razorpay:** 2% platform fee on UPI, domestic cards and netbanking, 18% GST on the fee, no setup fee, T+2 settlement (https://razorpay.com/pricing/). Its status page did not render for review (https://status.razorpay.com/) **[uptime history unverified]**.

### 2. Graceful degradation, per screen

| Screen | Normal | When a dependency is down |
|---|---|---|
| Itinerary / venue / dress code | Server data | Served from phone cache with a "last updated hh:mm" stamp. **Fully works offline.** |
| Menus | Server data | Same as itinerary |
| Map link | Google Maps deep link | Venue address shown as text; link opens when online |
| Camera / upload | Upload to R2 via presigned URL | Saves to local queue; badge "12 photos waiting"; retries with backoff; never loses a photo |
| Gallery | CDN-served thumbnails, polling or Realtime | Shows cached thumbnails; "new photos paused" banner; downloads of cached items still work |
| Login | Signed link (guest), OTP (host) | Guests already holding a session keep working offline; session lifetime covers the whole wedding |
| Host admin | Live | Read-only banner; edits queued or blocked with a clear message |
| Payment / setup | Razorpay, Claude | Not on event day; "try again" plus manual setup |

**Pre-cache on the phone at first open** (and refreshed silently): app shell, wedding + all function details, menus, venue text, guest's own session, and thumbnails for the most recent ~200 gallery items. Ask for persistent storage after first login.

### 3. Release and testing process (one founder + AI assistant)

- **Environments:** local → Vercel preview per branch (connected to a **staging** Supabase project, separate R2 bucket, Razorpay test keys) → production. Never point previews at the production DB.
- **Migrations:** SQL files in git, applied by CI to staging first, then prod via a manual "promote" step. Expand/contract only (add column → backfill → switch code → drop later). Take a manual backup before each prod migration.
- **Automated tests (gate on every PR):**
  - Unit: date/time handling (IST, multi-day functions), pack entitlements, invoice numbering.
  - **RLS tests:** a script that creates two weddings and three roles each and asserts that every table and every storage path refuses cross-wedding and cross-function reads/writes. This is the "nothing ever mixes" guarantee, so it blocks merges.
  - E2E with Playwright on mobile viewports (Pixel-class Android Chrome and iPhone Safari/WebKit profiles): guest join via QR link, view itinerary offline (network throttled to "offline"), take/upload 5 photos on a flaky network, gallery appears on a second device, host purchase in Razorpay test mode.
- **Load testing (k6), before first paid wedding and before peak season.** Model one big wedding = 600 guests; design for 10 concurrent weddings and test at 3x:
  - 6,000 concurrent guest sessions; gallery refresh every 15 s → ~400 req/s on the gallery endpoint (test 1,200).
  - Burst upload: 20% of guests upload 5 photos in 10 minutes after a key ritual → ~1 upload/s per wedding, 10/s across weddings (test 30/s).
  - Targets: p95 API < 500 ms, error rate < 0.1%, upload success after retries 100% in test, no pooler errors, Realtime below 50% of its limit.
- **Feature flags:** a `flags` table read at app start, per wedding, so a broken module (e.g. Realtime, downloads-as-zip) can be switched off without a deploy.
- **Change freeze:** a calendar of booked functions drives an automatic CI block on production deploys from 48 h before to 24 h after. Emergency fixes only via rollback.
- **Rollback:** Vercel Instant Rollback for code; DB rollback is a forward-fix migration, with PITR as last resort once affordable.

### 4. Observability and support

- **Sentry** for front-end + server errors with release tracking; free Developer plan (5k errors, 1 user) to start, Team $29/month for 50k errors (https://sentry.io/pricing/).
- **Uptime/alerts:** Better Stack free plan gives 10 monitors with Slack/email alerts; phone-call alerting is on the paid Responder at $34/month (https://betterstack.com/pricing). Monitor: home page, health endpoint (DB + R2 + auth), Razorpay webhook freshness, a synthetic upload every 5 min.
- **Admin "live events" dashboard:** weddings with a function today, active guests, uploads/min, failed uploads, queue backlog reported by clients, OTP success ratio, last error. Red/amber/green per wedding.
- **Pre-event checklist (T-3 days and T-1 day):** guest links tested on one Android and one iPhone; venue Wi-Fi details added; host has printed QR; functions/times confirmed; storage allowance headroom > 2x; no planned vendor maintenance in the window; deploy freeze active; on-call person named.
- **Event-day runbook:** who watches the dashboard; per-failure steps (switch gallery to polling, disable a module flag, roll back, post a banner); message templates for the host; when to escalate.
- **Support channel:** in-app "Help" with 5 self-serve answers and a WhatsApp Business link (prefilled with wedding ID); host gets a direct WhatsApp number; we message the host proactively if our dashboard shows a problem.
- **Honest promise to sell:** "Itinerary and menus keep working even without internet. Photos are never lost: if the network fails they upload later. If the live gallery is unavailable for more than 30 minutes during a function, we refund X% of the pack." Do **not** promise uptime percentages: our vendors give us none at our tier.

### 5. Payments (Razorpay)

Flow: server creates an Order for every payment → Checkout with that `order_id` → server verifies HMAC-SHA256 of `order_id|payment_id` using **our** stored order ID ("Do not use the `razorpay_order_id` returned by Checkout") → unlock → webhook `order.paid` as a second path; auto-capture on (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/).

- **Idempotency:** store `x-razorpay-event-id` with a unique constraint; delivery is at-least-once, can arrive out of order, must get a 2xx within 5 s or it is retried, retries run 24 h and then the webhook is disabled (https://razorpay.com/docs/webhooks/best-practices/). So: acknowledge fast, process in a queue, and run a nightly reconciliation against the Payments API.
- **Unlock state machine:** `created → paid → unlocked`, with unlock keyed on order ID so it can only happen once.
- **Refunds:** normal refunds 5-7 working days; instant refunds possible; not possible after 6 months (https://razorpay.com/docs/payments/refunds/). Whether Razorpay returns its fee on refund is **[unverified]**.
- **GST basics (accountant must confirm):**
  - Registration threshold for service suppliers is ₹20 lakh aggregate turnover, ₹10 lakh in special category states (CGST Act s.22, via https://razorpay.com/learn/gst-registration-limits/; the CBIC page https://taxinformation.cbic.gov.in/... failed TLS so the statute text was **not** opened). That article also lists interstate suppliers and e-commerce operators among those who must register; how that applies to us selling to couples in other states is for the accountant.
  - Rate: 18% is widely reported for SAC 9983 IT services (secondary sources only; the official PDF https://www.gstcouncil.gov.in/sites/default/files/2024-02/gstservicerates.pdf could not be read) **[unverified]**. Whether this counts as "online information and database access or retrieval" (OIDAR) changes invoice rules (see below).
  - Invoice (Rule 46): supplier GSTIN, consecutive serial ≤16 characters unique per FY, date, SAC, description, taxable value, rate and amount, place of supply; buyer name/address for unregistered recipients only at ≥₹50,000 unless they ask; e-invoices need no signature (https://gstzen.in/a/tax-invoice-cgst-rule-46.html). For OIDAR to unregistered recipients, recipient name/address may be needed regardless of value (search summary, **[unverified]**).
  - We buy Vercel/Supabase/Anthropic/Cloudflare services from abroad in USD; once registered, reverse charge on imported services likely applies **[unverified, accountant]**.

### 6. AI invite parsing

- **Model and cost:** Claude Sonnet 5.5 at $2 input / $10 output per MTok; Opus 5.5 $4 / $20; Haiku 5.5 $0.10 / $0.50 (https://platform.claude.com/docs/en/about-claude/pricing). Images cost ⌈w/28⌉×⌈h/28⌉ tokens, capped at 4,784 tokens on high-res models (https://platform.claude.com/docs/en/build-with-claude/vision); PDFs ~1,500-3,000 text tokens per page plus the page image (https://platform.claude.com/docs/en/build-with-claude/pdf-support). A 3-image invite + 3k prompt ≈ 17k input + 2k output ≈ **$0.05 on Sonnet 5.5, ~$0.11 on Opus 5.5**. Even with retries and a second-opinion pass, under ₹25 per wedding.
- **Structured output:** use `output_config.format` with `json_schema`; responses are guaranteed to match the schema; no numeric or length constraints in the schema, so validate those in code (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).
- **Schema design:** for each function: name (original script + English), date as ISO + `date_text_as_printed`, `calendar_reference` (e.g. tithi/month mentioned), time + `time_text_as_printed`, venue name/address, dress code, plus `confidence` (high/medium/low) and `source_quote` per field, and an `unreadable_regions` list. Never let the model *convert* a Hindu-calendar mention into a Gregorian date silently: if only a tithi is printed, leave the date empty and ask the host.
- **Reliability steps:** pre-process (rotate, crop, resize to the 2,576 px long-edge limit); for photos of cards ask for retakes if blurry; PDFs sent as documents. Run on Sonnet; if any field is low confidence or validation fails (date outside the plausible window, end before start), re-run on Opus. Build a test set of 30-50 real invites (Hindi, Marathi, Gujarati, Tamil, Telugu, Bengali, decorative English fonts) and measure field accuracy before launch.
- **Mandatory human review:** the host sees each field next to a crop of the source and must tick "confirmed" for every function before guests can be invited. Manual entry form always available as fallback.

### 7. Distribution (store apps, later)

- **Apple:** unlocking features in the app requires in-app purchase (3.1.1); link-outs to other payment are banned outside the US storefront unless an entitlement applies (3.1.1(a), 3.1.3); 3.1.3(e) exempts only "physical goods or services that will be consumed outside of the app" (https://developer.apple.com/app-store/review/guidelines/). Our packs unlock in-app features, so selling inside an iOS app would need IAP. No India-specific rule found on the page read. 4.2: apps must be "beyond a repackaged website" - a thin Capacitor wrapper risks rejection; it needs real native value (camera, background upload, push).
- **Google Play:** Play Billing required for in-app digital features; apps "may not lead users to a payment method other than Google Play's billing system" except via eligible programs (https://support.google.com/googleplay/android-developer/answer/9858738). India: alternative billing is allowed, with the Play service fee reduced by 4% (still payable), transactions reported within 24 h, PCI DSS certification required (https://support.google.com/googleplay/android-developer/answer/13306652).
- **Recommendation:** keep selling only on the website. Store apps, if ever, should be guest/host companion apps with **no purchase UI and no link to pricing**. Whether a pure "consumption" app is acceptable to both stores for a web-bought pack (e.g. Apple 3.1.3(b) multiplatform) was **not verified**; check before building.

### 8. Verdict on the stack

Keep it: Next.js PWA on Vercel Pro, Supabase Pro in Mumbai, R2 for media, Claude for parsing, Razorpay. Changes:
1. Supabase spend cap **off** (with billing alerts) to lift Realtime to 10,000 connections; gallery must work by polling.
2. Uploads go **phone → R2 direct** (presigned URLs), never through Vercel functions; thumbnails made on the phone before upload; avoid Vercel Image Optimization (metered, https://vercel.com/docs/limits/fair-use-guidelines).
3. Serve gallery files from an R2 custom domain behind Cloudflare cache.
4. Guest login by signed link; host login by OTP/email. Use an Indian DLT-registered SMS provider via a custom hook **[hook support unverified]** or Twilio.
5. Small compute ($15) on Supabase for 400 pooler connections.

## Monthly production budget (minimum reliable)

| Item | USD/month | Source |
|---|---|---|
| Vercel Pro (1 seat) | 20 | https://vercel.com/pricing |
| Supabase Pro | 25 | https://supabase.com/pricing |
| Supabase Small compute | 15 (whether Pro credits offset part of this is **[unverified]**) | https://supabase.com/pricing |
| R2 (e.g. 500 GB stored, 2M uploads) | ~16.5 | https://developers.cloudflare.com/r2/pricing/ |
| Sentry Team | 29 (or 0 in pilots) | https://sentry.io/pricing/ |
| Better Stack Responder (phone alerts) | 34 (or 0 with free plan + Slack) | https://betterstack.com/pricing |
| Claude API (~50 parses) | < 5 | pricing page above |
| SMS/WhatsApp OTP, domain, email | 5-15 **[unverified]** | - |
| **Minimum (pilots)** | **~$85** | |
| **Recommended (paid launch)** | **~$150** | |
| + PITR 7 days (once revenue allows) | +100 | https://supabase.com/docs/guides/platform/backups |

Plus Razorpay 2% + 18% GST per sale (~₹283 on a ₹12,000 pack). At ~₹88/$ (**assumed rate**), recommended setup ≈ ₹13,000/month, i.e. about one pack a month covers infrastructure.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Realtime connection cap hit at a large wedding | **High** | Spend cap off; polling fallback; load test at 3x |
| Venue network failure makes app look broken | **High** | Offline cache + local upload queue; messaging to host |
| Guest OTP not delivered | **High** | Signed-link guest access; OTP for hosts only |
| Bad deploy/migration during a function | **High** | Automated freeze calendar, rollback, expand/contract migrations |
| Cross-wedding data leak via RLS/storage bug | **High** | RLS test suite as merge gate; prefixed storage keys; short signed URLs |
| Vendor incident (no SLA at our tier) | Medium | Degradation design; honest refund promise |
| iOS storage eviction / tab killed loses queued photos | Medium | IndexedDB queue, persist() request, prompt to keep app open until "all uploaded" |
| Payment captured but pack not unlocked | Medium | Three unlock paths + nightly reconciliation |
| AI misreads date/venue | Medium | Mandatory field-by-field host confirmation |
| Free-tier use breaches Vercel terms / Supabase pauses | Medium | Paid tiers from first pilot |
| GST non-compliance | Medium | Accountant review before first paid sale |
| Store rejection / forced IAP | Low (deferred) | Web-only sales; no store apps until proven |

## What needs an accountant or lawyer

- Whether we must register for GST before ₹20 lakh (interstate B2C services; e-commerce operator status), the exact SAC and rate, and whether the service is OIDAR.
- Invoice format, numbering and whether e-invoicing applies; reverse charge on imported SaaS.
- Refund policy wording and consumer-law obligations; terms of service and privacy policy, including consent for guest photos and phone numbers under India's DPDP Act **[not researched here]**.
- Liability limits for "event-day failure" refunds.
- Before any store launch: legal read of Apple 3.1.3(b) and Google's consumption-only rules.

## Sources

- https://vercel.com/pricing ; https://vercel.com/legal/terms ; https://vercel.com/legal/sla ; https://vercel.com/docs/plans/hobby ; https://vercel.com/docs/limits/fair-use-guidelines ; https://www.vercel-status.com/api/v2/incidents.json
- https://supabase.com/pricing ; https://supabase.com/sla ; https://supabase.com/docs/guides/platform/backups ; https://supabase.com/docs/guides/realtime/limits ; https://supabase.com/docs/guides/auth/phone-login ; https://supabase.com/docs/guides/database/connecting-to-postgres ; https://status.supabase.com/history
- https://developers.cloudflare.com/r2/pricing/ ; https://www.cloudflare.com/r2-service-level-agreement/ ; https://www.cloudflarestatus.com/history ; https://blog.cloudflare.com/18-november-2025-outage/
- https://razorpay.com/pricing/ ; https://razorpay.com/docs/webhooks/ ; https://razorpay.com/docs/webhooks/best-practices/ ; https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ ; https://razorpay.com/docs/payments/refunds/ ; https://status.razorpay.com/ (did not render)
- https://platform.claude.com/docs/en/about-claude/pricing ; https://platform.claude.com/docs/en/build-with-claude/vision ; https://platform.claude.com/docs/en/build-with-claude/pdf-support ; https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- https://developer.apple.com/app-store/review/guidelines/ ; https://support.google.com/googleplay/android-developer/answer/9858738 ; https://support.google.com/googleplay/android-developer/answer/13306652
- https://webkit.org/blog/14403/updates-to-storage-policy/ ; https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- https://sentry.io/pricing/ ; https://betterstack.com/pricing
- GST (secondary): https://razorpay.com/learn/gst-registration-limits/ ; https://gstzen.in/a/tax-invoice-cgst-rule-46.html ; attempted but unreadable: https://taxinformation.cbic.gov.in/ (TLS error), https://www.gstcouncil.gov.in/sites/default/files/2024-02/gstservicerates.pdf
