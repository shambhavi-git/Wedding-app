import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";
import { GoalSchema } from "@/lib/server/schemas";



export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, GoalSchema);
  const [r] = await asUser(s, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.shagun_goals (wedding_id, title, description, icon, target_paise, suggested_paise, sort)
       values ($1, $2, $3, coalesce($4, 'gift'), $5, coalesce($6::bigint[], '{}'), coalesce($7, 0)) returning id`,
      [id, b.title, b.description ?? null, b.icon ?? null, b.targetPaise ?? null, b.suggestedPaise ?? null, b.sort ?? null],
    ),
  );
  return { id: r.id };
});
