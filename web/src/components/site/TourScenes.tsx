/**
 * The scenes of the landing-page product tour. Each scene is a 264 x 540 phone
 * screen drawn in code, animated with CSS only (keyframes "tour-*" in
 * globals.css). Scenes restart their animations when they mount, and every
 * animation ends on a finished frame, so with reduced motion each scene shows
 * as a still of its final state.
 */
import type { CSSProperties, ReactNode } from "react";
import type { Look } from "@/lib/client/look";
import { ArchFrame, MarigoldToran } from "@/components/motifs/Ornaments";
import { Bouquet, FloralCorner, FloralSwag } from "@/components/motifs/Blossom";
import { Namaste } from "@/components/motifs/Namaste";
import {
  IconCalendar, IconCamera, IconCheck, IconChevronLeft, IconClock, IconDownload, IconGallery, IconGift, IconHeart,
  IconHome, IconMegaphone, IconPin, IconPlus, IconSend, IconUsers,
} from "@/components/motifs/Icons";
import { LOOK_BACKDROP, LOOK_VARS } from "./looks";

export const SCREEN_W = 264;
export const SCREEN_H = 540;

const EASE = "cubic-bezier(.22,1,.36,1)";
/** One CSS animation, always holding its first frame before and last frame after. */
export const anim = (name: string, delay = 0, dur = 600, ease = EASE, loop = false): CSSProperties => ({
  animation: `${name} ${dur}ms ${ease} ${delay}ms both${loop ? " infinite" : ""}`,
});

type SceneProps = { look: Look };

/* ------------------------------------------------------------------ chrome */

function StatusBar({ light = false }: { light?: boolean }) {
  return (
    <div className={`absolute inset-x-0 top-0 z-20 flex h-8 items-center justify-between px-6 pt-1 text-[10.5px] font-semibold ${light ? "text-white" : "text-[#1b1b1b]"}`}>
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <span className="flex items-end gap-[1.5px]">
          {[4, 6, 8, 10].map((h) => <span key={h} className="w-[2.5px] rounded-sm bg-current" style={{ height: h }} />)}
        </span>
        <span className="ml-1 h-[9px] w-[18px] rounded-[3px] border border-current p-[1px]"><span className="block h-full w-3/4 rounded-[1px] bg-current" /></span>
      </span>
    </div>
  );
}

/** A screen in one look: its colour tokens and its paper backdrop. */
function Screen({ look, children, dark = false, className = "" }: { look: Look; children: ReactNode; dark?: boolean; className?: string }) {
  return (
    <div
      className={`absolute inset-0 overflow-hidden text-[color:var(--ink)] ${className}`}
      style={{ ...LOOK_VARS[look], background: dark ? LOOK_BACKDROP[look].deep : LOOK_BACKDROP[look].paper }}
    >
      {children}
    </div>
  );
}

function Garland({ look, className = "" }: { look: Look; className?: string }) {
  return look === "blossom" ? (
    <FloralSwag className={`pointer-events-none absolute inset-x-0 -top-1 h-[58px] w-full ${className}`} />
  ) : (
    <MarigoldToran className={`pointer-events-none absolute inset-x-0 top-0 aspect-[13/2] w-full ${className}`} />
  );
}

function TabBar({ active }: { active: number }) {
  const tabs = [IconHome, IconCalendar, IconCamera, IconGallery, IconGift];
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 flex h-[54px] items-center justify-around border-t border-[color:var(--line-soft)] bg-[color:var(--surface)] px-3 pb-2">
      {tabs.map((Ic, i) => (
        <span key={i} className={`grid h-9 w-9 place-items-center rounded-full ${i === active ? "bg-[color:var(--primary)] text-[color:var(--primary-ink)]" : "text-[color:var(--ink-soft)]"}`}>
          <Ic className="h-[18px] w-[18px]" />
        </span>
      ))}
    </div>
  );
}

/** A finger tap: a soft ring that blooms where the guest touches. */
function Tap({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <span
      className="pointer-events-none absolute z-30 h-11 w-11 rounded-full border-2 border-white bg-white/45 shadow-[0_0_0_6px_rgba(255,255,255,.25)]"
      style={{ left: x - 22, top: y - 22, ...anim("tour-tap", delay, 700, "ease-out") }}
    />
  );
}

/* ------------------------------------------------------------------ photos */

/** Illustrated "photos" for the camera, gallery and story scenes (no real images). */
export function PhotoArt({ v, className = "" }: { v: number; className?: string }) {
  const n = ((v % 6) + 6) % 6;
  const sky = [
    ["#2b1a4f", "#b64a6b"], // sangeet night
    ["#ffcf4d", "#f08a1c"], // haldi
    ["#2f5d3a", "#9cc27a"], // mehendi
    ["#3d0f1e", "#c2552a"], // mandap fire
    ["#f6c8d0", "#e6a0b3"], // blush florals
    ["#123a5a", "#e7915a"], // lake sunset
  ][n];
  return (
    <svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`ph-sky-${n}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={sky[0]} />
          <stop offset="100%" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#ph-sky-${n})`} />
      {n === 0 && (
        <g>
          {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={8 + i * 13} cy={14 + (i % 2) * 5} r="2.4" fill="#ffe7a3" opacity=".9" />)}
          <path d="M0 18 Q60 32 120 18" stroke="#ffe7a3" strokeWidth=".6" fill="none" opacity=".6" />
          <circle cx="30" cy="40" r="11" fill="#ffd27a" opacity=".18" /><circle cx="92" cy="36" r="14" fill="#ff9fb3" opacity=".16" />
          {[[14, 52, 7, "#ffd27a"], [104, 46, 9, "#ff9fb3"], [86, 70, 5, "#ffe7a3"], [22, 84, 6, "#ff9fb3"], [100, 92, 4, "#ffd27a"]].map(([x, y, r, c], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill={c as string} opacity=".22" />
          ))}
          {/* the couple dancing under the lights */}
          <ellipse cx="60" cy="118" rx="34" ry="4" fill="#12081a" opacity=".55" />
          <circle cx="53" cy="70" r="4.2" fill="#1a0d22" />
          <path d="M48 76 Q53 73 58 76 L59 100 L57 118 L50 118 L48 100 Z" fill="#1a0d22" />
          <path d="M57 80 L64 84" stroke="#1a0d22" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="67" cy="73" r="3.8" fill="#1a0d22" />
          <path d="M63 70 Q67 64 72 70 Q76 80 74 86" stroke="#e3c07a" strokeWidth=".7" fill="none" opacity=".8" />
          <path d="M63.5 78 Q67 76 70.5 78 L71 88 Q80 104 84 118 L52 118 Q57 102 63 88 Z" fill="#1a0d22" />
          <path d="M56 116 Q68 110 82 116" stroke="#e3c07a" strokeWidth=".6" fill="none" opacity=".7" />
        </g>
      )}
      {n === 1 && (
        <g>
          {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={(i * 37) % 120} cy={(i * 23) % 70 + 6} r={2 + (i % 3)} fill="#fff3b0" opacity=".55" />)}
          <path d="M18 120 Q26 74 60 70 Q94 74 102 120 Z" fill="#f7e06b" />
          <circle cx="60" cy="56" r="15" fill="#c9852f" /><path d="M45 52 Q60 30 75 52" fill="#2a160c" />
          <circle cx="53" cy="60" r="3" fill="#ffd84d" /><circle cx="67" cy="54" r="2.4" fill="#ffd84d" />
        </g>
      )}
      {n === 2 && (
        <g fill="none" stroke="#5a2a10" strokeWidth="1.4" strokeLinecap="round">
          <path d="M30 120 L36 62 Q38 50 46 52 L48 40 Q50 32 56 36 L58 30 Q62 24 66 32 L68 38 Q74 34 76 42 L78 58 Q90 54 92 64 L84 92 L80 120 Z" fill="#d79b6d" stroke="none" />
          <circle cx="60" cy="78" r="9" /><circle cx="60" cy="78" r="4" />
          {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M60 78 L${60 + 14 * Math.cos(i * 0.785)} ${78 + 14 * Math.sin(i * 0.785)}`} />)}
          <path d="M50 46 q2 6 0 10 M58 40 q2 6 0 10 M68 42 q2 6 0 10" />
        </g>
      )}
      {n === 3 && (
        <g>
          <path d="M20 120 L20 70 Q60 40 100 70 L100 120" fill="none" stroke="#e3c07a" strokeWidth="2" />
          <path d="M28 120 L28 74 Q60 50 92 74 L92 120" fill="none" stroke="#e3c07a" strokeWidth="1" opacity=".6" />
          <path d="M60 112 Q48 96 56 84 Q58 94 62 90 Q60 80 66 72 Q76 92 66 112 Z" fill="#ffb347" />
          <path d="M60 112 Q54 102 58 94 Q62 102 64 98 Q68 104 62 112 Z" fill="#ffe08a" />
          <rect x="40" y="110" width="40" height="6" rx="2" fill="#7a3b12" />
        </g>
      )}
      {n === 4 && (
        <g>
          {[[30, 40, 16], [78, 30, 20], [56, 76, 24], [96, 86, 14], [20, 92, 12]].map(([x, y, r], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              {Array.from({ length: 7 }, (_, k) => (
                <ellipse key={k} cx="0" cy={-r * 0.45} rx={r * 0.42} ry={r * 0.55} fill={i % 2 ? "#fbe3e6" : "#d98a9d"} opacity=".75" transform={`rotate(${(360 / 7) * k})`} />
              ))}
              <circle r={r * 0.18} fill="#a8566f" opacity=".6" />
            </g>
          ))}
        </g>
      )}
      {n === 5 && (
        <g>
          <circle cx="84" cy="54" r="13" fill="#ffd9a0" />
          <path d="M0 76 L14 60 L22 66 L34 50 L46 62 L52 56 L64 66 L120 66 L120 76 Z" fill="#2a1a2c" />
          <rect x="0" y="76" width="120" height="44" fill="#1d4a6b" />
          {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${8 + i * 18} ${86 + (i % 3) * 9} h12`} stroke="#ffd9a0" strokeWidth="1" opacity=".55" />)}
          <path d="M26 58 L26 40 Q34 30 42 40 L42 58" fill="#2a1a2c" />
        </g>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ scenes */

/** 1. The invitation arrives on WhatsApp. */
export function SceneInvite({ look }: SceneProps) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ ...LOOK_VARS[look], background: "#e9dfd2" }}>
      <StatusBar />
      <div className="absolute inset-x-0 top-8 flex h-12 items-center gap-2.5 bg-[#075e54] px-3 text-white">
        <IconChevronLeft className="h-4 w-4" />
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f3c6a0] text-[11px] font-semibold text-[#6b3a1a]">M</span>
        <div className="leading-tight">
          <p className="text-[13px] font-semibold">Mummy</p>
          <p className="text-[10px] opacity-80">online</p>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 top-20 px-3 pt-4 font-[system-ui] text-[12.5px] leading-snug text-[#1b1b1b]" style={{ backgroundImage: "radial-gradient(rgba(0,0,0,.035) 1px, transparent 1px)", backgroundSize: "10px 10px" }}>
        <p className="mx-auto w-fit rounded-md bg-white/80 px-2 py-0.5 text-[10px] text-[#555]" style={anim("tour-fade", 100, 400)}>TODAY</p>
        <div className="mt-3 max-w-[200px] rounded-xl rounded-tl-sm bg-white px-2.5 py-1.5 shadow-sm" style={anim("tour-pop", 300, 500)}>
          Beta, Asha didi&apos;s wedding app is here! Open it and add it to your phone.
          <span className="ml-2 text-[9px] text-[#999]">9:40</span>
        </div>
        <div className="relative mt-2 w-[214px] overflow-hidden rounded-xl rounded-tl-sm bg-white p-1 shadow-sm" style={anim("tour-pop", 1000, 550)}>
          <div className="relative h-[150px] overflow-hidden rounded-lg" style={{ background: LOOK_BACKDROP[look].deep }}>
            <ArchFrame className="absolute inset-x-8 bottom-3 top-4 text-[color:var(--gold-light)]" animate />
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-9 text-center text-[color:var(--gold-light)]">
              <p className="font-royal text-[7px] tracking-[0.3em]">THE WEDDING OF</p>
              <p className="font-script text-[30px] leading-none">Asha</p>
              <p className="font-display text-[11px] italic">and</p>
              <p className="font-script text-[30px] leading-none">Vikram</p>
            </div>
          </div>
          <p className="px-1.5 pt-1.5 text-[12px] font-semibold">Asha &amp; Vikram · 12-14 Feb</p>
          <p className="px-1.5 text-[11px] text-[#667]">Tap to join the celebration</p>
          <p className="truncate px-1.5 pb-1 text-[11px] text-[#027eb5]">jharokha.app/j/asha-vikram</p>
        </div>
        <div className="mt-2 ml-auto w-fit rounded-xl rounded-tr-sm bg-[#d9fdd3] px-2.5 py-1.5 shadow-sm" style={anim("tour-pop", 2000, 450)}>
          Opening it now <IconHeart className="inline h-3 w-3 text-[#e0245e]" />
        </div>
      </div>
      <Tap x={120} y={260} delay={2900} />
    </div>
  );
}

/** 2. Palace doors open and the guest is welcomed by name. */
export function SceneDoors({ look }: SceneProps) {
  const blossom = look === "blossom";
  const door = blossom
    ? "radial-gradient(90% 55% at 50% 38%, #fff6f2, #f4d9dc 55%, #d9b4c0 100%)"
    : "radial-gradient(120% 60% at 50% 40%, rgba(155,27,51,.95), #3f0a14 80%)";
  return (
    <Screen look={look} dark>
      <StatusBar light />
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-[color:var(--primary-ink)]">
        <div style={anim("tour-pop", 1500, 700)}>
          <Namaste className="mx-auto h-16 w-16 text-[color:var(--gold-light)]" />
        </div>
        <p className="mt-2 font-hindi text-[30px] leading-tight text-[color:var(--gold-light)]" style={anim("tour-rise", 1800, 600)}>स्वागत है</p>
        <p className="foil font-script text-[38px] leading-tight" style={anim("tour-rise", 2100, 600)}>Ms Meera</p>
        <p className="mt-2 font-display text-[16px] italic opacity-90" style={anim("tour-rise", 2400, 600)}>to the wedding of<br />Asha &amp; Vikram</p>
        <span className="mt-5 rounded-full bg-white/10 px-4 py-2 text-[12px] ring-1 ring-[color:var(--gold-light)]/50" style={anim("tour-rise", 2800, 600)}>Enter the celebration</span>
      </div>
      {/* the doors */}
      {[0, 1].map((side) => (
        <div
          key={side}
          className={`absolute inset-y-0 z-10 w-1/2 ${side ? "right-0" : "left-0"}`}
          style={{ background: door, transformOrigin: side ? "right center" : "left center", boxShadow: side ? "inset 1px 0 0 rgba(227,192,122,.6)" : "inset -1px 0 0 rgba(227,192,122,.6)", ...anim(side ? "tour-door-r" : "tour-door-l", 700, 1500, "cubic-bezier(.65,0,.35,1)") }}
        >
          <ArchFrame className={`absolute inset-x-4 bottom-10 top-16 ${blossom ? "text-[#b48f57]" : "text-[#e3c07a]"}`} />
          <span className={`absolute top-1/2 h-3 w-3 rounded-full ${side ? "left-3" : "right-3"} ${blossom ? "bg-[#b48f57]" : "bg-[#e3c07a]"}`} />
        </div>
      ))}
      {/* petals after the doors open */}
      {Array.from({ length: 12 }, (_, i) => (
        <span
          key={i}
          className="absolute top-0 z-20 h-2.5 w-2 rounded-[60%_0_60%_0]"
          style={{ left: 12 + ((i * 47) % 240), background: blossom ? (i % 2 ? "#f0b9c3" : "#fbe3e6") : i % 2 ? "#e0612a" : "#f5b324", ["--dx" as string]: `${(i % 3) * 14 - 14}px`, ...anim("tour-petal", 1900 + (i % 6) * 220, 2600, "linear") }}
        />
      ))}
    </Screen>
  );
}

/** 3. The guest home: the couple's names, what's happening now. */
export function SceneHome({ look, still = false }: SceneProps & { still?: boolean }) {
  const blossom = look === "blossom";
  const a = (name: string, delay: number, dur = 600) => (still ? undefined : anim(name, delay, dur));
  return (
    <Screen look={look}>
      <StatusBar />
      <Garland look={look} className="top-6" />
      <div className="absolute inset-x-0 top-[70px] flex flex-col items-center">
        {blossom ? <Bouquet className="h-7 w-14" /> : <Namaste className="h-8 w-8 text-[color:var(--gold-deep)]" animate={!still} />}
        <p className="font-hindi text-[12px] text-[color:var(--gold-deep)]">स्वागत है, Ms Meera</p>
      </div>
      <div className="absolute left-1/2 top-[118px] h-[170px] w-[150px] -translate-x-1/2">
        <ArchFrame className="absolute inset-0 h-full w-full text-[color:var(--gold)]" animate={!still} />
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-5 text-center">
          <p className="font-royal text-[7px] tracking-[0.3em] text-[color:var(--gold-deep)]" style={a("tour-fade", 300)}>THE WEDDING OF</p>
          <p className="font-script text-[34px] leading-none text-[color:var(--primary)]" style={a("tour-rise", 500)}>Asha</p>
          <p className="font-display text-[12px] italic text-[color:var(--gold)]" style={a("tour-fade", 700)}>and</p>
          <p className="font-script text-[34px] leading-none text-[color:var(--primary)]" style={a("tour-rise", 800)}>Vikram</p>
        </div>
      </div>
      <p className="absolute inset-x-0 top-[294px] text-center font-display text-[13px] text-[color:var(--ink)]" style={a("tour-fade", 1000)}>12-14 February 2027 · Udaipur</p>
      <div className="absolute inset-x-4 top-[322px] flex justify-center gap-2" style={a("tour-rise", 1200)}>
        {[["18", "days"], ["06", "hrs"], ["42", "min"]].map(([n, l]) => (
          <span key={l} className="card w-14 py-1 text-center !rounded-xl">
            <span className="block font-display text-[17px] font-semibold leading-none text-[color:var(--primary)]">{n}</span>
            <span className="text-[8.5px] uppercase tracking-wider text-[color:var(--ink-soft)]">{l}</span>
          </span>
        ))}
      </div>
      <div
        className="absolute inset-x-4 top-[380px] rounded-2xl p-3 text-[color:var(--primary-ink)] shadow-lg"
        style={{ background: blossom ? "linear-gradient(160deg,#c99bb0,#7c6177 80%)" : "linear-gradient(160deg,#9b1b33,#3f0a14 75%)", ...a("tour-rise", 1500, 700) }}
      >
        <p className="flex items-center gap-1.5 font-royal text-[7.5px] tracking-[0.3em] text-[color:var(--gold-light)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#7be08f]" style={still ? undefined : anim("tour-twinkle", 0, 1600, "ease-in-out", true)} /> HAPPENING NOW
        </p>
        <p className="font-display text-[20px] font-semibold leading-tight">Sangeet</p>
        <p className="flex items-center gap-1 text-[10.5px] opacity-80"><IconClock className="h-3 w-3" /> 7:30 pm <IconPin className="ml-1 h-3 w-3" /> City Palace lawns</p>
      </div>
      <TabBar active={0} />
      {blossom && <FloralCorner className="pointer-events-none absolute -left-6 bottom-10 h-20 w-20 opacity-90" />}
    </Screen>
  );
}

const FUNCTIONS = [
  { name: "Haldi", time: "Fri · 10:00 am", venue: "Poolside, Lake Palace", royal: ["#f7b733", "#d9480f"], soft: ["#fde7bf", "#f6c27e"], motif: "splash" },
  { name: "Mehendi", time: "Fri · 4:00 pm", venue: "The Courtyard", royal: ["#5c9a45", "#1f5130"], soft: ["#dcebd2", "#aecb9f"], motif: "leaf" },
  { name: "Sangeet", time: "Sat · 7:30 pm", venue: "City Palace lawns", royal: ["#5a4bc7", "#1e1a5c"], soft: ["#dedbf6", "#b2abe6"], motif: "star" },
  { name: "Wedding", time: "Sun · 8:00 pm", venue: "Durbar Hall", royal: ["#b3263e", "#4a0a17"], soft: ["#f6d3da", "#e2a5b3"], motif: "fire" },
] as const;

/** 4. The itinerary: every function in its own colours, with a moving motif. */
export function ScenePlan({ look }: SceneProps) {
  const blossom = look === "blossom";
  return (
    <Screen look={look}>
      <StatusBar />
      <div className="absolute inset-x-4 top-10">
        <p className="font-royal text-[8px] tracking-[0.32em] text-[color:var(--gold-deep)]">THE CELEBRATIONS</p>
        <p className="font-display text-[26px] font-semibold leading-tight text-[color:var(--primary)]">Your plan</p>
        <div className="mt-2 flex gap-1.5">
          {["All", "Fri 12", "Sat 13", "Sun 14"].map((d, i) => (
            <span key={d} className={`rounded-full px-2.5 py-1 text-[10px] ${i === 0 ? "bg-[color:var(--primary)] text-[color:var(--primary-ink)]" : "bg-[color:var(--surface)] text-[color:var(--ink-soft)] ring-1 ring-[color:var(--line-soft)]"}`}>{d}</span>
          ))}
        </div>
      </div>
      <div className="absolute inset-x-3.5 top-[132px] space-y-2.5">
        {FUNCTIONS.map((f, i) => {
          const [from, to] = blossom ? f.soft : f.royal;
          return (
            <div
              key={f.name}
              className={`relative h-[78px] overflow-hidden rounded-2xl px-3.5 py-2.5 shadow-md ${blossom ? "text-[#4a3644]" : "text-[#fff8ec]"}`}
              style={{ background: `radial-gradient(120% 120% at 10% 0%, ${from}, ${to} 80%)`, ...anim("tour-in-right", 300 + i * 380, 650) }}
            >
              <FunctionMotif kind={f.motif} />
              <p className="relative font-display text-[21px] font-semibold leading-tight">{f.name}</p>
              <p className="relative flex items-center gap-1 text-[10.5px] opacity-90"><IconClock className="h-3 w-3" /> {f.time}</p>
              <p className="relative flex items-center gap-1 text-[10.5px] opacity-90"><IconPin className="h-3 w-3" /> {f.venue}</p>
            </div>
          );
        })}
      </div>
      <TabBar active={1} />
    </Screen>
  );
}

function FunctionMotif({ kind }: { kind: string }) {
  if (kind === "splash")
    return <span className="absolute -right-3 -top-3 h-20 w-20 rounded-full" style={{ background: "radial-gradient(circle at 40% 40%, #ffe066, #f4a21b 60%, transparent 72%)", ...anim("tour-breathe", 0, 3200, "ease-in-out", true) }} />;
  if (kind === "leaf")
    return (
      <svg viewBox="0 0 60 60" className="absolute -right-1 top-1 h-16 w-16 opacity-60" style={anim("tour-sway", 0, 3600, "ease-in-out", true)} aria-hidden="true">
        <path d="M30 58 C30 40 30 24 30 4" stroke="currentColor" fill="none" />
        {[12, 22, 32, 42].map((y, i) => <path key={y} d={`M30 ${y} q${i % 2 ? 14 : -14} -4 ${i % 2 ? 18 : -18} -14 q${i % 2 ? -12 : 12} 0 ${i % 2 ? -18 : 18} 14`} fill="currentColor" opacity=".55" />)}
      </svg>
    );
  if (kind === "star")
    return (
      <>
        {[[200, 14], [222, 40], [180, 52], [236, 18], [206, 62]].map(([x, y], i) => (
          <span key={i} className="absolute h-1.5 w-1.5 rounded-full bg-[#fff6c8] shadow-[0_0_6px_#fff6c8]" style={{ left: x, top: y, ...anim("tour-twinkle", i * 300, 2200, "ease-in-out", true) }} />
        ))}
      </>
    );
  return <span className="absolute -right-4 bottom-[-18px] h-16 w-16 rounded-full" style={{ background: "radial-gradient(circle, rgba(255,190,90,.75), transparent 70%)", ...anim("tour-breathe", 0, 2400, "ease-in-out", true) }} />;
}

/** 5. The camera: shutter, flash, and the photo flies into the gallery. */
export function SceneCamera({ look }: SceneProps) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-black" style={LOOK_VARS[look]}>
      <StatusBar light />
      <div className="absolute inset-x-0 top-8 bottom-[120px] overflow-hidden">
        <PhotoArt v={0} className="h-full w-full" />
        {/* framing guides */}
        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
          {Array.from({ length: 9 }, (_, i) => <span key={i} className="border border-white/15" />)}
        </div>
        <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-1 font-royal text-[8px] tracking-[0.25em] text-[#e3c07a]">SANGEET</span>
      </div>
      {/* the flying photo */}
      <div
        className="absolute left-0 right-0 top-8 bottom-[120px] z-10 overflow-hidden rounded-none"
        style={{ transformOrigin: "0% 100%", ["--fx" as string]: "35px", ["--fy" as string]: "83px", ...anim("tour-fly", 1750, 800, "cubic-bezier(.5,0,.2,1)") }}
      >
        <PhotoArt v={0} className="h-full w-full" />
      </div>
      <div className="absolute inset-0 z-20 bg-white" style={anim("tour-flash", 1500, 450, "ease-out")} />
      <div className="absolute inset-x-0 bottom-0 flex h-[120px] items-center justify-around px-6 pb-4">
        <span className="relative h-11 w-11 overflow-hidden rounded-xl ring-2 ring-white/70">
          <span className="absolute inset-0" style={anim("tour-fade", 2450, 300)}><PhotoArt v={0} className="h-full w-full" /></span>
        </span>
        <span className="grid h-[66px] w-[66px] place-items-center rounded-full ring-4 ring-white" style={anim("tour-press", 1300, 380, "ease-in-out")}>
          <span className="h-[52px] w-[52px] rounded-full bg-white" />
        </span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"><IconCamera className="h-5 w-5" /></span>
      </div>
      <span
        className="absolute left-1/2 top-[54%] z-30 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-[#1f5e4a] shadow-lg"
        style={anim("tour-pop", 2800, 500)}
      >
        <IconCheck className="h-3.5 w-3.5" /> Saved to the Sangeet gallery
      </span>
      <Tap x={132} y={480} delay={1250} />
    </div>
  );
}

/** 6. The gallery: photos filed by function, download in a tap. */
export function SceneGallery({ look }: SceneProps) {
  return (
    <Screen look={look}>
      <StatusBar />
      <div className="absolute inset-x-4 top-10">
        <p className="font-royal text-[8px] tracking-[0.32em] text-[color:var(--gold-deep)]">LIVE GALLERY</p>
        <div className="flex items-end justify-between">
          <p className="font-display text-[26px] font-semibold leading-tight text-[color:var(--primary)]">Sangeet</p>
          <span className="mb-1 flex items-center gap-1 rounded-full bg-[color:var(--primary)] px-2.5 py-1 text-[10px] text-[color:var(--primary-ink)]" style={anim("tour-pulse", 2600, 1200, "ease-out")}>
            <IconDownload className="h-3 w-3" /> Download all
          </span>
        </div>
        <div className="mt-2 flex gap-1.5 overflow-hidden">
          {["Haldi", "Mehendi", "Sangeet", "Wedding"].map((d) => (
            <span key={d} className={`rounded-full px-2.5 py-1 text-[10px] ${d === "Sangeet" ? "bg-[color:var(--primary)] text-[color:var(--primary-ink)]" : "bg-[color:var(--surface)] text-[color:var(--ink-soft)] ring-1 ring-[color:var(--line-soft)]"}`}>{d}</span>
          ))}
        </div>
      </div>
      <div className="absolute inset-x-3 top-[128px] grid grid-cols-3 gap-1.5">
        {[0, 5, 3, 1, 4, 2, 0, 5, 3, 4, 1, 2].map((v, i) => (
          <div key={i} className="relative aspect-square overflow-hidden rounded-lg" style={anim("tour-pop", 200 + i * 110, 450)}>
            <PhotoArt v={i === 0 ? 0 : v + i} className="h-full w-full" />
            {i === 0 && <span className="absolute bottom-1 left-1 rounded-full bg-white/90 px-1.5 py-0.5 text-[8px] font-semibold text-[color:var(--primary)]">Just now</span>}
          </div>
        ))}
      </div>
      <p className="absolute inset-x-4 top-[410px] text-center text-[11px] text-[color:var(--ink-soft)]" style={anim("tour-fade", 1800, 500)}>
        248 photos · filed by the itinerary&apos;s timings
      </p>
      <TabBar active={3} />
    </Screen>
  );
}

/** 7. Shagun: a dream with a progress bar, straight to the couple's UPI. */
export function SceneShagun({ look }: SceneProps) {
  return (
    <Screen look={look}>
      <StatusBar />
      <div className="absolute inset-x-4 top-10">
        <p className="font-royal text-[8px] tracking-[0.32em] text-[color:var(--gold-deep)]">SHAGUN</p>
        <p className="font-display text-[26px] font-semibold leading-tight text-[color:var(--primary)]">Their dreams</p>
        <p className="text-[11px] text-[color:var(--ink-soft)]">Bless Asha &amp; Vikram towards what they&apos;re saving for.</p>
      </div>
      <div className="tour-card absolute inset-x-4 top-[118px] p-3.5" style={anim("tour-rise", 200, 600)}>
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[color:var(--gold-pale)] text-[color:var(--primary)]"><IconHome className="h-5 w-5" /></span>
          <div>
            <p className="font-display text-[17px] font-semibold leading-tight text-[color:var(--primary)]">Our first home</p>
            <p className="text-[10.5px] text-[color:var(--ink-soft)]">A little balcony with a jhoola</p>
          </div>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[color:var(--gold-pale)]">
          <div className="h-full rounded-full" style={{ background: "var(--foil)", width: "76%", transformOrigin: "left", ["--from" as string]: "0.55", ...anim("tour-fill", 900, 1600) }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[10.5px] text-[color:var(--ink-soft)]">
          <span><strong className="text-[color:var(--ink)]">76%</strong> blessed</span>
          <span>of ₹2,00,000</span>
        </div>
      </div>
      <div className="tour-card absolute inset-x-4 top-[266px] flex items-center gap-2.5 p-3.5" style={anim("tour-rise", 400, 600)}>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-[color:var(--gold-pale)] text-[color:var(--primary)]"><IconGift className="h-5 w-5" /></span>
        <div className="flex-1">
          <p className="font-display text-[17px] font-semibold leading-tight text-[color:var(--primary)]">Honeymoon in Bali</p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[color:var(--gold-pale)]"><div className="h-full w-[38%] rounded-full" style={{ background: "var(--foil)" }} /></div>
        </div>
      </div>
      <div
        className="absolute inset-x-4 top-[350px] flex items-center gap-2.5 rounded-2xl bg-[color:var(--surface)] p-3 shadow-xl ring-1 ring-[color:var(--line)]"
        style={anim("tour-pop", 2200, 550)}
      >
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1f5e4a] text-white"><IconCheck className="h-5 w-5" /></span>
        <div className="leading-tight">
          <p className="text-[12px] font-semibold text-[color:var(--ink)]">Ms Meera sent ₹5,100</p>
          <p className="text-[10.5px] text-[color:var(--ink-soft)]">&ldquo;For your jhoola, with love&rdquo;</p>
        </div>
      </div>
      <div className="absolute inset-x-4 top-[418px] flex items-center justify-center gap-1.5 text-[10px] text-[color:var(--ink-soft)]" style={anim("tour-fade", 2800, 500)}>
        {["GPay", "PhonePe", "Paytm", "BHIM"].map((u) => <span key={u} className="rounded-md bg-[color:var(--surface)] px-2 py-1 ring-1 ring-[color:var(--line-soft)]">{u}</span>)}
      </div>
      <p className="absolute inset-x-6 top-[450px] text-center text-[10px] text-[color:var(--ink-faint)]" style={anim("tour-fade", 3000, 500)}>Straight to their UPI. We never touch the money.</p>
      <TabBar active={4} />
    </Screen>
  );
}

/** 8. Chats and announcements. */
export function SceneChat({ look }: SceneProps) {
  const msgs = [
    { who: "Neha Mausi", text: "Haldi at 10 sharp - wear yellow!", me: false, d: 900 },
    { who: "Rohan", text: "Bus leaves the hotel at 9:30", me: false, d: 1600 },
    { who: "", text: "Saving you a seat near the dhol", me: true, d: 2300 },
    { who: "Dadi", text: "Bless you all. Don't forget to eat!", me: false, d: 3000 },
  ];
  return (
    <Screen look={look}>
      <StatusBar />
      <div className="absolute inset-x-4 top-10 flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[color:var(--primary)] text-[color:var(--primary-ink)]"><IconUsers className="h-4.5 w-4.5" /></span>
        <div className="leading-tight">
          <p className="font-display text-[19px] font-semibold text-[color:var(--primary)]">Bride&apos;s side</p>
          <p className="text-[10px] text-[color:var(--ink-soft)]">42 family · chat</p>
        </div>
      </div>
      <div
        className="absolute inset-x-3.5 top-[88px] flex items-start gap-2 rounded-2xl p-2.5 text-[color:var(--primary-ink)] shadow-md"
        style={{ background: "linear-gradient(160deg, var(--primary-2), var(--bg-deep) 85%)", ...anim("tour-rise", 200, 600) }}
      >
        <IconMegaphone className="mt-0.5 h-4 w-4 flex-none text-[color:var(--gold-light)]" />
        <p className="text-[11px] leading-snug"><strong className="text-[color:var(--gold-light)]">Asha &amp; Vikram:</strong> Sangeet moves to the lawns - bring a shawl!</p>
      </div>
      <div className="absolute inset-x-3.5 top-[160px] space-y-2">
        {msgs.map((m) => (
          <div key={m.text} className={`flex ${m.me ? "justify-end" : "justify-start"}`} style={anim("tour-pop", m.d, 450)}>
            <div className={`max-w-[190px] rounded-2xl px-3 py-1.5 text-[11.5px] leading-snug shadow-sm ${m.me ? "rounded-br-sm bg-[color:var(--primary)] text-[color:var(--primary-ink)]" : "rounded-bl-sm bg-[color:var(--surface)] text-[color:var(--ink)] ring-1 ring-[color:var(--line-soft)]"}`}>
              {m.who && <p className="text-[9.5px] font-semibold text-[color:var(--gold-deep)]">{m.who}</p>}
              {m.text}
            </div>
          </div>
        ))}
        <span className="ml-3 inline-flex items-center gap-1 rounded-full bg-[color:var(--surface)] px-2 py-0.5 text-[11px] shadow ring-1 ring-[color:var(--line-soft)]" style={anim("tour-pop", 3500, 400)}>
          <IconHeart className="h-3 w-3 text-[#e0245e]" /> 12
        </span>
      </div>
      <div className="absolute inset-x-3 bottom-[62px] flex items-center gap-2 rounded-full bg-[color:var(--surface)] py-1.5 pl-4 pr-1.5 ring-1 ring-[color:var(--line)]">
        <span className="flex-1 text-[11px] text-[color:var(--ink-faint)]">Write a message…</span>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-[color:var(--primary)] text-[color:var(--primary-ink)]"><IconSend className="h-3.5 w-3.5" /></span>
      </div>
      <TabBar active={0} />
    </Screen>
  );
}

/** 9. Our story, told like a film. */
export function SceneStory({ look }: SceneProps) {
  const frames = [
    { v: 5, title: "Where it began", line: "Pune · Monsoon 2019" },
    { v: 4, title: "The yes", line: "Udaipur · Diwali 2025" },
  ];
  return (
    <div className="absolute inset-0 overflow-hidden bg-black" style={LOOK_VARS[look]}>
      {frames.map((f, i) => (
        <div key={f.title} className="absolute inset-0" style={i ? anim("tour-fade", 2300, 800, "ease") : anim("tour-fade-out", 2300, 800, "ease")}>
          <div className="absolute inset-0" style={anim(i ? "tour-ken-b" : "tour-ken", i ? 2300 : 0, 4600, "ease-out")}>
            <PhotoArt v={f.v} className="h-full w-full" />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
          <div className="absolute inset-x-5 bottom-14 text-white">
            <p className="font-royal text-[8px] tracking-[0.32em] text-[#e3c07a]" style={anim("tour-fade", i ? 2700 : 400, 600)}>OUR STORY · {i + 1} OF 6</p>
            <p className="font-script text-[40px] leading-tight" style={anim("tour-rise", i ? 2800 : 500, 700)}>{f.title}</p>
            <p className="font-display text-[14px] italic opacity-90" style={anim("tour-rise", i ? 3000 : 700, 700)}>{f.line}</p>
          </div>
        </div>
      ))}
      <StatusBar light />
      <div className="absolute inset-x-4 top-9 z-10 flex gap-1">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
            {i < 2 && <span className="block h-full origin-left bg-white" style={anim("tour-bar", i * 2300, 2300, "linear")} />}
          </span>
        ))}
      </div>
    </div>
  );
}

/** 10. One tap and the whole app changes look. */
export function SceneSwitch({ look, to }: SceneProps & { to: Look }) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <SceneHome look={look} still />
      <div className="absolute inset-0" style={{ ["--wx" as string]: "214px", ["--wy" as string]: "52px", ...anim("tour-wipe", 1500, 1300, "cubic-bezier(.65,0,.35,1)") }}>
        <SceneHome look={to} still />
      </div>
      <span
        className="absolute right-3 top-9 z-30 flex items-center gap-1.5 rounded-full bg-white/95 py-1 pl-1 pr-2.5 text-[10.5px] font-semibold text-[#4a3644] shadow-lg ring-1 ring-black/5"
        style={anim("tour-pop", 400, 500)}
      >
        <span className="relative h-5 w-5">
          <span className="absolute left-0 top-0 h-3.5 w-3.5 rounded-full" style={{ background: "#7a1325" }} />
          <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full ring-1 ring-white" style={{ background: "#e7a8b6" }} />
        </span>
        {to === "blossom" ? "Blossom" : "Royal"}
      </span>
      <Tap x={222} y={46} delay={1200} />
    </div>
  );
}

/** 11. The couple curates: add a function, and a menu card appears. */
export function SceneCurate({ look }: SceneProps) {
  const dishes = [
    { n: "Dal baati churma", veg: true },
    { n: "Gatte ki sabzi", veg: true },
    { n: "Laal maas", veg: false },
    { n: "Kesar jalebi with rabdi", veg: true },
  ];
  return (
    <Screen look={look}>
      <StatusBar />
      <div className="absolute inset-x-4 top-10">
        <p className="font-royal text-[8px] tracking-[0.32em] text-[color:var(--gold-deep)]">YOUR COCKPIT</p>
        <p className="font-display text-[24px] font-semibold leading-tight text-[color:var(--primary)]">Functions</p>
      </div>
      <div className="absolute inset-x-3.5 top-[100px] space-y-2">
        {[
          { n: "Haldi", t: "Fri 12 · 10:00 am", c: "#f2a33a" },
          { n: "Mehendi", t: "Fri 12 · 4:00 pm", c: "#4f8a3c", fresh: true },
          { n: "Sangeet", t: "Sat 13 · 7:30 pm", c: "#4c3fb0" },
        ].map((f) => (
          <div
            key={f.n}
            className="card flex items-center gap-3 overflow-hidden !rounded-2xl p-2.5"
            style={f.fresh ? anim("tour-grow-in", 1300, 650) : undefined}
          >
            <span className="h-9 w-1.5 rounded-full" style={{ background: f.c }} />
            <div className="flex-1 leading-tight">
              <p className="font-display text-[16px] font-semibold text-[color:var(--primary)]">{f.n}</p>
              <p className="text-[10px] text-[color:var(--ink-soft)]">{f.t}</p>
            </div>
            {f.fresh && <span className="rounded-full bg-[#1f5e4a]/12 px-2 py-0.5 text-[9px] font-semibold text-[#1f5e4a]" style={anim("tour-pop", 1900, 400)}>New</span>}
          </div>
        ))}
        <div className="flex h-10 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[color:var(--gold)] text-[11.5px] font-medium text-[color:var(--primary)]" style={anim("tour-press", 800, 350, "ease-in-out")}>
          <IconPlus className="h-4 w-4" /> Add a function
        </div>
      </div>
      <Tap x={132} y={248} delay={750} />
      {/* menu card sheet */}
      <div
        className="absolute inset-x-0 bottom-0 z-20 h-[262px] rounded-t-[26px] bg-[color:var(--surface)] px-4 pt-2.5 shadow-[0_-18px_40px_-16px_rgba(0,0,0,.45)]"
        style={anim("tour-up", 2500, 700)}
      >
        <span className="mx-auto mb-2 block h-1 w-9 rounded-full bg-[color:var(--gold)]/40" />
        <div className="rounded-2xl p-3 ring-1 ring-[color:var(--line)]" style={{ background: "linear-gradient(180deg, var(--surface), var(--surface-2))" }}>
          <p className="text-center font-royal text-[8px] tracking-[0.32em] text-[color:var(--gold-deep)]">MEHENDI · DINNER</p>
          <p className="text-center font-display text-[20px] font-semibold leading-tight text-[color:var(--primary)]">Menu card</p>
          <div className="mx-auto my-1.5 h-px w-24 bg-[color:var(--line)]" />
          <ul className="space-y-1.5">
            {dishes.map((d, i) => (
              <li key={d.n} className="flex items-center gap-2 text-[12px] text-[color:var(--ink)]" style={anim("tour-type", 3200 + i * 380, 420, "steps(14, end)")}>
                <span className={`grid h-3.5 w-3.5 flex-none place-items-center rounded-[3px] border ${d.veg ? "border-[#2e7d32]" : "border-[#b3261e]"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${d.veg ? "bg-[#2e7d32]" : "bg-[#b3261e]"}`} />
                </span>
                {d.n}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <span
        className="absolute left-1/2 top-[476px] z-30 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1f5e4a] px-3 py-1.5 text-[11px] font-medium text-white shadow-lg"
        style={anim("tour-pop", 5000, 450)}
      >
        <IconCheck className="h-3.5 w-3.5" /> Saved - every guest sees it now
      </span>
    </Screen>
  );
}

export type SceneDef = { id: string; caption: string; sub: string; ms: number; render: (base: Look, other: Look) => ReactNode };

/** The tour, in order. Scenes before the switch use the page's look; after it, the other one. */
export const SCENES: SceneDef[] = [
  { id: "invite", caption: "One link on WhatsApp", sub: "Guests tap it - no app store, no passwords, no OTP.", ms: 4200, render: (l) => <SceneInvite look={l} /> },
  { id: "doors", caption: "Palace doors open", sub: "Every guest is welcomed by their own name.", ms: 4600, render: (l) => <SceneDoors look={l} /> },
  { id: "home", caption: "Your names on every phone", sub: "A countdown, and what's happening right now.", ms: 4200, render: (l) => <SceneHome look={l} /> },
  { id: "plan", caption: "Every function in its own colours", sub: "Haldi, mehendi, sangeet - times, venues and maps.", ms: 4600, render: (l) => <ScenePlan look={l} /> },
  { id: "camera", caption: "Snap, and it's in the gallery", sub: "The built-in camera files each photo by function.", ms: 4400, render: (l) => <SceneCamera look={l} /> },
  { id: "gallery", caption: "A live gallery per function", sub: "Full quality, and the whole album in one tap.", ms: 4200, render: (l) => <SceneGallery look={l} /> },
  { id: "shagun", caption: "Shagun for their dreams", sub: "Straight to your UPI, with a progress bar per goal.", ms: 4600, render: (l) => <SceneShagun look={l} /> },
  { id: "chat", caption: "Chats and announcements", sub: "One place for the family, and every change.", ms: 4600, render: (l) => <SceneChat look={l} /> },
  { id: "story", caption: "Your story, told like a film", sub: "How you met, in photos that drift like a movie.", ms: 4800, render: (l) => <SceneStory look={l} /> },
  { id: "switch", caption: "Royal or Blossom", sub: "One tap changes the whole app for every guest.", ms: 4400, render: (l, o) => <SceneSwitch look={l} to={o} /> },
  { id: "curate", caption: "You curate it all", sub: "Add a function, a menu card - guests see it at once.", ms: 6200, render: (_, o) => <SceneCurate look={o} /> },
];
