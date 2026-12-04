"use client";

import { useEffect } from "react";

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
