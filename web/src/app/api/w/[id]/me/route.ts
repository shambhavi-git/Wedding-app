import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

const Schema = z.object({
  displayName: z.string().trim().min(1).max(80),
  phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional().or(z.literal("")),
});

/** A member updates the name the family sees (and their phone, optionally). */
export const PATCH = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Schema);
  await asUser(s, (tx) => tx.query("select public.update_my_profile($1, $2, nullif($3, ''))", [id, b.displayName, b.phone ?? ""]));
  return { ok: true };
});
