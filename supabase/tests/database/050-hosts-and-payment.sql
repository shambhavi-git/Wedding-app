-- Hosts: creating weddings, managing guests and roles, and the rule that a pack
-- can never be unlocked from the client.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

-- Creating a wedding -------------------------------------------------------------
select tests.login('a_guest');   -- anonymous guest session
select throws_ok($$select public.create_wedding('Mine', 'rajputana', 'Me')$$,
  '42501', 'host_sign_in_required', 'an anonymous guest session cannot create a wedding');

select tests.login('outsider');  -- fully signed-in host (phone OTP)
create temp table new_wedding on commit drop as
  select public.create_wedding('  Asha & Vikram  ', 'mehendi', 'Asha') as id;
select is((select title from public.weddings where id = (select id from new_wedding)), 'Asha & Vikram',
  'a signed-in host creates a wedding');
select results_eq(
  format('select role, status from public.memberships where wedding_id = %L and user_id = auth.uid()', (select id from new_wedding)),
  $$values ('owner'::text, 'active'::text)$$, 'and becomes its owner');
select results_eq(
  format('select status, guest_cap, pack_id from public.weddings where id = %L', (select id from new_wedding)),
  $$values ('draft'::text, 0, null::text)$$, 'a new wedding is an unpaid draft (guests can join only after payment)');
select throws_ok($$select public.create_wedding('Bad', 'neon', 'Me')$$, '23514', null, 'unknown themes are refused');
select throws_ok($$select public.create_wedding('   ', 'rajputana', 'Me')$$, '23514', null, 'a blank title is refused');

-- Packs cannot be unlocked from the client ----------------------------------------
select tests.login('a_owner');
select throws_ok(format($$update public.weddings set guest_cap = 5000 where id = %L$$, tests.w('a')),
  '42501', null, 'an owner cannot raise the guest cap');
select throws_ok(format($$update public.weddings set pack_id = 'shahi' where id = %L$$, tests.w('a')),
  '42501', null, 'an owner cannot change the pack');
select throws_ok(format($$update public.weddings set status = 'active' where id = %L$$, tests.w('a')),
  '42501', null, 'an owner cannot activate a wedding');
select throws_ok(format($$update public.weddings set purge_after = '2099-01-01' where id = %L$$, tests.w('a')),
  '42501', null, 'an owner cannot extend photo retention');
select throws_ok(format($q$insert into public.orders (wedding_id, pack_id, amount_paise, status) values (%L, 'shahi', 1, 'paid')$q$, tests.w('a')),
  '42501', null, 'an owner cannot record a paid order');
select lives_ok(format($$update public.weddings set title = 'Renamed' where id = %L$$, tests.w('a')),
  'an owner can rename the wedding');
reset role;
select results_eq(format('select guest_cap, pack_id, status from public.weddings where id = %L', tests.w('a')),
  $$values (400, 'utsav'::text, 'active'::text)$$, 'payment-controlled columns are unchanged');

-- The guard trigger also stops it if column grants are ever widened by mistake.
grant update on public.weddings to authenticated;
select tests.login('a_owner');
select throws_ok(format($$update public.weddings set guest_cap = 5000 where id = %L$$, tests.w('a')),
  '42501', 'protected_column', 'the trigger blocks payment columns even with a full update grant');
reset role;
revoke update on public.weddings from authenticated;
grant update (title, theme, starts_on, ends_on) on public.weddings to authenticated;

-- Server code (service role) can unlock a pack after payment.
set local role service_role;
update public.weddings set guest_cap = 800, pack_id = 'shahi' where id = tests.w('a');
reset role;
select is((select guest_cap from public.weddings where id = tests.w('a')), 800, 'the server can unlock a pack');

-- Removing guests ----------------------------------------------------------------
select tests.login('a_guest');
select throws_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_guest_grp')),
  '42501', 'not_host', 'a guest cannot remove anyone');
select tests.login('b_owner');
select throws_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_guest')),
  '42501', 'not_host', 'another wedding''s owner cannot remove our guests');
select tests.login('a_cohost');
select throws_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_owner')),
  '42501', 'not_allowed', 'nobody can remove the owner');
select lives_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_guest')), 'a co-host removes a guest');
select is((select count(*)::int from public.audit_log where action = 'member.remove'), 1, 'removal is audited');

select tests.login('a_guest');
select is(tests.count_visible('weddings', 'a'), 0::bigint, 'the removed guest loses access on their very next request');
select is(tests.count_visible('media', 'a'), 0::bigint, 'including their own photos');
select throws_ok(format('select public.update_my_profile(%L, %L)', tests.w('a'), 'New name'),
  '42501', 'not_member', 'a removed guest cannot edit their profile');

select tests.login('a_cohost');
select lives_ok(format('select public.restore_member(%L, %L)', tests.w('a'), tests.u('a_guest')), 'a co-host restores the guest');
select tests.login('a_guest');
select is(tests.count_visible('weddings', 'a'), 1::bigint, 'the restored guest is back in');

-- Roles --------------------------------------------------------------------------
select tests.login('a_cohost');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('a'), tests.u('a_guest'), 'co_host'),
  '42501', 'not_owner', 'a co-host cannot promote anyone');
select tests.login('a_owner');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('a'), tests.u('a_guest'), 'owner'),
  '22023', 'invalid_role', 'ownership cannot be handed out this way');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('a'), tests.u('a_owner'), 'guest'),
  '22023', 'member_not_found', 'the owner cannot be demoted');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('a'), tests.u('a_guest'), 'co_host'),
  '42501', 'host_sign_in_required', 'a guest must verify their phone before becoming a co-owner');
reset role;
update auth.users set is_anonymous = false where id = tests.u('a_guest');   -- guest signed in with phone OTP
select tests.login('a_owner');
select lives_ok(format('select public.set_member_role(%L, %L, %L)', tests.w('a'), tests.u('a_guest'), 'co_host'),
  'the owner makes a (now phone-verified) guest a co-host');
select is((select admin_permissions from public.memberships where wedding_id = tests.w('a') and user_id = tests.u('a_guest')),
  array['setup', 'guests', 'photos', 'sections', 'shagun', 'billing'], 'a new co-owner starts with every admin control');
select tests.login('a_guest');
select is(tests.count_visible('join_links', 'a'), 3::bigint, 'the new co-host can now see the links to display the QR');
select tests.login('a_cohost');
select throws_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_guest')),
  '42501', 'not_allowed', 'a co-host cannot remove another co-host');
select tests.login('a_owner');
select lives_ok(format('select public.remove_member(%L, %L)', tests.w('a'), tests.u('a_guest')),
  'the owner can remove a co-host');

-- Profile --------------------------------------------------------------------------
select tests.login('a_guest_grp');
select lives_ok(format('select public.update_my_profile(%L, %L, %L)', tests.w('a'), ' Priya ', '+919876543210'),
  'a guest updates their own name and phone');
select results_eq('select display_name, phone from public.memberships where user_id = auth.uid()',
  $$values ('Priya'::text, '+919876543210'::text)$$, 'profile saved');

-- Invite parsing ---------------------------------------------------------------------
select tests.login('a_owner');
select lives_ok(format($q$insert into public.parse_jobs (wedding_id, file_key, created_by) values (%L, %L, auth.uid())$q$,
  tests.w('a'), 'w/' || tests.w('a') || '/invites/card.jpg'), 'a host queues an invite for parsing');
select throws_ok(format($q$insert into public.parse_jobs (wedding_id, file_key, created_by, status, result) values (%L, %L, auth.uid(), 'done', '{}')$q$,
  tests.w('a'), 'w/' || tests.w('a') || '/invites/fake.jpg'), '42501', null, 'a host cannot inject a parse result');
select throws_ok(format('select public.confirm_parse_job(%L, %L)', tests.w('a'),
  (select id from public.parse_jobs where file_key like '%card.jpg')),
  '22023', 'job_not_found', 'a parse job cannot be confirmed before it has finished');
select lives_ok(format('select public.confirm_parse_job(%L, %L)', tests.w('a'),
  (select id from public.parse_jobs where file_key like '%invite.pdf')), 'a host confirms a finished parse');
select tests.login('a_guest_grp');
select throws_ok(format('select public.confirm_parse_job(%L, %L)', tests.w('a'),
  (select id from public.parse_jobs where wedding_id = tests.w('a') limit 1)),
  '42501', 'not_host', 'a guest cannot confirm a parse');

-- Function allowance (Rasm: 3)
reset role;
update public.weddings set function_cap = 4 where id = tests.w('a');   -- 3 functions exist already
select tests.login('a_cohost');
select lives_ok(format($q$insert into public.functions (wedding_id, name) values (%L, 'Reception')$q$, tests.w('a')),
  'the last function within the allowance can be added');
select throws_ok(format($q$insert into public.functions (wedding_id, name) values (%L, 'After party')$q$, tests.w('a')),
  '53400', 'function_limit_reached', 'one more is refused once the allowance is used');
select tests.login('a_owner');
select throws_ok(format('update public.weddings set function_cap = null where id = %L', tests.w('a')), '42501', null,
  'an owner cannot lift the function allowance from the app');
reset role;
set local role service_role;
update public.weddings set function_cap = null where id = tests.w('a');
reset role;
select tests.login('a_cohost');
select lives_ok(format($q$insert into public.functions (wedding_id, name) values (%L, 'After party')$q$, tests.w('a')),
  'with an unlimited pack, functions can always be added');

select * from finish();
rollback;
