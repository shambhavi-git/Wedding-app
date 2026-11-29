import { asUser } from "@/lib/server/db";
import { handle, requireSession, uuid } from "@/lib/server/http";

/**
 * Everyone who joined, for admins (the database returns only your own row to
 * guests, so guests never see the list).
 */
export const GET = handle<{ id: string }>(async (_req, { id }) => {
  uuid.parse(id);
  const s = await requireSession();
  const members = await asUser(s, (tx) =>
    tx.query(
      `select m.user_id, m.role, m.display_name, m.phone, m.scope, m.status, m.admin_permissions,
              m.joined_at, m.removed_at, (m.admin_invited_at is not null) as admin_invited, m.stay_place, m.stay_room, m.stay_note,
              (select count(*)::int from public.media md
                where md.wedding_id = m.wedding_id and md.uploader_id = m.user_id and md.status = 'live') as photos,
              (select fn.name from public.join_links l
                 left join public.functions fn on fn.wedding_id = l.wedding_id and fn.id = l.function_id
                where l.wedding_id = m.wedding_id and l.id = m.joined_via_link_id) as via_function
       from public.memberships m
       where m.wedding_id = $1
       order by case m.role when 'owner' then 0 when 'co_host' then 1 when 'photographer' then 2 else 3 end,
                m.status, m.joined_at desc`,
      [id],
    ),
  );
  return { members };
});
