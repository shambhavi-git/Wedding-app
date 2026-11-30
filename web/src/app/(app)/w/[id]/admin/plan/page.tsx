"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can, type Venue } from "@/lib/client/types";
import { dayLabel, istIso, timeLabel } from "@/lib/client/format";
import { VenueSheet } from "@/components/app/VenueSheet";
import { Empty, Field, Sheet, useToast } from "@/components/ui/kit";
import { IconCalendar, IconCard, IconChevronRight, IconEdit, IconLock, IconMenu, IconPin, IconPlus } from "@/components/motifs/Icons";

const SUGGESTIONS = ["Haldi", "Mehendi", "Sangeet", "Cocktail", "Baraat", "Pheras", "Reception", "Ganesh Puja", "Tilak", "Engagement"];

export default function Plan() {
  const b = useBundle();
  const router = useRouter();
  const toast = useToast();
  const base = `/w/${b.wedding.id}/admin`;
  const editable = can(b.me, "setup");
  const fnCap = b.wedding.function_cap;
  const atCap = fnCap !== null && b.functions.length >= fnCap;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState(b.wedding.starts_on ?? "");
  const [time, setTime] = useState("19:00");
  const [busy, setBusy] = useState(false);
  const [venue, setVenue] = useState<Venue | null | undefined>(undefined);

  async function add() {
    if (!name.trim()) return toast("Please name the function.", "error");
    setBusy(true);
    try {
      const r = await api<{ id: string }>(`/api/w/${b.wedding.id}/functions`, {
        body: { name: name.trim(), startsAt: date ? istIso(date, time || "12:00") : null, sort: b.functions.length },
      });
      await b.refresh();
      setAdding(false);
      setName("");
      router.push(`${base}/plan/${r.id}`);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page space-y-6 px-4 pt-4">
      {!editable && (
        <p className="flex items-center gap-2 rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm text-ink ring-1 ring-line"><IconLock className="h-4 w-4 text-gold-deep" /> You can view the plan. The main owner can give you itinerary controls.</p>
      )}

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="kicker">Itinerary</p>
            <h1 className="title text-[32px]">Functions</h1>
          </div>
          {editable && <button className="btn btn-sm btn-primary" disabled={atCap} onClick={() => setAdding(true)}><IconPlus className="h-4 w-4" /> Add</button>}
        </div>
        {fnCap !== null && (
          <div className={`mb-4 flex items-center gap-3 rounded-2xl p-4 ring-1 ${atCap ? "bg-gold-pale/70 ring-gold" : "bg-surface ring-line-soft"}`}>
            <span className="flex-1 text-[15px] text-ink">
              {b.functions.length} of {fnCap} functions in your Rasm pack.
              {atCap && " Haldi, mehendi, sangeet, wedding, reception - Utsav covers every one."}
            </span>
            {can(b.me, "billing") && <Link href={`${base}/billing?pack=utsav`} className="btn btn-sm btn-gold flex-none">Get Utsav</Link>}
          </div>
        )}
        {editable && (
          <Link href={`${base}/invite`} className="card-dark mb-4 flex items-center gap-3 p-4">
            <IconCard className="h-7 w-7 text-gold-light" />
            <span className="flex-1">
              <span className="block font-display text-lg font-semibold text-primary-ink">Read my invite</span>
              <span className="text-sm text-primary-ink/75">Upload the card, a photo, PDF or video - we&apos;ll fill this in</span>
            </span>
            <IconChevronRight className="h-5 w-5 text-gold-light" />
          </Link>
        )}
        {!b.functions.length ? (
          <Empty icon={<IconCalendar className="h-8 w-8" />} title="No functions yet" body="Add your first function, or let your invite fill them in." />
        ) : (
          <ul className="card divide-y divide-line-soft overflow-hidden">
            {b.functions.map((f) => {
              const v = b.venues.find((x) => x.id === f.venue_id);
              const menus = b.menus.filter((m) => m.function_id === f.id).length;
              return (
                <li key={f.id}>
                  <Link href={`${base}/plan/${f.id}`} prefetch={true} className="flex items-center gap-3 px-4 py-4 active:bg-gold-pale/30">
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-[22px] font-semibold leading-tight text-primary">{f.name}</p>
                      <p className="text-sm text-ink-soft">{f.starts_at ? `${dayLabel(f.starts_at)} · ${timeLabel(f.starts_at)}` : "Date and time to add"}</p>
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-ink-faint">
                        <span className="flex items-center gap-1"><IconPin className="h-3.5 w-3.5" />{v?.name ?? "No venue"}</span>
                        {menus ? (
                          <span className="flex items-center gap-1"><IconMenu className="h-3.5 w-3.5" />{menus} menu{menus > 1 ? "s" : ""}</span>
                        ) : editable ? (
                          <span className="glow flex items-center gap-1 rounded-full bg-gold-pale px-2 py-0.5 font-semibold text-gold-deep ring-1 ring-gold/60"><IconMenu className="h-3.5 w-3.5" />Add menu</span>
                        ) : (
                          <span className="flex items-center gap-1"><IconMenu className="h-3.5 w-3.5" />No menu</span>
                        )}
                        {f.visibility !== "all" && <span className="flex items-center gap-1 text-gold-deep"><IconLock className="h-3.5 w-3.5" />Private</span>}
                      </p>
                    </div>
                    <IconChevronRight className="h-5 w-5 text-gold" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="venues" className="scroll-mt-24">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="kicker">Where</p>
            <h2 className="title text-[28px]">Venues</h2>
          </div>
          {editable && <button className="btn btn-sm btn-ghost" onClick={() => setVenue(null)}><IconPlus className="h-4 w-4" /> Add</button>}
        </div>
        {!b.venues.length ? (
          <p className="card px-4 py-5 text-center text-[15px] text-ink-soft">No venues yet. Add them here or from a function.</p>
        ) : (
          <ul className="card divide-y divide-line-soft overflow-hidden">
            {b.venues.map((v) => (
              <li key={v.id}>
                <button disabled={!editable} onClick={() => setVenue(v)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                  <IconPin className="h-5 w-5 flex-none text-gold" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg font-semibold text-ink">{v.name}</span>
                    {v.address && <span className="block truncate text-sm text-ink-soft">{v.address}</span>}
                  </span>
                  {editable && <IconEdit className="h-4 w-4 text-gold" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a function">
        <Link href={`${base}/invite`} className="card-dark mb-4 flex items-center gap-3 p-4">
          <IconCard className="h-7 w-7 flex-none text-gold-light" />
          <span className="flex-1">
            <span className="block font-display text-lg font-semibold text-primary-ink">Have the invitation?</span>
            <span className="text-sm text-primary-ink/75">Upload it - card, photo, PDF or video - and we add every function, date, time and venue for you to check.</span>
          </span>
          <IconChevronRight className="h-5 w-5 flex-none text-gold-light" />
        </Link>
        <p className="kicker mb-2">Or add one yourself</p>
        <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
          {SUGGESTIONS.filter((s) => !b.functions.some((f) => f.name === s)).map((s) => (
            <button key={s} className="chip" aria-pressed={name === s} onClick={() => setName(s)}>{s}</button>
          ))}
        </div>
        <Field label="Name">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sangeet" />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">{(id) => <input id={id} type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          <Field label="Starts">{(id) => <input id={id} type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
        </div>
        <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void add()}>{busy ? "Adding…" : "Add and add details"}</button>
      </Sheet>
      <VenueSheet open={venue !== undefined} venue={venue} onClose={() => setVenue(undefined)} />
    </main>
  );
}
