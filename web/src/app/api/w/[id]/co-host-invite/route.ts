import { asUser } from "@/lib/server/db";
import { handle, requireSession, uuid } from "@/lib/server/http";

/** Owner creates a single-use, 7-day co-owner invite. */
export const POST = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const [r] = await asUser(s, (tx) => tx.query("select * from public.create_co_host_invite($1)", [id]));
  return r;
});
