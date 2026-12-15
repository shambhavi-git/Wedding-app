"use client";

import { useEffect, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { useToast, QR } from "@/components/ui/kit";
import { IconCopy, IconShare, IconWhatsApp } from "@/components/motifs/Icons";

export type JoinLink = { id: string; role: string; function_id: string | null; function_name: string | null; token: string; valid_from: string | null; valid_until: string | null; joined: number };

export function useOrigin() {
  const [o, setO] = useState("");
  useEffect(() => setO(window.location.origin), []);
  return o;
}

export function inviteMessage(couple: string, url: string, fn?: string | null) {
  return `Namaste!\n\nWith great joy, we invite you to ${fn ? `the ${fn} of` : "the wedding celebrations of"} ${couple}.\n\nOpen this link for the itinerary, menu cards, venue maps and the live photo gallery - just type your name to enter:\n${url}`;
}

/** "host/j/ab12cd…ef34ab": the long token is cut in the middle so the link fits the card. The full link is still what is copied and shared. */
export function shortLink(url: string) {
  const bare = url.replace(/^https?:\/\//, "");
  const m = bare.match(/^(.*\/j\/)([^/?#]+)$/);
  return m && m[2].length > 16 ? `${m[1]}${m[2].slice(0, 6)}…${m[2].slice(-6)}` : bare;
}

/** The wedding link with QR, copy, WhatsApp and the phone's share sheet. */
export function ShareCard({ link, compact = false }: { link: JoinLink; compact?: boolean }) {
  const b = useBundle();
  const toast = useToast();
  const origin = useOrigin();
  const url = origin ? `${origin}/j/${link.token}` : "";
  const couple = `${b.wedding.couple_one} & ${b.wedding.couple_two}`;
  const msg = inviteMessage(couple, url, link.function_name);
  return (
    <div className="card-dark p-5">
      <div className={`flex ${compact ? "items-center" : "flex-col items-center text-center"} gap-4`}>
        <div className="rounded-2xl bg-surface p-2 ring-2 ring-gold-light/50">{url && <QR value={url} size={compact ? 96 : 200} />}</div>
        <div className="w-full min-w-0 flex-1">
          <p className="font-royal text-[10px] tracking-[0.3em] text-gold-light">{link.function_name ? `${link.function_name.toUpperCase()} ONLY` : "YOUR WEDDING LINK"}</p>
          <p className="mt-1 w-full truncate font-display text-lg text-primary-ink" title={url} aria-label={url}>{shortLink(url)}</p>
          <p className="text-sm text-primary-ink/70">{link.joined} joined with this link</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <a className="btn btn-sm btn-gold" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"><IconWhatsApp className="h-4 w-4" /> WhatsApp</a>
        <button className="btn btn-sm btn-ghost-light" onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => {}); toast("Link copied"); }}><IconCopy className="h-4 w-4" /> Copy</button>
        <button className="btn btn-sm btn-ghost-light" onClick={async () => {
          if (navigator.share) await navigator.share({ title: couple, text: msg }).catch(() => {});
          else { await navigator.clipboard?.writeText(msg).catch(() => {}); toast("Invitation copied"); }
        }}><IconShare className="h-4 w-4" /> Share</button>
      </div>
    </div>
  );
}
