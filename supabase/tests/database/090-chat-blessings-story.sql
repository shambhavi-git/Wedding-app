-- Chat (Shahi), blessings (Utsav+), our story couple photos (Utsav+), and making
-- admins from the guest list.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

create function tests.room(w text, kind text) returns uuid language sql stable security definer as $$
  select id from public.chat_rooms where wedding_id = tests.w(w) and chat_rooms.kind = room.kind
$$;
grant execute on function tests.room(text, text) to authenticated;

-- Chat ---------------------------------------------------------------------------------
select is((select count(*)::int from public.chat_rooms where kind in ('announcements', 'admins')), 4,
  'every wedding has its own Announcements and Admins rooms');

-- Wedding a moves to Shahi; b stays on Utsav.
update public.weddings set pack_id = 'shahi' where id = tests.w('a');

select tests.login('a_guest');
select set_eq('select name from public.chat_rooms', $$values ('Announcements'), ('Cousins')$$,
  'a guest sees Announcements and the groups they are in, never the Admins room');
select is((select count(*)::int from public.chat_messages), 2, 'and only the messages of those rooms');
select tests.login('a_guest_grp');
select set_eq('select name from public.chat_rooms', $$values ('Announcements')$$, 'a guest outside a group does not see it');
select is((select count(*)::int from public.chat_messages), 1, 'nor its messages');
select tests.login('a_cohost2');
select set_eq('select name from public.chat_rooms', $$values ('Announcements'), ('Admins')$$, 'an admin sees Announcements and Admins');
select tests.login('a_owner');
select set_eq('select name from public.chat_rooms', $$values ('Announcements'), ('Admins'), ('Cousins')$$, 'the owner also sees groups they are in');
select tests.login('a_removed');
select is((select count(*)::int from public.chat_rooms), 0, 'a removed guest sees no chat');
select tests.login('b_owner');
select is((select count(*)::int from public.chat_rooms), 0, 'chat is off on Utsav (and nothing of wedding a shows)');
select throws_ok(format('select public.create_chat_group(%L, %L, null)', tests.w('b'), 'Friends'),
  '42501', 'not_host', 'groups cannot be made without the chat pack');

-- Posting rules
select tests.login('a_guest');
select throws_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, auth.uid(), '', 'hi all')$q$,
  tests.w('a'), tests.room('a', 'announcements')), '42501', null, 'guests cannot post in Announcements while it is admin-only');
select throws_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, auth.uid(), '', 'hi')$q$,
  tests.w('a'), tests.room('a', 'admins')), '42501', null, 'guests cannot post in the Admins room');
select lives_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, auth.uid(), 'Owner a', 'On my way')$q$,
  tests.w('a'), tests.id('room', 'a_cousins')), 'a guest posts in their group');
select is((select sender_name from public.chat_messages where body = 'On my way'), 'Guest a',
  'the sender name always comes from the guest list, never from the client');
select throws_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, %L, '', 'forged')$q$,
  tests.w('a'), tests.id('room', 'a_cousins'), tests.u('a_owner')), '42501', null, 'nobody posts as someone else');
select tests.login('a_guest_grp');
select throws_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, auth.uid(), '', 'let me in')$q$,
  tests.w('a'), tests.id('room', 'a_cousins')), '42501', null, 'nobody posts in a group they are not in');
select throws_ok(format('select public.set_announcements_posting(%L, %L)', tests.w('a'), 'everyone'),
  '42501', 'not_host', 'a guest cannot open Announcements');
select tests.login('a_cohost2');
select lives_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, auth.uid(), '', 'Mehendi at 4')$q$,
  tests.w('a'), tests.room('a', 'announcements')), 'any admin posts announcements');
select lives_ok(format('select public.set_announcements_posting(%L, %L)', tests.w('a'), 'everyone'), 'an admin opens Announcements to everyone');
select tests.login('a_guest_grp');
select lives_ok(format($q$insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body) values (%L, %L, auth.uid(), '', 'Congratulations!')$q$,
  tests.w('a'), tests.room('a', 'announcements')), 'then guests can post there');

-- Groups
select tests.login('a_guest');
select throws_ok(format('select public.create_chat_group(%L, %L, %L)', tests.w('a'), 'Mine', array[tests.u('a_guest_grp')]),
  '42501', 'not_host', 'guests cannot make groups');
select tests.login('a_cohost2');
create temp table g on commit drop as
  select public.create_chat_group(tests.w('a'), '  Bride''s friends ', array[tests.u('a_guest_grp'), tests.u('b_guest'), tests.u('a_removed')]) as id;
grant select on g to public;
select is((select name from public.chat_rooms where id = (select id from g)), 'Bride''s friends', 'any admin makes a group');
select set_eq(format('select user_id from public.chat_members where room_id = %L', (select id from g)),
  format('values (%L::uuid), (%L::uuid)', tests.u('a_cohost2'), tests.u('a_guest_grp')),
  'the group has its maker and the chosen guests - never removed guests or people of another wedding');
select lives_ok(format('select public.set_chat_group_members(%L, %L, %L, %L)', tests.w('a'), (select id from g),
  array[tests.u('a_guest')], array[tests.u('a_guest_grp')]), 'an admin adds and removes people');
select tests.login('a_guest_grp');
select is((select count(*)::int from public.chat_rooms where id = (select id from g)), 0, 'someone removed from a group no longer sees it');
select tests.login('a_cohost2');
select throws_ok(format('select public.set_chat_group_members(%L, %L, %L, null)', tests.w('a'), tests.room('a', 'admins'), array[tests.u('a_guest')]),
  '42501', 'not_host', 'nobody adds guests to the Admins room');

-- Removing messages
select tests.login('a_guest');
select throws_ok(format('select public.remove_chat_message(%L, (select id from public.chat_messages where body = %L))', tests.w('a'), 'Mehendi at 4'),
  '42501', 'not_host', 'guests cannot remove messages');
select tests.login('a_cohost2');
select lives_ok(format('select public.remove_chat_message(%L, (select id from public.chat_messages where body = %L))', tests.w('a'), 'Congratulations!'),
  'an admin removes a message');
select tests.login('a_guest');
select is((select count(*)::int from public.chat_messages where body = 'Congratulations!'), 0, 'a removed message disappears for everyone');

-- Drafts: hosts can try chat before paying
select tests.login('outsider');
create temp table draft on commit drop as select public.create_wedding('Draft wedding', 'rajputana', 'Host') as id;
grant select on draft to public;
select is((select count(*)::int from public.chat_rooms where wedding_id = (select id from draft)), 2,
  'a new wedding''s host sees its chat rooms while setting up');

-- Blessings --------------------------------------------------------------------------
select tests.login('b_guest_grp');
select lives_ok(format($q$insert into public.blessings (wedding_id, sender_id, sender_name, body) values (%L, auth.uid(), 'The Couple', 'Happy forever')$q$, tests.w('b')),
  'a guest sends a blessing');
select is((select count(*)::int from public.blessings), 1, 'a guest sees only their own blessings');
select is((select sender_name from public.blessings), 'Family guest b', 'blessings carry the guest''s own name');
select tests.login('b_cohost');
select is((select count(*)::int from public.blessings), 0, 'co-owners never read blessings');
select throws_ok(format('select public.mark_blessings_read(%L)', tests.w('b')), '42501', 'not_owner', 'nor mark them read');
select tests.login('b_owner');
select is((select count(*)::int from public.blessings where read_at is null), 2, 'only the main owner reads them');
select lives_ok(format('select public.mark_blessings_read(%L)', tests.w('b')), 'the owner marks them read');
select is((select count(*)::int from public.blessings where read_at is null), 0, 'and they are read');
select tests.login('b_removed');
select throws_ok(format($q$insert into public.blessings (wedding_id, sender_id, sender_name, body) values (%L, auth.uid(), '', 'x')$q$, tests.w('b')),
  '42501', null, 'removed guests cannot send blessings');
select tests.login('b_guest');
select lives_ok(format($q$insert into public.blessings (wedding_id, sender_id, sender_name, body) select %L, auth.uid(), '', 'Blessing ' || n from generate_series(1, 19) n$q$, tests.w('b')),
  'a guest may send up to 20 blessings');
select throws_ok(format($q$insert into public.blessings (wedding_id, sender_id, sender_name, body) values (%L, auth.uid(), '', 'one more')$q$, tests.w('b')),
  '53400', 'limit_reached', 'but not more (no spam)');
reset role;
update public.weddings set pack_id = 'shagun' where id = tests.w('b');
select tests.login('b_guest_grp');
select throws_ok(format($q$insert into public.blessings (wedding_id, sender_id, sender_name, body) values (%L, auth.uid(), '', 'x')$q$, tests.w('b')),
  '42501', null, 'blessings are not part of Rasm');

-- Our story ------------------------------------------------------------------------
select tests.login('b_guest');
select is((select count(*)::int from public.couple_photos), 0, 'Rasm guests do not get the couple story');
select tests.login('a_guest');
select is((select count(*)::int from public.couple_photos), 1, 'guests see only finished couple photos');
select tests.login('a_cohost2');
select throws_ok(format($q$insert into public.couple_photos (wedding_id, id, storage_key, created_by) values (%L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('cp', 'x'), 'w/' || tests.w('a') || '/c/' || tests.id('cp', 'x') || '.jpg'), '42501', null,
  'an admin without the setup permission cannot add couple photos');
select tests.login('a_cohost');
select throws_ok(format($q$insert into public.couple_photos (wedding_id, id, storage_key, created_by) values (%L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('cp', 'y'), 'w/' || tests.w('b') || '/c/' || tests.id('cp', 'y') || '.jpg'), '23514', null,
  'a couple photo is always stored under its own wedding');
select lives_ok(format($q$insert into public.couple_photos (wedding_id, id, storage_key, created_by)
  select %L, i, 'w/' || %L || '/c/' || i || '.jpg', auth.uid() from (select gen_random_uuid() as i from generate_series(1, 10)) s$q$, tests.w('a'), tests.w('a')),
  'admins add couple photos (up to 12)');
select throws_ok(format($q$insert into public.couple_photos (wedding_id, id, storage_key, created_by) values (%L, %L, %L, auth.uid())$q$,
  tests.w('a'), tests.id('cp', 'z'), 'w/' || tests.w('a') || '/c/' || tests.id('cp', 'z') || '.jpg'), '53400', 'limit_reached',
  'but not a 13th');
select lives_ok(format($q$update public.couple_photos set status = 'live', sort = 3 where wedding_id = %L$q$, tests.w('a')), 'admins publish and reorder them');
select tests.login('a_guest');
select is((select count(*)::int from public.couple_photos), 12, 'and guests see them');

-- Making admins from the guest list ---------------------------------------------------
select tests.login('a_cohost');
select throws_ok(format('select public.invite_admin(%L, %L)', tests.w('a'), tests.u('a_guest')), '42501', 'not_owner',
  'only the main owner makes admins');
select tests.login('a_owner');
select is(public.invite_admin(tests.w('a'), tests.u('a_guest')), 'invited',
  'a guest who joined with just a name is invited (they must confirm an email first)');
select throws_ok(format('select public.invite_admin(%L, %L)', tests.w('a'), tests.u('b_guest')), '22023', 'member_not_found',
  'nobody from another wedding');
select throws_ok(format('select public.invite_admin(%L, %L)', tests.w('a'), tests.u('a_cohost')), '22023', 'member_not_found',
  'admins are already admins');
select tests.login('a_guest');
select throws_ok(format('select public.accept_admin_invite(%L)', tests.w('a')), '42501', 'host_sign_in_required',
  'the invite cannot be accepted without a confirmed email');
reset role;
update auth.users set is_anonymous = false where id = tests.u('a_guest');
select tests.login('a_guest');
select lives_ok(format('select public.accept_admin_invite(%L)', tests.w('a')), 'after confirming an email, they accept');
select is((select role || ':' || array_length(admin_permissions, 1) from public.memberships where user_id = tests.u('a_guest') and wedding_id = tests.w('a')),
  'co_host:6', 'and become a co-owner with every control (the owner can change them)');
select tests.login('a_fnguest');
select throws_ok(format('select public.accept_admin_invite(%L)', tests.w('a')), '42501', 'host_sign_in_required',
  'nobody can accept an invite they were not given');
reset role;
update auth.users set is_anonymous = false where id = tests.u('a_fnguest');
select tests.login('a_fnguest');
select throws_ok(format('select public.accept_admin_invite(%L)', tests.w('a')), '22023', 'no_admin_invite',
  'not even with a confirmed email');
reset role;
update public.weddings set co_host_cap = 3 where id = tests.w('a');
select tests.login('a_owner');
select throws_ok(format('select public.invite_admin(%L, %L)', tests.w('a'), tests.u('a_fnguest')), '53400', 'co_host_limit_reached',
  'the co-owner limit counts admins added on top of the main owner');
reset role;
update public.weddings set co_host_cap = 10 where id = tests.w('a');
select tests.login('a_owner');
select is(public.invite_admin(tests.w('a'), tests.u('a_fnguest')), 'made_admin', 'someone with a confirmed email becomes an admin at once');

-- Rooms (Shahi) -------------------------------------------------------------------------
select tests.login('b_owner');
select throws_ok(format('select public.set_member_stay(%L, %L, %L, %L, null)', tests.w('b'), tests.u('b_guest'), 'Lake Palace', '214'),
  '42501', 'feature_locked', 'rooms are part of Shahi');
select tests.login('a_cohost2');
select throws_ok(format('select public.set_member_stay(%L, %L, %L, %L, null)', tests.w('a'), tests.u('a_guest_grp'), 'Lake Palace', '214'),
  '42501', 'not_host', 'an admin without guest controls cannot assign rooms');
select tests.login('a_cohost');
select lives_ok(format('select public.set_member_stay(%L, %L, %L, %L, %L)', tests.w('a'), tests.u('a_guest_grp'), ' Lake Palace ', '214', 'Check-in from 2 pm'),
  'an admin with guest controls assigns a room');
select throws_ok(format('select public.set_member_stay(%L, %L, %L, %L, null)', tests.w('a'), tests.u('b_guest'), 'Lake Palace', '1'),
  '22023', 'member_not_found', 'never to someone from another wedding');
select tests.login('a_guest_grp');
select is((select stay_place || ' / ' || stay_room from public.memberships where wedding_id = tests.w('a') and user_id = auth.uid()),
  'Lake Palace / 214', 'the guest sees their own room');
select is((select count(*)::int from public.memberships where wedding_id = tests.w('a') and stay_room is not null and user_id <> auth.uid()), 0,
  'and nobody else''s');
select ok(tests.write_blocked(format($q$update public.memberships set stay_room = '999' where wedding_id = %L and user_id = auth.uid()$q$, tests.w('a'))),
  'guests cannot change their own room');

-- Hashtag and designed initials -------------------------------------------------------
select tests.login('a_cohost');
select lives_ok(format($q$update public.weddings set hashtag = '#AshaKiVikram', tagline = 'Two hearts, one forever', monogram_key = 'w/' || id || '/brand/monogram.png' where id = %L$q$, tests.w('a')),
  'admins save the couple''s hashtag and designed initials');
select throws_ok(format($q$update public.weddings set hashtag = 'no hash here' where id = %L$q$, tests.w('a')), '23514', null,
  'a hashtag must look like one');
select throws_ok(format($q$update public.weddings set monogram_key = 'w/' || %L || '/brand/monogram.png' where id = %L$q$, tests.w('b'), tests.w('a')), '23514', null,
  'the initials file always belongs to its own wedding');
select tests.login('a_guest_grp');
select ok(tests.write_blocked(format($q$update public.weddings set hashtag = '#Hacked' where id = %L$q$, tests.w('a'))), 'guests cannot change it');

select * from finish();
rollback;
