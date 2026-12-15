"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can, type Menu, type MenuItem } from "@/lib/client/types";
import { istIso, istParts } from "@/lib/client/format";
import { VenueSheet } from "@/components/app/VenueSheet";
import { MenuCard } from "@/components/app/MenuCard";
import { BackHeader, Empty, Field, Sheet, useConfirm, useToast } from "@/components/ui/kit";
import { IconCalendar, IconPlus, IconTrash, IconEdit, IconLock, IconMenu } from "@/components/motifs/Icons";

const TAGS: { id: NonNullable<MenuItem["tag"]> | ""; label: string }[] = [
  { id: "", label: "—" }, { id: "veg", label: "Veg" }, { id: "nonveg", label: "Non-veg" }, { id: "jain", label: "Jain" },
  { id: "vegan", label: "Vegan" }, { id: "sweet", label: "Sweet" }, { id: "drink", label: "Drink" },
];

export default function EditFunction() {
  const { fid } = useParams<{ fid: string }>();
  const b = useBundle();
  const router = useRouter();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const f = b.functions.find((x) => x.id === fid);
  const editable = can(b.me, "setup");
  const base = `/w/${b.wedding.id}/admin/plan`;

  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [venueId, setVenueId] = useState<string>("");
  const [dress, setDress] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [venueSheet, setVenueSheet] = useState(false);
  const [menu, setMenu] = useState<Menu | null | undefined>(undefined);
  const [askMenu, setAskMenu] = useState(false);
  const [backAfterMenu, setBackAfterMenu] = useState(false);

  // Fill the form once per function. Later refreshes (adding a venue, coming back
  // to the app) must not wipe what the host has typed or picked but not saved yet.
  const loaded = useRef<string | null>(null);
  useEffect(() => {
    if (!f || loaded.current === f.id) return;
    loaded.current = f.id;
    const s = istParts(f.starts_at);
    const e = istParts(f.ends_at);
    setName(f.name);
    setDate(s.date);
    setStart(s.time);
    setEnd(e.time);
    setVenueId(f.venue_id ?? "");
    setDress(f.dress_code ?? "");
    setNotes(f.notes ?? "");
  }, [f]);

  if (!f)
    return (
      <main className="px-4">
        <BackHeader title="Not found" back={base} />
        <Empty icon={<IconCalendar className="h-8 w-8" />} title="This function was removed" />
      </main>
    );

  async function save() {
    if (!name.trim()) return toast("Please name the function.", "error");
    setBusy(true);
    try {
      const startsAt = date && start ? istIso(date, start) : null;
      let endsAt = date && end ? istIso(date, end) : null;
      // An end time before the start means it runs past midnight.
      if (startsAt && endsAt && endsAt <= startsAt) endsAt = new Date(new Date(endsAt).getTime() + 86400000).toISOString();
      await api(`/api/w/${b.wedding.id}/functions/${fid}`, {
        method: "PATCH",
        body: { name: name.trim(), startsAt, endsAt, venueId: venueId || null, dressCode: dress.trim() || null, notes: notes.trim() || null },
      });
      await b.refresh();
      // Saved: close the editor. If this function has no menu yet, offer to add it now.
      if (!b.menus.some((m) => m.function_id === fid)) setAskMenu(true);
      else {
        toast(`${name.trim()} saved`);
        router.push(base);
      }
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  const menus = b.menus.filter((m) => m.function_id === fid);
  return (
    <main className="page pb-8">
      <BackHeader kicker="Function" title={f.name} back={base} />
      <div className="space-y-4 px-4">
        {!editable && <p className="flex items-center gap-2 rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm ring-1 ring-line"><IconLock className="h-4 w-4 text-gold-deep" /> View only.</p>}
        <fieldset disabled={!editable} className="card-royal p-5">
          <Field label="Name">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Date">{(id) => <input id={id} type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts">{(id) => <input id={id} type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
            <Field label="Ends" hint="Optional">{(id) => <input id={id} type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
          </div>
          <Field label="Venue">
            {(id) => (
              <div className="flex gap-2">
                <select id={id} className="input" value={venueId} onChange={(e) => setVenueId(e.target.value)}>
                  <option value="">No venue yet</option>
                  {b.venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <button type="button" aria-label="Add venue" className="btn btn-ghost !px-4" onClick={() => setVenueSheet(true)}><IconPlus className="h-5 w-5" /></button>
              </div>
            )}
          </Field>
          <Field label="Dress code">{(id) => <input id={id} className="input" value={dress} onChange={(e) => setDress(e.target.value)} placeholder="Shades of yellow" />}</Field>
          <Field label="Notes for guests">{(id) => <textarea id={id} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Lunch will follow. Carry an extra outfit - it gets messy!" />}</Field>
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
        </fieldset>

        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="title text-[26px]">Menu cards</h2>
            {editable && <button className="btn btn-sm btn-ghost" onClick={() => setMenu(null)}><IconPlus className="h-4 w-4" /> Add a meal</button>}
          </div>
          {!menus.length ? (
            <div className="card px-4 py-5 text-center">
              <p className="text-[15px] text-ink-soft">No menu yet for {f.name}. Guests love knowing what&apos;s being served.</p>
              {editable && <button className="btn btn-sm btn-gold mt-3" onClick={() => setMenu(null)}><IconMenu className="h-4 w-4" /> Add the first meal</button>}
            </div>
          ) : (
            <div className="space-y-4">
              {menus.map((m) => (
                <div key={m.id} className="relative">
                  <MenuCard menu={m} />
                  {editable && <button aria-label="Edit menu" onClick={() => setMenu(m)} className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-surface shadow ring-1 ring-line"><IconEdit className="h-4 w-4 text-primary" /></button>}
                </div>
              ))}
            </div>
          )}
        </section>

        {editable && (
          <button className="flex w-full items-center justify-center gap-2 py-4 text-danger" onClick={async () => {
            if (!(await confirm({ title: `Delete ${f.name}?`, body: "Its menus, and every photo in its gallery, will be deleted too. This can't be undone.", action: "Delete function", danger: true }))) return;
            try {
              await api(`/api/w/${b.wedding.id}/functions/${fid}`, { method: "DELETE" });
              await b.refresh();
              router.replace(base);
            } catch (e) {
              toast(friendly(e), "error");
            }
          }}>
            <IconTrash className="h-4 w-4" /> Delete this function
          </button>
        )}
      </div>
      <VenueSheet open={venueSheet} onClose={() => setVenueSheet(false)} onSaved={(id) => setVenueId(id)} />
      <MenuSheet
        functionId={fid}
        menu={menu}
        onClose={() => setMenu(undefined)}
        onSaved={() => {
          if (backAfterMenu) router.push(base);
        }}
      />
      <Sheet open={askMenu} onClose={() => { setAskMenu(false); router.push(base); }}>
        <div className="text-center">
          <span className="glow-ring mx-auto grid h-20 w-20 place-items-center rounded-full bg-primary text-gold-light">
            <IconMenu className="h-9 w-9" />
          </span>
          <p className="kicker mt-4">{f.name} is saved</p>
          <h2 className="font-display text-[28px] font-semibold leading-tight text-primary">Add the menu for {f.name}?</h2>
          <p className="mx-auto mt-1 max-w-xs text-ink-soft">Guests love knowing what&apos;s being served. It takes a minute - or come back to it any time from the itinerary.</p>
          <button className="btn btn-gold btn-block mt-5" onClick={() => { setAskMenu(false); setBackAfterMenu(true); setMenu(null); }}>
            <IconMenu className="h-5 w-5" /> Add the menu
          </button>
          <button className="btn btn-ghost btn-block mt-2" onClick={() => { setAskMenu(false); router.push(base); }}>Later</button>
        </div>
      </Sheet>
      {node}
    </main>
  );
}

function MenuSheet({ functionId, menu, onClose, onSaved }: { functionId: string; menu: Menu | null | undefined; onClose: () => void; onSaved?: () => void }) {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [meal, setMeal] = useState("");
  const [items, setItems] = useState<MenuItem[]>([]);
  const [busy, setBusy] = useState(false);
  const open = menu !== undefined;
  useEffect(() => {
    if (!open) return;
    setMeal(menu?.meal ?? "");
    setItems(menu?.items.length ? menu.items : [{ name: "", tag: "veg" }]);
  }, [open, menu]);

  const update = (i: number, p: Partial<MenuItem>) => setItems((cur) => cur.map((x, j) => (j === i ? { ...x, ...p } : x)));
  // Focus a dish field after it is added (Enter, "Add a dish", or a pasted list).
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  useEffect(() => {
    if (focusAt === null) return;
    inputs.current[focusAt]?.focus();
    setFocusAt(null);
  }, [focusAt, items.length]);

  /** Insert dishes after row i (each takes that row's tag), then focus the last one. */
  function insertAfter(i: number, names: string[]) {
    setItems((cur) => {
      const tag = cur[i]?.tag ?? cur[cur.length - 1]?.tag ?? "veg";
      return [...cur.slice(0, i + 1), ...names.map((name) => ({ name, tag })), ...cur.slice(i + 1)];
    });
    setFocusAt(i + names.length);
  }

  /** A pasted list (one dish per line, or bullets/commas) becomes one row per dish. */
  function onPaste(i: number, e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    const lines = text
      .split(/\r?\n|•|·|;/)
      .flatMap((l) => (/\n/.test(text) ? [l] : l.split(",")))
      .map((l) => l.replace(/^\s*(?:[-*–]|\d+[.)])\s*/, "").trim())
      .filter(Boolean)
      .slice(0, 80);
    if (lines.length < 2) return;
    e.preventDefault();
    const [first, ...rest] = lines;
    const before = items[i]?.name.trim();
    update(i, { name: before ? `${before} ${first}` : first });
    insertAfter(i, rest);
    toast(`${lines.length} dishes added - set veg or non-veg on each`);
  }

  async function save() {
    const clean = items.filter((i) => i.name.trim()).map((i) => ({ name: i.name.trim(), ...(i.note?.trim() ? { note: i.note.trim() } : {}), ...(i.tag ? { tag: i.tag } : {}) }));
    if (!meal.trim()) return toast("Please name the meal.", "error");
    setBusy(true);
    try {
      if (menu) await api(`/api/w/${b.wedding.id}/menus/${menu.id}`, { method: "PATCH", body: { meal: meal.trim(), items: clean } });
      else await api(`/api/w/${b.wedding.id}/menus`, { body: { functionId, meal: meal.trim(), items: clean } });
      await b.refresh();
      toast("Menu saved");
      onClose();
      onSaved?.();
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={menu ? "Edit menu" : "Add a meal"}>
      <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
        {["Breakfast", "Lunch", "Hi-Tea", "Dinner", "Late-night bites", "Bar"].map((m) => <button key={m} className="chip" aria-pressed={meal === m} onClick={() => setMeal(m)}>{m}</button>)}
      </div>
      <Field label="Meal">{(id) => <input id={id} className="input" value={meal} onChange={(e) => setMeal(e.target.value)} placeholder="Dinner" />}</Field>
      <p className="field-label">Dishes</p>
      <p className="-mt-1 mb-2 text-sm text-ink-soft">Press Enter for the next dish, or paste a whole list - one dish per line.</p>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="card p-3">
            <div className="flex gap-2">
              <input
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                className="input !min-h-[46px]"
                value={it.name}
                enterKeyHint="next"
                onChange={(e) => update(i, { name: e.target.value })}
                onPaste={(e) => onPaste(i, e)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  if (!it.name.trim()) return;
                  // Jump to an empty row below if there is one, otherwise add one.
                  if (i + 1 < items.length && !items[i + 1].name.trim()) setFocusAt(i + 1);
                  else insertAfter(i, [""]);
                }}
                placeholder={i === 0 ? "Dal Baati Churma" : "Next dish"}
                aria-label={`Dish ${i + 1}`}
              />
              <button aria-label="Remove dish" className="grid w-11 flex-none place-items-center text-danger" onClick={() => setItems((cur) => cur.filter((_, j) => j !== i))}><IconTrash className="h-4 w-4" /></button>
            </div>
            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
              {TAGS.map((t) => <button key={t.id || "none"} className="chip !min-h-[30px] !px-2.5 !text-xs" aria-pressed={(it.tag ?? "") === t.id} onClick={() => update(i, { tag: (t.id || undefined) as MenuItem["tag"] })}>{t.label}</button>)}
            </div>
          </div>
        ))}
      </div>
      <button className="btn btn-sm btn-ghost mt-3" onClick={() => insertAfter(items.length - 1, [""])}><IconPlus className="h-4 w-4" /> Add a dish</button>
      <button className="btn btn-primary btn-block mt-5" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save menu"}</button>
      {menu && (
        <button className="mt-3 w-full text-center text-sm text-danger" onClick={async () => {
          if (!(await confirm({ title: `Delete the ${menu.meal} menu?`, body: "Guests will no longer see it. This can't be undone.", action: "Delete menu", danger: true }))) return;
          try {
            await api(`/api/w/${b.wedding.id}/menus/${menu.id}`, { method: "DELETE" });
            await b.refresh();
            toast("Menu deleted");
            onClose();
          } catch (e) {
            toast(friendly(e), "error");
          }
        }}>Delete this menu</button>
      )}
      {node}
    </Sheet>
  );
}
