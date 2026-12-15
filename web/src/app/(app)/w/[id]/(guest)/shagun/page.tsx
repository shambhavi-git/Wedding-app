"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle, getSalutation } from "@/lib/client/wedding";
import { sectionLive, type Goal } from "@/lib/client/types";
import { rupees } from "@/lib/packs";
import { useT } from "@/lib/client/i18n";
import { Diya, Empty, PetalBurst, QR, Sheet, useToast } from "@/components/ui/kit";
import { Petals } from "@/components/motifs/Petals";
import { CornerFlourish, LotusDivider } from "@/components/motifs/Ornaments";
import { Mandala } from "@/components/motifs/Mandala";
import { GOAL_ICONS, IconCheck, IconChevronRight, IconCopy, IconGift } from "@/components/motifs/Icons";
import { firstName, splitTitle } from "@/lib/client/names";

const QUICK = [50100, 110000, 210000, 510000, 1100000];
type Note = { id: string; goal_id: string | null; goal_title: string | null; amount_paise: number | null; message: string | null; created_at: string; mine: boolean };

/**
 * Shagun by UPI. The guest picks an amount, taps once, and their own UPI app
 * opens with the couple's UPI ID, the amount and their name already filled in -
 * they just enter their PIN. We record the amount as they leave for UPI and
 * ask once, when they're back, whether it went through, so the totals stay
 * honest. The money never passes through us.
 */
export default function Shagun() {
  const b = useBundle();
  const toast = useToast();
  const { t: tt } = useT();
  const [target, setTarget] = useState<Goal | "blessing" | null>(null);
  const [amount, setAmount] = useState<number | null>(110000);
  const [custom, setCustom] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Note[]>([]);
  const [pending, setPending] = useState<{ id: string; link: string; amount: number } | null>(null);
  const [askDone, setAskDone] = useState(false);
  const [fallback, setFallback] = useState(false);
  const left = useRef(false);
  const [celebrate, setCelebrate] = useState(0);
  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(0), 11_500); // the last petal has landed
    return () => clearTimeout(t);
  }, [celebrate]);

  const loadMine = useCallback(() => {
    api<{ notes: Note[] }>(`/api/w/${b.wedding.id}/shagun/notes`).then((r) => setMine(r.notes.filter((n) => n.mine))).catch(() => {});
  }, [b.wedding.id]);
  useEffect(loadMine, [loadMine]);

  // Coming back from the UPI app: ask once whether the payment went through.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden" && pending) left.current = true;
      if (document.visibilityState === "visible" && pending && left.current) {
        left.current = false;
        setFallback(false);
        setAskDone(true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pending]);

  if (!sectionLive(b, "shagun") || !b.shagun)
    return (
      <main className="page px-4 pt-16">
        <Empty icon={<IconGift className="h-8 w-8" />} title={tt("Shagun")} body={tt("The couple hasn't set this up.")} />
      </main>
    );

  const s = b.shagun;
  const couple = `${b.wedding.couple_one} & ${b.wedding.couple_two}`;
  const giver = [splitTitle(b.me.display_name).title ? "" : getSalutation(b.wedding.id), b.me.display_name].filter(Boolean).join(" ");
  const goal = target && target !== "blessing" ? target : null;
  const paise = custom ? Math.round(Number(custom) * 100) : amount;
  const totalFor = (id: string | null) => b.shagunTotals.find((t) => t.goal_id === id);
  const blessingTotal = b.shagunTotals.reduce((n, t) => n + t.total_paise, 0);
  const blessers = b.shagunTotals.reduce((n, t) => n + t.givers, 0);

  const open = (t: Goal | "blessing") => {
    setTarget(t);
    const first = t !== "blessing" && t.suggested_paise.length ? t.suggested_paise[0] : 110000;
    setAmount(first);
    setCustom("");
    setMessage("");
  };

  async function continueToUpi() {
    if (!paise || paise < 100) return;
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>(`/api/w/${b.wedding.id}/shagun/notes`, {
        body: { goalId: goal?.id ?? null, amountPaise: paise, message: message.trim() || null },
      });
      // The guest's name travels with the payment, so the couple's UPI app shows who sent it.
      const note = (goal ? `Shagun from ${giver} - ${goal.title}` : `Shagun from ${giver}`).slice(0, 50);
      const q = new URLSearchParams({ pa: s.upi_id, pn: s.payee_name, am: (paise / 100).toFixed(2), cu: "INR", tn: note });
      const link = `upi://pay?${q.toString()}`;
      setPending({ id, link, amount: paise });
      setTarget(null);
      left.current = false;
      window.location.assign(link);
      // No UPI app took over (e.g. a laptop): show the QR instead.
      setTimeout(() => {
        if (document.visibilityState === "visible" && !left.current) setFallback(true);
      }, 1600);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(ok: boolean, cheer = false) {
    if (!pending) return;
    if (ok && cheer) {
      setCelebrate((n) => n + 1);
      navigator.vibrate?.([10, 40, 18]);
    }
    if (!ok) await api(`/api/w/${b.wedding.id}/shagun/notes/${pending.id}`, { method: "DELETE" }).catch(() => {});
    toast(ok ? tt("Thank you, {name}. {couple} will see your blessing.", { name: firstName(b.me.display_name), couple }) : tt("No problem - nothing was recorded."));
    setPending(null);
    setAskDone(false);
    setFallback(false);
    loadMine();
    void b.refresh();
  }

  return (
    <main className="page px-4 pt-[max(env(safe-area-inset-top),16px)]">
      {/* ------------------------------------------------ the simple blessing */}
      <section className="card-dark relative mt-6 overflow-hidden px-6 pb-6 pt-7 text-center">
        <Mandala className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 text-gold-light/10 slow-spin" />
        <Diya className="mx-auto h-16 w-16" />
        <p className="kicker mt-2 !text-gold-light">{tt("With your blessings")}</p>
        <h1 className="mt-1 font-display text-[34px] font-semibold leading-tight text-primary-ink">{tt("Send a shagun")}</h1>
        <p className="mx-auto mt-2 max-w-xs text-[15px] text-primary-ink/80">
          {s.note || tt("Straight to {couple}, through your own UPI app. Just enter your PIN.", { couple })}
        </p>
        <button className="btn btn-gold btn-block mt-5 text-[17px]" onClick={() => open("blessing")}>{tt("Choose an amount")}</button>
        {s.show_progress && blessers > 0 && (
          <p className="mt-3 text-sm text-gold-light">{tt(blessers === 1 ? "{n} guest has blessed the couple" : "{n} guests have blessed the couple", { n: blessers })}</p>
        )}
      </section>

      {/* ------------------------------------------------ their dreams */}
      {b.goals.length > 0 && (
        <section className="mt-10">
          <div className="text-center">
            <p className="kicker">{tt("Or help with something special")}</p>
            <h2 className="title mt-1 text-[30px]">{tt("Their dreams")}</h2>
            <LotusDivider className="mx-auto mt-2 h-5 w-36 text-gold" />
          </div>
          <div className="mt-5 space-y-4">
            {b.goals.map((g, i) => {
              const Icon = GOAL_ICONS[g.icon] ?? IconGift;
              const t = totalFor(g.id);
              const pct = g.target_paise && t ? Math.min(100, Math.round((t.total_paise / g.target_paise) * 100)) : 0;
              return (
                <button key={g.id} onClick={() => open(g)} className="tap tap-soft rise card-royal relative block w-full p-5 text-left" style={{ "--i": i } as React.CSSProperties}>
                  <CornerFlourish className="absolute right-2 top-2 h-8 w-8 rotate-90 text-gold/40" />
                  <div className="flex items-start gap-4">
                    <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-primary text-gold-light ring-2 ring-gold-light/40"><Icon className="h-7 w-7" /></span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-[24px] font-semibold leading-tight text-primary">{tt(g.title)}</h3>
                      {g.description && <p className="mt-0.5 text-[15px] text-ink-soft">{tt(g.description)}</p>}
                    </div>
                  </div>
                  {(g.target_paise || (s.show_progress && t)) && (
                    <div className="mt-4">
                      {g.target_paise && s.show_progress ? (
                        <FillBar pct={Math.max(pct, t ? 4 : 0)} />
                      ) : null}
                      <div className="mt-2 flex items-baseline justify-between text-sm">
                        <span className="font-semibold text-primary">
                          {s.show_progress ? (t ? tt("{amount} contributed", { amount: rupees(t.total_paise) }) : tt("Be the first")) : ""}
                        </span>
                        <span className="text-ink-soft">
                          {g.target_paise ? tt("needs {amount}", { amount: rupees(g.target_paise) }) : ""}
                          {s.show_progress && t ? ` · ${tt(t.givers === 1 ? "{n} guest" : "{n} guests", { n: t.givers })}` : ""}
                        </span>
                      </div>
                    </div>
                  )}
                  <span className="mt-4 flex items-center justify-center gap-1 rounded-full bg-primary/5 py-2.5 text-[15px] font-medium text-primary ring-1 ring-primary/15">
                    {tt("Contribute")} <IconChevronRight className="h-4 w-4" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {mine.length > 0 && (
        <section className="mt-10">
          <h2 className="kicker mb-3 text-center">{tt("Your blessings")}</h2>
          <div className="space-y-2">
            {mine.map((n) => (
              <div key={n.id} className="card flex items-center gap-3 px-4 py-3 text-[15px]">
                <IconCheck className="h-5 w-5 flex-none text-success" />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-primary">{n.amount_paise ? rupees(n.amount_paise) : tt("Blessing")}</span>
                  <span className="text-ink-soft"> · {n.goal_title ? tt(n.goal_title) : tt("for the couple")}</span>
                  {n.message && <span className="block truncate italic text-ink-soft">“{n.message}”</span>}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="mx-auto mt-8 max-w-xs pb-4 text-center text-xs text-ink-faint">
        {tt("Paid by UPI directly to {name} ({upi}). We never receive or hold your money.", { name: s.payee_name, upi: s.upi_id })}
        {s.show_progress && blessingTotal > 0 ? ` ${tt("Totals show what guests have sent through the app.")}` : ""}
      </p>

      {/* ------------------------------------------------ amount sheet */}
      <Sheet open={target !== null} onClose={() => setTarget(null)} title={goal ? tt(goal.title) : tt("For {couple}", { couple })}>
        <div className="mb-4 flex items-baseline justify-center gap-0.5 rounded-3xl bg-surface py-5 ring-1 ring-line">
          <span className="font-display text-3xl text-ink-soft">₹</span>
          <input
            aria-label={tt("Amount in rupees")}
            inputMode="numeric"
            className="bg-transparent text-left font-display text-5xl font-semibold text-primary outline-none"
            style={{ width: `${Math.max(3, (custom || (amount ? String(amount / 100) : "")).length + 1)}ch` }}
            value={custom || (amount ? String(amount / 100) : "")}
            onChange={(e) => {
              setCustom(e.target.value.replace(/[^\d]/g, "").slice(0, 7));
              setAmount(null);
            }}
          />
        </div>
        <div className="mb-4 flex flex-wrap justify-center gap-2">
          {(goal?.suggested_paise.length ? goal.suggested_paise : QUICK).map((a) => (
            <button key={a} aria-pressed={!custom && amount === a} className="chip" onClick={() => { setAmount(a); setCustom(""); }}>
              {rupees(a)}
            </button>
          ))}
        </div>
        <input className="input mb-4" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={tt("Add a few words for them (optional)")} aria-label={tt("Message")} />
        <button className="btn btn-gold btn-block text-[17px]" disabled={busy || !paise || paise < 100} onClick={() => void continueToUpi()}>
          {busy ? tt("Opening UPI…") : tt("Pay {amount} with UPI", { amount: paise ? rupees(paise) : "" })}
        </button>
        <p className="mt-3 text-center text-sm text-ink-soft">{tt("Opens Google Pay, PhonePe, Paytm or your bank's app with everything filled in.")}</p>
      </Sheet>

      {/* ------------------------------------------------ no UPI app on this device */}
      <Sheet open={fallback && Boolean(pending)} onClose={() => { setFallback(false); setAskDone(true); }} title={tt("Pay from your phone")}>
        <p className="-mt-1 mb-4 text-ink-soft">{tt("Scan this with any UPI app - the amount and the couple's details are filled in.")}</p>
        <div className="mx-auto w-fit rounded-3xl bg-surface p-3 ring-1 ring-line">{pending && <QR value={pending.link} size={210} />}</div>
        <p className="mt-3 text-center font-display text-xl text-primary">{s.upi_id}</p>
        <button className="mx-auto mt-1 flex items-center gap-1.5 text-sm text-primary" onClick={async () => { await navigator.clipboard?.writeText(s.upi_id).catch(() => {}); toast(tt("UPI ID copied")); }}>
          <IconCopy className="h-4 w-4" /> {tt("Copy UPI ID")}
        </button>
        <button className="btn btn-primary btn-block mt-5" onClick={() => { setFallback(false); setAskDone(true); }}>{tt("I've paid")}</button>
      </Sheet>

      {/* ------------------------------------------------ paid: petals and a gold seal */}
      {celebrate > 0 && (
        <div key={celebrate} className="pointer-events-none fixed inset-0 z-[70]" aria-hidden="true">
          <Petals />
          <PetalBurst count={30} />
          <div className="absolute inset-0 grid place-items-center">
            <span className="seal-pop grid h-24 w-24 place-items-center rounded-full bg-gradient-to-b from-gold-light to-gold text-bg-deeper shadow-2xl ring-4 ring-surface">
              <IconCheck className="h-11 w-11" />
            </span>
          </div>
        </div>
      )}

      {/* ------------------------------------------------ back from UPI */}
      <Sheet open={askDone && Boolean(pending)} onClose={() => void confirm(true)} title={tt("Did it go through?")}>
        <p className="-mt-1 mb-5 text-ink-soft">{tt("{amount} to {name}", { amount: pending ? rupees(pending.amount) : "", name: s.payee_name })}</p>
        <button className="btn btn-primary btn-block" onClick={() => void confirm(true, true)}><IconCheck className="h-5 w-5" /> {tt("Yes, it's paid")}</button>
        <button className="btn btn-ghost btn-block mt-2" onClick={() => void confirm(false)}>{tt("No, it didn't go through")}</button>
      </Sheet>
    </main>
  );
}

/** A goal's progress: fills from the left the first time it comes into view. */
function FillBar({ pct }: { pct: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return setShown(true);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setShown(true);
        io.disconnect();
      }
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="h-2.5 overflow-hidden rounded-full bg-gold-pale">
      {/* Full width, slid left: moving it (not resizing it) keeps the rounded end round. */}
      <div className="h-full" style={{ width: `${pct}%` }}>
        <div className="fill-bar h-full rounded-full bg-gradient-to-r from-gold to-gold-light" style={shown ? { translate: "0 0" } : undefined} />
      </div>
    </div>
  );
}
