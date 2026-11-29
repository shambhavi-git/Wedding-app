-- Shagun: goals and UPI visible to members when the section is live; notes are
-- private to the giver and admins with the shagun permission; UPI changes are
-- permission-checked and audited.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

select tests.login('a_fnguest');
select is((select upi_id from public.shagun_settings), 'couplea@okaxis', 'every guest sees the couple''s UPI ID');
select is((select count(*)::int from public.shagun_goals), 2, 'and their goals');
select is((select count(*)::int from public.shagun_notes), 0, 'but not what anyone else gave');

select tests.login('a_guest');
select lives_ok(format($q$insert into public.shagun_notes (wedding_id, goal_id, giver_id, giver_name, amount_paise, message)
  values (%L, %L, auth.uid(), 'Fake Name', 210100, 'Blessings!')$q$, tests.w('a'), tests.id('goal', 'a_home')),
  'a guest leaves a note after sending shagun');
select is((select giver_name from public.shagun_notes where message = 'Blessings!'), 'Guest a',
  'the giver''s name comes from their membership');
select is((select count(*)::int from public.shagun_notes), 2, 'a guest sees only their own notes');
select throws_ok(format($q$insert into public.shagun_notes (wedding_id, giver_id, giver_name) values (%L, %L, '')$q$,
  tests.w('a'), tests.u('a_guest_grp')), '42501', null, 'a guest cannot leave a note in someone else''s name');
select throws_ok(format($q$insert into public.shagun_notes (wedding_id, giver_id, giver_name, amount_paise) values (%L, auth.uid(), '', -5)$q$,
  tests.w('a')), '23514', null, 'amounts must be positive');
select throws_ok(format($q$insert into public.shagun_goals (wedding_id, title) values (%L, 'Pay me')$q$, tests.w('a')),
  '42501', null, 'a guest cannot add goals');
select throws_ok(format('select public.set_shagun_upi(%L, %L, %L)', tests.w('a'), 'thief@okaxis', 'Thief'),
  '42501', 'not_host', 'a guest cannot change the UPI ID');

select tests.login('a_cohost2');
select is((select count(*)::int from public.shagun_notes), 0, 'an admin without the shagun permission cannot see who gave what');
select throws_ok(format('select public.set_shagun_upi(%L, %L, %L)', tests.w('a'), 'thief@okaxis', 'Thief'),
  '42501', 'not_host', 'nor change the UPI ID');
select ok(tests.write_blocked(format($q$insert into public.shagun_goals (wedding_id, title) values (%L, 'x')$q$, tests.w('a'))),
  'nor add goals');

select tests.login('a_cohost');
select is((select count(*)::int from public.shagun_notes), 3, 'an admin with the shagun permission sees every note');
select lives_ok(format($q$insert into public.shagun_goals (wedding_id, title, icon, suggested_paise) values (%L, 'New car', 'car', '{110100,510100}')$q$,
  tests.w('a')), 'and curates goals');
select throws_ok(format('select public.set_shagun_upi(%L, %L, %L)', tests.w('a'), 'not a upi id', 'X'),
  '23514', null, 'malformed UPI IDs are refused');
select lives_ok(format('select public.set_shagun_upi(%L, %L, %L)', tests.w('a'), 'asha.vikram@okhdfcbank', 'Asha Sharma'),
  'and updates the UPI ID');
select results_eq(
  $$select target->>'old', target->>'new' from public.audit_log where action = 'shagun.upi'$$,
  $$values ('couplea@okaxis', 'asha.vikram@okhdfcbank')$$, 'the change is audited with old and new UPI ID');
select tests.login('a_cohost2');
select is((select count(*)::int from public.audit_log where action = 'shagun.upi'), 1, 'and every admin can see that change');

select tests.login('b_guest');
select is((select upi_id from public.shagun_settings), 'coupleb@okaxis', 'wedding B guests see only wedding B''s UPI ID');

-- Section switched off: nothing for guests.
select tests.login('a_owner');
select lives_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'shagun'), 'admin switches Shagun off');
select tests.login('a_guest');
select is((select count(*)::int from public.shagun_goals), 0, 'guests no longer see goals');
select is((select count(*)::int from public.shagun_settings), 0, 'or the UPI ID');
select throws_ok(format($q$insert into public.shagun_notes (wedding_id, giver_id, giver_name) values (%L, auth.uid(), '')$q$,
  tests.w('a')), '42501', null, 'and cannot leave notes');

-- Raised so far (migration 20261129150000)
reset role;
delete from public.wedding_features where wedding_id = tests.w('a') and feature_id = 'shagun';  -- section back on
update public.shagun_settings set show_progress = true where wedding_id = tests.w('a');
insert into public.shagun_notes (wedding_id, goal_id, giver_id, giver_name, amount_paise)
values (tests.w('a'), tests.id('goal', 'a_honeymoon'), tests.u('a_guest_grp'), '', 1000000);
select tests.login('a_fnguest');
select results_eq(
  format('select total_paise, givers from public.shagun_totals(%L) where goal_id = %L', tests.w('a'), tests.id('goal', 'a_honeymoon')),
  $$values (1510100::double precision, 2)$$, 'guests see the total raised per goal and how many blessed it');
select is((select count(*)::int from public.shagun_notes), 0, 'but still not who gave what');
reset role;
update public.shagun_settings set show_progress = false where wedding_id = tests.w('a');
select tests.login('a_fnguest');
select is((select count(*)::int from public.shagun_totals(tests.w('a'))), 0, 'totals are hidden when the couple turns progress off');
select tests.login('a_cohost');
select ok((select count(*) from public.shagun_totals(tests.w('a'))) > 0, 'admins with the shagun permission always see totals');
select tests.login('b_owner');
select is((select count(*)::int from public.shagun_totals(tests.w('a'))), 0, 'another wedding sees nothing');
select tests.login('a_cohost');
select lives_ok(format($$select public.set_shagun_details(%L, 'asha@okicici', 'Asha Sharma', 'Thank you!', true)$$, tests.w('a')),
  'an admin updates UPI ID, note and the progress switch together');
select is((select count(*)::int from public.audit_log where action = 'shagun.upi'), 2, 'the UPI change is audited');
select tests.login('a_cohost2');
select throws_ok(format($$select public.set_shagun_details(%L, 'thief@okaxis', 'Thief', null, true)$$, tests.w('a')),
  '42501', 'not_host', 'an admin without the shagun permission cannot change payment details');

-- Withdrawing a record when the UPI payment didn't go through
select tests.login('a_guest');
select ok(not tests.write_blocked(format('delete from public.shagun_notes where wedding_id = %L and message = %L', tests.w('a'), 'Have a lovely trip')),
  'a guest withdraws their own record');
select tests.login('a_guest_grp');
select ok(tests.write_blocked(format('delete from public.shagun_notes where wedding_id = %L and giver_id <> auth.uid()', tests.w('a'))),
  'but never anyone else''s');
reset role;
select is((select count(*)::int from public.shagun_notes where wedding_id = tests.w('a') and giver_id = tests.u('a_guest_grp')), 2, 'other guests'' records are untouched');

select * from finish();
rollback;
