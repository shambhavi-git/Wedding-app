import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { GoalSchema } from "@/lib/server/schemas";

export const PATCH = handle<{ id: string; gid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const gid = uuid.parse(p.gid);
  const s = await requireSession();
  const b = await body(req, GoalSchema.partial());
  const map: Record<string, unknown> = {
    title: b.title,
    description: b.description,
    icon: b.icon,
    target_paise: b.targetPaise,
    suggested_paise: b.suggestedPaise,
    sort: b.sort,
  };
  const sets: string[] = [];
  const vals: unknown[] = [id, gid];
  for (const [k, v] of Object.entries(map)) {
    if (v === undefined) continue;
    vals.push(v);
    sets.push(`${k} = $${vals.length}${k === "suggested_paise" ? "::bigint[]" : ""}`);
  }
  if (!sets.length) return { ok: true };
  const rows = await asUser(s, (tx) =>
    tx.query(`update public.shagun_goals set ${sets.join(", ")} where wedding_id = $1 and id = $2 returning id`, vals),
  );
  if (!rows.length) throw new HttpError(403, "not_allowed");
  return { ok: true };
});

export const DELETE = handle<{ id: string; gid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const gid = uuid.parse(p.gid);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query("delete from public.shagun_goals where wedding_id = $1 and id = $2 returning id", [id, gid]),
  );
  if (!rows.length) throw new HttpError(403, "not_allowed");
  return { ok: true };
});
