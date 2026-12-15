"use client";

import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can } from "@/lib/client/types";
import { BackHeader, Field, Monogram, useToast } from "@/components/ui/kit";

const WELCOME_IDEAS = [
  "We can't wait to celebrate with you. Everything you need for the celebrations - timings, venues, menus and photos - is right here.",
  "Your blessings mean the world to us. Thank you for being part of our story - see you on the dance floor!",
  "With joy in our hearts, we welcome you to our wedding. Do share every photo you take - we want to see it all through your eyes.",
];

export default function Details() {
  const b = useBundle();
  const toast = useToast();
  const w = b.wedding;
  const editable = can(b.me, "setup");
  const [f, setF] = useState({
    coupleOne: w.couple_one ?? "",
    coupleTwo: w.couple_two ?? "",
    startsOn: w.starts_on ?? "",
    endsOn: w.ends_on ?? "",
    city: w.city ?? "",
    welcomeNote: w.welcome_note ?? "",
    familyLine: w.family_line ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  async function save() {
    if (!f.coupleOne.trim() || !f.coupleTwo.trim()) return toast("Both names are needed.", "error");
    setBusy(true);
    try {
      await api(`/api/w/${w.id}`, {
        method: "PATCH",
        body: {
          coupleOne: f.coupleOne.trim(),
          coupleTwo: f.coupleTwo.trim(),
          startsOn: f.startsOn || null,
          endsOn: f.endsOn || f.startsOn || null,
          city: f.city.trim() || null,
          welcomeNote: f.welcomeNote.trim() || null,
          familyLine: f.familyLine.trim() || null,
        },
      });
      await b.refresh();
      toast("Saved - guests see it straight away");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page pb-10">
      <BackHeader kicker="Wedding" title="Details" back={`/w/${w.id}/admin/more`} />
      <fieldset disabled={!editable} className="space-y-1 px-4">
        <div className="flex justify-center py-2"><Monogram a={f.coupleOne} b={f.coupleTwo} className="h-24 w-24" /></div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">{(id) => <input id={id} className="input" value={f.coupleOne} onChange={(e) => set({ coupleOne: e.target.value })} />}</Field>
          <Field label="Second name">{(id) => <input id={id} className="input" value={f.coupleTwo} onChange={(e) => set({ coupleTwo: e.target.value })} />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First day">{(id) => <input id={id} type="date" className="input" value={f.startsOn} onChange={(e) => {
            const v = e.target.value;
            // Keep the last day valid: it follows the first day unless it is already later.
            set({ startsOn: v, ...(v && (!f.endsOn || f.endsOn < v) ? { endsOn: v } : {}) });
          }} />}</Field>
          <Field label="Last day">{(id) => <input id={id} type="date" className="input" min={f.startsOn || undefined} value={f.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />}</Field>
        </div>
        <Field label="City">{(id) => <input id={id} className="input" value={f.city} onChange={(e) => set({ city: e.target.value })} placeholder="Udaipur" />}</Field>
        <Field label="Family line" hint={'Shown as "with love from the …" - e.g. Sharma & Rathore families'}>
          {(id) => <input id={id} className="input" value={f.familyLine} maxLength={160} onChange={(e) => set({ familyLine: e.target.value })} placeholder="Sharma & Rathore families" />}
        </Field>
        {editable && !f.welcomeNote.trim() && (
          <div className="mb-2">
            <p className="mb-2 text-sm text-ink-soft">Need words? Tap one to start, then make it yours.</p>
            <div className="flex flex-col gap-2">
              {WELCOME_IDEAS.map((t) => (
                <button key={t} type="button" className="card px-4 py-3 text-left text-[15px] italic text-ink active:scale-[0.99]" onClick={() => set({ welcomeNote: t })}>“{t}”</button>
              ))}
            </div>
          </div>
        )}
        <Field label="Welcome note" hint="Greets every guest on the home screen.">
          {(id) => <textarea id={id} className="input !min-h-[140px]" maxLength={600} value={f.welcomeNote} onChange={(e) => set({ welcomeNote: e.target.value })} placeholder="We can't wait to celebrate with you. Everything you need for the next three days is right here." />}
        </Field>
        {editable ? (
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
        ) : (
          <p className="text-center text-sm text-ink-soft">The main owner can give you controls to edit these.</p>
        )}
      </fieldset>
    </main>
  );
}
