"use client";

import { tr } from "@/lib/client/i18n";
import { useEffect, useState, type ReactNode } from "react";
import { ArchFrame } from "@/components/motifs/Ornaments";
import { Mandala } from "@/components/motifs/Mandala";
import { Petals } from "@/components/motifs/Petals";
import { Namaste } from "@/components/motifs/Namaste";
import { FloralCorner } from "@/components/motifs/Blossom";

/** Two carved palace doors that swing open to reveal what's behind them. */
export function PalaceDoors({ open, children, behind }: { open: boolean; children?: ReactNode; behind: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-bg-deep" aria-live="polite">
      <div className="jaali absolute inset-0 flex flex-col items-center justify-center px-6 text-center">{behind}</div>
      {open && <Petals />}
      <div className={`absolute inset-y-0 left-0 w-1/2 border-r border-gold/60 bg-primary ${open ? "door-left" : ""}`} style={{ backfaceVisibility: "hidden" }}>
        <DoorPanel side="left" />
      </div>
      <div className={`absolute inset-y-0 right-0 w-1/2 border-l border-gold/60 bg-primary ${open ? "door-right" : ""}`} style={{ backfaceVisibility: "hidden" }}>
        <DoorPanel side="right" />
      </div>
      {!open && children && <div className="absolute inset-0 z-10">{children}</div>}
    </div>
  );
}

function DoorPanel({ side }: { side: "left" | "right" }) {
  return (
    <div className="door-panel relative flex h-full items-center justify-center overflow-hidden p-4">
      <ArchFrame className="h-[78%] w-full text-gold-light/70" />
      <Mandala className="royal-only absolute h-24 w-24 text-gold-light/60" />
      <FloralCorner flip={side === "right"} className={`blossom-only absolute bottom-0 h-40 w-40 ${side === "left" ? "left-0" : "right-0"}`} />
      <span className={`absolute top-1/2 h-16 w-2.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-gold-light to-gold-deep shadow-lg ${side === "left" ? "right-3" : "left-3"}`} />
    </div>
  );
}

/**
 * The welcome on every open: "स्वागत है" with folded hands and the guest's own name. Once per session,
 * skippable by tap, and instant for people who prefer reduced motion.
 */
export function WelcomeSplash({ name, couple, onDone }: { name: string; couple: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setOpen(true), reduce ? 0 : 450);
    const t2 = setTimeout(onDone, reduce ? 600 : 3100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);
  return (
    <button className="fixed inset-0 z-50 block w-full cursor-default text-left" onClick={onDone} aria-label="Continue">
      <PalaceDoors
        open={open}
        behind={
          <div className={open ? "fade" : "opacity-0"} style={{ animationDelay: "700ms" }}>
            <Namaste className="mx-auto mb-3 h-20 w-20 text-gold-light" />
            <p className="font-hindi text-4xl text-gold-light">स्वागत है</p>
            {name && <p className="script foil mt-2 text-5xl">{name}</p>}
            <p className="mt-4 font-display text-xl italic text-primary-ink/80">{tr("to the wedding of {couple}", { couple })}</p>
          </div>
        }
      />
    </button>
  );
}
