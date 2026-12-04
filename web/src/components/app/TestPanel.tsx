"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { PACKS } from "@/lib/packs";
import { Sheet, useToast } from "@/components/ui/kit";

/**
 * Test mode only: a floating "Test" button in the cockpit. Switch the wedding
 * to any pack (or back to unpaid) instantly with no payment, and jump to any
 * screen - to look around every feature like a developer.
 */
export function TestPanel() {
  const b = useBundle();
  const toast = useToast();
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ testMode?: boolean }>("/api/config")
      .then((c) => setOn(Boolean(c.testMode)))
      .catch(() => {});
  }, []);
  if (!on || b.me.role === "guest" || b.me.role === "photographer") return null;

  const w = b.wedding;
  const current = w.status === "draft" ? null : w.pack_id;
  async function setPack(pack: string | null) {
    setBusy(pack ?? "none");
    try {
      await api(`/api/w/${w.id}/test-pack`, { body: { pack } });
      await b.refresh();
      toast(pack ? `Now on ${PACKS.find((p) => p.id === pack)?.name}` : "Back to unpaid");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const base = `/w/${w.id}`;
  const links: [string, string][] = [
    ["Guest view", base],
    ["Join page (as a new guest)", "#join"],
    ["Itinerary", `${base}/itinerary`],
    ["Gallery", `${base}/gallery`],
    ["Shagun (guest)", `${base}/shagun`],
    ["Chat", `${base}/chat`],
    ["Cockpit home", `${base}/admin`],
    ["Plan & menus", `${base}/admin/plan`],
    ["Read my invite", `${base}/admin/invite`],
    ["Your wedding's touch", `${base}/admin/touch`],
    ["Our story", `${base}/admin/story`],
    ["Blessings inbox", `${base}/admin/blessings`],
    ["Guests & rooms", `${base}/admin/guests`],
    ["Photos", `${base}/admin/photos`],
    ["Shagun settings", `${base}/admin/shagun`],
    ["Sections", `${base}/admin/sections`],
    ["Share & QR", `${base}/admin/share`],
    ["Co-owners", `${base}/admin/team`],
    ["Pack & payments", `${base}/admin/billing`],
    ["Activity", `${base}/admin/activity`],
    ["Founder console", "/founder"],
  ];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-[92px] right-3 z-40 rounded-full bg-ink px-3 py-2 font-royal text-[10px] tracking-[0.2em] text-gold-light shadow-xl ring-1 ring-gold-light/50"
        aria-label="Open test panel"
      >
        TEST
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Test panel">
        <p className="-mt-2 mb-4 text-sm text-ink-soft">Test mode: switch packs freely, no payment. Disappears when real payments are switched on.</p>
        <p className="kicker mb-2">Pack</p>
        <div className="grid grid-cols-2 gap-2">
          <button className={`btn btn-sm ${current === null ? "btn-primary" : "btn-ghost"}`} disabled={Boolean(busy)} onClick={() => void setPack(null)}>
            {busy === "none" ? "…" : "Unpaid"}
          </button>
          {PACKS.map((p) => (
            <button key={p.id} className={`btn btn-sm ${current === p.id ? "btn-primary" : "btn-ghost"}`} disabled={Boolean(busy)} onClick={() => void setPack(p.id)}>
              {busy === p.id ? "…" : p.name}
            </button>
          ))}
        </div>
        <p className="kicker mb-2 mt-5">Go to</p>
        <ul className="grid grid-cols-2 gap-2">
          {links.map(([label, href]) => (
            <li key={label}>
              {href === "#join" ? (
                <JoinLink weddingId={w.id} onGo={() => setOpen(false)} />
              ) : (
                <Link href={href} onClick={() => setOpen(false)} className="block rounded-xl bg-surface px-3 py-2.5 text-sm text-ink ring-1 ring-line-soft">
                  {label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

/** Opens the wedding's guest link in a private-style new tab (as a new guest would see it). */
function JoinLink({ weddingId, onGo }: { weddingId: string; onGo: () => void }) {
  const toast = useToast();
  return (
    <button
      className="block w-full rounded-xl bg-surface px-3 py-2.5 text-left text-sm text-ink ring-1 ring-line-soft"
      onClick={async () => {
        try {
          const r = await api<{ links: { role: string; function_id: string | null; token: string }[] }>(`/api/w/${weddingId}/links`);
          const l = r.links.find((x) => x.role === "guest" && !x.function_id);
          if (!l) return toast("No guest link yet", "error");
          onGo();
          window.open(`/j/${l.token}`, "_blank", "noopener");
          toast("Opened in a new tab. Use a private window to join as a new guest.");
        } catch (e) {
          toast(friendly(e), "error");
        }
      }}
    >
      Join page (as a new guest)
    </button>
  );
}
