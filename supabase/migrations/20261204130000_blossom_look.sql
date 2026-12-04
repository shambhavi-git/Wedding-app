-- A second look for the app (owner decision 2026-12-04): "blossom", soft
-- watercolour florals, next to the royal look ('rajputana'). The couple picks
-- it; every guest sees the wedding in that look.
alter table public.weddings drop constraint weddings_theme_check;
alter table public.weddings add constraint weddings_theme_check check (theme in ('rajputana', 'mehendi', 'blossom'));

-- The invitation page shows the couple's look before a guest joins.
drop function public.preview_join_link(text);
create function public.preview_join_link(p_token text)
returns table (wedding_id uuid, couple_one text, couple_two text, title text, city text,
               starts_on date, ends_on date, link_role text, function_name text,
               is_open boolean, status text, theme text)
language sql stable security definer set search_path = '' as $$
  select wd.id, wd.couple_one, wd.couple_two, wd.title, wd.city, wd.starts_on, wd.ends_on,
         l.role, fn.name,
         (l.valid_from is null or now() >= l.valid_from) and (l.valid_until is null or now() <= l.valid_until),
         wd.status, wd.theme
  from public.join_links l
  join public.weddings wd on wd.id = l.wedding_id
  left join public.functions fn on fn.wedding_id = l.wedding_id and fn.id = l.function_id
  where l.token = p_token and l.revoked_at is null;
$$;
revoke all on function public.preview_join_link(text) from public, anon, authenticated;
grant execute on function public.preview_join_link(text) to authenticated, service_role;
