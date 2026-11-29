import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reset") }),
  z.object({
    action: z.literal("window"),
    validFrom: z.string().datetime({ offset: true }).nullable(),
    validUntil: z.string().datetime({ offset: true }).nullable(),
  }),
]);

/** Reset a link (old QR stops working for new joins) or set when it works. */
export const POST = handle<{ id: string; lid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const lid = uuid.parse(p.lid);
  const s = await requireSession();
  const b = await body(req, Schema);
  return asUser(s, async (tx) => {
    if (b.action === "reset") {
      const [r] = await tx.query("select * from public.reset_join_link($1, $2)", [id, lid]);
      return r;
    }
    await tx.query("select public.set_join_link_window($1, $2, $3::timestamptz, $4::timestamptz)", [id, lid, b.validFrom, b.validUntil]);
    return { ok: true };
  });
});
