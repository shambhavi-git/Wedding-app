"use client";

import { useCallback, useSyncExternalStore } from "react";
import { HI } from "./hi";

/**
 * Guest app language (English or Hindi), chosen per phone and remembered.
 * Strings are written in English in the code and looked up in the Hindi
 * dictionary (./hi.ts); anything not translated yet stays in English.
 */
export type Lang = "en" | "hi";
const KEY = "jh:lang";
const listeners = new Set<() => void>();
let current: Lang | null = null;

function read(): Lang {
  if (current) return current;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "hi" || saved === "en") {
      document.documentElement.lang = saved;
      return (current = saved);
    }
  } catch {
    /* private mode */
  }
  return (current = "en");
}

export function getLang(): Lang {
  return typeof window === "undefined" ? "en" : read();
}

export function setLang(l: Lang) {
  current = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  if (typeof document !== "undefined") document.documentElement.lang = l === "hi" ? "hi" : "en";
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** Fill {name} placeholders. */
function fill(s: string, vars?: Record<string, string | number>) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** Translate outside React (toasts, confirm texts built in handlers). */
export function tr(en: string, vars?: Record<string, string | number>) {
  return fill(getLang() === "hi" ? (HI[en] ?? en) : en, vars);
}

/** In components: const { t, lang, setLang } = useT(); t("Itinerary") */
export function useT() {
  const lang = useSyncExternalStore(subscribe, getLang, () => "en" as Lang);
  const t = useCallback((en: string, vars?: Record<string, string | number>) => fill(lang === "hi" ? (HI[en] ?? en) : en, vars), [lang]);
  return { t, lang, setLang };
}

/** "3 photos" / "3 फ़ोटो" */
export function plural(lang: Lang, n: number, one: string, many = one + "s") {
  const word = lang === "hi" ? (HI[n === 1 ? one : many] ?? HI[one] ?? (n === 1 ? one : many)) : n === 1 ? one : many;
  return `${n.toLocaleString("en-IN")} ${word}`;
}
