"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can, type Venue } from "@/lib/client/types";
import { dayLabel, istIso, plural, timeLabel } from "@/lib/client/format";
import { VenueSheet } from "@/components/app/VenueSheet";
import { Empty, Field, Sheet, useToast } from "@/components/ui/kit";
import { IconCalendar, IconCard, IconCheck, IconChevronRight, IconEdit, IconLock, IconMenu, IconPin, IconPlus } from "@/components/motifs/Icons";

/**
 * Common functions in the order they usually happen, with a sensible start time
 * and which wedding day they usually fall on (first day, the eve, or the last day).
 * The host can change any of it before adding.
 */
const SUGGESTIONS: { name: string; time: string; day: "first" | "eve" | "last" }[] = [
  { name: "Ganesh Puja", time: "10:00", day: "first" },
  { name: "Tilak", time: "11:00", day: "first" },
  { name: "Engagement", time: "18:00", day: "first" },
  { name: "Haldi", time: "10:00", day: "first" },
  { name: "Mehendi", time: "15:00", day: "first" },
  { name: "Sangeet", time: "19:00", day: "eve" },
  { name: "Cocktail", time: "20:00", day: "eve" },
  { name: "Baraat", time: "18:00", day: "last" },
  { name: "Pheras", time: "20:00", day: "last" },
  { name: "Reception", time: "19:30", day: "last" },
];
const CUSTOM = "__custom";

/** Every date from the wedding's first to last day (at most two weeks). */
function weddingDays(from: string | null, to: string | null): string[] {
  if (!from) return [];
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to || from}T00:00:00Z`);
  while (d <= end && out.length < 14) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export default function Plan() {
  const b = useBundle();
  const router = useRouter();
  const toast = useToast();
  const base = `/w/${b.wedding.id}/admin`;
  const editable = can(b.me, "setup");
  const fnCap = b.wedding.function_cap;
  const atCap = fnCap !== null && b.functions.length >= fnCap;
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [when, setWhen] = useState<Record<string, { date?: string; time?: string }>>({});
  const [addVenueId, setAddVenueId] = useState("");
  const [newVenue, setNewVenue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [venue, setVenue] = useState<Venue | null | undefined>(undefined);

  const days = useMemo(() => weddingDays(b.wedding.starts_on, b.wedding.ends_on), [b.wedding.starts_on, b.wedding.ends_on]);
  const taken = new Set(b.functions.map((f) => f.name.trim().toLowerCase()));
  const offered = SUGGESTIONS.filter((x) => !taken.has(x.name.toLowerCase()));
  const remaining = fnCap === null ? Infinity : Math.max(0, fnCap - b.functions.length);
  const customName = custom.trim();
  const customIsPreset = offered.find((x) => x.name.toLowerCase() === customName.toLowerCase());
  // What will be added: the ticked common functions plus a typed name, in the usual order.
  const entries = [
    ...offered.filter((x) => picked.includes(x.name) || x === customIsPreset).map((x) => ({ key: x.name, name: x.name })),
    ...(customName && !customIsPreset ? [{ key: CUSTOM, name: customName }] : []),
  ];
  const defaultWhen = (key: string) => {
    const preset = SUGGESTIONS.find((x) => x.name === key);
    const n = days.length;
    const date = !n ? "" : !preset ? days[0] : preset.day === "first" ? days[0] : preset.day === "eve" ? days[Math.max(0, n - 2)] : days[n - 1];
    return { date, time: preset?.time ?? "19:00" };
  };
  const whenOf = (key: string) => ({ ...defaultWhen(key), ...when[key] });
  const setWhenOf = (key: string, p: { date?: string; time?: string }) => setWhen((cur) => ({ ...cur, [key]: { ...cur[key], ...p } }));

  function openAdd() {
    setPicked([]);
    setCustom("");
    setWhen({});
    setAddVenueId("");
    setAdding(true);
  }

  function togglePick(n: string) {
    if (picked.includes(n)) return setPicked((cur) => cur.filter((x) => x !== n));
    if (entries.length >= remaining) return toast(`Your pack has room for ${plural(remaining, "more function")}.`, "error");
    setPicked((cur) => [...cur, n]);
  }

  async function add() {
    if (!entries.length) return toast("Tap a function, or type its name.", "error");
    if (entries.length > remaining) return toast(`Your pack has room for ${plural(remaining, "more function")}.`, "error");
    const rows = entries
      .map((e) => ({ ...e, ...whenOf(e.key) }))
      .sort((x, y) => `${x.date || "9999"}T${x.time}`.localeCompare(`${y.date || "9999"}T${y.time}`));
    setBusy(true);
    let made = 0;
    try {
      let firstId = "";
      for (const [i, r] of rows.entries()) {
        const res = await api<{ id: string }>(`/api/w/${b.wedding.id}/functions`, {
          body: { name: r.name, startsAt: r.date ? istIso(r.date, r.time || "12:00") : null, venueId: addVenueId || null, sort: b.functions.length + i },
        });
        firstId ||= res.id;
        made++;
      }
      await b.refresh();
      setAdding(false);
      if (rows.length === 1) router.push(`${base}/plan/${firstId}`);
      else toast(`${rows.length} functions added - tap one to add its menu and dress code`);
    } catch (e) {
      if (made) {
        // Keep only the ones still to add, so tapping Add again doesn't make duplicates.
        const done = rows.slice(0, made);
        setPicked((cur) => cur.filter((n) => !done.some((r) => r.key === n)));
        if (done.some((r) => r.key === CUSTOM || r.name.toLowerCase() === customName.toLowerCase())) setCustom("");
        await b.refresh().catch(() => {});
      }
      toast(made ? `${plural(made, "function")} added, then: ${friendly(e)}` : friendly(e), "error");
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
          {editable && <button className="btn btn-sm btn-primary" disabled={atCap} onClick={openAdd}><IconPlus className="h-4 w-4" /> Add</button>}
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
          <Empty
            icon={<IconCalendar className="h-8 w-8" />}
            title="No functions yet"
            body="Tick every function you're having - Haldi, Sangeet, Pheras… - and add them in one go."
            action={editable ? <button className="btn btn-primary" onClick={openAdd}><IconPlus className="h-4 w-4" /> Add functions</button> : undefined}
          />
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
          <div className="card px-4 py-5 text-center">
            <p className="text-[15px] text-ink-soft">No venues yet. Add one and guests get directions to it.</p>
            {editable && <button className="btn btn-sm btn-ghost mt-3" onClick={() => setVenue(null)}><IconPlus className="h-4 w-4" /> Add a venue</button>}
          </div>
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

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add functions">
        <Link href={`${base}/invite`} className="card-dark mb-4 flex items-center gap-3 p-4">
          <IconCard className="h-7 w-7 flex-none text-gold-light" />
          <span className="flex-1">
            <span className="block font-display text-lg font-semibold text-primary-ink">Have the invitation?</span>
            <span className="text-sm text-primary-ink/75">Upload it - card, photo, PDF or video - and we add every function, date, time and venue for you to check.</span>
          </span>
          <IconChevronRight className="h-5 w-5 flex-none text-gold-light" />
        </Link>
        {offered.length > 0 && (
          <>
            <p className="kicker mb-2">Or tick every one you&apos;re having</p>
            <div className="mb-4 flex flex-wrap gap-2">
              {offered.map((x) => (
                <button key={x.name} className="chip" aria-pressed={picked.includes(x.name) || x === customIsPreset} onClick={() => togglePick(x.name)}>
                  {(picked.includes(x.name) || x === customIsPreset) && <IconCheck className="h-3.5 w-3.5" />}
                  {x.name}
                </button>
              ))}
            </div>
          </>
        )}
        <Field label="Another function's name" hint={offered.length ? "Only if it isn't listed above" : undefined}>
          {(id) => <input id={id} className="input" value={custom} maxLength={120} onChange={(e) => setCustom(e.target.value)} placeholder="Mayra" />}
        </Field>
        {entries.length > 0 && (
          <div className="mb-4 space-y-2">
            <p className="field-label">When</p>
            {!days.length && <p className="-mt-1 text-sm text-ink-soft">Tip: add your wedding dates in Wedding details and we fill these in for you.</p>}
            {entries.map((e) => {
              const w = whenOf(e.key);
              const one = entries.length === 1;
              return (
                <div key={e.key} className="card p-3">
                  <p className="mb-2 font-display text-lg font-semibold leading-tight text-primary">{e.name}</p>
                  {days.length > 1 && (
                    <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
                      {days.map((d, i) => (
                        <button key={d} className="chip !min-h-[32px] !px-2.5 !text-xs" aria-pressed={w.date === d} onClick={() => setWhenOf(e.key, { date: d })}>
                          Day {i + 1} · {shortDay(d)}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" className="input !min-h-[46px]" aria-label={one ? "Date" : `Date for ${e.name}`} value={w.date} onChange={(ev) => setWhenOf(e.key, { date: ev.target.value })} />
                    <input type="time" className="input !min-h-[46px]" aria-label={one ? "Starts" : `Start time for ${e.name}`} value={w.time} onChange={(ev) => setWhenOf(e.key, { time: ev.target.value })} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {entries.length > 0 && (
          <Field label="Venue" hint={entries.length > 1 ? "For all of these - you can change each one later" : "Optional - you can add it later"}>
            {(id) => (
              <select
                id={id}
                className="input"
                value={addVenueId}
                onChange={(e) => (e.target.value === "__new" ? setNewVenue(true) : setAddVenueId(e.target.value))}
              >
                <option value="">No venue yet</option>
                {b.venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                <option value="__new">+ Add a new venue…</option>
              </select>
            )}
          </Field>
        )}
        <button className="btn btn-primary btn-block" disabled={busy || !entries.length} onClick={() => void add()}>
          {busy ? "Adding…" : entries.length > 1 ? `Add ${entries.length} functions` : entries.length ? "Add and add details" : "Tick or name a function"}
        </button>
        {fnCap !== null && <p className="mt-2 text-center text-xs text-ink-soft">Room for {plural(remaining, "more function")} in your pack.</p>}
      </Sheet>
      <VenueSheet open={newVenue} onClose={() => setNewVenue(false)} onSaved={(id) => setAddVenueId(id)} />
      <VenueSheet open={venue !== undefined} venue={venue} onClose={() => setVenue(undefined)} />
    </main>
  );
}

/** "Fri 12 Feb" for a yyyy-mm-dd date. */
function shortDay(d: string) {
  return new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}
