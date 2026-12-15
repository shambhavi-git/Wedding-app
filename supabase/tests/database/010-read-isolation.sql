-- Read matrix: every role x every table, in both weddings.
-- For each role the test checks the exact number of rows it can see in its own
-- wedding, and that it sees zero rows of the other wedding.
-- When you add a table: add it to tests.wedding_tables() and to every row below.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

create function tests.read_matrix()
returns setof text language plpgsql as $$
declare
  tbls  text[] := tests.wedding_tables();
  r     record;
  w     text;
  other text;
  i     int;
begin
  -- Expected visible rows in OWN wedding, in tests.wedding_tables() order:
  -- weddings, venues, functions, menus, guest_groups, function_groups, join_links,
  -- memberships, membership_groups, function_access, media, media_reports,
  -- orders, audit_log, parse_jobs, wedding_features, shagun_settings,
  -- shagun_goals, shagun_notes, removal_requests, chat_rooms, chat_members, chat_messages,
  -- blessings, couple_photos, story_chapters, story_photos, game_questions, game_answers, game_settings
  -- (cohost2 = admin without the shagun permission; chat is Shahi-only)
  for r in
    select * from (values
      ('owner', array[1, 2, 3, 3, 1, 1, 3, 8, 1, 1, 5, 1, 1, 1, 1, 1, 1, 2, 2, 1, 0, 0, 0, 1, 2, 2, 3, 2, 0, 1]),
      ('cohost', array[1, 2, 3, 3, 1, 1, 3, 8, 1, 1, 5, 1, 1, 1, 1, 1, 1, 2, 2, 1, 0, 0, 0, 0, 2, 2, 3, 2, 0, 1]),
      ('cohost2', array[1, 2, 3, 3, 1, 1, 3, 8, 1, 1, 5, 1, 1, 1, 1, 1, 1, 2, 0, 1, 0, 0, 0, 0, 2, 2, 3, 2, 0, 1]),
      ('photog', array[1, 2, 3, 3, 0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0]),
      ('guest_grp', array[1, 1, 2, 2, 0, 0, 0, 1, 0, 0, 3, 1, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0]),
      ('guest', array[1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0]),
      ('fnguest', array[1, 1, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0]),
      ('removed', array[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    ) as t(role, expected)
  loop
    if array_length(r.expected, 1) <> array_length(tbls, 1) then
      raise exception 'matrix row % does not cover every table', r.role;
    end if;
    foreach w in array array['a', 'b'] loop
      other := case w when 'a' then 'b' else 'a' end;
      perform tests.login(w || '_' || r.role);
      for i in 1 .. array_length(tbls, 1) loop
        return next is(tests.count_visible(tbls[i], w), r.expected[i]::bigint,
          format('%s_%s sees %s row(s) of own wedding in %s', w, r.role, r.expected[i], tbls[i]));
        return next is(tests.count_visible(tbls[i], other), 0::bigint,
          format('%s_%s sees nothing of wedding %s in %s', w, r.role, other, tbls[i]));
      end loop;
      return next throws_ok('select count(*) from public.payment_events', '42501', null::text,
        format('%s_%s cannot read payment_events', w, r.role));
    end loop;
  end loop;

  -- Signed in but not a member: a stranger, and someone holding a revoked link.
  foreach w in array array['outsider', 'oldlink'] loop
    perform tests.login(w);
    for i in 1 .. array_length(tbls, 1) loop
      return next is(tests.count_visible(tbls[i], 'a'), 0::bigint, format('%s sees nothing of wedding a in %s', w, tbls[i]));
      return next is(tests.count_visible(tbls[i], 'b'), 0::bigint, format('%s sees nothing of wedding b in %s', w, tbls[i]));
    end loop;
  end loop;

  -- No session at all: every table refuses outright.
  perform tests.login_anon();
  for i in 1 .. array_length(tbls, 1) loop
    return next throws_ok(format('select count(*) from public.%I', tbls[i]), '42501', null::text,
      format('anon cannot read %s', tbls[i]));
  end loop;
  return next throws_ok('select count(*) from public.payment_events', '42501', null::text, 'anon cannot read payment_events');
end;
$$;

select * from tests.read_matrix();

-- Spot checks on exactly WHICH rows guests see (not just how many).
reset role;
select tests.login('a_guest');
select set_eq(
  'select id from public.functions',
  format('values (%L::uuid)', tests.f('a', 'sangeet')),
  'a_guest sees only the open sangeet, not the link-only haldi or the family mehendi');
select set_eq(
  'select id from public.media',
  format('values (%L::uuid), (%L::uuid)', tests.m('a', 'live'), tests.m('a', 'pending')),
  'a_guest sees the live photo and their own pending upload, never the deleted one');
select is((select count(*)::int from public.memberships where user_id <> auth.uid()), 0,
  'a guest never sees other guests'' memberships (names or phone numbers)');

select tests.login('a_guest_grp');
select set_eq(
  'select id from public.functions',
  format('values (%L::uuid), (%L::uuid)', tests.f('a', 'sangeet'), tests.f('a', 'mehendi')),
  'a_guest_grp (family) sees sangeet and the family-only mehendi');
select set_eq(
  'select id from public.media',
  format('values (%L::uuid), (%L::uuid), (%L::uuid)', tests.m('a', 'live'), tests.m('a', 'hidden'), tests.m('a', 'mehendi_live')),
  'a_guest_grp sees live photos of their functions and their own photo even though a host hid it');

select tests.login('a_fnguest');
select set_eq(
  'select id from public.functions',
  format('values (%L::uuid)', tests.f('a', 'haldi')),
  'a_fnguest (joined via the haldi link) sees only the haldi');
select set_eq(
  'select id from public.venues',
  format('values (%L::uuid)', tests.v('a', 'garden')),
  'a_fnguest sees only the venue of the haldi');

select tests.login('a_photog');
select set_eq(
  'select id from public.media',
  format('values (%L::uuid), (%L::uuid), (%L::uuid)', tests.m('a', 'live'), tests.m('a', 'haldi_live'), tests.m('a', 'mehendi_live')),
  'a_photog sees live photos of every function but not pending, hidden or deleted ones');

select tests.login('a_cohost2');
select is((select count(*)::int from public.memberships where role = 'guest'), 4,
  'every admin, even one with no permissions, sees the list of guests who joined');

-- Catalogue tables are readable by any signed-in user, never by anon.
select tests.login('outsider');
select is((select count(*)::int from public.features), 13, 'the feature catalogue is readable (admin centre)');
select ok((select count(*) from public.pack_features) > 0, 'pack contents are readable');
select tests.login_anon();
select throws_ok('select count(*) from public.features', '42501', null, 'anon cannot read the catalogue');

select * from finish();
rollback;
