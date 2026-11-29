-- =============================================================================
-- Shagun: the couple curates goals (honeymoon, first home, car...) and a UPI ID.
-- Guests tap a goal, the app opens their UPI app with the couple's UPI ID, name,
-- goal and amount filled in, and the money goes straight to the couple.
--
-- We never hold, route or confirm money (no payment-aggregator licence needed).
-- A guest can leave a note ("sent Rs 5,100 for the honeymoon" + blessing); that
-- is self-reported and visible only to the guest and admins with the "shagun"
-- permission. Amounts are never shown to other guests.
--
-- Visible to guests only when the Shagun section is live (in the pack and
-- switched on). UPI ID changes need the "shagun" permission and are audited.
-- =============================================================================

create table public.shagun_settings (
  wedding_id uuid primary key references public.weddings (id) on delete cascade,
  upi_id     text not null check (upi_id ~ '^[A-Za-z0-9._-]{2,200}@[A-Za-z][A-Za-z0-9]{1,63}$'),
  payee_name text not null check (char_length(btrim(payee_name)) between 1 and 100),
  note       text check (char_length(note) <= 300),   -- e.g. "Your blessings mean the world"
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.shagun_goals (
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  id           uuid not null default gen_random_uuid(),
  title        text not null check (char_length(btrim(title)) between 1 and 80),
  description  text check (char_length(description) <= 500),
  icon         text not null default 'gift'
    check (icon in ('gift', 'travel', 'home', 'car', 'ring', 'heart', 'study', 'pet', 'other')),
  target_paise bigint check (target_paise > 0 and target_paise <= 100000000000),
  -- Quick-pick amounts shown on the goal, e.g. {110100, 210100, 510100} (Rs 1,101 / 2,101 / 5,101).
  suggested_paise bigint[] not null default '{}'
    check (array_length(suggested_paise, 1) is null or array_length(suggested_paise, 1) <= 6),
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  primary key (wedding_id, id)
);

create table public.shagun_notes (
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  id           uuid not null default gen_random_uuid(),
  goal_id      uuid,
  giver_id     uuid not null,
  giver_name   text not null,          -- copied from the membership
  amount_paise bigint check (amount_paise > 0 and amount_paise <= 100000000000),
  message      text check (char_length(message) <= 500),
  created_at   timestamptz not null default now(),
  primary key (wedding_id, id),
  foreign key (wedding_id, goal_id) references public.shagun_goals (wedding_id, id) on delete set null (goal_id),
  foreign key (wedding_id, giver_id) references public.memberships (wedding_id, user_id) on delete cascade
);

create index shagun_notes_giver on public.shagun_notes (wedding_id, giver_id);

create function private.shagun_note_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.display_name into new.giver_name
  from public.memberships m
  where m.wedding_id = new.wedding_id and m.user_id = new.giver_id;
  if new.giver_name is null then
    raise exception 'giver_not_member' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger shagun_note_before_insert before insert on public.shagun_notes
  for each row execute function private.shagun_note_before_insert();

create function private.can_see_shagun(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_host(w) or (private.is_member(w) and private.feature_live(w, 'shagun'));
$$;

alter table public.shagun_settings enable row level security;
alter table public.shagun_goals    enable row level security;
alter table public.shagun_notes    enable row level security;

create policy shagun_settings_select on public.shagun_settings for select to authenticated
  using (private.can_see_shagun(wedding_id));

create policy shagun_goals_select on public.shagun_goals for select to authenticated
  using (private.can_see_shagun(wedding_id));
create policy shagun_goals_insert on public.shagun_goals for insert to authenticated
  with check (private.can(wedding_id, 'shagun'));
create policy shagun_goals_update on public.shagun_goals for update to authenticated
  using (private.can(wedding_id, 'shagun')) with check (private.can(wedding_id, 'shagun'));
create policy shagun_goals_delete on public.shagun_goals for delete to authenticated
  using (private.can(wedding_id, 'shagun'));

create policy shagun_notes_select on public.shagun_notes for select to authenticated
  using (
    (giver_id = (select auth.uid()) and private.is_member(wedding_id))
    or private.can(wedding_id, 'shagun')
  );
create policy shagun_notes_insert on public.shagun_notes for insert to authenticated
  with check (
    giver_id = (select auth.uid())
    and private.is_member(wedding_id)
    and private.feature_live(wedding_id, 'shagun')
  );

-- Set or change the UPI ID. Audited with old and new value, so every admin can
-- see if it was changed and by whom.
create function public.set_shagun_upi(p_wedding_id uuid, p_upi_id text, p_payee_name text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  old_upi text;
begin
  if not private.can(p_wedding_id, 'shagun') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  select upi_id into old_upi from public.shagun_settings where wedding_id = p_wedding_id;
  insert into public.shagun_settings (wedding_id, upi_id, payee_name, note, updated_by)
  values (p_wedding_id, btrim(p_upi_id), btrim(p_payee_name), p_note, uid)
  on conflict (wedding_id) do update
    set upi_id = excluded.upi_id, payee_name = excluded.payee_name, note = excluded.note,
        updated_by = excluded.updated_by, updated_at = now();
  perform private.audit(p_wedding_id, 'shagun.upi',
    jsonb_build_object('old', old_upi, 'new', btrim(p_upi_id), 'payee', btrim(p_payee_name)));
end;
$$;

revoke all on function private.shagun_note_before_insert() from public, anon, authenticated;
revoke all on function private.can_see_shagun(uuid) from public, anon, authenticated;
revoke all on function public.set_shagun_upi(uuid, text, text, text) from public, anon, authenticated;
grant execute on function private.can_see_shagun(uuid) to authenticated;
grant execute on function public.set_shagun_upi(uuid, text, text, text) to authenticated;

revoke all on public.shagun_settings, public.shagun_goals, public.shagun_notes from anon, authenticated;
grant select                         on public.shagun_settings to authenticated;
grant select, insert, update, delete on public.shagun_goals    to authenticated;
grant select, insert                 on public.shagun_notes    to authenticated;

grant all on public.shagun_settings, public.shagun_goals, public.shagun_notes to service_role;
grant execute on all functions in schema private to service_role;
grant execute on function public.set_shagun_upi(uuid, text, text, text) to service_role;
