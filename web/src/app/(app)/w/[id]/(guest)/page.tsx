"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useBundle, getSalutation } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { nowOrNext } from "@/lib/client/timing";
import { dayLabel, timeLabel, weddingDates } from "@/lib/client/format";
import { useInstall } from "@/lib/client/install";
import { InstallGuide } from "@/components/app/InstallGuide";
import { StoryHero } from "@/components/app/StoryHero";
import { BlessingCard } from "@/components/app/Blessings";
import { AdminInviteBanner } from "@/components/app/AdminInviteBanner";
import { Countdown } from "@/components/ui/kit";
import { ArchFrame, CornerFlourish, LotusDivider, MarigoldToran } from "@/components/motifs/Ornaments";
import { Mandala } from "@/components/motifs/Mandala";
import { Namaste } from "@/components/motifs/Namaste";
import { IconCalendar, IconChat, IconChevronRight, IconClock, IconGallery, IconGift, IconMenu, IconPin, IconPlus, IconShirt } from "@/components/motifs/Icons";

export default function GuestHome() {
  const b = useBundle();
  const w = b.wedding;
  const base = `/w/${w.id}`;
  const [now, setNow] = useState<Date | null>(null);
  const [install, setInstall] = useState(false);
  const { mode } = useInstall();
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const up = useMemo(() => (now ? nowOrNext(b.functions, now) : null), [b.functions, now]);
  const venue = up ? b.venues.find((v) => v.id === up.fn.venue_id) : null;
  const sal = getSalutation(w.id);
  const greet = [sal, b.me.display_name.split(" ")[0]].filter(Boolean).join(" ");
  const firstDay = w.starts_on ? new Date(w.starts_on + "T00:00:00+05:30") : null;
  const before = firstDay && now && now < firstDay && !up?.live;

  const tiles = [
    { href: `${base}/itinerary`, label: "Itinerary", sub: `${b.functions.length} function${b.functions.length === 1 ? "" : "s"}`, icon: IconCalendar, show: sectionLive(b, "itinerary") || b.functions.length > 0 },
    { href: `${base}/itinerary#menus`, label: "Menus", sub: "Every meal", icon: IconMenu, show: sectionLive(b, "menus") && b.menus.length > 0 },
    { href: `${base}/gallery`, label: "Gallery", sub: "Live photos", icon: IconGallery, show: sectionLive(b, "gallery") },
    { href: `${base}/shagun`, label: "Shagun", sub: "Bless the couple", icon: IconGift, show: sectionLive(b, "shagun") && Boolean(b.shagun) },
    { href: `${base}/chat`, label: "Chat", sub: "Announcements & groups", icon: IconChat, show: sectionLive(b, "chat") },
  ].filter((t) => t.show);
  const story = sectionLive(b, "couple_story") && b.couplePhotos.length > 0;

  return (
    <main className="page">
      <header className="relative px-5 pt-[max(env(safe-area-inset-top),10px)]">
        <MarigoldToran className="pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full" />
        <div className="relative pt-12 text-center">
          <Namaste className="rise mx-auto h-9 w-9 text-gold-deep" />
          <p className="rise font-hindi text-lg text-gold-deep">स्वागत है</p>
          <p className="rise font-display text-xl italic text-ink-soft" style={{ "--i": 1 } as React.CSSProperties}>{greet}</p>
        </div>
      </header>

      {story ? (
        <StoryHero photos={b.couplePhotos} one={w.couple_one ?? ""} two={w.couple_two ?? ""} dates={weddingDates(w.starts_on, w.ends_on)} city={w.city} />
      ) : (
      <section className="relative mx-auto mt-3 flex h-[400px] max-w-[330px] flex-col items-center justify-center px-8 text-center">
        <ArchFrame animate className="absolute inset-0 h-full w-full text-gold" />
        <Mandala className="absolute top-9 h-14 w-14 text-gold/60" />
        <p className="rise kicker mt-14" style={{ "--i": 2 } as React.CSSProperties}>The wedding of</p>
        <h1 className="rise mt-2 script text-[56px] text-primary" style={{ "--i": 3 } as React.CSSProperties}>
          {w.couple_one}
          <span className="block font-display text-2xl italic text-gold">and</span>
          {w.couple_two}
        </h1>
        <LotusDivider className="rise mt-3 h-5 w-44 text-gold" />
        <p className="rise mt-2 font-display text-lg text-ink" style={{ "--i": 5 } as React.CSSProperties}>{weddingDates(w.starts_on, w.ends_on)}</p>
        {w.city && <p className="rise text-sm text-ink-soft" style={{ "--i": 6 } as React.CSSProperties}>{w.city}</p>}
      </section>
      )}

      {(w.tagline || w.hashtag) && (
        <div className="rise mx-6 mt-4 text-center" style={{ "--i": 6 } as React.CSSProperties}>
          {w.tagline && <p className="font-display text-[21px] italic leading-snug text-primary">&ldquo;{w.tagline}&rdquo;</p>}
          {w.hashtag && <p className="mt-1 font-royal text-sm tracking-[0.12em] text-gold-deep">{w.hashtag}</p>}
        </div>
      )}

      {w.family_line && <p className="rise mx-6 -mt-1 text-center font-display text-lg italic text-ink-soft" style={{ "--i": 6 } as React.CSSProperties}>with love from the {w.family_line}</p>}

      <div className="mt-6 space-y-4 px-4">
        <AdminInviteBanner />
        {sectionLive(b, "stays") && b.me.stay_room && (
          <div className="rise card-royal flex items-center gap-4 p-4" style={{ "--i": 7 } as React.CSSProperties}>
            <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-primary text-center text-gold-light">
              <span><span className="block font-royal text-[8px] tracking-[0.2em]">ROOM</span><span className="block font-display text-lg font-semibold leading-none">{b.me.stay_room}</span></span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="kicker block">Your stay, {b.me.display_name.split(" ")[0]}</span>
              <span className="block truncate font-display text-xl font-semibold text-primary">Room {b.me.stay_room}</span>
              {b.me.stay_note && <span className="block text-sm text-ink-soft">{b.me.stay_note}</span>}
            </span>
          </div>
        )}
        {before && firstDay && (
          <div className="rise card-royal px-4 py-5 text-center" style={{ "--i": 7 } as React.CSSProperties}>
            <p className="kicker mb-3">Counting down</p>
            <Countdown to={firstDay} />
          </div>
        )}

        {up && (
          <Link href={`${base}/f/${up.fn.id}`} className="rise card-dark block p-5" style={{ "--i": 8 } as React.CSSProperties}>
            <Mandala className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 text-gold-light/10" />
            <p className="flex items-center gap-2 font-royal text-[10px] tracking-[0.3em] text-gold-light">
              {up.live && <span className="h-2 w-2 animate-pulse rounded-full bg-gold-light" />}
              {up.live ? "HAPPENING NOW" : "NEXT UP"}
            </p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-[34px] font-semibold leading-tight text-primary-ink">{up.fn.name}</h2>
                {up.fn.starts_at && (
                  <p className="mt-1 flex items-center gap-1.5 text-[15px] text-primary-ink/80">
                    <IconClock className="h-4 w-4 text-gold-light" /> {up.live ? `Until ${up.fn.ends_at ? timeLabel(up.fn.ends_at) : "late"}` : `${dayLabel(up.fn.starts_at)} · ${timeLabel(up.fn.starts_at)}`}
                  </p>
                )}
                {venue && <p className="mt-1 flex items-center gap-1.5 truncate text-[15px] text-primary-ink/80"><IconPin className="h-4 w-4 flex-none text-gold-light" /> {venue.name}</p>}
                {up.fn.dress_code && <p className="mt-1 flex items-center gap-1.5 text-[15px] text-primary-ink/80"><IconShirt className="h-4 w-4 text-gold-light" /> {up.fn.dress_code}</p>}
              </div>
              <IconChevronRight className="h-6 w-6 flex-none text-gold-light" />
            </div>
          </Link>
        )}

        {w.welcome_note && (
          <div className="rise card-royal relative px-6 py-6 text-center" style={{ "--i": 9 } as React.CSSProperties}>
            <CornerFlourish className="absolute left-2 top-2 h-8 w-8 text-gold/50" />
            <CornerFlourish className="absolute right-2 top-2 h-8 w-8 rotate-90 text-gold/50" />
            <p className="kicker">A note from the family</p>
            <p className="mt-3 whitespace-pre-line font-display text-[20px] italic leading-relaxed text-ink">{w.welcome_note}</p>
          </div>
        )}

        {sectionLive(b, "blessings") && <BlessingCard />}

        {tiles.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((t, i) => (
              <Link key={t.href} href={t.href} className="rise card flex flex-col items-start gap-3 p-4 active:scale-[0.98]" style={{ "--i": 10 + i } as React.CSSProperties}>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-pale/70 text-primary ring-1 ring-line-soft"><t.icon className="h-6 w-6" /></span>
                <span>
                  <span className="block font-display text-xl font-semibold text-primary">{t.label}</span>
                  <span className="text-sm text-ink-soft">{t.sub}</span>
                </span>
              </Link>
            ))}
          </div>
        )}

        {mode !== "installed" && (
          <button onClick={() => setInstall(true)} className="rise card flex w-full items-center gap-3 p-4 text-left" style={{ "--i": 14 } as React.CSSProperties}>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-gold-light"><IconPlus className="h-5 w-5" /></span>
            <span className="flex-1">
              <span className="block font-display text-lg font-semibold text-ink">Add to your home screen</span>
              <span className="text-sm text-ink-soft">Open the wedding in one tap, even with no signal.</span>
            </span>
            <IconChevronRight className="h-5 w-5 text-gold" />
          </button>
        )}

        {!b.functions.length && (
          <p className="px-4 text-center text-ink-soft">The family is adding the itinerary. Check back soon.</p>
        )}
      </div>
      <InstallGuide open={install} onClose={() => setInstall(false)} couple={`${w.couple_one} & ${w.couple_two}`} />
    </main>
  );
}
