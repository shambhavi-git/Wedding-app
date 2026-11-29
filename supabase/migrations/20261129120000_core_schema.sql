-- =============================================================================
-- Core schema: weddings, functions, venues, menus, guests, join links, media,
-- payments, audit, invite parsing.
--
-- Isolation rules (docs/01-architecture.md, research/02):
--   * Every row carries wedding_id. Child tables use composite foreign keys
--     (wedding_id, id), so the database rejects a row pointing at another wedding.
--   * RLS is enabled on every table. A user reads wedding W only with an active
--     membership in W; function-scoped rows also need the function to be visible.
--   * Membership is checked from the table on every query (not from JWT claims),
--     so removing a guest takes effect on their next request.
--   * Columns that payment controls (status, pack, guest cap, purge date) can only
--     change through server code (service role) - never from a client session.
--   * Policy helpers live in schema "private", which the API does not expose.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table public.weddings (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  theme       text not null default 'rajputana' check (theme in ('rajputana', 'mehendi')),
  status      text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  pack_id     text check (pack_id in ('shagun', 'utsav', 'shahi')),
  -- Draft = not paid yet: admins set everything up and see every feature,
  -- but guests cannot join until payment makes the wedding active.
  -- Payment sets status, pack_id and guest_cap (server only).
  guest_cap   integer not null default 0 check (guest_cap >= 0),
  starts_on   date,
  ends_on     date,
  purge_after date,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table public.venues (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  id         uuid not null default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 200),
  address    text check (char_length(address) <= 500),
  map_url    text check (map_url ~ '^https://' and char_length(map_url) <= 1000),
  notes      text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  primary key (wedding_id, id)
);

create table public.functions (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  id         uuid not null default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  starts_at  timestamptz,
  ends_at    timestamptz,
  venue_id   uuid,
  dress_code text check (char_length(dress_code) <= 300),
  -- all       : every guest who joined the whole wedding
  -- groups    : only guests in one of the listed groups (function_groups)
  -- link_only : only guests who joined with this function's own link/QR
  -- In every case, guests given explicit access (function_access) and hosts see it.
  visibility text not null default 'all' check (visibility in ('all', 'groups', 'link_only')),
  sort       integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (wedding_id, id),
  check (ends_at >= starts_at),
  foreign key (wedding_id, venue_id)
    references public.venues (wedding_id, id) on delete set null (venue_id)
);

create table public.menus (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
  function_id uuid not null,
  meal        text not null check (char_length(btrim(meal)) between 1 and 120),
  items       jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  primary key (wedding_id, id),
  foreign key (wedding_id, function_id)
    references public.functions (wedding_id, id) on delete cascade
);

create table public.guest_groups (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  id         uuid not null default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (wedding_id, id),
  unique (wedding_id, name)
);

create table public.function_groups (
  wedding_id  uuid not null,
  function_id uuid not null,
  group_id    uuid not null,
  primary key (wedding_id, function_id, group_id),
  foreign key (wedding_id, function_id) references public.functions (wedding_id, id) on delete cascade,
  foreign key (wedding_id, group_id) references public.guest_groups (wedding_id, id) on delete cascade
);

-- Shareable wedding / function link + QR. Open join: anyone holding a valid token
-- joins instantly with their name. Only hosts can read tokens (they re-display the
-- QR at the venue). One active guest link per wedding and per function; reset =
-- revoke the old row and create a new one.
-- role = 'co_host': a single-use, expiring invite from the owner to a co-owner.
create table public.join_links (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
  role        text not null default 'guest' check (role in ('guest', 'co_host')),
  function_id uuid,                -- null = whole-wedding link
  token       text not null unique check (char_length(token) >= 32),
  valid_from  timestamptz,
  valid_until timestamptz,
  revoked_at  timestamptz,
  revoked_by  uuid references auth.users (id) on delete set null,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (wedding_id, id),
  check (valid_until > valid_from),
  check (role = 'guest' or (function_id is null and valid_until is not null)),
  foreign key (wedding_id, function_id)
    references public.functions (wedding_id, id) on delete cascade
);

create unique index join_links_one_active
  on public.join_links (wedding_id, coalesce(function_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where revoked_at is null and role = 'guest';

create table public.memberships (
  wedding_id         uuid not null references public.weddings (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  role               text not null check (role in ('owner', 'co_host', 'photographer', 'guest')),
  display_name       text not null check (char_length(btrim(display_name)) between 1 and 80),
  phone              text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- wedding   : joined with the wedding link (or added by a host): sees "all" functions
  -- functions : joined only with function link(s): sees only those functions
  scope              text not null default 'wedding' check (scope in ('wedding', 'functions')),
  -- What a co-owner may change. The owner always has everything and can change
  -- these per co-owner at any time. Every admin can READ everything, including
  -- the list of guests who joined.
  --   setup    : functions, venues, menus, invite reading, wedding name/theme
  --   guests   : join links/QR, remove/restore guests, groups, function access
  --   photos   : hide/delete/move any photo, resolve reports
  --   sections : turn app sections on/off for guests
  --   shagun   : shagun goals and UPI ID; see who sent shagun
  --   billing  : buy or upgrade the pack
  admin_permissions  text[] not null default '{}'
    check (admin_permissions <@ array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing']),
  status             text not null default 'active' check (status in ('active', 'removed')),
  joined_via_link_id uuid,
  joined_at          timestamptz not null default now(),
  removed_at         timestamptz,
  removed_by         uuid references auth.users (id) on delete set null,
  primary key (wedding_id, user_id),
  foreign key (wedding_id, joined_via_link_id)
    references public.join_links (wedding_id, id) on delete set null (joined_via_link_id)
);

create unique index memberships_one_owner on public.memberships (wedding_id) where role = 'owner';
create index memberships_user on public.memberships (user_id);

create table public.membership_groups (
  wedding_id uuid not null,
  user_id    uuid not null,
  group_id   uuid not null,
  primary key (wedding_id, user_id, group_id),
  foreign key (wedding_id, user_id) references public.memberships (wedding_id, user_id) on delete cascade,
  foreign key (wedding_id, group_id) references public.guest_groups (wedding_id, id) on delete cascade
);

create index membership_groups_group on public.membership_groups (wedding_id, group_id);

-- Explicit per-function access: granted when a guest joins with a function link,
-- or by a host.
create table public.function_access (
  wedding_id  uuid not null,
  function_id uuid not null,
  user_id     uuid not null,
  via_link_id uuid,
  granted_at  timestamptz not null default now(),
  primary key (wedding_id, function_id, user_id),
  foreign key (wedding_id, function_id) references public.functions (wedding_id, id) on delete cascade,
  foreign key (wedding_id, user_id) references public.memberships (wedding_id, user_id) on delete cascade,
  foreign key (wedding_id, via_link_id)
    references public.join_links (wedding_id, id) on delete set null (via_link_id)
);

create index function_access_user on public.function_access (wedding_id, user_id);

create table public.media (
  wedding_id    uuid not null references public.weddings (id) on delete cascade,
  id            uuid not null default gen_random_uuid(),
  -- May be left out on insert: the photo is then filed under the function whose
  -- itinerary time covers taken_at (see private.function_for_time).
  function_id   uuid not null,
  uploader_id   uuid not null,
  uploader_name text not null,   -- copied from the membership, so guests never read other memberships
  r2_key        text not null unique,    -- filled in on insert if left out
  thumb_key     text unique,
  web_key       text unique,
  content_type  text not null
    check (content_type in ('image/jpeg', 'image/webp', 'image/png', 'image/heic', 'image/heif')),
  bytes         integer not null check (bytes > 0 and bytes <= 26214400),   -- 25 MB
  width         integer check (width > 0 and width <= 20000),
  height        integer check (height > 0 and height <= 20000),
  taken_at      timestamptz,             -- when the photo was taken (camera time / EXIF), not upload time
  status        text not null default 'pending' check (status in ('pending', 'live', 'rejected', 'deleted')),
  hidden_at     timestamptz,
  hidden_by     uuid references auth.users (id) on delete set null,
  deleted_at    timestamptz,
  deleted_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (wedding_id, id),
  foreign key (wedding_id, function_id) references public.functions (wedding_id, id) on delete cascade,
  -- The uploader must be a member of this same wedding.
  foreign key (wedding_id, uploader_id) references public.memberships (wedding_id, user_id) on delete cascade,
  -- Object keys are derived from the row, so a row can only point at its own
  -- wedding's storage path. The function is not part of the key, so an admin can
  -- move a photo to another function without touching storage.
  check (r2_key like 'w/' || wedding_id::text || '/m/' || id::text || '/orig.%'),
  check (thumb_key like 'w/' || wedding_id::text || '/m/' || id::text || '/thumb.%'),
  check (web_key like 'w/' || wedding_id::text || '/m/' || id::text || '/web.%')
);

create index media_gallery on public.media (wedding_id, function_id, created_at desc, id);
create index media_uploader on public.media (wedding_id, uploader_id);

create table public.media_reports (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
  media_id    uuid not null,
  reporter_id uuid not null,
  reason      text check (char_length(reason) <= 500),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  primary key (wedding_id, id),
  unique (wedding_id, media_id, reporter_id),
  foreign key (wedding_id, media_id) references public.media (wedding_id, id) on delete cascade,
  foreign key (wedding_id, reporter_id) references public.memberships (wedding_id, user_id) on delete cascade
);

create table public.orders (
  wedding_id        uuid not null references public.weddings (id) on delete cascade,
  id                uuid not null default gen_random_uuid(),
  pack_id           text not null check (pack_id in ('shagun', 'utsav', 'shahi')),
  razorpay_order_id text unique,
  amount_paise      integer not null check (amount_paise > 0),
  currency          text not null default 'INR' check (currency = 'INR'),
  status            text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  paid_at           timestamptz,
  primary key (wedding_id, id)
);

-- Webhook idempotency. Not tied to one wedding; server (service role) only.
create table public.payment_events (
  razorpay_event_id text primary key,
  event_type        text not null,
  payload           jsonb not null,
  received_at       timestamptz not null default now(),
  processed_at      timestamptz
);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  actor_id   uuid references auth.users (id) on delete set null,
  action     text not null,
  target     jsonb not null default '{}'::jsonb,
  at         timestamptz not null default now()
);

create index audit_log_wedding on public.audit_log (wedding_id, at desc);

create table public.parse_jobs (
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  id           uuid not null default gen_random_uuid(),
  file_key     text not null,
  status       text not null default 'queued' check (status in ('queued', 'done', 'failed')),
  result       jsonb,
  confidence   jsonb,
  error        text,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  primary key (wedding_id, id),
  check (file_key like 'w/' || wedding_id::text || '/invites/%')
);

-- Features: guest-facing app sections and admin tools. Which ones a wedding gets
-- depends on its pack; admins choose which included sections guests see. The
-- admin centre lists every feature and greys out what the pack doesn't include.
create table public.features (
  id          text primary key,
  kind        text not null check (kind in ('section', 'tool')),
  name        text not null,
  description text not null,
  sort        integer not null
);

create table public.pack_features (
  pack_id    text not null check (pack_id in ('shagun', 'utsav', 'shahi')),
  feature_id text not null references public.features (id) on delete cascade,
  primary key (pack_id, feature_id)
);

-- Admin on/off choice per section. No row = on.
create table public.wedding_features (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  feature_id text not null references public.features (id) on delete cascade,
  enabled    boolean not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (wedding_id, feature_id)
);

-- Catalogue. Pack contents are PROVISIONAL until the owner confirms them
-- (docs/03-open-questions.md); changing them is a data change, not a code change.
insert into public.features (id, kind, name, description, sort) values
  ('itinerary',    'section', 'Itinerary',           'Every function with time, venue and dress code', 10),
  ('venues',       'section', 'Venues',              'Addresses and map links', 20),
  ('menus',        'section', 'Menu cards',          'A menu card for every meal', 30),
  ('gallery',      'section', 'Live gallery',        'Photos sorted by function, in-app camera, downloads', 40),
  ('shagun',       'section', 'Shagun',              'The couple''s wishlist goals; guests send shagun by UPI', 50),
  ('invite_ai',    'tool',    'Invite reading',      'Upload the invite card, photo or video; the itinerary fills itself', 60),
  ('download_all', 'tool',    'Download all',        'One tap to download a whole function''s photos', 70),
  ('photographer', 'tool',    'Photographer upload', 'Your photographer uploads straight into the galleries', 80);

insert into public.pack_features (pack_id, feature_id) values
  ('shagun', 'itinerary'), ('shagun', 'venues'), ('shagun', 'menus'), ('shagun', 'gallery'),
  ('utsav', 'itinerary'), ('utsav', 'venues'), ('utsav', 'menus'), ('utsav', 'gallery'),
  ('utsav', 'shagun'), ('utsav', 'invite_ai'), ('utsav', 'download_all'),
  ('shahi', 'itinerary'), ('shahi', 'venues'), ('shahi', 'menus'), ('shahi', 'gallery'),
  ('shahi', 'shagun'), ('shahi', 'invite_ai'), ('shahi', 'download_all'), ('shahi', 'photographer');

-- -----------------------------------------------------------------------------
-- Policy helpers (security definer, empty search_path, unexposed schema)
-- -----------------------------------------------------------------------------

create function private.is_member(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.wedding_id = w and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

create function private.is_host(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.wedding_id = w and m.user_id = (select auth.uid()) and m.status = 'active'
      and m.role in ('owner', 'co_host')
  );
$$;

create function private.is_owner(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.wedding_id = w and m.user_id = (select auth.uid()) and m.status = 'active'
      and m.role = 'owner'
  );
$$;

-- May the current user change things in area `perm` of wedding w?
create function private.can(w uuid, perm text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.wedding_id = w and m.user_id = (select auth.uid()) and m.status = 'active'
      and (m.role = 'owner' or (m.role = 'co_host' and perm = any (m.admin_permissions)))
  );
$$;

-- Is a feature live for guests: included in the pack and not switched off?
create function private.feature_live(w uuid, f text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.weddings wd
    join public.pack_features pf on pf.pack_id = wd.pack_id and pf.feature_id = f
    where wd.id = w
  ) and not exists (
    select 1 from public.wedding_features wf
    where wf.wedding_id = w and wf.feature_id = f and not wf.enabled
  );
$$;

create function private.can_see_function(w uuid, f uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships m
    join public.functions fn on fn.wedding_id = m.wedding_id and fn.id = f
    where m.wedding_id = w
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        m.role in ('owner', 'co_host', 'photographer')
        or exists (
          select 1 from public.function_access fa
          where fa.wedding_id = w and fa.function_id = f and fa.user_id = m.user_id
        )
        or (fn.visibility = 'all' and m.scope = 'wedding')
        or (fn.visibility = 'groups' and exists (
          select 1
          from public.function_groups fg
          join public.membership_groups mg
            on mg.wedding_id = fg.wedding_id and mg.group_id = fg.group_id
          where fg.wedding_id = w and fg.function_id = f and mg.user_id = m.user_id
        ))
      )
  );
$$;

create function private.can_see_venue(w uuid, v uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_host(w) or exists (
    select 1 from public.functions fn
    where fn.wedding_id = w and fn.venue_id = v and private.can_see_function(w, fn.id)
  );
$$;

create function private.wedding_open(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.weddings where id = w and status <> 'archived');
$$;

-- Which function was happening at time `at`? Used to file photos automatically.
-- Only functions the current user can see are considered (all, for server code).
--   1. inside a function's own start..end: that function (if two overlap, the
--      one that started last, e.g. a dinner inside a day-long event)
--   2. within 30 min before / 60 min after one: that function
--   3. within 6 hours of one: the nearest
--   otherwise null, and the app asks the guest to pick.
-- A function without an end time is taken to last 4 hours.
create function private.function_for_time(w uuid, at timestamptz)
returns uuid language sql stable security definer set search_path = '' as $$
  with c as (
    select fn.id, fn.starts_at as s, coalesce(fn.ends_at, fn.starts_at + interval '4 hours') as e
    from public.functions fn
    where fn.wedding_id = w and fn.starts_at is not null
      and ((select auth.uid()) is null or private.can_see_function(w, fn.id))
  )
  select id from c
  where at between s - interval '6 hours' and e + interval '6 hours'
  order by
    case when at between s and e then 0
         when at between s - interval '30 minutes' and e + interval '60 minutes' then 1
         else 2 end,
    case when at between s and e then -extract(epoch from s)
         else least(abs(extract(epoch from at - s)), abs(extract(epoch from at - e))) end,
    id
  limit 1;
$$;

create function private.audit(w uuid, act text, tgt jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (wedding_id, actor_id, action, target)
  values (w, (select auth.uid()), act, coalesce(tgt, '{}'::jsonb));
$$;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

-- Payment-controlled wedding columns can only change from server code.
-- Client sessions run as "authenticated"; security definer RPCs and the
-- service role run as other roles and are allowed.
create function private.guard_wedding_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.id          is distinct from old.id
    or new.status      is distinct from old.status
    or new.pack_id     is distinct from old.pack_id
    or new.guest_cap   is distinct from old.guest_cap
    or new.purge_after is distinct from old.purge_after
    or new.created_by  is distinct from old.created_by
    or new.created_at  is distinct from old.created_at
  ) then
    raise exception 'protected_column' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger weddings_guard before update on public.weddings
  for each row execute function private.guard_wedding_columns();

-- On photo insert: uploader name from the membership; ignore impossible future
-- camera times; file under the function happening when it was taken (unless the
-- uploader picked one); derive the storage key.
create function private.media_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.display_name into new.uploader_name
  from public.memberships m
  where m.wedding_id = new.wedding_id and m.user_id = new.uploader_id;
  if new.uploader_name is null then
    raise exception 'uploader_not_member' using errcode = '23503';
  end if;

  if new.taken_at > now() + interval '10 minutes' then
    new.taken_at := null;   -- phone clock is wrong; fall back to upload time
  end if;

  if new.function_id is null then
    new.function_id := private.function_for_time(new.wedding_id, coalesce(new.taken_at, now()));
    if new.function_id is null then
      raise exception 'pick_function' using errcode = '22023',
        hint = 'No function is on at this time; ask the guest which function this photo belongs to.';
    end if;
  end if;

  if new.r2_key is null then
    new.r2_key := 'w/' || new.wedding_id || '/m/' || new.id || '/orig.' ||
      case new.content_type when 'image/jpeg' then 'jpg' when 'image/webp' then 'webp'
        when 'image/png' then 'png' when 'image/heic' then 'heic' when 'image/heif' then 'heif' else 'bin' end;
  end if;
  return new;
end;
$$;

create trigger media_before_insert before insert on public.media
  for each row execute function private.media_before_insert();

-- -----------------------------------------------------------------------------
-- Row level security
-- -----------------------------------------------------------------------------

alter table public.weddings          enable row level security;
alter table public.venues            enable row level security;
alter table public.functions         enable row level security;
alter table public.menus             enable row level security;
alter table public.guest_groups      enable row level security;
alter table public.function_groups   enable row level security;
alter table public.join_links        enable row level security;
alter table public.memberships       enable row level security;
alter table public.membership_groups enable row level security;
alter table public.function_access   enable row level security;
alter table public.media             enable row level security;
alter table public.media_reports     enable row level security;
alter table public.orders            enable row level security;
alter table public.payment_events    enable row level security;
alter table public.audit_log         enable row level security;
alter table public.parse_jobs        enable row level security;
alter table public.features          enable row level security;
alter table public.pack_features     enable row level security;
alter table public.wedding_features  enable row level security;

-- weddings: members read; hosts edit non-payment fields. Created via create_wedding().
create policy weddings_select on public.weddings for select to authenticated
  using (private.is_member(id));
create policy weddings_update on public.weddings for update to authenticated
  using (private.can(id, 'setup')) with check (private.can(id, 'setup'));

-- venues: hosts manage; guests see venues of functions they can see.
create policy venues_select on public.venues for select to authenticated
  using (private.can_see_venue(wedding_id, id));
create policy venues_insert on public.venues for insert to authenticated
  with check (private.can(wedding_id, 'setup'));
create policy venues_update on public.venues for update to authenticated
  using (private.can(wedding_id, 'setup')) with check (private.can(wedding_id, 'setup'));
create policy venues_delete on public.venues for delete to authenticated
  using (private.can(wedding_id, 'setup'));

-- functions
-- Hosts are checked first: right after an insert, the new row is not yet
-- visible to can_see_function's own lookup (INSERT ... RETURNING).
create policy functions_select on public.functions for select to authenticated
  using (private.is_host(wedding_id) or private.can_see_function(wedding_id, id));
create policy functions_insert on public.functions for insert to authenticated
  with check (private.can(wedding_id, 'setup'));
create policy functions_update on public.functions for update to authenticated
  using (private.can(wedding_id, 'setup')) with check (private.can(wedding_id, 'setup'));
create policy functions_delete on public.functions for delete to authenticated
  using (private.can(wedding_id, 'setup'));

-- menus: visible with their function.
create policy menus_select on public.menus for select to authenticated
  using (
    private.can_see_function(wedding_id, function_id)
    and (private.is_host(wedding_id) or private.feature_live(wedding_id, 'menus'))
  );
create policy menus_insert on public.menus for insert to authenticated
  with check (private.can(wedding_id, 'setup'));
create policy menus_update on public.menus for update to authenticated
  using (private.can(wedding_id, 'setup')) with check (private.can(wedding_id, 'setup'));
create policy menus_delete on public.menus for delete to authenticated
  using (private.can(wedding_id, 'setup'));

-- guest_groups / function_groups / membership_groups: admins read; "guests" permission writes.
create policy guest_groups_select on public.guest_groups for select to authenticated
  using (private.is_host(wedding_id));
create policy guest_groups_insert on public.guest_groups for insert to authenticated
  with check (private.can(wedding_id, 'guests'));
create policy guest_groups_update on public.guest_groups for update to authenticated
  using (private.can(wedding_id, 'guests')) with check (private.can(wedding_id, 'guests'));
create policy guest_groups_delete on public.guest_groups for delete to authenticated
  using (private.can(wedding_id, 'guests'));
create policy function_groups_select on public.function_groups for select to authenticated
  using (private.is_host(wedding_id));
create policy function_groups_insert on public.function_groups for insert to authenticated
  with check (private.can(wedding_id, 'guests'));
create policy function_groups_update on public.function_groups for update to authenticated
  using (private.can(wedding_id, 'guests')) with check (private.can(wedding_id, 'guests'));
create policy function_groups_delete on public.function_groups for delete to authenticated
  using (private.can(wedding_id, 'guests'));
create policy membership_groups_select on public.membership_groups for select to authenticated
  using (private.is_host(wedding_id));
create policy membership_groups_insert on public.membership_groups for insert to authenticated
  with check (private.can(wedding_id, 'guests'));
create policy membership_groups_update on public.membership_groups for update to authenticated
  using (private.can(wedding_id, 'guests')) with check (private.can(wedding_id, 'guests'));
create policy membership_groups_delete on public.membership_groups for delete to authenticated
  using (private.can(wedding_id, 'guests'));

-- join_links: hosts read. Writes only through create/reset RPCs.
create policy join_links_select on public.join_links for select to authenticated
  using (private.is_host(wedding_id));

-- memberships: a user reads their own row; hosts read all. Writes only through RPCs.
create policy memberships_select on public.memberships for select to authenticated
  using (
    (user_id = (select auth.uid()) and status = 'active')
    or private.is_host(wedding_id)
  );

-- function_access: own rows and hosts; hosts grant/revoke.
create policy function_access_select on public.function_access for select to authenticated
  using (
    (user_id = (select auth.uid()) and private.is_member(wedding_id))
    or private.is_host(wedding_id)
  );
create policy function_access_insert on public.function_access for insert to authenticated
  with check (private.can(wedding_id, 'guests'));
create policy function_access_delete on public.function_access for delete to authenticated
  using (private.can(wedding_id, 'guests'));

-- media: guests see live, unhidden photos of functions they can see, plus their
-- own uploads; hosts see everything not deleted. Guests insert only their own
-- pending photo into a function they can see. Status changes go through RPCs or
-- the server's verify step.
create policy media_select on public.media for select to authenticated
  using (
    status <> 'deleted' and (
      private.is_host(wedding_id)
      or (private.feature_live(wedding_id, 'gallery') and (
        (uploader_id = (select auth.uid()) and private.is_member(wedding_id))
        or (status = 'live' and hidden_at is null and private.can_see_function(wedding_id, function_id))
      ))
    )
  );
create policy media_insert on public.media for insert to authenticated
  with check (
    uploader_id = (select auth.uid())
    and status = 'pending'
    and hidden_at is null and hidden_by is null
    and deleted_at is null and deleted_by is null
    and private.wedding_open(wedding_id)
    and private.can_see_function(wedding_id, function_id)
    and (private.is_host(wedding_id) or private.feature_live(wedding_id, 'gallery'))
  );

-- media_reports: a member reports a photo they can see; hosts read all.
create policy media_reports_select on public.media_reports for select to authenticated
  using (
    (reporter_id = (select auth.uid()) and private.is_member(wedding_id))
    or private.is_host(wedding_id)
  );
create policy media_reports_insert on public.media_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and resolved_at is null and resolved_by is null
    and private.is_member(wedding_id)
    and exists (
      select 1 from public.media md
      where md.wedding_id = media_reports.wedding_id and md.id = media_reports.media_id
        and md.status = 'live' and md.hidden_at is null
        and private.can_see_function(md.wedding_id, md.function_id)
    )
  );

-- orders: hosts read; created and updated by the server only.
create policy orders_select on public.orders for select to authenticated
  using (private.is_host(wedding_id));

-- payment_events: no policies - service role only.

-- audit_log: hosts read; written by RPCs.
create policy audit_log_select on public.audit_log for select to authenticated
  using (private.is_host(wedding_id));

-- parse_jobs: hosts create and review; the server writes results.
create policy parse_jobs_select on public.parse_jobs for select to authenticated
  using (private.is_host(wedding_id));
create policy parse_jobs_insert on public.parse_jobs for insert to authenticated
  with check (
    private.can(wedding_id, 'setup')
    and created_by = (select auth.uid())
    and status = 'queued' and result is null and confidence is null
    and confirmed_at is null and confirmed_by is null
  );

-- features / pack_features: a public catalogue (the admin centre shows it all).
create policy features_select on public.features for select to authenticated using (true);
create policy pack_features_select on public.pack_features for select to authenticated using (true);
-- wedding_features: admins read; changed through set_feature_enabled().
create policy wedding_features_select on public.wedding_features for select to authenticated
  using (private.is_host(wedding_id));

-- -----------------------------------------------------------------------------
-- RPCs (the only way to create weddings, join, manage links/members, moderate)
-- -----------------------------------------------------------------------------

create function private.new_token()
returns text language sql volatile set search_path = '' as $$
  -- 2 x UUIDv4 = 244 random bits from the server's CSPRNG.
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

create function private.require_user()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- Host creates a wedding and becomes its owner. Hosts must be fully signed in
-- (phone OTP), not anonymous guest sessions.
create function public.create_wedding(p_title text, p_theme text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  wid uuid;
begin
  if coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'host_sign_in_required' using errcode = '42501';
  end if;
  insert into public.weddings (title, theme, created_by)
  values (btrim(p_title), coalesce(p_theme, 'rajputana'), uid)
  returning id into wid;
  insert into public.memberships (wedding_id, user_id, role, display_name)
  values (wid, uid, 'owner', btrim(p_display_name));
  perform private.audit(wid, 'wedding.create', jsonb_build_object('title', btrim(p_title)));
  return wid;
end;
$$;

-- Open join (owner decision 2026-11-29): a valid wedding or function link lets
-- anyone in instantly with their name, once the wedding is paid (active).
-- A co-owner invite link makes a fully signed-in user a co-owner (drafts too, so
-- the team can set up before paying). Per-phone/IP rate limiting happens in the
-- API layer before this is called.
create function public.join_wedding(p_token text, p_display_name text, p_phone text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid      uuid := private.require_user();
  lnk      public.join_links%rowtype;
  wed      public.weddings%rowtype;
  mem      public.memberships%rowtype;
  v_name   text := btrim(coalesce(p_display_name, ''));
  v_cap    integer;
  v_guests integer;
begin
  if char_length(v_name) not between 1 and 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  select * into lnk from public.join_links
  where token = p_token and revoked_at is null;
  if not found then
    raise exception 'invalid_link' using errcode = '42501';
  end if;
  if lnk.valid_from is not null and now() < lnk.valid_from then
    raise exception 'link_not_open_yet' using errcode = '42501';
  end if;
  if lnk.valid_until is not null and now() > lnk.valid_until then
    raise exception 'link_expired' using errcode = '42501';
  end if;

  -- Lock the wedding row so concurrent joins count caps correctly.
  select * into wed from public.weddings where id = lnk.wedding_id for update;
  if wed.status = 'archived' then
    raise exception 'wedding_closed' using errcode = '42501';
  end if;

  select * into mem from public.memberships
  where wedding_id = wed.id and user_id = uid;
  if found and mem.status = 'removed' then
    raise exception 'removed' using errcode = '42501';
  end if;

  -- Co-owner invite ------------------------------------------------------------
  if lnk.role = 'co_host' then
    if coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) then
      raise exception 'host_sign_in_required' using errcode = '42501';
    end if;
    if mem.user_id is null or mem.role not in ('owner', 'co_host') then
      if (select count(*) from public.memberships
          where wedding_id = wed.id and role = 'co_host' and status = 'active') >= 10 then
        raise exception 'co_host_limit_reached' using errcode = '53400';
      end if;
      insert into public.memberships
        (wedding_id, user_id, role, display_name, phone, scope, joined_via_link_id, admin_permissions)
      values
        (wed.id, uid, 'co_host', v_name, nullif(btrim(p_phone), ''), 'wedding', lnk.id,
         array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing'])
      on conflict (wedding_id, user_id) do update
        set role = 'co_host', scope = 'wedding',
            admin_permissions = excluded.admin_permissions;
    end if;
    -- Single use.
    update public.join_links set revoked_at = now(), revoked_by = uid
    where wedding_id = wed.id and id = lnk.id;
    insert into public.audit_log (wedding_id, actor_id, action, target)
    values (wed.id, uid, 'member.co_host_joined', jsonb_build_object('link_id', lnk.id));
    return wed.id;
  end if;

  -- Guest link -----------------------------------------------------------------
  if mem.user_id is not null then
    -- Already a member: widen access if this link gives more.
    if lnk.function_id is null and mem.scope = 'functions' then
      update public.memberships set scope = 'wedding'
      where wedding_id = wed.id and user_id = uid;
    end if;
  else
    if wed.status <> 'active' then
      raise exception 'wedding_not_open' using errcode = '42501';
    end if;
    v_cap := wed.guest_cap;
    -- 10% grace while a function is live, so nobody is turned away mid-function.
    if exists (
      select 1 from public.functions fn
      where fn.wedding_id = wed.id
        and fn.starts_at <= now()
        and coalesce(fn.ends_at, fn.starts_at + interval '12 hours') >= now()
    ) then
      v_cap := wed.guest_cap + ceil(wed.guest_cap * 0.1)::integer;
    end if;
    select count(*) into v_guests from public.memberships
    where wedding_id = wed.id and role = 'guest' and status = 'active';
    if v_guests >= v_cap then
      raise exception 'guest_cap_reached' using errcode = '53400';
    end if;

    insert into public.memberships
      (wedding_id, user_id, role, display_name, phone, scope, joined_via_link_id)
    values
      (wed.id, uid, 'guest', v_name, nullif(btrim(p_phone), ''),
       case when lnk.function_id is null then 'wedding' else 'functions' end, lnk.id);
  end if;

  if lnk.function_id is not null then
    insert into public.function_access (wedding_id, function_id, user_id, via_link_id)
    values (wed.id, lnk.function_id, uid, lnk.id)
    on conflict do nothing;
  end if;

  return wed.id;
end;
$$;

create function public.create_join_link(
  p_wedding_id uuid,
  p_function_id uuid default null,
  p_valid_from timestamptz default null,
  p_valid_until timestamptz default null
)
returns table (link_id uuid, token text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  v_id uuid;
  v_token text := private.new_token();
begin
  if not private.can(p_wedding_id, 'guests') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  insert into public.join_links (wedding_id, role, function_id, token, valid_from, valid_until, created_by)
  values (p_wedding_id, 'guest', p_function_id, v_token, p_valid_from, p_valid_until, uid)
  returning id into v_id;
  perform private.audit(p_wedding_id, 'link.create',
    jsonb_build_object('link_id', v_id, 'function_id', p_function_id));
  return query select v_id, v_token;
end;
$$;

-- Reset: old link/QR stops working for new joins; people already in stay in.
create function public.reset_join_link(p_wedding_id uuid, p_link_id uuid)
returns table (link_id uuid, token text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  old public.join_links%rowtype;
  v_id uuid;
  v_token text := private.new_token();
begin
  if not private.can(p_wedding_id, 'guests') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.join_links set revoked_at = now(), revoked_by = uid
  where wedding_id = p_wedding_id and id = p_link_id and revoked_at is null and role = 'guest'
  returning * into old;
  if not found then
    raise exception 'link_not_found' using errcode = '22023';
  end if;
  insert into public.join_links (wedding_id, function_id, token, valid_from, valid_until, created_by)
  values (p_wedding_id, old.function_id, v_token, old.valid_from, old.valid_until, uid)
  returning id into v_id;
  perform private.audit(p_wedding_id, 'link.reset',
    jsonb_build_object('old_link_id', p_link_id, 'link_id', v_id));
  return query select v_id, v_token;
end;
$$;

create function public.set_join_link_window(
  p_wedding_id uuid, p_link_id uuid, p_valid_from timestamptz, p_valid_until timestamptz
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.can(p_wedding_id, 'guests') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.join_links set valid_from = p_valid_from, valid_until = p_valid_until
  where wedding_id = p_wedding_id and id = p_link_id and revoked_at is null and role = 'guest';
  if not found then
    raise exception 'link_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'link.window',
    jsonb_build_object('link_id', p_link_id, 'from', p_valid_from, 'until', p_valid_until));
end;
$$;

-- Remove a guest (takes effect on their next request). Only the owner can remove
-- a co-host; nobody can remove the owner.
create function public.remove_member(p_wedding_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  target public.memberships%rowtype;
begin
  if not private.can(p_wedding_id, 'guests') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  select * into target from public.memberships
  where wedding_id = p_wedding_id and user_id = p_user_id;
  if not found then
    raise exception 'member_not_found' using errcode = '22023';
  end if;
  if target.role = 'owner' or (target.role = 'co_host' and not private.is_owner(p_wedding_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.memberships
  set status = 'removed', removed_at = now(), removed_by = uid
  where wedding_id = p_wedding_id and user_id = p_user_id;
  perform private.audit(p_wedding_id, 'member.remove', jsonb_build_object('user_id', p_user_id));
end;
$$;

create function public.restore_member(p_wedding_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.can(p_wedding_id, 'guests') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships
             where wedding_id = p_wedding_id and user_id = p_user_id and role = 'co_host') then
    if not private.is_owner(p_wedding_id) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if (select count(*) from public.memberships
        where wedding_id = p_wedding_id and role = 'co_host' and status = 'active') >= 10 then
      raise exception 'co_host_limit_reached' using errcode = '53400';
    end if;
  end if;
  update public.memberships
  set status = 'active', removed_at = null, removed_by = null
  where wedding_id = p_wedding_id and user_id = p_user_id and status = 'removed';
  if not found then
    raise exception 'member_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'member.restore', jsonb_build_object('user_id', p_user_id));
end;
$$;

-- Owner promotes/demotes co-hosts and photographers.
create function public.set_member_role(p_wedding_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.is_owner(p_wedding_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_role not in ('co_host', 'photographer', 'guest') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if p_role = 'co_host' then
    if coalesce((select u.is_anonymous from auth.users u where u.id = p_user_id), true) then
      raise exception 'host_sign_in_required' using errcode = '42501',
        hint = 'Co-owners must sign in with their phone number first.';
    end if;
    if (select count(*) from public.memberships
        where wedding_id = p_wedding_id and role = 'co_host' and status = 'active'
          and user_id <> p_user_id) >= 10 then
      raise exception 'co_host_limit_reached' using errcode = '53400';
    end if;
  end if;
  update public.memberships
  set role = p_role,
      admin_permissions = case
        when p_role <> 'co_host' then '{}'
        when role = 'co_host' then admin_permissions
        else array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing'] end
  where wedding_id = p_wedding_id and user_id = p_user_id and role <> 'owner' and status = 'active';
  if not found then
    raise exception 'member_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'member.role',
    jsonb_build_object('user_id', p_user_id, 'role', p_role));
end;
$$;

create function public.update_my_profile(p_wedding_id uuid, p_display_name text, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  update public.memberships
  set display_name = btrim(p_display_name), phone = nullif(btrim(p_phone), '')
  where wedding_id = p_wedding_id and user_id = uid and status = 'active';
  if not found then
    raise exception 'not_member' using errcode = '42501';
  end if;
end;
$$;

-- Host hides/unhides any photo (instant: RLS filters hidden photos out for guests).
create function public.set_media_hidden(p_wedding_id uuid, p_media_id uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.can(p_wedding_id, 'photos') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.media
  set hidden_at = case when p_hidden then now() end,
      hidden_by = case when p_hidden then uid end
  where wedding_id = p_wedding_id and id = p_media_id and status <> 'deleted';
  if not found then
    raise exception 'media_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, case when p_hidden then 'media.hide' else 'media.unhide' end,
    jsonb_build_object('media_id', p_media_id));
end;
$$;

-- Soft delete: the uploader deletes their own photo; hosts delete any. A job
-- removes the stored files after a grace period.
create function public.delete_media(p_wedding_id uuid, p_media_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  is_h boolean := private.can(p_wedding_id, 'photos');
begin
  if not private.is_member(p_wedding_id) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  update public.media
  set status = 'deleted', deleted_at = now(), deleted_by = uid
  where wedding_id = p_wedding_id and id = p_media_id and status <> 'deleted'
    and (is_h or uploader_id = uid);
  if not found then
    raise exception 'media_not_found' using errcode = '22023';
  end if;
  if is_h then
    perform private.audit(p_wedding_id, 'media.delete', jsonb_build_object('media_id', p_media_id));
  end if;
end;
$$;

create function public.resolve_media_report(p_wedding_id uuid, p_report_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.can(p_wedding_id, 'photos') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.media_reports set resolved_at = now(), resolved_by = uid
  where wedding_id = p_wedding_id and id = p_report_id and resolved_at is null;
  if not found then
    raise exception 'report_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'report.resolve', jsonb_build_object('report_id', p_report_id));
end;
$$;

create function public.confirm_parse_job(p_wedding_id uuid, p_job_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.can(p_wedding_id, 'setup') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.parse_jobs set confirmed_at = now(), confirmed_by = uid
  where wedding_id = p_wedding_id and id = p_job_id and status = 'done' and confirmed_at is null;
  if not found then
    raise exception 'job_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'parse.confirm', jsonb_build_object('job_id', p_job_id));
end;
$$;

-- Owner invites a co-owner: single-use link, valid 7 days. Up to 10 co-owners.
create function public.create_co_host_invite(p_wedding_id uuid)
returns table (link_id uuid, token text, valid_until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  v_id uuid;
  v_token text := private.new_token();
  v_until timestamptz := now() + interval '7 days';
begin
  if not private.is_owner(p_wedding_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  insert into public.join_links (wedding_id, role, token, valid_until, created_by)
  values (p_wedding_id, 'co_host', v_token, v_until, uid)
  returning id into v_id;
  perform private.audit(p_wedding_id, 'link.co_host_invite', jsonb_build_object('link_id', v_id));
  return query select v_id, v_token, v_until;
end;
$$;

-- Owner changes what a co-owner may do, at any time.
create function public.set_admin_permissions(p_wedding_id uuid, p_user_id uuid, p_permissions text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.is_owner(p_wedding_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  update public.memberships
  set admin_permissions = array(select distinct unnest(coalesce(p_permissions, '{}')) order by 1)
  where wedding_id = p_wedding_id and user_id = p_user_id and role = 'co_host';
  if not found then
    raise exception 'member_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'member.permissions',
    jsonb_build_object('user_id', p_user_id, 'permissions', p_permissions));
end;
$$;

-- Admin turns an app section on or off for guests.
create function public.set_feature_enabled(p_wedding_id uuid, p_feature_id text, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.can(p_wedding_id, 'sections') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if not exists (select 1 from public.features where id = p_feature_id and kind = 'section') then
    raise exception 'invalid_feature' using errcode = '22023';
  end if;
  insert into public.wedding_features (wedding_id, feature_id, enabled, updated_by)
  values (p_wedding_id, p_feature_id, p_enabled, uid)
  on conflict (wedding_id, feature_id) do update
    set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = now();
  perform private.audit(p_wedding_id, 'feature.' || case when p_enabled then 'on' else 'off' end,
    jsonb_build_object('feature', p_feature_id));
end;
$$;

-- What the app shows. Admins get every feature (the admin centre greys out what
-- the pack doesn't include, with the cheapest pack that does); guests get only
-- the sections that are live.
create function public.get_wedding_features(p_wedding_id uuid)
returns table (feature_id text, kind text, name text, description text, sort integer,
               included boolean, enabled boolean, live boolean, cheapest_pack text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.kind, f.name, f.description, f.sort,
         pf.feature_id is not null,
         coalesce(wf.enabled, true),
         pf.feature_id is not null and coalesce(wf.enabled, true),
         (select p.pack_id from public.pack_features p where p.feature_id = f.id
          order by array_position(array['shagun', 'utsav', 'shahi'], p.pack_id) limit 1)
  from public.features f
  join public.weddings wd on wd.id = p_wedding_id
  left join public.pack_features pf on pf.pack_id = wd.pack_id and pf.feature_id = f.id
  left join public.wedding_features wf on wf.wedding_id = wd.id and wf.feature_id = f.id
  where private.is_member(p_wedding_id)
    and (private.is_host(p_wedding_id)
         or (f.kind = 'section' and pf.feature_id is not null and coalesce(wf.enabled, true)))
  order by f.sort;
$$;

-- Which function is on at this moment (or at the time a photo was taken)? The
-- camera screen shows it ("Saving to Sangeet") before the photo is uploaded.
create function public.suggest_function(p_wedding_id uuid, p_at timestamptz default null)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when private.is_member(p_wedding_id)
    then private.function_for_time(p_wedding_id, coalesce(p_at, now())) end;
$$;

-- An admin moves a photo that landed in the wrong function.
create function public.move_media(p_wedding_id uuid, p_media_id uuid, p_function_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.can(p_wedding_id, 'photos') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.media set function_id = p_function_id
  where wedding_id = p_wedding_id and id = p_media_id and status <> 'deleted';
  if not found then
    raise exception 'media_not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'media.move',
    jsonb_build_object('media_id', p_media_id, 'function_id', p_function_id));
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges. Guests and hosts both use role "authenticated" (guests via
-- anonymous sign-in). "anon" (no session) gets nothing. Grants are explicit so
-- a table never becomes writable by accident; RLS narrows them further.
-- -----------------------------------------------------------------------------

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public  from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant select, update                 on public.weddings          to authenticated;
grant select, insert, update, delete on public.venues            to authenticated;
grant select, insert, update, delete on public.functions         to authenticated;
grant select, insert, update, delete on public.menus             to authenticated;
grant select, insert, update, delete on public.guest_groups      to authenticated;
grant select, insert, update, delete on public.function_groups   to authenticated;
grant select                         on public.join_links        to authenticated;
grant select                         on public.memberships       to authenticated;
grant select, insert, update, delete on public.membership_groups to authenticated;
grant select, insert, delete         on public.function_access   to authenticated;
grant select, insert                 on public.media             to authenticated;
grant select, insert                 on public.media_reports     to authenticated;
grant select                         on public.orders            to authenticated;
grant select                         on public.audit_log         to authenticated;
grant select, insert                 on public.parse_jobs        to authenticated;
grant select                         on public.features          to authenticated;
grant select                         on public.pack_features     to authenticated;
grant select                         on public.wedding_features  to authenticated;
-- payment_events: none.

-- Hosts may not rewrite who created a wedding etc. (trigger) nor the row keys of
-- setup rows; column grants keep wedding_id fixed on update.
revoke update on public.weddings from authenticated;
grant update (title, theme, starts_on, ends_on) on public.weddings to authenticated;

grant execute on function private.is_member(uuid)               to authenticated;
grant execute on function private.is_host(uuid)                 to authenticated;
grant execute on function private.is_owner(uuid)                to authenticated;
grant execute on function private.can_see_function(uuid, uuid)  to authenticated;
grant execute on function private.can_see_venue(uuid, uuid)     to authenticated;
grant execute on function private.wedding_open(uuid)            to authenticated;
grant execute on function private.can(uuid, text)               to authenticated;
grant execute on function private.feature_live(uuid, text)      to authenticated;

grant execute on function public.create_wedding(text, text, text)                                to authenticated;
grant execute on function public.join_wedding(text, text, text)                                  to authenticated;
grant execute on function public.create_join_link(uuid, uuid, timestamptz, timestamptz)          to authenticated;
grant execute on function public.reset_join_link(uuid, uuid)                                     to authenticated;
grant execute on function public.set_join_link_window(uuid, uuid, timestamptz, timestamptz)      to authenticated;
grant execute on function public.remove_member(uuid, uuid)                                       to authenticated;
grant execute on function public.restore_member(uuid, uuid)                                      to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text)                               to authenticated;
grant execute on function public.update_my_profile(uuid, text, text)                             to authenticated;
grant execute on function public.set_media_hidden(uuid, uuid, boolean)                           to authenticated;
grant execute on function public.delete_media(uuid, uuid)                                        to authenticated;
grant execute on function public.resolve_media_report(uuid, uuid)                                to authenticated;
grant execute on function public.confirm_parse_job(uuid, uuid)                                   to authenticated;
grant execute on function public.create_co_host_invite(uuid)                                     to authenticated;
grant execute on function public.set_admin_permissions(uuid, uuid, text[])                       to authenticated;
grant execute on function public.set_feature_enabled(uuid, text, boolean)                        to authenticated;
grant execute on function public.get_wedding_features(uuid)                                      to authenticated;
grant execute on function public.suggest_function(uuid, timestamptz)                             to authenticated;
grant execute on function public.move_media(uuid, uuid, uuid)                                    to authenticated;

-- Server-side code (webhooks, media verifier, cron) uses the service role, which
-- bypasses RLS. It never runs in a request path with user input.
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema private to service_role;
grant execute on all functions in schema public  to service_role;
