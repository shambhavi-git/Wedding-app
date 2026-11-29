"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { enqueue } from "@/lib/client/uploads";
import { functionForTime } from "@/lib/client/timing";
import { sectionLive } from "@/lib/client/types";
import { Sheet, useToast } from "@/components/ui/kit";
import { IconCamera, IconImage, IconSparkle } from "@/components/motifs/Icons";

/**
 * The camera. "Take a photo" opens the phone's own camera app (best quality,
 * works the same on iPhone and Android); "Choose photos" picks several from
 * the gallery. Photos are filed under the function happening now - the guest
 * can change it - and saved on the phone before uploading.
 */
export function CameraSheet({ open, onClose, presetFunctionId }: { open: boolean; onClose: () => void; presetFunctionId?: string | null }) {
  const b = useBundle();
  const toast = useToast();
  const camRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const auto = useMemo(() => functionForTime(b.functions, new Date()), [b.functions, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fnId, setFnId] = useState<string | null>(null);

  useEffect(() => {
    if (open) setFnId(presetFunctionId ?? auto?.id ?? null);
  }, [open, presetFunctionId, auto]);

  const gallery = sectionLive(b, "gallery");
  const chosen = b.functions.find((f) => f.id === fnId);

  async function onFiles(files: FileList | null, fromCamera: boolean) {
    if (!files?.length) return;
    const list = Array.from(files);
    onClose();
    await enqueue(b.wedding.id, list, { functionId: fnId, fromCamera });
    toast(list.length === 1 ? `Saved${chosen ? ` to ${chosen.name}` : ""}. Uploading…` : `${list.length} photos saved. Uploading…`);
  }

  return (
    <>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onFiles(e.target.files, true); e.target.value = ""; }} />
      <input ref={pickRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void onFiles(e.target.files, false); e.target.value = ""; }} />
      <Sheet open={open} onClose={onClose} title="Add photos" dark>
        {!gallery ? (
          <p className="text-primary-ink/80">The family hasn&apos;t opened the gallery yet.</p>
        ) : !b.functions.length ? (
          <p className="text-primary-ink/80">The gallery opens once the family adds the functions.</p>
        ) : (
          <>
            <p className="field-label !text-gold-light">Saving to</p>
            <div className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {b.functions.map((f) => (
                <button key={f.id} aria-pressed={fnId === f.id} className="chip !bg-white/8 !text-primary-ink aria-pressed:!bg-gold-light aria-pressed:!text-bg-deeper" onClick={() => setFnId(f.id)}>
                  {auto?.id === f.id && <IconSparkle className="h-3.5 w-3.5" />}
                  {f.name}
                </button>
              ))}
            </div>
            {!fnId && <p className="-mt-2 mb-4 text-sm text-gold-light">Nothing is on right now - pick the function these photos belong to.</p>}
            <div className="grid grid-cols-2 gap-3">
              <button disabled={!fnId} onClick={() => camRef.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-3 rounded-3xl bg-gradient-to-b from-gold-light to-gold text-bg-deeper shadow-xl ring-1 ring-gold-light/60 disabled:opacity-40 active:scale-[0.98]">
                <IconCamera className="h-12 w-12" />
                <span className="font-display text-xl font-semibold">Take a photo</span>
              </button>
              <button disabled={!fnId} onClick={() => pickRef.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-3 rounded-3xl bg-white/8 text-primary-ink ring-1 ring-gold-light/40 disabled:opacity-40 active:scale-[0.98]">
                <IconImage className="h-12 w-12 text-gold-light" />
                <span className="font-display text-xl font-semibold">Choose photos</span>
              </button>
            </div>
            <p className="mt-5 text-center text-sm text-primary-ink/65">Photos only - they&apos;re kept safe on your phone until they&apos;re uploaded.</p>
          </>
        )}
      </Sheet>
    </>
  );
}
