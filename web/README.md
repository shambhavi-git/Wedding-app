# Jharokha web app

Next.js 16 app: the owner website, the admin cockpit and the guest app (installable PWA).

- `src/app/(site)` - website: landing, `/start` (sign-up, pack, payment), `/signin`
- `src/app/(app)` - phone app: `/j/[token]` (guest join), `/w/[id]` (guest app), `/w/[id]/admin` (cockpit)
- `src/app/api` - Route Handlers; every query runs as the signed-in user (database RLS)
- `src/lib/server` - db (Supabase pooler or embedded PGlite), auth, storage, payments
- `src/lib/client` - API client, offline cache, upload queue (IndexedDB), photo processing, OCR
- `src/lib/invite-parser.ts` - on-device invite parser (unit tests: `scripts/test-invite-parser.mjs`)

Run locally: `npm run dev` (no accounts needed - see the root CLAUDE.md).
