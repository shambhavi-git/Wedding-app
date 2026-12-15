-- Test helpers and fixtures. Runs first (file name order) and is committed, so
-- every later test file can call tests.seed() inside its own transaction, which
-- it then rolls back. Only ever installed in local/CI test databases.

set search_path = public, extensions;
create extension if not exists pgtap with schema extensions;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;

-- Deterministic ids: tests.id('user', 'a_guest') is the same uuid in every file.
create or replace function tests.id(kind text, name text)
returns uuid language sql immutable as $$ select md5(kind || ':' || name)::uuid $$;

create or replace function tests.u(n text) returns uuid language sql immutable as $$ select tests.id('user', n) $$;
create or replace function tests.w(w text) returns uuid language sql immutable as $$ select tests.id('wedding', w) $$;
create or replace function tests.f(w text, n text) returns uuid language sql immutable as $$ select tests.id('function', w || '_' || n) $$;
create or replace function tests.v(w text, n text) returns uuid language sql immutable as $$ select tests.id('venue', w || '_' || n) $$;
create or replace function tests.g(w text, n text) returns uuid language sql immutable as $$ select tests.id('group', w || '_' || n) $$;
create or replace function tests.l(w text, n text) returns uuid language sql immutable as $$ select tests.id('link', w || '_' || n) $$;
create or replace function tests.m(w text, n text) returns uuid language sql immutable as $$ select tests.id('media', w || '_' || n) $$;
create or replace function tests.token(w text, n text) returns text language sql immutable as $$ select 'test-token-' || w || '-' || n || '-' || md5(w || n) $$;

create or replace function tests.r2_key(w text, m text, kind text default 'orig')
returns text language sql immutable as $$
  select 'w/' || tests.w(w) || '/m/' || tests.m(w, m) || '/' || kind || '.jpg'
$$;

create or replace function tests.is_anonymous_user(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select u.is_anonymous from auth.users u where u.id = uid), true)
$$;

-- Act as a signed-in user (role "authenticated", like PostgREST does).
create or replace function tests.login(n text)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', tests.u(n), 'role', 'authenticated', 'is_anonymous', tests.is_anonymous_user(tests.u(n))
  )::text, true);
end;
$$;

-- Act as a visitor with no session at all.
create or replace function tests.login_anon()
returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

-- Rows of wedding w that the current role can see in a table (RLS applies).
create or replace function tests.count_visible(tbl text, w text)
returns bigint language plpgsql as $$
declare
  n bigint;
begin
  execute format('select count(*) from public.%I where %I = $1', tbl,
                 case when tbl = 'weddings' then 'id' else 'wedding_id' end)
    into n using tests.w(w);
  return n;
end;
$$;

-- True if a write is refused: either an error (no privilege, RLS, FK, check)
-- or zero rows changed. False if any row was written.
create or replace function tests.write_blocked(sql text)
returns boolean language plpgsql as $$
declare
  n bigint;
begin
  execute sql;
  get diagnostics n = row_count;
  return n = 0;
exception
  when insufficient_privilege or foreign_key_violation or check_violation
       or not_null_violation or unique_violation then
    return true;
end;
$$;

-- Tables that carry wedding data, in a fixed order used by the matrix tests.
create or replace function tests.wedding_tables()
returns text[] language sql immutable as $$
  select array[
    'weddings', 'venues', 'functions', 'menus', 'guest_groups', 'function_groups',
    'join_links', 'memberships', 'membership_groups', 'function_access', 'media',
    'media_reports', 'orders', 'audit_log', 'parse_jobs', 'wedding_features',
    'shagun_settings', 'shagun_goals', 'shagun_notes', 'removal_requests',
    'chat_rooms', 'chat_members', 'chat_messages', 'blessings', 'couple_photos',
    'story_chapters', 'story_photos',
    'game_questions', 'game_answers', 'game_settings'
  ]
$$;

-- Two mirror-image weddings, "a" and "b" (pack utsav: menus, gallery, shagun live). In each:
--   users     : owner, cohost (all admin permissions), cohost2 (admin with no
--               permissions: reads everything, changes nothing), photog, guest_grp (in group
--               "family"), guest (no group), fnguest (joined only via the haldi
--               link), removed (guest removed by a host)
--   functions : sangeet (visible to all), haldi (link_only, at the garden),
--               mehendi (only group "family")
--   links     : wedding (active), haldi (active), old (revoked wedding link)
--   media     : live, pending, hidden, deleted on sangeet; haldi_live; mehendi_live
-- Plus two users with no membership: outsider, oldlink (holds a revoked token).
create or replace function tests.seed()
returns void language plpgsql as $$
declare
  w   text;
  wid uuid;
begin
  insert into auth.users (id, is_anonymous) values
    (tests.u('outsider'), false),
    (tests.u('oldlink'), true);

  insert into public.payment_events (razorpay_event_id, event_type, payload)
  values ('evt_test_1', 'payment.captured', '{}');

  foreach w in array array['a', 'b'] loop
    wid := tests.w(w);

    insert into auth.users (id, is_anonymous) values
      (tests.u(w || '_owner'), false),
      (tests.u(w || '_cohost'), false),
      (tests.u(w || '_cohost2'), false),
      (tests.u(w || '_photog'), true),
      (tests.u(w || '_guest_grp'), true),
      (tests.u(w || '_guest'), true),
      (tests.u(w || '_fnguest'), true),
      (tests.u(w || '_removed'), true);

    insert into public.weddings (id, title, status, pack_id, guest_cap, created_by)
    values (wid, 'Wedding ' || upper(w), 'active', 'utsav', 400, tests.u(w || '_owner'));

    insert into public.venues (wedding_id, id, name) values
      (wid, tests.v(w, 'palace'), 'Palace'),
      (wid, tests.v(w, 'garden'), 'Garden');

    insert into public.functions (wedding_id, id, name, venue_id, visibility, starts_at, ends_at) values
      (wid, tests.f(w, 'sangeet'), 'Sangeet', tests.v(w, 'palace'), 'all',
        now() + interval '30 days', now() + interval '30 days 5 hours'),
      (wid, tests.f(w, 'haldi'), 'Haldi', tests.v(w, 'garden'), 'link_only',
        now() + interval '31 days', now() + interval '31 days 3 hours'),
      (wid, tests.f(w, 'mehendi'), 'Mehendi', tests.v(w, 'palace'), 'groups',
        now() + interval '29 days', now() + interval '29 days 4 hours');

    insert into public.menus (wedding_id, function_id, meal, items) values
      (wid, tests.f(w, 'sangeet'), 'Dinner', '["Dal makhani"]'),
      (wid, tests.f(w, 'haldi'), 'Breakfast', '["Poha"]'),
      (wid, tests.f(w, 'mehendi'), 'Lunch', '["Chaat"]');

    insert into public.guest_groups (wedding_id, id, name) values (wid, tests.g(w, 'family'), 'Family');
    insert into public.function_groups (wedding_id, function_id, group_id)
    values (wid, tests.f(w, 'mehendi'), tests.g(w, 'family'));

    insert into public.join_links (wedding_id, id, function_id, token, created_by, revoked_at) values
      (wid, tests.l(w, 'wedding'), null, tests.token(w, 'wedding'), tests.u(w || '_owner'), null),
      (wid, tests.l(w, 'haldi'), tests.f(w, 'haldi'), tests.token(w, 'haldi'), tests.u(w || '_owner'), null),
      (wid, tests.l(w, 'old'), null, tests.token(w, 'old'), tests.u(w || '_owner'), now() - interval '1 day');

    insert into public.memberships (wedding_id, user_id, role, display_name, scope, status, joined_via_link_id) values
      (wid, tests.u(w || '_owner'), 'owner', 'Owner ' || w, 'wedding', 'active', null),
      (wid, tests.u(w || '_cohost2'), 'co_host', 'Cohost2 ' || w, 'wedding', 'active', null),
      (wid, tests.u(w || '_photog'), 'photographer', 'Photog ' || w, 'wedding', 'active', tests.l(w, 'wedding')),
      (wid, tests.u(w || '_guest_grp'), 'guest', 'Family guest ' || w, 'wedding', 'active', tests.l(w, 'wedding')),
      (wid, tests.u(w || '_guest'), 'guest', 'Guest ' || w, 'wedding', 'active', tests.l(w, 'wedding')),
      (wid, tests.u(w || '_fnguest'), 'guest', 'Haldi guest ' || w, 'functions', 'active', tests.l(w, 'haldi')),
      (wid, tests.u(w || '_removed'), 'guest', 'Removed ' || w, 'wedding', 'removed', tests.l(w, 'wedding'));

    insert into public.memberships (wedding_id, user_id, role, display_name, admin_permissions)
    values (wid, tests.u(w || '_cohost'), 'co_host', 'Cohost ' || w,
            array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing']);

    insert into public.membership_groups (wedding_id, user_id, group_id)
    values (wid, tests.u(w || '_guest_grp'), tests.g(w, 'family'));

    insert into public.function_access (wedding_id, function_id, user_id, via_link_id)
    values (wid, tests.f(w, 'haldi'), tests.u(w || '_fnguest'), tests.l(w, 'haldi'));

    insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes, status, hidden_at, hidden_by) values
      (wid, tests.m(w, 'live'), tests.f(w, 'sangeet'), tests.u(w || '_guest'), '', tests.r2_key(w, 'live'), 'image/jpeg', 1000, 'live', null, null),
      (wid, tests.m(w, 'pending'), tests.f(w, 'sangeet'), tests.u(w || '_guest'), '', tests.r2_key(w, 'pending'), 'image/jpeg', 1000, 'pending', null, null),
      (wid, tests.m(w, 'hidden'), tests.f(w, 'sangeet'), tests.u(w || '_guest_grp'), '', tests.r2_key(w, 'hidden'), 'image/jpeg', 1000, 'live', now(), tests.u(w || '_owner')),
      (wid, tests.m(w, 'deleted'), tests.f(w, 'sangeet'), tests.u(w || '_guest'), '', tests.r2_key(w, 'deleted'), 'image/jpeg', 1000, 'deleted', null, null),
      (wid, tests.m(w, 'haldi_live'), tests.f(w, 'haldi'), tests.u(w || '_fnguest'), '', tests.r2_key(w, 'haldi_live'), 'image/jpeg', 1000, 'live', null, null),
      (wid, tests.m(w, 'mehendi_live'), tests.f(w, 'mehendi'), tests.u(w || '_guest_grp'), '', tests.r2_key(w, 'mehendi_live'), 'image/jpeg', 1000, 'live', null, null);

    insert into public.media_reports (wedding_id, media_id, reporter_id, reason)
    values (wid, tests.m(w, 'live'), tests.u(w || '_guest_grp'), 'test report');

    insert into public.orders (wedding_id, pack_id, amount_paise, status, created_by)
    values (wid, 'utsav', 1099900, 'paid', tests.u(w || '_owner'));

    insert into public.audit_log (wedding_id, actor_id, action)
    values (wid, tests.u(w || '_owner'), 'test.seed');

    insert into public.parse_jobs (wedding_id, file_key, status, created_by)
    values (wid, 'w/' || wid || '/invites/invite.pdf', 'done', tests.u(w || '_owner'));

    insert into public.wedding_features (wedding_id, feature_id, enabled, updated_by)
    values (wid, 'itinerary', true, tests.u(w || '_owner'));

    insert into public.shagun_settings (wedding_id, upi_id, payee_name, updated_by)
    values (wid, 'couple' || w || '@okaxis', 'Asha & Vikram', tests.u(w || '_owner'));
    insert into public.shagun_goals (wedding_id, id, title, icon, target_paise, sort) values
      (wid, tests.id('goal', w || '_honeymoon'), 'Honeymoon in Kyoto', 'travel', 30000000, 1),
      (wid, tests.id('goal', w || '_home'), 'Our first home', 'home', null, 2);
    insert into public.removal_requests (wedding_id, media_id, requested_by, reason)
    values (wid, tests.m(w, 'hidden'), tests.u(w || '_owner'), 'test request');
    insert into public.shagun_notes (wedding_id, goal_id, giver_id, giver_name, amount_paise, message) values
      (wid, tests.id('goal', w || '_honeymoon'), tests.u(w || '_guest'), '', 510100, 'Have a lovely trip'),
      (wid, null, tests.u(w || '_guest_grp'), '', null, 'Blessings');
    -- Chat: one announcement, one group with the owner and the guest in it.
    insert into public.chat_rooms (wedding_id, id, kind, name, created_by)
    values (wid, tests.id('room', w || '_cousins'), 'group', 'Cousins', tests.u(w || '_owner'));
    insert into public.chat_members (wedding_id, room_id, user_id) values
      (wid, tests.id('room', w || '_cousins'), tests.u(w || '_owner')),
      (wid, tests.id('room', w || '_cousins'), tests.u(w || '_guest'));
    insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body)
    select wid, id, tests.u(w || '_owner'), '', 'Buses leave at 6' from public.chat_rooms
    where wedding_id = wid and kind = 'announcements';
    insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body)
    values (wid, tests.id('room', w || '_cousins'), tests.u(w || '_guest'), '', 'See you there');
    insert into public.blessings (wedding_id, sender_id, sender_name, body)
    values (wid, tests.u(w || '_guest'), '', 'Bless you both');
    insert into public.couple_photos (wedding_id, id, storage_key, status) values
      (wid, tests.id('cp', w || '_live'), 'w/' || wid || '/c/' || tests.id('cp', w || '_live') || '.jpg', 'live'),
      (wid, tests.id('cp', w || '_pending'), 'w/' || wid || '/c/' || tests.id('cp', w || '_pending') || '.jpg', 'pending');
    -- Our story: a chapter guests see, a hidden draft; photos live, pending, and live in the draft.
    insert into public.story_chapters (wedding_id, id, sort, title, when_label, place, body, hidden, created_by) values
      (wid, tests.id('ch', w || '_met'), 1, 'How we met', '2019', 'Delhi', 'A rainy evening.', false, tests.u(w || '_owner')),
      (wid, tests.id('ch', w || '_draft'), 2, 'The proposal', null, null, null, true, tests.u(w || '_owner'));
    insert into public.story_photos (wedding_id, id, chapter_id, storage_key, status) values
      (wid, tests.id('sp', w || '_live'), tests.id('ch', w || '_met'), 'w/' || wid || '/c/' || tests.id('sp', w || '_live') || '.jpg', 'live'),
      (wid, tests.id('sp', w || '_pending'), tests.id('ch', w || '_met'), 'w/' || wid || '/c/' || tests.id('sp', w || '_pending') || '.jpg', 'pending'),
      (wid, tests.id('sp', w || '_draft'), tests.id('ch', w || '_draft'), 'w/' || wid || '/c/' || tests.id('sp', w || '_draft') || '.jpg', 'live');
    -- Couple games (Shahi only, so locked for guests on Utsav): one "who's more
    -- likely" and one trivia question, the guest's answer, and the settings row.
    insert into public.game_questions (wedding_id, id, kind, prompt, options, correct, sort, created_by) values
      (wid, tests.id('gq', w || '_couple'), 'couple', 'Who is the better dancer?', '{}', null, 1, tests.u(w || '_owner')),
      (wid, tests.id('gq', w || '_trivia'), 'trivia', 'Where did they first meet?', '{College,Office}', 1, 2, tests.u(w || '_owner'));
    insert into public.game_answers (wedding_id, question_id, user_id, choice)
    values (wid, tests.id('gq', w || '_couple'), tests.u(w || '_guest'), 0);
    insert into public.game_settings (wedding_id, updated_by) values (wid, tests.u(w || '_owner'));
  end loop;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

select plan(1);
select ok(true, 'test helpers installed');
select * from finish();
