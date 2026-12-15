import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { loadGames } from "../../load";

const Edit = z.object({
  prompt: z.string().trim().min(1).max(200).optional(),
  promptHi: z.string().trim().max(200).nullish(),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(4).optional(),
  /** null clears the right answer */
  correct: z.number().int().min(0).max(3).nullable().optional(),
});

/** An admin edits wording, options (until someone answers) or the right answer. */
export const PATCH = handle<{ id: string; qid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const qid = uuid.parse(p.qid);
  const s = await requireSession();
  const b = await body(req, Edit);
  const sets: string[] = [];
  const vals: unknown[] = [id, qid];
  const add = (col: string, v: unknown, cast = "") => {
    vals.push(v);
    sets.push(`${col} = $${vals.length}${cast}`);
  };
  if (b.prompt !== undefined) add("prompt", b.prompt);
  if (b.promptHi !== undefined) add("prompt_hi", b.promptHi ? b.promptHi : null);
  if (b.options !== undefined) add("options", b.options, "::text[]");
  if (b.correct !== undefined) add("correct", b.correct);
  if (!sets.length) throw new HttpError(400, "invalid_input");
  return asUser(s, async (tx) => {
    await tx.query("select private.require_games_admin($1)", [id]);
    const rows = await tx.query(`update public.game_questions set ${sets.join(", ")} where wedding_id = $1 and id = $2 returning id`, vals);
    if (!rows.length) throw new HttpError(404, "question_not_found");
    return { ok: true, ...(await loadGames(tx, id)) };
  });
});

/** An admin removes a question (its answers go with it). */
export const DELETE = handle<{ id: string; qid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const qid = uuid.parse(p.qid);
  const s = await requireSession();
  return asUser(s, async (tx) => {
    await tx.query("select private.require_games_admin($1)", [id]);
    const rows = await tx.query("delete from public.game_questions where wedding_id = $1 and id = $2 returning id", [id, qid]);
    if (!rows.length) throw new HttpError(404, "question_not_found");
    return { ok: true, ...(await loadGames(tx, id)) };
  });
});
