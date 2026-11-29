import { z } from "zod";
import { asService } from "@/lib/server/db";
import { env } from "@/lib/server/env";
import { requireFounder } from "@/lib/server/founder";
import { HttpError, body, handle, uuid } from "@/lib/server/http";

const Schema = z.object({ action: z.literal("reset_test") });

/**
 * Test mode only (before real payments are switched on): put a wedding back to
 * "not paid yet" so every pack and add-on can be tried again. Test payments are
 * marked refunded so their add-ons stop counting. Refused once any real payment
 * exists, and refused entirely when test payments are off.
 */
export const POST = handle<{ wid: string }>(async (req, p) => {
  const wid = uuid.parse(p.wid);
  await requireFounder();
  await body(req, Schema);
  if (!env.demoPayments()) throw new HttpError(403, "test_mode_off");
  await asService(async (tx) => {
    const [real] = await tx.query<{ n: number }>(
      "select count(*)::int as n from public.orders where wedding_id = $1 and status = 'paid' and coalesce(razorpay_payment_id, '') not like 'demo\\_%'",
      [wid],
    );
    if (real.n) throw new HttpError(409, "has_real_payments");
    await tx.query("update public.orders set status = 'refunded' where wedding_id = $1 and status = 'paid'", [wid]);
    const rows = await tx.query(
      `update public.weddings
       set status = 'draft', pack_id = null, guest_cap = 0, photo_cap = 50, function_cap = null, co_host_cap = 10, purge_after = null
       where id = $1 and status <> 'archived' returning id`,
      [wid],
    );
    if (!rows.length) throw new HttpError(404, "not_found");
    await tx.query(
      "insert into public.audit_log (wedding_id, actor_id, action, target) values ($1, null, 'test.reset', '{}')",
      [wid],
    );
  });
  return { ok: true };
});
