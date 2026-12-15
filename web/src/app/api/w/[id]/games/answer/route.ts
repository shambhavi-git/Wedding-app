import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";

const Answer = z.object({ questionId: uuid, choice: z.number().int().min(0).max(3) });

/** A guest answers a question - once. Returns the question with everyone's votes. */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Answer);
  try {
    await asUser(s, async (tx) => {
      const [st] = await tx.query<{ revealed: boolean }>(
        "select revealed_at is not null as revealed from public.game_settings where wedding_id = $1",
        [id],
      );
      if (st?.revealed) throw new HttpError(409, "answers_revealed");
      await tx.query(
        "insert into public.game_answers (wedding_id, question_id, user_id, choice) values ($1, $2, auth.uid(), $3)",
        [id, b.questionId, b.choice],
      );
    });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "23505") throw new HttpError(409, "already_answered");
    if (code === "23503") throw new HttpError(404, "question_not_found");
    if (code === "42501" && !(e instanceof HttpError)) throw new HttpError(403, "feature_locked");
    throw e;
  }
  const [question] = await asUser(s, (tx) =>
    tx.query(
      `select id, kind, prompt, prompt_hi, options, sort, standard_key, my_choice, counts, total, correct
       from public.game_board($1) where id = $2`,
      [id, b.questionId],
    ),
  );
  return { ok: true, question: question ?? null };
});
