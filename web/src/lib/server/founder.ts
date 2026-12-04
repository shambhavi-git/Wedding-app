import "server-only";
import { asService } from "./db";
import { backend } from "./env";
import { HttpError, requireHost } from "./http";

/**
 * The founder console is for the people who run Jharokha (rows in
 * public.platform_admins, readable only by the server). Add someone with
 * `node scripts/make-founder.mjs <email>`. In local development every signed-in
 * host may open it, so it can be tried without setup.
 */
/** Is this person on the Jharokha team? (local development: every host is) */
export async function isFounder(userId: string, anonymous: boolean) {
  if (anonymous) return false;
  if (backend() === "local") return true;
  const rows = await asService((tx) => tx.query("select 1 from public.platform_admins where user_id = $1", [userId]));
  return rows.length > 0;
}

export async function requireFounder() {
  const s = await requireHost();
  if (backend() === "local") return s;
  const rows = await asService((tx) => tx.query("select 1 from public.platform_admins where user_id = $1", [s.sub]));
  if (!rows.length) throw new HttpError(404, "not_found");
  return s;
}
