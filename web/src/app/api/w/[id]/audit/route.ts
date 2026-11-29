import { asUser } from "@/lib/server/db";
import { handle, requireSession, uuid } from "@/lib/server/http";

/** Recent admin activity (who changed what), visible to every admin. */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query(
      `select a.action, a.target, a.at,
              coalesce(m.display_name, case when a.actor_id is null then 'System' else 'Someone' end) as actor
       from public.audit_log a
       left join public.memberships m on m.wedding_id = a.wedding_id and m.user_id = a.actor_id
       where a.wedding_id = $1 order by a.at desc limit 60`,
      [id],
    ),
  );
  return { activity: rows };
});
