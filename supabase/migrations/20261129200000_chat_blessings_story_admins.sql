-- =============================================================================
-- Chat (Shahi), blessings (Utsav+), our story (Utsav+), making admins from the
-- guest list, and platform (founder) admins. Owner decisions 2026-11-29.
-- =============================================================================

insert into public.features (id, kind, name, description, sort) values
  ('blessings', 'section', 'Blessings', 'Guests write to you - straight to your inbox', 57);
insert into public.pack_features (pack_id, feature_id) values ('utsav', 'blessings'), ('shahi', 'blessings');

-- -----------------------------------------------------------------------------
-- A. Making admins from the guest list
-- -----------------------------------------------------------------------------
-- Admins need a verified email. A guest who joined with just their name is
-- "invited": they confirm their email, then accept, and become a co-owner with
-- every control on (the owner can change controls any time).

alter table public.memberships
  add column admin_invited_at timestamptz,
  add column admin_invited_by uuid references auth.users (id) on delete set null;

create function public.invite_admin(p_wedding_id uuid, p_user_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  target public.memberships%rowtype;
  cap integer;
  verified boolean;
begin
  if not private.is_owner(p_wedding_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  select * into target from public.memberships
  where wedding_id = p_wedding_id and user_id = p_user_id and status = 'active';
  if not found or target.role not in ('guest', 'photographer') then
    raise exception 'member_not_found' using errcode = '22023';
  end if;
  select co_host_cap into cap from public.weddings where id = p_wedding_id;
  if (select count(*) from public.memberships
      where wedding_id = p_wedding_id and role = 'co_host' and status = 'active') >= cap then
    raise exception 'co_host_limit_reached' using errcode = '53400';
  end if;
  select not coalesce(u.is_anonymous, true) into verified from auth.users u where u.id = p_user_id;
  if coalesce(verified, false) then
    update public.memberships
    set role = 'co_host', admin_invited_at = null, admin_invited_by = null,
        admin_permissions = array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing']
    where wedding_id = p_wedding_id and user_id = p_user_id;
    perform private.audit(p_wedding_id, 'member.role', jsonb_build_object('user_id', p_user_id, 'role', 'co_host'));
    return 'made_admin';
  end if;
  update public.memberships set admin_invited_at = now(), admin_invited_by = uid
  where wedding_id = p_wedding_id and user_id = p_user_id;
  perform private.audit(p_wedding_id, 'member.admin_invited', jsonb_build_object('user_id', p_user_id));
  return 'invited';
end;
$$;

create function public.cancel_admin_invite(p_wedding_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.is_owner(p_wedding_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  update public.memberships set admin_invited_at = null, admin_invited_by = null
  where wedding_id = p_wedding_id and user_id = p_user_id;
end;
$$;

create function public.accept_admin_invite(p_wedding_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, true)
     or coalesce((select u.is_anonymous from auth.users u where u.id = uid), true) then
    raise exception 'host_sign_in_required' using errcode = '42501';
  end if;
  update public.memberships
  set role = 'co_host', admin_invited_at = null, admin_invited_by = null,
      admin_permissions = array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing']
  where wedding_id = p_wedding_id and user_id = uid and status = 'active' and admin_invited_at is not null;
  if not found then
    raise exception 'no_admin_invite' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'member.admin_accepted', jsonb_build_object('user_id', uid));
end;
$$;

-- -----------------------------------------------------------------------------
-- B. Chat (Shahi)
-- -----------------------------------------------------------------------------

create table public.chat_rooms (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  id         uuid not null default gen_random_uuid(),
  kind       text not null check (kind in ('announcements', 'admins', 'group')),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  posting    text not null default 'everyone' check (posting in ('everyone', 'admins')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (wedding_id, id)
);
create unique index chat_rooms_one_default on public.chat_rooms (wedding_id, kind) where kind in ('announcements', 'admins');

create table public.chat_members (
  wedding_id uuid not null,
  room_id    uuid not null,
  user_id    uuid not null,
  added_at   timestamptz not null default now(),
  primary key (wedding_id, room_id, user_id),
  foreign key (wedding_id, room_id) references public.chat_rooms (wedding_id, id) on delete cascade,
  foreign key (wedding_id, user_id) references public.memberships (wedding_id, user_id) on delete cascade
);
create index chat_members_user on public.chat_members (wedding_id, user_id);

create table public.chat_messages (
  wedding_id  uuid not null,
  room_id     uuid not null,
  id          uuid not null default gen_random_uuid(),
  sender_id   uuid not null,
  sender_name text not null,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now(),
  removed_at  timestamptz,
  removed_by  uuid references auth.users (id) on delete set null,
  primary key (wedding_id, id),
  foreign key (wedding_id, room_id) references public.chat_rooms (wedding_id, id) on delete cascade,
  foreign key (wedding_id, sender_id) references public.memberships (wedding_id, user_id) on delete cascade
);
create index chat_messages_room on public.chat_messages (wedding_id, room_id, created_at desc);

-- Every wedding gets its Announcements and Admins rooms.
create function private.weddings_default_rooms()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_rooms (wedding_id, kind, name, posting) values
    (new.id, 'announcements', 'Announcements', 'admins'),
    (new.id, 'admins', 'Admins', 'everyone');
  return new;
end;
$$;
create trigger weddings_default_rooms after insert on public.weddings
  for each row execute function private.weddings_default_rooms();
insert into public.chat_rooms (wedding_id, kind, name, posting)
  select id, 'announcements', 'Announcements', 'admins' from public.weddings
  on conflict do nothing;
insert into public.chat_rooms (wedding_id, kind, name, posting)
  select id, 'admins', 'Admins', 'everyone' from public.weddings
  on conflict do nothing;

create function private.chat_open(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.feature_live(w, 'chat')
      or (private.is_host(w) and exists (select 1 from public.weddings where id = w and status = 'draft'));
$$;

create function private.can_see_room(w uuid, r uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.chat_open(w) and exists (
    select 1 from public.chat_rooms cr
    where cr.wedding_id = w and cr.id = r and (
      (cr.kind = 'announcements' and private.is_member(w))
      or (cr.kind = 'admins' and private.is_host(w))
      or (cr.kind = 'group' and private.is_member(w) and exists (
        select 1 from public.chat_members cm
        where cm.wedding_id = w and cm.room_id = r and cm.user_id = (select auth.uid())))
    )
  );
$$;

create function private.can_post_room(w uuid, r uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_see_room(w, r) and exists (
    select 1 from public.chat_rooms cr
    where cr.wedding_id = w and cr.id = r and (cr.posting = 'everyone' or private.is_host(w))
  );
$$;

create function private.set_sender_name()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.display_name into new.sender_name
  from public.memberships m where m.wedding_id = new.wedding_id and m.user_id = new.sender_id;
  if new.sender_name is null then
    raise exception 'sender_not_member' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger chat_messages_sender before insert on public.chat_messages
  for each row execute function private.set_sender_name();

alter table public.chat_rooms enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;

create policy chat_rooms_select on public.chat_rooms for select to authenticated
  using (private.can_see_room(wedding_id, id));
create policy chat_members_select on public.chat_members for select to authenticated
  using (private.can_see_room(wedding_id, room_id));
create policy chat_messages_select on public.chat_messages for select to authenticated
  using (removed_at is null and private.can_see_room(wedding_id, room_id));
create policy chat_messages_insert on public.chat_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid()) and removed_at is null and removed_by is null
    and private.can_post_room(wedding_id, room_id)
  );

-- Any admin creates a group from people who joined (they're added to it too).
create function public.create_chat_group(p_wedding_id uuid, p_name text, p_user_ids uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  rid uuid;
begin
  if not (private.is_host(p_wedding_id) and private.chat_open(p_wedding_id)) then
    raise exception 'not_host' using errcode = '42501';
  end if;
  insert into public.chat_rooms (wedding_id, kind, name, posting, created_by)
  values (p_wedding_id, 'group', btrim(p_name), 'everyone', uid) returning id into rid;
  insert into public.chat_members (wedding_id, room_id, user_id)
  select p_wedding_id, rid, m.user_id from public.memberships m
  where m.wedding_id = p_wedding_id and m.status = 'active'
    and (m.user_id = uid or m.user_id = any (coalesce(p_user_ids, '{}')))
  on conflict do nothing;
  perform private.audit(p_wedding_id, 'chat.group_created', jsonb_build_object('room_id', rid, 'name', btrim(p_name)));
  return rid;
end;
$$;

create function public.set_chat_group_members(p_wedding_id uuid, p_room_id uuid, p_add uuid[], p_remove uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not (private.is_host(p_wedding_id) and private.chat_open(p_wedding_id))
     or not exists (select 1 from public.chat_rooms where wedding_id = p_wedding_id and id = p_room_id and kind = 'group') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  insert into public.chat_members (wedding_id, room_id, user_id)
  select p_wedding_id, p_room_id, m.user_id from public.memberships m
  where m.wedding_id = p_wedding_id and m.status = 'active' and m.user_id = any (coalesce(p_add, '{}'))
  on conflict do nothing;
  delete from public.chat_members
  where wedding_id = p_wedding_id and room_id = p_room_id and user_id = any (coalesce(p_remove, '{}'));
end;
$$;

create function public.set_announcements_posting(p_wedding_id uuid, p_posting text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.is_host(p_wedding_id) then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if p_posting not in ('everyone', 'admins') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  update public.chat_rooms set posting = p_posting where wedding_id = p_wedding_id and kind = 'announcements';
  perform private.audit(p_wedding_id, 'chat.posting', jsonb_build_object('posting', p_posting));
end;
$$;

create function public.remove_chat_message(p_wedding_id uuid, p_message_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.is_host(p_wedding_id) then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.chat_messages set removed_at = now(), removed_by = uid
  where wedding_id = p_wedding_id and id = p_message_id and removed_at is null;
  if not found then
    raise exception 'not_found' using errcode = '22023';
  end if;
  perform private.audit(p_wedding_id, 'chat.message_removed', jsonb_build_object('message_id', p_message_id));
end;
$$;

-- -----------------------------------------------------------------------------
-- C. Blessings (Utsav+): guests write to the couple; only the main owner reads.
-- -----------------------------------------------------------------------------

create table public.blessings (
  wedding_id  uuid not null,
  id          uuid not null default gen_random_uuid(),
  sender_id   uuid not null,
  sender_name text not null,
  body        text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  primary key (wedding_id, id),
  foreign key (wedding_id) references public.weddings (id) on delete cascade,
  foreign key (wedding_id, sender_id) references public.memberships (wedding_id, user_id) on delete cascade
);
create trigger blessings_sender before insert on public.blessings
  for each row execute function private.set_sender_name();

create function private.blessings_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.blessings where wedding_id = new.wedding_id and sender_id = new.sender_id) >= 20 then
    raise exception 'limit_reached' using errcode = '53400';
  end if;
  return new;
end;
$$;
create trigger blessings_limit before insert on public.blessings
  for each row execute function private.blessings_limit();

alter table public.blessings enable row level security;
create policy blessings_select on public.blessings for select to authenticated
  using ((sender_id = (select auth.uid()) and private.is_member(wedding_id)) or private.is_owner(wedding_id));
create policy blessings_insert on public.blessings for insert to authenticated
  with check (
    sender_id = (select auth.uid()) and read_at is null
    and private.is_member(wedding_id) and private.feature_live(wedding_id, 'blessings')
  );

create function public.mark_blessings_read(p_wedding_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.is_owner(p_wedding_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  update public.blessings set read_at = now() where wedding_id = p_wedding_id and read_at is null;
end;
$$;

-- -----------------------------------------------------------------------------
-- D. Our story (Utsav+): up to 12 couple photos, animated in the guest app.
-- -----------------------------------------------------------------------------

create table public.couple_photos (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
  storage_key text not null unique,
  width       integer check (width > 0),
  height      integer check (height > 0),
  sort        integer not null default 0,
  status      text not null default 'pending' check (status in ('pending', 'live')),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (wedding_id, id),
  check (storage_key = 'w/' || wedding_id::text || '/c/' || id::text || '.jpg')
);

create function private.couple_photos_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.couple_photos where wedding_id = new.wedding_id) >= 12 then
    raise exception 'limit_reached' using errcode = '53400';
  end if;
  return new;
end;
$$;
create trigger couple_photos_limit before insert on public.couple_photos
  for each row execute function private.couple_photos_limit();

alter table public.couple_photos enable row level security;
create policy couple_photos_select on public.couple_photos for select to authenticated
  using (
    private.is_host(wedding_id)
    or (status = 'live' and private.is_member(wedding_id) and private.feature_live(wedding_id, 'couple_story'))
  );
create policy couple_photos_insert on public.couple_photos for insert to authenticated
  with check (private.can(wedding_id, 'setup') and status = 'pending' and created_by = (select auth.uid()));
create policy couple_photos_update on public.couple_photos for update to authenticated
  using (private.can(wedding_id, 'setup')) with check (private.can(wedding_id, 'setup'));
create policy couple_photos_delete on public.couple_photos for delete to authenticated
  using (private.can(wedding_id, 'setup'));

-- -----------------------------------------------------------------------------
-- D2. The couple's own touch: hashtag, tagline and designed initials.
-- -----------------------------------------------------------------------------
alter table public.weddings
  add column hashtag text check (hashtag ~ '^#[[:alnum:]_]{2,60}$'),
  add column tagline text check (char_length(btrim(tagline)) between 1 and 120),
  add column monogram_key text;
alter table public.weddings
  add constraint weddings_monogram_key check (monogram_key = 'w/' || id::text || '/brand/monogram.png');
grant update (hashtag, tagline, monogram_key) on public.weddings to authenticated;

-- -----------------------------------------------------------------------------
-- D3. Rooms (Shahi): admins assign where each guest stays; the guest sees their
-- own room on the home screen. Nobody else (but admins) sees it.
-- -----------------------------------------------------------------------------
insert into public.features (id, kind, name, description, sort) values
  ('stays', 'section', 'Rooms', 'Give guests their room numbers; each sees only their own', 58);
insert into public.pack_features (pack_id, feature_id) values ('shahi', 'stays');

alter table public.memberships
  add column stay_place text check (char_length(btrim(stay_place)) between 1 and 80),
  add column stay_room  text check (char_length(btrim(stay_room)) between 1 and 30),
  add column stay_note  text check (char_length(btrim(stay_note)) between 1 and 200);

create function public.set_member_stay(p_wedding_id uuid, p_user_id uuid, p_place text, p_room text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.can(p_wedding_id, 'guests') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.weddings w join public.pack_features pf on pf.pack_id = w.pack_id
    where w.id = p_wedding_id and pf.feature_id = 'stays'
  ) then
    raise exception 'feature_locked' using errcode = '42501';
  end if;
  update public.memberships
  set stay_place = nullif(btrim(p_place), ''), stay_room = nullif(btrim(p_room), ''), stay_note = nullif(btrim(p_note), '')
  where wedding_id = p_wedding_id and user_id = p_user_id;
  if not found then
    raise exception 'member_not_found' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.set_member_stay(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.set_member_stay(uuid, uuid, text, text, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- E. Platform (founder) admins - read only by the server.
-- -----------------------------------------------------------------------------

create table public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on public.chat_rooms, public.chat_members, public.chat_messages, public.blessings,
  public.couple_photos, public.platform_admins from anon, authenticated;
grant select on public.chat_rooms, public.chat_members to authenticated;
grant select, insert on public.chat_messages, public.blessings to authenticated;
grant select, insert, delete on public.couple_photos to authenticated;
grant update (sort, status) on public.couple_photos to authenticated;
grant all on public.chat_rooms, public.chat_members, public.chat_messages, public.blessings,
  public.couple_photos, public.platform_admins to service_role;

revoke all on function private.weddings_default_rooms(), private.set_sender_name(), private.blessings_limit(),
  private.couple_photos_limit() from public, anon, authenticated;
revoke all on function private.chat_open(uuid), private.can_see_room(uuid, uuid), private.can_post_room(uuid, uuid)
  from public, anon;
grant execute on function private.chat_open(uuid), private.can_see_room(uuid, uuid), private.can_post_room(uuid, uuid)
  to authenticated, service_role;

revoke all on function public.invite_admin(uuid, uuid), public.cancel_admin_invite(uuid, uuid), public.accept_admin_invite(uuid),
  public.create_chat_group(uuid, text, uuid[]), public.set_chat_group_members(uuid, uuid, uuid[], uuid[]),
  public.set_announcements_posting(uuid, text), public.remove_chat_message(uuid, uuid), public.mark_blessings_read(uuid)
  from public, anon;
grant execute on function public.invite_admin(uuid, uuid), public.cancel_admin_invite(uuid, uuid), public.accept_admin_invite(uuid),
  public.create_chat_group(uuid, text, uuid[]), public.set_chat_group_members(uuid, uuid, uuid[], uuid[]),
  public.set_announcements_posting(uuid, text), public.remove_chat_message(uuid, uuid), public.mark_blessings_read(uuid)
  to authenticated, service_role;
