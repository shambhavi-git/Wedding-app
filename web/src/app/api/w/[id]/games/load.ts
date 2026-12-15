import "server-only";
import type { Tx } from "@/lib/server/db";
import { HttpError } from "@/lib/server/http";

/** Everything the games screens need, read as the user (RLS + game_board rules). */
export async function loadGames(tx: Tx, id: string) {
  const [me] = await tx.query<{ role: string; admin_permissions: string[] }>(
    "select role, admin_permissions from public.memberships where wedding_id = $1 and user_id = auth.uid() and status = 'active'",
    [id],
  );
  if (!me) throw new HttpError(404, "not_member");
  const canManage = me.role === "owner" || (me.role === "co_host" && me.admin_permissions.includes("setup"));
  const questions = await tx.query(
    `select id, kind, prompt, prompt_hi, options, sort, standard_key, my_choice, counts, total, correct
     from public.game_board($1)`,
    [id],
  );
  const [settings] = await tx.query<{ revealed: boolean; started: boolean }>(
    "select revealed_at is not null as revealed, true as started from public.game_settings where wedding_id = $1",
    [id],
  );
  const revealed = Boolean(settings?.revealed);
  const [pack] = await tx.query<{ included: boolean }>(
    "select coalesce(bool_or(included), false) as included from public.get_wedding_features($1) where feature_id = 'games'",
    [id],
  );
  const leaderboard =
    revealed || (canManage && pack?.included)
      ? await tx.query("select rank, name, score, answered, is_me from public.game_leaderboard($1, 10)", [id])
      : null;
  return { revealed, started: Boolean(settings?.started), canManage, questions, leaderboard };
}
