"use client";

import type { CSSProperties } from "react";
import type { FnLook, Motif } from "@/lib/client/functionLook";
import { MarigoldToran } from "@/components/motifs/Ornaments";

/**
 * The moving motif behind a function's banner. Few elements, transform and
 * opacity only (smooth on budget phones), and still when the phone asks for
 * reduced motion.
 */
const SPOTS = [
  { x: 8, d: 0 }, { x: 22, d: 1.6 }, { x: 37, d: 0.7 }, { x: 52, d: 2.3 }, { x: 66, d: 1.1 }, { x: 80, d: 2.8 }, { x: 92, d: 0.4 },
];

const NOTE_SPOTS = [{ x: 72, d: 0 }, { x: 80, d: 1.6 }, { x: 88, d: 0.7 }, { x: 94, d: 2.3 }];

export function FunctionArt({ look, className = "" }: { look: FnLook; className?: string }) {
  return (
    <div className={`fn-art pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true" style={{ "--fn-glow": look.glow } as CSSProperties}>
      <Art motif={look.motif} />
    </div>
  );
}

function Art({ motif }: { motif: Motif }) {
  switch (motif) {
    case "turmeric":
      return (
        <>
          {[{ l: "-8%", t: "-20%", s: 150 }, { l: "62%", t: "40%", s: 190 }, { l: "30%", t: "70%", s: 110 }].map((b, i) => (
            <span key={i} className="fn-splash absolute rounded-full" style={{ left: b.l, top: b.t, width: b.s, height: b.s, animationDelay: `${i * 1.3}s` }} />
          ))}
          {SPOTS.map((p, i) => (
            <span key={i} className="fn-fall absolute top-0 h-2.5 w-2.5 rounded-[60%_40%_60%_40%] bg-[#ffd23f]" style={{ left: `${p.x}%`, animationDelay: `${p.d}s` }} />
          ))}
        </>
      );
    case "marigold":
      return (
        <>
          <MarigoldToran className="fn-swing absolute inset-x-0 -top-1 aspect-[13/2] w-full" />
          <svg className="absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden="true">
            <defs>
              <pattern id="paisley" width="46" height="46" patternUnits="userSpaceOnUse">
                <path d="M23 6c8 0 12 7 9 14-2 6-9 8-12 15-2-7 0-13 5-16-6 0-9-6-6-10 1-2 2-3 4-3z" fill="none" stroke="#f7d27a" strokeWidth="1.2" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#paisley)" />
          </svg>
        </>
      );
    case "notes":
      return (
        <>
          {/* Only in the right third and see-through, so the notes never float over the words. */}
          {NOTE_SPOTS.map((p, i) => (
            <span key={i} className="fn-rise absolute bottom-0 font-display text-2xl text-[var(--fn-glow)] opacity-50" style={{ left: `${p.x}%`, animationDelay: `${p.d}s` }}>
              {i % 2 ? "♪" : "♫"}
            </span>
          ))}
          <Twinkles />
        </>
      );
    case "bubbles":
      return (
        <>
          {SPOTS.map((p, i) => (
            <span key={i} className="fn-rise absolute bottom-0 rounded-full border border-[var(--fn-glow)]/70" style={{ left: `${p.x}%`, width: 6 + (i % 3) * 4, height: 6 + (i % 3) * 4, animationDelay: `${p.d}s` }} />
          ))}
        </>
      );
    case "flame":
      return (
        <>
          <span className="fn-glow absolute bottom-[-30%] left-1/2 h-48 w-48 -translate-x-1/2 rounded-full" />
          {SPOTS.slice(0, 5).map((p, i) => (
            <span key={i} className="fn-ember absolute bottom-2 h-1.5 w-1.5 rounded-full bg-[var(--fn-glow)]" style={{ left: `${30 + p.x * 0.4}%`, animationDelay: `${p.d}s` }} />
          ))}
        </>
      );
    case "stars":
      return <Twinkles many />;
    case "rings":
      return (
        <>
          <svg viewBox="0 0 60 40" className="fn-float absolute right-4 top-4 h-14 w-20 text-[var(--fn-glow)]" aria-hidden="true">
            <circle cx="22" cy="22" r="13" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <circle cx="38" cy="22" r="13" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M22 9l3-5h-6z" fill="currentColor" />
          </svg>
          <Twinkles />
        </>
      );
    case "diya":
      return (
        <>
          <span className="fn-glow absolute right-6 top-6 h-24 w-24 rounded-full" />
          <svg viewBox="0 0 40 40" className="absolute right-10 top-8 h-14 w-14" aria-hidden="true">
            <path className="flame" d="M20 6c4 6 5 10 0 15-5-5-4-9 0-15z" fill="#ffd25a" />
            <path d="M8 26h24c-2 6-7 8-12 8s-10-2-12-8z" fill="#c9852f" />
          </svg>
        </>
      );
    case "petals":
    default:
      return (
        <>
          {SPOTS.map((p, i) => (
            <span key={i} className="fn-fall absolute top-0 h-3 w-2 rounded-[100%_0] bg-[#ffb3a7]" style={{ left: `${p.x}%`, animationDelay: `${p.d}s` }} />
          ))}
        </>
      );
  }
}

function Twinkles({ many = false }: { many?: boolean }) {
  const pts = many
    ? [[10, 20], [25, 60], [40, 15], [55, 45], [70, 25], [85, 65], [92, 12], [18, 80], [62, 78]]
    : [[12, 25], [45, 18], [78, 30], [88, 70], [30, 72]];
  return (
    <>
      {pts.map(([x, y], i) => (
        <span key={i} className="fn-twinkle absolute h-1.5 w-1.5 rounded-full bg-[var(--fn-glow)]" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i * 0.45) % 2.4}s` }} />
      ))}
    </>
  );
}
