import { z } from "zod";
import { asService, asUser } from "@/lib/server/db";
import { env } from "@/lib/server/env";
import { HttpError, body, handle, requireHost, uuid } from "@/lib/server/http";
import { guestCap, packById, photoCap } from "@/lib/packs";

const Schema = z.object({ pack: z.enum(["shagun", "utsav", "shahi"]).nullable() });

/**
 * Test mode only: put the wedding on any pack (or back to "not live yet")
 * instantly, with no payment, so every feature can be explored. Refused as
 * soon as real payments are switched on. Needs the payments control.
 */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  if (!env.demoPayments() || env.platformUpiId()) throw new HttpError(404, "not_found");
  const s = await requireHost();
  const b = await body(req, Schema);
  const [ok] = await asUser(s, (tx) => tx.query<{ ok: boolean }>("select private.can($1, 'billing') as ok", [id]));
  if (!ok?.ok) throw new HttpError(403, "not_allowed");

  await asService(async (tx) => {
    if (b.pack === null) {
      await tx.query(
        `update public.weddings set status = 'draft', pack_id = null, guest_cap = 0, photo_cap = 50,
           function_cap = null, co_host_cap = 10, purge_after = null
         where id = $1 and status <> 'archived'`,
        [id],
      );
    } else {
      const pack = packById(b.pack)!;
      await tx.query(
        `update public.weddings set status = 'active', pack_id = $2, guest_cap = $3, photo_cap = $4,
           function_cap = $5, co_host_cap = $6, purge_after = coalesce(ends_on, starts_on, current_date) + $7::int
         where id = $1 and status <> 'archived'`,
        [id, pack.id, guestCap(pack, 0), photoCap(pack, 0), pack.functions, pack.coHosts, pack.galleryDays],
      );
    }
    await tx.query(
      "insert into public.audit_log (wedding_id, actor_id, action, target) values ($1, $2, 'test.pack', $3)",
      [id, s.sub, JSON.stringify({ pack_id: b.pack })],
    );
  });
  return { ok: true };
});
