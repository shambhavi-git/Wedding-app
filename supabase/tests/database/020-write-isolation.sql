-- Write matrix: insert / update / delete on every table.
--   1. Every role of wedding A (hosts included) is refused on every table of wedding B.
--   2. Every non-host of wedding A is refused on every setup/admin table of wedding A.
--      (Guest photo uploads and reports are allowed and covered in 040-media.sql.)
--   3. No session (anon) is refused everywhere.
-- "Refused" = an error (no privilege / RLS / constraint) or zero rows changed.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

-- One insert, one no-op update and one delete per table, aimed at wedding w.
create function tests.write_statements(w text)
returns table (tbl text, op text, stmt text) language sql stable as $$
  select t.tbl, t.op, t.stmt from (values
    ('weddings', 'insert', format($q$insert into public.weddings (title) values ('x')$q$)),
    ('weddings', 'update', format($q$update public.weddings set title = title where id = %L$q$, tests.w(w))),
    ('weddings', 'delete', format($q$delete from public.weddings where id = %L$q$, tests.w(w))),

    ('venues', 'insert', format($q$insert into public.venues (wedding_id, name) values (%L, 'x')$q$, tests.w(w))),
    ('venues', 'update', format($q$update public.venues set name = name where wedding_id = %L$q$, tests.w(w))),
    ('venues', 'delete', format($q$delete from public.venues where wedding_id = %L$q$, tests.w(w))),

    ('functions', 'insert', format($q$insert into public.functions (wedding_id, name) values (%L, 'x')$q$, tests.w(w))),
    ('functions', 'update', format($q$update public.functions set name = name where wedding_id = %L$q$, tests.w(w))),
    ('functions', 'delete', format($q$delete from public.functions where wedding_id = %L$q$, tests.w(w))),

    ('menus', 'insert', format($q$insert into public.menus (wedding_id, function_id, meal) values (%L, %L, 'x')$q$, tests.w(w), tests.f(w, 'sangeet'))),
    ('menus', 'update', format($q$update public.menus set meal = meal where wedding_id = %L$q$, tests.w(w))),
    ('menus', 'delete', format($q$delete from public.menus where wedding_id = %L$q$, tests.w(w))),

    ('guest_groups', 'insert', format($q$insert into public.guest_groups (wedding_id, name) values (%L, 'new')$q$, tests.w(w))),
    ('guest_groups', 'update', format($q$update public.guest_groups set name = name where wedding_id = %L$q$, tests.w(w))),
    ('guest_groups', 'delete', format($q$delete from public.guest_groups where wedding_id = %L$q$, tests.w(w))),

    ('function_groups', 'insert', format($q$insert into public.function_groups (wedding_id, function_id, group_id) values (%L, %L, %L)$q$, tests.w(w), tests.f(w, 'haldi'), tests.g(w, 'family'))),
    ('function_groups', 'update', format($q$update public.function_groups set group_id = group_id where wedding_id = %L$q$, tests.w(w))),
    ('function_groups', 'delete', format($q$delete from public.function_groups where wedding_id = %L$q$, tests.w(w))),

    ('join_links', 'insert', format($q$insert into public.join_links (wedding_id, token) values (%L, %L)$q$, tests.w(w), repeat('q', 40))),
    ('join_links', 'update', format($q$update public.join_links set revoked_at = null where wedding_id = %L$q$, tests.w(w))),
    ('join_links', 'delete', format($q$delete from public.join_links where wedding_id = %L$q$, tests.w(w))),

    ('memberships', 'insert', format($q$insert into public.memberships (wedding_id, user_id, role, display_name) values (%L, auth.uid(), 'owner', 'x')$q$, tests.w(w))),
    ('memberships', 'update', format($q$update public.memberships set role = 'owner', status = 'active' where wedding_id = %L$q$, tests.w(w))),
    ('memberships', 'delete', format($q$delete from public.memberships where wedding_id = %L$q$, tests.w(w))),

    ('membership_groups', 'insert', format($q$insert into public.membership_groups (wedding_id, user_id, group_id) values (%L, %L, %L)$q$, tests.w(w), tests.u(w || '_guest'), tests.g(w, 'family'))),
    ('membership_groups', 'update', format($q$update public.membership_groups set group_id = group_id where wedding_id = %L$q$, tests.w(w))),
    ('membership_groups', 'delete', format($q$delete from public.membership_groups where wedding_id = %L$q$, tests.w(w))),

    ('function_access', 'insert', format($q$insert into public.function_access (wedding_id, function_id, user_id) values (%L, %L, %L)$q$, tests.w(w), tests.f(w, 'haldi'), tests.u(w || '_guest'))),
    ('function_access', 'update', format($q$update public.function_access set granted_at = now() where wedding_id = %L$q$, tests.w(w))),
    ('function_access', 'delete', format($q$delete from public.function_access where wedding_id = %L$q$, tests.w(w))),

    ('media', 'insert', format($q$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes) values (%L, %L, %L, auth.uid(), '', %L, 'image/jpeg', 10)$q$,
        tests.w(w), tests.m(w, 'new'), tests.f(w, 'sangeet'), tests.r2_key(w, 'new'))),
    ('media', 'update', format($q$update public.media set status = 'live', hidden_at = null where wedding_id = %L$q$, tests.w(w))),
    ('media', 'delete', format($q$delete from public.media where wedding_id = %L$q$, tests.w(w))),

    ('media_reports', 'insert', format($q$insert into public.media_reports (wedding_id, media_id, reporter_id) values (%L, %L, auth.uid())$q$, tests.w(w), tests.m(w, 'mehendi_live'))),
    ('media_reports', 'update', format($q$update public.media_reports set resolved_at = now() where wedding_id = %L$q$, tests.w(w))),
    ('media_reports', 'delete', format($q$delete from public.media_reports where wedding_id = %L$q$, tests.w(w))),

    ('orders', 'insert', format($q$insert into public.orders (wedding_id, pack_id, amount_paise, status) values (%L, 'shahi', 100, 'paid')$q$, tests.w(w))),
    ('orders', 'update', format($q$update public.orders set status = 'paid' where wedding_id = %L$q$, tests.w(w))),
    ('orders', 'delete', format($q$delete from public.orders where wedding_id = %L$q$, tests.w(w))),

    ('payment_events', 'insert', $q$insert into public.payment_events (razorpay_event_id, event_type, payload) values ('evt_x', 'payment.captured', '{}')$q$),
    ('payment_events', 'update', $q$update public.payment_events set processed_at = now()$q$),
    ('payment_events', 'delete', $q$delete from public.payment_events$q$),

    ('audit_log', 'insert', format($q$insert into public.audit_log (wedding_id, action) values (%L, 'forged')$q$, tests.w(w))),
    ('audit_log', 'update', format($q$update public.audit_log set action = 'forged' where wedding_id = %L$q$, tests.w(w))),
    ('audit_log', 'delete', format($q$delete from public.audit_log where wedding_id = %L$q$, tests.w(w))),

    ('parse_jobs', 'insert', format($q$insert into public.parse_jobs (wedding_id, file_key, created_by) values (%L, %L, auth.uid())$q$, tests.w(w), 'w/' || tests.w(w) || '/invites/new.pdf')),
    ('parse_jobs', 'update', format($q$update public.parse_jobs set status = 'done', confirmed_at = now() where wedding_id = %L$q$, tests.w(w))),
    ('parse_jobs', 'delete', format($q$delete from public.parse_jobs where wedding_id = %L$q$, tests.w(w))),

    ('wedding_features', 'insert', format($q$insert into public.wedding_features (wedding_id, feature_id, enabled) values (%L, 'menus', false)$q$, tests.w(w))),
    ('wedding_features', 'update', format($q$update public.wedding_features set enabled = false where wedding_id = %L$q$, tests.w(w))),
    ('wedding_features', 'delete', format($q$delete from public.wedding_features where wedding_id = %L$q$, tests.w(w))),

    ('shagun_settings', 'insert', format($q$insert into public.shagun_settings (wedding_id, upi_id, payee_name) values (%L, 'thief@okaxis', 'Thief')$q$, tests.w(w))),
    ('shagun_settings', 'update', format($q$update public.shagun_settings set upi_id = 'thief@okaxis' where wedding_id = %L$q$, tests.w(w))),
    ('shagun_settings', 'delete', format($q$delete from public.shagun_settings where wedding_id = %L$q$, tests.w(w))),

    ('shagun_goals', 'insert', format($q$insert into public.shagun_goals (wedding_id, title) values (%L, 'x')$q$, tests.w(w))),
    ('shagun_goals', 'update', format($q$update public.shagun_goals set title = title where wedding_id = %L$q$, tests.w(w))),
    ('shagun_goals', 'delete', format($q$delete from public.shagun_goals where wedding_id = %L$q$, tests.w(w))),

    ('shagun_notes', 'insert', format($q$insert into public.shagun_notes (wedding_id, giver_id, giver_name, message) values (%L, auth.uid(), '', 'x')$q$, tests.w(w))),
    ('shagun_notes', 'update', format($q$update public.shagun_notes set amount_paise = 1 where wedding_id = %L$q$, tests.w(w))),
    ('shagun_notes', 'delete', format($q$delete from public.shagun_notes where wedding_id = %L and giver_id <> auth.uid()$q$, tests.w(w))),

    ('removal_requests', 'insert', format($q$insert into public.removal_requests (wedding_id, media_id) values (%L, %L)$q$, tests.w(w), tests.m(w, 'live'))),
    ('removal_requests', 'update', format($q$update public.removal_requests set resolved_at = now() where wedding_id = %L$q$, tests.w(w))),
    ('removal_requests', 'delete', format($q$delete from public.removal_requests where wedding_id = %L$q$, tests.w(w))),

    ('chat_rooms', 'insert', format($q$insert into public.chat_rooms (wedding_id, kind, name) values (%L, 'group', 'x')$q$, tests.w(w))),
    ('chat_rooms', 'update', format($q$update public.chat_rooms set posting = 'everyone' where wedding_id = %L$q$, tests.w(w))),
    ('chat_rooms', 'delete', format($q$delete from public.chat_rooms where wedding_id = %L$q$, tests.w(w))),

    ('chat_members', 'insert', format($q$insert into public.chat_members (wedding_id, room_id, user_id) values (%L, %L, auth.uid())$q$, tests.w(w), tests.id('room', w || '_cousins'))),
    ('chat_members', 'update', format($q$update public.chat_members set added_at = now() where wedding_id = %L$q$, tests.w(w))),
    ('chat_members', 'delete', format($q$delete from public.chat_members where wedding_id = %L$q$, tests.w(w))),

    ('chat_messages', 'insert', format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) select %L, id, auth.uid(), '', 'x' from public.chat_rooms where wedding_id = %L$q$, tests.w(w), tests.w(w))),
    ('chat_messages', 'update', format($q$update public.chat_messages set body = 'forged' where wedding_id = %L$q$, tests.w(w))),
    ('chat_messages', 'delete', format($q$delete from public.chat_messages where wedding_id = %L$q$, tests.w(w))),

    ('blessings', 'insert', format($q$insert into public.blessings (wedding_id, sender_id, sender_name, body) values (%L, auth.uid(), '', 'x')$q$, tests.w(w))),
    ('blessings', 'update', format($q$update public.blessings set read_at = now(), body = 'forged' where wedding_id = %L$q$, tests.w(w))),
    ('blessings', 'delete', format($q$delete from public.blessings where wedding_id = %L$q$, tests.w(w))),

    ('couple_photos', 'insert', format($q$insert into public.couple_photos (wedding_id, id, storage_key, created_by) values (%L, %L, %L, auth.uid())$q$, tests.w(w), tests.id('cp', w || '_new'), 'w/' || tests.w(w) || '/c/' || tests.id('cp', w || '_new') || '.jpg')),
    ('couple_photos', 'update', format($q$update public.couple_photos set status = 'live', sort = 5 where wedding_id = %L$q$, tests.w(w))),
    ('couple_photos', 'delete', format($q$delete from public.couple_photos where wedding_id = %L$q$, tests.w(w))),

    ('story_chapters', 'insert', format($q$insert into public.story_chapters (wedding_id, title, created_by) values (%L, 'x', auth.uid())$q$, tests.w(w))),
    ('story_chapters', 'update', format($q$update public.story_chapters set hidden = false, title = 'forged' where wedding_id = %L$q$, tests.w(w))),
    ('story_chapters', 'delete', format($q$delete from public.story_chapters where wedding_id = %L$q$, tests.w(w))),

    ('story_photos', 'insert', format($q$insert into public.story_photos (wedding_id, id, chapter_id, storage_key, created_by) values (%L, %L, %L, %L, auth.uid())$q$, tests.w(w), tests.id('sp', w || '_new'), tests.id('ch', w || '_met'), 'w/' || tests.w(w) || '/c/' || tests.id('sp', w || '_new') || '.jpg')),
    ('story_photos', 'update', format($q$update public.story_photos set status = 'live', sort = 5 where wedding_id = %L$q$, tests.w(w))),
    ('story_photos', 'delete', format($q$delete from public.story_photos where wedding_id = %L$q$, tests.w(w))),
    ('game_questions', 'insert', format($q$insert into public.game_questions (wedding_id, kind, prompt, created_by) values (%L, 'couple', 'x', auth.uid())$q$, tests.w(w))),
    ('game_questions', 'update', format($q$update public.game_questions set prompt = prompt, correct = 0 where wedding_id = %L$q$, tests.w(w))),
    ('game_questions', 'delete', format($q$delete from public.game_questions where wedding_id = %L$q$, tests.w(w))),

    ('game_answers', 'insert', format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 1)$q$, tests.w(w), tests.id('gq', w || '_trivia'))),
    ('game_answers', 'update', format($q$update public.game_answers set choice = 1 where wedding_id = %L$q$, tests.w(w))),
    ('game_answers', 'delete', format($q$delete from public.game_answers where wedding_id = %L$q$, tests.w(w))),

    ('game_settings', 'insert', format($q$insert into public.game_settings (wedding_id, revealed_at) values (%L, now())$q$, tests.w(w))),
    ('game_settings', 'update', format($q$update public.game_settings set revealed_at = now() where wedding_id = %L$q$, tests.w(w))),
    ('game_settings', 'delete', format($q$delete from public.game_settings where wedding_id = %L$q$, tests.w(w))),

    ('features', 'insert', $q$insert into public.features (id, kind, name, description, sort) values ('free', 'section', 'x', 'x', 1)$q$),
    ('features', 'update', $q$update public.features set name = name$q$),
    ('features', 'delete', $q$delete from public.features$q$),

    ('pack_features', 'insert', $q$insert into public.pack_features (pack_id, feature_id) values ('shagun', 'photographer')$q$),
    ('pack_features', 'update', $q$update public.pack_features set pack_id = 'shagun'$q$),
    ('pack_features', 'delete', $q$delete from public.pack_features$q$)
  ) as t(tbl, op, stmt)
$$;

create function tests.write_matrix()
returns setof text language plpgsql as $$
declare
  r     record;
  s     record;
  role  text;
  w     text;
  other text;
begin
  -- Sanity: the statement list covers every table.
  return next set_eq(
    'select distinct tbl from tests.write_statements(''a'')',
    'select unnest(tests.wedding_tables()) union values (''payment_events''), (''features''), (''pack_features'')',
    'write matrix covers every table');

  -- 1. Any role of one wedding against the other wedding.
  foreach role in array array['owner', 'cohost', 'cohost2', 'photog', 'guest_grp', 'guest', 'fnguest', 'removed'] loop
    foreach w in array array['a', 'b'] loop
      other := case w when 'a' then 'b' else 'a' end;
      perform tests.login(w || '_' || role);
      for s in select * from tests.write_statements(other) loop
        return next ok(tests.write_blocked(s.stmt),
          format('%s_%s cannot %s %s of wedding %s', w, role, s.op, s.tbl, other));
      end loop;
    end loop;
  end loop;

  -- 2. Non-hosts, and an admin with no permissions, against their own wedding
  --    (uploads, reports and shagun notes are tested separately).
  foreach role in array array['cohost2', 'photog', 'guest_grp', 'guest', 'fnguest', 'removed'] loop
    perform tests.login('a_' || role);
    for s in
      select * from tests.write_statements('a')
      where not (op = 'insert' and tbl in ('media', 'media_reports', 'shagun_notes', 'blessings'))
    loop
      return next ok(tests.write_blocked(s.stmt),
        format('a_%s cannot %s %s of own wedding', role, s.op, s.tbl));
    end loop;
  end loop;

  -- Removed guests and outsiders cannot upload or report either.
  foreach role in array array['a_removed', 'outsider', 'oldlink'] loop
    perform tests.login(role);
    for s in select * from tests.write_statements('a') where op = 'insert' and tbl in ('media', 'media_reports', 'shagun_notes', 'blessings', 'chat_messages') loop
      return next ok(tests.write_blocked(s.stmt), format('%s cannot %s %s of wedding a', role, s.op, s.tbl));
    end loop;
  end loop;

  -- Outsiders against everything.
  foreach role in array array['outsider', 'oldlink'] loop
    perform tests.login(role);
    foreach w in array array['a', 'b'] loop
      for s in select * from tests.write_statements(w) loop
        return next ok(tests.write_blocked(s.stmt), format('%s cannot %s %s of wedding %s', role, s.op, s.tbl, w));
      end loop;
    end loop;
  end loop;

  -- 3. No session.
  perform tests.login_anon();
  for s in select * from tests.write_statements('a') loop
    return next ok(tests.write_blocked(s.stmt), format('anon cannot %s %s', s.op, s.tbl));
  end loop;
end;
$$;

select * from tests.write_matrix();

-- Nothing was actually changed by any refused write.
reset role;
select is((select count(*)::int from public.weddings), 2, 'still exactly two weddings');
select is((select count(*)::int from public.media where status = 'live' and hidden_at is null), 6, 'no photo was published or unhidden');
select is((select count(*)::int from public.memberships where role = 'owner'), 2, 'no one made themselves an owner');
select is((select count(*)::int from public.join_links where revoked_at is null), 4, 'no revoked link was revived');
select is((select count(*)::int from public.audit_log where action = 'forged'), 0, 'audit log was not forged');
select is((select count(*)::int from public.shagun_settings where upi_id = 'thief@okaxis'), 0, 'no UPI ID was swapped');
select is((select count(*)::int from public.pack_features where feature_id = 'photographer'), 1, 'no pack was given extra features');

-- Hosts CAN edit their own wedding's setup (positive control for the matrix).
select tests.login('a_cohost');
select ok(not tests.write_blocked(format($q$update public.functions set dress_code = 'Pastels' where wedding_id = %L and id = %L$q$, tests.w('a'), tests.f('a', 'sangeet'))),
  'a co-host can edit a function of their wedding');
select ok(not tests.write_blocked(format($q$insert into public.venues (wedding_id, name) values (%L, 'Lake pavilion')$q$, tests.w('a'))),
  'a co-host can add a venue');
select ok(not tests.write_blocked(format($q$insert into public.membership_groups (wedding_id, user_id, group_id) values (%L, %L, %L)$q$, tests.w('a'), tests.u('a_guest'), tests.g('a', 'family'))),
  'a co-host can put a guest in a group');
select ok(not tests.write_blocked(format($q$update public.weddings set title = 'Asha weds Vikram', theme = 'mehendi' where id = %L$q$, tests.w('a'))),
  'a co-host can rename the wedding and change its theme');

select * from finish();
rollback;
