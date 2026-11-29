import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

const Schema = z.object({
  upiId: z.string().trim().regex(/^[A-Za-z0-9._-]{2,200}@[A-Za-z][A-Za-z0-9]{1,63}$/),
  payeeName: z.string().trim().min(1).max(100),
  note: z.string().trim().max(300).nullable().optional(),
  showProgress: z.boolean().optional(),
});

/** UPI ID, payee, note and "show raised so far" (audited; needs the "shagun" control). */
export const PUT = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Schema);
  await asUser(s, (tx) =>
    tx.query("select public.set_shagun_details($1, $2, $3, $4, $5)", [id, b.upiId, b.payeeName, b.note ?? null, b.showProgress ?? true]),
  );
  return { ok: true };
});
