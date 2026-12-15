"use client";

import { createPortal } from "react-dom";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Mandala } from "@/components/motifs/Mandala";
import { LotusDivider } from "@/components/motifs/Ornaments";
import { IconCheck, IconChevronLeft, IconInfo, IconX } from "@/components/motifs/Icons";
import { countdown } from "@/lib/client/format";
import { tr } from "@/lib/client/i18n";
import { useBackClose } from "@/lib/client/backClose";

/* ---------------------------------------------------------------- spinner */

export function Spinner({ className = "h-10 w-10", label }: { className?: string; label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <Mandala className={`${className} text-gold`} style={{ animation: "slow-spin 6s linear infinite" }} />
      {label && <p className="font-display text-lg italic text-ink-soft">{label}</p>}
      <span className="sr-only">{label ?? "Loading"}</span>
    </div>
  );
}

export function FullScreenLoader({ label = "Preparing…" }: { label?: string }) {
  return (
    <div className="paper flex min-h-dvh items-center justify-center sm:min-h-full">
      <Spinner className="h-16 w-16" label={label} />
    </div>
  );
}

/* ---------------------------------------------------------------- toast */

type Toast = { id: number; text: string; tone: "ok" | "info" | "error" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 5200 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 top-[max(env(safe-area-inset-top),14px)] z-[70] flex flex-col items-center gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`scale-in pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-2xl px-4 py-3 text-[15px] shadow-xl ${
              t.tone === "error" ? "bg-danger text-white" : "card-dark"
            }`}
          >
            {t.tone === "ok" ? <IconCheck className="mt-0.5 h-5 w-5 flex-none text-gold-light" /> : <IconInfo className="mt-0.5 h-5 w-5 flex-none" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ---------------------------------------------------------------- sheet */

export function Sheet({
  open,
  onClose,
  title,
  children,
  dark = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  dark?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useBackClose(open, onClose);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  // Rendered at the top of the app (inside the phone frame on laptops), so no
  // screen layer or the tab bar can ever sit on top of it.
  const host = typeof document !== "undefined" ? (document.querySelector(".app-frame") ?? document.body) : null;
  if (!host) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="backdrop absolute inset-0 bg-bg-deeper/55 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={`sheet relative max-h-[88dvh] overflow-y-auto rounded-t-[30px] px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 outline-none sm:max-h-[86%] ${
          dark ? "jaali text-primary-ink" : "paper"
        }`}
        style={{ boxShadow: "0 -1px 0 var(--line), 0 -20px 50px -20px rgb(42 6 16 / 0.6)" }}
      >
        <div className={`mx-auto mb-3 h-1.5 w-11 rounded-full ${dark ? "bg-gold-light/40" : "bg-gold/30"}`} />
        {title && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className={`font-display text-[26px] font-semibold leading-tight ${dark ? "text-gold-light" : "text-primary"}`}>{title}</h2>
            <button onClick={onClose} aria-label="Close" className={`grid h-10 w-10 place-items-center rounded-full ${dark ? "bg-white/10" : "bg-surface shadow-sm"}`}>
              <IconX className="h-5 w-5" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>,
    host,
  );
}

/* ---------------------------------------------------------------- confirm */

export function useConfirm() {
  const [state, setState] = useState<{ title: string; body?: string; action: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirm = (o: { title: string; body?: string; action: string; danger?: boolean }) =>
    new Promise<boolean>((resolve) => setState({ ...o, resolve }));
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const node = (
    <Sheet open={Boolean(state)} onClose={() => close(false)} title={state?.title}>
      {state?.body && <p className="-mt-1 mb-5 text-ink-soft">{state.body}</p>}
      <div className="flex flex-col gap-2.5">
        <button className={`btn btn-block ${state?.danger ? "btn-danger" : "btn-primary"}`} onClick={() => close(true)}>
          {state?.action}
        </button>
        <button className="btn btn-ghost btn-block" onClick={() => close(false)}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
  return { confirm, node };
}

/* ---------------------------------------------------------------- fields */

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children(id)}
      {error ? <p className="mt-1.5 text-sm text-danger">{error}</p> : hint ? <p className="mt-1.5 text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!checked)} />;
}

/* ---------------------------------------------------------------- headers */

export function BackHeader({ title, kicker, back, right }: { title: string; kicker?: string; back?: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <header className="safe-top sticky top-0 z-20 bg-gradient-to-b from-bg via-bg/95 to-bg/0 px-4 pb-3">
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => (back ? router.push(back) : router.back())}
          aria-label="Back"
          className="grid h-11 w-11 flex-none place-items-center rounded-full bg-surface shadow-sm ring-1 ring-line-soft active:scale-95"
        >
          <IconChevronLeft className="h-5 w-5 text-primary" />
        </button>
        <div className="min-w-0 flex-1">
          {kicker && <p className="kicker truncate">{kicker}</p>}
          <h1 className="title truncate text-[26px]">{title}</h1>
        </div>
        {right}
      </div>
    </header>
  );
}

export function SectionTitle({ kicker, title, className = "" }: { kicker?: string; title: string; className?: string }) {
  return (
    <div className={`text-center ${className}`}>
      {kicker && <p className="kicker">{kicker}</p>}
      <h2 className="title mt-1 text-[32px]">{title}</h2>
      <LotusDivider className="mx-auto mt-2 h-5 w-40 text-gold" />
    </div>
  );
}

/* ---------------------------------------------------------------- empty state */

export function Empty({ title, body, action, icon }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card-royal fade mx-auto flex flex-col items-center px-6 py-10 text-center">
      <div className="relative mb-4 grid h-20 w-20 place-items-center">
        <Mandala className="absolute inset-0 text-gold/35 slow-spin" />
        <div className="relative text-primary">{icon}</div>
      </div>
      <h3 className="font-display text-2xl font-semibold text-primary">{title}</h3>
      {body && <p className="mt-2 max-w-xs text-[15px] text-ink-soft">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- motifs */

export function Diya({ className = "h-14 w-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="diya-glow" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#ffd98a" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="diya-body" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#c99a45" />
          <stop offset="1" stopColor="#7e5a1d" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="22" r="20" fill="url(#diya-glow)" className="glow" />
      <path className="flame" d="M32 8c5 7 6 12 0 18-6-6-5-11 0-18Z" fill="#ffb02e" />
      <path className="flame" d="M32 14c2.5 3.5 3 6 0 9-3-3-2.5-5.5 0-9Z" fill="#fff3c4" />
      <path d="M8 34c6 12 42 12 48 0-8 4-40 4-48 0Z" fill="url(#diya-body)" />
      <path d="M14 38c4 8 32 8 36 0" fill="none" stroke="#f3e2b8" strokeOpacity=".5" />
      <path d="M26 46h12l-2 6h-8Z" fill="#7e5a1d" />
    </svg>
  );
}

/** A burst of marigold petals for celebrations (payment done, joined). */
export function PetalBurst({ count = 26 }: { count?: number }) {
  const pieces = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const r = 120 + ((i * 37) % 90);
    return { bx: Math.cos(a) * r, by: Math.sin(a) * r - 40, br: (i * 53) % 360, d: (i % 5) * 40, s: 9 + (i % 4) * 3, gold: i % 3 === 0 };
  });
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden="true">
      {pieces.map((p, i) => (
        <svg
          key={i}
          viewBox="0 0 20 20"
          width={p.s}
          height={p.s}
          className="absolute"
          style={{ animation: `burst 1.6s cubic-bezier(.2,.8,.3,1) ${p.d}ms forwards`, "--bx": `${p.bx}px`, "--by": `${p.by}px`, "--br": `${p.br}deg` } as React.CSSProperties}
        >
          <path d="M10 1 C16 5 17 12 10 19 C3 12 4 5 10 1 Z" fill={p.gold ? "var(--gold-light)" : "var(--petal)"} />
        </svg>
      ))}
    </div>
  );
}

/**
 * The couple's initials inside a turning mandala. When the couple uploaded the
 * initials designed for their invitation (src), those are shown instead.
 */
export function Monogram({ a, b, src, className = "h-28 w-28", light = false }: { a?: string | null; b?: string | null; src?: string | null; className?: string; light?: boolean }) {
  const i1 = (a ?? "").trim().charAt(0).toUpperCase();
  const i2 = (b ?? "").trim().charAt(0).toUpperCase();
  return (
    <div className={`relative grid place-items-center ${className}`}>
      <Mandala className={`absolute inset-0 ${light ? "text-gold-light/60" : "text-gold/50"} slow-spin`} />
      <div className={`absolute inset-[18%] rounded-full ${light ? "bg-bg-deep/70 ring-1 ring-gold-light/50" : "bg-surface ring-1 ring-line"}`} />
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`${a ?? ""} & ${b ?? ""}`} className="relative h-[52%] w-[52%] object-contain" draggable={false} />
      ) : (
      // The letters scale with the monogram itself (container width), not the screen, so they stay inside the ring at any size.
      <div className="absolute inset-0 grid place-items-center [container-type:inline-size]">
        <p className="script foil relative whitespace-nowrap text-[24cqw] leading-none">
          {i1}
          <span className="mx-[0.5cqw] text-[0.7em]">&amp;</span>
          {i2}
        </p>
      </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- countdown */

export function Countdown({ to, light = false }: { to: Date; light?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <div className="h-[72px]" />;
  const c = countdown(to, now);
  if (!c) return null;
  const cell = (n: number, l: string) => (
    <div className={`flex min-w-[74px] flex-col items-center rounded-2xl px-3 py-2 ${light ? "bg-white/8 ring-1 ring-gold-light/30" : "bg-surface ring-1 ring-line-soft"}`}>
      <span className={`font-display text-3xl font-semibold leading-none ${light ? "text-gold-light" : "text-primary"}`}>{n}</span>
      <span className={`mt-1 font-royal text-[10px] tracking-[0.25em] ${light ? "text-primary-ink/70" : "text-ink-soft"}`}>{l}</span>
    </div>
  );
  return (
    <div className="flex justify-center gap-2.5" aria-label={`${c.days} days ${c.hours} hours ${c.minutes} minutes to go`}>
      {cell(c.days, tr(c.days === 1 ? "DAY" : "DAYS"))}
      {cell(c.hours, tr("HOURS"))}
      {cell(c.minutes, tr("MINUTES"))}
    </div>
  );
}

/* ---------------------------------------------------------------- QR */

export function QR({ value, size = 220, dark = "#3f0a14", light = "#fffaf1" }: { value: string; size?: number; dark?: string; light?: string }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    let alive = true;
    import("qrcode").then((q) =>
      q.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark, light } }).then((s) => alive && setSvg(s)),
    );
    return () => {
      alive = false;
    };
  }, [value, dark, light]);
  return (
    <div
      role="img"
      aria-label="QR code"
      style={{ width: size, height: size }}
      className="overflow-hidden rounded-2xl [&>svg]:h-full [&>svg]:w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/* ---------------------------------------------------------------- rows */

export function RowLink({ href, icon, title, subtitle, right, onClick }: { href?: string; icon?: ReactNode; title: string; subtitle?: ReactNode; right?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      {icon && <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-gold-pale/60 text-primary ring-1 ring-line-soft">{icon}</span>}
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-display text-[19px] font-semibold leading-tight text-ink">{title}</span>
        {subtitle && <span className="mt-0.5 block text-sm text-ink-soft">{subtitle}</span>}
      </span>
      {right}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3.5 active:bg-gold-pale/30 transition-colors";
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

export function OfflineBanner({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="mx-4 mb-3 flex items-center gap-2 rounded-2xl bg-gold-pale/70 px-4 py-2.5 text-sm text-ink ring-1 ring-line" role="status">
      <IconInfo className="h-4 w-4 flex-none text-gold-deep" />
      No signal - showing what&apos;s saved on your phone.
    </div>
  );
}
