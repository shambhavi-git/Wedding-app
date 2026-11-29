-- Open join (owner decision 2026-11-29): scan the wedding or function QR / open
-- the link, type a name, you're in. Safeguards: link reset, removal, function-only
-- links, link window, guest cap with 10% grace while a function is live.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

insert into auth.users (id, is_anonymous) values
  (tests.u('new1'), true), (tests.u('new2'), true), (tests.u('new3'), true),
  (tests.u('new4'), true), (tests.u('new5'), true), (tests.u('new6'), true);

-- Joining with the wedding link ------------------------------------------------
select tests.login('new1');
select is(public.join_wedding(tests.token('a', 'wedding'), '  Meera Aunty  '), tests.w('a'),
  'joining with the wedding link returns the wedding');
select is((select display_name from public.memberships where user_id = auth.uid()), 'Meera Aunty',
  'name is stored trimmed');
select results_eq('select role, scope, status from public.memberships where user_id = auth.uid()',
  $$values ('guest'::text, 'wedding'::text, 'active'::text)$$, 'joins as an active guest of the whole wedding');
select set_eq('select id from public.functions', format('values (%L::uuid)', tests.f('a', 'sangeet')),
  'a new guest sees the open functions straight away');
select is(public.join_wedding(tests.token('a', 'wedding'), 'Meera Aunty'), tests.w('a'),
  'scanning again is harmless');
select is((select count(*)::int from public.memberships where user_id = auth.uid()), 1, 'still one membership');
select is((select count(*)::int from public.join_links), 0, 'a guest can never read link tokens');
select is(tests.count_visible('weddings', 'b'), 0::bigint, 'joining wedding A gives nothing of wedding B');

-- Joining with a function link -------------------------------------------------
select tests.login('new2');
select is(public.join_wedding(tests.token('a', 'haldi'), 'Cousin Riya'), tests.w('a'), 'joining with the haldi link');
select set_eq('select id from public.functions', format('values (%L::uuid)', tests.f('a', 'haldi')),
  'a function-link guest sees only that function');
select is((select scope from public.memberships where user_id = auth.uid()), 'functions', 'scope is functions only');
select is(public.join_wedding(tests.token('a', 'wedding'), 'Cousin Riya'), tests.w('a'), 'later scans the wedding link too');
select set_eq('select id from public.functions',
  format('values (%L::uuid), (%L::uuid)', tests.f('a', 'sangeet'), tests.f('a', 'haldi')),
  'now sees the open functions plus the haldi');

-- Refusals ---------------------------------------------------------------------
select tests.login('oldlink');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'old'), 'X'),
  '42501', 'invalid_link', 'a revoked (reset) link does not let anyone in');
select throws_ok($$select public.join_wedding('nonsense-token-nonsense-token-nonsense', 'X')$$,
  '42501', 'invalid_link', 'a made-up token does not let anyone in');
select throws_ok($$select public.join_wedding(null, 'X')$$, '42501', 'invalid_link', 'a missing token does not let anyone in');
select is(tests.count_visible('weddings', 'a'), 0::bigint, 'the old-link holder still sees nothing');

select tests.login('a_removed');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'wedding'), 'Back again'),
  '42501', 'removed', 'a removed guest cannot rejoin by scanning again');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'haldi'), 'Back again'),
  '42501', 'removed', 'nor through a function link');
select is(tests.count_visible('functions', 'a'), 0::bigint, 'the removed guest still sees nothing');

select tests.login('new3');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'wedding'), '   '),
  '22023', 'invalid_name', 'a blank name is refused');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'wedding'), repeat('n', 81)),
  '22023', 'invalid_name', 'an 81-character name is refused');
select throws_ok(format('select public.join_wedding(%L, %L, %L)', tests.token('a', 'wedding'), 'Ok', '12345'),
  '23514', null, 'a malformed phone number is refused');

select tests.login_anon();
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'wedding'), 'X'),
  '42501', null, 'without any session, join is refused (the app signs guests in anonymously first)');

-- Link reset -------------------------------------------------------------------
reset role;
select tests.login('a_guest');
select throws_ok(format('select public.reset_join_link(%L, %L)', tests.w('a'), tests.l('a', 'wedding')),
  '42501', 'not_host', 'a guest cannot reset the link');
select throws_ok(format('select public.create_join_link(%L)', tests.w('a')),
  '42501', 'not_host', 'a guest cannot create links');
select tests.login('b_owner');
select throws_ok(format('select public.reset_join_link(%L, %L)', tests.w('a'), tests.l('a', 'wedding')),
  '42501', 'not_host', 'another wedding''s host cannot reset this link');

select tests.login('a_cohost');
create temp table new_link on commit drop as
  select * from public.reset_join_link(tests.w('a'), tests.l('a', 'wedding'));
grant select on new_link to public;
select is((select count(*)::int from new_link), 1, 'a co-host resets the wedding link');
select ok((select char_length(token) >= 64 from new_link), 'the new token is long and random');
select isnt((select token from new_link), tests.token('a', 'wedding'), 'the new token differs from the old one');
select ok((select revoked_at is not null from public.join_links where id = tests.l('a', 'wedding')), 'the old link is revoked');
select is((select count(*)::int from public.audit_log where action = 'link.reset'), 1, 'the reset is in the audit log');
select throws_ok(format('select public.create_join_link(%L)', tests.w('a')),
  '23505', null, 'only one active wedding link at a time (reset instead)');

select tests.login('new3');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'wedding'), 'Late'),
  '42501', 'invalid_link', 'after a reset, the old link stops working for new joins');
select is(public.join_wedding((select token from new_link), 'Late'), tests.w('a'), 'the new link works');
select tests.login('new1');
select is(tests.count_visible('weddings', 'a'), 1::bigint, 'people who joined before the reset stay in');

-- Link window ------------------------------------------------------------------
select tests.login('a_owner');
select lives_ok(format($$select public.set_join_link_window(%L, %L, now() + interval '2 days', now() + interval '10 days')$$,
  tests.w('a'), tests.l('a', 'haldi')), 'host sets the haldi link to open in 2 days');
select tests.login('new4');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'haldi'), 'Early'),
  '42501', 'link_not_open_yet', 'a link is refused before its window opens');
select tests.login('a_owner');
select lives_ok(format($$select public.set_join_link_window(%L, %L, now() - interval '10 days', now() - interval '1 day')$$,
  tests.w('a'), tests.l('a', 'haldi')), 'host closes the haldi link window');
select tests.login('new4');
select throws_ok(format('select public.join_wedding(%L, %L)', tests.token('a', 'haldi'), 'Late'),
  '42501', 'link_expired', 'a link is refused after its window closes');

-- Guest cap and 10% grace during a live function --------------------------------
reset role;
-- Active guests of A now: guest_grp, guest, fnguest, new1, new2, new3 = 6.
update public.weddings set guest_cap = 6 where id = tests.w('a');
select tests.login('new4');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Over cap') from new_link),
  '53400', 'guest_cap_reached', 'joining is refused at the guest cap');

reset role;
update public.functions set starts_at = now() - interval '1 hour', ends_at = now() + interval '3 hours'
where id = tests.f('a', 'sangeet');
select tests.login('new4');
select is((select public.join_wedding(token, 'Grace one') from new_link), tests.w('a'),
  'while a function is live, 10% grace lets one more in (6 + ceil(0.6) = 7)');
select tests.login('new5');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Grace two') from new_link),
  '53400', 'guest_cap_reached', 'grace is capped at 10%');
select tests.login('new1');
select is((select public.join_wedding(token, 'Meera Aunty') from new_link), tests.w('a'),
  'existing guests rescanning are never blocked by the cap');

-- Hosts and photographers do not count against the guest cap.
reset role;
select is((select count(*)::int from public.memberships
           where wedding_id = tests.w('a') and role = 'guest' and status = 'active'), 7, 'cap counts active guests only');

-- Archived wedding ---------------------------------------------------------------
update public.weddings set status = 'archived' where id = tests.w('a');
select tests.login('new6');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Too late') from new_link),
  '42501', 'wedding_closed', 'an archived wedding accepts no new guests');

select * from finish();
rollback;
