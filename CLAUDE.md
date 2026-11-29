# Jharokha - project context for Claude

Read this first in every session. It carries the full context from the founding session
(2026-11-29), which ran inside another workspace before this project got its own folder.

## What this is

**Jharokha** (working name, owner likes it - pending a name-conflict check, see below) is a
paid mobile web app (PWA) for Indian weddings. Host (couple/family/planner) uploads the
invite; AI sets up the functions; guests join by link/QR and get the itinerary, a menu card for
every meal, venue info, and a shared live gallery per function with in-app camera and instant
downloads. Packs INR 7,000 - 15,000 per wedding.

Full brief: `docs/00-product-brief.md`. Architecture: `docs/01-architecture.md`. Build plan and
launch gates: `docs/02-build-plan.md`. Decisions needed: `docs/03-open-questions.md`.
Research (sourced): `research/01..05`.

## Roles and working style

- The owner (Shambhavi) does ideation and product decisions; Claude is the engineer.
- Quality bar from the owner: "this cannot fail" - it is a paid product used live at weddings.
  Do not leave gaps for the owner to catch. Verify everything: typecheck, lint, build, and
  look at real screenshots (`web/scripts/screenshots.mjs`) before saying something works.
  Report problems honestly; never claim success without checking.
- Owner prefers action over long option lists; ask only for genuine product decisions.
- Commits: no AI attribution - no "Co-Authored-By: Claude" trailers or AI mentions in commits,
  PRs or files.
- Keep everything for this product inside this folder. It is unrelated to Codon Labs.

## Decisions made (owner)

1. Mobile-app-only experience for the app (guest app + admin cockpit): phones full screen,
   installable; laptops show the same phone UI in a frame with an "open on your phone" QR.
   The owner-facing website (landing, sign-up, checkout) is responsive.
2. Look: royal and wedding-like, never generic. **Royal Rajputana only** (maroon, ivory,
   antique gold); no theme switcher in the app (2026-11-29).
3. Artwork: original SVG motifs drawn in code (arch, mandala, lotus divider, marigold toran,
   jaali lattice, diya, petals, custom icons).
4. **Open join**: one wedding link/QR; guests type their name (optional Mr/Ms/Mrs/Dr) and are
   welcomed with folded hands and their own name ("स्वागत है, Ms Meera") every time they open the app. No approval, no
   OTP for guests. Safeguards: unguessable token, link reset, removal, private function links,
   optional link date window, guest cap with 10% grace during a live function.
5. Owner flow: website -> sign up (name, email, phone; email code) -> couple details -> choose
   pack -> pay -> admin cockpit. Unpaid weddings can be fully set up; guests join only after payment.
6. Co-owners: up to 10, invited by the main owner (single-use 7-day link); each has admin
   controls the owner can change any time (itinerary, guests, photos, sections, shagun, billing);
   every admin sees who joined; guests never do.
7. Sections: admins switch guest sections on/off; the cockpit lists every feature and greys out
   ones the pack lacks, with the pack that unlocks it (upsell).
8. Photos only (no video); auto-filed into the function happening when taken.
9. Shagun: **UPI only** (no bank transfer). Couple sets a UPI ID; guests pay from their own UPI
   app with amount + their name pre-filled; the app records the amount when they continue to
   UPI and asks once on return whether it went through. Optional goals ("their dreams") with a
   needed amount and a progress bar. Money never passes through us.
10. Invite reading runs on the phone (Tesseract OCR English+Hindi, PDF text, video frames) plus a
    rule-based parser - no AI service, no API key. Host confirms every field.
11. **Free plans only for now** (Vercel Hobby, Supabase Free). Do not suggest paid plans.
12. Name: working name Jharokha (pending trademark check). Repo: shambhavi-git/Wedding-app (main).

## Engineering decisions (from research, see architecture section 9)

- Stack: Next.js 16 PWA (TypeScript, Tailwind v4) on Vercel Pro; Supabase Postgres + auth +
  RLS (Pro, Mumbai region); Cloudflare R2 + Worker for all media; Claude API (Sonnet-class) for
  invite parsing with a mandatory host confirm screen; Razorpay; Sentry; Playwright, pgTAP, k6.
- Venue mobile signal is the real bottleneck: compress on phone, IndexedDB upload queue,
  retry, honest "N waiting to upload" count. iOS has no background upload: keep app open.
- No Supabase Realtime for the gallery (500-connection cap); poll an edge-cached feed every
  15-20 s.
- Media never passes through Vercel/Supabase; presigned 5-min PUTs straight to private R2;
  served through a Worker with wedding-scoped tokens.
- Isolation enforced in Postgres (wedding_id on every row, composite FKs, RLS everywhere,
  pgTAP tests in CI that fail on any cross-wedding/function leak or table without RLS).
- No video at launch. Face-match only after legal sign-off (DPDP Act duties from ~May 2027).
- Free tiers are not allowed commercially (Vercel Hobby) or pause (Supabase Free).

## Status (2026-11-29, second session)

- Built and verified end to end: website, sign-up + checkout (Razorpay; labelled test mode until
  keys exist), admin cockpit (plan, function editor, menus, venues, invite reader, guests, share +
  printable QR, private links, co-owners + permissions, photo moderation + reports, sections,
  shagun, pack upgrades, activity), guest app (join + palace doors + welcome, home, itinerary,
  function pages, menus, camera + offline upload queue, auto-sorted gallery, lightbox, download
  all, shagun, profile, install guidance), per-wedding installable manifest, service worker.
- Data: Supabase Postgres, every request runs SQL as the user (RLS); 5 migrations, ~2,790 pgTAP
  tests (`tools/db-test`). Migrations applied to the hosted project (ref tphcqqmhnggxqpqduifu,
  Mumbai) with `web/scripts/supabase-setup.mjs` (reads git-ignored `web/.env.supabase`).
- Checks: `node scripts/test-invite-parser.mjs`, `node scripts/api-smoke.mjs <url>`,
  `node scripts/e2e.mjs <url> <dir>` (owner + guest walkthrough with screenshots); all in CI.
- Waiting on the owner: Supabase access token (to switch on anonymous sign-ins, set the login
  email template with a 6-digit code, SMTP and site URL), a free SMTP sender for login emails,
  later Razorpay keys.

## How to run

```
cd web && npm install
npm run dev                         # http://localhost:3000, local backend (embedded Postgres,
                                    # sign-in code 123456, test payments, files in web/.data)
npm run build && npx next start -p 3100
node scripts/e2e.mjs http://localhost:3100 screenshots     # full walkthrough + screenshots
cd ../tools/db-test && npm install && npm test               # database isolation suite
```
Production uses the Vercel Supabase integration's env vars (SUPABASE_URL,
NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET, POSTGRES_URL).
Optional: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET.
