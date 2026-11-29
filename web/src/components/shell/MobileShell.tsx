import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { OpenOnPhoneQR } from "./OpenOnPhoneQR";
import { Mandala } from "@/components/motifs/Mandala";

/**
 * The app is made for phones. On phones it fills the screen; on laptops the
 * same app sits in a phone frame with an "open on your phone" QR beside it.
 * Pure CSS switching, so there is no layout flash.
 */
export function MobileShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-stage">
      <aside className="desktop-only relative w-[300px] flex-col items-center text-center text-primary-ink" aria-label="Open on your phone">
        <Mandala className="pointer-events-none absolute -top-24 h-[340px] w-[340px] text-gold-light opacity-[0.1] slow-spin" />
        <p className="font-royal text-sm tracking-[0.4em] text-gold-light">{APP_NAME.toUpperCase()}</p>
        <h2 className="foil mt-3 font-display text-4xl italic leading-tight">Best on your phone</h2>
        <div className="my-7 h-px w-24 bg-gold-light/50" />
        <OpenOnPhoneQR />
        <p className="mt-5 max-w-[250px] text-sm leading-relaxed text-primary-ink/75">
          Scan to open this page on your phone - with the camera, the live gallery and offline access.
        </p>
      </aside>
      <div className="app-frame paper">
        <div className="app-scroll">{children}</div>
      </div>
    </div>
  );
}
