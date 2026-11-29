-- =============================================================================
-- Packs v3 (owner decisions 2026-11-29):
--   * Co-owner allowance per pack: Rasm 2, Utsav 5, Shahi 10. One trigger
--     enforces it on every path (invite, promotion, restore).
--   * Guests: Rasm 100, Utsav 250, Shahi unlimited (guest_cap null).
--   * Gallery stays open per pack (Rasm 3 months, Utsav 1 year, Shahi 2 years
--     after the wedding); after purge_after nobody can view or add photos, and a
--     daily job deletes the files.
-- =============================================================================

alter table public.weddings
  add column co_host_cap integer not null default 10 check (co_host_cap >= 0),
  alter column guest_cap drop not null;

create or replace function private.guard_wedding_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.id           is distinct from old.id
    or new.status       is distinct from old.status
    or new.pack_id      is distinct from old.pack_id
    or new.guest_cap    is distinct from old.guest_cap
    or new.photo_cap    is distinct from old.photo_cap
    or new.function_cap is distinct from old.function_cap
    or new.co_host_cap  is distinct from old.co_host_cap
    or new.purge_after  is distinct from old.purge_after
    or new.created_by   is distinct from old.created_by
    or new.created_at   is distinct from old.created_at
  ) then
    raise exception 'protected_column' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Co-owner allowance, checked whenever someone becomes an active co-owner.
create function private.memberships_co_host_cap()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  others integer;
begin
  if new.role = 'co_host' and new.status = 'active'
     and (tg_op = 'INSERT' or old.role is distinct from 'co_host' or old.status is distinct from 'active') then
    select co_host_cap into cap from public.weddings where id = new.wedding_id for update;
    select count(*) into others from public.memberships
    where wedding_id = new.wedding_id and role = 'co_host' and status = 'active' and user_id <> new.user_id;
    if others >= cap then
      raise exception 'co_host_limit_reached' using errcode = '53400';
    end if;
  end if;
  return new;
end;
$$;

create trigger memberships_co_host_cap before insert or update of role, status on public.memberships
  for each row execute function private.memberships_co_host_cap();

-- Is the gallery still open? (closed after purge_after)
create function private.gallery_open(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select purge_after is null or current_date <= purge_after from public.weddings where id = w), false);
$$;

alter policy media_select on public.media
  using (
    status <> 'deleted' and private.gallery_open(wedding_id) and (
      private.is_host(wedding_id)
      or (private.feature_live(wedding_id, 'gallery') and (
        (uploader_id = (select auth.uid()) and private.is_member(wedding_id))
        or (status = 'live' and hidden_at is null and private.can_see_function(wedding_id, function_id))
      ))
    )
  );

alter policy media_insert on public.media
  with check (
    uploader_id = (select auth.uid())
    and status = 'pending'
    and hidden_at is null and hidden_by is null
    and deleted_at is null and deleted_by is null
    and private.wedding_open(wedding_id)
    and private.gallery_open(wedding_id)
    and private.can_see_function(wedding_id, function_id)
    and (private.is_host(wedding_id) or private.feature_live(wedding_id, 'gallery'))
  );

revoke all on function private.memberships_co_host_cap() from public, anon, authenticated;
revoke all on function private.gallery_open(uuid) from public, anon, authenticated;
grant execute on function private.gallery_open(uuid) to authenticated, service_role;
