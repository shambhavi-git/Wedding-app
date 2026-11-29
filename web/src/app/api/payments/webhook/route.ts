import { asService } from "@/lib/server/db";
import { errorResponse } from "@/lib/server/http";
import { markPaid, verifyWebhookSignature } from "@/lib/server/payments";

/**
 * Razorpay webhook (payment.captured / order.paid). Signature checked on the
 * raw body; each event is processed once (payment_events). Catches payments
 * where the browser closed before the checkout callback ran.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, sig)) return Response.json({ error: "bad_signature" }, { status: 400 });
  try {
    const evt = JSON.parse(raw) as {
      event: string;
      payload?: { payment?: { entity?: { id: string; order_id: string } }; order?: { entity?: { id: string } } };
    };
    const eventId = req.headers.get("x-razorpay-event-id") ?? `${evt.event}:${evt.payload?.payment?.entity?.id ?? evt.payload?.order?.entity?.id}`;
    await asService(async (tx) => {
      const inserted = await tx.query(
        `insert into public.payment_events (razorpay_event_id, event_type, payload) values ($1, $2, $3::jsonb)
         on conflict (razorpay_event_id) do nothing returning razorpay_event_id`,
        [eventId, evt.event, raw],
      );
      if (!inserted.length) return; // already processed
      if (evt.event === "payment.captured" || evt.event === "order.paid") {
        const orderId = evt.payload?.payment?.entity?.order_id ?? evt.payload?.order?.entity?.id;
        if (orderId) await markPaid(tx, { razorpayOrderId: orderId }, evt.payload?.payment?.entity?.id ?? null);
      }
      await tx.query("update public.payment_events set processed_at = now() where razorpay_event_id = $1", [eventId]);
    });
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
