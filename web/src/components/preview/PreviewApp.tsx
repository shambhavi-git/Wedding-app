"use client";

import { useEffect, useState } from "react";
import { APP_NAME, THEMES, THEME_COLOR, THEME_LABELS, type ThemeId } from "@/lib/brand";
import { Mandala } from "@/components/motifs/Mandala";
import { ArchFrame, CornerFlourish, LotusDivider, MarigoldToran } from "@/components/motifs/Ornaments";
import { Petals } from "@/components/motifs/Petals";
import {
  IconCalendar,
  IconCamera,
  IconDownload,
  IconGallery,
  IconHome,
  IconMenu,
  IconPin,
} from "@/components/motifs/Icons";
import { SAMPLE } from "./sample-data";

type Tab = "home" | "itinerary" | "camera" | "menu" | "gallery";

/**
 * Design preview: shows the look and feel of both launch themes on sample
 * data. No backend. This is the screen the product owner signs off before
 * features are built on top of the same components.
 */
export function PreviewApp() {
  const [theme, setTheme] = useState<ThemeId>("rajputana");
  const [tab, setTab] = useState<Tab>("home");
  const [showIntro, setShowIntro] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  }, [theme]);

  // New screen starts at the top. Phones scroll the window; the laptop
  // phone-frame scrolls .app-scroll, so reset both.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector(".app-scroll")?.scrollTo(0, 0);
  }, [tab]);

  useEffect(() => {
    const t = setTimeout(() => setShowIntro(false), 3300);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const replayIntro = () => {
    setShowIntro(false);
    requestAnimationFrame(() => setShowIntro(true));
    setTimeout(() => setShowIntro(false), 3300);
  };

  return (
    <div className="relative flex min-h-dvh flex-col sm:min-h-full">
      {showIntro && <Intro />}

      <header className="relative px-5 pt-[max(env(safe-area-inset-top),14px)]">
        <MarigoldToran className="pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full" />
        <div className="relative flex items-center justify-between pt-10">
          <span className="font-royal text-xs tracking-[0.3em] text-gold">{APP_NAME.toUpperCase()}</span>
          <ThemeSwitch theme={theme} onChange={setTheme} />
        </div>
      </header>

      <main className="flex-1 px-5 pb-6">
        {tab === "home" && <Home onNav={setTab} onReplay={replayIntro} />}
        {tab === "itinerary" && <Itinerary />}
        {tab === "menu" && <MenuCard />}
        {tab === "gallery" && <Gallery onToast={setToast} />}
      </main>

      {toast && (
        <div
          role="status"
          className="rise-in fixed inset-x-6 bottom-28 z-40 rounded-2xl border border-gold/40 bg-primary px-4 py-3 text-center text-sm text-primary-ink shadow-xl"
        >
          {toast}
        </div>
      )}

      <BottomNav
        tab={tab}
        onChange={(t) => {
          if (t === "camera") setToast("The camera opens here in the real app.");
          else setTab(t);
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- Intro */

function Intro() {
  return (
    <div className="intro-overlay fixed inset-0 z-50 overflow-hidden bg-bg-deep" aria-hidden="true">
      {/* What is revealed behind the doors */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-primary-ink">
        <Mandala className="absolute h-[420px] w-[420px] text-gold-light opacity-25 slow-spin" />
        <p className="font-script text-6xl text-gold-light">
          {SAMPLE.partnerA[0]} <span className="text-4xl">&amp;</span> {SAMPLE.partnerB[0]}
        </p>
      </div>
      {/* Two palace doors */}
      <div className="door-left absolute inset-y-0 left-0 w-1/2 border-r border-gold/60 bg-primary">
        <DoorPanel />
      </div>
      <div className="door-right absolute inset-y-0 right-0 w-1/2 border-l border-gold/60 bg-primary">
        <DoorPanel />
      </div>
      <Petals />
    </div>
  );
}

function DoorPanel() {
  return (
    <div className="flex h-full items-center justify-center p-5">
      <ArchFrame className="h-[70%] w-full text-gold-light/80" />
      <Mandala className="absolute h-20 w-20 text-gold-light/70" />
    </div>
  );
}

/* --------------------------------------------------------- Theme switch */

function ThemeSwitch({ theme, onChange }: { theme: ThemeId; onChange: (t: ThemeId) => void }) {
  return (
    <div className="flex rounded-full border border-line bg-surface/80 p-0.5 text-[11px]" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t}
          role="radio"
          aria-checked={theme === t}
          onClick={() => onChange(t)}
          className={`rounded-full px-3 py-1.5 transition-colors duration-500 ${
            theme === t ? "bg-primary text-primary-ink" : "text-ink-soft"
          }`}
        >
          {THEME_LABELS[t].split(" ")[1]}
        </button>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- Home */

function Home({ onNav, onReplay }: { onNav: (t: Tab) => void; onReplay: () => void }) {
  const next = SAMPLE.functions[2];
  return (
    <div>
      <section className="relative mx-auto mt-4 flex h-[400px] max-w-[330px] flex-col items-center justify-center px-8 text-center">
        <ArchFrame animate className="absolute inset-0 h-full w-full text-gold" />
        <Mandala className="absolute top-10 h-16 w-16 text-gold/60" />
        <p className="rise-in mt-16 font-royal text-[11px] tracking-[0.35em] text-ink-soft" style={{ animationDelay: "0.2s" }}>
          THE WEDDING OF
        </p>
        <h1 className="rise-in mt-3 font-script text-[54px] leading-[1.05] text-primary" style={{ animationDelay: "0.5s" }}>
          {SAMPLE.partnerA}
          <span className="block font-display text-2xl italic text-gold">and</span>
          {SAMPLE.partnerB}
        </h1>
        <LotusDivider className="rise-in mt-4 h-5 w-44 text-gold" />
        <p className="rise-in mt-3 font-display text-lg text-ink" style={{ animationDelay: "0.8s" }}>
          {SAMPLE.dateLabel}
        </p>
        <p className="rise-in text-sm text-ink-soft" style={{ animationDelay: "0.9s" }}>
          {SAMPLE.place}
        </p>
      </section>

      <OrnateCard className="mt-6">
        <p className="font-royal text-[11px] tracking-[0.3em] text-gold">NEXT UP</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl font-semibold text-primary">{next.name}</h2>
            <p className="text-ink-soft">
              {next.day} &middot; {next.time}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-ink">
              <IconPin className="h-4 w-4 text-gold" /> {next.venue}
            </p>
          </div>
          <button
            onClick={() => onNav("itinerary")}
            className="shrink-0 rounded-full bg-primary px-4 py-2.5 text-sm text-primary-ink shadow-md active:scale-[0.97]"
          >
            Full plan
          </button>
        </div>
      </OrnateCard>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <QuickTile label="Itinerary" Icon={IconCalendar} onClick={() => onNav("itinerary")} />
        <QuickTile label="Menu" Icon={IconMenu} onClick={() => onNav("menu")} />
        <QuickTile label="Gallery" Icon={IconGallery} onClick={() => onNav("gallery")} />
        <QuickTile label="Replay welcome" Icon={IconHome} onClick={onReplay} />
      </div>
    </div>
  );
}

function QuickTile({ label, Icon, onClick }: { label: string; Icon: (p: { className?: string }) => React.ReactElement; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface/90 text-ink shadow-sm transition active:scale-[0.97]"
    >
      <Icon className="h-7 w-7 text-primary" />
      <span className="font-display text-lg">{label}</span>
    </button>
  );
}

/* ------------------------------------------------------------ Itinerary */

function Itinerary() {
  return (
    <div className="pt-2">
      <ScreenTitle kicker="Three days of celebration" title="Itinerary" />
      <ol className="relative mt-6 ml-3 border-l border-gold/50 pl-6">
        {SAMPLE.functions.map((f, i) => (
          <li key={f.id} className="rise-in relative mb-6" style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
            <span className="absolute -left-[33px] top-3 h-4 w-4 rotate-45 border border-gold bg-surface" />
            <OrnateCard>
              <p className="font-royal text-[11px] tracking-[0.25em] text-gold">
                {f.day.toUpperCase()} &middot; {f.time.toUpperCase()}
              </p>
              <h3 className="mt-1 font-display text-2xl font-semibold text-primary">{f.name}</h3>
              <p className="mt-1 flex items-center gap-1.5 text-[15px]">
                <IconPin className="h-4 w-4 text-gold" /> {f.venue}
              </p>
              <p className="mt-1 text-sm text-ink-soft">Dress code: {f.dress}</p>
            </OrnateCard>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------ Menu card */

function MenuCard() {
  const [fn, setFn] = useState(SAMPLE.functions[0].id);
  const meals = SAMPLE.menus[fn] ?? [];
  return (
    <div className="pt-2">
      <ScreenTitle kicker="Prepared with love" title="Menu" />
      <FunctionChips value={fn} onChange={setFn} />
      <div className="relative mt-5 rounded-[28px] border border-gold/60 bg-surface px-7 py-9 text-center shadow-md">
        <CornerFlourish className="absolute left-2 top-2 h-12 w-12 text-gold" />
        <CornerFlourish className="absolute right-2 top-2 h-12 w-12 -scale-x-100 text-gold" />
        <CornerFlourish className="absolute bottom-2 left-2 h-12 w-12 -scale-y-100 text-gold" />
        <CornerFlourish className="absolute bottom-2 right-2 h-12 w-12 -scale-100 text-gold" />
        {meals.map((m, i) => (
          <div key={m.meal} className={i > 0 ? "mt-8" : ""}>
            <h3 className="font-royal text-sm tracking-[0.35em] text-primary">{m.meal.toUpperCase()}</h3>
            <LotusDivider className="mx-auto mt-2 h-4 w-32 text-gold" />
            <ul className="mt-3 space-y-1.5 font-display text-[19px] text-ink">
              {m.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Gallery */

function Gallery({ onToast }: { onToast: (m: string) => void }) {
  const [fn, setFn] = useState(SAMPLE.functions[0].id);
  const tiles = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div className="pt-2">
      <ScreenTitle kicker="Every moment, shared" title="Gallery" />
      <FunctionChips value={fn} onChange={setFn} />
      <div className="mt-4 flex items-center justify-between rounded-full border border-line bg-surface/80 px-4 py-2 text-sm">
        <span className="flex items-center gap-2 text-primary">
          <span className="h-2 w-2 rounded-full bg-accent shimmer" /> All your photos are uploaded
        </span>
        <span className="text-ink-soft">248 photos</span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-1.5">
        {tiles.map((i) => (
          <button
            key={`${fn}-${i}`}
            onClick={() => onToast("Opens the photo, with Download and Share.")}
            className="rise-in relative aspect-square overflow-hidden rounded-lg"
            style={{
              animationDelay: `${i * 0.04}s`,
              background: `linear-gradient(${135 + i * 20}deg, color-mix(in oklab, var(--primary) ${30 + (i % 4) * 12}%, var(--gold-light)), color-mix(in oklab, var(--accent) ${20 + (i % 3) * 10}%, var(--surface)))`,
            }}
            aria-label={`Sample photo ${i + 1}`}
          >
            <Mandala className="absolute -right-4 -bottom-4 h-16 w-16 text-surface/30" />
          </button>
        ))}
      </div>
      <button
        onClick={() => onToast("Downloads every photo from this function.")}
        className="mx-auto mt-5 flex items-center gap-2 rounded-full border border-gold bg-surface px-5 py-2.5 text-primary"
      >
        <IconDownload className="h-5 w-5" /> Download all
      </button>
    </div>
  );
}

/* --------------------------------------------------------------- Shared */

function ScreenTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="text-center">
      <p className="font-display text-base italic text-ink-soft">{kicker}</p>
      <h1 className="font-display text-[40px] font-semibold leading-tight text-primary">{title}</h1>
      <LotusDivider className="mx-auto h-5 w-40 text-gold" />
    </div>
  );
}

function OrnateCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-2xl border border-line bg-surface/90 p-5 shadow-sm ${className}`}>
      <span className="pointer-events-none absolute inset-1.5 rounded-xl border border-dashed border-gold/25" />
      <div className="relative">{children}</div>
    </div>
  );
}

function FunctionChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {SAMPLE.functions.map((f) => (
        <button
          key={f.id}
          onClick={() => onChange(f.id)}
          aria-pressed={value === f.id}
          className={`shrink-0 rounded-full border px-4 py-2 font-display text-[17px] transition-colors duration-300 ${
            value === f.id ? "border-primary bg-primary text-primary-ink" : "border-line bg-surface text-ink"
          }`}
        >
          {f.name}
        </button>
      ))}
    </div>
  );
}

function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const items: { id: Tab; label: string; Icon: (p: { className?: string }) => React.ReactElement }[] = [
    { id: "home", label: "Home", Icon: IconHome },
    { id: "itinerary", label: "Plan", Icon: IconCalendar },
    { id: "camera", label: "Camera", Icon: IconCamera },
    { id: "menu", label: "Menu", Icon: IconMenu },
    { id: "gallery", label: "Gallery", Icon: IconGallery },
  ];
  return (
    <nav
      className="sticky bottom-0 z-30 border-t border-line bg-surface/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 backdrop-blur"
      aria-label="Main"
    >
      <ul className="flex items-end justify-around">
        {items.map(({ id, label, Icon }) =>
          id === "camera" ? (
            <li key={id}>
              <button
                onClick={() => onChange(id)}
                aria-label="Open camera"
                className="-mt-7 flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold-light bg-primary text-primary-ink shadow-lg active:scale-95"
              >
                <Icon className="h-8 w-8" />
              </button>
            </li>
          ) : (
            <li key={id}>
              <button
                onClick={() => onChange(id)}
                aria-current={tab === id ? "page" : undefined}
                className={`flex min-w-[56px] flex-col items-center gap-0.5 py-1 text-[12px] transition-colors ${
                  tab === id ? "text-primary" : "text-ink-soft"
                }`}
              >
                <Icon className="h-6 w-6" />
                {label}
                <span className={`mt-0.5 h-1 w-1 rotate-45 ${tab === id ? "bg-gold" : "bg-transparent"}`} />
              </button>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
