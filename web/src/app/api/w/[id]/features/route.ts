import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

const Schema = z.object({ featureId: z.string().min(1).max(40), enabled: z.boolean() });

/** Switch an app section on or off for guests (needs the "sections" control). */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Schema);
  await asUser(s, (tx) => tx.query("select public.set_feature_enabled($1, $2, $3)", [id, b.featureId, b.enabled]));
  return { ok: true };
});
