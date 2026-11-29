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

1. Mobile-app-only experience. Phones: full screen, installable. Laptops: the same phone UI in
   a phone frame on a decorative backdrop + "open on your phone" QR. No desktop layouts.
2. Look: royal and wedding-like, never generic tech/"AI-made". Launch themes: **Royal
   Rajputana** (default: maroon, ivory, antique gold) and **Pastel Mehendi** (sage, blush,
   gold). Theme-token system; more themes later.
3. Artwork: original SVG motifs drawn in code (arch/jharokha, mandala, lotus divider, marigold
   toran, corner flourish, petals, custom icons). Recolour via theme tokens.
4. **Open join**: hosts share the wedding link/QR in advance or display it AT the function;
   anyone who scans joins instantly with their name. No approval, no OTP for guests.
   Safeguards: unguessable token, host can reset link, remove guests, function-only links,
   optional link date window, guest cap with 10% grace during a live function.
5. Name: prefers Urdu/Punjabi words; likes **Jharokha** if it is not taken.
6. Repo: https://github.com/shambhavi-git/Wedding-app.git (branch main).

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

## Status (end of founding session)

- Phase 0 done: `web/` app with theme tokens, mobile-only shell, motifs, design preview on
  fictional sample data (home, itinerary, menu, gallery, palace-door intro), manifest, icons.
  Build, typecheck, lint clean; screenshots checked on phone and laptop in both themes.
- Phase 2 (2026-11-29, second session): Supabase schema + RLS + RPCs in `supabase/`, pgTAP
  isolation suite (~1,800 tests, two weddings x every role x every table), run locally with
  `cd tools/db-test && npm install && npm test` (PGlite, no Docker) and in GitHub Actions CI
  (PGlite + real `supabase test db` + web typecheck/lint/build). See `supabase/README.md`.
  Guests = Supabase anonymous sign-in + `join_wedding(token, name)`; hosts = phone OTP.
- Next: owner's Phase 1 design sign-off on a real phone; owner creates Supabase projects
  (Mumbai, Pro) so migrations can be pushed; then Phase 3 (host setup).
- Naming research done (`research/05-naming.md`). Jharokha = MEDIUM risk: "JHAROKHA DESIGNS"
  registered in class 42 (software), "The Jharokha Sangam" app on both stores, jharokha.com
  registered (empty); jharokha.app did not resolve. Clearer options: Shaadmani, Lamhaat,
  Rauniq, Kaleera. Taken in our space: Raunaq/Raunak, Mehfil, Jashn, Yaadgaar, Dawatnama.
  Official IP India search was NOT run (needs OTP/captcha) - get a trademark attorney check
  before committing. Owner decision on the final name is pending.
  Brand name lives only in `web/src/lib/brand.ts`.
- Project location: C:\Users\ShambhaviJha\Jharokha (local, deliberately NOT on the
  OneDrive Desktop, which syncs to the owner's employer); a Desktop shortcut points here.

## How to run

```
cd web
npm install
npm run dev            # http://localhost:3000
npm run build && npx next start -p 3100
node scripts/screenshots.mjs http://localhost:3100 screenshots   # phone + laptop shots
```
