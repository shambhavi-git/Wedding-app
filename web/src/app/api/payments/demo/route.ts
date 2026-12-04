import { z } from "zod";
import { env } from "@/lib/server/env";
import { asService, asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireHost, uuid } from "@/lib/server/http";
import { markPaid } from "@/lib/server/payments";
import { isFounder } from "@/lib/server/founder";

const Schema = z.object({ orderId: uuid });

/**
 * Simulated payment. Exists only locally or when DEMO_PAYMENTS=1 is set on a
 * deployment before Razorpay is connected; the UI labels it clearly.
 */
export const POST = handle(async (req) => {
  if (!env.demoPayments()) throw new HttpError(404, "not_found");
  const s = await requireHost();
  // With real UPI payments on, only the Jharokha team can unlock without paying.
  if (env.platformUpiId() && !(await isFounder(s.sub, s.is_anonymous))) throw new HttpError(404, "not_found");
  const b = await body(req, Schema);
  const [o] = await asUser(s, (tx) =>
    tx.query<{ wedding_id: string }>("select wedding_id from public.orders where id = $1 and created_by = auth.uid()", [b.orderId]),
  );
  if (!o) throw new HttpError(404, "order_not_found");
  const weddingId = await asService((tx) => markPaid(tx, { orderId: b.orderId }, `demo_${Date.now()}`));
  return { ok: true, weddingId };
});
