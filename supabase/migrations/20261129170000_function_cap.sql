-- =============================================================================
-- Function allowance per pack (owner decision 2026-11-29): Rasm covers up to 3
-- functions; Utsav and Shahi are unlimited. Payment-controlled like the guest
-- and photo caps; enforced on every new function.
-- Drafts (not yet paid) are unlimited so hosts can set everything up; buying
-- a pack whose allowance is below the functions already added is refused by
-- the server.
-- =============================================================================

alter table public.weddings
  add column function_cap integer check (function_cap is null or function_cap >= 0);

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
    or new.purge_after  is distinct from old.purge_after
    or new.created_by   is distinct from old.created_by
    or new.created_at   is distinct from old.created_at
  ) then
    raise exception 'protected_column' using errcode = '42501';
  end if;
  return new;
end;
$$;

create function private.functions_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  used integer;
begin
  select function_cap into cap from public.weddings where id = new.wedding_id for update;
  if cap is not null then
    select count(*) into used from public.functions where wedding_id = new.wedding_id;
    if used >= cap then
      raise exception 'function_limit_reached' using errcode = '53400';
    end if;
  end if;
  return new;
end;
$$;

create trigger functions_before_insert before insert on public.functions
  for each row execute function private.functions_before_insert();

revoke all on function private.functions_before_insert() from public, anon, authenticated;
