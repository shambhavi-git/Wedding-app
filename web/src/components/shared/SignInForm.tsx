"use client";

import { useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { Field } from "@/components/ui/kit";
import { IconMail } from "@/components/motifs/Icons";

/**
 * Host sign-in with a one-time code sent by email. Collects name and phone at
 * sign-up (for the profile and payment receipts). Works for returning hosts too.
 */
export function SignInForm({ onDone, collectProfile = true, dark = false }: { onDone: () => void; collectProfile?: boolean; dark?: boolean }) {
  const [step, setStep] = useState<"details" | "code">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [quick, setQuick] = useState(false);
  const [google, setGoogle] = useState(false);

  // Testing mode: fill in the details used last time on this device.
  useEffect(() => {
    api<{ quickSignIn?: boolean; google?: boolean }>("/api/config")
      .then((c) => {
        setGoogle(Boolean(c.google));
        if (!c.quickSignIn) return;
        setQuick(true);
        try {
          const last = JSON.parse(localStorage.getItem("jh:test-signin") ?? "null") as { name?: string; email?: string; phone?: string } | null;
          if (last) {
            setName((v) => v || last.name || "");
            setEmail((v) => v || last.email || "");
            setPhone((v) => v || last.phone || "");
          }
        } catch {}
      })
      .catch(() => {});
  }, []);

  // Signed in through the email link in another tab: carry on here too.
  useEffect(() => {
    if (step !== "code") return;
    const onStorage = (e: StorageEvent) => e.key === "jh:auth-done" && onDone();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [step, onDone]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const e164 = (p: string) => {
    const d = p.replace(/[^\d+]/g, "");
    if (!d) return "";
    if (d.startsWith("+")) return d;
    if (d.length === 10) return "+91" + d;
    if (d.length === 12 && d.startsWith("91")) return "+" + d;
    return d;
  };

  async function send() {
    setError(null);
    if (collectProfile && name.trim().length < 2) return setError("Please enter your full name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Please enter a valid email address.");
    if (collectProfile && phone && !/^\+[1-9]\d{6,14}$/.test(e164(phone))) return setError("Please enter a valid mobile number.");
    setBusy(true);
    try {
      try {
        localStorage.setItem("jh:auth-return", window.location.pathname + window.location.search);
        if (collectProfile) localStorage.setItem("jh:auth-profile", JSON.stringify({ fullName: name.trim(), email: email.trim().toLowerCase(), phone: e164(phone) }));
        else localStorage.removeItem("jh:auth-profile");
      } catch {}
      const r = await api<{ localCode?: string; quick?: boolean }>("/api/auth/otp", { body: { email: email.trim().toLowerCase() } });
      if (r.quick) {
        try {
          localStorage.setItem("jh:test-signin", JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase(), phone }));
        } catch {}
        setCode("123456");
        setHint("Testing mode: no email is sent. Any 6 digits work - just tap Continue.");
      } else setHint(r.localCode ? `Test mode: your code is ${r.localCode}` : null);
      setStep("code");
      setResendIn(45);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError(null);
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from your email.");
    setBusy(true);
    try {
      await api("/api/auth/verify", {
        body: {
          email: email.trim().toLowerCase(),
          code,
          profile: collectProfile ? { fullName: name.trim(), email: email.trim().toLowerCase(), phone: e164(phone) } : undefined,
        },
      });
      onDone();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  }

  const label = dark ? "field-label !text-gold-light" : "field-label";
  // The form sets its own text colour, so it never inherits a light colour from
  // a dark (maroon/mauve) page around the card it sits on.
  const tone = dark ? "text-primary-ink" : "text-ink";
  if (step === "code")
    return (
      <form
        className={tone}
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        {!quick && (
        <div className={`mb-5 flex items-start gap-3 rounded-2xl p-4 ${dark ? "bg-white/5 ring-1 ring-gold-light/25" : "bg-gold-pale/50 ring-1 ring-line-soft"}`}>
          <IconMail className={`mt-0.5 h-5 w-5 flex-none ${dark ? "text-gold-light" : "text-gold-deep"}`} />
          <p className={`min-w-0 text-[15px] leading-relaxed ${dark ? "text-primary-ink/90" : "text-ink"}`}>
            We&apos;ve emailed <strong className={`break-all font-semibold ${dark ? "text-gold-light" : "text-primary"}`}>{email}</strong>. Tap the sign-in link in it - or, if it shows a 6-digit code, type it below. It may take a minute; check Promotions or Spam too.
          </p>
        </div>
        )}
        {hint && <p className={`mb-3 rounded-xl px-3 py-2 text-sm ${dark ? "bg-white/10 text-primary-ink" : "bg-accent/12 text-ink ring-1 ring-accent/25"}`}>{hint}</p>}
        <label className={label} htmlFor="otp">Your code</label>
        <input
          id="otp"
          className="input input-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          autoFocus
        />
        {error && <p className={`mt-2 text-sm ${dark ? "text-[#ffb4b4]" : "text-danger"}`} role="alert">{error}</p>}
        <button className="btn btn-primary btn-block mt-5" disabled={busy || code.length !== 6}>
          {busy ? "Checking…" : "Continue"}
        </button>
        <div className="mt-4 flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
          <button type="button" className={dark ? "text-gold-light" : "text-primary"} onClick={() => setStep("details")}>
            Change email
          </button>
          <button type="button" disabled={resendIn > 0 || busy} className={`${dark ? "text-gold-light" : "text-primary"} disabled:opacity-50`} onClick={() => void send()}>
            {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
          </button>
        </div>
      </form>
    );

  return (
    <form
      className={tone}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {google && (
        <>
          <p className="mb-4 mt-3 flex items-center gap-3 text-xs text-ink-soft"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></p>
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => {
              try {
                localStorage.setItem("jh:auth-return", window.location.pathname + window.location.search);
                localStorage.removeItem("jh:auth-profile");
              } catch {}
              window.location.assign("/api/auth/google");
            }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4z" />
              <path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3C3.7 21.5 7.6 24 12 24z" />
              <path fill="#FBBC05" d="M5.6 14.7a7.2 7.2 0 0 1 0-4.6v-3H1.8a12 12 0 0 0 0 10.6l3.8-3z" />
              <path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.4 1.7l3.3-3.3C17.7 1.2 15.1 0 12 0 7.6 0 3.7 2.5 1.8 6.1l3.8 3c.9-2.7 3.4-4.3 6.4-4.3z" />
            </svg>
            Continue with Google
          </button>
        </>
      )}
      {collectProfile && (
        <Field label="Your full name">
          {(id) => <input id={id} className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Asha Sharma" />}
        </Field>
      )}
      <Field label="Email" hint={collectProfile ? "We'll send your sign-in code here, and your receipt." : undefined}>
        {(id) => <input id={id} className="input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />}
      </Field>
      {collectProfile && (
        <Field label="Mobile number" hint="For your receipt and if we need to reach you on the wedding days.">
          {(id) => (
            <div className="flex gap-2">
              <span className="input flex !w-auto flex-none items-center !px-3.5 text-ink-soft">+91</span>
              <input id={id} className="input" type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
            </div>
          )}
        </Field>
      )}
      {error && <p className="mb-3 text-sm text-danger" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block mt-2" disabled={busy}>
        {busy ? "Sending…" : "Send my code"}
      </button>
    </form>
  );
}
