-- =============================================================================
-- Packs v2 (owner decision 2026-11-29):
--   * Photo allowance per wedding (Rasm 200, Utsav 500, Shahi unlimited), with
--     extra photo space sold in blocks of 500. Enforced on every upload.
--   * New features: "Our story" (couple photos with animations, Utsav+) and
--     "Chat" (groups, Shahi).
-- =============================================================================

alter table public.weddings
  -- null = unlimited. Drafts get a small allowance so admins can try the camera.
  add column photo_cap integer default 50 check (photo_cap is null or photo_cap >= 0);

alter table public.orders
  add column extra_photo_blocks integer not null default 0 check (extra_photo_blocks between 0 and 50);
alter table public.orders drop constraint orders_kind_check;
alter table public.orders add constraint orders_kind_check check (kind in ('purchase', 'upgrade', 'guests', 'addons'));

-- Payment-controlled columns now include the photo allowance.
create or replace function private.guard_wedding_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.id          is distinct from old.id
    or new.status      is distinct from old.status
    or new.pack_id     is distinct from old.pack_id
    or new.guest_cap   is distinct from old.guest_cap
    or new.photo_cap   is distinct from old.photo_cap
    or new.purge_after is distinct from old.purge_after
    or new.created_by  is distinct from old.created_by
    or new.created_at  is distinct from old.created_at
  ) then
    raise exception 'protected_column' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Photo upload rules, now with the allowance check. Same behaviour otherwise:
-- uploader name from the membership, filed by time, storage key derived.
create or replace function private.media_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  used integer;
begin
  select m.display_name into new.uploader_name
  from public.memberships m
  where m.wedding_id = new.wedding_id and m.user_id = new.uploader_id;
  if new.uploader_name is null then
    raise exception 'uploader_not_member' using errcode = '23503';
  end if;

  -- Lock the wedding row so parallel uploads can't overshoot the allowance.
  select photo_cap into cap from public.weddings where id = new.wedding_id for update;
  if cap is not null then
    select count(*) into used from public.media
    where wedding_id = new.wedding_id and status <> 'deleted' and status <> 'rejected';
    if used >= cap then
      raise exception 'photo_limit_reached' using errcode = '53400';
    end if;
  end if;

  if new.taken_at > now() + interval '10 minutes' then
    new.taken_at := null;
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

-- Feature catalogue additions. Pack contents are owner-confirmed (2026-11-29).
insert into public.features (id, kind, name, description, sort) values
  ('couple_story', 'section', 'Our story', 'Photos of the couple, brought to life with gentle animations', 15),
  ('chat',         'section', 'Chat',      'An admins group, announcements to everyone, and family groups', 55);

insert into public.pack_features (pack_id, feature_id) values
  ('utsav', 'couple_story'),
  ('shahi', 'couple_story'), ('shahi', 'chat');
