import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

/**
 * Notes guests leave after sending shagun. A guest sees their own; admins with
 * the "shagun" control see all. Amounts are self-reported - money goes straight
 * from the guest's UPI app to the couple and never through us.
 */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const notes = await asUser(s, (tx) =>
    tx.query(
      `select n.id, n.goal_id, g.title as goal_title, n.giver_name, n.amount_paise::float8 as amount_paise,
              n.message, n.created_at, (n.giver_id = auth.uid()) as mine
       from public.shagun_notes n
       left join public.shagun_goals g on g.wedding_id = n.wedding_id and g.id = n.goal_id
       where n.wedding_id = $1 order by n.created_at desc`,
      [id],
    ),
  );
  return { notes };
});

const Schema = z.object({
  goalId: uuid.nullable().optional(),
  amountPaise: z.number().int().positive().max(100000000000).nullable().optional(),
  message: z.string().trim().max(500).nullable().optional(),
});

export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Schema);
  const [row] = await asUser(s, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.shagun_notes (wedding_id, goal_id, giver_id, giver_name, amount_paise, message)
       values ($1, $2::uuid, auth.uid(), '', $3, $4) returning id`,
      [id, b.goalId ?? null, b.amountPaise ?? null, b.message ?? null],
    ),
  );
  return { ok: true, id: row.id };
});
