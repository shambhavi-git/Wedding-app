"use client";

import { useEffect, useState } from "react";

/**
 * The couple's look. "rajputana" (royal maroon and gold) is the default;
 * "blossom" is the soft watercolour look. It is applied to the whole page as
 * <html data-theme="blossom">, which swaps the colour tokens in globals.css.
 */
export type Look = "royal" | "blossom";
export const lookOf = (theme: string | null | undefined): Look => (theme === "blossom" ? "blossom" : "royal");

/** Apply a wedding's look while this screen is open; back to royal on leaving. */
export function useApplyLook(theme: string | null | undefined) {
  const look = lookOf(theme);
  useEffect(() => {
    const el = document.documentElement;
    if (look === "blossom") el.dataset.theme = "blossom";
    else delete el.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", look === "blossom" ? "#7c6177" : "#3f0a14");
    return () => {
      delete el.dataset.theme;
      if (meta && before) meta.setAttribute("content", before);
    };
  }, [look]);
  return look;
}

/* ------------------------------------------------------------------ device look
   On the public website a visitor picks a look once; it is remembered on this
   device and applied to the site pages and to the wedding they create. Inside a
   wedding, the couple's own choice (useApplyLook above) always wins. */

export const LOOK_KEY = "jh:look";
const LOOK_EVENT = "jh:look-change";
const THEME_COLORS: Record<Look, string> = { royal: "#3f0a14", blossom: "#7c6177" };

/** The look picked on this device, or null if the visitor hasn't chosen yet. */
export function readDeviceLook(): Look | null {
  try {
    const v = localStorage.getItem(LOOK_KEY);
    return v === "blossom" || v === "royal" ? v : null;
  } catch {
    return null;
  }
}

/** The wedding `theme` column value for a look. */
export const themeOfLook = (look: Look) => (look === "blossom" ? "blossom" : "rajputana");

/** Paint a look on the page: <html>, the site wrapper and the browser bar colour. */
export function paintLook(look: Look) {
  const targets = [document.documentElement, document.getElementById("jh-site")];
  for (const el of targets) {
    if (!el) continue;
    if (look === "blossom") el.dataset.theme = "blossom";
    else delete el.dataset.theme;
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[look]);
}

/** Remember a look on this device and repaint every listener. */
export function saveDeviceLook(look: Look) {
  try {
    localStorage.setItem(LOOK_KEY, look);
  } catch {}
  window.dispatchEvent(new CustomEvent(LOOK_EVENT, { detail: look }));
}

/** The device look as React state (null until known / not chosen), kept in sync across tabs. */
export function useDeviceLook(): Look | null {
  const [look, setLook] = useState<Look | null>(null);
  useEffect(() => {
    setLook(readDeviceLook());
    const onChange = () => setLook(readDeviceLook());
    const onStorage = (e: StorageEvent) => e.key === LOOK_KEY && onChange();
    window.addEventListener(LOOK_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(LOOK_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return look;
}

