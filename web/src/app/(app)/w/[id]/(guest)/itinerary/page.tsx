"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { dayKey, dayLabel, timeLabel } from "@/lib/client/format";
import { nowOrNext } from "@/lib/client/timing";
import { useT } from "@/lib/client/i18n";
import { functionLook } from "@/lib/client/functionLook";
import { FunctionArt } from "@/components/app/FunctionArt";
import { MenuCard } from "@/components/app/MenuCard";
import { Empty, SectionTitle } from "@/components/ui/kit";
import { IconCalendar, IconChevronRight, IconClock, IconPin, IconShirt } from "@/components/motifs/Icons";

export default function Itinerary() {
  const b = useBundle();
  const [now, setNow] = useState<Date | null>(null);
  const { t } = useT();
  useEffect(() => setNow(new Date()), []);
  const liveId = useMemo(() => (now ? nowOrNext(b.functions, now) : null), [b.functions, now]);

  const days = useMemo(() => {
    const m = new Map<string, typeof b.functions>();
    for (const f of b.functions) {
      const k = f.starts_at ? dayKey(f.starts_at) : "tbd";
      m.set(k, [...(m.get(k) ?? []), f]);
    }
    return [...m.entries()];
  }, [b.functions]);

  const menusOn = sectionLive(b, "menus") && b.menus.length > 0;

  return (
    <main className="page px-4 pt-[max(env(safe-area-inset-top),16px)]">
      <SectionTitle kicker={`${b.wedding.couple_one} & ${b.wedding.couple_two}`} title={t("Itinerary")} className="mt-6" />
      {!b.functions.length ? (
        <div className="mt-8"><Empty icon={<IconCalendar className="h-8 w-8" />} title={t("Coming soon")} body={t("The family is putting the itinerary together. It will appear here.")} /></div>
      ) : (
        days.map(([k, fns], di) => (
          <section key={k} className="mt-8">
            <h2 className="mb-4 flex items-center gap-3">
              <span className="font-royal text-[11px] tracking-[0.28em] text-gold-deep">{k === "tbd" ? t("DATE TO BE ANNOUNCED") : t("DAY {n}", { n: di + 1 })}</span>
              <span className="hairline flex-1" />
            </h2>
            {k !== "tbd" && fns[0].starts_at && <p className="-mt-2 mb-3 font-display text-2xl text-ink">{dayLabel(fns[0].starts_at)}</p>}
            <ol className="relative ml-3 border-l border-gold/40 pl-6">
              {fns.map((f, i) => {
                const v = b.venues.find((x) => x.id === f.venue_id);
                const live = liveId?.live && liveId.fn.id === f.id;
                const look = functionLook(f.name);
                return (
                  <li key={f.id} className="rise relative mb-4" style={{ "--i": i } as React.CSSProperties}>
                    <span className={`absolute -left-[33px] top-6 h-4 w-4 rotate-45 border border-gold ${live ? "bg-gold" : "bg-surface"}`} />
                    <Link
                      href={`/w/${b.wedding.id}/f/${f.id}`}
                      className={`${look ? "fn-banner rounded-[22px] shadow-lg" : live ? "card-dark" : "card-royal"} relative flex items-center gap-3 p-5 active:scale-[0.99] ${look && live ? "ring-2 ring-gold-light" : ""}`}
                      style={look ? ({ "--fn-from": look.from, "--fn-to": look.to } as React.CSSProperties) : undefined}
                    >
                      {look && <FunctionArt look={look} className="opacity-70" />}
                      <div className="min-w-0 flex-1">
                        <p className={`relative flex items-center gap-2 font-royal text-[10px] tracking-[0.25em] ${look ? "opacity-90" : live ? "text-gold-light" : "text-gold-deep"}`}>
                          {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold-light" />}
                          {live ? t("HAPPENING NOW") : f.starts_at ? timeLabel(f.starts_at).toUpperCase() + (f.ends_at ? ` – ${timeLabel(f.ends_at).toUpperCase()}` : "") : t("TIME TO BE ANNOUNCED")}
                        </p>
                        <h3 className={`relative mt-1 font-display text-[27px] font-semibold leading-tight ${look ? "" : live ? "text-primary-ink" : "text-primary"}`}>{t(f.name)}</h3>
                        {v && <p className={`relative mt-1 flex items-center gap-1.5 truncate text-[15px] ${look ? "opacity-90" : live ? "text-primary-ink/80" : "text-ink"}`}><IconPin className="h-4 w-4 flex-none text-gold" /> {v.name}</p>}
                        {f.dress_code && <p className={`relative mt-0.5 flex items-center gap-1.5 text-sm ${look ? "opacity-85" : live ? "text-primary-ink/70" : "text-ink-soft"}`}><IconShirt className="h-4 w-4 flex-none text-gold" /> {f.dress_code}</p>}
                        {live && f.ends_at && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-primary-ink/70"><IconClock className="h-4 w-4 text-gold-light" /> {t("Until {time}", { time: timeLabel(f.ends_at) })}</p>}
                      </div>
                      <IconChevronRight className={`relative h-5 w-5 flex-none ${look ? "opacity-90" : live ? "text-gold-light" : "text-gold"}`} />
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}

      {menusOn && (
        <section id="menus" className="mt-12 scroll-mt-6">
          <SectionTitle kicker={t("Prepared with love")} title={t("Menus")} />
          <div className="mt-6 space-y-5">
            {b.functions.flatMap((f) => b.menus.filter((m) => m.function_id === f.id).map((m) => <MenuCard key={m.id} menu={m} fnName={t(f.name)} />))}
          </div>
        </section>
      )}
    </main>
  );
}
