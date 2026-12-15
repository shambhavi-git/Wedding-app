"use client";

/**
 * Photo processing on the phone: decode (orientation applied), resize, and
 * re-encode as JPEG. Re-encoding drops all metadata, including GPS location.
 * Originals stay on the guest's phone; the gallery copy is high quality but
 * light enough to upload on venue signal.
 */
const LONG_EDGE = 2560;
const THUMB_EDGE = 480;

export type Processed = { full: Blob; thumb: Blob; width: number; height: number };

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* some HEIC on older browsers: fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function draw(src: ImageBitmap | HTMLImageElement, edge: number, quality: number, mirror = false): Promise<{ blob: Blob; w: number; h: number }> {
  const sw = "naturalWidth" in src ? src.naturalWidth : src.width;
  const sh = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, edge / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve({ blob: b, w, h }) : reject(new Error("encode_failed"))), "image/jpeg", quality),
  );
}

// ---------------------------------------------------------------- background worker

type WorkerOut =
  | { id: number; ok: true; full: Blob; thumb: Blob; width: number; height: number }
  | { id: number; ok: false; error: string }
  | { id: number; preview: ImageBitmap | null };
type Job = { done: (r: Extract<WorkerOut, { ok: boolean }>) => void; preview?: (b: ImageBitmap | null) => void };
let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;
const pending = new Map<number, Job>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("./photo.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<WorkerOut>) => {
        const job = pending.get(e.data.id);
        if ("preview" in e.data) {
          if (job?.preview) job.preview(e.data.preview);
          else e.data.preview?.close();
          if (job) job.preview = undefined;
          return;
        }
        job?.preview?.(null);
        job?.done(e.data);
        pending.delete(e.data.id);
      };
      worker.onerror = () => {
        workerBroken = true;
        for (const [id, job] of pending) {
          job.preview?.(null);
          job.done({ id, ok: false, error: "worker_failed" });
        }
        pending.clear();
        worker = null;
      };
    } catch {
      workerBroken = true;
      return null;
    }
  }
  return worker;
}

/** Part of the camera frame to show as the flying print, and its size in pixels. */
export type PreviewCrop = { sx: number; sy: number; sw: number; sh: number; w: number; h: number };

function viaWorker(
  source: Blob | ImageBitmap | VideoFrame,
  mirror: boolean,
  preview?: { crop: PreviewCrop; got: (b: ImageBitmap | null) => void },
  expect?: { w: number; h: number },
): Promise<Processed> | null {
  const w = getWorker();
  if (!w) return null;
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      done: (r) => (r.ok ? resolve({ full: r.full, thumb: r.thumb, width: r.width, height: r.height }) : reject(new Error(r.error))),
      preview: preview?.got,
    });
    try {
      w.postMessage({ id, source, mirror, preview: preview?.crop, expect }, source instanceof Blob ? [] : [source as Transferable]);
    } catch (e) {
      // e.g. this browser can't hand a camera frame to a worker
      pending.delete(id);
      preview?.got(null);
      reject(e);
    }
  });
}

let videoFrameBroken = false;

/**
 * A camera shot, straight from the live viewfinder. Grabbing the frame is
 * instant (a VideoFrame is a reference, not a pixel copy): copying, resizing
 * and encoding all happen in the background worker, so a tap never freezes
 * the screen, however fast the taps come. Optionally a small preview of the
 * viewfinder's crop arrives first (for the shutter animation).
 * Older browsers: the frame is copied here (a short pause) and still encoded
 * in the background where possible.
 */
export function captureFrame(
  video: HTMLVideoElement,
  mirror: boolean,
  crop?: PreviewCrop,
): { preview: Promise<ImageBitmap | null>; photo: Promise<Processed> } {
  let got: (b: ImageBitmap | null) => void = () => {};
  const preview = new Promise<ImageBitmap | null>((r) => (got = r));
  const legacy = async (): Promise<Processed> => {
    const bmp = await createImageBitmap(video);
    const p = viaWorker(bmp, mirror, crop ? { crop, got } : undefined);
    if (p) return p;
    // Older phones without a background canvas: encode here.
    got(null);
    const full = await draw(bmp, LONG_EDGE, 0.86, mirror);
    const thumb = await draw(bmp, THUMB_EDGE, 0.78, mirror);
    bmp.close();
    return { full: full.blob, thumb: thumb.blob, width: full.w, height: full.h };
  };
  let photo: Promise<Processed>;
  if (!videoFrameBroken && typeof VideoFrame !== "undefined" && getWorker()) {
    let frame: VideoFrame | null = null;
    try {
      frame = new VideoFrame(video);
    } catch {
      videoFrameBroken = true;
    }
    const p = frame ? viaWorker(frame, mirror, crop ? { crop, got } : undefined, { w: video.videoWidth, h: video.videoHeight }) : null;
    photo = p
      ? p.catch(() => {
          // This browser can't process camera frames in the background: take
          // the next frame the older way (milliseconds later) and stop trying.
          videoFrameBroken = true;
          frame?.close();
          return legacy();
        })
      : legacy();
  } else {
    photo = legacy();
  }
  photo.catch(() => got(null));
  return { preview, photo };
}

export async function processPhoto(file: Blob): Promise<Processed> {
  const p = viaWorker(file, false);
  if (p) {
    try {
      return await p;
    } catch {
      /* e.g. a format the worker can't decode: try the main-thread path */
    }
  }
  const src = await decode(file);
  const full = await draw(src, LONG_EDGE, 0.86);
  const thumb = await draw(src, THUMB_EDGE, 0.78);
  if ("close" in src) src.close();
  return { full: full.blob, thumb: thumb.blob, width: full.w, height: full.h };
}

/**
 * When a photo was taken: EXIF DateTimeOriginal for photos picked from the
 * gallery (camera local time, read as India time); null if absent.
 */
export async function takenAt(file: Blob): Promise<Date | null> {
  try {
    const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (buf.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off + 4 < buf.byteLength) {
      const marker = buf.getUint16(off);
      const len = buf.getUint16(off + 2);
      if (marker === 0xffe1 && buf.getUint32(off + 4) === 0x45786966) return readExif(buf, off + 10);
      if ((marker & 0xff00) !== 0xff00) break;
      off += 2 + len;
    }
  } catch {
    /* unreadable metadata is fine */
  }
  return null;
}

function readExif(v: DataView, tiff: number): Date | null {
  const le = v.getUint16(tiff) === 0x4949;
  const u16 = (o: number) => v.getUint16(o, le);
  const u32 = (o: number) => v.getUint32(o, le);
  const ifd = (start: number, tag: number) => {
    const n = u16(start);
    for (let i = 0; i < n; i++) {
      const e = start + 2 + i * 12;
      if (u16(e) === tag) return e;
    }
    return -1;
  };
  const ifd0 = tiff + u32(tiff + 4);
  const exifPtr = ifd(ifd0, 0x8769);
  if (exifPtr < 0) return null;
  const exif = tiff + u32(exifPtr + 8);
  const dto = ifd(exif, 0x9003);
  if (dto < 0) return null;
  const at = tiff + u32(dto + 8);
  let s = "";
  for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(at + i));
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A couple photo for "Our story": sharp on big phones, light to load. */
export async function prepareCouplePhoto(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const src = await decode(file);
  const out = await draw(src, 1800, 0.85);
  if ("close" in src) src.close();
  return { blob: out.blob, width: out.w, height: out.h };
}

/**
 * The couple's designed initials as a PNG. A photo or scan of the card usually
 * has a light paper background: with clearLight on, light pixels fade to
 * transparent and the result is trimmed to the artwork, so it sits cleanly on
 * maroon or ivory.
 */
export async function prepareMonogram(file: Blob, clearLight: boolean): Promise<Blob> {
  const src = await decode(file);
  const sw = "naturalWidth" in src ? src.naturalWidth : src.width;
  const sh = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, 900 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  if ("close" in src) src.close();
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (clearLight) {
        // Lightness 0..1; anything near paper-white fades out smoothly.
        const l = (Math.max(d[i], d[i + 1], d[i + 2]) + Math.min(d[i], d[i + 1], d[i + 2])) / 510;
        const sat = (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
        const fade = l > 0.93 ? 0 : l > 0.8 && sat < 0.25 ? (0.93 - l) / 0.13 : 1;
        d[i + 3] = Math.round(d[i + 3] * fade);
      }
      if (d[i + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (maxX < 0) throw new Error("empty_image");
  const pad = 6;
  const cx = Math.max(0, minX - pad), cy = Math.max(0, minY - pad);
  const cw = Math.min(w, maxX + pad + 1) - cx, ch = Math.min(h, maxY + pad + 1) - cy;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")!.drawImage(c, cx, cy, cw, ch, 0, 0, cw, ch);
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("encode_failed"))), "image/png"));
}

/** Send a prepared file to a signed upload target from our API. */
export async function putToTarget(t: { url: string; headers: Record<string, string> }, blob: Blob) {
  const res = await fetch(t.url, { method: "PUT", headers: t.headers, body: blob });
  if (!res.ok) throw new Error(`upload_failed_${res.status}`);
}
