"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can, type Member } from "@/lib/client/types";
import { relative } from "@/lib/client/format";
import { Empty, Sheet, Spinner, useConfirm, useToast } from "@/components/ui/kit";
import { IconCamera, IconChevronRight, IconCrown, IconShare, IconUsers } from "@/components/motifs/Icons";
import { firstName, initial } from "@/lib/client/names";



const ROLE_LABEL = { owner: "Main owner", co_host: "Co-owner", photographer: "Photographer", guest: "Guest" };

export default function Guests() {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const { data, loading, reload } = useLoad<{ members: Member[] }>(`/api/w/${b.wedding.id}/guests`);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"guests" | "team" | "removed">("guests");
  const [sel, setSel] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const [stay, setStay] = useState({ place: "", room: "", note: "" });
  const rooms = Boolean(b.features.find((f) => f.feature_id === "stays")?.included);
  const manage = can(b.me, "guests");
  const owner = b.me.role === "owner";

  const members = data?.members ?? [];
  const guests = members.filter((m) => m.status === "active" && (m.role === "guest" || m.role === "photographer"));
  const list = useMemo(() => {
    const base = tab === "guests" ? guests : tab === "team" ? members.filter((m) => m.status === "active" && (m.role === "owner" || m.role === "co_host")) : members.filter((m) => m.status === "removed");
    const s = q.trim().toLowerCase();
    return s ? base.filter((m) => m.display_name.toLowerCase().includes(s) || m.phone?.includes(s)) : base;
  }, [members, guests, tab, q]);

  async function act(m: Member, body: Record<string, unknown>, msg: string) {
    setBusy(true);
    try {
      const r = await api<{ result?: string }>(`/api/w/${b.wedding.id}/members/${m.user_id}`, { body });
      toast(r.result === "invited" ? `Invite sent - ${m.display_name} will see it on their home screen and confirm their email` : msg);
      setSel(null);
      await reload();
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page px-4 pt-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="kicker">Who has joined</p>
          <h1 className="title text-[32px]">Guests</h1>
        </div>
        <Link href={`/w/${b.wedding.id}/admin/share`} className="btn btn-sm btn-primary"><IconShare className="h-4 w-4" /> Invite</Link>
      </div>
      <div className="card mt-4 flex items-center justify-between p-4">
        <div>
          <p className="font-display text-3xl font-semibold text-primary">{guests.filter((g) => g.role === "guest").length}<span className="text-lg text-ink-soft"> / {b.wedding.guest_cap === null ? "no limit" : b.wedding.guest_cap || "–"}</span></p>
          <p className="text-sm text-ink-soft">guests joined · only admins can see this list</p>
        </div>
        <IconUsers className="h-8 w-8 text-gold" />
      </div>

      <input className="input mt-4" placeholder="Search by name or number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search guests" />
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto" role="tablist">
        <button role="tab" className="chip" aria-selected={tab === "guests"} onClick={() => setTab("guests")}>Guests</button>
        <button role="tab" className="chip" aria-selected={tab === "team"} onClick={() => setTab("team")}>Owners</button>
        <button role="tab" className="chip" aria-selected={tab === "removed"} onClick={() => setTab("removed")}>Removed</button>
      </div>

      <div className="mt-3">
        {loading ? (
          <div className="py-12"><Spinner /></div>
        ) : !list.length ? (
          q.trim() && (tab === "guests" ? guests : members).length ? (
            <Empty
              icon={<IconUsers className="h-8 w-8" />}
              title={`No one called “${q.trim()}”`}
              body="Check the spelling, or search part of the name."
              action={<button className="btn btn-ghost" onClick={() => setQ("")}>Clear search</button>}
            />
          ) : (
            <Empty
              icon={<IconUsers className="h-8 w-8" />}
              title={tab === "removed" ? "Nobody removed" : "No one here yet"}
              body={tab === "guests" ? (b.wedding.status === "draft" ? "Guests can join once you choose a pack. Your link is ready to share." : "Send your wedding link on WhatsApp - guests appear here as they join.") : undefined}
              action={tab === "guests" ? <Link href={`/w/${b.wedding.id}/admin/share`} className="btn btn-primary"><IconShare className="h-4 w-4" /> Share the wedding link</Link> : undefined}
            />
          )
        ) : (
          <ul className="card divide-y divide-line-soft overflow-hidden">
            {list.map((m) => (
              <li key={m.user_id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-gold-pale/30" onClick={() => { setSel(m); setStay({ place: "", room: m.stay_room ?? "", note: m.stay_note ?? "" }); }}>
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-gold-pale font-display text-lg font-semibold text-primary ring-1 ring-line">{initial(m.display_name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate text-[16px] font-medium text-ink">
                      {m.display_name}
                      {(m.role === "owner" || m.role === "co_host") && <IconCrown className="h-4 w-4 text-gold" />}
                      {m.role === "photographer" && <IconCamera className="h-4 w-4 text-gold" />}
                    </span>
                    <span className="block truncate text-sm text-ink-soft">
                      {m.status === "removed" ? `Removed ${m.removed_at ? relative(m.removed_at) : ""}` : `Joined ${relative(m.joined_at)}`}
                      {m.via_function ? ` · ${m.via_function} link` : ""}
                      {m.photos ? ` · ${m.photos} photo${m.photos > 1 ? "s" : ""}` : ""}
                      {m.stay_room ? ` · Room ${m.stay_room}` : ""}
                    </span>
                    {m.admin_invited && m.status === "active" && <span className="mt-0.5 inline-block rounded-full bg-gold-pale px-2 py-0.5 text-[11px] text-gold-deep">Admin invite waiting</span>}
                  </span>
                  <IconChevronRight className="h-5 w-5 text-gold" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Sheet open={Boolean(sel)} onClose={() => setSel(null)} title={sel?.display_name}>
        {sel && (
          <>
            <p className="-mt-2 mb-4 text-ink-soft">{ROLE_LABEL[sel.role]}{sel.phone ? ` · ${sel.phone}` : ""} · joined {relative(sel.joined_at)}</p>
            {sel.status === "active" && rooms && manage && (
              <div className="mb-4 rounded-2xl bg-surface p-4 ring-1 ring-line-soft">
                <p className="font-display text-lg font-semibold text-primary">Room</p>
                <p className="mb-2 text-sm text-ink-soft">{firstName(sel.display_name)} sees this on their home screen. Nobody else does.</p>
                <input className="input" placeholder="Room number, e.g. 214" maxLength={30} value={stay.room} onChange={(e) => setStay({ ...stay, room: e.target.value })} aria-label="Room number" />
                <input className="input mt-2" placeholder="Note, e.g. Check-in from 2 pm" maxLength={200} value={stay.note} onChange={(e) => setStay({ ...stay, note: e.target.value })} aria-label="Note" />
                <div className="mt-2 flex gap-2">
                  <button className="btn btn-primary btn-sm flex-1" disabled={busy} onClick={() => void act(sel, { action: "stay", ...stay }, stay.room || stay.note ? `Room saved for ${sel.display_name}` : "Room cleared")}>Save room</button>
                  {(sel.stay_room || sel.stay_note) && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void act(sel, { action: "stay", place: "", room: "", note: "" }, "Room cleared")}>Clear</button>}
                </div>
              </div>
            )}
            <div className="space-y-2">
              {sel.status === "active" && (sel.role === "guest" || sel.role === "photographer") && owner && !sel.admin_invited && (
                <button className="btn btn-primary btn-block" disabled={busy} onClick={async () => {
                  const used = members.filter((m) => m.status === "active" && m.role === "co_host").length;
                  if (used >= b.wedding.co_host_cap) return toast(`Your pack has ${b.wedding.co_host_cap} co-owner places and they're all taken.`, "error");
                  if (await confirm({
                    title: `Make ${sel.display_name} an admin?`,
                    body: `They get every control (you can change them in Team any time). If they joined with just their name, they confirm their email first. ${used + 1} of ${b.wedding.co_host_cap} co-owner places will be used.`,
                    action: "Make admin",
                  })) await act(sel, { action: "make_admin" }, `${sel.display_name} is now an admin`);
                }}>
                  <IconCrown className="h-4 w-4" /> Make admin
                </button>
              )}
              {sel.status === "active" && sel.admin_invited && owner && (
                <>
                  <p className="rounded-2xl bg-gold-pale/60 p-3 text-sm text-ink">Waiting for {sel.display_name} to confirm their email. They see the invite on their home screen.</p>
                  <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => void act(sel, { action: "cancel_admin" }, "Admin invite cancelled")}>Cancel admin invite</button>
                </>
              )}
              {sel.status === "active" && sel.role === "guest" && owner && (
                <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => void act(sel, { action: "role", role: "photographer" }, `${sel.display_name} can now upload to every function`)}>
                  <IconCamera className="h-4 w-4" /> Make photographer
                </button>
              )}
              {sel.status === "active" && sel.role === "photographer" && owner && (
                <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => void act(sel, { action: "role", role: "guest" }, "Changed to guest")}>Change back to guest</button>
              )}
              {sel.status === "active" && (sel.role === "co_host" || sel.role === "owner") && (
                <Link href={`/w/${b.wedding.id}/admin/team`} className="btn btn-ghost btn-block"><IconCrown className="h-4 w-4" /> Manage in Team</Link>
              )}
              {sel.status === "active" && sel.role !== "owner" && manage && (sel.role !== "co_host" || owner) && (
                <button className="btn btn-block border border-danger/60 bg-transparent text-danger shadow-none hover:bg-danger/5" disabled={busy} onClick={async () => {
                  if (await confirm({ title: `Remove ${sel.display_name}?`, body: "They lose access straight away, and can't rejoin with the link. You can restore them later.", action: "Remove", danger: true })) {
                    await act(sel, { action: "remove" }, `${sel.display_name} removed`);
                  }
                }}>Remove from the wedding</button>
              )}
              {sel.status === "removed" && manage && (
                <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void act(sel, { action: "restore" }, `${sel.display_name} restored`)}>Restore access</button>
              )}
              {!manage && <p className="text-sm text-ink-soft">The main owner can give you guest controls.</p>}
            </div>
          </>
        )}
      </Sheet>
      {node}
    </main>
  );
}
