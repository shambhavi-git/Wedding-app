import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";

/**
 * One room: its latest messages (or only newer ones with ?since=, for polling)
 * and, for groups, who is in it.
 */
export const GET = handle<{ id: string; rid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const rid = uuid.parse(p.rid);
  const since = new URL(req.url).searchParams.get("since");
  if (since && Number.isNaN(Date.parse(since))) throw new HttpError(400, "invalid_input");
  const s = await requireSession();
  return asUser(s, async (tx) => {
    const [room] = await tx.query(
      `select id, kind, name, posting, private.can_post_room(wedding_id, id) as can_post
       from public.chat_rooms where wedding_id = $1 and id = $2`,
      [id, rid],
    );
    if (!room) throw new HttpError(404, "room_not_found");
    const messages = await tx.query(
      `select * from (
         select id, sender_id, sender_name, body, created_at, (sender_id = auth.uid()) as mine
         from public.chat_messages
         where wedding_id = $1 and room_id = $2 and ($3::timestamptz is null or created_at > $3::timestamptz)
         order by created_at desc limit 150
       ) x order by created_at`,
      [id, rid, since],
    );
    // Ids still visible, so removed messages disappear for everyone on the next poll.
    const visible = since
      ? (
          await tx.query<{ id: string }>(
            "select id from public.chat_messages where wedding_id = $1 and room_id = $2 order by created_at desc limit 150",
            [id, rid],
          )
        ).map((r) => r.id)
      : null;
    const members = since
      ? null
      : await tx.query(
          `select cm.user_id, m.display_name from public.chat_members cm
           join public.memberships m on m.wedding_id = cm.wedding_id and m.user_id = cm.user_id
           where cm.wedding_id = $1 and cm.room_id = $2 order by m.display_name`,
          [id, rid],
        );
    return { room, messages, members, visible };
  });
});

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), body: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("members"), add: z.array(uuid).max(2000).default([]), remove: z.array(uuid).max(2000).default([]) }),
  z.object({ action: z.literal("remove_message"), messageId: uuid }),
]);

/** Send a message; admins manage group members and remove messages. */
export const POST = handle<{ id: string; rid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const rid = uuid.parse(p.rid);
  const s = await requireSession();
  const b = await body(req, Schema);
  return asUser(s, async (tx) => {
    if (b.action === "send") {
      const rows = await tx.query(
        `insert into public.chat_messages (wedding_id, room_id, sender_id, sender_name, body)
         values ($1, $2, auth.uid(), '', $3)
         returning id, sender_id, sender_name, body, created_at, true as mine`,
        [id, rid, b.body],
      );
      return { ok: true, message: rows[0] };
    }
    if (b.action === "members") {
      await tx.query("select public.set_chat_group_members($1, $2, $3::uuid[], $4::uuid[])", [id, rid, b.add, b.remove]);
      return { ok: true };
    }
    await tx.query("select public.remove_chat_message($1, $2)", [id, b.messageId]);
    return { ok: true };
  });
});
