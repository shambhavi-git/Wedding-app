"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useBundle, getSalutation } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { nowOrNext } from "@/lib/client/timing";
import { dayLabel, timeLabel, weddingDates } from "@/lib/client/format";
import { useInstall } from "@/lib/client/install";
import { useT } from "@/lib/client/i18n";
import { LangToggle } from "@/components/app/LangToggle";
import { functionLook } from "@/lib/client/functionLook";
import { FunctionArt } from "@/components/app/FunctionArt";
import { InstallGuide } from "@/components/app/InstallGuide";
import { StoryHero } from "@/components/app/StoryHero";
import { BlessingCard } from "@/components/app/Blessings";
import { AdminInviteBanner } from "@/components/app/AdminInviteBanner";
import { Countdown } from "@/components/ui/kit";
import { IconGames } from "@/components/games/shared";
import { ArchFrame, CornerFlourish, LotusDivider, MarigoldToran } from "@/components/motifs/Ornaments";
import { Bouquet, FloralCorner, FloralSwag } from "@/components/motifs/Blossom";
import { Mandala } from "@/components/motifs/Mandala";
import { Namaste } from "@/components/motifs/Namaste";
import { IconCalendar, IconChat, IconChevronRight, IconClock, IconGallery, IconGift, IconHeart, IconMenu, IconPin, IconPlus, IconShirt } from "@/components/motifs/Icons";
import { firstName, fitScript, greetingName } from "@/lib/client/names";

export default function GuestHome() {
  const b = useBundle();
  const w = b.wedding;
  const base = `/w/${w.id}`;
  const [now, setNow] = useState<Date | null>(null);
  const [install, setInstall] = useState(false);
  const { mode } = useInstall();
  const { t } = useT();
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const up = useMemo(() => (now ? nowOrNext(b.functions, now) : null), [b.functions, now]);
  const venue = up ? b.venues.find((v) => v.id === up.fn.venue_id) : null;
  const upLook = up ? functionLook(up.fn.name) : null;
  const sal = getSalutation(w.id);
  const greet = greetingName(b.me.display_name, sal);
  const firstDay = w.starts_on ? new Date(w.starts_on + "T00:00:00+05:30") : null;
  const before = firstDay && now && now < firstDay && !up?.live;

  const tiles = [
    { href: `${base}/itinerary`, label: t("Itinerary"), sub: t(b.functions.length === 1 ? "{n} function" : "{n} functions", { n: b.functions.length }), icon: IconCalendar, show: sectionLive(b, "itinerary") || b.functions.length > 0 },
    { href: `${base}/itinerary#menus`, label: t("Menus"), sub: t("Every meal"), icon: IconMenu, show: sectionLive(b, "menus") && b.menus.length > 0 },
    { href: `${base}/gallery`, label: t("Gallery"), sub: t("Live photos"), icon: IconGallery, show: sectionLive(b, "gallery") },
    { href: `${base}/shagun`, label: t("Shagun"), sub: t("Bless the couple"), icon: IconGift, show: sectionLive(b, "shagun") && Boolean(b.shagun) },
    { href: `${base}/story`, label: t("Our story"), sub: t("How it all began"), icon: IconHeart, show: sectionLive(b, "couple_story") && ((b.storyChapters ?? 0) > 0 || b.couplePhotos.length > 0) },
    { href: `${base}/chat`, label: t("Chat"), sub: t("Announcements & groups"), icon: IconChat, show: sectionLive(b, "chat") },
    { href: `${base}/games`, label: t("Games"), sub: t("Couple quiz"), icon: IconGames, show: sectionLive(b, "games") },
  ].filter((t) => t.show);
  const story = sectionLive(b, "couple_story") && b.couplePhotos.length > 0;

  return (
    <main className="page">
      <header className="relative px-5 pt-[max(env(safe-area-inset-top),10px)]">
        <MarigoldToran className="royal-only pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full" />
        <FloralSwag className="blossom-only pointer-events-none absolute inset-x-0 -top-2 h-32 w-full" />
        <div className="absolute left-3 top-[max(env(safe-area-inset-top),12px)] z-20"><LangToggle /></div>
        <div className="relative pt-12 text-center">
          <Namaste className="rise mx-auto h-9 w-9 text-gold-deep" />
          <p className="rise font-hindi text-lg text-gold-deep">स्वागत है</p>
          <p className="rise font-display text-xl italic text-ink-soft" style={{ "--i": 1 } as React.CSSProperties}>{greet}</p>
        </div>
      </header>

      {story ? (
        <StoryHero photos={b.couplePhotos} one={w.couple_one ?? ""} two={w.couple_two ?? ""} dates={weddingDates(w.starts_on, w.ends_on)} city={w.city} storyHref={(b.storyChapters ?? 0) > 0 ? `${base}/story` : undefined} />
      ) : (
      <section className="relative mx-auto mt-3 flex h-[400px] max-w-[330px] flex-col items-center justify-center px-8 text-center">
        <ArchFrame animate className="absolute inset-0 h-full w-full text-gold" />
        <Mandala className="royal-only absolute top-9 h-14 w-14 text-gold/60" />
        <Bouquet className="blossom-only absolute top-6 h-16 w-28" />
        <FloralCorner className="blossom-only sway pointer-events-none absolute -bottom-4 -left-10 h-36 w-36" />
        <FloralCorner flip className="blossom-only sway-r pointer-events-none absolute -bottom-4 -right-10 h-36 w-36" />
        <p className="rise kicker mt-14" style={{ "--i": 2 } as React.CSSProperties}>{t("The wedding of")}</p>
        <h1 className="rise mt-2 script text-primary" style={{ "--i": 3, fontSize: Math.min(fitScript(w.couple_one ?? "", 56, 262), fitScript(w.couple_two ?? "", 56, 262)) } as React.CSSProperties}>
          {w.couple_one}
          <span className="block font-display text-2xl italic text-gold">{t("and")}</span>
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

      {w.family_line && <p className="rise mx-6 -mt-1 text-center font-display text-lg italic text-ink-soft" style={{ "--i": 6 } as React.CSSProperties}>{t("with love from the {family}", { family: w.family_line })}</p>}

      <div className="mt-6 space-y-4 px-4">
        <AdminInviteBanner />
        {sectionLive(b, "stays") && b.me.stay_room && (
          <div className="rise card-royal flex items-center gap-4 p-4" style={{ "--i": 7 } as React.CSSProperties}>
            <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-primary text-center text-gold-light">
              <span><span className="block font-royal text-[8px] tracking-[0.2em]">{t("ROOM")}</span><span className="block font-display text-lg font-semibold leading-none">{b.me.stay_room}</span></span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="kicker block">{t("Your stay, {name}", { name: firstName(b.me.display_name) })}</span>
              <span className="block truncate font-display text-xl font-semibold text-primary">{t("Room {room}", { room: b.me.stay_room })}</span>
              {b.me.stay_note && <span className="block text-sm text-ink-soft">{b.me.stay_note}</span>}
            </span>
          </div>
        )}
        {before && firstDay && (
          <div className="rise card-royal px-4 py-5 text-center" style={{ "--i": 7 } as React.CSSProperties}>
            <p className="kicker mb-3">{t("Counting down")}</p>
            <Countdown to={firstDay} />
          </div>
        )}

        {up && (
          <Link
            href={`${base}/f/${up.fn.id}`}
            className={`tap tap-soft rise block p-5 ${upLook ? "fn-banner rounded-[22px] shadow-xl" : "card-dark"}`}
            style={{ "--i": 8, ...(upLook ? { "--fn-from": upLook.from, "--fn-to": upLook.to } : {}) } as React.CSSProperties}
          >
            {upLook ? <FunctionArt look={upLook} /> : <Mandala className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 text-gold-light/10" />}
            <p className="flex items-center gap-2 font-royal text-[10px] tracking-[0.3em] text-gold-light">
              {up.live && <span className="h-2 w-2 animate-pulse rounded-full bg-gold-light" />}
              {up.live ? t("HAPPENING NOW") : t("NEXT UP")}
            </p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-[34px] font-semibold leading-tight text-primary-ink">{t(up.fn.name)}</h2>
                {up.fn.starts_at && (
                  <p className="mt-1 flex items-center gap-1.5 text-[15px] text-primary-ink/80">
                    <IconClock className="h-4 w-4 text-gold-light" /> {up.live ? t("Until {time}", { time: up.fn.ends_at ? timeLabel(up.fn.ends_at) : t("late") }) : `${dayLabel(up.fn.starts_at)} · ${timeLabel(up.fn.starts_at)}`}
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
            <p className="kicker">{t("A note from the family")}</p>
            <p className="mt-3 whitespace-pre-line font-display text-[20px] italic leading-relaxed text-ink">{w.welcome_note}</p>
          </div>
        )}

        {sectionLive(b, "blessings") && <BlessingCard />}

        {tiles.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((t, i) => (
              <Link key={t.href} href={t.href} className="tap rise card flex flex-col items-start gap-3 p-4" style={{ "--i": 10 + i } as React.CSSProperties}>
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
          <button onClick={() => setInstall(true)} className="tap tap-soft rise card flex w-full items-center gap-3 p-4 text-left" style={{ "--i": 14 } as React.CSSProperties}>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-gold-light"><IconPlus className="h-5 w-5" /></span>
            <span className="flex-1">
              <span className="block font-display text-lg font-semibold text-ink">{t("Add to your home screen")}</span>
              <span className="text-sm text-ink-soft">{t("Open the wedding in one tap, even with no signal.")}</span>
            </span>
            <IconChevronRight className="h-5 w-5 text-gold" />
          </button>
        )}

        {!b.functions.length && (
          <p className="px-4 text-center text-ink-soft">{t("The family is adding the itinerary. Check back soon.")}</p>
        )}
      </div>
      <InstallGuide open={install} onClose={() => setInstall(false)} couple={`${w.couple_one} & ${w.couple_two}`} />
    </main>
  );
}
