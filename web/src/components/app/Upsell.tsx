"use client";

import Link from "next/link";
import { useBundle } from "@/lib/client/wedding";
import { can } from "@/lib/client/types";
import { EXTRA_GUESTS_BLOCK, EXTRA_GUESTS_PRICE_PAISE, EXTRA_PHOTOS_BLOCK, EXTRA_PHOTOS_PRICE_PAISE, packById, rupees } from "@/lib/packs";
import { IconCheck, IconSparkle } from "@/components/motifs/Icons";

/**
 * Shown to admins who can pay, when the wedding nears its pack's limits
 * (photos, guests, functions): the next step up, priced as the difference.
 */
export function UpsellCard() {
  const b = useBundle();
  const w = b.wedding;
  if (!can(b.me, "billing") || w.status !== "active") return null;
  const pack = packById(w.pack_id);
  if (!pack || pack.id === "shahi") return null;
  const photosNear = w.photo_cap !== null && w.photos_used / Math.max(1, w.photo_cap) >= 0.8;
  const guestsNear = w.guest_cap !== null && w.guests_joined / Math.max(1, w.guest_cap) >= 0.9;
  const fnFull = w.function_cap !== null && b.functions.length >= w.function_cap;
  if (!photosNear && !guestsNear && !fnFull) return null;
  const base = `/w/${w.id}/admin/billing`;

  const title = guestsNear
    ? `${w.guests_joined} of ${w.guest_cap} guests have joined`
    : photosNear
      ? `${w.photos_used} of ${w.photo_cap} photos used`
      : "Every function, every memory";

  if (pack.id === "shagun") {
    const utsav = packById("utsav")!;
    return (
      <Card
        title={title}
        lines={["Every function of the wedding", `${utsav.guests} guests and ${utsav.photos} photos`, "Our story, blessings and shagun", "Save every photo to phone or Drive"]}
        offer={`Upgrade to Utsav - just ${rupees(utsav.pricePaise - pack.pricePaise)} more`}
        cta="Upgrade to Utsav"
        href={`${base}?pack=utsav`}
        alt={guestsNear ? `or add ${EXTRA_GUESTS_BLOCK} guests for ${rupees(EXTRA_GUESTS_PRICE_PAISE)}` : photosNear ? `or add ${EXTRA_PHOTOS_BLOCK} photos for ${rupees(EXTRA_PHOTOS_PRICE_PAISE)}` : undefined}
      />
    );
  }
  const shahi = packById("shahi")!;
  return (
    <Card
      title={title}
      lines={["Unlimited guests and unlimited photos", "Chat - Announcements and your own groups", "Your photographer uploads straight in", "10 co-owners, gallery open for 2 years"]}
      offer={`Everything, for just ${rupees(shahi.pricePaise - pack.pricePaise)} more`}
      cta="Go Shahi"
      href={`${base}?pack=shahi`}
      alt={guestsNear ? `or add ${EXTRA_GUESTS_BLOCK} guests for ${rupees(EXTRA_GUESTS_PRICE_PAISE)}` : `or add ${EXTRA_PHOTOS_BLOCK} photos for ${rupees(EXTRA_PHOTOS_PRICE_PAISE)}`}
      altHref={base}
    />
  );
}

function Card({ title, lines, offer, cta, href, alt, altHref }: { title: string; lines: string[]; offer: string; cta: string; href: string; alt?: string; altHref?: string }) {
  return (
    <div className="card-dark p-5">
      <p className="flex items-center gap-2 font-display text-xl font-semibold text-gold-light">
        <IconSparkle className="h-5 w-5" /> {title}
      </p>
      <ul className="mt-3 space-y-1.5">
        {lines.map((l) => (
          <li key={l} className="flex items-start gap-2 text-[15px] text-primary-ink/90">
            <IconCheck className="mt-1 h-4 w-4 flex-none text-gold-light" /> {l}
          </li>
        ))}
      </ul>
      <p className="mt-3 font-display text-lg text-primary-ink">{offer}</p>
      <Link href={href} className="btn btn-gold btn-block mt-3">{cta}</Link>
      {alt && (
        <Link href={altHref ?? href} className="mt-3 block text-center text-sm text-gold-light underline">
          {alt}
        </Link>
      )}
    </div>
  );
}
