import { z } from "zod";
import { asService } from "@/lib/server/db";
import { requireFounder } from "@/lib/server/founder";
import { HttpError, body, handle, uuid } from "@/lib/server/http";
import { markPaid } from "@/lib/server/payments";

const Schema = z.object({ action: z.enum(["confirm", "reject"]) });

/**
 * The founder checked the bank: confirm a UPI payment (the pack unlocks at
 * once) or mark it not received (the buyer can pay again).
 */
export const POST = handle<{ oid: string }>(async (req, p) => {
  const oid = uuid.parse(p.oid);
  await requireFounder();
  const b = await body(req, Schema);
  return asService(async (tx) => {
    const [o] = await tx.query<{ wedding_id: string; status: string; utr: string | null }>(
      "select wedding_id, status, utr from public.orders where id = $1 for update",
      [oid],
    );
    if (!o) throw new HttpError(404, "order_not_found");
    if (o.status === "paid") return { ok: true };
    if (o.status !== "claimed") throw new HttpError(409, "order_closed");
    if (b.action === "confirm") {
      await markPaid(tx, { orderId: oid }, o.utr ? `upi_${o.utr}` : null);
    } else {
      await tx.query("update public.orders set status = 'failed' where id = $1", [oid]);
      await tx.query(
        "insert into public.audit_log (wedding_id, actor_id, action, target) values ($1, null, 'order.not_received', $2)",
        [o.wedding_id, JSON.stringify({ order_id: oid })],
      );
    }
    return { ok: true };
  });
});
