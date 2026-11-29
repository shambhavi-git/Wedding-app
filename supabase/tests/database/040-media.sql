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
    coalesce(key_override, tests.r2_key(w, fn, m)), status)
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
     tests.w('a'), tests.m('a', 'up7'), tests.f('a', 'sangeet'), tests.r2_key('a', 'sangeet', 'up7')),
  '23514', null, 'only image types are accepted');
select throws_ok(
  format($q$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes)
     values (%L, %L, %L, auth.uid(), '', %L, 'image/jpeg', 30000000)$q$,
     tests.w('a'), tests.m('a', 'up8'), tests.f('a', 'sangeet'), tests.r2_key('a', 'sangeet', 'up8')),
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
select tests.login('a_guest_grp');
select throws_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'up1')),
  '22023', 'media_not_found', 'a guest cannot delete someone else''s photo');
select tests.login('a_guest');
select lives_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'up1')), 'a guest deletes their own photo');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 0, 'a deleted photo is gone for its uploader');
select tests.login('a_owner');
select is((select count(*)::int from public.media where id = tests.m('a', 'up1')), 0, 'and for hosts');
select lives_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'mehendi_live')), 'a host deletes any photo');
select is((select count(*)::int from public.audit_log where action = 'media.delete'), 1, 'host deletions are audited');
select tests.login('a_removed');
select throws_ok(format('select public.delete_media(%L, %L)', tests.w('a'), tests.m('a', 'live')),
  '42501', 'not_member', 'a removed guest cannot delete anything');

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

select * from finish();
rollback;
