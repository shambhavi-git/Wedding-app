"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** QR code of the current page, so a laptop visitor can continue on their phone. */
export function OpenOnPhoneQR() {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(window.location.href, {
      margin: 1,
      width: 360,
      errorCorrectionLevel: "M",
      color: { dark: "#2a080d", light: "#fff8ec" },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        // QR is a convenience; if it fails the panel still shows the text.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="rounded-2xl border border-gold-light/50 bg-surface p-3 shadow-xl">
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise
        <img src={dataUrl} alt="QR code to open this page on your phone" width={180} height={180} />
      ) : (
        <div className="h-[180px] w-[180px] animate-pulse rounded-lg bg-gold-light/30" />
      )}
    </div>
  );
}
