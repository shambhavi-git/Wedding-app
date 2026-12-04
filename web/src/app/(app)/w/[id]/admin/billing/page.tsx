"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can } from "@/lib/client/types";
import { confirmDemo, startCheckout } from "@/lib/client/pay";
import { UpiPaySheet, type UpiOrder } from "@/components/shared/UpiPaySheet";
import { shortDay } from "@/lib/client/format";
import { EXTRA_GUESTS_BLOCK, EXTRA_PHOTOS_BLOCK, PACKS, packById, packRank, rupees, type PackId } from "@/lib/packs";
import { PackPicker, packTotal } from "@/components/shared/PackPicker";
import { BackHeader, PetalBurst, Sheet, useToast } from "@/components/ui/kit";
import { IconLock } from "@/components/motifs/Icons";

type Order = { id: string; pack_id: string; kind: string; extra_guest_blocks: number; extra_photo_blocks: number; amount_paise: number; status: string; created_at: string; paid_at: string | null };

export default function BillingPage() {
  return (
    <Suspense>
      <Billing />
    </Suspense>
  );
}

function Billing() {
  const b = useBundle();
  const toast = useToast();
  const params = useSearchParams();
  const w = b.wedding;
  const current = packById(w.pack_id);
  const live = w.status !== "draft" && current;
  const orders = useLoad<{ orders: Order[] }>(`/api/w/${w.id}/orders`);
  const pre = params.get("pack") as PackId | null;
  const [sel, setSel] = useState<PackId>(pre && packRank(pre) > packRank(w.pack_id) ? pre : live ? (PACKS.find((p) => packRank(p.id) > packRank(w.pack_id))?.id ?? current!.id) : "utsav");
  const [extra, setExtra] = useState(0);
  const [photos, setPhotos] = useState(0);
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState<{ orderId: string; amountPaise: number } | null>(null);
  const [upi, setUpi] = useState<UpiOrder | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const allowed = can(b.me, "billing");

  const target = packById(sel)!;
  const sameAsCurrent = live && sel === w.pack_id;
  const total = packTotal(sel, live ? w.pack_id : null, extra, photos);

  async function pay() {
    setBusy(true);
    try {
      const r = await startCheckout(w.id, sameAsCurrent ? w.pack_id! : sel, extra, photos, { description: `${target.name} - ${w.couple_one} & ${w.couple_two}` });
      if ("demo" in r) setDemo({ orderId: r.demo.orderId, amountPaise: r.demo.amountPaise });
      else if ("upi" in r) setUpi(r.upi);
      else await done();
    } catch (e) {
      if ((e as Error).message !== "dismissed") toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }
  async function done() {
    setDemo(null);
    await b.refresh();
    await orders.reload();
    setExtra(0);
    setPhotos(0);
    setCelebrate(true);
    toast("Payment confirmed");
    setTimeout(() => setCelebrate(false), 2500);
  }

  return (
    <main className="page relative pb-10">
      {celebrate && <PetalBurst count={30} />}
      <BackHeader kicker="Your wedding" title="Pack & payments" back={`/w/${w.id}/admin/more`} />
      <div className="space-y-4 px-4">
        {live ? (
          <div className="card-dark p-5">
            <p className="font-royal text-[10px] tracking-[0.3em] text-gold-light">CURRENT PACK</p>
            <p className="mt-1 font-display text-3xl font-semibold text-primary-ink">{current!.name}</p>
            <p className="text-primary-ink/80">{w.guest_cap === null ? "Unlimited guests" : `${w.guests_joined} of ${w.guest_cap} guests`} · {w.photo_cap === null ? "unlimited photos" : `${w.photos_used} of ${w.photo_cap} photos used`}</p>
          </div>
        ) : (
          <div className="card-dark p-5">
            <p className="font-display text-2xl font-semibold text-primary-ink">Go live</p>
            <p className="text-primary-ink/80">Everything you&apos;ve set up stays. Guests can join the moment payment is confirmed.</p>
          </div>
        )}

        {!allowed && <p className="flex items-center gap-2 rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm ring-1 ring-line"><IconLock className="h-4 w-4 text-gold-deep" /> Only the main owner (or a co-owner they allow) can make payments.</p>}

        <PackPicker
          selected={sel}
          onSelect={setSel}
          current={live ? w.pack_id : null}
          extraGuests={extra}
          setExtraGuests={setExtra}
          extraPhotos={photos}
          setExtraPhotos={setPhotos}
          functionCount={b.functions.length}
        />

        <button className="btn btn-gold btn-block text-[17px]" disabled={!allowed || busy || total <= 0} onClick={() => void pay()}>
          {busy ? "Opening payment…" : total > 0 ? `Pay ${rupees(total)}` : "Choose an upgrade or extra guests"}
        </button>
        <p className="text-center text-xs text-ink-soft">Prices include GST. Upgrades charge only the difference.</p>

        {orders.data?.orders.length ? (
          <section>
            <h2 className="kicker mb-2">Payments</h2>
            <ul className="card divide-y divide-line-soft overflow-hidden">
              {orders.data.orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between px-4 py-3 text-[15px]">
                  <span>
                    {o.kind === "addons" || o.kind === "guests"
                      ? [o.extra_guest_blocks ? `${o.extra_guest_blocks * EXTRA_GUESTS_BLOCK} more guests` : "", o.extra_photo_blocks ? `${o.extra_photo_blocks * EXTRA_PHOTOS_BLOCK} more photos` : ""].filter(Boolean).join(" + ")
                      : `${packById(o.pack_id)?.name} ${o.kind === "upgrade" ? "upgrade" : "pack"}`}
                    <span className="block text-xs text-ink-soft">{shortDay(o.paid_at ?? o.created_at)} · {o.status}</span>
                  </span>
                  <span className="font-display text-lg">{rupees(o.amount_paise)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <UpiPaySheet
        order={upi}
        onClose={() => setUpi(null)}
        onTestPaid={async (orderId) => {
          await confirmDemo(orderId);
          setUpi(null);
          await done();
        }}
        onClaimed={async () => {
          setUpi(null);
          await orders.reload();
          toast("Payment sent for confirmation - we'll unlock it shortly");
        }}
      />
      <Sheet open={Boolean(demo)} onClose={() => setDemo(null)} title="Test payment">
        <p className="-mt-1 text-ink-soft">Test mode: no money will be taken.</p>
        <p className="card my-5 p-4 text-center font-display text-4xl font-semibold text-primary">{demo ? rupees(demo.amountPaise) : ""}</p>
        <button className="btn btn-primary btn-block" disabled={busy} onClick={async () => {
          if (!demo) return;
          setBusy(true);
          try {
            await confirmDemo(demo.orderId);
            await done();
          } catch (e) {
            toast(friendly(e), "error");
          } finally {
            setBusy(false);
          }
        }}>Complete test payment</button>
      </Sheet>
    </main>
  );
}
