"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { dayLabel, timeLabel } from "@/lib/client/format";
import { useT } from "@/lib/client/i18n";
import { functionLook } from "@/lib/client/functionLook";
import { FunctionArt } from "@/components/app/FunctionArt";
import { IconChevronLeft } from "@/components/motifs/Icons";
import { MenuCard } from "@/components/app/MenuCard";
import { CameraSheet } from "@/components/app/CameraSheet";
import { PhotoStrip } from "@/components/app/Gallery";
import { BackHeader, Empty } from "@/components/ui/kit";
import { IconCamera, IconClock, IconMap, IconPin, IconShirt, IconCalendar } from "@/components/motifs/Icons";

export default function FunctionPage() {
  const { fid } = useParams<{ fid: string }>();
  const b = useBundle();
  const f = b.functions.find((x) => x.id === fid);
  const [camera, setCamera] = useState(false);
  const { t } = useT();
  if (!f)
    return (
      <main className="px-4">
        <BackHeader title={t("Not found")} back={`/w/${b.wedding.id}/itinerary`} />
        <Empty icon={<IconCalendar className="h-8 w-8" />} title={t("This function isn't available")} body={t("It may have been changed by the family.")} />
      </main>
    );
  const v = b.venues.find((x) => x.id === f.venue_id);
  const look = functionLook(f.name);
  const menus = sectionLive(b, "menus") ? b.menus.filter((m) => m.function_id === f.id) : [];
  const mapUrl = v?.map_url || (v ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([v.name, v.address, b.wedding.city].filter(Boolean).join(", "))}` : null);

  return (
    <main className="page pb-6">
      {look ? (
        <header className="fn-banner rise mb-4 rounded-b-[32px] px-4 pb-8 pt-[max(env(safe-area-inset-top),14px)]" style={{ "--fn-from": look.from, "--fn-to": look.to } as React.CSSProperties}>
          <FunctionArt look={look} />
          <Link href={`/w/${b.wedding.id}/itinerary`} aria-label={t("Itinerary")} className="tap relative grid h-11 w-11 place-items-center rounded-full bg-white/20 backdrop-blur-sm">
            <IconChevronLeft className="h-6 w-6" />
          </Link>
          <div className="relative mt-6 text-center">
            <p className="font-royal text-[11px] tracking-[0.3em] opacity-85">{f.starts_at ? dayLabel(f.starts_at).toUpperCase() : t("DATE TO BE ANNOUNCED")}</p>
            <h1 className="mt-1 font-display text-[52px] font-semibold leading-none drop-shadow-sm">{t(f.name)}</h1>
            {f.starts_at && <p className="mt-2 font-display text-xl italic opacity-90">{timeLabel(f.starts_at)}{f.ends_at ? ` – ${timeLabel(f.ends_at)}` : ` ${t("onwards")}`}</p>}
          </div>
        </header>
      ) : (
        <BackHeader kicker={f.starts_at ? dayLabel(f.starts_at) : t("Date to be announced")} title={t(f.name)} back={`/w/${b.wedding.id}/itinerary`} />
      )}
      <div className="space-y-4 px-4">
        {(f.dress_code || f.notes || (f.starts_at && !look)) && (
        <div className="card-royal space-y-3 p-5">
          {f.starts_at && !look && (
            <p className="flex items-center gap-3 text-[17px]">
              <IconClock className="h-5 w-5 text-gold" />
              {timeLabel(f.starts_at)}{f.ends_at ? ` – ${timeLabel(f.ends_at)}` : ` ${t("onwards")}`}
            </p>
          )}
          {f.dress_code && (
            <p className="flex items-center gap-3 text-[17px]"><IconShirt className="h-5 w-5 text-gold" /> {f.dress_code}</p>
          )}
          {f.notes && <p className="whitespace-pre-line border-t border-line-soft pt-3 text-ink-soft">{f.notes}</p>}
        </div>
        )}

        {v && (
          <div className="card overflow-hidden">
            <div className="jaali px-5 py-4">
              <p className="font-royal text-[10px] tracking-[0.3em] text-gold-light">{t("VENUE")}</p>
              <p className="mt-1 font-display text-2xl font-semibold text-primary-ink">{v.name}</p>
            </div>
            <div className="p-5">
              {v.address && <p className="flex items-start gap-3 text-ink"><IconPin className="mt-1 h-5 w-5 flex-none text-gold" /> {v.address}</p>}
              {v.notes && <p className="mt-2 text-sm text-ink-soft">{v.notes}</p>}
              {mapUrl && (
                <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-block mt-4">
                  <IconMap className="h-5 w-5" /> {t("Open in Maps")}
                </a>
              )}
            </div>
          </div>
        )}

        {menus.map((m) => <MenuCard key={m.id} menu={m} />)}

        {sectionLive(b, "gallery") && (
          <section className="pt-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-primary">{t("Photos")}</h2>
              <Link href={`/w/${b.wedding.id}/gallery?f=${f.id}`} className="text-sm text-primary underline">{t("See all")}</Link>
            </div>
            <PhotoStrip functionId={f.id} />
            <button className="btn btn-primary btn-block mt-4" onClick={() => setCamera(true)}>
              <IconCamera className="h-5 w-5" /> {t("Add photos to {name}", { name: t(f.name) })}
            </button>
          </section>
        )}
      </div>
      <CameraSheet open={camera} onClose={() => setCamera(false)} presetFunctionId={f.id} />
    </main>
  );
}
