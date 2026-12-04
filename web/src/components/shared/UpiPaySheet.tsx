"use client";

import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { rupees } from "@/lib/packs";
import { QR, Sheet } from "@/components/ui/kit";
import { IconCheck } from "@/components/motifs/Icons";

export type UpiOrder = { orderId: string; amountPaise: number; upiLink: string; reference: string; testAllowed: boolean };

/**
 * Pay for a pack by UPI: scan the QR (or open a UPI app on this phone) with
 * the amount and a reference filled in, then enter the 12-digit transaction
 * ID. We confirm the money arrived, then the pack unlocks.
 */
export function UpiPaySheet({
  order,
  onClose,
  onClaimed,
  onTestPaid,
}: {
  order: UpiOrder | null;
  onClose: () => void;
  onClaimed: () => void;
  onTestPaid: (orderId: string) => Promise<void>;
}) {
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  async function claim() {
    if (!order) return;
    if (!/^\d{12}$/.test(utr)) return setError("The UPI transaction ID has 12 digits - you'll find it on the payment receipt.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/payments/upi-claim", { body: { orderId: order.orderId, utr } });
      setClaimed(true);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  const close = () => {
    const wasClaimed = claimed;
    setUtr("");
    setError(null);
    setClaimed(false);
    if (wasClaimed) onClaimed();
    else onClose();
  };

  return (
    <Sheet open={Boolean(order)} onClose={close} title={claimed ? "Thank you!" : "Pay by UPI"}>
      {order && !claimed && (
        <>
          <div className="card mb-4 p-4 text-center">
            <p className="kicker">Amount</p>
            <p className="font-display text-4xl font-semibold text-primary">{rupees(order.amountPaise)}</p>
          </div>
          <ol className="space-y-4">
            <li>
              <p className="mb-2 font-semibold text-ink">1. Pay with any UPI app</p>
              {touch && (
                <a href={order.upiLink} className="btn btn-gold btn-block mb-3">Pay {rupees(order.amountPaise)} with a UPI app</a>
              )}
              <div className="mx-auto w-fit rounded-3xl bg-surface p-3 ring-1 ring-line">
                <QR value={order.upiLink} size={200} />
              </div>
              <p className="mt-2 text-center text-xs text-ink-soft">
                {touch ? "Or scan this from another phone. " : "Scan with Google Pay, PhonePe, Paytm or your bank's app. "}
                The amount and the reference {order.reference} are filled in.
              </p>
            </li>
            <li>
              <p className="mb-2 font-semibold text-ink">2. Enter the UPI transaction ID</p>
              <input
                className="input text-center text-xl tracking-[0.15em]"
                inputMode="numeric"
                maxLength={12}
                placeholder="12 digits"
                value={utr}
                onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
                aria-label="UPI transaction ID"
              />
              <p className="mt-1 text-xs text-ink-soft">On the payment receipt: &quot;UPI transaction ID&quot; (Google Pay), &quot;UTR&quot; (PhonePe) or &quot;UPI Ref No&quot; (Paytm).</p>
            </li>
          </ol>
          {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block mt-4" disabled={busy || utr.length !== 12} onClick={() => void claim()}>
            {busy ? "Sending…" : "I've paid"}
          </button>
          {order.testAllowed && (
            <button
              className="mt-4 w-full text-center text-sm text-ink-soft underline"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onTestPaid(order.orderId);
                  setUtr("");
                } catch (e) {
                  setError(friendly(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Test mode: unlock without paying
            </button>
          )}
        </>
      )}
      {order && claimed && (
        <div className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success text-white"><IconCheck className="h-8 w-8" /></span>
          <p className="mt-4 text-[17px] text-ink">We&apos;re confirming your payment of {rupees(order.amountPaise)}.</p>
          <p className="mt-1 text-ink-soft">Your pack unlocks as soon as it&apos;s confirmed - usually within a few hours. Keep setting up your wedding meanwhile; everything is saved.</p>
          <button className="btn btn-primary btn-block mt-5" onClick={close}>Continue</button>
        </div>
      )}
    </Sheet>
  );
}
