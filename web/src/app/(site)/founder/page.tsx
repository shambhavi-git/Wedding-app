"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, friendly } from "@/lib/client/api";
import { relative, dateOnly } from "@/lib/client/format";
import { packById } from "@/lib/packs";
import { APP_NAME } from "@/lib/brand";
import { Spinner, useConfirm, useToast } from "@/components/ui/kit";

type Totals = {
  weddings: number; active: number; drafts: number; guests: number; photos: number; photo_bytes: number;
  revenue_paise: number; test_paise: number; open_removals: number; open_claims: number;
};
type Claim = {
  id: string; wedding_id: string; title: string; pack_id: string; kind: string; amount_paise: number; reference: string | null; utr: string | null;
  claimed_at: string; buyer_name: string | null; buyer_email: string | null; buyer_phone: string | null;
};
type W = {
  id: string; title: string; status: string; pack_id: string | null; city: string | null; starts_on: string | null; created_at: string;
  purge_after: string | null; guest_cap: number | null; photo_cap: number | null; owner_name: string | null; owner_email: string | null;
  owner_phone: string | null; guests: number; co_hosts: number; photos: number; paid_paise: number; test_orders: number;
};
type O = { id: string; wedding_id: string; title: string; pack_id: string; kind: string; amount_paise: number; status: string; created_at: string; test: boolean };
type R = { id: string; title: string; reason: string | null; created_at: string; by: string | null; uploader_name: string; thumbUrl: string | null };
type Data = { totals: Totals; claims: Claim[]; weddings: W[]; orders: O[]; removals: R[] };

const inr = (p: number) => "₹" + Math.round(p / 100).toLocaleString("en-IN");
const gb = (b: number) => (b / 1024 ** 3).toFixed(2) + " GB";

/** Founder console: every wedding, takings and removal requests. Only for platform admins. */
export default function Founder() {
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "signin" | "denied" | "error">("loading");
  const [tab, setTab] = useState<"weddings" | "orders" | "removals" | "claims">("weddings");
  const [q, setQ] = useState("");

  async function load() {
    try {
      setData(await api<Data>("/api/founder"));
      setState("ok");
    } catch (e) {
      if (e instanceof ApiError && (e.code === "not_signed_in" || e.code === "host_sign_in_required")) setState("signin");
      else if (e instanceof ApiError && e.code === "not_found") setState("denied");
      else setState("error");
    }
  }
  useEffect(() => { void load(); }, []);

  const weddings = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.weddings ?? []).filter((w) => !s || [w.title, w.owner_name, w.owner_email, w.owner_phone, w.city].some((x) => x?.toLowerCase().includes(s)));
  }, [data, q]);

  async function resetTest(w: W) {
    if (!(await confirm({ title: `Reset ${w.title} to unpaid?`, body: "Test mode only. The wedding goes back to 'setting up' with no pack, so every pack and add-on can be tried again. Guests, itinerary and photos stay.", action: "Reset" }))) return;
    try {
      await api(`/api/founder/weddings/${w.id}`, { body: { action: "reset_test" } });
      toast("Back to unpaid - choose any pack again");
      await load();
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  async function decide(c: Claim, action: "confirm" | "reject") {
    if (!(await confirm({
      title: action === "confirm" ? `Confirm ${inr(c.amount_paise)} from ${c.title}?` : "Mark this payment as not received?",
      body: action === "confirm"
        ? `Only confirm after you see ${inr(c.amount_paise)} in your bank or UPI app with transaction ID ${c.utr}. The pack unlocks immediately.`
        : "The buyer can pay again. Nothing is unlocked.",
      action: action === "confirm" ? "Money received - unlock" : "Not received",
      danger: action === "reject",
    }))) return;
    try {
      await api(`/api/founder/orders/${c.id}`, { body: { action } });
      toast(action === "confirm" ? "Unlocked" : "Marked as not received");
      await load();
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  async function resolve(r: R, action: "remove" | "keep") {
    if (action === "remove" && !(await confirm({ title: "Remove this photo for good?", body: "The file is deleted and can't be brought back. It still counts toward the wedding's photo space.", action: "Remove for good", danger: true }))) return;
    try {
      await api(`/api/founder/removals/${r.id}`, { body: { action } });
      toast(action === "remove" ? "Photo removed" : "Kept hidden; request closed");
      await load();
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  if (state !== "ok" || !data) {
    return (
      <main className="jaali grid min-h-dvh place-items-center px-6 text-center">
        <div className="paper max-w-sm rounded-[28px] p-7 text-ink">
          <p className="kicker">{APP_NAME} · Founder</p>
          {state === "loading" ? <div className="py-8"><Spinner /></div> : (
            <>
              <h1 className="title mt-1 text-3xl">{state === "signin" ? "Please sign in" : state === "denied" ? "Not available" : "Couldn't load"}</h1>
              <p className="mt-2 text-ink-soft">{state === "signin" ? "Sign in with your founder email first." : state === "denied" ? "This page is only for the Jharokha team." : "Please try again."}</p>
              {state === "signin" ? <Link href="/signin?next=/founder" className="btn btn-primary btn-block mt-5">Sign in</Link> : <button className="btn btn-primary btn-block mt-5" onClick={() => void load()}>Try again</button>}
            </>
          )}
        </div>
      </main>
    );
  }

  const t = data.totals;
  const stats = [
    { k: "Takings", v: inr(t.revenue_paise), s: t.test_paise ? `+ ${inr(t.test_paise)} test payments` : "real payments only" },
    { k: "Weddings", v: String(t.weddings), s: `${t.active} live · ${t.drafts} setting up` },
    { k: "Guests joined", v: t.guests.toLocaleString("en-IN"), s: "across all weddings" },
    { k: "Photos", v: t.photos.toLocaleString("en-IN"), s: `${gb(t.photo_bytes)} stored` },
  ];
  return (
    <main className="min-h-dvh bg-bg pb-16">
      <header className="jaali px-4 pb-6 pt-8 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <p className="font-royal text-xs tracking-[0.4em] text-gold-light">{APP_NAME.toUpperCase()} · FOUNDER</p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-primary-ink">Console</h1>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.k} className="rounded-2xl bg-white/5 p-4 ring-1 ring-gold-light/25">
                <p className="text-xs text-primary-ink/70">{s.k}</p>
                <p className="mt-1 font-display text-3xl font-semibold text-gold-light">{s.v}</p>
                <p className="text-xs text-primary-ink/60">{s.s}</p>
              </div>
            ))}
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto" role="tablist">
          <button role="tab" className="chip" aria-selected={tab === "claims"} onClick={() => setTab("claims")}>
            To confirm{t.open_claims ? ` (${t.open_claims})` : ""}
          </button>
          <button role="tab" className="chip" aria-selected={tab === "weddings"} onClick={() => setTab("weddings")}>Weddings</button>
          <button role="tab" className="chip" aria-selected={tab === "orders"} onClick={() => setTab("orders")}>Payments</button>
          <button role="tab" className="chip" aria-selected={tab === "removals"} onClick={() => setTab("removals")}>
            Removal requests{t.open_removals ? ` (${t.open_removals})` : ""}
          </button>
        </div>

        {tab === "claims" && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {data.claims.map((c) => (
              <article key={c.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-xl font-semibold text-primary">{c.title}</h2>
                    <p className="text-sm text-ink-soft">{c.kind === "purchase" ? "New" : c.kind === "upgrade" ? "Upgrade" : "Add-ons"} · {packById(c.pack_id)?.name} · {relative(c.claimed_at)}</p>
                  </div>
                  <p className="flex-none font-display text-2xl font-semibold text-primary">{inr(c.amount_paise)}</p>
                </div>
                <dl className="mt-3 space-y-1 rounded-xl bg-surface p-3 text-sm ring-1 ring-line-soft">
                  <div className="flex justify-between gap-3"><dt className="text-ink-soft">UPI transaction ID</dt><dd className="font-mono font-semibold text-ink">{c.utr}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-ink-soft">Reference</dt><dd className="font-mono text-ink">{c.reference}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-ink-soft">Buyer</dt><dd className="truncate text-ink">{c.buyer_name ?? "-"}</dd></div>
                </dl>
                <p className="mt-2 truncate text-xs text-ink-soft">
                  {c.buyer_phone && <a className="underline" href={`tel:${c.buyer_phone}`}>{c.buyer_phone}</a>} {c.buyer_email && <a className="underline" href={`mailto:${c.buyer_email}`}>{c.buyer_email}</a>}
                </p>
                <div className="mt-3 flex gap-2">
                  <button className="btn btn-primary btn-sm flex-1" onClick={() => void decide(c, "confirm")}>Money received</button>
                  <button className="btn btn-ghost btn-sm flex-1" onClick={() => void decide(c, "reject")}>Not received</button>
                </div>
              </article>
            ))}
            {!data.claims.length && <p className="text-ink-soft">Nothing waiting. When a buyer pays by UPI and sends the transaction ID, it appears here. Check the amount and ID in your bank app, then tap Money received.</p>}
          </div>
        )}

        {tab === "weddings" && (
          <>
            <input className="input mt-4" placeholder="Search couple, owner, email, phone, city" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search weddings" />
            <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {weddings.map((w) => (
                <article key={w.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-xl font-semibold text-primary">{w.title}</h2>
                      <p className="text-sm text-ink-soft">{[w.city, w.starts_on ? dateOnly(w.starts_on) : null].filter(Boolean).join(" · ") || "No date yet"}</p>
                    </div>
                    <span className={`flex-none rounded-full px-2 py-0.5 text-xs ${w.status === "active" ? "bg-success/15 text-success" : w.status === "draft" ? "bg-gold-pale text-gold-deep" : "bg-line-soft text-ink-soft"}`}>
                      {w.status === "active" ? packById(w.pack_id)?.name ?? "Live" : w.status === "draft" ? "Setting up" : "Archived"}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-surface py-2 ring-1 ring-line-soft"><dt className="text-[11px] text-ink-soft">Guests</dt><dd className="font-semibold">{w.guests}{w.guest_cap ? `/${w.guest_cap}` : ""}</dd></div>
                    <div className="rounded-xl bg-surface py-2 ring-1 ring-line-soft"><dt className="text-[11px] text-ink-soft">Photos</dt><dd className="font-semibold">{w.photos}{w.photo_cap ? `/${w.photo_cap}` : ""}</dd></div>
                    <div className="rounded-xl bg-surface py-2 ring-1 ring-line-soft"><dt className="text-[11px] text-ink-soft">Paid</dt><dd className="font-semibold">{inr(w.paid_paise)}</dd></div>
                  </dl>
                  <p className="mt-3 truncate text-sm text-ink">{w.owner_name ?? "Owner"} {w.owner_email && <a className="text-primary underline" href={`mailto:${w.owner_email}`}>{w.owner_email}</a>}</p>
                  <p className="text-xs text-ink-soft">
                    {w.owner_phone ? <a className="underline" href={`tel:${w.owner_phone}`}>{w.owner_phone}</a> : "No phone"} · {w.co_hosts} co-owner{w.co_hosts === 1 ? "" : "s"} · created {relative(w.created_at)}
                    {w.test_orders ? ` · ${w.test_orders} test payment${w.test_orders > 1 ? "s" : ""}` : ""}
                    {w.purge_after ? ` · gallery open till ${dateOnly(w.purge_after)}` : ""}
                  </p>
                  {w.status === "active" && w.test_orders > 0 && w.paid_paise === 0 && (
                    <button className="btn btn-ghost btn-sm mt-3 w-full" onClick={() => void resetTest(w)}>Reset to unpaid (test)</button>
                  )}
                </article>
              ))}
              {!weddings.length && <p className="text-ink-soft">No weddings{q ? " match" : " yet"}.</p>}
            </div>
          </>
        )}

        {tab === "orders" && (
          <ul className="card mt-4 divide-y divide-line-soft overflow-hidden">
            {data.orders.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">{o.title}</span>
                  <span className="text-sm text-ink-soft">{o.kind === "purchase" ? "New" : o.kind === "upgrade" ? "Upgrade" : "Add-ons"} · {packById(o.pack_id)?.name} · {relative(o.created_at)}</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold">{inr(o.amount_paise)}</span>
                  <span className={`text-xs ${o.status === "paid" ? (o.test ? "text-gold-deep" : "text-success") : "text-ink-soft"}`}>{o.status === "paid" ? (o.test ? "Test payment" : "Paid") : o.status}</span>
                </span>
              </li>
            ))}
            {!data.orders.length && <li className="p-5 text-ink-soft">No payments yet.</li>}
          </ul>
        )}

        {tab === "removals" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.removals.map((r) => (
              <article key={r.id} className="card overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.thumbUrl && <img src={r.thumbUrl} alt="" className="aspect-[4/3] w-full object-cover" />}
                <div className="p-4">
                  <p className="font-display text-lg font-semibold text-primary">{r.title}</p>
                  <p className="text-sm text-ink-soft">Asked by {r.by ?? "an admin"} · photo by {r.uploader_name} · {relative(r.created_at)}</p>
                  {r.reason && <p className="mt-2 rounded-xl bg-surface p-2 text-sm italic text-ink ring-1 ring-line-soft">&ldquo;{r.reason}&rdquo;</p>}
                  <div className="mt-3 flex gap-2">
                    <button className="btn btn-danger btn-sm flex-1" onClick={() => void resolve(r, "remove")}>Remove for good</button>
                    <button className="btn btn-ghost btn-sm flex-1" onClick={() => void resolve(r, "keep")}>Keep hidden</button>
                  </div>
                </div>
              </article>
            ))}
            {!data.removals.length && <p className="text-ink-soft">No open requests. The photo is hidden from guests the moment an admin asks.</p>}
          </div>
        )}
      </div>
      {node}
    </main>
  );
}
