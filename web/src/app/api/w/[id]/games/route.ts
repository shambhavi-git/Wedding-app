import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { loadGames } from "./load";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

/** Couple quiz & games (Shahi). Questions with your answers, votes and - once revealed - the leaderboard. */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  return asUser(s, (tx) => loadGames(tx, id));
});

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ensure") }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("remove_standard") }),
  z.object({ action: z.literal("reveal"), revealed: z.boolean() }),
  z.object({ action: z.literal("clear_answers") }),
  z.object({ action: z.literal("reorder"), ids: z.array(uuid).min(1).max(60) }),
]);

/**
 * Admin controls (needs the itinerary/setup control and the Shahi pack):
 * add the standard questions the first time, bring them back, remove them all,
 * reveal answers, clear every answer, reorder.
 */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Action);
  return asUser(s, async (tx) => {
    let added = 0;
    let removed = 0;
    switch (b.action) {
      case "ensure":
      case "restore": {
        const [r] = await tx.query<{ n: number }>("select public.ensure_standard_questions($1, $2) as n", [id, b.action === "restore"]);
        added = Number(r.n);
        break;
      }
      case "remove_standard": {
        await tx.query("select private.require_games_admin($1)", [id]);
        removed = (await tx.query("delete from public.game_questions where wedding_id = $1 and standard_key is not null returning id", [id])).length;
        break;
      }
      case "reveal":
        await tx.query("select public.set_games_revealed($1, $2)", [id, b.revealed]);
        break;
      case "clear_answers": {
        const [r] = await tx.query<{ n: number }>("select public.clear_game_answers($1) as n", [id]);
        removed = Number(r.n);
        break;
      }
      case "reorder":
        await tx.query("select public.reorder_game_questions($1, $2::uuid[])", [id, b.ids]);
        break;
    }
    return { ok: true, added, removed, ...(await loadGames(tx, id)) };
  });
});
