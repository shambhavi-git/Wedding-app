"use client";

import { useEffect, useState } from "react";

/**
 * Home-screen install. Android/Chrome offers a real install prompt; iPhone
 * Safari needs Share -> Add to Home Screen; in-app browsers (WhatsApp,
 * Instagram) can't install, so we ask the guest to open the link in their
 * browser first.
 */
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: BIPEvent | null = null;
const subs = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    subs.forEach((s) => s());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    try {
      localStorage.setItem("jh:installed", "1");
    } catch {}
    subs.forEach((s) => s());
  });
}

export type InstallMode = "installed" | "prompt" | "ios" | "inapp" | "manual";

export function detectMode(): InstallMode {
  if (typeof window === "undefined") return "manual";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|Twitter/i.test(ua)) return "inapp";
  if (deferred) return "prompt";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "manual";
}

export function useInstall() {
  const [mode, setMode] = useState<InstallMode>("manual");
  useEffect(() => {
    const update = () => setMode(detectMode());
    update();
    subs.add(update);
    return () => {
      subs.delete(update);
    };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    setMode(detectMode());
    return outcome === "accepted";
  };
  return { mode, install };
}

export const isStandalone = () => detectMode() === "installed";
