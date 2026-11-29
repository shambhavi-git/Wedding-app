"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import QRCode from "qrcode";

/**
 * QR code of the current page, so a laptop visitor can continue on their phone.
 * For a signed-in host it carries a one-time code that signs the phone in too
 * (valid 3 minutes, so it is refreshed every 2.5 minutes while shown).
 */
export function OpenOnPhoneQR() {
  const path = usePathname();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [signsIn, setSignsIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Only when the laptop actually shows the frame (not on phones).
    if (!window.matchMedia("(min-width: 980px)").matches) return;
    async function draw() {
      const next = window.location.pathname + window.location.search;
      let target = window.location.href;
      let handoff = false;
      try {
        const res = await fetch("/api/auth/handoff", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ next }),
        });
        if (res.ok) {
          target = ((await res.json()) as { url: string }).url;
          handoff = true;
        }
      } catch {
        /* not a signed-in host, or offline: plain link */
      }
      try {
        const url = await QRCode.toDataURL(target, {
          margin: 1,
          width: 360,
          errorCorrectionLevel: "M",
          color: { dark: "#2a080d", light: "#fff8ec" },
        });
        if (!cancelled) {
          setDataUrl(url);
          setSignsIn(handoff);
        }
      } catch {
        /* QR is a convenience; the panel still shows the text */
      }
    }
    void draw();
    const t = setInterval(() => void draw(), 150_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [path]);

  return (
    <div className="flex flex-col items-center">
      <div className="rounded-2xl border border-gold-light/50 bg-surface p-3 shadow-xl">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise
          <img src={dataUrl} alt="QR code to open this page on your phone" width={180} height={180} />
        ) : (
          <div className="h-[180px] w-[180px] animate-pulse rounded-lg bg-gold-light/30" />
        )}
      </div>
      {signsIn && <p className="mt-3 text-xs text-gold-light">Signs your phone in too · works once</p>}
    </div>
  );
}
