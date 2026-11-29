import { asUser } from "@/lib/server/db";
import { HttpError, handle, requireSession, uuid } from "@/lib/server/http";

/** A guest withdraws their own shagun record (the UPI payment didn't go through). */
export const DELETE = handle<{ id: string; nid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const nid = uuid.parse(p.nid);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query("delete from public.shagun_notes where wedding_id = $1 and id = $2 and giver_id = auth.uid() returning id", [id, nid]),
  );
  if (!rows.length) throw new HttpError(404, "not_found");
  return { ok: true };
});
