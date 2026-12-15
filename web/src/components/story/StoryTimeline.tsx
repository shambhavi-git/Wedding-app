"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/client/i18n";
import { ArchFrame, LotusDivider } from "@/components/motifs/Ornaments";
import { FloralCorner } from "@/components/motifs/Blossom";
import { Mandala } from "@/components/motifs/Mandala";
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconPin } from "@/components/motifs/Icons";
import { Countdown } from "@/components/ui/kit";
import { StoryViewer } from "@/components/app/StoryHero";
import { ChapterGlyph } from "./ChapterIcon";
import { StoryVideo } from "./StoryVideo";
import type { Chapter, StoryPhoto } from "./types";

type Shown = { id: string; url: string };
const shown = (ps: StoryPhoto[]): Shown[] => ps.filter((p): p is StoryPhoto & { url: string } => Boolean(p.url)).map((p) => ({ id: p.id, url: p.url }));

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];

/**
 * Scroll-driven life for the story, kept cheap: one observer reveals pieces as
 * they arrive (opacity/transform only), and one animation frame per scroll
 * moves the gold thread and lets photos drift at their own pace. Works whether
 * the page or the laptop phone-frame scrolls. Reduced motion: everything shows
 * at once and nothing drifts.
 */
function useStoryMotion(root: React.RefObject<HTMLElement | null>, deps: unknown) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const reveal = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]:not([data-in])"));
    const thread = el.querySelector<HTMLElement>("[data-thread]");
    if (still || typeof IntersectionObserver === "undefined") {
      reveal.forEach((r) => r.setAttribute("data-in", ""));
      thread?.style.setProperty("--p", "1");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting || e.boundingClientRect.top < 0) {
            e.target.setAttribute("data-in", "");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.08 },
    );
    reveal.forEach((r) => io.observe(r));

    const drift = Array.from(el.querySelectorAll<HTMLElement>("[data-drift]"));
    let frame = 0;
    const update = () => {
      frame = 0;
      const sc = document.querySelector<HTMLElement>(".app-scroll");
      const box = sc && sc.scrollHeight > sc.clientHeight + 4 ? sc.getBoundingClientRect() : { top: 0, height: window.innerHeight };
      const vh = box.height || window.innerHeight;
      if (thread) {
        const r = thread.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (box.top + vh * 0.72 - r.top) / Math.max(1, r.height)));
        thread.style.setProperty("--p", p.toFixed(3));
      }
      for (const d of drift) {
        const r = d.getBoundingClientRect();
        if (r.bottom < box.top - 80 || r.top > box.top + vh + 80) continue;
        const off = (r.top + r.height / 2 - (box.top + vh / 2)) / vh;
        d.style.setProperty("--drift", `${(-off * Number(d.dataset.drift || 14)).toFixed(1)}px`);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      io.disconnect();
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
    };
  }, [root, deps]);
}

function Polaroid({ photo, tilt, onOpen, className = "", ratio = "4 / 5", drift = 14 }: { photo: Shown; tilt: number; onOpen: () => void; className?: string; ratio?: string; drift?: number }) {
  const { t } = useT();
  return (
    <button
      onClick={onOpen}
      aria-label={t("Open photo")}
      data-drift={drift}
      className={`story-drift story-polaroid block ${className}`}
      style={{ "--tilt": `${tilt}deg` } as React.CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="" loading="lazy" draggable={false} className="block w-full rounded-[3px] bg-bg-deep object-cover" style={{ aspectRatio: ratio }} />
    </button>
  );
}

/** One photo, two overlapping, or a strip to swipe through. */
function ChapterPhotos({ photos, raw, onOpen, flip }: { photos: Shown[]; raw: StoryPhoto[]; onOpen: (i: number) => void; flip: boolean }) {
  const { t } = useT();
  if (photos.length === 1) {
    const p = raw.find((r) => r.id === photos[0].id);
    const r = p?.width && p?.height ? Math.min(4 / 3, Math.max(3 / 4, p.width / p.height)) : 4 / 5;
    return (
      <div data-reveal className="story-reveal mt-5 pr-2">
        <Polaroid photo={photos[0]} tilt={flip ? 1.8 : -1.8} ratio={String(r)} onOpen={() => onOpen(0)} className="w-full" />
      </div>
    );
  }
  if (photos.length === 2) {
    return (
      <div data-reveal className="story-reveal relative mt-5 pb-2">
        <Polaroid photo={photos[0]} tilt={-4} onOpen={() => onOpen(0)} drift={10} className="relative z-[1] w-[62%]" />
        <Polaroid photo={photos[1]} tilt={5} onOpen={() => onOpen(1)} drift={24} className="relative z-[2] -mt-[46%] ml-auto w-[58%]" />
      </div>
    );
  }
  return (
    <div data-reveal className="story-reveal mt-4">
      <div className="no-scrollbar -mr-4 flex snap-x snap-mandatory gap-4 overflow-x-auto py-4 pl-1 pr-8">
        {photos.map((p, i) => (
          <Polaroid key={p.id} photo={p} tilt={i % 2 ? 2.4 : -2.4} onOpen={() => onOpen(i)} drift={8 + (i % 3) * 6} className="w-[72%] flex-none snap-center" />
        ))}
      </div>
      <p className="flex items-center gap-1 font-royal text-[10px] tracking-[0.28em] text-gold-deep">
        {t("Swipe for more")} · {photos.length} <IconChevronRight className="h-3.5 w-3.5" />
      </p>
    </div>
  );
}

function ChapterView({ c, n, onPhotos }: { c: Chapter; n: number; onPhotos: (ps: Shown[], i: number) => void }) {
  const { t } = useT();
  const photos = shown(c.photos);
  return (
    <article className="relative pb-16 pl-[62px] pr-1" aria-label={c.title}>
      <div data-reveal className="story-node absolute left-[13px] top-0 grid h-11 w-11 place-items-center rounded-full bg-primary text-gold-light ring-4 ring-bg">
        <ChapterGlyph icon={c.icon} className="h-5 w-5" />
      </div>
      <div data-reveal className="story-reveal">
        <p className="kicker">
          {t("Chapter {n}", { n: ROMAN[n] ?? String(n + 1) })}
          {c.when_label && <span className="text-gold"> · {c.when_label}</span>}
        </p>
        <h2 className="title mt-1 text-[32px]">{c.title}</h2>
        {c.place && (
          <p className="mt-1 flex items-center gap-1.5 text-[15px] text-ink-soft">
            <IconPin className="h-4 w-4 flex-none text-gold" /> {c.place}
          </p>
        )}
      </div>
      {c.body && <p data-reveal className="story-reveal story-dropcap mt-4 whitespace-pre-line font-display text-[20px] leading-relaxed text-ink">{c.body}</p>}
      {c.video ? (
        <div data-reveal className="story-reveal mt-5">
          <StoryVideo video={c.video} title={c.title} />
        </div>
      ) : (
        photos.length > 0 && <ChapterPhotos photos={photos} raw={c.photos} flip={n % 2 === 1} onOpen={(i) => onPhotos(photos, i)} />
      )}
    </article>
  );
}

export type StoryTimelineProps = {
  chapters: Chapter[];
  couple: StoryPhoto[];
  one: string;
  two: string;
  dates: string | null;
  city: string | null;
  startsOn: string | null;
  base: string;
  loading: boolean;
};

/**
 * The guest "Our story" screen: a cover inside the palace arch, the chapters
 * on a gold thread that draws itself as you scroll, the couple's favourite
 * moments, and a finale that leads to the celebrations.
 */
export function StoryTimeline({ chapters, couple, one, two, dates, city, startsOn, base, loading }: StoryTimelineProps) {
  const { t } = useT();
  const root = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<{ photos: Shown[]; start: number } | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  useStoryMotion(root, `${chapters.length}:${couple.length}:${loading}`);

  const moments = shown(couple);
  const coverPhoto = moments[0] ?? chapters.map((c) => shown(c.photos)[0]).find(Boolean) ?? null;
  const firstDay = startsOn ? new Date(startsOn + "T00:00:00+05:30") : null;
  const empty = !loading && !chapters.length && !moments.length;

  return (
    <div ref={root}>
      <header className="jaali relative overflow-hidden rounded-b-[36px] px-6 pb-10 pt-[max(env(safe-area-inset-top),14px)] text-center">
        <FloralCorner className="blossom-only sway pointer-events-none absolute -bottom-8 -left-12 h-44 w-44" />
        <FloralCorner flip className="blossom-only sway-r pointer-events-none absolute -bottom-8 -right-12 h-44 w-44" />
        <Mandala className="royal-only pointer-events-none absolute -left-24 -top-24 h-64 w-64 text-gold-light/10 slow-spin" />
        <div className="relative flex items-center pt-1">
          <Link href={base} aria-label={t("Back")} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-gold-light ring-1 ring-gold-light/30 active:scale-95">
            <IconChevronLeft className="h-5 w-5" />
          </Link>
        </div>
        <div className="story-cover relative mx-auto -mt-2 h-[340px] w-[256px]">
          <div className="absolute inset-x-[7%] bottom-[3%] top-[6%] overflow-hidden rounded-t-[999px] bg-bg-deeper">
            {coverPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverPhoto.url} alt="" className="ken-a h-full w-full object-cover" draggable={false} />
            ) : (
              <Mandala className="absolute inset-0 m-auto h-40 w-40 text-gold-light/30 slow-spin" />
            )}
            <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-bg-deeper/80 to-transparent" />
          </div>
          <ArchFrame animate className="pointer-events-none absolute inset-0 h-full w-full text-gold-light" />
        </div>
        <p className="relative mt-3 font-royal text-[11px] uppercase tracking-[0.36em] text-gold-light">{t("Our story")}</p>
        <h1 className="script foil relative mt-1 text-[50px] leading-[1.05]">
          {one} <span className="font-display text-2xl italic text-gold-light">&amp;</span> {two}
        </h1>
        <LotusDivider className="relative mx-auto mt-2 h-4 w-40 text-gold-light" />
        {chapters.length > 0 && (
          <p className="relative mt-2 font-display text-lg italic text-primary-ink/85">
            {t(chapters.length === 1 ? "A love story in one chapter" : "A love story in {n} chapters", { n: chapters.length })}
          </p>
        )}
        {chapters.length > 0 && (
          <p className="story-cue relative mt-5 flex flex-col items-center font-royal text-[10px] tracking-[0.3em] text-gold-light/90">
            {t("Scroll to begin")}
            <IconChevronDown className="mt-1 h-5 w-5" />
          </p>
        )}
      </header>

      {loading && !chapters.length && (
        <div className="mx-auto mt-10 w-[80%] space-y-3" aria-label={t("Loading")}>
          <div className="skeleton h-5 w-1/3 rounded-full" />
          <div className="skeleton h-8 w-2/3 rounded-full" />
          <div className="skeleton h-24 w-full rounded-2xl" />
        </div>
      )}

      {empty && (
        <div className="card-royal mx-4 mt-8 px-6 py-10 text-center">
          <Mandala className="mx-auto h-16 w-16 text-gold/50 slow-spin" />
          <p className="mt-3 font-display text-2xl font-semibold text-primary">{t("The couple are still writing their story")}</p>
          <p className="mt-1 text-ink-soft">{t("Check back soon.")}</p>
        </div>
      )}

      {chapters.length > 0 && (
        <section className="relative mt-10 px-4">
          <div data-thread className="story-thread pointer-events-none absolute bottom-16 left-[37px] top-2 w-[2px]">
            <span className="story-thread-fill absolute inset-0" />
          </div>
          {chapters.map((c, n) => (
            <ChapterView key={c.id} c={c} n={n} onPhotos={(photos, start) => setViewer({ photos, start })} />
          ))}
        </section>
      )}

      {moments.length > 0 && (
        <section className="mt-4 px-5">
          <div data-reveal className="story-reveal text-center">
            <p className="kicker">{t("Moments")}</p>
            <h2 className="title mt-1 text-[32px]">{t("The two of us")}</h2>
            <LotusDivider className="mx-auto mt-2 h-5 w-40 text-gold" />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-x-4">
            {[0, 1].map((col) => (
              <div key={col} className={`space-y-5 ${col ? "pt-12" : ""}`}>
                {moments.map((p, i) => (i % 2 === col ? (
                  <div key={p.id} data-reveal className="story-reveal">
                    <Polaroid photo={p} tilt={(i % 4) - 1.5} drift={col ? 22 : 10} onOpen={() => setViewer({ photos: moments, start: i })} className="w-full" />
                  </div>
                ) : null))}
              </div>
            ))}
          </div>
        </section>
      )}

      {!empty && !loading && (
        <section data-reveal className="story-reveal card-dark relative mx-4 mt-12 overflow-hidden px-6 py-10 text-center">
          <Mandala className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 text-gold-light/10 slow-spin" />
          <p className="relative font-royal text-[10px] tracking-[0.36em] text-gold-light">{t("AND NOW")}</p>
          <h2 className="script foil relative mt-1 text-[46px] leading-[1.1]">{t("Forever begins")}</h2>
          <LotusDivider className="relative mx-auto mt-2 h-4 w-36 text-gold-light" />
          {dates && <p className="relative mt-2 font-display text-xl text-primary-ink">{dates}</p>}
          {city && <p className="relative text-sm text-primary-ink/80">{city}</p>}
          {firstDay && now && now < firstDay && (
            <div className="relative mt-5">
              <Countdown to={firstDay} light />
            </div>
          )}
          <Link href={`${base}/itinerary`} className="btn btn-gold btn-block relative mt-6">{t("See the celebrations")}</Link>
        </section>
      )}

      {viewer && <StoryViewer photos={viewer.photos} start={viewer.start} onClose={() => setViewer(null)} />}
    </div>
  );
}
