"use client";

import { api } from "./api";

type Order = {
  orderId: string;
  provider: "razorpay" | "demo" | "upi";
  upiLink?: string;
  reference?: string;
  testAllowed?: boolean;
  razorpayOrderId?: string;
  keyId?: string;
  amountPaise: number;
  kind: string;
};

declare global {
  interface Window {
    Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("payment_provider_error"));
    document.head.appendChild(s);
  });
}

/**
 * Pay for a pack (or upgrade / extra guests). Resolves when the server has
 * confirmed payment; rejects if the buyer closes the sheet or payment fails.
 * In test mode the caller shows its own confirmation sheet and calls
 * confirmDemo().
 */
export async function startCheckout(
  weddingId: string,
  packId: string,
  extraGuestBlocks: number,
  extraPhotoBlocks: number,
  prefill: { name?: string; email?: string | null; phone?: string | null; description: string },
): Promise<{ demo: Order } | { upi: { orderId: string; amountPaise: number; upiLink: string; reference: string; testAllowed: boolean } } | { paid: true }> {
  const order = await api<Order>(`/api/w/${weddingId}/checkout`, { body: { packId, extraGuestBlocks, extraPhotoBlocks } });
  if (order.provider === "demo") return { demo: order };
  if (order.provider === "upi")
    return { upi: { orderId: order.orderId, amountPaise: order.amountPaise, upiLink: order.upiLink!, reference: order.reference!, testAllowed: Boolean(order.testAllowed) } };
  await loadRazorpay();
  await new Promise<void>((resolve, reject) => {
    const rz = new window.Razorpay!({
      key: order.keyId,
      order_id: order.razorpayOrderId,
      amount: order.amountPaise,
      currency: "INR",
      name: "Jharokha",
      description: prefill.description,
      prefill: { name: prefill.name, email: prefill.email ?? undefined, contact: prefill.phone ?? undefined },
      theme: { color: "#7a1325" },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        try {
          await api("/api/payments/verify", { body: r });
          resolve();
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => reject(new Error("dismissed")) },
    });
    rz.on("payment.failed", () => reject(new Error("payment_failed")));
    rz.open();
  });
  return { paid: true };
}

export const confirmDemo = (orderId: string) => api("/api/payments/demo", { body: { orderId } });
