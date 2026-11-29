"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { APP_NAME } from "@/lib/brand";
import { Spinner } from "@/components/ui/kit";
import { Namaste } from "@/components/motifs/Namaste";

/** Where the laptop's "open on your phone" QR lands: signs this phone in and carries on. */
export default function Handoff({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ next: string }>("/api/auth/handoff", { method: "PUT", body: { code } })
      .then((r) => window.location.replace(r.next.startsWith("/") ? r.next : "/weddings"))
      .catch((e) => setError(friendly(e)));
  }, [code]);
  return (
    <main className="jaali flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="font-royal text-sm tracking-[0.42em] text-gold-light">{APP_NAME.toUpperCase()}</p>
      {error ? (
        <div className="paper mt-8 max-w-sm rounded-[28px] p-7 text-ink">
          <h1 className="title text-3xl">That code has expired</h1>
          <p className="mt-2 text-ink-soft">{error} Scan the QR on your laptop again, or sign in here.</p>
          <Link href="/signin" className="btn btn-primary btn-block mt-5">Sign in</Link>
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center text-primary-ink">
          <Namaste className="h-20 w-20 text-gold-light" />
          <p className="mt-4 font-display text-2xl">Opening on your phone…</p>
          <div className="mt-6"><Spinner className="h-10 w-10" /></div>
        </div>
      )}
    </main>
  );
}
