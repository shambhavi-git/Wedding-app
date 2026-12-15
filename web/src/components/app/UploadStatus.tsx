"use client";

import { useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { tr } from "@/lib/client/i18n";
import { friendly, ApiError } from "@/lib/client/api";
import { discard, retryAll, setFunction, useUploadQueue } from "@/lib/client/uploads";
import { Sheet } from "@/components/ui/kit";
import { IconRefresh, IconUpload } from "@/components/motifs/Icons";

/**
 * Honest upload status: "3 waiting to upload". iPhones can't upload in the
 * background, so we ask guests to keep the app open until it reaches zero.
 */
export function UploadStatus() {
  const b = useBundle();
  const q = useUploadQueue(b.wedding.id);
  const [open, setOpen] = useState(false);
  const issues = q.needsFunction.length + q.failed.length;
  if (!q.waiting && !issues) return null;
  const ios = typeof navigator !== "undefined" && /iPhone|iPad/i.test(navigator.userAgent);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="tap card-dark scale-in fixed bottom-[96px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2.5 text-sm shadow-xl"
        aria-live="polite"
      >
        {q.waiting ? (
          <>
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-light opacity-70" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gold-light" /></span>
            {tr("{n} waiting to upload", { n: q.waiting })}
          </>
        ) : (
          <>
            <IconUpload className="h-4 w-4 text-gold-light" /> {tr(issues === 1 ? "{n} needs your attention" : "{n} need your attention", { n: issues })}
          </>
        )}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={tr("Your uploads")}>
        {q.waiting > 0 && (
          <div className="card mb-4 p-4">
            <p className="font-display text-xl font-semibold text-primary">{tr("{n} uploading", { n: q.waiting })}</p>
            <p className="mt-1 text-[15px] text-ink-soft">
              {navigator.onLine ? tr("They're going up one by one.") : tr("No signal - they'll upload by themselves when it's back.")}
              {ios && ` ${tr("On iPhone, please keep the app open until this reaches zero.")}`}
            </p>
          </div>
        )}
        {q.needsFunction.map((i) => (
          <div key={i.id} className="card mb-3 p-4">
            <p className="font-display text-lg font-semibold text-ink">{tr("Which function is this photo from?")}</p>
            <p className="text-sm text-ink-soft">{tr("Nothing was on the itinerary when it was taken.")}</p>
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
              {b.functions.map((f) => (
                <button key={f.id} className="chip" onClick={() => void setFunction(i.id, f.id)}>{tr(f.name)}</button>
              ))}
            </div>
            <button className="mt-3 text-sm text-danger" onClick={() => void discard(i.id)}>{tr("Don't upload this one")}</button>
          </div>
        ))}
        {q.failed.length > 0 && (
          <div className="card mb-3 p-4">
            <p className="font-display text-lg font-semibold text-ink">{tr("{n} couldn't upload", { n: q.failed.length })}</p>
            <p className="text-sm text-ink-soft">
              {q.failed.some((f) => f.error === "photo_limit_reached") ? friendly(new ApiError("photo_limit_reached", 409)) + " " : ""}
              {tr("They're still saved on your phone.")}
            </p>
            <button className="btn btn-sm btn-primary mt-3" onClick={() => void retryAll()}><IconRefresh className="h-4 w-4" /> {tr("Try again")}</button>
          </div>
        )}
      </Sheet>
    </>
  );
}
