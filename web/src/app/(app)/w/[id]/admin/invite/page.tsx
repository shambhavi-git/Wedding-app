"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can } from "@/lib/client/types";
import { istIso } from "@/lib/client/format";
import { parseInvite, type ParsedFunction } from "@/lib/invite-parser";
import { packById } from "@/lib/packs";
import { BackHeader, Diya, Spinner, useToast } from "@/components/ui/kit";
import { Mandala } from "@/components/motifs/Mandala";
import { IconCamera, IconCard, IconCheck, IconImage, IconInfo, IconLock, IconSparkle } from "@/components/motifs/Icons";

type Row = ParsedFunction & { include: boolean };

export default function InviteReader() {
  const b = useBundle();
  const router = useRouter();
  const toast = useToast();
  const base = `/w/${b.wedding.id}/admin`;
  const cam = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<"pick" | "reading" | "review" | "saving">("pick");
  const [progress, setProgress] = useState({ label: "", f: 0 });
  const [rows, setRows] = useState<Row[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [extra, setExtra] = useState<{ familyLine: string | null; city: string | null; hashtag: string }>({ familyLine: null, city: null, hashtag: "" });

  const allowed = b.wedding.status === "draft" || b.tools.includes("invite_ai");
  const editable = can(b.me, "setup");

  async function read(list: FileList | null) {
    if (!list?.length) return;
    const chosen = Array.from(list).slice(0, 8);
    setPhase("reading");
    setProgress({ label: "Opening your invite…", f: 0.02 });
    try {
      const { readInviteFiles } = await import("@/lib/client/ocr");
      const text = await readInviteFiles(chosen, (label, f) => setProgress({ label, f }));
      const year = b.wedding.starts_on ? Number(b.wedding.starts_on.slice(0, 4)) : null;
      const r = parseInvite(text, { yearHint: year });
      setRows(r.functions.map((f) => ({ ...f, include: true })));
      setWarnings(r.warnings);
      setExtra({ familyLine: r.familyLine, city: r.city, hashtag: b.wedding.hashtag ?? r.hashtag ?? "" });
      setPhase("review");
    } catch (e) {
      console.error(e);
      toast("We couldn't read that file. Try a clearer photo, or add the functions yourself.", "error");
      setPhase("pick");
    }
  }

  async function save() {
    const chosen = rows.filter((r) => r.include && r.name.trim());
    if (!chosen.length) return toast("Pick at least one function to add.", "error");
    setPhase("saving");
    try {
      const venueIds = new Map<string, string>();
      for (const v of b.venues) venueIds.set(v.name.trim().toLowerCase(), v.id);
      for (const r of chosen) {
        const vName = r.venueName?.trim();
        if (vName && !venueIds.has(vName.toLowerCase())) {
          const { id } = await api<{ id: string }>(`/api/w/${b.wedding.id}/venues`, { body: { name: vName, address: r.venueAddress?.trim() || null } });
          venueIds.set(vName.toLowerCase(), id);
        }
      }
      for (const [i, r] of chosen.entries()) {
        const startsAt = r.date ? istIso(r.date, r.startTime ?? "12:00") : null;
        let endsAt = r.date && r.endTime ? istIso(r.date, r.endTime) : null;
        if (startsAt && endsAt && endsAt <= startsAt) endsAt = new Date(new Date(endsAt).getTime() + 86400000).toISOString();
        await api(`/api/w/${b.wedding.id}/functions`, {
          body: {
            name: r.name.trim(),
            startsAt,
            endsAt,
            venueId: r.venueName ? venueIds.get(r.venueName.trim().toLowerCase()) ?? null : null,
            dressCode: r.dressCode?.trim() || null,
            notes: r.notes?.trim() || null,
            sort: b.functions.length + i,
          },
        });
      }
      const patch: Record<string, string> = {};
      if (!b.wedding.family_line && extra.familyLine) patch.familyLine = extra.familyLine;
      if (!b.wedding.city && extra.city) patch.city = extra.city;
      if (extra.hashtag.trim() && extra.hashtag.trim() !== b.wedding.hashtag) patch.hashtag = extra.hashtag.trim();
      if (Object.keys(patch).length) await api(`/api/w/${b.wedding.id}`, { method: "PATCH", body: patch }).catch(() => {});
      await b.refresh();
      toast(`${chosen.length} function${chosen.length > 1 ? "s" : ""} added to your itinerary`);
      router.push(`${base}/plan`);
    } catch (e) {
      toast(friendly(e), "error");
      setPhase("review");
    }
  }

  const set = (i: number, p: Partial<Row>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...p } : r)));

  return (
    <main className="page pb-10">
      <BackHeader kicker="Itinerary" title="Read my invite" back={`${base}/plan`} />
      <div className="px-4">
        {!editable ? (
          <p className="card p-5 text-ink-soft">Only admins with itinerary controls can add functions.</p>
        ) : !allowed ? (
          <div className="card-dark p-6 text-center">
            <IconLock className="mx-auto h-8 w-8 text-gold-light" />
            <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Part of {packById("utsav")?.name}</p>
            <p className="mt-1 text-primary-ink/80">Invite reading is included from the {packById("utsav")?.name} pack.</p>
            <Link href={`${base}/billing`} className="btn btn-gold btn-block mt-5">See upgrade</Link>
          </div>
        ) : phase === "pick" ? (
          <>
            <div className="card-royal p-6 text-center">
              <IconCard className="mx-auto h-10 w-10 text-gold" />
              <h2 className="mt-3 font-display text-2xl font-semibold text-primary">Let your invite do the typing</h2>
              <p className="mt-2 text-[15px] text-ink-soft">
                We read the card on your phone - English, Hindi or both - and suggest every function, date, time and venue. You check everything before it&apos;s saved.
              </p>
            </div>
            <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void read(e.target.files)} />
            <input ref={files} type="file" accept="image/*,application/pdf,video/*" multiple className="hidden" onChange={(e) => void read(e.target.files)} />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button onClick={() => cam.current?.click()} className="card flex aspect-[4/3] flex-col items-center justify-center gap-2 p-4 active:scale-[0.98]">
                <IconCamera className="h-9 w-9 text-primary" />
                <span className="font-display text-lg font-semibold text-ink">Photograph the card</span>
              </button>
              <button onClick={() => files.current?.click()} className="card flex aspect-[4/3] flex-col items-center justify-center gap-2 p-4 active:scale-[0.98]">
                <IconImage className="h-9 w-9 text-primary" />
                <span className="font-display text-lg font-semibold text-ink">Photos, PDF or video</span>
              </button>
            </div>
            <ul className="mt-5 space-y-2 text-sm text-ink-soft">
              <li className="flex gap-2"><IconInfo className="h-4 w-4 flex-none text-gold" /> For a printed card, lay it flat in good light and fill the frame.</li>
              <li className="flex gap-2"><IconInfo className="h-4 w-4 flex-none text-gold" /> Several pages? Choose up to 8 photos at once.</li>
              <li className="flex gap-2"><IconInfo className="h-4 w-4 flex-none text-gold" /> Nothing leaves your phone while it&apos;s being read.</li>
            </ul>
          </>
        ) : phase === "reading" ? (
          <div className="card-royal flex flex-col items-center px-6 py-12 text-center">
            <div className="relative grid h-28 w-28 place-items-center">
              <Mandala className="absolute inset-0 text-gold/50" style={{ animation: "slow-spin 8s linear infinite" }} />
              <Diya className="relative h-14 w-14" />
            </div>
            <p className="mt-5 font-display text-2xl text-primary">{progress.label}</p>
            <div className="mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-gold-pale">
              <div className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light transition-all duration-500" style={{ width: `${Math.round(progress.f * 100)}%` }} />
            </div>
            <p className="mt-3 text-sm text-ink-soft">The first time takes a little longer while the reader learns English and Hindi.</p>
          </div>
        ) : phase === "saving" ? (
          <div className="py-20"><Spinner label="Adding to your itinerary…" /></div>
        ) : (
          <>
            <div className="card-dark mb-4 flex items-start gap-3 p-4">
              <IconSparkle className="mt-0.5 h-5 w-5 flex-none text-gold-light" />
              <p className="text-[15px] text-primary-ink/90">
                {rows.length ? `We found ${rows.length} function${rows.length > 1 ? "s" : ""}. Check each one - fix anything we got wrong - then add them.` : "We couldn't find functions in this invite."}
              </p>
            </div>
            {warnings.map((w) => (
              <p key={w} className="mb-2 flex gap-2 rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm ring-1 ring-line"><IconInfo className="h-4 w-4 flex-none text-gold-deep" />{w}</p>
            ))}
            <div className="card mb-3 p-4">
              <Mini label="Your hashtag">
                <input className="input !min-h-[44px] !text-base" value={extra.hashtag} placeholder="#AshaKiVikram - optional" autoCapitalize="off"
                  onChange={(e) => setExtra({ ...extra, hashtag: e.target.value.replace(/\s+/g, "") })} />
              </Mini>
              <p className="mt-2 text-xs text-ink-soft">{extra.hashtag ? "Found on your card - check it." : "None found."} Designed initials and a line of your own go in <Link href={`${base}/touch`} className="text-primary underline">Your wedding&apos;s touch</Link>.</p>
            </div>
            <div className="space-y-3">
              {rows.map((r, i) => (
                <div key={i} className={`card p-4 ${r.include ? "" : "opacity-55"} ${r.confidence === "low" ? "ring-2 ring-gold" : ""}`}>
                  <div className="flex items-center gap-3">
                    <button aria-pressed={r.include} aria-label={r.include ? "Included" : "Left out"} onClick={() => set(i, { include: !r.include })} className={`grid h-8 w-8 flex-none place-items-center rounded-lg ${r.include ? "bg-primary text-gold-light" : "bg-surface ring-1 ring-line"}`}>
                      {r.include && <IconCheck className="h-4 w-4" />}
                    </button>
                    <input className="input !min-h-[44px] font-display !text-xl font-semibold" value={r.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Function name" />
                  </div>
                  {r.include && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Mini label="Date" warn={!r.date}><input type="date" className="input !min-h-[44px] !text-base" value={r.date ?? ""} onChange={(e) => set(i, { date: e.target.value || null })} /></Mini>
                      <Mini label="Starts" warn={!r.startTime}><input type="time" className="input !min-h-[44px] !text-base" value={r.startTime ?? ""} onChange={(e) => set(i, { startTime: e.target.value || null })} /></Mini>
                      <Mini label="Venue" warn={!r.venueName} wide><input className="input !min-h-[44px] !text-base" value={r.venueName ?? ""} onChange={(e) => set(i, { venueName: e.target.value || null })} placeholder="Add the venue" /></Mini>
                      <Mini label="Dress code" wide><input className="input !min-h-[44px] !text-base" value={r.dressCode ?? ""} onChange={(e) => set(i, { dressCode: e.target.value || null })} placeholder="Optional" /></Mini>
                      <details className="col-span-2 text-xs text-ink-soft">
                        <summary className="cursor-pointer">What we read</summary>
                        <pre className="mt-1 whitespace-pre-wrap font-body">{r.sourceText}</pre>
                      </details>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button className="btn btn-ghost btn-block mt-3" onClick={() => setRows((cur) => [...cur, { name: "", date: null, startTime: null, endTime: null, venueName: null, venueAddress: null, dressCode: null, notes: null, confidence: "low", sourceText: "Added by you", include: true }])}>
              + Add another function
            </button>
            <button className="btn btn-primary btn-block mt-3" onClick={() => void save()}>Add {rows.filter((r) => r.include).length} to my itinerary</button>
            <button className="mt-3 w-full text-center text-sm text-primary underline" onClick={() => setPhase("pick")}>Try a different photo</button>
          </>
        )}
      </div>
    </main>
  );
}

function Mini({ label, warn, wide, children }: { label: string; warn?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={wide ? "col-span-2" : ""}>
      <span className={`mb-1 block font-royal text-[10px] tracking-[0.2em] ${warn ? "text-danger" : "text-gold-deep"}`}>{label.toUpperCase()}{warn ? " · PLEASE ADD" : ""}</span>
      {children}
    </label>
  );
}
