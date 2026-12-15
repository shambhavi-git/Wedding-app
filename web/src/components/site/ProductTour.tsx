"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useDeviceLook, type Look } from "@/lib/client/look";
import { SCENES, SCREEN_H, SCREEN_W } from "./TourScenes";

/**
 * The landing page's product tour: a phone that plays the whole app as a
 * silent, looping animation - invite, palace doors, plan, camera, gallery,
 * shagun, chat, our story, a switch of look and the couple curating. Pure
 * CSS/SVG. It pauses when off-screen or in a background tab, can be paused by
 * hand, and shows a still storyboard to people who prefer reduced motion.
 */
export function ProductTour() {
  const base: Look = useDeviceLook() ?? "royal";
  const other: Look = base === "royal" ? "blossom" : "royal";
  const [at, setAt] = useState(0);
  const [nonce, setNonce] = useState(0);
  const [leaving, setLeaving] = useState<{ i: number; key: string } | null>(null);
  const [inView, setInView] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [held, setHeld] = useState(false);
  const [reduced, setReduced] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const playing = inView && !hidden && !held && !reduced;
  const key = `${at}-${nonce}`;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    const vis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  const go = useCallback(
    (n: number) => {
      setLeaving({ i: at, key });
      setAt(((n % SCENES.length) + SCENES.length) % SCENES.length);
      setNonce((x) => x + 1);
      elapsed.current = 0;
      if (bar.current) bar.current.style.transform = "scaleX(0)";
    },
    [at, key],
  );

  // The scene clock: only runs while the tour is playing.
  useEffect(() => {
    if (!playing) return;
    const ms = SCENES[at].ms;
    const t = setInterval(() => {
      elapsed.current += 100;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, elapsed.current / ms)})`;
      if (elapsed.current >= ms) go(at + 1);
    }, 100);
    return () => clearInterval(t);
  }, [playing, at, go]);

  // The outgoing scene fades away under the new one, then leaves.
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(null), 650);
    return () => clearTimeout(t);
  }, [leaving]);

  if (reduced) return <Storyboard base={base} other={other} />;

  const scene = SCENES[at];
  return (
    <div ref={root} className={`tour mx-auto mt-12 grid max-w-5xl items-center gap-x-16 gap-y-6 lg:grid-cols-[auto_1fr] ${playing ? "" : "tour-paused"}`}>
      <div className="flex flex-col items-center">
        <Phone label={`Animated tour of the app: ${scene.caption}`}>
          {leaving && leaving.key !== key && (
            <div key={leaving.key} className="tour-scene-out absolute inset-0">
              {SCENES[leaving.i].render(base, other)}
            </div>
          )}
          <div key={key} className="tour-scene-in absolute inset-0">
            {scene.render(base, other)}
          </div>
        </Phone>

        <div className="mt-7 w-full max-w-[330px] text-center lg:hidden">
          <p className="font-royal text-[10px] tracking-[0.3em] text-gold-deep">{String(at + 1).padStart(2, "0")} / {SCENES.length}</p>
          <div key={key} className="tour-caption">
            <h3 className="mt-1 font-display text-[27px] font-semibold leading-tight text-primary">{scene.caption}</h3>
            <p className="mt-1 text-[15.5px] leading-snug text-ink-soft">{scene.sub}</p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <div className="flex items-center" role="group" aria-label="Tour scenes">
            {SCENES.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => i !== at && go(i)}
                aria-label={`Show: ${s.caption}`}
                aria-current={i === at ? "step" : undefined}
                className="grid h-8 place-items-center px-[3px]"
              >
                <span className={`relative block h-[7px] overflow-hidden rounded-full transition-all duration-300 ${i === at ? "w-7 bg-gold/30" : i < at ? "w-[7px] bg-gold" : "w-[7px] bg-gold/30"}`}>
                  {i === at && <span ref={bar} className="absolute inset-0 origin-left bg-gold" style={{ transform: "scaleX(0)" }} />}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setHeld((h) => !h)}
            aria-label={held ? "Play the tour" : "Pause the tour"}
            className="grid h-9 w-9 place-items-center rounded-full bg-surface text-primary shadow-sm ring-1 ring-line"
          >
            {held ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5Z" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true"><path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z" fill="currentColor" /></svg>
            )}
          </button>
        </div>
      </div>

      {/* Laptops: the chapters beside the phone. */}
      <ol className="hidden space-y-1 lg:block">
        {SCENES.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => i !== at && go(i)}
              className={`flex w-full items-start gap-4 rounded-2xl px-4 py-2.5 text-left transition-colors ${i === at ? "bg-surface shadow-sm ring-1 ring-line" : "opacity-60 hover:opacity-100"}`}
            >
              <span className="mt-1 font-royal text-[11px] tracking-[0.2em] text-gold-deep">{String(i + 1).padStart(2, "0")}</span>
              <span>
                <span className="block font-display text-[22px] font-semibold leading-tight text-primary">{s.caption}</span>
                {i === at && <span className="tour-caption block text-[15px] text-ink-soft">{s.sub}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The phone the tour plays in. */
function Phone({ children, label, scale = 1 }: { children: ReactNode; label: string; scale?: number }) {
  return (
    <div className="relative" style={{ width: (SCREEN_W + 20) * scale, height: (SCREEN_H + 20) * scale }}>
      {scale === 1 && <div className="pointer-events-none absolute -inset-16" style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--gold-light) 30%, transparent), transparent)" }} />}
      {/* A soft floor shadow (a gradient, not a blurred box-shadow, which tiles badly on phones). */}
      <div className="pointer-events-none absolute inset-x-[8%] -bottom-6 h-12" style={{ background: "radial-gradient(closest-side, rgba(42,6,16,.35), transparent)", transform: scale === 1 ? undefined : `scale(${scale})` }} />
      <div
        role="img"
        aria-label={label}
        className="absolute left-0 top-0 origin-top-left p-[10px]"
        style={{ width: SCREEN_W + 20, height: SCREEN_H + 20, transform: scale === 1 ? undefined : `scale(${scale})` }}
      >
        {/* The bezel is the screen's own shadow ring, so it always hugs the screen's rounded corners. */}
        <div className="relative h-full w-full rounded-[34px] bg-black" aria-hidden="true" style={{ boxShadow: "0 0 0 10px #12030a, 0 0 0 11px rgba(227,192,122,.6)" }}>
          <div className="absolute inset-0 overflow-hidden rounded-[34px]" style={{ clipPath: "inset(0 round 34px)", isolation: "isolate" }}>
            {children}
          </div>
          <span className="absolute left-1/2 top-2 z-40 h-[18px] w-[76px] -translate-x-1/2 rounded-full bg-black" />
        </div>
      </div>
    </div>
  );
}

/** Reduced motion: every scene as a still, side by side. */
function Storyboard({ base, other }: { base: Look; other: Look }) {
  return (
    <div className="-mx-5 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 sm:-mx-8 sm:px-8 lg:mx-auto lg:max-w-6xl lg:flex-wrap lg:justify-center lg:overflow-visible">
      {SCENES.map((s, i) => (
        <figure key={s.id} className="w-[180px] flex-none snap-center">
          <Phone label={s.caption} scale={0.6}>
            <div className="absolute inset-0">{s.render(base, other)}</div>
          </Phone>
          <figcaption className="mt-3">
            <span className="font-royal text-[10px] tracking-[0.25em] text-gold-deep">{String(i + 1).padStart(2, "0")}</span>
            <span className="block font-display text-[19px] font-semibold leading-tight text-primary">{s.caption}</span>
            <span className="block text-[14px] leading-snug text-ink-soft">{s.sub}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
