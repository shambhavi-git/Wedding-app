-- Photos: who can upload where, who sees what, moderation, reports.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

create function tests.upload_sql(w text, fn text, m text, uploader uuid default null, status text default 'pending', key_override text default null)
returns text language sql stable as $$
  select format(
    $q$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes, status)
       values (%L, %L, %L, %s, 'ignored', %L, 'image/jpeg', 250000, %L)$q$,
    tests.w(w), tests.m(w, m), tests.f(w, fn),
    coalesce(quote_literal(uploader), 'auth.uid()'),
    coalesce(key_override, tests.r2_key(w, m)), status)
$$;

-- Uploading ----------------------------------------------------------------------
select tests.login('a_guest');
select lives_ok(tests.upload_sql('a', 'sangeet', 'up1'), 'a guest uploads a photo to a function they can see');
select is((select uploader_name from public.media where id = tests.m('a', 'up1')), 'Guest a',
  'uploader name comes from the membership, not from the client');
select is((select status from public.media where id = tests.m('a', 'up1')), 'pending', 'it starts as pending');
select throws_ok(tests.upload_sql('a', 'sangeet', 'up2', null, 'live'), '42501', null,
  'a guest cannot publish a photo directly as live');
select throws_ok(tests.upload_sql('a', 'haldi', 'up3'), '42501', null,
  'a guest cannot upload to a function they cannot see (link-only haldi)');
select throws_ok(tests.upload_sql('a', 'mehendi', 'up4'), '42501', null,
  'a guest cannot upload to a group-only function they are not in');
select throws_ok(tests.upload_sql('a', 'sangeet', 'up5', tests.u('a_guest_grp')), '42501', null,
  'a guest cannot upload in someone else''s name');
select throws_ok(tests.upload_sql('a', 'sangeet', 'up6', null, 'pending', 'w/elsewhere/orig.jpg'), '23514', null,
  'a photo cannot point at an arbitrary storage key');
select throws_ok(
  format($q$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes)
     values (%L, %L, %L, auth.uid(), '', %L, 'application/pdf', 100)$q$,
     tests.w('a'), tests.m('a', 'up7'), tests.f('a', 'sangeet'), tests.r2_key('a', 'up7')),
  '23514', null, 'only image types are accepted');
select throws_ok(
  format($q$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes)
     values (%L, %L, %L, auth.uid(), '', %L, 'image/jpeg', 30000000)$q$,
     tests.w('a'), tests.m('a', 'up8'), tests.f('a', 'sangeet'), tests.r2_key('a', 'up8')),
  '23514', null, 'files over 25 MB are refused');
select throws_ok(format('update public.media set status = %L where id = %L', 'live', tests.m('a', 'up1')),
  '42501', null, 'a guest cannot change a photo''s status');

select tests.login('a_fnguest');
select lives_ok(tests.upload_sql('a', 'haldi', 'up9'), 'the haldi-link guest uploads to the haldi');
select throws_ok(tests.upload_sql('a', 'sangeet', 'up10'), '42501', null,
  'but not to the sangeet, which they cannot see');

select tests.login('a_photog');
select lives_ok(tests.upload_sql('a', 'haldi', 'up11'), 'the photographer uploads to any function');

-- Pending photos stay private to the uploader and hosts.
select tests.login('a_guest_grp');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 0,
  'other guests do not see a pending photo');
select tests.login('a_owner');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 1, 'hosts see pending photos');

-- The server's verify step publishes it (service role bypasses RLS).
reset role;
set local role service_role;
update public.media set status = 'live' where id = tests.m('a', 'up1');
reset role;
select tests.login('a_guest_grp');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 1,
  'once verified as live, other guests of the function see it');
select tests.login('a_fnguest');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 0,
  'guests who cannot see the function never see its photos');

-- Hide / unhide ------------------------------------------------------------------
select tests.login('a_guest');
select throws_ok(format('select public.set_media_hidden(%L, %L, true)', tests.w('a'), tests.m('a', 'up1')),
  '42501', 'not_host', 'a guest cannot hide photos');
select tests.login('b_owner');
select throws_ok(format('select public.set_media_hidden(%L, %L, true)', tests.w('a'), tests.m('a', 'up1')),
  '42501', 'not_host', 'another wedding''s host cannot hide this wedding''s photos');
select tests.login('a_cohost');
select lives_ok(format('select public.set_media_hidden(%L, %L, true)', tests.w('a'), tests.m('a', 'up1')),
  'a co-host hides a photo');
select tests.login('a_guest_grp');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 0, 'hidden photos vanish for guests at once');
select tests.login('a_guest');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 1, 'the uploader still sees their own photo');
select tests.login('a_owner');
select lives_ok(format('select public.set_media_hidden(%L, %L, false)', tests.w('a'), tests.m('a', 'up1')), 'the owner unhides it');
select tests.login('a_guest_grp');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 1, 'unhidden photos come back');

-- Delete -------------------------------------------------------------------------
-- What's clicked, clicked: nobody deletes photos in the app.
select tests.login('a_guest');
select throws_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'up1')),
  '42501', null, 'a guest cannot delete even their own photo');
select tests.login('a_cohost');
select throws_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'up1')),
  '42501', null, 'a co-owner cannot delete photos');
select tests.login('a_owner');
select throws_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'up1')),
  '42501', null, 'the owner cannot delete photos either');
select tests.login('a_guest_grp');
select throws_ok(format('select public.request_media_removal(%L, %L)', tests.w('a'), tests.m('a', 'up1')),
  '42501', 'not_host', 'a guest cannot ask for removal (they report instead)');
select tests.login('a_cohost');
select lives_ok(format('select public.request_media_removal(%L, %L, %L)', tests.w('a'), tests.m('a', 'up1'), 'sensitive'),
  'an admin asks the platform to remove a photo');
select tests.login('a_guest_grp');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 0, 'the photo is hidden from guests at once');
select tests.login('a_owner');
select is((select count(*)::int from public.removal_requests where media_id = tests.m('a', 'up1')), 1, 'admins see the open request');
select tests.login('b_owner');
select is((select count(*)::int from public.removal_requests where wedding_id = tests.w('a')), 0, 'other weddings never see it');
reset role;
set local role service_role;
select lives_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'up1')), 'the platform (service role) can remove it');
reset role;

-- Reports -------------------------------------------------------------------------
select tests.login('a_guest');
select lives_ok(format($q$insert into public.media_reports (wedding_id, media_id, reporter_id, reason) values (%L, %L, auth.uid(), 'not appropriate')$q$,
  tests.w('a'), tests.m('a', 'live')), 'a guest reports a photo they can see');
select throws_ok(format($q$insert into public.media_reports (wedding_id, media_id, reporter_id) values (%L, %L, auth.uid())$q$,
  tests.w('a'), tests.m('a', 'haldi_live')), '42501', null, 'a guest cannot report a photo they cannot see');
select throws_ok(format($q$insert into public.media_reports (wedding_id, media_id, reporter_id) values (%L, %L, %L)$q$,
  tests.w('a'), tests.m('a', 'live'), tests.u('a_guest_grp')), '42501', null, 'a guest cannot report in someone else''s name');
select throws_ok(format('select public.resolve_media_report(%L, %L)', tests.w('a'),
  (select id from public.media_reports where reporter_id = tests.u('a_guest'))),
  '42501', 'not_host', 'a guest cannot resolve reports');
select tests.login('a_owner');
select is((select count(*)::int from public.media_reports where resolved_at is null), 2, 'hosts see every open report');
select lives_ok(format('select public.resolve_media_report(%L, %L)', tests.w('a'),
  (select id from public.media_reports where reporter_id = tests.u('a_guest'))), 'a host resolves a report');

-- Archived weddings take no new photos -----------------------------------------------
reset role;
update public.weddings set status = 'archived' where id = tests.w('a');
select tests.login('a_guest');
select throws_ok(tests.upload_sql('a', 'sangeet', 'up12'), '42501', null, 'no uploads once the wedding is archived');
select is(tests.count_visible('media', 'a'), 2::bigint, 'guests can still view the gallery of an archived wedding (live photo + own pending)');

reset role;
update public.weddings set status = 'active' where id = tests.w('a');

-- Automatic sorting by itinerary time -------------------------------------------------
-- Sangeet ran 10h..6h ago, the family-only mehendi 7h..3h ago (one hour overlap).
update public.functions set starts_at = now() - interval '10 hours', ends_at = now() - interval '6 hours'
where id = tests.f('a', 'sangeet');
update public.functions set starts_at = now() - interval '7 hours', ends_at = now() - interval '3 hours'
where id = tests.f('a', 'mehendi');

create function tests.auto_upload(m text, taken interval, ctype text default 'image/jpeg')
returns uuid language plpgsql as $$
declare fid uuid;
begin
  insert into public.media (wedding_id, id, uploader_id, uploader_name, content_type, bytes, taken_at)
  values (tests.w('a'), tests.m('a', m), auth.uid(), '', ctype, 1000,
          case when taken is null then null else now() - taken end)
  returning function_id into fid;
  return fid;
end;
$$;

select tests.login('a_guest');
select is(tests.auto_upload('t1', interval '9 hours'), tests.f('a', 'sangeet'),
  'a photo taken during the sangeet is filed under the sangeet automatically');
select is((select r2_key from public.media where id = tests.m('a', 't1')),
  'w/' || tests.w('a') || '/m/' || tests.m('a', 't1') || '/orig.jpg', 'its storage key is generated');
select is(tests.auto_upload('t2', interval '6 hours 30 minutes'), tests.f('a', 'sangeet'),
  'during the overlap, a guest who cannot see the mehendi gets the sangeet');
select is(tests.auto_upload('t3', interval '1 hour'), tests.f('a', 'sangeet'),
  'a late-night photo (5h after the sangeet ended) still goes to the nearest function the guest can see');
select throws_ok($$select tests.auto_upload('t4', interval '20 days')$$, '22023', 'pick_function',
  'when nothing was on, the app asks the guest to pick a function');
select is(tests.auto_upload('t5', interval '-2 hours'), tests.f('a', 'sangeet'),
  'a camera clock in the future is ignored and upload time is used instead');
select is((select taken_at from public.media where id = tests.m('a', 't5')), null, 'and the impossible time is not stored');
select is(tests.auto_upload('t6', interval '9 hours', 'image/heic'), tests.f('a', 'sangeet'), 'iPhone HEIC photos work too');
select ok((select r2_key like '%/orig.heic' from public.media where id = tests.m('a', 't6')), 'with the right file extension');
select is(public.suggest_function(tests.w('a'), now() - interval '8 hours'), tests.f('a', 'sangeet'),
  'the camera screen can ask which function is on ("Saving to Sangeet")');

select tests.login('a_guest_grp');
select is(tests.auto_upload('t7', interval '6 hours 30 minutes'), tests.f('a', 'mehendi'),
  'during the overlap, a family guest gets the function that started last (mehendi)');
select is(tests.auto_upload('t8', interval '2 hours 30 minutes'), tests.f('a', 'mehendi'),
  'a photo 30 minutes after the mehendi ended still belongs to the mehendi');
select is(tests.auto_upload('t9', interval '1 hour'), tests.f('a', 'mehendi'),
  'later that night, the nearest function they could see is chosen');
select lives_ok(format($q$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, content_type, bytes, taken_at)
  values (%L, %L, %L, auth.uid(), '', 'image/jpeg', 1000, now() - interval '9 hours')$q$,
  tests.w('a'), tests.m('a', 't10'), tests.f('a', 'mehendi')), 'a guest can still choose the function themselves');
select is((select function_id from public.media where id = tests.m('a', 't10')), tests.f('a', 'mehendi'), 'and their choice is kept');

select tests.login('outsider');
select is(public.suggest_function(tests.w('a'), now() - interval '8 hours'), null, 'outsiders learn nothing about the schedule');

-- Moving a misfiled photo
select tests.login('a_guest');
select throws_ok(format('select public.move_media(%L, %L, %L)', tests.w('a'), tests.m('a', 't1'), tests.f('a', 'haldi')),
  '42501', 'not_host', 'a guest cannot move photos');
select tests.login('a_cohost2');
select throws_ok(format('select public.move_media(%L, %L, %L)', tests.w('a'), tests.m('a', 't1'), tests.f('a', 'haldi')),
  '42501', 'not_host', 'an admin without the photos permission cannot move photos');
select tests.login('a_cohost');
select lives_ok(format('select public.move_media(%L, %L, %L)', tests.w('a'), tests.m('a', 't1'), tests.f('a', 'haldi')),
  'an admin moves a misfiled photo to the haldi');
select throws_ok(format('select public.move_media(%L, %L, %L)', tests.w('a'), tests.m('a', 't1'), tests.f('b', 'haldi')),
  '23503', null, 'a photo cannot be moved into another wedding''s function');
reset role;
select is((select function_id from public.media where id = tests.m('a', 't1')), tests.f('a', 'haldi'), 'the photo is now in the haldi');

-- Photo allowance (packs v2): every upload counts, deleted ones included
reset role;
update public.weddings set status = 'active', photo_cap = (select count(*)::int from public.media where wedding_id = tests.w('a') and status <> 'rejected') + 1
where id = tests.w('a');
select tests.login('a_guest');
select lives_ok(tests.upload_sql('a', 'sangeet', 'cap1'), 'the last photo within the allowance uploads');
select throws_ok(tests.upload_sql('a', 'sangeet', 'cap2'), '53400', 'photo_limit_reached', 'one more is refused once the allowance is used');
reset role;
set local role service_role;
select lives_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'cap1')), 'a photo is removed (by the platform)');
reset role;
select tests.login('a_guest');
select throws_ok(tests.upload_sql('a', 'sangeet', 'cap2b'), '53400', 'photo_limit_reached', 'deleting does not free space - more space must be bought');
select tests.login('a_owner');
select throws_ok(format('update public.weddings set photo_cap = null where id = %L', tests.w('a')), '42501', null,
  'an owner cannot lift the photo allowance from the app');
reset role;
set local role service_role;
update public.weddings set photo_cap = null where id = tests.w('a');
reset role;
select tests.login('a_guest');
select lives_ok(tests.upload_sql('a', 'sangeet', 'cap3'), 'with unlimited photos (Shahi) uploads always go through');

select * from finish();
rollback;
