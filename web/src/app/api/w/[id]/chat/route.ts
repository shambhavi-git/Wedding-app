import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

/**
 * The chat rooms you can see (Shahi): Announcements, Admins (admins only) and
 * the groups you are in, each with its latest message. The database decides.
 */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const rooms = await asUser(s, (tx) =>
    tx.query(
      `select r.id, r.kind, r.name, r.posting, r.created_at,
              (select count(*)::int from public.chat_members cm where cm.wedding_id = r.wedding_id and cm.room_id = r.id) as members,
              l.body as last_body, l.sender_name as last_sender, l.created_at as last_at
       from public.chat_rooms r
       left join lateral (
         select body, sender_name, created_at from public.chat_messages m
         where m.wedding_id = r.wedding_id and m.room_id = r.id
         order by created_at desc limit 1
       ) l on true
       where r.wedding_id = $1
       order by case r.kind when 'announcements' then 0 when 'admins' then 1 else 2 end,
                coalesce(l.created_at, r.created_at) desc`,
      [id],
    ),
  );
  return { rooms };
});

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create_group"), name: z.string().trim().min(1).max(60), userIds: z.array(uuid).max(2000) }),
  z.object({ action: z.literal("posting"), posting: z.enum(["everyone", "admins"]) }),
]);

/** Admins make groups from people who joined, and choose who may post announcements. */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Schema);
  return asUser(s, async (tx) => {
    if (b.action === "create_group") {
      const [r] = await tx.query<{ id: string }>("select public.create_chat_group($1, $2, $3::uuid[]) as id", [id, b.name, b.userIds]);
      return { ok: true, roomId: r.id };
    }
    await tx.query("select public.set_announcements_posting($1, $2)", [id, b.posting]);
    return { ok: true };
  });
});
