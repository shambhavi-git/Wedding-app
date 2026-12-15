"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { paintLook, readDeviceLook, saveDeviceLook, useDeviceLook, type Look } from "@/lib/client/look";
import { ArchFrame, LotusDivider, MarigoldToran } from "@/components/motifs/Ornaments";
import { Bouquet, FloralCorner, FloralSwag } from "@/components/motifs/Blossom";
import { Namaste } from "@/components/motifs/Namaste";
import { IconCheck, IconX } from "@/components/motifs/Icons";
import { LOOK_BACKDROP, LOOK_INFO, LOOK_VARS } from "./looks";

/** Pages that offer the look chooser (the founder page and hand-off pages stay as they are). */
const CHOOSER_PAGES = ["/", "/signin", "/start"];
const LOOKS: Look[] = ["royal", "blossom"];
/** Pages whose header carries the switch (forms: a floating button would cover their buttons). */
const INLINE_SWITCH_PAGES = ["/signin", "/start"];
const OPEN_EVENT = "jh:open-look";

/**
 * The website's look: applies the visitor's chosen look to the site pages,
 * asks for it once on the first visit, and keeps a small switch on screen.
 */
export function SiteLook() {
  const pathname = usePathname();
  const saved = useDeviceLook();
  const [open, setOpen] = useState(false);
  const founder = pathname.startsWith("/founder");
  const offers = CHOOSER_PAGES.includes(pathname);

  // Paint the chosen look (royal until chosen; the founder page is always royal).
  useEffect(() => {
    paintLook(founder ? "royal" : (saved ?? "royal"));
  }, [saved, founder]);
  // Leaving the website (into a wedding): back to royal; the wedding paints its own look.
  useEffect(() => () => paintLook("royal"), []);

  // First visit: ask once, after the page has settled in.
  useEffect(() => {
    if (!offers || readDeviceLook()) return;
    const t = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(t);
  }, [offers]);

  // The header switch on form pages asks for the chooser through an event.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  if (!offers) return null;
  return (
    <>
      {!open && !INLINE_SWITCH_PAGES.includes(pathname) && <LookSwitch look={saved ?? "royal"} onOpen={() => setOpen(true)} />}
      {open && <LookChooser initial={saved ?? "royal"} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The small, always-visible switch in the corner. */
function LookSwitch({ look, onOpen }: { look: Look; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Change the look (now ${LOOK_INFO[look].name})`}
      className="look-switch fixed bottom-[max(env(safe-area-inset-bottom),14px)] right-3.5 z-40 flex h-11 items-center gap-2 rounded-full pl-1.5 pr-3.5 text-[13px] font-medium"
    >
      <span className="relative h-8 w-8 flex-none">
        <span className="absolute left-0 top-0 h-6 w-6 rounded-full ring-2 ring-white/80" style={{ background: "radial-gradient(circle at 35% 30%, #c4384f, #5a0d1b 75%)" }} />
        <span className="absolute bottom-0 right-0 h-6 w-6 rounded-full ring-2 ring-white/80" style={{ background: "radial-gradient(circle at 35% 30%, #fbe3e6, #e7a8b6 55%, #9fb5a2)" }} />
      </span>
      {LOOK_INFO[look].name}
    </button>
  );
}

/** The look switch for a page header (sign-in, sign-up). */
export function HeaderLookSwitch() {
  const look = useDeviceLook() ?? "royal";
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      aria-label={`Change the look (now ${LOOK_INFO[look].name})`}
      className="flex h-9 flex-none items-center gap-1.5 rounded-full bg-white/10 pl-1 pr-3 text-[13px] text-gold-light ring-1 ring-gold-light/45"
    >
      <span className="relative h-7 w-7 flex-none">
        <span className="absolute left-0 top-0 h-5 w-5 rounded-full ring-2 ring-white/70" style={{ background: "radial-gradient(circle at 35% 30%, #c4384f, #5a0d1b 75%)" }} />
        <span className="absolute bottom-0 right-0 h-5 w-5 rounded-full ring-2 ring-white/70" style={{ background: "radial-gradient(circle at 35% 30%, #fbe3e6, #e7a8b6 55%, #9fb5a2)" }} />
      </span>
      {LOOK_INFO[look].name}
    </button>
  );
}

/** The chooser: two live previews; picking one repaints the page behind it at once. */
export function LookChooser({ initial, onClose }: { initial: Look; onClose: () => void }) {
  const [pick, setPick] = useState<Look>(initial);
  const first = useRef<HTMLButtonElement>(null);

  const choose = useCallback(
    (look: Look) => {
      saveDeviceLook(look);
      paintLook(look);
      onClose();
    },
    [onClose],
  );

  // Preview on the page itself while choosing.
  useEffect(() => paintLook(pick), [pick]);

  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && choose(pick);
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [choose, pick]);

  return (
    <div className="fixed inset-0 z-[65] flex flex-col justify-end sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-labelledby="look-title">
      <button type="button" aria-label="Close" tabIndex={-1} className="backdrop absolute inset-0 bg-[#1a0409]/60 backdrop-blur-[3px]" onClick={() => choose(pick)} />
      <div
        className="look-panel sheet relative max-h-[94dvh] w-full overflow-y-auto rounded-t-[32px] px-5 pb-[max(env(safe-area-inset-bottom),22px)] pt-4 text-[color:var(--primary-ink)] sm:max-w-[520px] sm:rounded-[32px] sm:px-8 sm:pb-8"
        style={{ ...LOOK_VARS[pick], background: LOOK_BACKDROP[pick].deep }}
      >
        <div className="mx-auto mb-2 h-1.5 w-11 rounded-full bg-white/30 sm:hidden" />
        <button type="button" onClick={() => choose(pick)} aria-label="Close" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-[color:var(--primary-ink)]">
          <IconX className="h-5 w-5" />
        </button>
        <div className="px-6 text-center">
          <p className="font-royal text-[10px] uppercase tracking-[0.34em] text-[color:var(--gold-light)]">Welcome to Jharokha</p>
          <h2 id="look-title" className="mt-2 font-display text-[34px] font-semibold leading-[1.05]">
            Choose your <span className="foil italic">look</span>
          </h2>
          <LotusDivider className="mx-auto mt-1.5 h-5 w-36 text-[color:var(--gold-light)]" />
          <p className="mx-auto mt-2 max-w-[330px] text-[15px] leading-snug opacity-85">
            The website and your wedding app will wear it. You can change it any time.
          </p>
        </div>

        <div role="radiogroup" aria-label="Look" className="mt-5 grid grid-cols-2 gap-3.5">
          {LOOKS.map((look, i) => {
            const on = pick === look;
            return (
              <button
                key={look}
                ref={i === 0 ? first : undefined}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${LOOK_INFO[look].name}: ${LOOK_INFO[look].note}`}
                onClick={() => setPick(look)}
                className={`look-card group relative rounded-[24px] p-1.5 text-left transition-transform duration-300 ${on ? "look-card-on" : "opacity-80"}`}
              >
                <LookPreview look={look} />
                <div className="flex items-center justify-between gap-1 px-1.5 pb-1 pt-2.5">
                  <div className="min-w-0">
                    <p className="font-display text-[22px] font-semibold leading-none">{LOOK_INFO[look].name}</p>
                    <p className="mt-1 text-[12px] leading-tight opacity-80">{LOOK_INFO[look].note}</p>
                  </div>
                  <span className={`grid h-6 w-6 flex-none place-items-center rounded-full ring-1 ring-white/50 transition-colors ${on ? "bg-[color:var(--gold-light)] text-[color:var(--bg-deeper)]" : ""}`}>
                    {on && <IconCheck className="h-4 w-4" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <button type="button" className="btn btn-gold btn-block mt-5 !text-[17px]" onClick={() => choose(pick)}>
          Choose {LOOK_INFO[pick].name}
        </button>
        <p className="mt-3 text-center text-[13px] opacity-70">Tap a look to see this page change.</p>
      </div>
    </div>
  );
}

/** A live miniature of the guest home screen in one look. */
export function LookPreview({ look, a = "Asha", b = "Vikram" }: { look: Look; a?: string; b?: string }) {
  const blossom = look === "blossom";
  return (
    <div
      className="relative aspect-[10/14] w-full overflow-hidden rounded-[19px] text-[color:var(--ink)] shadow-[0_14px_30px_-16px_rgba(0,0,0,.7)]"
      style={{ ...LOOK_VARS[look], background: LOOK_BACKDROP[look].paper }}
    >
      {blossom ? (
        <FloralSwag className="pointer-events-none absolute inset-x-0 -top-1 h-[22%] w-full" />
      ) : (
        <MarigoldToran className="pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full" />
      )}
      <div className="absolute inset-x-0 top-[13%] flex flex-col items-center">
        {blossom ? <Bouquet className="h-6 w-12 opacity-90" /> : <Namaste className="h-7 w-7 text-[color:var(--gold-deep)]" />}
        <p className="font-hindi text-[10px] text-[color:var(--gold-deep)]">स्वागत है</p>
      </div>
      <div className="absolute inset-x-[17%] top-[29%] bottom-[25%]">
        <ArchFrame className="absolute inset-0 h-full w-full text-[color:var(--gold)]" />
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-3 text-center">
          <p className="font-script text-[24px] leading-none text-[color:var(--primary)]">{a}</p>
          <p className="font-display text-[10px] italic text-[color:var(--gold)]">and</p>
          <p className="font-script text-[24px] leading-none text-[color:var(--primary)]">{b}</p>
        </div>
      </div>
      <div
        className="absolute inset-x-[8%] bottom-[5%] rounded-xl px-2.5 py-1.5 text-[color:var(--primary-ink)]"
        style={{ background: blossom ? "linear-gradient(160deg, #c99bb0, #7c6177 80%)" : "linear-gradient(160deg, #9b1b33, #3f0a14 75%)" }}
      >
        <p className="font-royal text-[6.5px] tracking-[0.25em] text-[color:var(--gold-light)]">HAPPENING NOW</p>
        <p className="font-display text-[14px] font-semibold leading-tight">Sangeet</p>
      </div>
      {blossom && (
        <>
          <FloralCorner className="sway pointer-events-none absolute -bottom-3 -left-4 h-16 w-16" />
          <FloralCorner flip className="sway-r pointer-events-none absolute -bottom-3 -right-4 h-16 w-16" />
        </>
      )}
    </div>
  );
}
