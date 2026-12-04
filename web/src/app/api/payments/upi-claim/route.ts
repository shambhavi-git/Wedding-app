import { z } from "zod";
import { asService, asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireHost, uuid } from "@/lib/server/http";

const Schema = z.object({
  orderId: uuid,
  utr: z.string().trim().regex(/^\d{12}$/, "invalid_utr"),
});

/**
 * The buyer has paid by UPI and gives the 12-digit transaction reference. The
 * order waits for the founder to confirm the money arrived (founder console),
 * then the pack unlocks. A reference can be used for one order only.
 */
export const POST = handle(async (req) => {
  const s = await requireHost();
  const b = await body(req, Schema);
  const [o] = await asUser(s, (tx) =>
    tx.query<{ wedding_id: string; status: string }>(
      "select wedding_id, status from public.orders where id = $1 and created_by = auth.uid()",
      [b.orderId],
    ),
  );
  if (!o) throw new HttpError(404, "order_not_found");
  if (o.status === "paid") return { ok: true, status: "paid" };
  if (o.status !== "created" && o.status !== "claimed") throw new HttpError(409, "order_closed");
  await asService(async (tx) => {
    const [used] = await tx.query(
      "select 1 from public.orders where utr = $1 and id <> $2 and status in ('claimed', 'paid')",
      [b.utr, b.orderId],
    );
    if (used) throw new HttpError(409, "utr_already_used");
    await tx.query(
      "update public.orders set status = 'claimed', utr = $3, claimed_at = now() where wedding_id = $1 and id = $2",
      [o.wedding_id, b.orderId, b.utr],
    );
    await tx.query(
      "insert into public.audit_log (wedding_id, actor_id, action, target) values ($1, $2, 'order.claimed', $3)",
      [o.wedding_id, s.sub, JSON.stringify({ order_id: b.orderId })],
    );
  });
  return { ok: true, status: "claimed" };
});
