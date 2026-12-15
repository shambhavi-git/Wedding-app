"use client";

import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { tr } from "@/lib/client/i18n";
import { Sheet, useToast } from "@/components/ui/kit";
import { IconCheck, IconLetter, IconChevronRight } from "@/components/motifs/Icons";
import { CornerFlourish } from "@/components/motifs/Ornaments";

/** Guest home card: write a few words straight to the couple's inbox. */
export function BlessingCard() {
  const b = useBundle();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);
  const couple = `${b.wedding.couple_one ?? ""} & ${b.wedding.couple_two ?? ""}`;

  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api(`/api/w/${b.wedding.id}/blessings`, { body: { body: text.trim() } });
      setText("");
      setOpen(false);
      setSent((n) => n + 1);
      toast(tr("Sent - only {couple} will read it", { couple }));
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="tap tap-soft rise card-royal relative flex w-full items-center gap-3 p-4 text-left" style={{ "--i": 9 } as React.CSSProperties}>
        <CornerFlourish className="absolute right-2 top-2 h-7 w-7 rotate-90 text-gold/40" />
        <span className="relative grid h-12 w-12 flex-none place-items-center rounded-2xl bg-primary text-gold-light">
          {sent ? (
            // Sent: the letter flies off to the couple and a tick blooms in its place.
            <span key={sent} className="grid place-items-center" aria-hidden="true">
              <span className="sent-ring absolute inset-0 rounded-2xl ring-2 ring-gold-light" />
              <IconLetter className="letter-fly absolute h-6 w-6" />
              <IconCheck className="sent-tick h-6 w-6" />
            </span>
          ) : (
            <IconLetter className="h-6 w-6" />
          )}
        </span>
        <span className="flex-1">
          <span className="block font-display text-xl font-semibold text-primary">{sent ? tr("Write another blessing") : tr("Leave a blessing")}</span>
          <span className="text-sm text-ink-soft">{tr("A few words for {couple}. Only they read it.", { couple })}</span>
        </span>
        <IconChevronRight className="h-5 w-5 text-gold" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={tr("Your blessing")}>
        <p className="-mt-2 mb-3 text-ink-soft">{tr("It goes straight to {couple}'s inbox, with your name. Nobody else sees it.", { couple })}</p>
        <textarea
          className="input min-h-[150px] font-display text-lg italic"
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={tr("May your home always be full of laughter…")}
          aria-label="Write your blessing"
          autoFocus
        />
        <p className="mt-1 text-right text-xs text-ink-faint">{text.length}/1000</p>
        <button className="btn btn-primary btn-block mt-3" disabled={busy || !text.trim()} onClick={() => void send()}>
          {busy ? tr("Sending…") : tr("Send with love")}
        </button>
      </Sheet>
    </>
  );
}
