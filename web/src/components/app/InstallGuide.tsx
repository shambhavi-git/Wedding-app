"use client";

import { useInstall } from "@/lib/client/install";
import { useState } from "react";
import { Sheet, useToast } from "@/components/ui/kit";
import { useT } from "@/lib/client/i18n";
import { IconPlus, IconShare, IconCheck } from "@/components/motifs/Icons";

/**
 * "Add to Home Screen" guidance that fits the guest's phone: a one-tap install
 * on Android, illustrated steps on iPhone, and "open in your browser" for
 * links opened inside WhatsApp or Instagram.
 */
export function InstallGuide({ open, onClose, couple }: { open: boolean; onClose: () => void; couple: string }) {
  const { mode, install } = useInstall();
  const toast = useToast();
  const [pointer, setPointer] = useState(false);
  const { t, lang } = useT();
  const hi = lang === "hi";
  if (pointer)
    return (
      <button className="fixed inset-0 z-[80] block w-full bg-bg-deeper/80 text-left backdrop-blur-[1px]" onClick={() => { setPointer(false); onClose(); }} aria-label="Close">
        <div className="absolute inset-x-6 bottom-36 text-center text-primary-ink">
          <p className="font-display text-3xl font-semibold text-gold-light">{hi ? "नीचे Share दबाएँ" : "Tap Share below"}</p>
          <p className="mt-2 text-lg">{hi ? <>फिर <strong>Add to Home Screen</strong> चुनें, फिर <strong>Add</strong>.</> : <>then choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</>}</p>
          <p className="mt-4 text-sm text-primary-ink/70">{hi ? "हो जाने पर कहीं भी दबाएँ" : "Tap anywhere when you're done"}</p>
        </div>
        <svg viewBox="0 0 40 80" className="install-arrow absolute bottom-6 left-1/2 h-24 w-12 -translate-x-1/2 text-gold-light" aria-hidden="true">
          <path d="M20 4v62M6 52l14 16 14-16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    );
  return (
    <Sheet open={open} onClose={onClose} title={t("Keep it on your home screen")}>
      <p className="-mt-2 mb-5 text-ink-soft">
        {t("Open {couple}'s wedding in one tap - like an app. No download, nothing to sign up for.", { couple })}
      </p>
      {mode === "installed" && (
        <div className="flex items-center gap-3 rounded-2xl bg-accent/10 p-4 text-accent"><IconCheck className="h-5 w-5" /> {t("It's already on your home screen.")}</div>
      )}
      {mode === "prompt" && (
        <button
          className="btn btn-primary btn-block"
          onClick={async () => {
            if (await install()) {
              toast(t("Added to your home screen"));
              onClose();
            }
          }}
        >
          <IconPlus className="h-5 w-5" /> {t("Add to home screen")}
        </button>
      )}
      {mode === "ios" && (
        <>
          <ol className="space-y-3">
            {hi ? (
              <>
                <Step n={1}>Safari में नीचे <IconShare className="mx-1 inline h-5 w-5 align-[-4px] text-primary" /> <strong>Share</strong> बटन दबाएँ।</Step>
                <Step n={2}>नीचे जाकर <strong>Add to Home Screen</strong> दबाएँ।</Step>
                <Step n={3}><strong>Add</strong> दबाएँ। अब शादी आपकी होम स्क्रीन पर है।</Step>
              </>
            ) : (
              <>
                <Step n={1}>Tap the <IconShare className="mx-1 inline h-5 w-5 align-[-4px] text-primary" /> <strong>Share</strong> button at the bottom of Safari.</Step>
                <Step n={2}>Scroll and tap <strong>Add to Home Screen</strong>.</Step>
                <Step n={3}>Tap <strong>Add</strong>. The wedding now lives on your home screen.</Step>
              </>
            )}
          </ol>
          <button className="btn btn-primary btn-block mt-4" onClick={() => setPointer(true)}>{t("Show me where")}</button>
        </>
      )}
      {mode === "inapp" && (
        <ol className="space-y-3">
          {hi ? (
            <>
              <Step n={1}>स्क्रीन के ऊपर या नीचे <strong>⋮</strong> या <strong>Share</strong> मेन्यू दबाएँ।</Step>
              <Step n={2}><strong>Open in Chrome</strong> या <strong>Open in Safari</strong> चुनें।</Step>
              <Step n={3}>फिर वहाँ से इसे होम स्क्रीन पर जोड़ें - आप साइन इन रहेंगे।</Step>
            </>
          ) : (
            <>
              <Step n={1}>Tap the <strong>⋮</strong> or <strong>Share</strong> menu at the top or bottom of this screen.</Step>
              <Step n={2}>Choose <strong>Open in Chrome</strong> or <strong>Open in Safari</strong>.</Step>
              <Step n={3}>Then add it to your home screen from there - you&apos;ll stay signed in.</Step>
            </>
          )}
        </ol>
      )}
      {mode === "manual" && (
        <ol className="space-y-3">
          {hi ? (
            <>
              <Step n={1}>ब्राउज़र का मेन्यू (<strong>⋮</strong>) खोलें।</Step>
              <Step n={2}><strong>Add to Home screen</strong> या <strong>Install app</strong> दबाएँ।</Step>
            </>
          ) : (
            <>
              <Step n={1}>Open your browser&apos;s menu (<strong>⋮</strong>).</Step>
              <Step n={2}>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</Step>
            </>
          )}
        </ol>
      )}
      <button className="btn btn-ghost btn-block mt-5" onClick={onClose}>
        {mode === "installed" ? t("Done") : t("Maybe later")}
      </button>
    </Sheet>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="card flex items-start gap-3 p-4">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-primary font-royal text-sm text-gold-light">{n}</span>
      <span className="pt-1 text-[15.5px]">{children}</span>
    </li>
  );
}
