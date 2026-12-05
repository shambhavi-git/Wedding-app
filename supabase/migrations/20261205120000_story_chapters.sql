-- =============================================================================
-- Our story 2.0 (Utsav and Shahi): the couple tells their story in chapters.
-- Each chapter has a title, an optional "when" and "where", words, and EITHER
-- up to 8 photos OR one video link (YouTube, Vimeo, Instagram or Google Drive).
-- Videos are never uploaded (photos-only storage); only the link is kept, and
-- only in a strict shape, so a guest's phone never opens an unexpected address.
-- Owner decision 2026-12-05.
-- =============================================================================

update public.features
set description = 'Your story in chapters - words, photos and video links - and photos of the two of you'
where id = 'couple_story';

create table public.story_chapters (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
  sort        integer not null default 0 check (sort between 0 and 1000),
  title       text not null check (char_length(btrim(title)) between 1 and 80),
  when_label  text check (char_length(btrim(when_label)) between 1 and 40),
  place       text check (char_length(btrim(place)) between 1 and 60),
  body        text check (char_length(btrim(body)) between 1 and 3000),
  icon        text not null default 'heart'
              check (icon in ('heart', 'coffee', 'ring', 'travel', 'camera', 'home', 'star', 'music')),
  video_kind  text check (video_kind in ('youtube', 'vimeo', 'instagram', 'drive')),
  video_ref   text,
  hidden      boolean not null default false,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (wedding_id, id),
  -- A video is a (kind, ref) pair; the ref has the exact shape of its service.
  check ((video_kind is null) = (video_ref is null)),
  check (
    video_kind is null
    or (video_kind = 'youtube'   and video_ref ~ '^[A-Za-z0-9_-]{11}(:short)?$')
    or (video_kind = 'vimeo'     and video_ref ~ '^[0-9]{1,12}(:[0-9a-f]{6,20})?$')
    or (video_kind = 'instagram' and video_ref ~ '^(p|reel|tv)/[A-Za-z0-9_-]{5,40}$')
    or (video_kind = 'drive'     and video_ref ~ '^[A-Za-z0-9_-]{10,100}$')
  )
);
create index story_chapters_order on public.story_chapters (wedding_id, sort, created_at);

create table public.story_photos (
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  id          uuid not null default gen_random_uuid(),
  chapter_id  uuid not null,
  storage_key text not null unique,
  width       integer check (width > 0),
  height      integer check (height > 0),
  sort        integer not null default 0 check (sort between 0 and 1000),
  status      text not null default 'pending' check (status in ('pending', 'live')),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (wedding_id, id),
  foreign key (wedding_id, chapter_id) references public.story_chapters (wedding_id, id) on delete cascade,
  check (storage_key = 'w/' || wedding_id::text || '/c/' || id::text || '.jpg')
);
create index story_photos_chapter on public.story_photos (wedding_id, chapter_id, sort, created_at);

-- -----------------------------------------------------------------------------
-- Rules: limits, and photos OR a video per chapter (never both).
-- -----------------------------------------------------------------------------

create function private.story_chapters_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.story_chapters where wedding_id = new.wedding_id) >= 20 then
      raise exception 'limit_reached' using errcode = '53400';
    end if;
  end if;
  if new.video_kind is not null and exists (
    select 1 from public.story_photos where wedding_id = new.wedding_id and chapter_id = new.id
  ) then
    raise exception 'chapter_has_photos' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger story_chapters_guard before insert or update on public.story_chapters
  for each row execute function private.story_chapters_guard();

create function private.story_photos_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.story_chapters
    where wedding_id = new.wedding_id and id = new.chapter_id and video_kind is not null
  ) then
    raise exception 'chapter_has_video' using errcode = '22023';
  end if;
  if (select count(*) from public.story_photos where wedding_id = new.wedding_id and chapter_id = new.chapter_id) >= 8 then
    raise exception 'chapter_photo_limit' using errcode = '53400';
  end if;
  if (select count(*) from public.story_photos where wedding_id = new.wedding_id) >= 60 then
    raise exception 'limit_reached' using errcode = '53400';
  end if;
  return new;
end;
$$;
create trigger story_photos_guard before insert on public.story_photos
  for each row execute function private.story_photos_guard();

-- Who may change the story: an admin with the "setup" control, on a pack that
-- has the story (Utsav, Shahi; drafts on those packs can prepare it before paying).
create function private.story_editable(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can(w, 'setup') and exists (
    select 1 from public.weddings wd
    join public.pack_features pf on pf.pack_id = wd.pack_id and pf.feature_id = 'couple_story'
    where wd.id = w
  );
$$;

-- Who reads a chapter: every admin; guests only when the story is live for the
-- wedding and the chapter is not a hidden draft.
create function private.story_chapter_visible(w uuid, c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_host(w) or (
    private.is_member(w) and private.feature_live(w, 'couple_story')
    and exists (select 1 from public.story_chapters sc where sc.wedding_id = w and sc.id = c and not sc.hidden)
  );
$$;

alter table public.story_chapters enable row level security;
alter table public.story_photos enable row level security;

create policy story_chapters_select on public.story_chapters for select to authenticated
  using (
    private.is_host(wedding_id)
    or (not hidden and private.is_member(wedding_id) and private.feature_live(wedding_id, 'couple_story'))
  );
create policy story_chapters_insert on public.story_chapters for insert to authenticated
  with check (private.story_editable(wedding_id) and created_by = (select auth.uid()));
create policy story_chapters_update on public.story_chapters for update to authenticated
  using (private.story_editable(wedding_id)) with check (private.story_editable(wedding_id));
create policy story_chapters_delete on public.story_chapters for delete to authenticated
  using (private.story_editable(wedding_id));

create policy story_photos_select on public.story_photos for select to authenticated
  using (
    private.is_host(wedding_id)
    or (status = 'live' and private.story_chapter_visible(wedding_id, chapter_id))
  );
create policy story_photos_insert on public.story_photos for insert to authenticated
  with check (private.story_editable(wedding_id) and status = 'pending' and created_by = (select auth.uid()));
create policy story_photos_update on public.story_photos for update to authenticated
  using (private.story_editable(wedding_id)) with check (private.story_editable(wedding_id));
create policy story_photos_delete on public.story_photos for delete to authenticated
  using (private.story_editable(wedding_id));

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on public.story_chapters, public.story_photos from anon, authenticated;
grant select, insert, delete on public.story_chapters, public.story_photos to authenticated;
grant update (sort, title, when_label, place, body, icon, video_kind, video_ref, hidden) on public.story_chapters to authenticated;
grant update (sort, status) on public.story_photos to authenticated;
grant all on public.story_chapters, public.story_photos to service_role;

revoke all on function private.story_chapters_guard(), private.story_photos_guard() from public, anon, authenticated;
revoke all on function private.story_editable(uuid), private.story_chapter_visible(uuid, uuid) from public, anon;
grant execute on function private.story_editable(uuid), private.story_chapter_visible(uuid, uuid) to authenticated, service_role;
