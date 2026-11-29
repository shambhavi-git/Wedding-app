-- =============================================================================
-- Details the guest experience and the owner website need:
--   * the couple's names, city, a welcome note, family line (shown on the
--     guest home screen and the join screen)
--   * notes per function
--   * host profile (name, email, phone given at sign-up)
--   * orders: kind (purchase / upgrade / extra guests), extra guest blocks,
--     Razorpay payment id
--   * public join preview: the join screen shows the couple's names before the
--     guest has joined, without exposing anything else
-- =============================================================================

alter table public.weddings
  add column couple_one   text check (char_length(btrim(couple_one)) between 1 and 60),
  add column couple_two   text check (char_length(btrim(couple_two)) between 1 and 60),
  add column city         text check (char_length(city) <= 80),
  add column welcome_note text check (char_length(welcome_note) <= 600),
  add column family_line  text check (char_length(family_line) <= 160);

grant update (title, theme, starts_on, ends_on, couple_one, couple_two, city, welcome_note, family_line)
  on public.weddings to authenticated;

alter table public.functions
  add column notes text check (char_length(notes) <= 1000);

alter table public.orders
  add column kind                text not null default 'purchase' check (kind in ('purchase', 'upgrade', 'guests')),
  add column extra_guest_blocks  integer not null default 0 check (extra_guest_blocks between 0 and 50),
  add column razorpay_payment_id text unique;

-- Host profile: one row per signed-in host, readable and editable only by them.
create table public.host_profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (char_length(btrim(full_name)) between 1 and 100),
  email      text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  phone      text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.host_profiles enable row level security;

create policy host_profiles_select on public.host_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy host_profiles_insert on public.host_profiles for insert to authenticated
  with check (user_id = (select auth.uid())
              and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy host_profiles_update on public.host_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.host_profiles from anon, authenticated;
grant select, insert, update on public.host_profiles to authenticated;
grant all on public.host_profiles to service_role;

-- What the join screen may show before someone has joined: only the couple's
-- names, city, dates and whether the link is a co-owner invite. Nothing else.
create function public.preview_join_link(p_token text)
returns table (wedding_id uuid, couple_one text, couple_two text, title text, city text,
               starts_on date, ends_on date, link_role text, function_name text,
               is_open boolean, status text)
language sql stable security definer set search_path = '' as $$
  select wd.id, wd.couple_one, wd.couple_two, wd.title, wd.city, wd.starts_on, wd.ends_on,
         l.role, fn.name,
         (l.valid_from is null or now() >= l.valid_from) and (l.valid_until is null or now() <= l.valid_until),
         wd.status
  from public.join_links l
  join public.weddings wd on wd.id = l.wedding_id
  left join public.functions fn on fn.wedding_id = l.wedding_id and fn.id = l.function_id
  where l.token = p_token and l.revoked_at is null;
$$;

revoke all on function public.preview_join_link(text) from public, anon, authenticated;
grant execute on function public.preview_join_link(text) to authenticated, service_role;

-- create_wedding with the couple's names (keeps the old signature working).
create function public.create_wedding_v2(
  p_couple_one text, p_couple_two text, p_display_name text,
  p_starts_on date default null, p_ends_on date default null, p_city text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  wid uuid;
begin
  wid := public.create_wedding(btrim(p_couple_one) || ' & ' || btrim(p_couple_two), 'rajputana', p_display_name);
  update public.weddings
  set couple_one = btrim(p_couple_one), couple_two = btrim(p_couple_two),
      starts_on = p_starts_on, ends_on = p_ends_on, city = nullif(btrim(p_city), '')
  where id = wid;
  return wid;
end;
$$;

revoke all on function public.create_wedding_v2(text, text, text, date, date, text) from public, anon, authenticated;
grant execute on function public.create_wedding_v2(text, text, text, date, date, text) to authenticated, service_role;
grant execute on function public.create_wedding(text, text, text) to service_role;
