-- =============================================================================
-- "What's clicked, clicked" (owner decision 2026-11-29):
--   * Nobody deletes photos in the app (see the final rule below).
--   * The photo allowance counts every photo ever uploaded (deleted ones
--     included), so deleting never frees space - nobody can download, delete
--     and upload more to get around their pack.
-- =============================================================================

create or replace function public.delete_media(p_wedding_id uuid, p_media_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Platform only (support removes a photo on request). The role setting still
  -- shows the caller's role inside this security definer function.
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.media
  set status = 'deleted', deleted_at = now(), deleted_by = null
  where wedding_id = p_wedding_id and id = p_media_id and status <> 'deleted';
  if not found then
    raise exception 'media_not_found' using errcode = '22023';
  end if;
  update public.removal_requests set resolved_at = now() where wedding_id = p_wedding_id and media_id = p_media_id;
  insert into public.audit_log (wedding_id, actor_id, action, target)
  values (p_wedding_id, null, 'media.removed', jsonb_build_object('media_id', p_media_id));
end;
$$;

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
  -- Deleted photos still count; only files the server rejected do not.
  select photo_cap into cap from public.weddings where id = new.wedding_id for update;
  if cap is not null then
    select count(*) into used from public.media
    where wedding_id = new.wedding_id and status <> 'rejected';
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

-- Final rule (owner, 2026-11-29): nobody deletes photos in the app - not
-- guests, not admins. Only the platform (service role) can. Admins can hide a
-- photo from guests at once and ask the platform to remove it.
revoke execute on function public.delete_media(uuid, uuid) from authenticated;

create table public.removal_requests (
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  id           uuid not null default gen_random_uuid(),
  media_id     uuid not null,
  requested_by uuid references auth.users (id) on delete set null,
  reason       text check (char_length(reason) <= 500),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  primary key (wedding_id, id),
  unique (wedding_id, media_id),
  foreign key (wedding_id, media_id) references public.media (wedding_id, id) on delete cascade
);

alter table public.removal_requests enable row level security;
create policy removal_requests_select on public.removal_requests for select to authenticated
  using (private.is_host(wedding_id));
revoke all on public.removal_requests from anon, authenticated;
grant select on public.removal_requests to authenticated;
grant all on public.removal_requests to service_role;

-- An admin with the photos control asks the platform to remove a photo; the
-- photo is hidden from guests straight away.
create function public.request_media_removal(p_wedding_id uuid, p_media_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.can(p_wedding_id, 'photos') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.media set hidden_at = coalesce(hidden_at, now()), hidden_by = coalesce(hidden_by, uid)
  where wedding_id = p_wedding_id and id = p_media_id and status <> 'deleted';
  if not found then
    raise exception 'media_not_found' using errcode = '22023';
  end if;
  insert into public.removal_requests (wedding_id, media_id, requested_by, reason)
  values (p_wedding_id, p_media_id, uid, nullif(btrim(p_reason), ''))
  on conflict (wedding_id, media_id) do nothing;
  perform private.audit(p_wedding_id, 'media.removal_requested', jsonb_build_object('media_id', p_media_id));
end;
$$;

revoke all on function public.request_media_removal(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.request_media_removal(uuid, uuid, text) to authenticated, service_role;
