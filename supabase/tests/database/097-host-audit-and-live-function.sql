-- 1. Host changes are recorded by the database itself (Activity page).
-- 2. When functions overlap and have no end time, the one that started last is
--    "happening now" (the camera files photos there, and the app agrees).

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

-- Overlapping functions: Haldi 10:00 and Sangeet 11:10, neither with an end time ----------
-- (seeded as the database owner: no signed-in user, so nothing is audited)
select is((select count(*)::int from public.audit_log where action like 'function.%'), 0, 'seeding without a signed-in user writes no audit rows');
insert into public.functions (wedding_id, id, name, starts_at, ends_at, visibility) values
  (tests.w('a'), tests.f('a', 'live_haldi'), 'Haldi live', timestamptz '2031-03-01 10:00+05:30', null, 'all'),
  (tests.w('a'), tests.f('a', 'live_sangeet'), 'Sangeet live', timestamptz '2031-03-01 11:10+05:30', null, 'all');
select is(private.function_for_time(tests.w('a'), timestamptz '2031-03-01 12:10+05:30'), tests.f('a', 'live_sangeet'),
  'at 12:10 the later-started function (Sangeet) is live');
select is(private.function_for_time(tests.w('a'), timestamptz '2031-03-01 10:30+05:30'), tests.f('a', 'live_haldi'),
  'at 10:30 only Haldi has started');
select is(private.function_for_time(tests.w('a'), timestamptz '2031-03-01 11:10+05:30'), tests.f('a', 'live_sangeet'),
  'exactly at the later start, the later function takes over');

-- Audit triggers ----------------------------------------------------------------------------
select tests.login('a_owner');
select lives_ok(format($q$insert into public.venues (wedding_id, id, name) values (%L, %L, 'Jai Mahal')$q$, tests.w('a'), tests.v('a', 'audit')), 'owner adds a venue');
select is((select count(*)::int from public.audit_log where action = 'venue.add' and target ->> 'name' = 'Jai Mahal'), 1, 'adding a venue is recorded with its name');
select lives_ok(format($q$update public.functions set dress_code = 'Black tie' where id = %L$q$, tests.f('a', 'live_haldi')), 'owner edits a function');
select lives_ok(format($q$update public.functions set dress_code = 'White' where id = %L$q$, tests.f('a', 'live_haldi')), 'and edits it again right away');
select is((select count(*)::int from public.audit_log where action = 'function.update' and target ->> 'id' = tests.f('a', 'live_haldi')::text), 1,
  'repeat edits of the same function within minutes are one line');
select lives_ok(format($q$update public.functions set sort = sort + 1 where id = %L$q$, tests.f('a', 'live_sangeet')), 'reordering only');
select is((select count(*)::int from public.audit_log where action = 'function.update' and target ->> 'id' = tests.f('a', 'live_sangeet')::text), 0, 'is not recorded');
select lives_ok(format($q$insert into public.menus (wedding_id, function_id, meal, items) values (%L, %L, 'Brunch', '["Poha"]')$q$, tests.w('a'), tests.f('a', 'live_haldi')), 'owner adds a menu');
select is((select count(*)::int from public.audit_log where action = 'menu.add' and target ->> 'name' = 'Brunch'), 1, 'the menu is recorded by meal name');
select lives_ok(format($q$delete from public.functions where id = %L$q$, tests.f('a', 'live_sangeet')), 'owner deletes a function');
select is((select count(*)::int from public.audit_log where action = 'function.delete' and target ->> 'name' = 'Sangeet live'), 1, 'the deletion is recorded');
select lives_ok(format($q$update public.weddings set city = 'Jodhpur', welcome_note = 'Welcome' where id = %L$q$, tests.w('a')), 'owner edits the wedding details');
select is((select count(*)::int from public.audit_log where action = 'details.update'), 1, 'details change is recorded');
select lives_ok(format($q$update public.weddings set tagline = 'Two hearts' where id = %L$q$, tests.w('a')), 'owner edits the couple''s touch');
select is((select count(*)::int from public.audit_log where action = 'touch.update'), 1, 'touch change is recorded');
select lives_ok(format($q$insert into public.shagun_goals (wedding_id, title) values (%L, 'Honeymoon')$q$, tests.w('a')), 'owner adds a shagun dream');
select is((select count(*)::int from public.audit_log where action = 'goal.add' and target ->> 'name' = 'Honeymoon'), 1, 'the dream is recorded');
select is((select count(*)::int from public.audit_log where wedding_id = tests.w('b') and action ~ '^(venue|function|menu|goal|chapter|details|touch)\.'), 0,
  'nothing is recorded in another wedding');

select * from finish();
rollback;
