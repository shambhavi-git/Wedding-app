-- Paid features and app sections; co-owners (invites, limit of 10, permissions
-- the owner can change at any time); drafts before payment.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

-- What the admin centre and guests see ------------------------------------------------
select tests.login('a_cohost2');
select is((select count(*)::int from public.get_wedding_features(tests.w('a'))), 13,
  'every admin sees the full feature list in the admin centre');
select set_eq(
  $$select feature_id from public.get_wedding_features(tests.id('wedding', 'a')) where not included$$,
  $$values ('photographer'), ('chat'), ('stays'), ('games')$$, 'on the Utsav pack, Photographer upload, Chat, Rooms and Games are greyed out');
select is((select cheapest_pack from public.get_wedding_features(tests.w('a')) where feature_id = 'photographer'), 'shahi',
  'a greyed-out feature says which pack unlocks it');

select tests.login('a_guest');
select set_eq(
  $$select feature_id from public.get_wedding_features(tests.id('wedding', 'a'))$$,
  $$values ('itinerary'), ('venues'), ('menus'), ('gallery'), ('shagun'), ('couple_story'), ('blessings')$$,
  'guests get only the live sections, never tools or locked features');
select tests.login('outsider');
select is((select count(*)::int from public.get_wedding_features(tests.w('a'))), 0, 'outsiders get nothing');

-- Switching sections on and off ----------------------------------------------------------
select tests.login('a_guest');
select throws_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'menus'),
  '42501', 'not_host', 'a guest cannot switch sections');
select tests.login('a_cohost2');
select throws_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'menus'),
  '42501', 'not_host', 'an admin without the sections permission cannot switch sections');
select tests.login('a_cohost');
select throws_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'invite_ai'),
  '22023', 'invalid_feature', 'only guest-facing sections can be switched');
select lives_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'menus'), 'a co-owner hides the menu section');
select lives_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'gallery'), 'and the gallery');

select tests.login('a_guest');
select is(tests.count_visible('menus', 'a'), 0::bigint, 'guests no longer get menu data at all');
select is(tests.count_visible('media', 'a'), 0::bigint, 'nor gallery photos');
select throws_ok(format($q$insert into public.media (wedding_id, function_id, uploader_id, uploader_name, content_type, bytes)
  values (%L, %L, auth.uid(), '', 'image/jpeg', 10)$q$, tests.w('a'), tests.f('a', 'sangeet')),
  '42501', null, 'and cannot upload while the gallery is off');
select ok(not exists (select 1 from public.get_wedding_features(tests.w('a')) where feature_id in ('menus', 'gallery')),
  'the hidden sections disappear from the guest app (no empty pages)');
select tests.login('a_cohost2');
select is(tests.count_visible('menus', 'a'), 3::bigint, 'admins still see and can prepare hidden sections');
select results_eq(
  format($$select included, enabled, live from public.get_wedding_features(%L) where feature_id = 'menus'$$, tests.w('a')),
  $$values (true, false, false)$$, 'the admin centre shows it as included but switched off');

select tests.login('a_owner');
select lives_ok(format('select public.set_feature_enabled(%L, %L, true)', tests.w('a'), 'menus'), 'switched back on');
select tests.login('a_guest');
select is(tests.count_visible('menus', 'a'), 1::bigint, 'and guests see it again');

-- A pack without the section: data stays hidden from guests even if switched on.
reset role;
set local role service_role;
update public.weddings set pack_id = 'shagun' where id = tests.w('a');
reset role;
select tests.login('a_guest');
select is(tests.count_visible('shagun_goals', 'a'), 0::bigint, 'shagun goals are hidden when the pack does not include them');
select tests.login('a_owner');
select results_eq(
  format($$select included, cheapest_pack from public.get_wedding_features(%L) where feature_id = 'shagun'$$, tests.w('a')),
  $$values (false, 'utsav'::text)$$, 'and the admin centre greys it out with the upgrade pack');

-- Admin permissions ---------------------------------------------------------------------
select tests.login('a_cohost2');
select ok(tests.write_blocked(format($q$update public.functions set dress_code = 'Red' where id = %L$q$, tests.f('a', 'sangeet'))),
  'a co-owner whose controls were removed cannot edit the itinerary');
select throws_ok(format('select public.set_admin_permissions(%L, %L, %L)', tests.w('a'), tests.u('a_cohost2'), '{setup}'),
  '42501', 'not_owner', 'a co-owner cannot give themselves controls');
select tests.login('a_cohost');
select throws_ok(format('select public.set_admin_permissions(%L, %L, %L)', tests.w('a'), tests.u('a_cohost2'), '{setup}'),
  '42501', 'not_owner', 'nor can another co-owner');

select tests.login('a_owner');
select lives_ok(format('select public.set_admin_permissions(%L, %L, %L)', tests.w('a'), tests.u('a_cohost2'), '{setup,setup}'),
  'the owner gives a co-owner itinerary controls');
select tests.login('a_cohost2');
select ok(not tests.write_blocked(format($q$update public.functions set dress_code = 'Red' where id = %L$q$, tests.f('a', 'sangeet'))),
  'which work immediately');
select throws_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_guest')),
  '42501', 'not_host', 'but only the controls given: they still cannot remove guests');
select tests.login('a_owner');
select lives_ok(format('select public.set_admin_permissions(%L, %L, %L)', tests.w('a'), tests.u('a_cohost2'), '{}'),
  'the owner takes the controls back');
select tests.login('a_cohost2');
select ok(tests.write_blocked(format($q$update public.functions set dress_code = 'Blue' where id = %L$q$, tests.f('a', 'sangeet'))),
  'and they stop working at once');
select is(tests.count_visible('memberships', 'a'), 8::bigint, 'a co-owner without controls still sees everyone who joined');
select tests.login('a_owner');
select throws_ok(format('select public.set_admin_permissions(%L, %L, %L)', tests.w('a'), tests.u('a_cohost2'), '{everything}'),
  '23514', null, 'unknown permissions are refused');
select throws_ok(format('select public.set_admin_permissions(%L, %L, %L)', tests.w('a'), tests.u('a_guest'), '{setup}'),
  '22023', 'member_not_found', 'guests cannot be given admin controls without becoming co-owners');
select is((select count(*)::int from public.audit_log where action = 'member.permissions'), 2, 'both permission changes are audited (refused attempts change nothing)');

-- Co-owner invites ----------------------------------------------------------------------
reset role;
insert into auth.users (id, is_anonymous) values
  (tests.u('mum'), false), (tests.u('anon_aunt'), true), (tests.u('dad'), false);

select tests.login('a_cohost');
select throws_ok(format('select public.create_co_host_invite(%L)', tests.w('a')),
  '42501', 'not_owner', 'only the owner invites co-owners');
select tests.login('a_owner');
create temp table inv on commit drop as select * from public.create_co_host_invite(tests.w('a'));
grant select on inv to public;
select ok((select valid_until between now() + interval '6 days' and now() + interval '8 days' from inv), 'an invite lasts 7 days');

select tests.login('anon_aunt');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Aunt') from inv),
  '42501', 'host_sign_in_required', 'a co-owner invite needs a phone-verified sign-in');
select tests.login('mum');
select is((select public.join_wedding(token, 'Mum') from inv), tests.w('a'), 'mum accepts the co-owner invite');
select results_eq('select role, admin_permissions from public.memberships where user_id = auth.uid()',
  $$values ('co_host'::text, array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing'])$$,
  'and becomes a co-owner with every admin control');
select tests.login('dad');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Dad') from inv),
  '42501', 'invalid_link', 'an invite works only once');

-- At most 10 co-owners (mum + cohost + cohost2 = 3 now; add 7 more).
reset role;
insert into auth.users (id, is_anonymous)
  select tests.u('extra' || i), false from generate_series(1, 8) i;
insert into public.memberships (wedding_id, user_id, role, display_name)
  select tests.w('a'), tests.u('extra' || i), 'co_host', 'Extra ' || i from generate_series(1, 7) i;
insert into public.memberships (wedding_id, user_id, role, display_name)
  values (tests.w('a'), tests.u('extra8'), 'guest', 'Extra 8');
select is((select count(*)::int from public.memberships where wedding_id = tests.w('a') and role = 'co_host'), 10, '10 co-owners');
select tests.login('a_owner');
create temp table inv2 on commit drop as select * from public.create_co_host_invite(tests.w('a'));
grant select on inv2 to public;
select tests.login('dad');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Dad') from inv2),
  '53400', 'co_host_limit_reached', 'an 11th co-owner is refused');
select tests.login('a_owner');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('a'), tests.u('extra8'), 'co_host'),
  '53400', 'co_host_limit_reached', 'also when promoting a guest');
select lives_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('extra1')), 'the owner removes one co-owner');
select tests.login('dad');
select is((select public.join_wedding(token, 'Dad') from inv2), tests.w('a'), 'now there is room again');

-- Drafts: set up before paying, guests only after -----------------------------------------
select tests.login('outsider');
create temp table draft on commit drop as select public.create_wedding('Draft wedding', 'rajputana', 'Host') as id;
grant select on draft to public;
create temp table draft_link on commit drop as select * from public.create_join_link((select id from draft));
grant select on draft_link to public;
select lives_ok(format($q$insert into public.functions (wedding_id, name) values (%L, 'Sangeet')$q$, (select id from draft)),
  'a host sets up functions before paying');
select is((select count(*)::int from public.get_wedding_features((select id from draft)) where not included), 13,
  'before payment, every feature shows greyed out with its pack');
select tests.login('mum');
select throws_ok((select format('select public.join_wedding(%L, %L)', token, 'Early guest') from draft_link),
  '42501', 'wedding_not_open', 'guests cannot join until the wedding is paid for');
select tests.login('outsider');
create temp table draft_inv on commit drop as select * from public.create_co_host_invite((select id from draft));
grant select on draft_inv to public;
select tests.login('mum');
select is((select public.join_wedding(token, 'Mum') from draft_inv), (select id from draft),
  'but co-owners can join a draft to help set it up');
reset role;
set local role service_role;
update public.weddings set status = 'active', pack_id = 'utsav', guest_cap = 400 where id = (select id from draft);
reset role;
select tests.login('dad');
select is((select public.join_wedding(token, 'Dad') from draft_link), (select id from draft),
  'after payment, the same guest link works');

-- Co-owner allowance by pack (Rasm 2) and unlimited guests (Shahi)
reset role;
update public.weddings set co_host_cap = 2 where id = tests.w('b');   -- b has cohost + cohost2 = 2
insert into auth.users (id, is_anonymous) values (tests.u('b_third'), false);
insert into public.memberships (wedding_id, user_id, role, display_name) values (tests.w('b'), tests.u('b_third'), 'guest', 'Third');
select tests.login('b_owner');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('b'), tests.u('b_third'), 'co_host'),
  '53400', 'co_host_limit_reached', 'a third co-owner is refused when the pack allows 2');
select lives_ok(format('select public.remove_member(%L, %L)', tests.w('b'), tests.u('b_cohost2')), 'the owner removes one co-owner');
select lives_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('b'), tests.u('b_third'), 'co_host'), 'now there is room');
select throws_ok(format('select public.restore_member(%L, %L)', tests.w('b'), tests.u('b_cohost2')),
  '53400', 'co_host_limit_reached', 'restoring a removed co-owner also respects the allowance');
select throws_ok(format('update public.weddings set co_host_cap = 10 where id = %L', tests.w('b')), '42501', null,
  'an owner cannot raise the co-owner allowance from the app');

reset role;
update public.weddings set guest_cap = null where id = tests.w('b');
insert into auth.users (id, is_anonymous) select tests.u('crowd' || i), true from generate_series(1, 3) i;
select tests.login('crowd1');
select is(public.join_wedding(tests.token('b', 'wedding'), 'Crowd 1'), tests.w('b'), 'with unlimited guests anyone with the link can join');

-- Gallery closes after its retention date
reset role;
update public.weddings set purge_after = current_date - 1 where id = tests.w('b');
select tests.login('b_owner');
select is(tests.count_visible('media', 'b'), 0::bigint, 'after the gallery closes even the owner sees no photos');
select tests.login('b_guest');
select throws_ok(format($q$insert into public.media (wedding_id, function_id, uploader_id, uploader_name, content_type, bytes) values (%L, %L, auth.uid(), '', 'image/jpeg', 10)$q$,
  tests.w('b'), tests.f('b', 'sangeet')), '42501', null, 'and no new photos can be added');

select * from finish();
rollback;
