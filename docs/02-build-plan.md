# Build Plan and Launch Gates

Each phase ends with acceptance checks. Nothing moves on until they pass.

## Phase 0 - Foundation (done in this first session)
- Repo, Next.js 16 app in `web/`, theme tokens (Rajputana + Mehendi), mobile-only shell
  (phone frame + QR on laptops), original SVG motifs, design preview on sample data,
  manifest and app icons, screenshot script.
- Check: build, typecheck and lint clean; no page errors on phone and laptop screenshots.

## Phase 1 - Design sign-off
- Product owner reviews the preview on a real phone (both themes).
- Add: Hindi text check, large-text mode, loading/empty/error states in the same style.
- Check: owner sign-off; Lighthouse accessibility >= 95; smooth on a low-end Android device.

## Phase 2 - Data and isolation (schema, RLS and tests done 2026-11-29; hosted projects pending)
- Supabase projects (preview + prod, Mumbai), schema migrations, RLS on every table.
- Done: `supabase/migrations`, pgTAP suite in `supabase/tests/database` (about 1,800 tests),
  local runner `tools/db-test` (PGlite, no Docker), CI in `.github/workflows/ci.yml`.
  Suite verified to fail when a policy, scope check or RLS flag is removed.
- Pending (owner's accounts): create the hosted preview + production projects, enable
  anonymous sign-ins and phone auth, `supabase db push`.
- pgTAP test suite: two weddings x roles (owner, co-host, guest in group A, guest not in
  group A, guest who joined via a function-only link, removed guest, guest holding a
  reset/expired link, anonymous). Every role is tested against every table.
- Check: CI fails on any cross-wedding or cross-function read/write; CI fails on a table without RLS.

## Phase 3 - Host setup
- Host OTP sign-in (DLT provider registered; WhatsApp fallback), invite upload, Claude
  parsing with confirm screen, editors for functions/venues/menus/guests/groups, theme picker.
- Check: 20 real invite samples (Hindi, English, mixed, photo and PDF) parsed; no field
  is published without host confirmation; manual setup works with parsing switched off.

## Phase 4 - Guests, camera, gallery
- Wedding/function join links and QR (open join, reset, link window, removal), offline cache, upload queue, R2 presign + Worker,
  thumbnails, gallery, downloads, moderation.
- Check: Playwright on mobile viewports for every flow; airplane-mode test (photos taken
  offline all arrive later); iOS Safari and Android Chrome device tests; no photo lost in
  100 forced-failure upload trials.

## Phase 5 - Payments, packs, operations
- Razorpay orders, webhooks, idempotency, reconciliation, invoices; pack limits enforced
  server-side; admin dashboard; Sentry; uptime alerts; deploy freeze; runbook; checklist.
- Check: webhook replay and out-of-order tests pass; pack cannot be unlocked from the client.

## Launch gates (all must pass before charging anyone)
1. Load test: 50 concurrent weddings x 500 simulated guests, upload burst of 200 photos in
   2 minutes per wedding, gallery polling - error rate < 0.1%, p95 upload confirm < 3 s
   (excluding mobile network time).
2. RLS suite green; independent security review by an experienced developer.
3. Legal review done (see `03-open-questions.md`).
4. 3-5 pilot weddings run free/discounted with us present; zero lost photos; issues fixed.
5. Runbook rehearsed; alerts tested end to end.
