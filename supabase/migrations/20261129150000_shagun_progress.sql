-- =============================================================================
-- Shagun, part 2: "raised so far" per goal.
-- Totals of what guests reported sending (with their names) are shown to
-- guests when the couple allows it (on by default). Individual amounts stay
-- private to admins with the shagun permission. Money only ever moves by UPI,
-- straight from the guest's UPI app to the couple's own account.
-- =============================================================================

alter table public.shagun_settings
  add column show_progress boolean not null default true;

-- Totals per goal (goal_id null = "for the couple"). Guests get them only when
-- the couple shows progress; admins with the shagun permission always do.
create function public.shagun_totals(p_wedding_id uuid)
returns table (goal_id uuid, total_paise double precision, givers integer)
language sql stable security definer set search_path = '' as $$
  select n.goal_id, coalesce(sum(n.amount_paise), 0)::double precision, count(distinct n.giver_id)::integer
  from public.shagun_notes n
  where n.wedding_id = p_wedding_id
    and private.can_see_shagun(p_wedding_id)
    and (
      private.can(p_wedding_id, 'shagun')
      or coalesce((select s.show_progress from public.shagun_settings s where s.wedding_id = p_wedding_id), false)
    )
  group by n.goal_id;
$$;

-- UPI ID, payee, guest note and the progress switch in one audited call.
create function public.set_shagun_details(
  p_wedding_id uuid, p_upi_id text, p_payee_name text, p_note text, p_show_progress boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  old_upi text;
begin
  if not private.can(p_wedding_id, 'shagun') then
    raise exception 'not_host' using errcode = '42501';
  end if;
  select upi_id into old_upi from public.shagun_settings where wedding_id = p_wedding_id;
  insert into public.shagun_settings (wedding_id, upi_id, payee_name, note, show_progress, updated_by)
  values (p_wedding_id, btrim(p_upi_id), btrim(p_payee_name), nullif(btrim(p_note), ''), coalesce(p_show_progress, true), uid)
  on conflict (wedding_id) do update set
    upi_id = excluded.upi_id, payee_name = excluded.payee_name, note = excluded.note,
    show_progress = excluded.show_progress, updated_by = excluded.updated_by, updated_at = now();
  if old_upi is distinct from btrim(p_upi_id) then
    perform private.audit(p_wedding_id, 'shagun.upi', jsonb_build_object('old', old_upi, 'new', btrim(p_upi_id), 'payee', btrim(p_payee_name)));
  end if;
end;
$$;

revoke all on function public.shagun_totals(uuid) from public, anon, authenticated;
revoke all on function public.set_shagun_details(uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.shagun_totals(uuid) to authenticated, service_role;
grant execute on function public.set_shagun_details(uuid, text, text, text, boolean) to authenticated, service_role;

-- A guest records their shagun the moment they continue to their UPI app; if
-- the payment didn't go through, they can withdraw that record themselves.
create policy shagun_notes_delete on public.shagun_notes for delete to authenticated
  using (giver_id = (select auth.uid()) and private.is_member(wedding_id));
grant delete on public.shagun_notes to authenticated;
