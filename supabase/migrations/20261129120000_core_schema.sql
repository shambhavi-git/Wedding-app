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
  -- Unpaid drafts allow a small number of guests so hosts can try the app.
  -- Paying for a pack raises this (server only).
  guest_cap   integer not null default 25 check (guest_cap >= 0),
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
-- QR at the venue). One active link per wedding and per function; reset = revoke
-- the old row and create a new one.
create table public.join_links (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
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
  foreign key (wedding_id, function_id)
    references public.functions (wedding_id, id) on delete cascade
);

create unique index join_links_one_active
  on public.join_links (wedding_id, coalesce(function_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where revoked_at is null;

create table public.memberships (
  wedding_id         uuid not null references public.weddings (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  role               text not null check (role in ('owner', 'co_host', 'photographer', 'guest')),
  display_name       text not null check (char_length(btrim(display_name)) between 1 and 80),
  phone              text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- wedding   : joined with the wedding link (or added by a host): sees "all" functions
  -- functions : joined only with function link(s): sees only those functions
  scope              text not null default 'wedding' check (scope in ('wedding', 'functions')),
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
  function_id   uuid not null,
  uploader_id   uuid not null,
  uploader_name text not null,   -- copied from the membership, so guests never read other memberships
  r2_key        text not null unique,
  thumb_key     text unique,
  web_key       text unique,
  content_type  text not null
    check (content_type in ('image/jpeg', 'image/webp', 'image/png', 'image/heic', 'image/heif')),
  bytes         integer not null check (bytes > 0 and bytes <= 26214400),   -- 25 MB
  width         integer check (width > 0 and width <= 20000),
  height        integer check (height > 0 and height <= 20000),
  taken_at      timestamptz,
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
  -- Object keys are derived from the row, so a row can only point at its own wedding's storage path.
  check (r2_key like 'w/' || wedding_id::text || '/f/' || function_id::text || '/' || id::text || '/orig.%'),
  check (thumb_key like 'w/' || wedding_id::text || '/f/' || function_id::text || '/' || id::text || '/thumb.%'),
  check (web_key like 'w/' || wedding_id::text || '/f/' || function_id::text || '/' || id::text || '/web.%')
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

-- Fill the uploader's display name from their membership.
create function private.media_set_uploader_name()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.display_name into new.uploader_name
  from public.memberships m
  where m.wedding_id = new.wedding_id and m.user_id = new.uploader_id;
  if new.uploader_name is null then
    raise exception 'uploader_not_member' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger media_uploader_name before insert on public.media
  for each row execute function private.media_set_uploader_name();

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

-- weddings: members read; hosts edit non-payment fields. Created via create_wedding().
create policy weddings_select on public.weddings for select to authenticated
  using (private.is_member(id));
create policy weddings_update on public.weddings for update to authenticated
  using (private.is_host(id)) with check (private.is_host(id));

-- venues: hosts manage; guests see venues of functions they can see.
create policy venues_select on public.venues for select to authenticated
  using (private.can_see_venue(wedding_id, id));
create policy venues_insert on public.venues for insert to authenticated
  with check (private.is_host(wedding_id));
create policy venues_update on public.venues for update to authenticated
  using (private.is_host(wedding_id)) with check (private.is_host(wedding_id));
create policy venues_delete on public.venues for delete to authenticated
  using (private.is_host(wedding_id));

-- functions
create policy functions_select on public.functions for select to authenticated
  using (private.can_see_function(wedding_id, id));
create policy functions_insert on public.functions for insert to authenticated
  with check (private.is_host(wedding_id));
create policy functions_update on public.functions for update to authenticated
  using (private.is_host(wedding_id)) with check (private.is_host(wedding_id));
create policy functions_delete on public.functions for delete to authenticated
  using (private.is_host(wedding_id));

-- menus: visible with their function.
create policy menus_select on public.menus for select to authenticated
  using (private.can_see_function(wedding_id, function_id));
create policy menus_insert on public.menus for insert to authenticated
  with check (private.is_host(wedding_id));
create policy menus_update on public.menus for update to authenticated
  using (private.is_host(wedding_id)) with check (private.is_host(wedding_id));
create policy menus_delete on public.menus for delete to authenticated
  using (private.is_host(wedding_id));

-- guest_groups / function_groups / membership_groups: hosts only.
create policy guest_groups_all on public.guest_groups for all to authenticated
  using (private.is_host(wedding_id)) with check (private.is_host(wedding_id));
create policy function_groups_all on public.function_groups for all to authenticated
  using (private.is_host(wedding_id)) with check (private.is_host(wedding_id));
create policy membership_groups_all on public.membership_groups for all to authenticated
  using (private.is_host(wedding_id)) with check (private.is_host(wedding_id));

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
  with check (private.is_host(wedding_id));
create policy function_access_delete on public.function_access for delete to authenticated
  using (private.is_host(wedding_id));

-- media: guests see live, unhidden photos of functions they can see, plus their
-- own uploads; hosts see everything not deleted. Guests insert only their own
-- pending photo into a function they can see. Status changes go through RPCs or
-- the server's verify step.
create policy media_select on public.media for select to authenticated
  using (
    status <> 'deleted' and (
      private.is_host(wedding_id)
      or (uploader_id = (select auth.uid()) and private.is_member(wedding_id))
      or (status = 'live' and hidden_at is null and private.can_see_function(wedding_id, function_id))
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
    private.is_host(wedding_id)
    and created_by = (select auth.uid())
    and status = 'queued' and result is null and confidence is null
    and confirmed_at is null and confirmed_by is null
  );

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
-- anyone in instantly with their name. Per-phone/IP rate limiting happens in the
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

  -- Lock the wedding row so concurrent joins count the guest cap correctly.
  select * into wed from public.weddings where id = lnk.wedding_id for update;
  if wed.status = 'archived' then
    raise exception 'wedding_closed' using errcode = '42501';
  end if;

  select * into mem from public.memberships
  where wedding_id = wed.id and user_id = uid;

  if found then
    if mem.status = 'removed' then
      raise exception 'removed' using errcode = '42501';
    end if;
    -- Already a member: widen access if this link gives more.
    if lnk.function_id is null and mem.scope = 'functions' then
      update public.memberships set scope = 'wedding'
      where wedding_id = wed.id and user_id = uid;
    end if;
  else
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
  if not private.is_host(p_wedding_id) then
    raise exception 'not_host' using errcode = '42501';
  end if;
  insert into public.join_links (wedding_id, function_id, token, valid_from, valid_until, created_by)
  values (p_wedding_id, p_function_id, v_token, p_valid_from, p_valid_until, uid)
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
  if not private.is_host(p_wedding_id) then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.join_links set revoked_at = now(), revoked_by = uid
  where wedding_id = p_wedding_id and id = p_link_id and revoked_at is null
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
  if not private.is_host(p_wedding_id) then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.join_links set valid_from = p_valid_from, valid_until = p_valid_until
  where wedding_id = p_wedding_id and id = p_link_id and revoked_at is null;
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
  if not private.is_host(p_wedding_id) then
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
  if not private.is_host(p_wedding_id) then
    raise exception 'not_host' using errcode = '42501';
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
  update public.memberships set role = p_role
  where wedding_id = p_wedding_id and user_id = p_user_id and role <> 'owner';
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
  if not private.is_host(p_wedding_id) then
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
  is_h boolean := private.is_host(p_wedding_id);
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
  if not private.is_host(p_wedding_id) then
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
  if not private.is_host(p_wedding_id) then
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

-- Server-side code (webhooks, media verifier, cron) uses the service role, which
-- bypasses RLS. It never runs in a request path with user input.
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema private to service_role;
grant execute on all functions in schema public  to service_role;
