import type { ReactNode } from "react";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { OpenOnPhoneQR } from "./OpenOnPhoneQR";
import { Mandala } from "@/components/motifs/Mandala";

/**
 * The app is mobile-only. On phones, children fill the screen.
 * On laptops/tablets (>=640px) the same UI renders inside a phone-sized
 * frame on a decorative backdrop; at >=900px a QR panel invites the
 * visitor to open it on their phone. No wide layouts exist anywhere.
 * Pure CSS switching (no JS), so there is no layout flash on load.
 */
export function MobileShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-stage">
      <aside
        className="desktop-only relative w-[300px] flex-col items-center text-center text-primary-ink"
        aria-label="Open on your phone"
      >
        <Mandala className="pointer-events-none absolute -top-24 h-[340px] w-[340px] text-gold-light opacity-[0.12] slow-spin" />
        <p className="font-royal text-sm tracking-[0.35em] text-gold-light">
          {APP_NAME.toUpperCase()}
        </p>
        <h1 className="mt-3 font-display text-4xl leading-tight italic">
          {APP_TAGLINE}
        </h1>
        <div className="my-8 h-px w-24 bg-gold-light/60" />
        <OpenOnPhoneQR />
        <p className="mt-5 max-w-[240px] text-sm leading-relaxed text-primary-ink/80">
          Made for your phone. Scan to open it there, with the camera and the
          live gallery.
        </p>
      </aside>

      <div className="app-frame paper">
        <div className="app-scroll">{children}</div>
      </div>
    </div>
  );
}
