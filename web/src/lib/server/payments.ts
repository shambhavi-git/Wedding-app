import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, razorpayEnabled } from "./env";
import { asService, asUser, type Tx } from "./db";
import type { Session } from "./auth";
import { EXTRA_GUESTS_PRICE_PAISE, EXTRA_PHOTOS_PRICE_PAISE, guestCap, packById, packRank, photoCap, type PackId } from "@/lib/packs";
import { HttpError } from "./http";
import { isFounder } from "./founder";

/**
 * Checkout. The server computes every amount from lib/packs.ts; the client
 * only says which pack and how many extra guest blocks. A pack unlocks only
 * after the payment is verified (signature) or confirmed by Razorpay's webhook.
 *
 *  - purchase: first payment for a draft wedding
 *  - upgrade : move to a bigger pack; pays the difference
 *  - addons  : extra guests (blocks of 100) and/or photo space (blocks of 500)
 */
export type Quote = {
  kind: "purchase" | "upgrade" | "addons";
  packId: PackId;
  extraGuestBlocks: number;
  extraPhotoBlocks: number;
  amountPaise: number;
};

export async function quote(tx: Tx, weddingId: string, packId: PackId, extraGuestBlocks: number, extraPhotoBlocks: number): Promise<Quote> {
  const pack = packById(packId);
  if (!pack) throw new HttpError(400, "invalid_pack");
  const [w] = await tx.query<{ status: string; pack_id: string | null }>("select status, pack_id from public.weddings where id = $1", [weddingId]);
  if (!w) throw new HttpError(404, "not_found");
  const current = packById(w.pack_id);
  const live = Boolean(current) && w.status !== "draft";
  // A pack must cover what the wedding already has (functions, co-owners).
  if (!live || packRank(packId) > packRank(current!.id)) {
    const [{ fns, cos }] = await tx.query<{ fns: number; cos: number }>(
      `select (select count(*)::int from public.functions where wedding_id = $1) as fns,
              (select count(*)::int from public.memberships where wedding_id = $1 and role = 'co_host' and status = 'active') as cos`,
      [weddingId],
    );
    if (pack.functions !== null && fns > pack.functions) throw new HttpError(409, "too_many_functions_for_pack");
    if (cos > pack.coHosts) throw new HttpError(409, "too_many_co_hosts_for_pack");
  }
  const target = live && packRank(packId) <= packRank(current!.id) ? current! : pack;
  // Unlimited packs need no extra space.
  const photos = target.photos === null ? 0 : extraPhotoBlocks;
  extraGuestBlocks = target.guests === null ? 0 : extraGuestBlocks;
  const extras = extraGuestBlocks * EXTRA_GUESTS_PRICE_PAISE + photos * EXTRA_PHOTOS_PRICE_PAISE;
  if (!live) return { kind: "purchase", packId, extraGuestBlocks, extraPhotoBlocks: photos, amountPaise: pack.pricePaise + extras };
  if (packRank(packId) > packRank(current!.id)) {
    return { kind: "upgrade", packId, extraGuestBlocks, extraPhotoBlocks: photos, amountPaise: pack.pricePaise - current!.pricePaise + extras };
  }
  if (extras <= 0) throw new HttpError(400, "nothing_to_buy");
  return { kind: "addons", packId: current!.id, extraGuestBlocks, extraPhotoBlocks: photos, amountPaise: extras };
}

export async function createOrder(session: Session, weddingId: string, packId: PackId, extraGuestBlocks: number, extraPhotoBlocks = 0) {
  // The buyer must hold the billing permission (owner always does).
  const allowed = await asUser(session, async (tx) => {
    const [r] = await tx.query<{ ok: boolean }>("select private.can($1, 'billing') as ok", [weddingId]);
    return r?.ok;
  });
  if (!allowed) throw new HttpError(403, "not_allowed");

  return asService(async (tx) => {
    const q = await quote(tx, weddingId, packId, extraGuestBlocks, extraPhotoBlocks);
    const [order] = await tx.query<{ id: string }>(
      `insert into public.orders (wedding_id, pack_id, amount_paise, status, created_by, kind, extra_guest_blocks, extra_photo_blocks)
       values ($1, $2, $3, 'created', $4, $5, $6, $7) returning id`,
      [weddingId, q.packId, q.amountPaise, session.sub, q.kind, q.extraGuestBlocks, q.extraPhotoBlocks],
    );
    if (razorpayEnabled()) {
      const res = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          authorization: "Basic " + Buffer.from(`${env.razorpayKeyId()}:${env.razorpayKeySecret()}`).toString("base64"),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          amount: q.amountPaise,
          currency: "INR",
          receipt: order.id,
          notes: { wedding_id: weddingId, order_id: order.id, kind: q.kind },
        }),
        cache: "no-store",
      });
      if (!res.ok) throw new HttpError(502, "payment_provider_error");
      const rz = (await res.json()) as { id: string };
      await tx.query("update public.orders set razorpay_order_id = $2 where wedding_id = $1 and id = $3", [weddingId, rz.id, order.id]);
      return { orderId: order.id, provider: "razorpay" as const, razorpayOrderId: rz.id, keyId: env.razorpayKeyId(), ...q };
    }
    const upi = env.platformUpiId();
    if (upi) {
      // Pay by UPI to the platform's UPI ID; the note carries a short code so
      // the founder can match the payment, and the amount is filled in.
      const reference = "JH-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
      await tx.query("update public.orders set reference = $3 where wedding_id = $1 and id = $2", [weddingId, order.id, reference]);
      const link = `upi://pay?${new URLSearchParams({ pa: upi, pn: "Jharokha", am: (q.amountPaise / 100).toFixed(2), cu: "INR", tn: `Jharokha ${reference}` })}`;
      // Only the Jharokha team may unlock without paying (to try every pack).
      const testAllowed = env.demoPayments() && (await isFounder(session.sub, session.is_anonymous));
      return { orderId: order.id, provider: "upi" as const, upiLink: link, reference, testAllowed, ...q };
    }
    if (env.demoPayments()) return { orderId: order.id, provider: "demo" as const, ...q };
    throw new HttpError(503, "payments_not_configured");
  });
}

/** Mark an order paid and unlock what it bought. Idempotent. */
export async function markPaid(tx: Tx, where: { orderId?: string; razorpayOrderId?: string }, paymentId: string | null) {
  const [o] = await tx.query<{ wedding_id: string; id: string; status: string; pack_id: PackId; extra_guest_blocks: number }>(
    `select wedding_id, id, status, pack_id, extra_guest_blocks from public.orders
     where ($1::uuid is not null and id = $1::uuid) or ($2::text is not null and razorpay_order_id = $2::text)
     for update`,
    [where.orderId ?? null, where.razorpayOrderId ?? null],
  );
  if (!o) throw new HttpError(404, "order_not_found");
  if (o.status === "paid") return o.wedding_id;
  await tx.query(
    "update public.orders set status = 'paid', paid_at = now(), razorpay_payment_id = coalesce($3, razorpay_payment_id) where wedding_id = $1 and id = $2",
    [o.wedding_id, o.id, paymentId],
  );
  const [w] = await tx.query<{ pack_id: string | null }>("select pack_id from public.weddings where id = $1", [o.wedding_id]);
  const best = packRank(o.pack_id) > packRank(w.pack_id) ? o.pack_id : (w.pack_id as PackId);
  const pack = packById(best)!;
  const [{ blocks, photo_blocks }] = await tx.query<{ blocks: number; photo_blocks: number }>(
    `select coalesce(sum(extra_guest_blocks), 0)::int as blocks, coalesce(sum(extra_photo_blocks), 0)::int as photo_blocks
     from public.orders where wedding_id = $1 and status = 'paid'`,
    [o.wedding_id],
  );
  await tx.query(
    `update public.weddings
     set status = case when status = 'archived' then status else 'active' end,
         pack_id = $2, guest_cap = $3, photo_cap = $4, function_cap = $5, co_host_cap = $6,
         purge_after = coalesce(ends_on, starts_on, current_date) + $7::int
     where id = $1`,
    [o.wedding_id, best, guestCap(pack, blocks), photoCap(pack, photo_blocks), pack.functions, pack.coHosts, pack.galleryDays],
  );
  await tx.query(
    "insert into public.audit_log (wedding_id, actor_id, action, target) values ($1, null, 'order.paid', $2)",
    [o.wedding_id, JSON.stringify({ order_id: o.id, pack_id: o.pack_id, payment_id: paymentId })],
  );
  return o.wedding_id;
}

export function verifyCheckoutSignature(razorpayOrderId: string, paymentId: string, signature: string) {
  const secret = env.razorpayKeySecret();
  if (!secret) return false;
  const want = createHmac("sha256", secret).update(`${razorpayOrderId}|${paymentId}`).digest("hex");
  return safeEq(want, signature);
}

export function verifyWebhookSignature(raw: string, signature: string) {
  const secret = env.razorpayWebhookSecret();
  if (!secret) return false;
  const want = createHmac("sha256", secret).update(raw).digest("hex");
  return safeEq(want, signature);
}

function safeEq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b ?? "");
  return x.length === y.length && timingSafeEqual(x, y);
}
