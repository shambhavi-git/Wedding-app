-- =============================================================================
-- The Activity page says "Every change, recorded". Until now only some actions
-- (links, members, photos, sections, UPI ID, payments) wrote an audit row.
-- These triggers record what hosts do to the wedding's content, in the database
-- itself, so no screen or API route can forget:
--   functions, venues, menus, shagun goals, Our story (chapters + photos),
--   the wedding's details (names, dates, city, welcome note) and its touch
--   (look, hashtag, tagline, monogram).
-- Only changes made by a signed-in person are recorded (server jobs and the
-- payment flow have no user, and write their own rows). Repeated edits of the
-- same thing by the same person within 10 minutes are recorded once.
-- =============================================================================

create function private.audit_content_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  kind text := tg_argv[0];            -- function / venue / menu / shagun_goal / story
  r    jsonb;
  w    uuid;
  act  text;
  tgt  jsonb;
  uid  uuid := (select auth.uid());
begin
  if uid is null then
    return null;
  end if;
  r := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  w := (r ->> 'wedding_id')::uuid;
  -- A wedding being deleted takes its rows with it: nothing to record.
  if not exists (select 1 from public.weddings where id = w) then
    return null;
  end if;
  -- Re-ordering alone is not a change worth listing.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'sort') = (to_jsonb(old) - 'sort') then
    return null;
  end if;
  act := kind || case tg_op when 'INSERT' then '.add' when 'UPDATE' then '.update' else '.delete' end;
  tgt := jsonb_strip_nulls(jsonb_build_object('id', r ->> 'id', 'name', coalesce(r ->> 'name', r ->> 'meal', r ->> 'title')));
  if tg_op = 'UPDATE' and exists (
    select 1 from public.audit_log a
    where a.wedding_id = w and a.actor_id = uid and a.action = act
      and a.target ->> 'id' is not distinct from tgt ->> 'id'
      and a.at > now() - interval '10 minutes'
  ) then
    return null;
  end if;
  perform private.audit(w, act, tgt);
  return null;
end;
$$;

create trigger venues_audit        after insert or update or delete on public.venues
  for each row execute function private.audit_content_change('venue');
create trigger functions_audit     after insert or update or delete on public.functions
  for each row execute function private.audit_content_change('function');
create trigger menus_audit         after insert or update or delete on public.menus
  for each row execute function private.audit_content_change('menu');
create trigger shagun_goals_audit  after insert or update or delete on public.shagun_goals
  for each row execute function private.audit_content_change('goal');
create trigger story_chapters_audit after insert or update or delete on public.story_chapters
  for each row execute function private.audit_content_change('chapter');

-- Story photos and the couple's photos: one line "changed Our story photos" per burst.
create function private.audit_story_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  w   uuid := case when tg_op = 'DELETE' then old.wedding_id else new.wedding_id end;
begin
  if uid is null or not exists (select 1 from public.weddings where id = w) then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    return null;   -- processing status flips are not a host change
  end if;
  if not exists (
    select 1 from public.audit_log a
    where a.wedding_id = w and a.actor_id = uid and a.action = 'story.photos'
      and a.at > now() - interval '10 minutes'
  ) then
    perform private.audit(w, 'story.photos', '{}'::jsonb);
  end if;
  return null;
end;
$$;

create trigger story_photos_audit  after insert or delete on public.story_photos
  for each row execute function private.audit_story_photos();
create trigger couple_photos_audit after insert or delete on public.couple_photos
  for each row execute function private.audit_story_photos();

-- The wedding's own columns: details vs touch.
create function private.audit_wedding_edit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  act text;
begin
  if uid is null then
    return null;
  end if;
  if (new.title, new.starts_on, new.ends_on, new.couple_one, new.couple_two, new.city, new.welcome_note, new.family_line)
     is distinct from (old.title, old.starts_on, old.ends_on, old.couple_one, old.couple_two, old.city, old.welcome_note, old.family_line) then
    act := 'details.update';
    if not exists (select 1 from public.audit_log a where a.wedding_id = new.id and a.actor_id = uid and a.action = act and a.at > now() - interval '10 minutes') then
      perform private.audit(new.id, act, '{}'::jsonb);
    end if;
  end if;
  if (new.theme, new.hashtag, new.tagline, new.monogram_key)
     is distinct from (old.theme, old.hashtag, old.tagline, old.monogram_key) then
    act := 'touch.update';
    if not exists (select 1 from public.audit_log a where a.wedding_id = new.id and a.actor_id = uid and a.action = act and a.at > now() - interval '10 minutes') then
      perform private.audit(new.id, act, jsonb_build_object('look', new.theme));
    end if;
  end if;
  return null;
end;
$$;

create trigger weddings_audit after update on public.weddings
  for each row execute function private.audit_wedding_edit();

-- Trigger functions are never called directly.
revoke all on function private.audit_content_change(), private.audit_story_photos(), private.audit_wedding_edit() from public, anon, authenticated;
