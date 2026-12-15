"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArchFrame, LotusDivider } from "@/components/motifs/Ornaments";
import { useT } from "@/lib/client/i18n";
import { FloralCorner } from "@/components/motifs/Blossom";
import { IconChevronLeft, IconChevronRight, IconHeart, IconX } from "@/components/motifs/Icons";
import { fitScript } from "@/lib/client/names";

type Photo = { id: string; url: string };

/**
 * "Our story": the couple's photos inside the palace arch, each slowly pushing
 * in and drifting (Ken Burns) and dissolving into the next. Tap to open them
 * full screen. With storyHref (the couple wrote chapters), a "Read our story"
 * link leads to the full story screen.
 */
export function StoryHero({ photos, one, two, dates, city, storyHref }: { photos: Photo[]; one: string; two: string; dates: string | null; city: string | null; storyHref?: string }) {
  const { t } = useT();
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (photos.length < 2 || open) return;
    const t = setInterval(() => setI((n) => (n + 1) % photos.length), 5500);
    return () => clearInterval(t);
  }, [photos.length, open]);

  return (
    <>
      <section className="relative mx-auto mt-3 h-[440px] max-w-[330px]">
        <button
          onClick={() => setOpen(true)}
          aria-label="Open our story"
          className="tap tap-soft absolute inset-x-[7%] bottom-[3%] top-[6%] overflow-hidden rounded-t-[999px] bg-bg-deep"
        >
          {photos.map((p, n) => (
            <div key={p.id} className="absolute inset-0 transition-opacity duration-[1800ms] ease-in-out" style={{ opacity: n === i ? 1 : 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={n === i ? `on-${i}` : p.id}
                src={p.url}
                alt=""
                className={`h-full w-full object-cover ${n === i ? (i % 2 ? "ken-b" : "ken-a") : ""}`}
                draggable={false}
              />
            </div>
          ))}
          <div className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-bg-deeper via-bg-deeper/70 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 px-6 pb-7 text-center text-primary-ink">
            <p className="font-royal text-[10px] tracking-[0.36em] text-gold-light">{t("THE WEDDING OF")}</p>
            <h1 className="script foil mt-1 leading-[1.05]" style={{ fontSize: fitScript(`${one} & ${two}`, 46, 420) }}>
              {one} <span className="font-display text-2xl italic text-gold-light">&amp;</span> {two}
            </h1>
            <LotusDivider className="mx-auto mt-2 h-4 w-36 text-gold-light" />
            {dates && <p className="mt-1 font-display text-lg">{dates}</p>}
            {city && <p className="text-sm text-primary-ink/80">{city}</p>}
          </div>
        </button>
        <ArchFrame animate className="pointer-events-none absolute inset-0 h-full w-full text-gold" />
        <FloralCorner className="blossom-only sway pointer-events-none absolute -bottom-6 -left-12 h-40 w-40" />
        <FloralCorner flip className="blossom-only sway-r pointer-events-none absolute -bottom-6 -right-12 h-40 w-40" />
        {photos.length > 1 && (
          <div className="absolute inset-x-0 -bottom-3 flex justify-center gap-1.5">
            {photos.map((p, n) => (
              <span key={p.id} className={`h-1.5 rounded-full transition-all ${n === i ? "w-5 bg-gold" : "w-1.5 bg-gold/35"}`} />
            ))}
          </div>
        )}
      </section>
      {storyHref && (
        <div className="mt-6 flex justify-center">
          <Link href={storyHref} className="inline-flex items-center gap-2 rounded-full bg-surface px-5 py-2.5 font-display text-lg font-semibold text-primary shadow-sm ring-1 ring-line active:scale-95">
            <IconHeart className="h-4 w-4 text-gold" /> {t("Read our story")} <IconChevronRight className="h-4 w-4 text-gold" />
          </Link>
        </div>
      )}
      {open && <StoryViewer photos={photos} start={i} onClose={() => setOpen(false)} />}
    </>
  );
}

export function StoryViewer({ photos, start, onClose }: { photos: Photo[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [x0, setX0] = useState<number | null>(null);
  const go = (d: number) => setI((n) => (n + d + photos.length) % photos.length);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % photos.length), 6000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((n) => (n + 1) % photos.length);
      if (e.key === "ArrowLeft") setI((n) => (n - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [photos.length, onClose, i]);
  return (
    <div
      className="fade fixed inset-0 z-[70] bg-black"
      role="dialog"
      aria-label="Our story"
      onTouchStart={(e) => setX0(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        setX0(null);
      }}
    >
      {photos.map((p, n) => (
        <div key={p.id} className="absolute inset-0 overflow-hidden transition-opacity duration-1000" style={{ opacity: n === i ? 1 : 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={n === i ? `on-${i}` : p.id} src={p.url} alt="" className={`h-full w-full object-contain ${n === i ? "ken-a" : ""}`} />
        </div>
      ))}
      <div className="safe-top absolute inset-x-0 top-0 flex gap-1 px-3 pt-3">
        {photos.map((p, n) => (
          <span key={p.id} className={`h-0.5 flex-1 rounded-full ${n <= i ? "bg-gold-light" : "bg-white/25"}`} />
        ))}
      </div>
      <button onClick={onClose} aria-label="Close" className="safe-top absolute right-3 top-6 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur">
        <IconX className="h-5 w-5" />
      </button>
      {photos.length > 1 && (
        <>
          <button onClick={() => go(-1)} aria-label="Previous" className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white">
            <IconChevronLeft className="h-6 w-6" />
          </button>
          <button onClick={() => go(1)} aria-label="Next" className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white">
            <IconChevronRight className="h-6 w-6" />
          </button>
        </>
      )}
    </div>
  );
}
