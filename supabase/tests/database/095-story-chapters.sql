-- Our story 2.0: chapters with words, photos or a video link (Utsav and Shahi).
-- Guests read only live chapters of their own wedding; only admins with the
-- "setup" control write; Rasm and a switched-off section lock it.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

-- Reading -------------------------------------------------------------------------
select tests.login('a_guest');
select set_eq('select id from public.story_chapters', format('values (%L::uuid)', tests.id('ch', 'a_met')),
  'a guest sees the published chapter, never the hidden draft');
select set_eq('select id from public.story_photos', format('values (%L::uuid)', tests.id('sp', 'a_live')),
  'a guest sees only finished photos of published chapters');
select is((select count(*)::int from public.story_chapters where wedding_id = tests.w('b')), 0,
  'a guest sees no chapter of another wedding');
select is((select count(*)::int from public.story_photos where wedding_id = tests.w('b')), 0,
  'nor its photos');

select tests.login('a_owner');
select is((select count(*)::int from public.story_chapters), 2, 'admins see drafts too');
select is((select count(*)::int from public.story_photos), 3, 'and every photo, finished or not');
select is((select count(*)::int from public.story_chapters where wedding_id = tests.w('b')), 0,
  'the owner of one wedding sees nothing of another');

select tests.login('a_removed');
select is((select count(*)::int from public.story_chapters), 0, 'a removed guest sees no chapter');
select tests.login('outsider');
select is((select count(*)::int from public.story_chapters), 0, 'an outsider sees no chapter');
select is((select count(*)::int from public.story_photos), 0, 'nor any photo');

-- Guests and admins without "setup" cannot write ----------------------------------
select tests.login('a_guest');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, 'Forged', auth.uid())$q$, tests.w('a')),
  '42501', null, 'guests cannot add chapters');
select ok(tests.write_blocked(format($q$update public.story_chapters set title = 'Forged' where wedding_id = %L$q$, tests.w('a'))),
  'guests cannot edit chapters');
select ok(tests.write_blocked(format($q$delete from public.story_chapters where wedding_id = %L$q$, tests.w('a'))),
  'guests cannot delete chapters');
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('sp', 'g'), tests.id('ch', 'a_met'), 'w/' || tests.w('a') || '/c/' || tests.id('sp', 'g') || '.jpg'),
  '42501', null, 'guests cannot add chapter photos');

select tests.login('a_cohost2');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, 'x', auth.uid())$q$, tests.w('a')),
  '42501', null, 'an admin without the setup control cannot add chapters');
select ok(tests.write_blocked(format($q$update public.story_chapters set hidden = false where wedding_id = %L$q$, tests.w('a'))),
  'nor publish drafts');

-- Admins with "setup" build the story --------------------------------------------
select tests.login('a_cohost');
select lives_ok(format($q$insert into public.story_chapters (wedding_id, id, sort, title, when_label, place, body, icon, created_by)
  values (%L, %L, 3, 'First date', 'March 2019', 'Hauz Khas', 'Coffee that went cold.', 'coffee', auth.uid())$q$, tests.w('a'), tests.id('ch', 'a_date')),
  'an admin with setup adds a chapter');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, 'x', auth.uid())$q$, tests.w('b')),
  '42501', null, 'but never to another wedding');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, '   ', auth.uid())$q$, tests.w('a')),
  '23514', null, 'a chapter needs a title');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, icon, created_by) values (%L, 'x', 'skull', auth.uid())$q$, tests.w('a')),
  '23514', null, 'only the drawn chapter icons');
select lives_ok(format($q$update public.story_chapters set hidden = false, sort = 2 where wedding_id = %L and id = %L$q$, tests.w('a'), tests.id('ch', 'a_draft')),
  'publishes the draft and reorders');

-- Video links: one exact shape per service.
select lives_ok(format($q$update public.story_chapters set video_kind = 'youtube', video_ref = 'dQw4w9WgXcQ' where id = %L$q$, tests.id('ch', 'a_date')),
  'a YouTube video');
select lives_ok(format($q$update public.story_chapters set video_kind = 'youtube', video_ref = 'dQw4w9WgXcQ:short' where id = %L$q$, tests.id('ch', 'a_date')),
  'a YouTube short');
select lives_ok(format($q$update public.story_chapters set video_kind = 'vimeo', video_ref = '76979871:a1b2c3d4e5' where id = %L$q$, tests.id('ch', 'a_date')),
  'an unlisted Vimeo video');
select lives_ok(format($q$update public.story_chapters set video_kind = 'instagram', video_ref = 'reel/C1a2B3c4D5e' where id = %L$q$, tests.id('ch', 'a_date')),
  'an Instagram reel');
select lives_ok(format($q$update public.story_chapters set video_kind = 'drive', video_ref = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345' where id = %L$q$, tests.id('ch', 'a_date')),
  'a Google Drive file');
select throws_ok(format($q$update public.story_chapters set video_kind = 'youtube', video_ref = 'javascript:alert(1)' where id = %L$q$, tests.id('ch', 'a_date')),
  '23514', null, 'a malformed video reference is refused');
select throws_ok(format($q$update public.story_chapters set video_kind = 'drive', video_ref = 'https://evil.example/x' where id = %L$q$, tests.id('ch', 'a_date')),
  '23514', null, 'a raw address is never stored as a video');
select throws_ok(format($q$update public.story_chapters set video_kind = 'youtube', video_ref = null where id = %L$q$, tests.id('ch', 'a_date')),
  '23514', null, 'a video kind needs its reference');
select throws_ok(format($q$update public.story_chapters set video_kind = 'youtube', video_ref = 'dQw4w9WgXcQ' where id = %L$q$, tests.id('ch', 'a_met')),
  '22023', 'chapter_has_photos', 'a chapter with photos cannot also take a video');
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('sp', 'v'), tests.id('ch', 'a_date'), 'w/' || tests.w('a') || '/c/' || tests.id('sp', 'v') || '.jpg'),
  '22023', 'chapter_has_video', 'a chapter with a video cannot also take photos');

-- Photos.
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('sp', 'x'), tests.id('ch', 'a_met'), 'w/' || tests.w('b') || '/c/' || tests.id('sp', 'x') || '.jpg'),
  '23514', null, 'a chapter photo is always stored under its own wedding');
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('sp', 'y'), tests.id('ch', 'b_met'), 'w/' || tests.w('a') || '/c/' || tests.id('sp', 'y') || '.jpg'),
  '23503', null, 'a photo cannot be put in a chapter of another wedding');
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, status, created_by) values (%L, %L, %L, %L, 'live', auth.uid())$q$,
  tests.w('a'), tests.id('sp', 'z'), tests.id('ch', 'a_met'), 'w/' || tests.w('a') || '/c/' || tests.id('sp', 'z') || '.jpg'),
  '42501', null, 'a photo starts pending (live only after the file is checked)');
select lives_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by)
  select %L, i, %L, 'w/' || %L || '/c/' || i || '.jpg', auth.uid() from (select gen_random_uuid() as i from generate_series(1, 6)) s$q$,
  tests.w('a'), tests.id('ch', 'a_met'), tests.w('a')),
  'admins add photos to a chapter (up to 8)');
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('sp', 'n9'), tests.id('ch', 'a_met'), 'w/' || tests.w('a') || '/c/' || tests.id('sp', 'n9') || '.jpg'),
  '53400', 'chapter_photo_limit', 'but not a 9th');
select lives_ok(format($q$update public.story_photos set status = 'live' where wedding_id = %L$q$, tests.w('a')), 'admins publish photos');

select tests.login('a_guest');
select is((select count(*)::int from public.story_chapters), 3, 'guests now see the three published chapters');
select is((select count(*)::int from public.story_photos), 9, 'and their photos');
select is((select video_kind from public.story_chapters where id = tests.id('ch', 'a_date')), 'drive', 'with the video link');

-- Deleting a chapter takes its photos with it.
select tests.login('a_owner');
select lives_ok(format($q$delete from public.story_chapters where id = %L$q$, tests.id('ch', 'a_met')), 'the owner deletes a chapter');
select is((select count(*)::int from public.story_photos where chapter_id = tests.id('ch', 'a_met')), 0, 'its photos go too');

-- At most 20 chapters.
select lives_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) select %L, 'Chapter ' || n, auth.uid() from generate_series(1, 18) n$q$, tests.w('a')),
  'a story holds up to 20 chapters');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, 'One more', auth.uid())$q$, tests.w('a')),
  '53400', 'limit_reached', 'but not 21');

-- Section switched off: guests lose it, admins keep editing -----------------------
reset role;
insert into public.wedding_features (wedding_id, feature_id, enabled) values (tests.w('b'), 'couple_story', false);
select tests.login('b_guest');
select is((select count(*)::int from public.story_chapters), 0, 'guests do not see the story while the section is off');
select is((select count(*)::int from public.story_photos), 0, 'nor its photos');
select tests.login('b_owner');
select lives_ok(format($q$update public.story_chapters set title = 'How we met, again' where id = %L$q$, tests.id('ch', 'b_met')),
  'admins keep preparing it');

-- Rasm: locked ------------------------------------------------------------------------
reset role;
delete from public.wedding_features where wedding_id = tests.w('b') and feature_id = 'couple_story';
update public.weddings set pack_id = 'shagun' where id = tests.w('b');
select tests.login('b_guest');
select is((select count(*)::int from public.story_chapters), 0, 'Rasm guests do not get the story');
select is((select count(*)::int from public.story_photos), 0, 'nor its photos');
select tests.login('b_owner');
select throws_ok(format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, 'x', auth.uid())$q$, tests.w('b')),
  '42501', null, 'Rasm cannot add chapters');
select ok(tests.write_blocked(format($q$update public.story_chapters set title = 'x' where wedding_id = %L$q$, tests.w('b'))),
  'nor edit them');
select ok(tests.write_blocked(format($q$delete from public.story_chapters where wedding_id = %L$q$, tests.w('b'))),
  'nor delete them');
select throws_ok(format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$,
  tests.w('b'), tests.id('sp', 'r'), tests.id('ch', 'b_met'), 'w/' || tests.w('b') || '/c/' || tests.id('sp', 'r') || '.jpg'),
  '42501', null, 'nor add photos');

-- No session at all.
select tests.login_anon();
select throws_ok('select count(*) from public.story_chapters', '42501', null, 'anon cannot read chapters');
select throws_ok('select count(*) from public.story_photos', '42501', null, 'anon cannot read chapter photos');

select * from finish();
rollback;
