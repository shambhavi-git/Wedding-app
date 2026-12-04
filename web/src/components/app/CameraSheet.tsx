"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { tr } from "@/lib/client/i18n";
import { enqueue, useUploadQueue } from "@/lib/client/uploads";
import { functionForTime } from "@/lib/client/timing";
import { isAdmin, sectionLive } from "@/lib/client/types";
import { useToast } from "@/components/ui/kit";
import { ArchFrame, CornerFlourish } from "@/components/motifs/Ornaments";
import { IconCamera, IconImage, IconRefresh, IconSparkle, IconX } from "@/components/motifs/Icons";

type Torch = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number } };
/** A camera shot as a file for the upload queue (named by the time it was taken). */
const cameraFile = (blob: Blob) => new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" });

type ImageCaptureCtor = new (t: MediaStreamTrack) => { takePhoto: () => Promise<Blob> };

/**
 * The in-app camera, like an instant camera: a live viewfinder, one shutter
 * button, and every shot goes straight into the gallery of the function
 * that's on (saved on the phone first, then uploaded automatically). Front and
 * back camera, flash where the phone allows, and "choose from gallery".
 * If the camera can't be used here (permission refused, very old phone), it
 * falls back to the phone's own camera app.
 */
export function CameraSheet({ open, onClose, presetFunctionId }: { open: boolean; onClose: () => void; presetFunctionId?: string | null }) {
  const b = useBundle();
  const toast = useToast();
  const q = useUploadQueue(b.wedding.id);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLButtonElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [status, setStatus] = useState<"starting" | "live" | "denied" | "unavailable">("starting");
  const [torchOn, setTorchOn] = useState(false);
  const [canTorch, setCanTorch] = useState(false);
  const [shotNo, setShotNo] = useState(0);
  const [shots, setShots] = useState<string[]>([]);
  const [sent, setSent] = useState(0);
  const [fnId, setFnId] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const auto = useMemo(() => functionForTime(b.functions, new Date()), [b.functions, open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (open) {
      setFnId(presetFunctionId ?? auto?.id ?? null);
      setSent(0);
      setShots([]);
    }
  }, [open, presetFunctionId, auto]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    stop();
    setStatus("starting");
    if (!navigator.mediaDevices?.getUserMedia) return setStatus("unavailable");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facing }, width: { ideal: 3840 }, height: { ideal: 2160 } },
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      const caps = (stream.getVideoTracks()[0]?.getCapabilities?.() ?? {}) as Torch;
      setCanTorch(Boolean(caps.torch));
      setTorchOn(false);
      setStatus("live");
    } catch (e) {
      setStatus((e as Error).name === "NotAllowedError" ? "denied" : "unavailable");
    }
  }, [facing, stop]);

  useEffect(() => {
    if (!open) return stop();
    void start();
    const onVis = () => (document.visibilityState === "hidden" ? stop() : void start());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      stop();
    };
  }, [open, start, stop]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
      setTorchOn(!torchOn);
    } catch {
      setCanTorch(false);
    }
  }

  async function grab(): Promise<Blob | null> {
    const track = streamRef.current?.getVideoTracks()[0];
    const IC = (window as unknown as { ImageCapture?: ImageCaptureCtor }).ImageCapture;
    // Full-resolution still where the browser supports it (Android Chrome).
    if (IC && track && facing === "environment") {
      try {
        return await new IC(track).takePhoto();
      } catch {
        /* fall back to the video frame */
      }
    }
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    return new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
  }

  const cap = b.wedding.photo_cap;
  const full = cap !== null && cap !== undefined && (b.wedding.photos_used ?? 0) + sent >= cap;

  async function shoot() {
    if (!fnId) return setPicker(true);
    if (full) return;
    setShotNo((n) => n + 1);
    navigator.vibrate?.(12);
    flyToCorner();
    const blob = await grab();
    if (!blob) return toast(tr("The camera isn't ready yet - try again."), "error");
    const url = URL.createObjectURL(blob);
    setShots((s) => [url, ...s].slice(0, 6));
    setSent((n) => n + 1);
    await enqueue(b.wedding.id, [cameraFile(blob)], { functionId: fnId, fromCamera: true });
  }

  /**
   * The shot, as a small white-bordered print, flies from the viewfinder into
   * the last-photo corner. Drawn from the live video at once (small, so it's
   * cheap), so it never waits for the full-size photo.
   */
  function flyToCorner() {
    const v = videoRef.current;
    const view = viewRef.current;
    const thumb = thumbRef.current;
    const host = flyRef.current;
    if (!v?.videoWidth || !view || !thumb || !host || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const V = view.getBoundingClientRect();
    const T = thumb.getBoundingClientRect();
    if (!V.width || !V.height) return;
    // What the viewfinder shows (the video fills it, cropped to fit).
    const scale = Math.max(V.width / v.videoWidth, V.height / v.videoHeight);
    const sw = V.width / scale;
    const sh = V.height / scale;
    const c = document.createElement("canvas");
    const k = Math.min(1, 360 / V.width);
    c.width = Math.round(V.width * k);
    c.height = Math.round(V.height * k);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    if (facing === "user") {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    c.className = "absolute inset-0 h-full w-full rounded-[18px] ring-[6px] ring-white shadow-2xl";
    host.replaceChildren(c);
    // Moves as fractions of the print's own size, so this stays right inside the zoomed laptop frame.
    const H = host.getBoundingClientRect();
    const sc = Math.max(T.width / H.width, T.height / H.height);
    const tx = ((T.left + T.width / 2 - (H.left + H.width / 2)) / H.width) * 100;
    const ty = ((T.top + T.height / 2 - (H.top + H.height / 2)) / H.height) * 100;
    const a = c.animate(
      [
        { transform: "none", opacity: 0 },
        { transform: "scale(0.86)", opacity: 1, offset: 0.3 },
        { transform: `translate(${tx}%, ${ty}%) scale(${sc}) rotate(-8deg)`, opacity: 0.9 },
      ],
      { duration: 620, easing: "cubic-bezier(0.55, 0, 0.25, 1)", fill: "forwards" },
    );
    a.onfinish = () => {
      if (host.firstChild === c) host.replaceChildren();
      thumb.classList.remove("thumb-bump");
      void thumb.offsetWidth; // restart the bump
      thumb.classList.add("thumb-bump");
    };
  }

  async function onFiles(files: FileList | null, fromCamera: boolean) {
    if (!files?.length || !fnId) return;
    const list = Array.from(files);
    await enqueue(b.wedding.id, list, { functionId: fnId, fromCamera });
    setSent((n) => n + list.length);
    toast(list.length === 1 ? tr("Added to the gallery") : tr("{n} photos added to the gallery", { n: list.length }));
  }

  if (!open) return null;
  const chosen = b.functions.find((f) => f.id === fnId);
  const gallery = sectionLive(b, "gallery");

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-black text-white" role="dialog" aria-label="Camera">
      <input ref={pickRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void onFiles(e.target.files, false); e.target.value = ""; }} />
      <input ref={nativeRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onFiles(e.target.files, true); e.target.value = ""; }} />

      {/* top bar: close, the couple's initials, flash */}
      <div className="safe-top absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 bg-gradient-to-b from-black/70 via-black/30 to-transparent px-3 pb-8">
        <button onClick={onClose} aria-label="Close camera" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur"><IconX className="h-5 w-5" /></button>
        <div className="flex min-w-0 flex-col items-center">
          {b.wedding.monogram_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.wedding.monogram_url} alt={`${b.wedding.couple_one} and ${b.wedding.couple_two}`} className="h-11 w-auto max-w-[140px] object-contain drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]" />
          ) : (
            <p className="script foil text-[30px] leading-none drop-shadow" aria-label={`${b.wedding.couple_one} and ${b.wedding.couple_two}`}>
              {(b.wedding.couple_one ?? "").charAt(0)}<span className="mx-0.5 text-[0.7em]">&amp;</span>{(b.wedding.couple_two ?? "").charAt(0)}
            </p>
          )}
          <button onClick={() => setPicker(true)} className="mt-2 flex max-w-[220px] items-center gap-1.5 rounded-full bg-black/35 px-3.5 py-1.5 text-[13px] ring-1 ring-gold-light/40 backdrop-blur" aria-label="Change function">
            {auto?.id === fnId && <IconSparkle className="h-3.5 w-3.5 flex-none text-gold-light" />}
            <span className="truncate">{chosen ? tr("Saving to {name}", { name: tr(chosen.name) }) : tr("Pick a function")}</span>
          </button>
        </div>
        {canTorch ? (
          <button onClick={() => void toggleTorch()} aria-label={torchOn ? "Flash off" : "Flash on"} aria-pressed={torchOn} className={`grid h-11 w-11 place-items-center rounded-full backdrop-blur ${torchOn ? "bg-gold-light text-black" : "bg-white/15"}`}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" /></svg>
          </button>
        ) : <span className="w-11" />}
      </div>

      {/* viewfinder */}
      <div ref={viewRef} className="relative flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted autoPlay className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />
        {/* A carved jharokha frame on screen only - photos are saved exactly as taken. */}
        {status === "live" && <ViewfinderFrame />}
        {shotNo > 0 && (
          <div key={shotNo} className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="shot-flash absolute inset-0 bg-white" />
            <div className="shutter-top" />
            <div className="shutter-bottom" />
          </div>
        )}
        {full ? (
          <Overlay title={tr("Photo space is full")} body={isAdmin(b.me) ? `This wedding has used all ${cap} photos in its pack. Add more space from Pack & payments.` : tr("This wedding's photo space is full. Please let the family know - they can add more.")}>
            {isAdmin(b.me) && <a href={`/w/${b.wedding.id}/admin/billing`} className="btn btn-gold mt-5">Add photo space</a>}
          </Overlay>
        ) : !gallery || !b.functions.length ? (
          <Overlay title={!gallery ? tr("The gallery isn't open yet") : tr("No functions yet")} body={!gallery ? tr("The family hasn't opened the photo gallery.") : tr("The gallery opens once the family adds the functions.")} />
        ) : status === "starting" ? (
          <Overlay title={tr("Opening the camera…")} />
        ) : status === "denied" ? (
          <Overlay title={tr("Allow the camera")} body={tr("Your phone asked for permission and it was turned off. Allow camera access for this site in your browser settings - or use your phone's camera instead.")}>
            <button className="btn btn-gold mt-5" onClick={() => nativeRef.current?.click()}><IconCamera className="h-5 w-5" /> {tr("Use phone camera")}</button>
            <button className="mt-3 text-sm text-white/80 underline" onClick={() => void start()}>{tr("Try again")}</button>
          </Overlay>
        ) : status === "unavailable" ? (
          <Overlay title={tr("Use your phone's camera")} body={tr("This browser can't show the camera inside the app.")}>
            <button className="btn btn-gold mt-5" onClick={() => nativeRef.current?.click()}><IconCamera className="h-5 w-5" /> {tr("Open camera")}</button>
          </Overlay>
        ) : null}
        {sent > 0 && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-4 py-1.5 text-sm backdrop-blur" aria-live="polite">
            {tr("{n} sent to {name}", { n: sent, name: chosen ? tr(chosen.name) : "" })} · {q.waiting ? tr("{n} uploading", { n: q.waiting }) : tr("all uploaded")}
          </div>
        )}
        <div ref={flyRef} className="pointer-events-none absolute inset-[12%] z-[5]" aria-hidden="true" />
      </div>

      {/* controls */}
      <div className="safe-bottom flex items-center justify-between bg-black px-8 pt-5">
        <button ref={thumbRef} onClick={() => pickRef.current?.click()} aria-label="Choose from gallery" className="tap relative h-14 w-14 overflow-hidden rounded-2xl bg-white/10 ring-2 ring-white/30">
          {shots[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={shots[0]} src={shots[0]} alt="Last photo" className="scale-in h-full w-full object-cover" />
          ) : (
            <IconImage className="mx-auto h-7 w-7" />
          )}
        </button>
        <button
          onClick={() => void shoot()}
          disabled={status !== "live" || !gallery}
          aria-label="Take photo"
          className="tap grid h-20 w-20 place-items-center rounded-full ring-4 ring-gold-light [--tap-scale:0.9] disabled:opacity-40"
        >
          <span key={shotNo} className={`h-16 w-16 rounded-full bg-gradient-to-b from-white to-gold-pale ${shotNo ? "shutter-press" : ""}`} />
        </button>
        <button onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} aria-label="Switch camera" className="tap grid h-14 w-14 place-items-center rounded-full bg-white/10">
          <IconRefresh className="h-7 w-7" />
        </button>
      </div>

      {picker && (
        <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/60" onClick={() => setPicker(false)}>
          <div className="jaali sheet rounded-t-[28px] px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-4" onClick={(e) => e.stopPropagation()}>
            <p className="mb-3 font-display text-2xl text-gold-light">{tr("Which function?")}</p>
            <div className="space-y-2">
              {b.functions.map((f) => (
                <button key={f.id} onClick={() => { setFnId(f.id); setPicker(false); }} className={`flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left ${f.id === fnId ? "bg-gold-light text-bg-deeper" : "bg-white/8 text-primary-ink"}`}>
                  <span className="font-display text-xl">{tr(f.name)}</span>
                  {auto?.id === f.id && <span className="text-xs">happening now</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ViewfinderFrame() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div className="absolute inset-x-3 bottom-3 top-[92px]">
        <ArchFrame className="h-full w-full text-gold-light/75 drop-shadow-[0_0_6px_rgba(0,0,0,.5)]" />
      </div>
      <CornerFlourish className="absolute bottom-2 left-2 h-12 w-12 -rotate-90 text-gold-light/70" />
      <CornerFlourish className="absolute bottom-2 right-2 h-12 w-12 rotate-180 text-gold-light/70" />
    </div>
  );
}

function Overlay({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 px-8 text-center">
      <IconCamera className="h-10 w-10 text-gold-light" />
      <p className="mt-3 font-display text-2xl">{title}</p>
      {body && <p className="mt-2 max-w-xs text-sm text-white/75">{body}</p>}
      {children}
    </div>
  );
}
