import { z } from "zod";
import { asService } from "@/lib/server/db";
import { HttpError, body, handle, requireHost } from "@/lib/server/http";
import { markPaid, verifyCheckoutSignature } from "@/lib/server/payments";

const Schema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

/** Razorpay checkout success: verify the signature server-side, then unlock. */
export const POST = handle(async (req) => {
  await requireHost();
  const b = await body(req, Schema);
  if (!verifyCheckoutSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
    throw new HttpError(400, "payment_signature_invalid");
  }
  const weddingId = await asService((tx) => markPaid(tx, { razorpayOrderId: b.razorpay_order_id }, b.razorpay_payment_id));
  return { ok: true, weddingId };
});
