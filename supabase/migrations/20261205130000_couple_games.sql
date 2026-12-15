-- =============================================================================
-- Couple quiz & games (Shahi). Owner decision 2026-12-05.
--
--   * "Who's more likely?" questions: guests tap one of the couple (couple_one
--     = choice 0, couple_two = choice 1). The admin may set the couple's own
--     answer; guests who match it score a point.
--   * Trivia: 2-4 options with the right answer set by the admin.
--   * A starter set of 15 standard questions (English + Hindi) is added the
--     first time an admin opens the games page; admins keep, edit, remove,
--     reorder or bring them back, and add their own.
--   * One answer per guest per question, never changed. Guests never read other
--     people's answers: percentages come from game_board(), and the right
--     answers and the leaderboard only once the admin reveals them.
-- =============================================================================

insert into public.features (id, kind, name, description, sort) values
  ('games', 'section', 'Couple quiz & games', 'Who is more kharcheela? Fun questions about the two of you, with a leaderboard', 59);
insert into public.pack_features (pack_id, feature_id) values ('shahi', 'games');

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table public.game_questions (
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  id           uuid not null default gen_random_uuid(),
  kind         text not null check (kind in ('couple', 'trivia')),
  prompt       text not null check (char_length(btrim(prompt)) between 1 and 200),
  prompt_hi    text check (char_length(btrim(prompt_hi)) between 1 and 200),
  options      text[] not null default '{}',
  correct      integer check (correct >= 0),
  standard_key text check (standard_key ~ '^[a-z_]{2,30}$'),
  sort         integer not null default 0,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (wedding_id, id),
  unique (wedding_id, standard_key),
  check ((kind = 'couple' and cardinality(options) = 0) or (kind = 'trivia' and cardinality(options) between 2 and 4))
);
create index game_questions_sort on public.game_questions (wedding_id, sort);

create table public.game_answers (
  wedding_id  uuid not null,
  question_id uuid not null,
  user_id     uuid not null,
  choice      integer not null check (choice between 0 and 3),
  created_at  timestamptz not null default now(),
  primary key (wedding_id, question_id, user_id),
  foreign key (wedding_id) references public.weddings (id) on delete cascade,
  foreign key (wedding_id, question_id) references public.game_questions (wedding_id, id) on delete cascade,
  foreign key (wedding_id, user_id) references public.memberships (wedding_id, user_id) on delete cascade
);
create index game_answers_user on public.game_answers (wedding_id, user_id);

create table public.game_settings (
  wedding_id     uuid primary key references public.weddings (id) on delete cascade,
  revealed_at    timestamptz,
  standard_added timestamptz not null default now(),
  updated_by     uuid references auth.users (id) on delete set null,
  updated_at     timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Does the wedding's pack include games (whether or not it is switched on)?
create function private.games_included(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.weddings wd
    join public.pack_features pf on pf.pack_id = wd.pack_id and pf.feature_id = 'games'
    where wd.id = w
  );
$$;

create function private.games_revealed(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_settings where wedding_id = w and revealed_at is not null);
$$;

-- May the current user play (and read questions)?
create function private.games_playable(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_member(w) and private.feature_live(w, 'games');
$$;

-- The starter set. Keys are stable: removing one and restoring brings it back.
create function private.standard_game_questions()
returns table (key text, prompt text, prompt_hi text, sort integer)
language sql immutable set search_path = '' as $$
  values
    ('kharcheela', 'Who is more kharcheela (spends more money)?', 'कौन ज़्यादा खर्चीला है?', 10),
    ('ready',      'Who takes longer to get ready?',              'तैयार होने में ज़्यादा समय कौन लगाता है?', 20),
    ('iloveyou',   'Who said "I love you" first?',                'पहले "आई लव यू" किसने कहा?', 30),
    ('dancer',     'Who is the better dancer?',                   'बेहतर डांसर कौन है?', 40),
    ('vidaai',     'Who will cry more at the vidaai?',            'विदाई पर ज़्यादा कौन रोएगा?', 50),
    ('wakes',      'Who wakes up later?',                         'देर से कौन उठता है?', 60),
    ('foodie',     'Who is the bigger foodie?',                   'ज़्यादा खाने का शौक़ीन कौन है?', 70),
    ('late',       'Who is always running late?',                 'हमेशा देर से कौन पहुँचता है?', 80),
    ('sorry',      'Who says sorry first after a fight?',         'झगड़े के बाद पहले सॉरी कौन बोलता है?', 90),
    ('remote',     'Who rules the TV remote?',                    'टीवी का रिमोट किसके हाथ में रहता है?', 100),
    ('phone',      'Who is always on the phone?',                 'हमेशा फ़ोन पर कौन रहता है?', 110),
    ('cook',       'Who is the better cook?',                     'बेहतर खाना कौन बनाता है?', 120),
    ('lost',       'Who gets lost more often?',                   'रास्ता ज़्यादा कौन भटकता है?', 130),
    ('romantic',   'Who is more romantic?',                       'ज़्यादा रोमांटिक कौन है?', 140),
    ('strict',     'Who will be the stricter parent?',            'ज़्यादा सख़्त माता-पिता कौन बनेगा?', 150);
$$;

-- -----------------------------------------------------------------------------
-- Guards
-- -----------------------------------------------------------------------------

create function private.game_questions_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  opt text;
begin
  new.prompt := btrim(new.prompt);
  new.prompt_hi := nullif(btrim(new.prompt_hi), '');
  new.options := coalesce(array(select btrim(o) from unnest(new.options) o), '{}');
  foreach opt in array new.options loop
    if char_length(opt) not between 1 and 80 then
      raise exception 'invalid_option' using errcode = '22023';
    end if;
  end loop;
  n := case when new.kind = 'couple' then 2 else cardinality(new.options) end;
  if new.correct is not null and new.correct >= n then
    raise exception 'invalid_choice' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    if (select count(*) from public.game_questions where wedding_id = new.wedding_id) >= 50 then
      raise exception 'game_limit_reached' using errcode = '53400';
    end if;
  else
    if new.kind is distinct from old.kind or new.standard_key is distinct from old.standard_key
       or new.wedding_id is distinct from old.wedding_id or new.id is distinct from old.id then
      raise exception 'protected_column' using errcode = '42501';
    end if;
    -- Answers are option numbers, so options are fixed once anyone has answered.
    if new.options is distinct from old.options and exists (
      select 1 from public.game_answers a where a.wedding_id = old.wedding_id and a.question_id = old.id
    ) then
      raise exception 'question_answered' using errcode = '22023';
    end if;
    -- New English wording without new Hindi: Hindi readers see the new English.
    if new.prompt is distinct from old.prompt and new.prompt_hi is not distinct from old.prompt_hi then
      new.prompt_hi := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger game_questions_guard before insert or update on public.game_questions
  for each row execute function private.game_questions_guard();

create function private.game_answers_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q public.game_questions%rowtype;
begin
  select * into q from public.game_questions where wedding_id = new.wedding_id and id = new.question_id;
  if found and new.choice >= (case when q.kind = 'couple' then 2 else cardinality(q.options) end) then
    raise exception 'invalid_choice' using errcode = '22023';
  end if;
  new.created_at := now();
  return new;
end;
$$;
create trigger game_answers_guard before insert on public.game_answers
  for each row execute function private.game_answers_guard();

-- -----------------------------------------------------------------------------
-- Row level security
-- -----------------------------------------------------------------------------

alter table public.game_questions enable row level security;
alter table public.game_answers enable row level security;
alter table public.game_settings enable row level security;

create policy game_questions_select on public.game_questions for select to authenticated
  using (private.is_host(wedding_id) or private.games_playable(wedding_id));
create policy game_questions_insert on public.game_questions for insert to authenticated
  with check (private.can(wedding_id, 'setup') and private.games_included(wedding_id) and created_by = (select auth.uid()));
create policy game_questions_update on public.game_questions for update to authenticated
  using (private.can(wedding_id, 'setup') and private.games_included(wedding_id))
  with check (private.can(wedding_id, 'setup') and private.games_included(wedding_id));
create policy game_questions_delete on public.game_questions for delete to authenticated
  using (private.can(wedding_id, 'setup') and private.games_included(wedding_id));

-- Only your own answers; everyone else's are counted by game_board().
create policy game_answers_select on public.game_answers for select to authenticated
  using (user_id = (select auth.uid()) and private.is_member(wedding_id));
create policy game_answers_insert on public.game_answers for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.games_playable(wedding_id)
    and not private.games_revealed(wedding_id)
  );

create policy game_settings_select on public.game_settings for select to authenticated
  using (private.is_host(wedding_id) or private.games_playable(wedding_id));

-- -----------------------------------------------------------------------------
-- Admin functions
-- -----------------------------------------------------------------------------

create function private.require_games_admin(w uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not private.can(w, 'setup') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not private.games_included(w) then
    raise exception 'feature_locked' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- Adds the starter set the first time (p_restore: bring back removed ones).
-- Returns how many questions were added.
create function public.ensure_standard_questions(p_wedding_id uuid, p_restore boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_games_admin(p_wedding_id);
  room integer;
  added integer;
  base integer;
begin
  if not p_restore and exists (select 1 from public.game_settings where wedding_id = p_wedding_id) then
    return 0;
  end if;
  insert into public.game_settings (wedding_id, updated_by) values (p_wedding_id, uid)
  on conflict (wedding_id) do nothing;
  room := 50 - (select count(*) from public.game_questions where wedding_id = p_wedding_id);
  if p_restore and room <= 0 then
    raise exception 'game_limit_reached' using errcode = '53400';
  end if;
  -- Restored questions go after the ones already there.
  base := case when p_restore then coalesce((select max(sort) from public.game_questions where wedding_id = p_wedding_id), 0) else 0 end;
  insert into public.game_questions (wedding_id, kind, prompt, prompt_hi, standard_key, sort, created_by)
  select p_wedding_id, 'couple', s.prompt, s.prompt_hi, s.key, base + s.sort, uid
  from private.standard_game_questions() s
  where not exists (select 1 from public.game_questions q where q.wedding_id = p_wedding_id and q.standard_key = s.key)
  order by s.sort
  limit greatest(room, 0);
  get diagnostics added = row_count;
  if p_restore then
    perform private.audit(p_wedding_id, 'games.standard_restored', jsonb_build_object('added', added));
  end if;
  return added;
end;
$$;

create function public.set_games_revealed(p_wedding_id uuid, p_revealed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_games_admin(p_wedding_id);
begin
  insert into public.game_settings (wedding_id, revealed_at, updated_by, updated_at)
  values (p_wedding_id, case when p_revealed then now() end, uid, now())
  on conflict (wedding_id) do update
    set revealed_at = case when p_revealed then coalesce(public.game_settings.revealed_at, now()) end,
        updated_by = uid, updated_at = now();
  perform private.audit(p_wedding_id, case when p_revealed then 'games.revealed' else 'games.hidden' end, '{}'::jsonb);
end;
$$;

-- New order: the ids in the order they should appear (others keep theirs, after).
create function public.reorder_game_questions(p_wedding_id uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_games_admin(p_wedding_id);
  update public.game_questions q set sort = o.n * 10
  from unnest(coalesce(p_ids, '{}')) with ordinality as o(id, n)
  where q.wedding_id = p_wedding_id and q.id = o.id;
end;
$$;

-- Start over: every answer is cleared (e.g. after the family tried it out).
create function public.clear_game_answers(p_wedding_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform private.require_games_admin(p_wedding_id);
  delete from public.game_answers where wedding_id = p_wedding_id;
  get diagnostics n = row_count;
  perform private.audit(p_wedding_id, 'games.answers_cleared', jsonb_build_object('answers', n));
  return n;
end;
$$;

-- -----------------------------------------------------------------------------
-- Playing: the board and the leaderboard
-- -----------------------------------------------------------------------------

-- Every question in order, with your answer. Vote counts only for questions
-- you've answered (no peeking first), for admins, or after the reveal. The
-- right answer only after the reveal, or for admins who manage the game.
create function public.game_board(p_wedding_id uuid)
returns table (id uuid, kind text, prompt text, prompt_hi text, options text[], sort integer,
               standard_key text, my_choice integer, counts integer[], total integer, correct integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_user();
  host boolean := private.is_host(p_wedding_id);
  manager boolean := private.can(p_wedding_id, 'setup');
  revealed boolean := private.games_revealed(p_wedding_id);
begin
  if not private.is_member(p_wedding_id) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if not (host or private.feature_live(p_wedding_id, 'games')) then
    raise exception 'feature_locked' using errcode = '42501';
  end if;
  return query
  select q.id, q.kind, q.prompt, q.prompt_hi, q.options, q.sort, q.standard_key, mine.choice,
         case when host or revealed or mine.choice is not null then
           array(select coalesce((select count(*)::integer from public.game_answers a
                                  where a.wedding_id = q.wedding_id and a.question_id = q.id and a.choice = i), 0)
                 from generate_series(0, (case when q.kind = 'couple' then 2 else cardinality(q.options) end) - 1) i
                 order by i)
         end,
         case when host or revealed or mine.choice is not null then
           (select count(*)::integer from public.game_answers a where a.wedding_id = q.wedding_id and a.question_id = q.id)
         end,
         case when revealed or manager then q.correct end
  from public.game_questions q
  left join public.game_answers mine on mine.wedding_id = q.wedding_id and mine.question_id = q.id and mine.user_id = uid
  where q.wedding_id = p_wedding_id
  order by q.sort, q.created_at, q.id;
end;
$$;

-- Top scorers (a point for each answer matching the right one). Guests see it
-- once the admin reveals; admins who manage the game can preview it. Your own
-- row is added if you're not in the top p_limit.
create function public.game_leaderboard(p_wedding_id uuid, p_limit integer default 10)
returns table (rank integer, name text, score integer, answered integer, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_user();
begin
  if not private.can(p_wedding_id, 'setup') then
    if not private.games_playable(p_wedding_id) then
      raise exception 'feature_locked' using errcode = '42501';
    end if;
    if not private.games_revealed(p_wedding_id) then
      raise exception 'not_revealed' using errcode = '42501';
    end if;
  elsif not private.games_included(p_wedding_id) then
    raise exception 'feature_locked' using errcode = '42501';
  end if;
  return query
  with scored as (
    select m.user_id, m.display_name,
           count(*) filter (where a.choice = q.correct)::integer as score,
           count(*)::integer as answered
    from public.game_answers a
    join public.game_questions q on q.wedding_id = a.wedding_id and q.id = a.question_id and q.correct is not null
    join public.memberships m on m.wedding_id = a.wedding_id and m.user_id = a.user_id and m.status = 'active'
    where a.wedding_id = p_wedding_id
    group by m.user_id, m.display_name
  ), ranked as (
    select (rank() over (order by s.score desc))::integer as rnk, s.*,
           row_number() over (order by s.score desc, s.display_name, s.user_id) as pos
    from scored s
  )
  select r.rnk, r.display_name, r.score, r.answered, r.user_id = uid
  from ranked r
  where r.pos <= greatest(least(coalesce(p_limit, 10), 50), 1) or r.user_id = uid
  order by r.pos;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges. The right answer (correct) is not readable directly: it comes
-- from game_board() only when allowed.
-- -----------------------------------------------------------------------------
revoke all on public.game_questions, public.game_answers, public.game_settings from anon, authenticated;
grant select (wedding_id, id, kind, prompt, prompt_hi, options, standard_key, sort, created_by, created_at)
  on public.game_questions to authenticated;
grant insert (wedding_id, id, kind, prompt, prompt_hi, options, correct, sort, created_by)
  on public.game_questions to authenticated;
grant update (prompt, prompt_hi, options, correct, sort) on public.game_questions to authenticated;
grant delete on public.game_questions to authenticated;
grant select, insert on public.game_answers to authenticated;
grant select on public.game_settings to authenticated;
grant all on public.game_questions, public.game_answers, public.game_settings to service_role;

revoke all on function private.game_questions_guard(), private.game_answers_guard() from public, anon, authenticated;
revoke all on function private.games_included(uuid), private.games_revealed(uuid), private.games_playable(uuid),
  private.standard_game_questions(), private.require_games_admin(uuid) from public, anon;
grant execute on function private.games_included(uuid), private.games_revealed(uuid), private.games_playable(uuid),
  private.standard_game_questions(), private.require_games_admin(uuid) to authenticated, service_role;

revoke all on function public.ensure_standard_questions(uuid, boolean), public.set_games_revealed(uuid, boolean),
  public.reorder_game_questions(uuid, uuid[]), public.clear_game_answers(uuid), public.game_board(uuid),
  public.game_leaderboard(uuid, integer) from public, anon;
grant execute on function public.ensure_standard_questions(uuid, boolean), public.set_games_revealed(uuid, boolean),
  public.reorder_game_questions(uuid, uuid[]), public.clear_game_answers(uuid), public.game_board(uuid),
  public.game_leaderboard(uuid, integer) to authenticated, service_role;
