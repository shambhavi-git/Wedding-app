-- Host profiles, the public join preview and create_wedding_v2.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

-- Host profiles are private to their owner ------------------------------------------------
select tests.login('a_owner');
select lives_ok($$insert into public.host_profiles (user_id, full_name, email, phone) values (auth.uid(), 'Asha Sharma', 'asha@example.com', '+919800000001')$$,
  'a host saves their profile');
select tests.login('b_owner');
select is((select count(*)::int from public.host_profiles), 0, 'another host cannot see it');
select throws_ok(format($$insert into public.host_profiles (user_id, full_name) values (%L, 'Fake')$$, tests.u('a_cohost')),
  '42501', null, 'nobody can create a profile for someone else');
select ok(tests.write_blocked(format($$update public.host_profiles set full_name = 'Hacked' where user_id = %L$$, tests.u('a_owner'))),
  'nor edit someone else''s');
select tests.login('a_guest');
select throws_ok($$insert into public.host_profiles (user_id, full_name) values (auth.uid(), 'Guest')$$,
  '42501', null, 'anonymous guest sessions cannot create host profiles');
select tests.login_anon();
select throws_ok('select count(*) from public.host_profiles', '42501', null, 'anon cannot read host profiles');

-- Join preview: couple's names only ------------------------------------------------------------
reset role;
update public.weddings set couple_one = 'Asha', couple_two = 'Vikram', city = 'Udaipur' where id = tests.w('a');
select tests.login('outsider');
select results_eq(
  format('select couple_one, couple_two, city, link_role, is_open from public.preview_join_link(%L)', tests.token('a', 'wedding')),
  $$values ('Asha'::text, 'Vikram'::text, 'Udaipur'::text, 'guest'::text, true)$$,
  'the join screen can greet the guest with the couple''s names before they join');
select is((select function_name from public.preview_join_link(tests.token('a', 'haldi'))), 'Haldi',
  'a function link says which function it is for');
select is((select count(*)::int from public.preview_join_link(tests.token('a', 'old'))), 0, 'a reset link shows nothing');
select is((select count(*)::int from public.preview_join_link('made-up-token-made-up-token-made-up')), 0, 'a made-up link shows nothing');
select tests.login_anon();
select throws_ok(format('select * from public.preview_join_link(%L)', tests.token('a', 'wedding')),
  '42501', null, 'without any session the preview is refused (the app signs in anonymously first)');

-- create_wedding_v2 ---------------------------------------------------------------------------
reset role;
select tests.login('outsider');
create temp table w2 on commit drop as
  select public.create_wedding_v2(' Meera ', ' Arjun ', 'Meera', '2027-02-12', '2027-02-14', 'Jaipur') as id;
grant select on w2 to public;
select results_eq(
  format('select title, couple_one, couple_two, city, starts_on, status from public.weddings where id = %L', (select id from w2)),
  $$values ('Meera & Arjun'::text, 'Meera'::text, 'Arjun'::text, 'Jaipur'::text, '2027-02-12'::date, 'draft'::text)$$,
  'create_wedding_v2 stores the couple, dates and city as a draft');
select lives_ok(format($$update public.weddings set welcome_note = 'Welcome!', family_line = 'Sharma & Kapoor families' where id = %L$$, (select id from w2)),
  'the owner edits the welcome note and family line');
select tests.login('a_guest');
select throws_ok($$select public.create_wedding_v2('A', 'B', 'X')$$, '42501', 'host_sign_in_required',
  'guests cannot create weddings through v2 either');

-- Hosts can add a function and get its id back in one statement (INSERT ... RETURNING
-- checks the read policy against the new row).
select tests.login('a_cohost');
select lives_ok(format($$insert into public.functions (wedding_id, name) values (%L, 'Cocktails') returning id$$, tests.w('a')),
  'a co-owner adds a function and gets its id back');
select tests.login('a_guest');
select throws_ok(format($$insert into public.functions (wedding_id, name) values (%L, 'Hack') returning id$$, tests.w('a')),
  '42501', null, 'a guest still cannot');

select * from finish();
rollback;
