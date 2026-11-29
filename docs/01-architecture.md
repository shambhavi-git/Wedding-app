# Architecture (v1.0, 2026-11-29)

Built from the brief and the four research reports in `research/` (sources are cited there).
Where reports disagreed, the decision and the reason are recorded in section 9.

## 1. Principles

1. **The wedding day works on a bad network.** Everything a guest needs at the venue is on
   their phone before they arrive; photos queue on the phone and upload when they can.
2. **Isolation is enforced by the database, not by app code.** A bug in a screen cannot show
   one wedding's data to another.
3. **Media never passes through our app servers.** Phones upload straight to storage; photos are
   served through a CDN worker. Our servers only hand out short-lived permissions.
4. **No single vendor outage stops a function.** No vendor offers us an uptime guarantee at
   our price, so the app degrades gracefully instead of relying on one.
5. **Fewer features, never broken.** Launch scope is in `02-build-plan.md`.

## 2. System overview

```
 Guest / host phone (PWA, Next.js)
   |  app shell + itinerary + menus cached offline (service worker + IndexedDB)
   |  photo queue in IndexedDB -> compress on phone -> upload when signal allows
   |
   |-- HTTPS --> Vercel (Next.js app, Pro plan)
   |               - pages, server actions, API routes
   |               - issues 5-min presigned UPLOAD URLs (one object, fixed type and size)
   |               - Razorpay order creation + webhook handler
   |               - Claude API call for invite parsing
   |
   |-- SQL over HTTPS --> Supabase Postgres (Pro, Mumbai region)
   |               - auth (host phone OTP via Indian DLT SMS provider + WhatsApp fallback)
   |               - all tables with RLS; every row carries wedding_id
   |
   |-- PUT (presigned) --> Cloudflare R2 (private bucket "media")
   |
   |-- GET --> media.<domain>  Cloudflare Worker
                   - checks a wedding-scoped signed token
                   - serves thumbnails/full images from R2 via CDN cache
                   - serves the "new photos since X" feed (edge-cached ~15 s)

 Background (Cloudflare Queue / cron):
   - verify each upload (type, size, pixel count), strip GPS, make thumbnails if the phone didn't
   - build "download all" ZIP per function after it ends
   - nightly: Razorpay reconciliation, backup copy of media to a second bucket/provider
```

## 3. Data model (Postgres)

Every table has `wedding_id`. Child tables use composite foreign keys so the database itself
rejects a row that points at another wedding.

| Table | Key columns | Notes |
|---|---|---|
| `weddings` | id, title, theme, pack_id, guest_cap, status, starts_on, ends_on, purge_after | status: draft / active / archived; pack, cap, status and purge date change only from server code |
| `functions` | (wedding_id, id), name, starts_at, ends_at, venue_id, dress_code, visibility | visibility: all guests or listed groups |
| `venues` | (wedding_id, id), name, address, map_url | |
| `menus` | (wedding_id, id), function_id, meal, items jsonb, sort | |
| `guest_groups` | (wedding_id, id), name | e.g. "Family", "Bride's friends" |
| `function_groups` | (wedding_id, function_id, group_id) | groups that may see a `groups`-visibility function |
| `memberships` | (wedding_id, user_id), role, display_name, phone, scope, joined_via_link_id, status | role: owner / co_host / guest / photographer; scope: wedding / functions (joined only via function links); status: active / removed |
| `membership_groups` | (wedding_id, user_id, group_id) | replaces a `group_ids` array so every link is a composite FK |
| `function_access` | (wedding_id, function_id, user_id), via_link_id | granted by joining with a function link, or by a host |
| `join_links` | (wedding_id, id), function_id (null = whole wedding), token, valid_from, valid_until, revoked_at | shareable link/QR; readable by hosts only; one active link per wedding/function; reset = revoke + new row |
| `media` | (wedding_id, id), function_id, uploader_id, r2_key, thumb_key, width, height, taken_at, status, hidden_by | status: pending / live / rejected / deleted |
| `media_reports` | (wedding_id, id), media_id, reporter_id, reason, resolved_at | guest reports for takedown (IT Rules) |
| `orders` | (wedding_id, id), pack_id, razorpay_order_id, amount_paise, status | |
| `payment_events` | razorpay_event_id PK, payload, processed_at | idempotency for webhooks |
| `audit_log` | wedding_id, actor_id, action, target, at | host and admin actions |
| `parse_jobs` | (wedding_id, id), file_key, result jsonb, confidence jsonb, confirmed_at | AI invite parsing |

Schema, policies and tests: `supabase/` (see `supabase/README.md`).

Access rule (RLS), in one line: a user may read rows of wedding W only if they have an active
membership in W, and for function-scoped rows only if the function is visible to their groups.
Writes are narrower (hosts edit setup; guests insert their own media and delete only their own).

R2 object keys: `w/<wedding_id>/f/<function_id>/<media_id>/{orig,thumb,web}.<ext>`.
Keys are random UUIDs, the bucket is private, and nothing is ever public.

## 4. Key flows

**Host setup.** Phone OTP sign-in -> upload invite (image/PDF) -> Claude parses to a strict
schema with per-field confidence and the source text it read -> host reviews every field on a
confirm screen (nothing is published unconfirmed; low-confidence fields are highlighted; a
Hindu-calendar date with no Gregorian date is left blank for the host) -> add menus, guest
list, groups -> pick theme -> choose pack -> pay (Razorpay) -> send invites.

**Guest join (open, no approval - product owner decision 2026-11-29).** The host shares one
wedding link / QR any time: in advance on WhatsApp, or printed and displayed AT the function.
Anyone who opens it joins instantly: enter name (optional phone) -> a long-lived session is
created on the phone (weeks) -> the app caches the wedding offline. No OTP, no approval, no
waiting. Safeguards that add no friction for guests:
- The link carries a random, unguessable wedding token (not the wedding name or slug).
- Host can **reset the link/QR** at any time (old link stops working for new joins); can
  **remove any guest** (takes effect on their next request); sees a live "who joined" list.
- Optional per-function link: a function's gallery can be set to "only people who joined with
  this function's link/QR" (e.g. a family-only haldi), still with no approval step.
- Optional link window: host can set the link to work only from X days before to Y days after.
- Joins are rate-limited per phone/IP, and capped at the pack's guest limit (host is warned
  near the cap and can upgrade in-app, never silently blocked mid-function: a 10% grace margin
  applies during a live function).
- Host can remove any photo; guests can report one.
Trade-off accepted: anyone holding the link/QR can see that wedding's itinerary, menus and
gallery until the host resets it.

**Photo upload.** Capture via the phone's own camera (`<input capture>`, reliable on iOS and
Android) -> photo saved into IndexedDB queue immediately -> compressed on phone (long edge
~2560 px, JPEG/WebP ~0.8; HEIC handled) and GPS stripped -> app asks Vercel for a presigned
PUT (5 min, exact key/type/size) -> phone uploads to R2 -> app confirms -> background check
marks it live. The queue retries with backoff and resumes every time the app opens. The UI
always shows an honest count: "12 waiting to upload". iOS cannot upload in the background,
so the app tells iPhone users to keep it open until the count reaches zero.

**Gallery.** Paged list from Postgres (cursor pagination); thumbnails from the media Worker.
New photos appear by polling an edge-cached feed every ~15-20 s while the gallery is open.
Download: single photo direct; "download all" is a pre-built ZIP per function (host first,
then guests if the pack includes it).

**Payment.** Server creates the Razorpay order -> checkout -> server verifies the signature
-> webhook (signature checked on raw body, deduplicated by event id) marks the order paid ->
pack unlocks only after capture is confirmed. Nightly reconciliation catches missed webhooks.

## 5. Offline behaviour (what each screen does with no signal)

| Screen | No signal |
|---|---|
| Home, itinerary, venues, menus | Work fully from the phone cache; show "last updated" time |
| Camera / upload | Works; photos queue; banner shows queue count |
| Gallery | Shows already-loaded photos; banner "Showing saved photos" |
| Host editing | Read-only with a clear message; edits need signal |
| Payment | Not available offline (done before the event) |

## 6. Reliability and operations

- Environments: local -> preview (every branch) -> production. Separate Supabase projects and
  R2 buckets for preview and production.
- Database changes only through versioned migrations; every migration runs against the RLS
  test suite in CI before it can merge.
- Automatic deploy freeze from 48 h before to 24 h after any booked function; rollback is one click.
- Monitoring: Sentry (app errors), uptime checks on app + media Worker + Supabase, alerts to
  the founder's phone; an admin screen of live weddings, queue backlogs and upload error rates.
- Backups: Supabase daily backups (PITR when revenue allows); media copied nightly to a second
  bucket on a different provider.
- Event-day runbook and pre-event checklist live in `docs/` (written in Phase 5).

## 7. Security and privacy

- Service-role and R2 keys exist only on the server; CI fails if one appears in client code.
- RLS on every table; CI fails if any table lacks RLS or policies.
- Upload checks: allowed types, size cap, pixel cap, re-encode, EXIF GPS stripped.
- Moderation: hosts can hide/delete any photo; guests can delete their own; takedown within
  24 h (IT Rules) via in-app report.
- India DPDP Act: core duties apply from about May 2027. We build to them from day one: clear
  notice and consent on join, children's photos handled per legal advice, retention limits
  (`purge_after`), erasure on request, breach process.
- Face-match is **not** built until a lawyer signs off (biometric data, children).

## 8. Stack and plans

| Layer | Choice | Plan |
|---|---|---|
| App | Next.js 16 PWA, TypeScript, Tailwind | Vercel Pro (Hobby forbids commercial use) |
| Database + auth | Supabase Postgres, RLS | Pro, Mumbai region (region cannot change later) |
| Media | Cloudflare R2 + Worker + Queues | Workers Paid |
| SMS OTP (hosts) | Indian DLT-registered provider via Supabase Send-SMS hook; WhatsApp OTP fallback | per message |
| AI parsing | Claude API (Sonnet-class model) | per call, about $0.05 per invite |
| Payments | Razorpay | 2% + GST on fee |
| Errors | Sentry | free -> team |
| Tests | Vitest, pgTAP (RLS), Playwright (mobile), k6 (load) | free |

Estimated platform cost: about $85/month for pilots, about $150/month at paid launch,
+$100/month for point-in-time recovery once revenue allows.

## 9. Decisions where the research disagreed

| Topic | Options | Decision | Why |
|---|---|---|---|
| Live gallery updates | Supabase Realtime vs polling | Polling an edge-cached feed; no Realtime at launch | Realtime limits (500 connections on default Pro) are exceeded by one large wedding; polling scales on the CDN |
| Guest login | Phone OTP for all vs signed links | Personal invite links + long sessions; OTP only for hosts | OTP fails at venues, costs per message, hard for elders |
| Venue QR / link | Open access vs approval | **Open: scan and join instantly, no approval** (owner decision) | Zero friction at the function matters most; risk of forwarded links handled by link reset, guest removal, per-function links and optional link window |
| Video | Include vs exclude | Excluded at launch | Cost and complexity; revisit with pilot feedback |
| Exchange rate in cost models | INR 88 vs 94 per USD | Use INR 94 (conservative) | Higher cost assumption is safer for pricing |
| Join-link token storage | Store only a hash vs store the token | Store the token, readable only by the wedding's hosts (RLS) | Hosts must re-display the same QR at the venue from any phone; with hash-only storage the QR could only be shown once. The token is not a secret from wedding guests anyway (it is printed on the QR); it is never readable by guests or other weddings, and reset replaces it |
| Guest sessions | Custom signed links vs Supabase anonymous sign-in | Anonymous sign-in, then `join_wedding(token, name)` | Gives every guest a real `auth.uid()` so the same RLS policies cover guests and hosts; long-lived refresh tokens; no OTP |
