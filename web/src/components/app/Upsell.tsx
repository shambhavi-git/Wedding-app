"use client";

import Link from "next/link";
import { useBundle } from "@/lib/client/wedding";
import { can } from "@/lib/client/types";
import { EXTRA_PHOTOS_BLOCK, EXTRA_PHOTOS_PRICE_PAISE, packById, rupees } from "@/lib/packs";
import { IconSparkle } from "@/components/motifs/Icons";

/**
 * Shown to admins when the wedding is close to its pack's limits: the next
 * step up, priced as the difference. Only people who can pay see it.
 */
export function UpsellCard() {
  const b = useBundle();
  const w = b.wedding;
  if (!can(b.me, "billing") || w.status !== "active") return null;
  const pack = packById(w.pack_id);
  if (!pack || w.photo_cap === null) return null;
  const used = w.photos_used / Math.max(1, w.photo_cap);
  const fnFull = w.function_cap !== null && b.functions.length >= w.function_cap;
  if (used < 0.8 && !fnFull) return null;
  const base = `/w/${w.id}/admin/billing`;

  if (pack.id === "shagun") {
    const utsav = packById("utsav")!;
    return (
      <Card
        title={fnFull ? "Every function, every memory" : `${w.photos_used} of ${w.photo_cap} photos used`}
        body={`Upgrade to Utsav: ${utsav.photos! - pack.photos!} more photos, every function, shagun, couple story and download-all - just ${rupees(utsav.pricePaise - pack.pricePaise)} more.`}
        cta="Upgrade to Utsav"
        href={`${base}?pack=utsav`}
      />
    );
  }
  const shahi = packById("shahi")!;
  return (
    <Card
      title={`${w.photos_used} of ${w.photo_cap} photos used`}
      body={`Add ${EXTRA_PHOTOS_BLOCK} more photos for ${rupees(EXTRA_PHOTOS_PRICE_PAISE)} - or go Shahi for unlimited photos and chat, ${rupees(shahi.pricePaise - pack.pricePaise)} more.`}
      cta="See options"
      href={base}
    />
  );
}

function Card({ title, body, cta, href }: { title: string; body: string; cta: string; href: string }) {
  return (
    <div className="card-dark p-5">
      <p className="flex items-center gap-2 font-display text-xl font-semibold text-gold-light">
        <IconSparkle className="h-5 w-5" /> {title}
      </p>
      <p className="mt-1.5 text-[15px] text-primary-ink/85">{body}</p>
      <Link href={href} className="btn btn-gold btn-block mt-4">{cta}</Link>
    </div>
  );
}
