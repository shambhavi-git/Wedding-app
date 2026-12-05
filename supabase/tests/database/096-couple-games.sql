-- Couple quiz & games (Shahi only): the standard questions, admin curation,
-- one answer per guest, answers kept private, the reveal and the leaderboard,
-- and isolation between weddings.

begin;
set local search_path = public, extensions;
select * from no_plan();
select tests.seed();

create function tests.gq(w text, n text) returns uuid language sql immutable as $$ select tests.id('gq', w || '_' || n) $$;
create function tests.std(w text, k text) returns uuid language sql stable security definer as $$
  select id from public.game_questions where wedding_id = tests.w(w) and standard_key = k
$$;
grant execute on function tests.gq(text, text), tests.std(text, text) to authenticated;

-- The catalogue -----------------------------------------------------------------------
select results_eq($$select kind from public.features where id = 'games'$$, $$values ('section'::text)$$,
  'games is a guest-facing section');
select results_eq($$select array_agg(pack_id) from public.pack_features where feature_id = 'games'$$, $$values (array['shahi']::text[])$$,
  'games is only in the Shahi pack');

-- Locked on Utsav (both weddings start on Utsav) ---------------------------------------
select tests.login('a_owner');
select throws_ok(format('select public.ensure_standard_questions(%L)', tests.w('a')), '42501', 'feature_locked',
  'on Utsav the standard questions cannot be added');
select ok(tests.write_blocked(format($q$insert into public.game_questions (wedding_id, kind, prompt, created_by) values (%L, 'couple', 'Who snores?', auth.uid())$q$, tests.w('a'))),
  'on Utsav an admin cannot add questions');
select throws_ok(format('select public.set_games_revealed(%L, true)', tests.w('a')), '42501', 'feature_locked',
  'nor reveal answers');
select tests.login('a_guest');
select throws_ok(format('select * from public.game_board(%L)', tests.w('a')), '42501', 'feature_locked',
  'on Utsav a guest cannot open the games');
select is(tests.count_visible('game_questions', 'a'), 0::bigint, 'nor read the questions');
select ok(tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.gq('a', 'trivia'))),
  'nor answer');

-- Wedding a moves to Shahi; b stays on Utsav.
reset role;
update public.weddings set pack_id = 'shahi' where id = tests.w('a');

-- Standard questions -------------------------------------------------------------------
select tests.login('a_guest');
select throws_ok(format('select public.ensure_standard_questions(%L)', tests.w('a')), '42501', 'not_allowed',
  'a guest cannot add the standard questions');
select tests.login('a_cohost2');
select throws_ok(format('select public.ensure_standard_questions(%L)', tests.w('a')), '42501', 'not_allowed',
  'an admin without the itinerary (setup) control cannot either');

-- The seed already made a settings row; start from a wedding that never opened games.
reset role;
delete from public.game_settings where wedding_id = tests.w('a');
select tests.login('a_cohost');
select is(public.ensure_standard_questions(tests.w('a')), 15, 'the first time, 15 standard questions are added');
select is(public.ensure_standard_questions(tests.w('a')), 0, 'opening the page again adds nothing');
select is(tests.count_visible('game_questions', 'a'), 17::bigint, 'with the 2 already there, 17 questions');
select is((select prompt_hi from public.game_questions where standard_key = 'kharcheela'), 'कौन ज़्यादा खर्चीला है?',
  'standard questions carry Hindi');
select is((select kind from public.game_questions where standard_key = 'kharcheela'), 'couple', 'and are "who is more likely" questions');

select lives_ok(format('delete from public.game_questions where wedding_id = %L and standard_key in (%L, %L)', tests.w('a'), 'kharcheela', 'remote'),
  'an admin removes two standard questions');
select is(public.ensure_standard_questions(tests.w('a')), 0, 'removed standard questions do not come back by themselves');
select is(public.ensure_standard_questions(tests.w('a'), true), 2, 'bringing back the standard set restores just the missing two');
select ok((select sort from public.game_questions where standard_key = 'kharcheela') > (select max(sort) from public.game_questions where standard_key = 'strict'),
  'restored questions go at the end');

-- Curating ------------------------------------------------------------------------------
select lives_ok(format($q$insert into public.game_questions (wedding_id, id, kind, prompt, options, correct, created_by)
  values (%L, %L, 'trivia', '  Who proposed where?  ', '{" Paris ",Goa,Jaipur}', 2, auth.uid())$q$, tests.w('a'), tests.gq('a', 'own')),
  'an admin adds their own trivia question with the right answer');
select results_eq(format('select prompt, options from public.game_questions where id = %L', tests.gq('a', 'own')),
  $$values ('Who proposed where?'::text, array['Paris', 'Goa', 'Jaipur']::text[])$$, 'wording and options are trimmed');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, options, created_by) values (%L, 'trivia', 'x', '{One}', auth.uid())$q$, tests.w('a')),
  '23514', null, 'trivia needs at least two options');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, options, created_by) values (%L, 'trivia', 'x', '{a,b,c,d,e}', auth.uid())$q$, tests.w('a')),
  '23514', null, 'and at most four');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, options, created_by) values (%L, 'couple', 'x', '{a,b}', auth.uid())$q$, tests.w('a')),
  '23514', null, 'a "who is more likely" question has no options of its own (it is the couple)');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, options, correct, created_by) values (%L, 'trivia', 'x', '{a,b}', 2, auth.uid())$q$, tests.w('a')),
  '22023', 'invalid_choice', 'the right answer must be one of the options');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, options, created_by) values (%L, 'trivia', 'x', '{a,"  "}', auth.uid())$q$, tests.w('a')),
  '22023', 'invalid_option', 'options cannot be blank');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, created_by) values (%L, 'couple', 'x', %L)$q$, tests.w('a'), tests.u('a_owner')),
  '42501', null, 'nobody adds a question in someone else''s name');
select lives_ok(format($q$select public.reorder_game_questions(%L, array[%L, %L, %L]::uuid[])$q$, tests.w('a'), tests.gq('a', 'own'), tests.gq('a', 'couple'), tests.gq('a', 'trivia')),
  'an admin reorders questions');
select is((select id from public.game_questions where wedding_id = tests.w('a') order by sort, created_at limit 1), tests.gq('a', 'own'),
  'the new order holds');
select ok(not tests.write_blocked(format($q$update public.game_questions set prompt = 'Who spends more on shoes?' where id = %L$q$, tests.std('a', 'kharcheela'))),
  'an admin edits a standard question''s wording');
select is((select prompt_hi from public.game_questions where standard_key = 'kharcheela'), null,
  'new English wording without Hindi: Hindi readers see the new wording, not the old Hindi');
select throws_ok(format($q$update public.game_questions set kind = 'trivia' where id = %L$q$, tests.std('a', 'kharcheela')),
  '42501', null, 'the kind of question cannot be changed');

select tests.login('a_cohost2');
select ok(tests.write_blocked(format($q$update public.game_questions set prompt = 'x' where wedding_id = %L$q$, tests.w('a'))),
  'an admin without the setup control cannot edit questions');
select ok(tests.write_blocked(format($q$delete from public.game_questions where wedding_id = %L$q$, tests.w('a'))),
  'nor remove them');

-- Playing -------------------------------------------------------------------------------
select tests.login('a_guest');
select is(tests.count_visible('game_questions', 'a'), 18::bigint, 'on Shahi a guest reads every question');
select throws_ok('select correct from public.game_questions', '42501', null,
  'a guest cannot read the right answers directly');
select ok((select bool_and(correct is null) from public.game_board(tests.w('a'))), 'nor through the board before the reveal');
select ok((select counts is null and total is null from public.game_board(tests.w('a')) where id = tests.gq('a', 'own')),
  'votes of a question you have not answered stay hidden (no peeking)');
select results_eq(format('select my_choice, counts, total from public.game_board(%L) where id = %L', tests.w('a'), tests.gq('a', 'couple')),
  $$values (0, array[1, 0], 1)$$, 'a question you answered shows your choice and the votes');

select lives_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 2)$q$, tests.w('a'), tests.gq('a', 'own')),
  'a guest answers the trivia question');
select throws_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.gq('a', 'own')),
  '23505', null, 'one answer per guest per question');
select ok(tests.write_blocked(format($q$update public.game_answers set choice = 0 where wedding_id = %L$q$, tests.w('a'))),
  'an answer cannot be changed');
select ok(tests.write_blocked(format($q$delete from public.game_answers where wedding_id = %L$q$, tests.w('a'))),
  'or taken back');
select throws_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 3)$q$, tests.w('a'), tests.gq('a', 'trivia')),
  '22023', 'invalid_choice', 'a choice outside the options is refused');
select throws_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 2)$q$, tests.w('a'), tests.std('a', 'dancer')),
  '22023', 'invalid_choice', 'a "who is more likely" answer is one of the two');
select throws_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, %L, 0)$q$, tests.w('a'), tests.std('a', 'dancer'), tests.u('a_guest_grp')),
  '42501', null, 'nobody answers for someone else');
select ok(not tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.gq('a', 'trivia'))),
  'a guest answers another question (wrong answer)');

select tests.login('a_guest_grp');
select ok(not tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 1)$q$, tests.w('a'), tests.gq('a', 'couple'))),
  'another guest answers the couple question');
select ok(not tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 1)$q$, tests.w('a'), tests.gq('a', 'trivia'))),
  'and gets the trivia right');
select is((select count(*)::int from public.game_answers), 2, 'a guest sees only their own answers');
select is((select count(*)::int from public.game_answers where user_id <> auth.uid()), 0, 'never anyone else''s');
select results_eq(format('select counts, total from public.game_board(%L) where id = %L', tests.w('a'), tests.gq('a', 'couple')),
  $$values (array[1, 1], 2)$$, 'the board shows how everyone voted, as counts only');
select throws_ok(format('select * from public.game_leaderboard(%L)', tests.w('a')), '42501', 'not_revealed',
  'no leaderboard for guests before the reveal');

select tests.login('a_owner');
select ok((select count(*) from public.game_leaderboard(tests.w('a'))) = 2, 'an admin previews the leaderboard');
select is((select correct from public.game_board(tests.w('a')) where id = tests.gq('a', 'own')), 2, 'and sees the right answers');
select is(tests.count_visible('game_answers', 'a'), 0::bigint, 'even admins never read individual answers');

-- Changing an answered question
select throws_ok(format($q$update public.game_questions set options = '{Paris,Goa,Delhi}' where id = %L$q$, tests.gq('a', 'own')),
  '22023', 'question_answered', 'options are fixed once a guest has answered');
select ok(not tests.write_blocked(format($q$update public.game_questions set correct = 1 where id = %L$q$, tests.gq('a', 'own'))),
  'the right answer can still be set or corrected');
select ok(not tests.write_blocked(format($q$update public.game_questions set correct = 2 where id = %L$q$, tests.gq('a', 'own'))),
  'and put back');

-- The reveal ------------------------------------------------------------------------------
select tests.login('a_guest');
select throws_ok(format('select public.set_games_revealed(%L, true)', tests.w('a')), '42501', 'not_allowed', 'a guest cannot reveal');
select tests.login('a_cohost');
select lives_ok(format('select public.set_games_revealed(%L, true)', tests.w('a')), 'an admin reveals the answers');
select tests.login('a_guest');
select is((select correct from public.game_board(tests.w('a')) where id = tests.gq('a', 'own')), 2, 'after the reveal guests see the right answers');
select ok((select counts is not null from public.game_board(tests.w('a')) where id = tests.std('a', 'cook')),
  'and the votes of every question');
select results_eq(format('select rank, name, score, is_me from public.game_leaderboard(%L)', tests.w('a')),
  $$values (1, 'Family guest a'::text, 1, false), (1, 'Guest a'::text, 1, true)$$,
  'the leaderboard ranks guests by right answers and marks you');
select ok(tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.std('a', 'cook'))),
  'no answering once the answers are out');
select results_eq(format('select rank, name from public.game_leaderboard(%L, 1)', tests.w('a')),
  $$values (1, 'Family guest a'::text), (1, 'Guest a'::text)$$, 'your own row is added when you are outside the top');
select tests.login('a_cohost');
select lives_ok(format('select public.set_games_revealed(%L, false)', tests.w('a')), 'an admin hides the answers again');
select tests.login('a_guest');
select ok(not tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.std('a', 'cook'))),
  'and guests can play again');

-- Switching the section off -------------------------------------------------------------
select tests.login('a_owner');
select lives_ok(format('select public.set_feature_enabled(%L, %L, false)', tests.w('a'), 'games'), 'the owner switches games off');
select tests.login('a_guest');
select is(tests.count_visible('game_questions', 'a'), 0::bigint, 'guests no longer read questions');
select throws_ok(format('select * from public.game_board(%L)', tests.w('a')), '42501', 'feature_locked', 'nor open the board');
select ok(tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.std('a', 'wakes'))),
  'nor answer');
select tests.login('a_cohost');
select ok((select count(*) from public.game_board(tests.w('a'))) = 18, 'admins still prepare the game while it is off');
select tests.login('a_owner');
select lives_ok(format('select public.set_feature_enabled(%L, %L, true)', tests.w('a'), 'games'), 'and switches it back on');

-- Starting over ---------------------------------------------------------------------------
select tests.login('a_cohost2');
select throws_ok(format('select public.clear_game_answers(%L)', tests.w('a')), '42501', 'not_allowed', 'an admin without setup cannot clear answers');
select tests.login('a_owner');
select is(public.clear_game_answers(tests.w('a')), 6, 'the owner clears every answer (after trying it out)');
select tests.login('a_guest');
select is((select count(*)::int from public.game_answers), 0, 'the guest''s answers are gone');

-- Isolation between weddings -------------------------------------------------------------
select tests.login('a_owner');
select throws_ok(format('select * from public.game_board(%L)', tests.w('b')), '42501', 'not_member', 'an admin of a cannot open the games of b');
select throws_ok(format('select * from public.game_leaderboard(%L)', tests.w('b')), '42501', null, 'nor its leaderboard');
select throws_ok(format('select public.ensure_standard_questions(%L)', tests.w('b')), '42501', 'not_allowed', 'nor add questions to b');
select throws_ok(format('select public.clear_game_answers(%L)', tests.w('b')), '42501', 'not_allowed', 'nor clear b''s answers');
select lives_ok(format($q$select public.reorder_game_questions(%L, array[%L]::uuid[])$q$, tests.w('a'), tests.gq('b', 'couple')),
  'reordering with a question of b does nothing');
reset role;
select is((select sort from public.game_questions where id = tests.gq('b', 'couple')), 1, 'b''s question kept its place');
select tests.login('b_guest');
select is(tests.count_visible('game_questions', 'a'), 0::bigint, 'a guest of b sees no question of a');
select ok(tests.write_blocked(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, auth.uid(), 0)$q$, tests.w('a'), tests.gq('a', 'couple'))),
  'nor answers in a');
select tests.login('a_removed');
select throws_ok(format('select * from public.game_board(%L)', tests.w('a')), '42501', 'not_member', 'a removed guest cannot play');
select tests.login('outsider');
select throws_ok(format('select * from public.game_board(%L)', tests.w('a')), '42501', 'not_member', 'nor can a stranger');
reset role;
select throws_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, %L, 0)$q$, tests.w('a'), tests.gq('b', 'couple'), tests.u('a_guest')),
  '23503', null, 'an answer in wedding a cannot point at a question of wedding b');
select throws_ok(format($q$insert into public.game_answers (wedding_id, question_id, user_id, choice) values (%L, %L, %L, 0)$q$, tests.w('a'), tests.gq('a', 'couple'), tests.u('b_guest')),
  '23503', null, 'a guest of b cannot have an answer in a');

-- At most 50 questions per wedding.
select tests.login('a_owner');
select throws_ok(format($q$insert into public.game_questions (wedding_id, kind, prompt, created_by) select %L, 'couple', 'Q' || n, auth.uid() from generate_series(1, 40) n$q$, tests.w('a')),
  '53400', 'game_limit_reached', 'a wedding holds at most 50 questions');

select tests.login_anon();
select throws_ok(format('select * from public.game_board(%L)', tests.w('a')), '42501', null, 'no session: no games');

select * from finish();
rollback;
