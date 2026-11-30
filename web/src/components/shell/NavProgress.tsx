"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A thin gold bar at the top the moment a link is tapped, until the new screen
 * shows. Without it, a tap on a slow connection looks like nothing happened and
 * people tap again (or press Back), which then all play out late.
 */
export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setState("busy");
      // Never leave the bar hanging (e.g. a link that turns out not to navigate).
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 12000);
    };
    const onPop = () => setState("busy");
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    // The new screen is showing: finish the bar, then hide it.
    setState((s) => (s === "busy" ? "done" : s));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 350);
  }, [path, search]);

  if (state === "idle") return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]" aria-hidden="true">
      <div className={`nav-progress h-full bg-gradient-to-r from-gold-deep via-gold-light to-gold ${state === "done" ? "nav-progress-done" : ""}`} />
    </div>
  );
}
