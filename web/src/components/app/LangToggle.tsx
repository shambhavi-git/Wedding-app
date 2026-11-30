"use client";

import { useT } from "@/lib/client/i18n";

/** English / हिंदी switch, remembered on this phone. */
export function LangToggle({ dark = false }: { dark?: boolean }) {
  const { lang, setLang } = useT();
  return (
    <div
      role="group"
      aria-label="Language / भाषा"
      className={`flex overflow-hidden rounded-full text-[13px] ring-1 ${dark ? "bg-black/25 ring-gold-light/40" : "bg-surface/90 ring-line shadow-sm"}`}
    >
      {(["en", "hi"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`px-3 py-1.5 leading-none ${l === "hi" ? "font-hindi" : ""} ${
            lang === l ? (dark ? "bg-gold-light text-bg-deeper" : "bg-primary text-gold-light") : dark ? "text-primary-ink" : "text-ink-soft"
          }`}
        >
          {l === "en" ? "English" : "हिंदी"}
        </button>
      ))}
    </div>
  );
}
