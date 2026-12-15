"use client";

import Link from "next/link";
import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can, type Feature } from "@/lib/client/types";
import { packById } from "@/lib/packs";
import { BackHeader, Toggle, useToast } from "@/components/ui/kit";
import { IconCalendar, IconCard, IconDownload, IconGallery, IconGift, IconLock, IconMenu, IconPin, IconCamera, IconCheck, IconHeart, IconChat, IconBed, IconLetter } from "@/components/motifs/Icons";
import { IconGames } from "@/components/games/shared";

const ICONS: Record<string, (p: { className?: string }) => React.ReactElement> = {
  itinerary: IconCalendar, venues: IconPin, menus: IconMenu, gallery: IconGallery, shagun: IconGift,
  invite_ai: IconCard, download_all: IconDownload, photographer: IconCamera,
  couple_story: IconHeart, chat: IconChat, stays: IconBed, blessings: IconLetter, games: IconGames,
};

/**
 * Every feature, always listed. Sections the pack includes can be switched on
 * or off for guests; ones it doesn't are greyed out with the pack that unlocks them.
 */
export default function Sections() {
  const b = useBundle();
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);
  const editable = can(b.me, "sections");
  const sections = b.features.filter((f) => f.kind === "section");
  const tools = b.features.filter((f) => f.kind === "tool");

  async function toggle(f: Feature, on: boolean) {
    setPending(f.feature_id);
    try {
      await api(`/api/w/${b.wedding.id}/features`, { body: { featureId: f.feature_id, enabled: on } });
      await b.refresh();
      toast(`${f.name} ${on ? "shown to" : "hidden from"} guests`);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setPending(null);
    }
  }

  const Locked = ({ f }: { f: Feature }) => (
    <Link href={`/w/${b.wedding.id}/admin/billing?pack=${f.cheapest_pack}`} className="flex items-center gap-1 whitespace-nowrap rounded-full bg-gold-pale px-2.5 py-1 text-xs font-medium text-gold-deep ring-1 ring-line">
      <IconLock className="h-3.5 w-3.5" /> {packById(f.cheapest_pack)?.name}
    </Link>
  );

  return (
    <main className="page pb-10">
      <BackHeader kicker="Curate" title="App sections" back={`/w/${b.wedding.id}/admin/more`} />
      <div className="space-y-5 px-4">
        <p className="text-[15px] text-ink-soft">Guests only see the sections you switch on - nothing appears empty. {!editable && "The main owner can give you control of these."}</p>
        <ul className="card divide-y divide-line-soft overflow-hidden">
          {sections.map((f) => {
            const Icon = ICONS[f.feature_id] ?? IconCheck;
            return (
              <li key={f.feature_id} className={`flex items-center gap-3 px-4 py-4 ${f.included ? "" : "bg-surface-2/60"}`}>
                <span className={`grid h-11 w-11 flex-none place-items-center rounded-2xl ring-1 ring-line-soft ${f.included ? "bg-gold-pale/70 text-primary" : "bg-surface text-ink-faint"}`}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className={`font-display text-xl font-semibold ${f.included ? "text-ink" : "text-ink-faint"}`}>{f.name}</p>
                  <p className={`text-sm ${f.included ? "text-ink-soft" : "text-ink-faint"}`}>{f.description}</p>
                </div>
                {f.included ? (
                  <Toggle checked={f.enabled} disabled={!editable || pending === f.feature_id} label={`Show ${f.name} to guests`} onChange={(v) => void toggle(f, v)} />
                ) : (
                  <Locked f={f} />
                )}
              </li>
            );
          })}
        </ul>
        <div>
          <h2 className="kicker mb-2">Tools for you</h2>
          <ul className="card divide-y divide-line-soft overflow-hidden">
            {tools.map((f) => {
              const Icon = ICONS[f.feature_id] ?? IconCheck;
              return (
                <li key={f.feature_id} className={`flex items-center gap-3 px-4 py-4 ${f.included ? "" : "bg-surface-2/60"}`}>
                  <span className={`grid h-11 w-11 flex-none place-items-center rounded-2xl ring-1 ring-line-soft ${f.included ? "bg-gold-pale/70 text-primary" : "bg-surface text-ink-faint"}`}><Icon className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className={`font-display text-xl font-semibold ${f.included ? "text-ink" : "text-ink-faint"}`}>{f.name}</p>
                    <p className={`text-sm ${f.included ? "text-ink-soft" : "text-ink-faint"}`}>{f.description}</p>
                  </div>
                  {f.included ? <span className="flex items-center gap-1 text-sm text-success"><IconCheck className="h-4 w-4" /> Included</span> : <Locked f={f} />}
                </li>
              );
            })}
          </ul>
        </div>
        {b.wedding.status === "draft" && (
          <p className="rounded-2xl bg-gold-pale/60 px-4 py-3 text-sm ring-1 ring-line">You&apos;re setting up before going live - every feature unlocks with the pack you choose.</p>
        )}
      </div>
    </main>
  );
}
