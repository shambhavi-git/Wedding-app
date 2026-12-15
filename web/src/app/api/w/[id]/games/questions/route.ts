import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";
import { loadGames } from "../load";

const Option = z.string().trim().min(1).max(80);
const Create = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("couple"),
    prompt: z.string().trim().min(1).max(200),
    promptHi: z.string().trim().max(200).nullish(),
    correct: z.number().int().min(0).max(1).nullish(),
  }),
  z.object({
    kind: z.literal("trivia"),
    prompt: z.string().trim().min(1).max(200),
    promptHi: z.string().trim().max(200).nullish(),
    options: z.array(Option).min(2).max(4),
    correct: z.number().int().min(0).max(3).nullish(),
  }),
]);

/** An admin adds their own question (goes to the end of the list). */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Create);
  return asUser(s, async (tx) => {
    await tx.query("select private.require_games_admin($1)", [id]);
    const [row] = await tx.query<{ id: string }>(
      `insert into public.game_questions (wedding_id, kind, prompt, prompt_hi, options, correct, sort, created_by)
       values ($1, $2, $3, nullif($4, ''), $5::text[], $6,
               coalesce((select max(sort) from public.game_questions where wedding_id = $1), 0) + 10, auth.uid())
       returning id`,
      [id, b.kind, b.prompt, b.promptHi ?? null, b.kind === "trivia" ? b.options : [], b.correct ?? null],
    );
    return { id: row.id, ...(await loadGames(tx, id)) };
  });
});
