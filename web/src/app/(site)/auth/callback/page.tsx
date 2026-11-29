"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { APP_NAME } from "@/lib/brand";
import { Spinner } from "@/components/ui/kit";
import { Namaste } from "@/components/motifs/Namaste";

/**
 * Where the sign-in email's link lands. Reads the tokens from the link, starts
 * the session, then returns to where sign-in began. The tab that sent the
 * email also notices and carries on by itself.
 */
export default function AuthCallback() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const access = hash.get("access_token");
    const refresh = hash.get("refresh_token");
    const err = hash.get("error_description") ?? query.get("error_description");
    if (err || !access || !refresh) {
      setError(err ? decodeURIComponent(err.replace(/\+/g, " ")) : "This sign-in link is incomplete or has already been used.");
      return;
    }
    let profile: unknown;
    let back = "/weddings";
    try {
      profile = JSON.parse(localStorage.getItem("jh:auth-profile") ?? "null") ?? undefined;
      back = localStorage.getItem("jh:auth-return") ?? back;
    } catch {}
    api("/api/auth/session", { body: { access_token: access, refresh_token: refresh, profile } })
      .then(() => {
        try {
          localStorage.removeItem("jh:auth-profile");
          localStorage.setItem("jh:auth-done", String(Date.now()));
        } catch {}
        window.history.replaceState(null, "", "/auth/callback");
        window.location.replace(back.startsWith("/") ? back : "/weddings");
      })
      .catch((e) => setError(friendly(e)));
  }, []);

  return (
    <main className="jaali flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="font-royal text-sm tracking-[0.42em] text-gold-light">{APP_NAME.toUpperCase()}</p>
      {error ? (
        <div className="paper mt-8 max-w-sm rounded-[28px] p-7 text-ink">
          <h1 className="title text-3xl">That link didn&apos;t work</h1>
          <p className="mt-2 text-ink-soft">{error} Links work once and for one hour - please ask for a new one.</p>
          <Link href="/signin" className="btn btn-primary btn-block mt-5">Sign in again</Link>
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center text-primary-ink">
          <Namaste className="h-20 w-20 text-gold-light" />
          <p className="mt-4 font-display text-2xl">Signing you in…</p>
          <div className="mt-6"><Spinner className="h-10 w-10" /></div>
        </div>
      )}
    </main>
  );
}
