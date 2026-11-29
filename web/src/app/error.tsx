"use client";

import { useEffect } from "react";
import { Mandala } from "@/components/motifs/Mandala";

/** Graceful fallback if a screen fails: never a bare browser error page. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="jaali flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Mandala className="h-24 w-24 text-gold-light/60 slow-spin" />
      <h1 className="mt-6 font-display text-4xl font-semibold text-primary-ink">A small hiccup</h1>
      <p className="mt-2 max-w-xs text-primary-ink/80">Something didn&apos;t load as it should. Your photos and details are safe.</p>
      <div className="mt-8 flex gap-3">
        <button className="btn btn-gold" onClick={reset}>Try again</button>
        <button className="btn btn-ghost-light" onClick={() => window.location.reload()}>Reload</button>
      </div>
    </main>
  );
}
