import { asUser } from "@/lib/server/db";
import { handle, requireSession, uuid } from "@/lib/server/http";

/** Payments for this wedding (admins only; the database hides orders from guests). */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const orders = await asUser(s, (tx) =>
    tx.query(
      `select id, pack_id, kind, extra_guest_blocks, extra_photo_blocks, amount_paise::float8 as amount_paise, status, created_at, paid_at
       from public.orders where wedding_id = $1 and status <> 'created' order by created_at desc`,
      [id],
    ),
  );
  return { orders };
});
