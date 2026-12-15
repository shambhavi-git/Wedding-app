"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can } from "@/lib/client/types";
import { packById } from "@/lib/packs";
import { dateOnly, plural, weddingDates } from "@/lib/client/format";
import { ShareCard, type JoinLink } from "@/components/app/ShareCard";
import { UpsellCard } from "@/components/app/Upsell";
import { Diya, Monogram, PetalBurst } from "@/components/ui/kit";
import { IconCalendar, IconCard, IconCheck, IconChevronRight, IconCrown, IconGallery, IconGift, IconHash, IconImage, IconLock, IconMenu, IconPin, IconUsers, IconEdit } from "@/components/motifs/Icons";

type Stats = { guests: number; guests_today: number; co_hosts: number; photos: number; photos_today: number; open_reports: number; shagun_notes: number; functions: number; menus: number; venues: number; perFunction: { id: string; name: string; photos: number }[] };

export default function CockpitHome() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}

function Home() {
  const b = useBundle();
  const w = b.wedding;
  const base = `/w/${w.id}/admin`;
  const params = useSearchParams();
  const [welcome, setWelcome] = useState(false);
  useEffect(() => setWelcome(params.get("welcome") === "1"), [params]);
  const stats = useLoad<Stats>(`/api/w/${w.id}/stats`);
  const links = useLoad<{ links: JoinLink[] }>(`/api/w/${w.id}/links`);
  const s = stats.data;
  const weddingLink = links.data?.links.find((l) => l.role === "guest" && !l.function_id);
  const pack = packById(w.pack_id);
  const shagunIncluded = b.features.find((f) => f.feature_id === "shagun")?.included;
  const storyIncluded = b.features.find((f) => f.feature_id === "couple_story")?.included;

  const steps = [
    { done: Boolean(w.welcome_note || w.family_line), title: "Your welcome", sub: "A note guests see on arrival", href: `${base}/details`, icon: IconEdit },
    { done: (s?.functions ?? b.functions.length) > 0, title: "Itinerary", sub: "Add functions, or let your invite fill them in", href: `${base}/plan`, icon: IconCalendar },
    { done: Boolean(w.hashtag || w.tagline || w.monogram_url), title: "Your wedding's touch", sub: "Hashtag, a line of your own, designed initials", href: `${base}/touch`, icon: IconHash, optional: true },
    ...(storyIncluded ? [{ done: b.couplePhotos.length > 0, title: "Our story", sub: "Photos of the two of you, animated for guests", href: `${base}/story`, icon: IconImage }] : []),
    { done: (s?.venues ?? b.venues.length) > 0, title: "Venues", sub: "With map links for every guest", href: `${base}/plan#venues`, icon: IconPin },
    { done: (s?.menus ?? b.menus.length) > 0, title: "Menu cards", sub: "One for every meal", href: `${base}/plan`, icon: IconMenu },
    ...(shagunIncluded ? [{ done: Boolean(b.shagun) && b.goals.length > 0, title: "Shagun wishlist", sub: "Your UPI ID and dreams", href: `${base}/shagun`, icon: IconGift }] : []),
    { done: (s?.co_hosts ?? 0) > 0, title: "Co-owners", sub: "Family who'll help you curate", href: `${base}/team`, icon: IconCrown, optional: true },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  // The single next thing to do: the first unfinished step that isn't optional.
  const next = steps.find((x) => !x.done && !("optional" in x && x.optional));

  return (
    <main className="page space-y-4 px-4 pt-4">
      {welcome && (
        <div className="card-dark relative overflow-hidden p-6 text-center">
          <PetalBurst count={20} />
          <Monogram a={w.couple_one} b={w.couple_two} src={w.monogram_url} className="mx-auto h-20 w-20" light />
          <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Welcome to your cockpit</p>
          <p className="mt-1 text-sm text-primary-ink/75">Everything guests see is curated from here. Start with the itinerary - or upload your invite and we&apos;ll read it for you.</p>
          <button className="btn btn-sm btn-ghost-light mt-4" onClick={() => setWelcome(false)}>Let&apos;s begin</button>
        </div>
      )}

      <div className="card-royal flex items-center gap-4 p-5">
        <Monogram a={w.couple_one} b={w.couple_two} src={w.monogram_url} className="h-16 w-16 flex-none" />
        <div className="min-w-0">
          <p className="font-display text-2xl font-semibold text-primary">{w.couple_one} &amp; {w.couple_two}</p>
          <p className="text-sm text-ink-soft">{[weddingDates(w.starts_on, w.ends_on), w.city].filter(Boolean).join(" · ") || "Add your dates"}</p>
        </div>
      </div>

      {w.status === "draft" && (
        <div className="card-dark p-5">
          <div className="flex items-start gap-3">
            <IconLock className="mt-1 h-6 w-6 flex-none text-gold-light" />
            <div>
              <p className="font-display text-2xl font-semibold text-primary-ink">Browse only until you pay</p>
              <p className="mt-1 text-[15px] text-primary-ink/80">Look around every part of the cockpit. Setting up, adding guests and photos unlock the moment you choose a pack.</p>
            </div>
          </div>
          {can(b.me, "billing") ? (
            <Link href={`${base}/billing`} className="btn btn-gold btn-block mt-4">Choose a pack and go live</Link>
          ) : (
            <p className="mt-3 text-sm text-gold-light">Ask the main owner to choose a pack.</p>
          )}
        </div>
      )}

      {can(b.me, "setup") && (s?.functions ?? b.functions.length) === 0 && (
        <section className="card-royal p-5">
          <p className="kicker">First things first</p>
          <h2 className="font-display text-2xl font-semibold text-primary">How would you like to set up?</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Link href={`${base}/invite`} className="card flex flex-col items-center gap-2 p-4 text-center active:scale-[0.98]">
              <IconCard className="h-9 w-9 text-primary" />
              <span className="font-display text-lg font-semibold leading-tight text-ink">Upload the invitation</span>
              <span className="text-xs text-ink-soft">Card, photo, PDF or video - we fill in the rest</span>
            </Link>
            <Link href={`${base}/plan`} className="card flex flex-col items-center gap-2 p-4 text-center active:scale-[0.98]">
              <IconEdit className="h-9 w-9 text-primary" />
              <span className="font-display text-lg font-semibold leading-tight text-ink">Fill it in myself</span>
              <span className="text-xs text-ink-soft">Add functions, venues and menus by hand</span>
            </Link>
          </div>
          <Link href={`${base}/touch`} className="mt-3 flex items-center justify-center gap-2 text-sm text-primary underline">
            <IconHash className="h-4 w-4" /> Add your hashtag, a line of your own or designed initials
          </Link>
        </section>
      )}

      {w.status === "active" && weddingLink && <ShareCard link={weddingLink} compact />}

      <UpsellCard />

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="font-display text-2xl font-semibold text-primary">Getting ready</h2>
          <span className="font-royal text-xs tracking-widest text-gold-deep">{doneCount}/{steps.length}</span>
        </div>
        <div className="mx-5 mt-3 h-1.5 overflow-hidden rounded-full bg-gold-pale">
          <div className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light transition-all duration-700" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
        <ul className="mt-2 divide-y divide-line-soft">
          {steps.map((st) => (
            <li key={st.title}>
              <Link href={st.href} className={`flex items-center gap-3 px-5 py-3.5 active:bg-gold-pale/30 ${st === next ? "bg-gold-pale/40" : ""}`}>
                <span className={`grid h-9 w-9 flex-none place-items-center rounded-full ${st.done ? "bg-success text-white" : st === next ? "bg-primary text-gold-light" : "bg-gold-pale/70 text-primary ring-1 ring-line-soft"}`}>
                  {st.done ? <IconCheck className="h-4 w-4" /> : <st.icon className="h-4 w-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-medium text-ink">
                    {st.title}
                    {st === next && <span className="ml-1.5 rounded-full bg-primary px-2 py-0.5 align-middle text-[11px] font-semibold text-gold-light">Next</span>}
                    {"optional" in st && st.optional ? <span className="ml-1.5 text-xs text-ink-faint">optional</span> : null}
                  </span>
                  <span className="block truncate text-sm text-ink-soft">{st.sub}</span>
                </span>
                <IconChevronRight className="h-5 w-5 text-gold" />
              </Link>
            </li>
          ))}
        </ul>
        <Link href={`${base}/invite`} className="m-4 flex items-center gap-3 rounded-2xl bg-primary/5 p-4 ring-1 ring-primary/15">
          <IconCard className="h-7 w-7 text-primary" />
          <span className="flex-1">
            <span className="block font-display text-lg font-semibold text-primary">Read my invite</span>
            <span className="text-sm text-ink-soft">Card, photo, PDF or video - we&apos;ll fill in the itinerary</span>
          </span>
          <IconChevronRight className="h-5 w-5 text-gold" />
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Stat label="Guests joined" value={s ? `${s.guests}` : "–"} sub={s ? `${w.status === "active" ? (w.guest_cap === null ? "no limit" : `of ${w.guest_cap}`) : "after going live"}${s.guests_today ? ` · +${s.guests_today} today` : ""}` : ""} icon={IconUsers} href={`${base}/guests`} />
        <Stat label="Photos" value={s ? `${s.photos}` : "–"} sub={s?.photos_today ? `+${s.photos_today} today` : "shared by guests"} icon={IconGallery} href={`${base}/photos`} />
      </section>

      {s && s.open_reports > 0 && (
        <Link href={`${base}/photos?reports=1`} className="card flex items-center gap-3 border-l-4 border-danger p-4">
          <span className="flex-1"><span className="block font-semibold text-danger">{plural(s.open_reports, "photo")} reported</span><span className="text-sm text-ink-soft">Please review within 24 hours</span></span>
          <IconChevronRight className="h-5 w-5 text-gold" />
        </Link>
      )}

      {s && s.perFunction.length > 0 && (
        <section className="card p-5">
          <h2 className="font-display text-xl font-semibold text-primary">Photos by function</h2>
          <ul className="mt-3 space-y-2">
            {s.perFunction.map((f) => {
              const max = Math.max(1, ...s.perFunction.map((x) => x.photos));
              return (
                <li key={f.id}>
                  <div className="flex justify-between text-[15px]"><span>{f.name}</span><span className="text-ink-soft">{f.photos}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gold-pale/70"><div className="h-full rounded-full bg-primary" style={{ width: `${(f.photos / max) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex justify-center py-4"><Diya className="h-12 w-12" /></div>
      {pack && (
        <p className="pb-2 text-center text-xs text-ink-faint">
          {pack.name} pack · {w.guest_cap === null ? "unlimited guests" : `up to ${w.guest_cap} guests`}
          {w.purge_after ? ` · gallery open until ${dateOnly(w.purge_after)}` : ""}
        </p>
      )}
    </main>
  );
}

function Stat({ label, value, sub, icon: Icon, href }: { label: string; value: string; sub: string; icon: (p: { className?: string }) => React.ReactElement; href: string }) {
  return (
    <Link href={href} className="card p-4">
      <Icon className="h-5 w-5 text-gold" />
      <p className="mt-2 font-display text-4xl font-semibold text-primary">{value}</p>
      <p className="text-sm font-medium text-ink">{label}</p>
      <p className="text-xs text-ink-soft">{sub}</p>
    </Link>
  );
}
