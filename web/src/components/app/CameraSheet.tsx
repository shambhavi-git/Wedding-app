"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { tr } from "@/lib/client/i18n";
import { useBackClose } from "@/lib/client/backClose";
import { enqueue, enqueueProcessed, useUploadQueue } from "@/lib/client/uploads";
import { captureFrame, type PreviewCrop } from "@/lib/client/image";
import { cameraFunction, functionForTime } from "@/lib/client/timing";
import { type Cam, type Facing, type Wanted, listCameras, rememberCamera, rememberedCamera } from "@/lib/client/cameras";
import { isAdmin, sectionLive } from "@/lib/client/types";
import { useToast } from "@/components/ui/kit";
import { ArchFrame, CornerFlourish } from "@/components/motifs/Ornaments";
import { IconCamera, IconImage, IconRefresh, IconSparkle, IconX } from "@/components/motifs/Icons";

type Torch = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number } };

/**
 * The in-app camera, like an instant camera: a live viewfinder, one shutter
 * button, and every shot goes straight into the gallery of the function
 * that's on (saved on the phone first, then uploaded automatically). Every
 * camera the phone offers (front, back and extra back lenses, remembered on
 * the phone), flash where the phone allows, and "choose from gallery".
 * If the camera can't be used here (permission refused, very old phone), it
 * falls back to the phone's own camera app.
 *
 * Every tap does something visible: the shutter flashes at once; a tap before
 * the camera is ready is taken the moment it is; with no function on, shots go
 * to the next (or latest) function, shown at the top; when the camera can't
 * be used the tap opens the phone's own camera; otherwise it says why.
 */
export function CameraSheet({ open, onClose, presetFunctionId }: { open: boolean; onClose: () => void; presetFunctionId?: string | null }) {
  const b = useBundle();
  const toast = useToast();
  const q = useUploadQueue(b.wedding.id);
  useBackClose(open, onClose);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLButtonElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const [want, setWant] = useState<Wanted>(rememberedCamera);
  const [cams, setCams] = useState<Cam[]>([]);
  const [active, setActive] = useState<{ id: string | null; facing: Facing | null }>({ id: null, facing: null });
  const [status, setStatus] = useState<"starting" | "live" | "denied" | "busy" | "nocamera" | "unavailable">("starting");
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  const online = useOnline();
  const [torchOn, setTorchOn] = useState(false);
  const [canTorch, setCanTorch] = useState(false);
  const [shotNo, setShotNo] = useState(0);
  const [shots, setShots] = useState<string[]>([]);
  const [sent, setSent] = useState(0);
  const [inflight, setInflight] = useState(0); // taken, still being saved to the phone
  const [fnId, setFnId] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const auto = useMemo(() => functionForTime(b.functions, new Date()), [b.functions, open]); // eslint-disable-line react-hooks/exhaustive-deps
  // With nothing on right now, shots go to the next (or latest) function.
  const fallback = useMemo(() => cameraFunction(b.functions, new Date()), [b.functions, open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (open) {
      setFnId(presetFunctionId ?? fallback?.id ?? null);
      setSent(0);
      setShots([]);
      if (!presetFunctionId && fallback && !auto) toast(tr("Nothing is on right now - photos go to {name}. Tap the name to change.", { name: tr(fallback.name) }));
    }
  }, [open, presetFunctionId, auto, fallback]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each start gets a number; a camera that opens after the sheet moved on
  // (closed, switched, app hidden) is shut straight away.
  const gen = useRef(0);
  const endedAt = useRef<number[]>([]);
  const stop = useCallback(() => {
    gen.current++;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startRef = useRef<() => Promise<void>>(async () => {});
  const start = useCallback(async () => {
    stop();
    const my = gen.current;
    const stale = () => my !== gen.current;
    setStatus("starting");
    if (!navigator.mediaDevices?.getUserMedia) return setStatus("unavailable");
    const size = { width: { ideal: 3840 }, height: { ideal: 2160 } };
    const get = (video: MediaTrackConstraints) => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...size, ...video } });
    let stream: MediaStream;
    try {
      try {
        stream = await get(want.id ? { deviceId: { exact: want.id } } : { facingMode: { ideal: want.facing } });
      } catch (e) {
        const n = (e as Error).name;
        if (!want.id || n === "NotAllowedError" || n === "SecurityError") throw e;
        // The remembered camera's id changed (some phones renumber them): open
        // that side, then find the camera again by its name.
        stream = await get({ facingMode: { ideal: want.facing } });
        const again = want.label ? (await listCameras()).find((c) => c.label === want.label) : undefined;
        if (again && again.id !== stream.getVideoTracks()[0]?.getSettings().deviceId && !stale()) {
          // Phones allow one camera at a time: release this one, open the right one.
          stream.getTracks().forEach((t) => t.stop());
          try {
            stream = await get({ deviceId: { exact: again.id } });
          } catch {
            stream = await get({ facingMode: { ideal: want.facing } });
          }
        }
      }
    } catch (e) {
      if (stale()) return;
      const n = (e as Error).name;
      setStatus(n === "NotAllowedError" || n === "SecurityError" ? "denied" : n === "NotReadableError" || n === "AbortError" ? "busy" : n === "NotFoundError" || n === "OverconstrainedError" ? "nocamera" : "unavailable");
      return;
    }
    if (stale()) return stream.getTracks().forEach((t) => t.stop());
    streamRef.current = stream;
    const track = stream.getVideoTracks()[0];
    const v = videoRef.current;
    if (v) {
      v.srcObject = stream;
      await v.play().catch(() => {});
    }
    if (stale()) return;
    const settings = track?.getSettings?.() ?? {};
    const caps = (track?.getCapabilities?.() ?? {}) as Torch;
    setCanTorch(Boolean(caps.torch));
    setTorchOn(false);
    setStatus("live");
    // Names of the cameras (which lens is which) are only given once allowed.
    const list = await listCameras();
    if (stale()) return;
    const cam = list.find((c) => c.id === settings.deviceId);
    setCams(list);
    setActive({ id: settings.deviceId ?? null, facing: (settings.facingMode as Facing | undefined) ?? cam?.facing ?? (want.id ? null : want.facing) });
    if (track)
      track.onended = () => {
        // iPhones end the camera when a call comes in or another app takes it:
        // open it again, unless that keeps happening.
        if (stale()) return;
        const now = Date.now();
        endedAt.current = [...endedAt.current.filter((t) => now - t < 10_000), now];
        if (endedAt.current.length > 2) {
          stop();
          setStatus("busy");
        } else if (document.visibilityState === "visible") void startRef.current();
      };
  }, [want, stop]);
  useEffect(() => {
    startRef.current = start;
  }, [start]);

  useEffect(() => {
    if (!open) return stop();
    void start();
    const onVis = () => (document.visibilityState === "hidden" ? stop() : void start());
    const onShow = (e: PageTransitionEvent) => e.persisted && void start();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pageshow", onShow);
      stop();
    };
  }, [open, start, stop]);

  const mirror = active.facing === "user";
  const side = cams.find((c) => c.id === active.id);
  // Lens chips: the cameras on the side in use (or all, if the phone doesn't say).
  const lenses = side ? cams.filter((c) => c.facing === side.facing) : [];

  function choose(c: Cam) {
    const f = c.facing ?? active.facing ?? want.facing;
    rememberCamera(c.id, f, c.label);
    if (c.id !== active.id || status !== "live") setWant({ id: c.id, label: c.label, facing: f });
  }

  /** The switch button: front <-> back where the phone says which is which, else the next camera. */
  function switchCamera() {
    const cur = cams.find((c) => c.id === active.id);
    if (cams.length < 2 || !cur) {
      const f: Facing = (active.facing ?? want.facing) === "user" ? "environment" : "user";
      rememberCamera(null, f);
      return setWant({ id: null, label: null, facing: f });
    }
    const other = cur.facing ? cams.filter((c) => c.facing && c.facing !== cur.facing) : [];
    if (other.length) return choose(other.find((c) => c.kind === "main" || c.kind === "front") ?? other[0]);
    choose(cams[(cams.indexOf(cur) + 1) % cams.length]);
  }

  const chipText = (c: Cam) =>
    c.kind === "ultra" ? "0.5x" : c.kind === "main" ? "1x" : c.kind === "tele" ? tr("Zoom") : c.kind === "lens" ? tr("Lens {n}", { n: c.n }) : c.kind === "front" ? (c.n ? `${tr("Selfie")} ${c.n}` : tr("Selfie")) : tr("Camera {n}", { n: c.n });

  /** The live video, once it shows a picture (waits up to 6 s while the camera opens). */
  async function readyVideo(): Promise<HTMLVideoElement | null> {
    for (let i = 0; i < 60; i++) {
      const v = videoRef.current;
      if (v?.videoWidth && streamRef.current?.active && statusRef.current === "live") return v;
      if (statusRef.current !== "starting" && statusRef.current !== "live") return null;
      await new Promise((r) => setTimeout(r, 100));
    }
    return null;
  }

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

  const cap = b.wedding.photo_cap;
  const full = cap !== null && cap !== undefined && (b.wedding.photos_used ?? 0) + sent >= cap;

  async function shoot() {
    navigator.vibrate?.(12);
    if (!gallery || !b.functions.length)
      return toast(!gallery ? tr("The family hasn't opened the photo gallery.") : tr("The gallery opens once the family adds the functions."), "error");
    if (full) return toast(isAdmin(b.me) ? "Photo space is full - add more from Pack & payments." : tr("This wedding's photo space is full. Please let the family know - they can add more."), "error");
    if (status === "denied" || status === "unavailable" || status === "busy" || status === "nocamera") return nativeRef.current?.click();
    const fid = fnId ?? fallback?.id ?? null;
    // Shutter feedback at once, even if the camera is still opening.
    setShotNo((n) => n + 1);
    const v = await readyVideo();
    if (!v) return toast(tr("The camera isn't ready yet - try again."), "error");
    // Count it straight away. Grabbing the frame is instant; it is resized in
    // the background (the screen never freezes) and then saved to the phone's
    // upload queue.
    setSent((n) => n + 1);
    const crop = previewCrop(v);
    const { preview, photo } = captureFrame(v, mirror, crop ?? undefined);
    if (crop) flyToCorner(preview, crop);
    setInflight((n) => n + 1);
    try {
      const p = await photo;
      setShots((s) => {
        s.slice(5).forEach((u) => URL.revokeObjectURL(u));
        return [URL.createObjectURL(p.thumb), ...s.slice(0, 5)];
      });
      await enqueueProcessed(b.wedding.id, p, { functionId: fid });
    } catch {
      setSent((n) => Math.max(0, n - 1));
      toast(tr("That photo couldn't be saved - please take it again."), "error");
    } finally {
      setInflight((n) => Math.max(0, n - 1));
    }
  }

  /** What the viewfinder shows of the frame (the video fills it, cropped to fit), for the flying print. */
  function previewCrop(v: HTMLVideoElement): PreviewCrop | null {
    const view = viewRef.current;
    if (!v.videoWidth || !view || !thumbRef.current || !flyRef.current || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
    const V = view.getBoundingClientRect();
    if (!V.width || !V.height) return null;
    const scale = Math.max(V.width / v.videoWidth, V.height / v.videoHeight);
    const sw = V.width / scale;
    const sh = V.height / scale;
    const k = Math.min(1, 360 / V.width);
    return { sx: (v.videoWidth - sw) / 2, sy: (v.videoHeight - sh) / 2, sw, sh, w: Math.round(V.width * k), h: Math.round(V.height * k) };
  }

  /**
   * The shot, as a small white-bordered print, flies from the viewfinder into
   * the last-photo corner. The print is drawn in the background worker (a
   * small preview of the frame, ready within a few frames), so the tap never
   * waits for it; the flight starts faded out, so it's there in time.
   */
  function flyToCorner(preview: Promise<ImageBitmap | null>, crop: PreviewCrop) {
    const thumb = thumbRef.current;
    const host = flyRef.current;
    if (!thumb || !host) {
      void preview.then((bmp) => bmp?.close());
      return;
    }
    const T = thumb.getBoundingClientRect();
    const c = document.createElement("canvas");
    c.width = crop.w;
    c.height = crop.h;
    void preview.then((bmp) => {
      if (!bmp) return c.remove();
      c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
    });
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
    if (!files?.length) return;
    const fid = fnId ?? fallback?.id ?? null;
    if (!fid) return toast(tr("The gallery opens once the family adds the functions."), "error");
    const list = Array.from(files);
    await enqueue(b.wedding.id, list, { functionId: fid, fromCamera });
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
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          disablePictureInPicture
          // iPhones can pause the viewfinder (Control Centre, a notification): keep it running.
          onPause={() => { if (streamRef.current?.active) void videoRef.current?.play().catch(() => {}); }}
          className={`h-full w-full object-cover ${mirror ? "-scale-x-100" : ""}`}
        />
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
        ) : status === "busy" ? (
          <Overlay title={tr("The camera is busy")} body={tr("Another app may be using the camera. Close it, then try again - or use your phone's camera.")}>
            <button className="btn btn-gold mt-5" onClick={() => void start()}>{tr("Try again")}</button>
            <button className="mt-3 text-sm text-white/80 underline" onClick={() => nativeRef.current?.click()}>{tr("Use phone camera")}</button>
          </Overlay>
        ) : status === "nocamera" ? (
          <Overlay title={tr("No camera found")} body={tr("This device didn't offer a camera. You can still add photos from your gallery.")}>
            <button className="btn btn-gold mt-5" onClick={() => pickRef.current?.click()}><IconImage className="h-5 w-5" /> {tr("Choose photos")}</button>
          </Overlay>
        ) : status === "unavailable" ? (
          <Overlay title={tr("Use your phone's camera")} body={tr("This browser can't show the camera inside the app.")}>
            <button className="btn btn-gold mt-5" onClick={() => nativeRef.current?.click()}><IconCamera className="h-5 w-5" /> {tr("Open camera")}</button>
          </Overlay>
        ) : null}
        {sent > 0 && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-4 py-1.5 text-sm backdrop-blur" aria-live="polite">
            {tr("{n} sent to {name}", { n: sent, name: chosen ? tr(chosen.name) : "" })} · {q.waiting + inflight ? (online ? tr("{n} uploading", { n: q.waiting + inflight }) : tr("{n} waiting for signal", { n: q.waiting + inflight })) : tr("all uploaded")}
          </div>
        )}
        {status === "live" && lenses.length > 1 && (
          <div role="radiogroup" aria-label="Cameras" className="absolute inset-x-0 bottom-14 z-[6] flex justify-center gap-2 px-4">
            {lenses.map((c) => (
              <button
                key={c.id}
                role="radio"
                aria-checked={c.id === active.id}
                onClick={() => choose(c)}
                className={`tap h-9 min-w-9 rounded-full px-3 text-[13px] font-medium backdrop-blur ${c.id === active.id ? "bg-gold-light text-black" : "bg-black/45 text-white ring-1 ring-white/30"}`}
              >
                {chipText(c)}
              </button>
            ))}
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
          aria-disabled={!gallery}
          aria-label="Take photo"
          className="tap grid h-20 w-20 place-items-center rounded-full ring-4 ring-gold-light [--tap-scale:0.9] aria-disabled:opacity-40"
        >
          <span key={shotNo} className={`h-16 w-16 rounded-full bg-gradient-to-b from-white to-gold-pale ${shotNo ? "shutter-press" : ""}`} />
        </button>
        <button onClick={switchCamera} aria-label="Switch camera" className="tap grid h-14 w-14 place-items-center rounded-full bg-white/10">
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
                  {auto?.id === f.id && <span className="text-xs">{tr("happening now")}</span>}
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

function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const set = () => setOn(navigator.onLine);
    set();
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  return on;
}
