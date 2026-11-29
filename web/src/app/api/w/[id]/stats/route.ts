import { asUser } from "@/lib/server/db";
import { HttpError, handle, requireSession, uuid } from "@/lib/server/http";

/** Numbers for the admin cockpit's home. */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  return asUser(s, async (tx) => {
    const [ok] = await tx.query<{ host: boolean }>("select private.is_host($1) as host", [id]);
    if (!ok?.host) throw new HttpError(403, "not_host");
    const [r] = await tx.query(
      `select
         (select count(*)::int from public.memberships where wedding_id = $1 and role = 'guest' and status = 'active') as guests,
         (select count(*)::int from public.memberships where wedding_id = $1 and role = 'guest' and status = 'active'
            and joined_at > now() - interval '24 hours') as guests_today,
         (select count(*)::int from public.memberships where wedding_id = $1 and role = 'co_host' and status = 'active') as co_hosts,
         (select count(*)::int from public.media where wedding_id = $1 and status = 'live') as photos,
         (select count(*)::int from public.media where wedding_id = $1 and status = 'live' and created_at > now() - interval '24 hours') as photos_today,
         (select count(*)::int from public.media_reports where wedding_id = $1 and resolved_at is null) as open_reports,
         (select count(*)::int from public.shagun_notes where wedding_id = $1) as shagun_notes,
         (select count(*)::int from public.functions where wedding_id = $1) as functions,
         (select count(*)::int from public.menus where wedding_id = $1) as menus,
         (select count(*)::int from public.venues where wedding_id = $1) as venues`,
      [id],
    );
    const perFunction = await tx.query(
      `select f.id, f.name, count(md.id)::int as photos
       from public.functions f left join public.media md
         on md.wedding_id = f.wedding_id and md.function_id = f.id and md.status = 'live'
       where f.wedding_id = $1 group by f.id, f.name, f.starts_at order by f.starts_at nulls last`,
      [id],
    );
    return { ...r, perFunction };
  });
});
