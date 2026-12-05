"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can, type Goal } from "@/lib/client/types";
import { relative } from "@/lib/client/format";
import { packById, rupees } from "@/lib/packs";
import { BackHeader, Diya, Field, Sheet, Toggle, useConfirm, useToast } from "@/components/ui/kit";
import { GOAL_ICONS, IconEdit, IconGift, IconLock, IconPlus } from "@/components/motifs/Icons";

type Note = { id: string; goal_title: string | null; giver_name: string; amount_paise: number | null; message: string | null; created_at: string };

const IDEAS = [
  { title: "Honeymoon", icon: "travel" as const, description: "Our first adventure as a married couple" },
  { title: "Our first home", icon: "home" as const, description: "A little place to call our own" },
  { title: "A car for road trips", icon: "car" as const, description: "Long drives, together" },
  { title: "Further studies", icon: "study" as const, description: "Investing in our future" },
  { title: "Setting up our home", icon: "gift" as const, description: "Everything that makes a house a home" },
  { title: "A furry friend", icon: "pet" as const, description: "A little one to come home to" },
];

/** One tap fills the amounts: guests' suggested amounts, and the dream amount. */
const AMOUNT_SETS = ["501, 1101, 2101", "1101, 2101, 5101", "2101, 5101, 11000", "5101, 11000, 21000"];
const TARGETS = [50000, 100000, 200000, 300000, 500000];
const lakh = (r: number) => (r >= 100000 ? `₹${r / 100000} lakh` : `₹${(r / 1000).toLocaleString("en-IN")}k`);
const ideaGoal = (i: (typeof IDEAS)[number]): Goal => ({ id: "", title: i.title, description: i.description, icon: i.icon, target_paise: null, suggested_paise: [110100, 210100, 510100], sort: 0 });

export default function ShagunAdmin() {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const feature = b.features.find((f) => f.feature_id === "shagun");
  const editable = can(b.me, "shagun");
  const notes = useLoad<{ notes: Note[] }>(editable ? `/api/w/${b.wedding.id}/shagun/notes` : null);
  const [upi, setUpi] = useState(b.shagun?.upi_id ?? "");
  const [payee, setPayee] = useState(b.shagun?.payee_name ?? "");
  const [note, setNote] = useState(b.shagun?.note ?? "");
  const [showProgress, setShowProgress] = useState(b.shagun?.show_progress ?? true);
  const [busy, setBusy] = useState(false);
  const [goal, setGoal] = useState<Goal | null | undefined>(undefined);

  async function saveUpi() {
    if (!/^[A-Za-z0-9._-]{2,200}@[A-Za-z][A-Za-z0-9]{1,63}$/.test(upi.trim())) return toast("That doesn't look like a UPI ID (e.g. name@okaxis).", "error");
    if (!payee.trim()) return toast("Please add the name on the account.", "error");
    setBusy(true);
    try {
      await api(`/api/w/${b.wedding.id}/shagun/settings`, { method: "PUT", body: { upiId: upi.trim(), payeeName: payee.trim(), note: note.trim() || null, showProgress } });
      await b.refresh();
      toast("Saved. Every admin can see when the UPI ID changes.");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  if (!feature?.included)
    return (
      <main className="page pb-10">
        <BackHeader kicker="Curate" title="Shagun" back={`/w/${b.wedding.id}/admin/more`} />
        <div className="px-4">
          <div className="card-dark p-6 text-center">
            <Diya className="mx-auto h-14 w-14" />
            <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Shagun wishlist</p>
            <p className="mt-2 text-primary-ink/80">Curate what you&apos;re dreaming of - guests send shagun straight to your UPI. Included from the {packById(feature?.cheapest_pack)?.name} pack.</p>
            <Link href={`/w/${b.wedding.id}/admin/billing?pack=${feature?.cheapest_pack}`} className="btn btn-gold btn-block mt-5"><IconLock className="h-4 w-4" /> Unlock shagun</Link>
          </div>
        </div>
      </main>
    );

  return (
    <main className="page pb-10">
      <BackHeader kicker="Curate" title="Shagun" back={`/w/${b.wedding.id}/admin/more`} />
      <div className="space-y-5 px-4">
        {!editable && <p className="flex items-center gap-2 rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm ring-1 ring-line"><IconLock className="h-4 w-4 text-gold-deep" /> The main owner can give you shagun controls.</p>}
        {!feature.enabled && <p className="rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm ring-1 ring-line">Shagun is switched off for guests. Turn it on in <Link className="underline" href={`/w/${b.wedding.id}/admin/sections`}>App sections</Link>.</p>}

        <fieldset disabled={!editable} className="card-royal p-5">
          <h2 className="font-display text-2xl font-semibold text-primary">Where shagun goes</h2>
          <p className="mb-4 text-sm text-ink-soft">Money goes straight from each guest&apos;s UPI app to this account. We never touch it.</p>
          <Field label="UPI ID">{(id) => <input id={id} className="input" autoCapitalize="none" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="asha.vikram@okaxis" />}</Field>
          <Field label="Name on the account" hint="Guests see this in their UPI app before paying.">{(id) => <input id={id} className="input" value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="Asha Sharma" />}</Field>
          <Field label="A line for your guests" hint="Optional">{(id) => <input id={id} className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Your blessings mean the world to us" />}</Field>
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line-soft">
            <div className="flex-1">
              <p className="text-[15px] font-medium text-ink">Show &quot;raised so far&quot;</p>
              <p className="text-xs text-ink-soft">Guests see each dream&apos;s total and how many blessed it - never who gave what.</p>
            </div>
            <Toggle checked={showProgress} onChange={setShowProgress} label="Show raised so far" />
          </div>
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void saveUpi()}>{busy ? "Saving…" : "Save"}</button>
        </fieldset>

        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="title text-[26px]">Your wishlist</h2>
            {editable && <button className="btn btn-sm btn-ghost" onClick={() => setGoal(null)}><IconPlus className="h-4 w-4" /> Add</button>}
          </div>
          {!b.goals.length ? (
            <div className="space-y-2">
              <p className="text-sm text-ink-soft">Tap an idea to start, or add your own.</p>
              {IDEAS.map((i) => (
                <button key={i.title} disabled={!editable} className="card flex w-full items-center gap-3 p-4 text-left" onClick={() => setGoal(ideaGoal(i))}>
                  {(() => { const I = GOAL_ICONS[i.icon]; return <I className="h-6 w-6 text-gold" />; })()}
                  <span className="font-display text-lg text-ink">{i.title}</span>
                </button>
              ))}
            </div>
          ) : (
            <ul className="space-y-2">
              {b.goals.map((g) => {
                const I = GOAL_ICONS[g.icon] ?? IconGift;
                return (
                  <li key={g.id}>
                    <button disabled={!editable} onClick={() => setGoal(g)} className="card flex w-full items-center gap-3 p-4 text-left">
                      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-gold-light"><I className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-xl font-semibold text-ink">{g.title}</span>
                        <span className="block truncate text-sm text-ink-soft">
                          {(() => { const t = b.shagunTotals.find((x) => x.goal_id === g.id); return t ? `${rupees(t.total_paise)} from ${t.givers}` : g.suggested_paise.map(rupees).join(" · ") || "Any amount"; })()}
                        </span>
                      </span>
                      {editable && <IconEdit className="h-4 w-4 text-gold" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {editable && b.goals.length > 0 && (() => {
            const more = IDEAS.filter((i) => !b.goals.some((g) => g.title.trim().toLowerCase() === i.title.toLowerCase()));
            if (!more.length) return null;
            return (
              <div className="mt-3">
                <p className="mb-2 text-sm text-ink-soft">More ideas</p>
                <div className="flex flex-wrap gap-2">
                  {more.map((i) => {
                    const I = GOAL_ICONS[i.icon];
                    return <button key={i.title} className="chip" onClick={() => setGoal(ideaGoal(i))}><I className="h-4 w-4" /> {i.title}</button>;
                  })}
                </div>
              </div>
            );
          })()}
        </section>

        {editable && (
          <section>
            <h2 className="title mb-3 text-[26px]">Blessings received</h2>
            <p className="mb-3 text-sm text-ink-soft">Notes guests leave after sending shagun. Amounts are what they told you - check your bank app for payments.</p>
            {!notes.data?.notes.length ? (
              <p className="card px-4 py-5 text-center text-[15px] text-ink-soft">No blessings yet.</p>
            ) : (
              <ul className="space-y-2">
                {notes.data.notes.map((n) => (
                  <li key={n.id} className="card p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-ink">{n.giver_name}</span>
                      <span className="font-display text-lg text-primary">{n.amount_paise ? rupees(n.amount_paise) : ""}</span>
                    </div>
                    <p className="text-xs text-ink-soft">{n.goal_title ?? "For the couple"} · {relative(n.created_at)}</p>
                    {n.message && <p className="mt-2 italic text-ink">“{n.message}”</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      <GoalSheet goal={goal} onClose={() => setGoal(undefined)} confirmDelete={confirm} />
      {node}
    </main>
  );
}

function GoalSheet({ goal, onClose, confirmDelete }: { goal: Goal | null | undefined; onClose: () => void; confirmDelete: (o: { title: string; body?: string; action: string; danger?: boolean }) => Promise<boolean> }) {
  const b = useBundle();
  const toast = useToast();
  const open = goal !== undefined;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<Goal["icon"]>("gift");
  const [target, setTarget] = useState("");
  const [amounts, setAmounts] = useState("1101, 2101, 5101");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setTitle(goal?.title ?? "");
    setDescription(goal?.description ?? "");
    setIcon(goal?.icon ?? "gift");
    setTarget(goal?.target_paise ? String(goal.target_paise / 100) : "");
    setAmounts(goal?.suggested_paise.length ? goal.suggested_paise.map((p) => p / 100).join(", ") : "1101, 2101, 5101");
  }, [open, goal]);

  async function save() {
    if (!title.trim()) return toast("Please give it a title.", "error");
    const suggested = amounts.split(/[,\s]+/).map((x) => Math.round(Number(x) * 100)).filter((x) => x >= 100).slice(0, 6);
    const body = { title: title.trim(), description: description.trim() || null, icon, targetPaise: target ? Math.round(Number(target) * 100) || null : null, suggestedPaise: suggested };
    setBusy(true);
    try {
      if (goal?.id) await api(`/api/w/${b.wedding.id}/shagun/goals/${goal.id}`, { method: "PATCH", body });
      else await api(`/api/w/${b.wedding.id}/shagun/goals`, { body: { ...body, sort: b.goals.length } });
      await b.refresh();
      onClose();
      toast("Wishlist updated");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={goal?.id ? "Edit dream" : "Add a dream"}>
      <p className="field-label">Icon</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(GOAL_ICONS) as Goal["icon"][]).map((k) => {
          const I = GOAL_ICONS[k];
          return <button key={k} aria-label={k} aria-pressed={icon === k} className="chip !h-12 !w-12 justify-center !p-0" onClick={() => setIcon(k)}><I className="h-5 w-5" /></button>;
        })}
      </div>
      <Field label="Title">{(id) => <input id={id} className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Honeymoon in Kyoto" />}</Field>
      <Field label="A line about it">{(id) => <input id={id} className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cherry blossoms and quiet temples" />}</Field>
      <Field label="Suggested amounts (₹)" hint="Tap a set, or type your own separated with commas">
        {(id) => (
          <>
            <div className="no-scrollbar -mx-5 mb-2 flex gap-2 overflow-x-auto px-5">
              {AMOUNT_SETS.map((a) => (
                <button key={a} type="button" className="chip !min-h-[34px] !text-sm" aria-pressed={amounts.replace(/\s/g, "") === a.replace(/\s/g, "")} onClick={() => setAmounts(a)}>
                  {a.split(", ").map((x) => `₹${Number(x).toLocaleString("en-IN")}`).join(" · ")}
                </button>
              ))}
            </div>
            <input id={id} className="input" value={amounts} onChange={(e) => setAmounts(e.target.value)} />
          </>
        )}
      </Field>
      <Field label="Dream amount (₹)" hint="Optional - shown to guests as the goal">
        {(id) => (
          <>
            <div className="no-scrollbar -mx-5 mb-2 flex gap-2 overflow-x-auto px-5">
              {TARGETS.map((t) => (
                <button key={t} type="button" className="chip !min-h-[34px] !text-sm" aria-pressed={target === String(t)} onClick={() => setTarget(target === String(t) ? "" : String(t))}>{lakh(t)}</button>
              ))}
            </div>
            <input id={id} className="input" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d]/g, ""))} />
          </>
        )}
      </Field>
      <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
      {goal?.id && (
        <button className="mt-3 w-full text-center text-sm text-danger" onClick={async () => {
          if (!(await confirmDelete({ title: "Remove this dream?", action: "Remove", danger: true }))) return;
          try {
            await api(`/api/w/${b.wedding.id}/shagun/goals/${goal.id}`, { method: "DELETE" });
            await b.refresh();
            onClose();
          } catch (e) {
            toast(friendly(e), "error");
          }
        }}>Remove</button>
      )}
    </Sheet>
  );
}
