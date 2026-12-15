"use client";

import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import type { Member } from "@/lib/client/types";
import { useOrigin } from "@/components/app/ShareCard";
import { BackHeader, Sheet, Spinner, Toggle, useConfirm, useToast } from "@/components/ui/kit";
import { IconCopy, IconCrown, IconPlus, IconWhatsApp } from "@/components/motifs/Icons";
import { initial } from "@/lib/client/names";

const PERMS: { id: string; title: string; body: string }[] = [
  { id: "setup", title: "Itinerary & details", body: "Functions, venues, menus, invite reading, welcome note" },
  { id: "guests", title: "Guests & links", body: "Share links, remove or restore guests" },
  { id: "photos", title: "Photos", body: "Hide, delete or move any photo; handle reports" },
  { id: "sections", title: "App sections", body: "Turn sections on or off for guests" },
  { id: "shagun", title: "Shagun", body: "UPI ID, wishlist, and who sent shagun" },
  { id: "billing", title: "Plan & payments", body: "Choose or upgrade the pack" },
];

export default function Team() {
  const b = useBundle();
  const toast = useToast();
  const origin = useOrigin();
  const { confirm, node } = useConfirm();
  const { data, loading, reload } = useLoad<{ members: Member[] }>(`/api/w/${b.wedding.id}/guests`);
  const [invite, setInvite] = useState<{ token: string; valid_until: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const owner = b.me.role === "owner";
  const team = (data?.members ?? []).filter((m) => m.status === "active" && (m.role === "owner" || m.role === "co_host"));
  const coCount = team.filter((m) => m.role === "co_host").length;
  const couple = `${b.wedding.couple_one} & ${b.wedding.couple_two}`;

  async function togglePerm(m: Member, perm: string, on: boolean) {
    const next = on ? [...new Set([...m.admin_permissions, perm])] : m.admin_permissions.filter((p) => p !== perm);
    try {
      await api(`/api/w/${b.wedding.id}/members/${m.user_id}`, { body: { action: "permissions", permissions: next } });
      await reload();
      const title = PERMS.find((p) => p.id === perm)?.title ?? "Control";
      toast(`${title} ${on ? "given to" : "taken from"} ${m.display_name}`);
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  async function newInvite() {
    setBusy(true);
    try {
      setInvite(await api<{ token: string; valid_until: string }>(`/api/w/${b.wedding.id}/co-host-invite`, { method: "POST" }));
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  const inviteUrl = invite ? `${origin}/j/${invite.token}` : "";
  const inviteMsg = `You've been invited to help curate ${couple}'s wedding app as a co-owner. Open this link within 7 days (it works once):\n${inviteUrl}`;

  return (
    <main className="page pb-10">
      <BackHeader kicker="Curate together" title="Co-owners" back={`/w/${b.wedding.id}/admin/more`} />
      <div className="space-y-4 px-4">
        <div className="card-dark p-5">
          <p className="font-display text-xl font-semibold text-primary-ink">{coCount} of {b.wedding.co_host_cap} co-owners</p>
          <p className="mt-1 text-[15px] text-primary-ink/80">
            Co-owners help curate what guests see. Every co-owner can see the full guest list. {owner ? "You choose what each one can change - any time." : "The main owner decides what each co-owner can change."}
          </p>
          {owner && (
            <button className="btn btn-gold btn-block mt-4" disabled={busy || coCount >= b.wedding.co_host_cap} onClick={() => void newInvite()}>
              <IconPlus className="h-4 w-4" /> {coCount >= b.wedding.co_host_cap ? `Your pack allows ${b.wedding.co_host_cap} co-owners` : "Invite a co-owner"}
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-10"><Spinner /></div>
        ) : (
          team.map((m) => (
            <div key={m.user_id} className="card p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-primary font-display text-xl text-gold-light ring-2 ring-gold-light/40">{initial(m.display_name)}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-display text-xl font-semibold text-ink">{m.display_name} {m.role === "owner" && <IconCrown className="h-4 w-4 text-gold" />}</p>
                  <p className="text-sm text-ink-soft">{m.role === "owner" ? "Main owner · everything" : `${m.admin_permissions.length} of ${PERMS.length} controls`}</p>
                </div>
              </div>
              {m.role === "co_host" && (
                <>
                  <ul className="mt-4 divide-y divide-line-soft">
                    {PERMS.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 py-3">
                        <div className="flex-1">
                          <p className="text-[15px] font-medium text-ink">{p.title}</p>
                          <p className="text-xs text-ink-soft">{p.body}</p>
                        </div>
                        <Toggle checked={m.admin_permissions.includes(p.id)} disabled={!owner} label={`${p.title} for ${m.display_name}`} onChange={(v) => void togglePerm(m, p.id, v)} />
                      </li>
                    ))}
                  </ul>
                  {owner && (
                    <button className="mt-2 w-full py-2 text-center text-sm text-danger" onClick={async () => {
                      if (!(await confirm({ title: `Remove ${m.display_name}?`, body: "They lose access straight away. You can restore them from Guests.", action: "Remove co-owner", danger: true }))) return;
                      try {
                        await api(`/api/w/${b.wedding.id}/members/${m.user_id}`, { body: { action: "remove" } });
                        await reload();
                        toast(`${m.display_name} removed`);
                      } catch (e) {
                        toast(friendly(e), "error");
                      }
                    }}>Remove co-owner</button>
                  )}
                </>
              )}
            </div>
          ))
        )}
        {!loading && owner && coCount === 0 && (
          <p className="card px-4 py-5 text-center text-[15px] text-ink-soft">No co-owners yet. Tap <span className="font-semibold text-primary">Invite a co-owner</span> and send the link to a sibling, parent or planner on WhatsApp.</p>
        )}
      </div>

      <Sheet open={Boolean(invite)} onClose={() => setInvite(null)} title="Co-owner invite">
        <p className="-mt-1 mb-4 text-ink-soft">Send this to one person. It works once and expires in 7 days. They&apos;ll confirm their email, then join with every control switched on - you can change that here.</p>
        <p className="card mb-4 break-all p-4 text-sm text-ink">{inviteUrl}</p>
        <div className="grid grid-cols-2 gap-2">
          <a className="btn btn-gold" href={`https://wa.me/?text=${encodeURIComponent(inviteMsg)}`} target="_blank" rel="noopener noreferrer"><IconWhatsApp className="h-4 w-4" /> WhatsApp</a>
          <button className="btn btn-ghost" onClick={async () => { await navigator.clipboard?.writeText(inviteMsg).catch(() => {}); toast("Invite copied"); }}><IconCopy className="h-4 w-4" /> Copy</button>
        </div>
      </Sheet>
      {node}
    </main>
  );
}
