# Database (Supabase Postgres)

Phase 2 of `docs/02-build-plan.md`: schema, row level security, isolation tests.

```
supabase/
  config.toml                       local stack / CI config (anonymous sign-in on)
  migrations/                       versioned schema, applied in file-name order
  tests/database/                   pgTAP suite (two weddings x every role x every table)
tools/db-test/                      runs the suite in PGlite - no Docker needed
```

## Run the tests

```
cd tools/db-test
npm install
npm test                 # about 1,800 tests, under a minute
npm test -- --verbose    # every TAP line
```

CI (`.github/workflows/ci.yml`) runs the same files twice: in PGlite, and with
`supabase test db` against the real Supabase Postgres image. A pull request cannot pass
if any wedding can read or write another wedding's rows, a guest can see a function
they shouldn't, or a table has no RLS.

With Docker and the Supabase CLI installed you can also run `supabase db start` then
`supabase test db` locally.

## How access works

| Who | How they sign in | What they can do |
|---|---|---|
| Owner / co-host | Phone OTP (full account) | Everything in their wedding: setup, links, guests, moderation |
| Photographer | Joins by link; owner sets the role | Sees and uploads to every function |
| Guest | Anonymous Supabase session, then `join_wedding(token, name)` | Sees the functions visible to them, uploads, deletes own photos, reports |
| Anyone else | - | Nothing. No session (`anon`) has no table access at all |

A function is visible to a guest when any of these is true:

- `visibility = 'all'` and the guest joined with the whole-wedding link
- `visibility = 'groups'` and the guest is in one of the function's groups
- the guest has a `function_access` row (joined with that function's link, or a host added them)

`link_only` functions are seen only through `function_access`. Hosts and
photographers see all functions.

Columns controlled by payment (`status`, `pack_id`, `guest_cap`, `purge_after`) can
only change from server code using the service role. Client sessions are blocked twice:
by column grants and by a trigger.

## Calling from the app

Client code uses the user's session (anon key + JWT). Every write that needs logic goes
through an RPC (`supabase.rpc(name, args)`):

| RPC | Who | Notes |
|---|---|---|
| `create_wedding(p_title, p_theme, p_display_name)` | signed-in host (not anonymous) | returns wedding id; caller becomes owner |
| `join_wedding(p_token, p_display_name, p_phone?)` | any session, incl. anonymous | returns wedding id; idempotent |
| `create_join_link(p_wedding_id, p_function_id?, p_valid_from?, p_valid_until?)` | host | returns `link_id, token`; one active link per wedding/function |
| `reset_join_link(p_wedding_id, p_link_id)` | host | old token stops working for new joins |
| `set_join_link_window(p_wedding_id, p_link_id, p_valid_from, p_valid_until)` | host | |
| `remove_member` / `restore_member(p_wedding_id, p_user_id)` | host | only the owner removes co-hosts; nobody removes the owner |
| `set_member_role(p_wedding_id, p_user_id, p_role)` | owner | `co_host`, `photographer`, `guest` |
| `update_my_profile(p_wedding_id, p_display_name, p_phone?)` | member | |
| `set_media_hidden(p_wedding_id, p_media_id, p_hidden)` | host | |
| `delete_media(p_wedding_id, p_media_id)` | uploader or host | soft delete |
| `resolve_media_report(p_wedding_id, p_report_id)` | host | |
| `confirm_parse_job(p_wedding_id, p_job_id)` | host | only after parsing finished |

Error messages the app should map to friendly text: `not_signed_in`,
`host_sign_in_required`, `invalid_link`, `link_not_open_yet`, `link_expired`,
`removed`, `guest_cap_reached`, `wedding_closed`, `invalid_name`, `not_host`,
`not_owner`, `not_allowed`, `not_member`, `member_not_found`, `media_not_found`,
`link_not_found`, `report_not_found`, `job_not_found`, `invalid_role`.

Photo upload: insert a `pending` row into `media` under the user's session (RLS checks
the function is visible and the uploader is the caller), then mint the presigned R2 PUT
for exactly `r2_key`. The verify job (service role) sets `status = 'live'`.

## Adding a table

1. Add `wedding_id uuid not null`, composite FKs to parents, `enable row level security`, policies, explicit grants.
2. Add it to `tests.wedding_tables()` and to every row of the matrix in `010-read-isolation.sql`, plus statements in `020-write-isolation.sql`.
3. `npm test` in `tools/db-test`. The schema guards fail if you forget RLS or policies.

## Not done yet (needs the owner's accounts)

- Create the hosted Supabase projects (preview + production) in the **Mumbai** region on
  the Pro plan, enable anonymous sign-ins and phone auth, then `supabase link` and
  `supabase db push`.
