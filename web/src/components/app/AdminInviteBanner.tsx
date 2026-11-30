"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { tr } from "@/lib/client/i18n";
import { Sheet, useToast } from "@/components/ui/kit";
import { IconCrown, IconChevronRight } from "@/components/motifs/Icons";

/**
 * Shown to a guest the owner chose as an admin. Admins need a confirmed email,
 * so they confirm one (code or link) and accept. Their name and photos stay.
 */
export function AdminInviteBanner() {
  const b = useBundle();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const couple = `${b.wedding.couple_one ?? ""} & ${b.wedding.couple_two ?? ""}`;

  async function finish(body: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/w/${b.wedding.id}/admin-invite`, { body });
      await b.refresh();
      toast(tr("You're an admin now. Welcome to the cockpit!"));
      router.push(`/w/${b.wedding.id}/admin`);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  // Came back from the email link (already confirmed): accept straight away.
  useEffect(() => {
    if (!b.me.admin_invited) return;
    api<{ user: { isAnonymous: boolean } | null }>("/api/me")
      .then((me) => {
        if (me.user && !me.user.isAnonymous) void finish({ step: "accept" });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.me.admin_invited]);

  // Confirmed through the link in another tab: carry on here.
  useEffect(() => {
    if (step !== "code") return;
    const onStorage = (e: StorageEvent) => e.key === "jh:auth-done" && void finish({ step: "accept" });
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function send() {
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError(tr("Please enter a valid email address."));
    setBusy(true);
    try {
      try {
        localStorage.setItem("jh:auth-return", `/w/${b.wedding.id}`);
        localStorage.removeItem("jh:auth-profile");
      } catch {}
      const r = await api<{ localCode?: string }>(`/api/w/${b.wedding.id}/admin-invite`, { body: { step: "email", email: email.trim().toLowerCase() } });
      setHint(r.localCode ? tr("Test mode: your code is {code}", { code: r.localCode }) : null);
      setStep("code");
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  if (!b.me.admin_invited) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="rise card-dark flex w-full items-center gap-3 p-4 text-left">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-gold-light/15 text-gold-light"><IconCrown className="h-6 w-6" /></span>
        <span className="flex-1">
          <span className="block font-display text-xl font-semibold text-primary-ink">{tr("You've been made an admin")}</span>
          <span className="text-sm text-primary-ink/80">{tr("Help {couple}'s family run the app. Confirm your email to start.", { couple })}</span>
        </span>
        <IconChevronRight className="h-5 w-5 text-gold-light" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={tr("Become an admin")}>
        {step === "email" ? (
          <>
            <p className="-mt-2 mb-4 text-ink-soft">{tr("Admins sign in with their email, so the wedding stays safe. Your name and photos stay just as they are.")}</p>
            <label className="label" htmlFor="ai-email">{tr("Your email")}</label>
            <input id="ai-email" className="input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block mt-4" disabled={busy} onClick={() => void send()}>{busy ? tr("Sending…") : tr("Send me a code")}</button>
          </>
        ) : (
          <>
            <p className="-mt-2 mb-4 text-ink-soft">{tr("We sent an email to {email}. Type the code from it, or just tap the link inside.", { email })}</p>
            {hint && <p className="mb-3 rounded-xl bg-gold-pale/60 px-3 py-2 text-sm text-ink">{hint}</p>}
            <label className="label" htmlFor="ai-code">{tr("Code")}</label>
            <input id="ai-code" className="input text-center text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block mt-4" disabled={busy || code.length < 6} onClick={() => void finish({ step: "code", email: email.trim().toLowerCase(), code })}>
              {busy ? tr("Confirming…") : tr("Confirm and become admin")}
            </button>
            <button className="btn btn-ghost btn-block mt-2" onClick={() => { setStep("email"); setCode(""); setError(null); }}>{tr("Use a different email")}</button>
          </>
        )}
      </Sheet>
    </>
  );
}
