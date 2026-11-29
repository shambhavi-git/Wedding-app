"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { confirmDemo, startCheckout } from "@/lib/client/pay";
import { EXTRA_GUESTS_BLOCK, EXTRA_GUESTS_PRICE_PAISE, PACKS, packById, rupees, type PackId } from "@/lib/packs";
import { APP_NAME } from "@/lib/brand";
import { SignInForm } from "@/components/shared/SignInForm";
import { Field, Monogram, PetalBurst, Sheet, Spinner } from "@/components/ui/kit";
import { MarigoldToran, LotusDivider } from "@/components/motifs/Ornaments";
import { IconCheck, IconChevronLeft, IconLock, IconPlus } from "@/components/motifs/Icons";

type Me = { user: { id: string; isAnonymous: boolean; email: string | null; phone: string | null; profile: { full_name: string; email: string | null; phone: string | null } | null } | null; weddings: { id: string; role: string; status: string }[] };

const STEPS = ["You", "The couple", "Your pack", "Payment"] as const;
const SAVE = "jh:start";

type Draft = { coupleOne: string; coupleTwo: string; startsOn: string; endsOn: string; city: string; packId: PackId; extra: number; weddingId?: string };

export function StartFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const [me, setMe] = useState<Me | null>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({ coupleOne: "", coupleTwo: "", startsOn: "", endsOn: "", city: "", packId: "utsav", extra: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoOrder, setDemoOrder] = useState<{ orderId: string; amountPaise: number } | null>(null);
  const [done, setDone] = useState(false);

  // Restore progress and who's signed in.
  useEffect(() => {
    let saved: Partial<Draft> = {};
    try {
      saved = JSON.parse(localStorage.getItem(SAVE) ?? "{}");
    } catch {}
    const pack = params.get("pack");
    setDraft((d) => ({ ...d, ...saved, ...(pack && packById(pack) ? { packId: pack as PackId } : {}) }));
    api<Me>("/api/me")
      .then((m) => {
        setMe(m);
        const host = m.user && !m.user.isAnonymous;
        setStep(host ? (saved.weddingId ? 2 : 1) : 0);
      })
      .catch(() => setMe({ user: null, weddings: [] }));
  }, [params]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE, JSON.stringify(draft));
    } catch {}
  }, [draft]);

  const pack = packById(draft.packId)!;
  const total = pack.pricePaise + draft.extra * EXTRA_GUESTS_PRICE_PAISE;
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  async function refreshMe() {
    const m = await api<Me>("/api/me");
    setMe(m);
    setStep(1);
  }

  async function createWedding() {
    setError(null);
    if (!draft.coupleOne.trim() || !draft.coupleTwo.trim()) return setError("Please enter both names.");
    if (draft.endsOn && draft.startsOn && draft.endsOn < draft.startsOn) return setError("The last day can't be before the first.");
    setBusy(true);
    try {
      if (draft.weddingId) {
        await api(`/api/w/${draft.weddingId}`, {
          method: "PATCH",
          body: { coupleOne: draft.coupleOne, coupleTwo: draft.coupleTwo, city: draft.city || null, startsOn: draft.startsOn || null, endsOn: draft.endsOn || draft.startsOn || null },
        });
      } else {
        const r = await api<{ id: string }>("/api/weddings", {
          body: {
            coupleOne: draft.coupleOne,
            coupleTwo: draft.coupleTwo,
            displayName: me?.user?.profile?.full_name?.split(" ")[0] ?? draft.coupleOne,
            startsOn: draft.startsOn,
            endsOn: draft.endsOn || draft.startsOn,
            city: draft.city,
          },
        });
        set({ weddingId: r.id });
      }
      setStep(2);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!draft.weddingId) return;
    setError(null);
    setBusy(true);
    try {
      const r = await startCheckout(draft.weddingId, draft.packId, draft.extra, {
        name: me?.user?.profile?.full_name,
        email: me?.user?.profile?.email ?? me?.user?.email,
        phone: me?.user?.profile?.phone,
        description: `${pack.name} pack - ${draft.coupleOne} & ${draft.coupleTwo}`,
      });
      if ("demo" in r) setDemoOrder({ orderId: r.demo.orderId, amountPaise: r.demo.amountPaise });
      else finish();
    } catch (e) {
      if ((e as Error).message !== "dismissed") setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    setDemoOrder(null);
    setDone(true);
    try {
      localStorage.removeItem(SAVE);
    } catch {}
  }

  const header = useMemo(
    () => (
      <div className="mb-8 flex items-center justify-center gap-2" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`flex items-center gap-2 ${i === step ? "" : "opacity-60"}`}>
              <span className={`grid h-7 w-7 place-items-center rounded-full text-xs ${i < step ? "bg-gold text-white" : i === step ? "bg-primary text-gold-light ring-2 ring-gold-light/60" : "bg-surface text-ink-soft ring-1 ring-line"}`}>
                {i < step ? <IconCheck className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`hidden text-sm sm:inline ${i === step ? "text-primary" : "text-ink-soft"}`}>{s}</span>
            </div>
            {i < STEPS.length - 1 && <span className="h-px w-5 bg-line sm:w-8" />}
          </div>
        ))}
      </div>
    ),
    [step],
  );

  if (done && draft.weddingId)
    return <Celebration a={draft.coupleOne} b={draft.coupleTwo} pack={pack.name} onGo={() => router.push(`/w/${draft.weddingId}/admin?welcome=1`)} />;

  return (
    <main className="jaali relative min-h-dvh overflow-hidden px-4 pb-16 sm:px-8">
      <MarigoldToran className="pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full opacity-80 sm:hidden" />
      <div className="relative mx-auto flex max-w-xl items-center justify-between pt-14">
        <Link href="/" className="font-royal text-sm tracking-[0.42em] text-gold-light">{APP_NAME.toUpperCase()}</Link>
        {step >= 2 && (
          <button onClick={() => setStep(step - 1)} className="flex items-center gap-1 text-sm text-gold-light"><IconChevronLeft className="h-4 w-4" /> Back</button>
        )}
      </div>

      <div className="paper scale-in relative mx-auto mt-8 max-w-xl rounded-[32px] p-6 shadow-2xl ring-1 ring-gold-light/40 sm:p-10">
        {!me ? (
          <div className="py-16"><Spinner label="One moment…" /></div>
        ) : (
          <>
            {header}
            {step === 0 && (
              <section className="page">
                <Title k="Welcome" t="Let's begin your wedding" s="First, a little about you. You'll be the main owner and can invite family to help later." />
                <SignInForm onDone={() => void refreshMe()} />
                <p className="mt-6 text-center text-sm text-ink-soft">Already have a wedding? <Link href="/signin" className="text-primary underline">Sign in</Link></p>
              </section>
            )}

            {step === 1 && (
              <section className="page">
                <Title k="The couple" t="Whose wedding is it?" s="These names greet every guest when they open the app." />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="First name">{(id) => <input id={id} className="input" value={draft.coupleOne} onChange={(e) => set({ coupleOne: e.target.value })} placeholder="Asha" autoComplete="off" />}</Field>
                  <Field label="Second name">{(id) => <input id={id} className="input" value={draft.coupleTwo} onChange={(e) => set({ coupleTwo: e.target.value })} placeholder="Vikram" autoComplete="off" />}</Field>
                </div>
                <div className="my-2 flex justify-center"><Monogram a={draft.coupleOne || "A"} b={draft.coupleTwo || "V"} className="h-24 w-24" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="First day">{(id) => <input id={id} className="input" type="date" value={draft.startsOn} onChange={(e) => set({ startsOn: e.target.value, endsOn: draft.endsOn && draft.endsOn >= e.target.value ? draft.endsOn : e.target.value })} />}</Field>
                  <Field label="Last day">{(id) => <input id={id} className="input" type="date" min={draft.startsOn || undefined} value={draft.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />}</Field>
                </div>
                <Field label="City" hint="Optional - e.g. Udaipur">{(id) => <input id={id} className="input" value={draft.city} onChange={(e) => set({ city: e.target.value })} placeholder="Udaipur" />}</Field>
                {error && <p className="mb-3 text-sm text-danger" role="alert">{error}</p>}
                <button className="btn btn-primary btn-block" onClick={() => void createWedding()} disabled={busy}>{busy ? "Saving…" : "Continue"}</button>
              </section>
            )}

            {step === 2 && (
              <section className="page">
                <Title k="Your pack" t="Choose your celebration" s="One payment for the whole wedding. Upgrade any time - you only pay the difference." />
                <div className="space-y-3" role="radiogroup" aria-label="Pack">
                  {PACKS.map((p) => {
                    const on = draft.packId === p.id;
                    return (
                      <button key={p.id} role="radio" aria-checked={on} onClick={() => set({ packId: p.id })}
                        className={`w-full rounded-3xl p-5 text-left transition-all ${on ? "card-dark" : "card"}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={`font-display text-[28px] font-semibold ${on ? "text-gold-light" : "text-primary"}`}>{p.name}</span>
                              {p.featured && <span className={`rounded-full px-2 py-0.5 font-royal text-[9px] tracking-[0.2em] ${on ? "bg-gold-light/15 text-gold-light" : "bg-gold-pale text-gold-deep"}`}>MOST LOVED</span>}
                            </div>
                            <p className={`text-sm ${on ? "text-primary-ink/75" : "text-ink-soft"}`}>{p.tagline} · up to {p.guests} guests</p>
                          </div>
                          <span className={`font-display text-2xl font-semibold ${on ? "foil" : "text-ink"}`}>{rupees(p.pricePaise)}</span>
                        </div>
                        {on && (
                          <ul className="mt-4 grid gap-1.5">
                            {p.highlights.map((h) => (
                              <li key={h} className="flex items-start gap-2 text-[15px] text-primary-ink/90"><IconCheck className="mt-1 h-4 w-4 flex-none text-gold-light" />{h}</li>
                            ))}
                          </ul>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="card mt-4 flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-display text-xl font-semibold text-primary">Extra guests</p>
                    <p className="text-sm text-ink-soft">{EXTRA_GUESTS_BLOCK} more for {rupees(EXTRA_GUESTS_PRICE_PAISE)} each block</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button aria-label="Fewer" className="grid h-10 w-10 place-items-center rounded-full bg-surface ring-1 ring-line disabled:opacity-40" disabled={draft.extra === 0} onClick={() => set({ extra: draft.extra - 1 })}>−</button>
                    <span className="w-14 text-center font-display text-xl">{draft.extra ? `+${draft.extra * EXTRA_GUESTS_BLOCK}` : "0"}</span>
                    <button aria-label="More" className="grid h-10 w-10 place-items-center rounded-full bg-surface ring-1 ring-line disabled:opacity-40" disabled={draft.extra >= 10} onClick={() => set({ extra: draft.extra + 1 })}><IconPlus className="h-4 w-4" /></button>
                  </div>
                </div>
                <button className="btn btn-primary btn-block mt-6" onClick={() => setStep(3)}>Continue · {rupees(total)}</button>
              </section>
            )}

            {step === 3 && (
              <section className="page">
                <Title k="Almost there" t="Review and pay" s="Your wedding opens to guests the moment payment is confirmed." />
                <div className="card-royal p-6">
                  <div className="flex items-center gap-4">
                    <Monogram a={draft.coupleOne} b={draft.coupleTwo} className="h-16 w-16" />
                    <div>
                      <p className="font-display text-2xl font-semibold text-primary">{draft.coupleOne} &amp; {draft.coupleTwo}</p>
                      <p className="text-sm text-ink-soft">{[draft.city, draft.startsOn].filter(Boolean).join(" · ") || "Dates to be added"}</p>
                    </div>
                  </div>
                  <div className="hairline my-5" />
                  <Line label={`${pack.name} pack · up to ${pack.guests} guests`} value={rupees(pack.pricePaise)} />
                  {draft.extra > 0 && <Line label={`Extra ${draft.extra * EXTRA_GUESTS_BLOCK} guests`} value={rupees(draft.extra * EXTRA_GUESTS_PRICE_PAISE)} />}
                  <div className="hairline my-4" />
                  <Line label="Total (incl. GST)" value={rupees(total)} strong />
                </div>
                {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
                <button className="btn btn-gold btn-block mt-6 text-[17px]" onClick={() => void pay()} disabled={busy}>{busy ? "Opening payment…" : `Pay ${rupees(total)}`}</button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-ink-soft"><IconLock className="h-3.5 w-3.5" /> Secure payment by Razorpay · UPI, cards and netbanking</p>
                <button className="mt-5 w-full text-center text-sm text-primary underline" onClick={() => router.push(`/w/${draft.weddingId}/admin`)}>
                  Set everything up first, pay later
                </button>
              </section>
            )}
          </>
        )}
      </div>

      <Sheet open={Boolean(demoOrder)} onClose={() => setDemoOrder(null)} title="Test payment">
        <p className="-mt-1 text-ink-soft">Payments are in test mode until Razorpay is connected. No money will be taken.</p>
        <div className="card my-5 p-4 text-center">
          <p className="kicker">Amount</p>
          <p className="font-display text-4xl font-semibold text-primary">{demoOrder ? rupees(demoOrder.amountPaise) : ""}</p>
        </div>
        <button
          className="btn btn-primary btn-block"
          disabled={busy}
          onClick={async () => {
            if (!demoOrder) return;
            setBusy(true);
            try {
              await confirmDemo(demoOrder.orderId);
              finish();
            } catch (e) {
              setError(friendly(e));
              setDemoOrder(null);
            } finally {
              setBusy(false);
            }
          }}
        >
          Complete test payment
        </button>
      </Sheet>
    </main>
  );
}

function Title({ k, t, s }: { k: string; t: string; s: string }) {
  return (
    <div className="mb-6 text-center">
      <p className="kicker">{k}</p>
      <h1 className="title mt-1 text-[34px] sm:text-[40px]">{t}</h1>
      <LotusDivider className="mx-auto mt-2 h-5 w-36 text-gold" />
      <p className="mx-auto mt-3 max-w-sm text-[15.5px] text-ink-soft">{s}</p>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-1 ${strong ? "font-display text-2xl font-semibold text-primary" : "text-ink"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Celebration({ a, b, pack, onGo }: { a: string; b: string; pack: string; onGo: () => void }) {
  return (
    <main className="jaali relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
      <PetalBurst count={34} />
      <Monogram a={a} b={b} className="scale-in h-40 w-40" light />
      <p className="rise kicker mt-8 !text-gold-light" style={{ "--i": 2 } as React.CSSProperties}>Shubh aarambh</p>
      <h1 className="rise mt-3 font-display text-5xl font-semibold text-primary-ink" style={{ "--i": 3 } as React.CSSProperties}>
        {a} <span className="foil italic">&amp;</span> {b}
      </h1>
      <p className="rise mx-auto mt-4 max-w-sm text-primary-ink/80" style={{ "--i": 4 } as React.CSSProperties}>
        Your {pack} pack is active. Now let&apos;s make it yours - add your functions, menus and venues, then share one link with every guest.
      </p>
      <button className="rise btn btn-gold mt-10 min-w-[240px]" style={{ "--i": 5 } as React.CSSProperties} onClick={onGo}>
        Open my cockpit
      </button>
    </main>
  );
}
