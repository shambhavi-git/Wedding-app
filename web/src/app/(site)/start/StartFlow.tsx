"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { confirmDemo, startCheckout } from "@/lib/client/pay";
import { UpiPaySheet, type UpiOrder } from "@/components/shared/UpiPaySheet";
import { EXTRA_GUESTS_BLOCK, EXTRA_GUESTS_PRICE_PAISE, EXTRA_PHOTOS_BLOCK, EXTRA_PHOTOS_PRICE_PAISE, packById, rupees, type PackId } from "@/lib/packs";
import { PackPicker, packTotal } from "@/components/shared/PackPicker";
import { APP_NAME } from "@/lib/brand";
import { readDeviceLook, themeOfLook } from "@/lib/client/look";
import { weddingDates } from "@/lib/client/format";
import { SignInForm } from "@/components/shared/SignInForm";
import { HeaderLookSwitch } from "@/components/site/LookChooser";
import { Field, Monogram, PetalBurst, QR, Sheet, Spinner } from "@/components/ui/kit";
import { MarigoldToran, LotusDivider } from "@/components/motifs/Ornaments";
import { FloralSwag } from "@/components/motifs/Blossom";
import { IconCheck, IconChevronLeft, IconLock } from "@/components/motifs/Icons";

type Me = { user: { id: string; isAnonymous: boolean; email: string | null; phone: string | null; profile: { full_name: string; email: string | null; phone: string | null } | null } | null; weddings: { id: string; role: string; status: string }[] };

const STEPS = ["You", "Your pack", "Payment", "The couple"] as const;
const SAVE = "jh:start";

type Draft = { coupleOne: string; coupleTwo: string; startsOn: string; endsOn: string; city: string; packId: PackId; extra: number; photos: number; weddingId?: string };

export function StartFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const [me, setMe] = useState<Me | null>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({ coupleOne: "", coupleTwo: "", startsOn: "", endsOn: "", city: "", packId: "utsav", extra: 0, photos: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoOrder, setDemoOrder] = useState<{ orderId: string; amountPaise: number } | null>(null);
  const [upiOrder, setUpiOrder] = useState<UpiOrder | null>(null);
  const [done, setDone] = useState(false);
  const [paid, setPaid] = useState(false);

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
        const mine = saved.weddingId ? m.weddings.find((w) => w.id === saved.weddingId) : undefined;
        if (saved.weddingId && !mine) setDraft((d) => ({ ...d, weddingId: undefined }));
        // Signed in: pick the pack. Already paid but names not filled in: straight to the couple's details.
        if (host && mine && mine.status !== "draft") {
          setPaid(true);
          setStep(3);
        } else setStep(host ? 1 : 0);
      })
      .catch(() => setMe({ user: null, weddings: [] }));
  }, [params]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE, JSON.stringify(draft));
    } catch {}
  }, [draft]);

  const pack = packById(draft.packId)!;
  const photoBlocks = pack.photos === null ? 0 : draft.photos ?? 0;
  const guestBlocks = pack.guests === null ? 0 : draft.extra;
  const total = packTotal(draft.packId, null, guestBlocks, photoBlocks);
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  async function refreshMe() {
    const m = await api<Me>("/api/me");
    setMe(m);
    setStep(1);
  }

  /** Payment needs a wedding record, so make it (with stand-in names) when the host goes to pay. */
  async function ensureWedding(): Promise<string> {
    if (draft.weddingId) return draft.weddingId;
    const r = await api<{ id: string }>("/api/weddings", {
      body: { coupleOne: "Bride", coupleTwo: "Groom", displayName: me?.user?.profile?.full_name?.split(" ")[0] || "Host" },
    });
    set({ weddingId: r.id });
    const theme = themeOfLook(readDeviceLook() ?? "royal");
    if (theme === "blossom") await api(`/api/w/${r.id}`, { method: "PATCH", body: { theme } }).catch(() => {});
    return r.id;
  }

  /** Last step: the couple's names and dates go onto the wedding. */
  async function saveCouple() {
    setError(null);
    if (!draft.coupleOne.trim() || !draft.coupleTwo.trim()) return setError("Please enter both names.");
    if (draft.endsOn && draft.startsOn && draft.endsOn < draft.startsOn) return setError("The last day can't be before the first.");
    setBusy(true);
    try {
      const id = await ensureWedding();
      await api(`/api/w/${id}`, {
        method: "PATCH",
        body: { coupleOne: draft.coupleOne.trim(), coupleTwo: draft.coupleTwo.trim(), city: draft.city || null, startsOn: draft.startsOn || null, endsOn: draft.endsOn || draft.startsOn || null },
      });
      try {
        localStorage.removeItem(SAVE);
      } catch {}
      if (paid) setDone(true);
      else router.push(`/w/${id}/admin`);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    setError(null);
    setBusy(true);
    try {
      const weddingId = await ensureWedding();
      const r = await startCheckout(weddingId, draft.packId, guestBlocks, photoBlocks, {
        name: me?.user?.profile?.full_name,
        email: me?.user?.profile?.email ?? me?.user?.email,
        phone: me?.user?.profile?.phone,
        description: `${pack.name} pack`,
      });
      if ("demo" in r) setDemoOrder({ orderId: r.demo.orderId, amountPaise: r.demo.amountPaise });
      else if ("upi" in r) setUpiOrder(r.upi);
      else finish();
    } catch (e) {
      if ((e as Error).message !== "dismissed") setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    // Paid: the app is unlocked. Next, the couple's details.
    setDemoOrder(null);
    setPaid(true);
    setStep(3);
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
    return <Celebration a={draft.coupleOne} b={draft.coupleTwo} pack={pack.name} weddingId={draft.weddingId} onGo={() => router.push(`/w/${draft.weddingId}/admin?welcome=1`)} />;

  return (
    <main className="jaali relative min-h-dvh overflow-hidden px-4 pb-16 sm:px-8">
      <MarigoldToran className="royal-only pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full opacity-80 sm:hidden" />
      <FloralSwag className="blossom-only pointer-events-none absolute inset-x-0 -top-2 h-[72px] w-full" />
      <div className="relative mx-auto flex max-w-xl items-center justify-between gap-3 pt-14">
        <div className="flex min-w-0 items-center gap-3">
          {step >= 1 && step < 3 && (
            <button onClick={() => setStep(step - 1)} aria-label="Back" className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white/10 text-gold-light ring-1 ring-gold-light/45"><IconChevronLeft className="h-4 w-4" /></button>
          )}
          <Link href="/" className="whitespace-nowrap font-royal text-[13px] tracking-[0.36em] text-gold-light sm:text-sm sm:tracking-[0.42em]">{APP_NAME.toUpperCase()}</Link>
        </div>
        <HeaderLookSwitch />
      </div>

      <div className="paper scale-in relative mx-auto mt-6 max-w-xl rounded-[28px] px-4 py-6 text-ink shadow-2xl ring-1 ring-gold-light/40 sm:mt-8 sm:rounded-[32px] sm:p-10">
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
                <Title k="Your pack" t="Choose your celebration" s="One payment for the whole wedding, no hidden charges. Upgrade any time - you only pay the difference." />
                <PackPicker
                  selected={draft.packId}
                  onSelect={(id) => set({ packId: id })}
                  extraGuests={draft.extra}
                  setExtraGuests={(n) => set({ extra: n })}
                  extraPhotos={draft.photos ?? 0}
                  setExtraPhotos={(n) => set({ photos: n })}
                />
                <button className="btn btn-primary btn-block mt-6" onClick={() => setStep(2)}>Continue · {rupees(total)}</button>
              </section>
            )}

            {step === 2 && (
              <section className="page">
                <Title k="Almost there" t="Review and pay" s="Your wedding opens to guests the moment payment is confirmed." />
                <div className="card-royal p-6">
                  <p className="font-display text-2xl font-semibold text-primary">{pack.name} pack</p>
                  <p className="text-sm text-ink-soft">Signed in as {me?.user?.profile?.full_name || me?.user?.email || "you"}. You&apos;ll add the couple&apos;s names right after paying.</p>
                  <div className="hairline my-5" />
                  <Line label={`${pack.name} pack · ${pack.guests === null ? "unlimited" : pack.guests} guests · ${pack.photos === null ? "unlimited" : pack.photos} photos`} value={rupees(pack.pricePaise)} />
                  <p className="-mt-1 mb-1 text-right text-xs text-ink-faint">Launch offer · regular <span className="line-through">{rupees(pack.listPricePaise)}</span></p>
                  {guestBlocks > 0 && <Line label={`${guestBlocks * EXTRA_GUESTS_BLOCK} more guests`} value={rupees(guestBlocks * EXTRA_GUESTS_PRICE_PAISE)} />}
                  {photoBlocks > 0 && <Line label={`${photoBlocks * EXTRA_PHOTOS_BLOCK} more photos`} value={rupees(photoBlocks * EXTRA_PHOTOS_PRICE_PAISE)} />}
                  <div className="hairline my-4" />
                  <Line label="Total (incl. GST)" value={rupees(total)} strong />
                </div>
                {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
                <button className="btn btn-gold btn-block mt-6 text-[17px]" onClick={() => void pay()} disabled={busy}>{busy ? "Opening payment…" : `Pay ${rupees(total)}`}</button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-ink-soft"><IconLock className="h-3.5 w-3.5" /> Pay by UPI - Google Pay, PhonePe, Paytm or any bank app</p>
                <button className="mt-5 w-full text-center text-sm text-primary underline" disabled={busy} onClick={async () => {
                  setBusy(true);
                  try {
                    await ensureWedding();
                    setStep(3);
                  } catch (e) {
                    setError(friendly(e));
                  } finally {
                    setBusy(false);
                  }
                }}>
                  Set everything up first, pay later
                </button>
              </section>
            )}
            {step === 3 && (
              <section className="page">
                <Title k="The couple" t="Whose wedding is it?" s={paid ? "Payment received - your app is unlocked. These names greet every guest when they open it." : "These names greet every guest when they open the app."} />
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
                <button className="btn btn-primary btn-block" onClick={() => void saveCouple()} disabled={busy}>{busy ? "Saving…" : paid ? "Open my app" : "Continue"}</button>
              </section>
            )}

          </>
        )}
      </div>

      <UpiPaySheet
        order={upiOrder}
        onClose={() => setUpiOrder(null)}
        onTestPaid={async (orderId) => {
          await confirmDemo(orderId);
          setUpiOrder(null);
          finish();
        }}
        onClaimed={() => {
          // Paid by UPI: the wedding stays "setting up" until we confirm the payment.
          setUpiOrder(null);
          setPaid(false);
          setStep(3);
        }}
      />
      <Sheet open={Boolean(demoOrder)} onClose={() => setDemoOrder(null)} title="Test payment">
        <p className="-mt-1 text-ink-soft">Test mode: no money will be taken.</p>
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

function Celebration({ a, b, pack, weddingId, onGo }: { a: string; b: string; pack: string; weddingId?: string; onGo: () => void }) {
  const [phoneUrl, setPhoneUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!weddingId || !window.matchMedia("(min-width: 980px)").matches) return;
    // A one-time link that signs this phone in as the host and opens the cockpit.
    api<{ url: string }>("/api/auth/handoff", { body: { next: `/w/${weddingId}/admin?welcome=1` } })
      .then((r) => setPhoneUrl(r.url))
      .catch(() => {});
  }, [weddingId]);
  return (
    <main className="jaali relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-10 text-center">
      <PetalBurst count={34} />
      <Monogram a={a} b={b} className="scale-in h-40 w-40" light />
      <p className="rise kicker mt-8 !text-gold-light" style={{ "--i": 2 } as React.CSSProperties}>Shubh aarambh</p>
      <h1 className="rise mt-3 font-display text-5xl font-semibold text-primary-ink" style={{ "--i": 3 } as React.CSSProperties}>
        {a} <span className="foil italic">&amp;</span> {b}
      </h1>
      <p className="rise mx-auto mt-4 max-w-sm text-primary-ink/80" style={{ "--i": 4 } as React.CSSProperties}>
        Your {pack} pack is active. Now let&apos;s make it yours - add your functions, menus and venues, then share one link with every guest.
      </p>
      {phoneUrl && (
        <div className="rise mt-8 flex flex-col items-center" style={{ "--i": 5 } as React.CSSProperties}>
          <div className="rounded-2xl bg-surface p-3 shadow-xl"><QR value={phoneUrl} size={170} /></div>
          <p className="mt-3 max-w-[260px] text-sm text-gold-light">Scan with your phone to open your app there, already signed in. Works once, for 3 minutes.</p>
        </div>
      )}
      <button className="rise btn btn-gold mt-8 min-w-[240px]" style={{ "--i": 6 } as React.CSSProperties} onClick={onGo}>
        Open my cockpit
      </button>
    </main>
  );
}
