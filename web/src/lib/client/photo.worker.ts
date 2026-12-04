/// <reference lib="webworker" />
/**
 * Photo processing off the main thread, so the screen never freezes while a
 * photo is resized and re-encoded (a frozen screen is what made taps feel
 * ignored). Receives a Blob (picked photo) or ImageBitmap (camera frame),
 * returns a high-quality JPEG (long edge 2560) and a thumbnail (480). Re-encoding
 * drops all metadata, including GPS location.
 */
type In = { id: number; source: Blob | ImageBitmap; mirror?: boolean };

const LONG_EDGE = 2560;
const THUMB_EDGE = 480;

async function encode(src: ImageBitmap, edge: number, quality: number, mirror: boolean) {
  const scale = Math.min(1, edge / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, 0, 0, w, h);
  return { blob: await canvas.convertToBlob({ type: "image/jpeg", quality }), w, h };
}

self.onmessage = async (e: MessageEvent<In>) => {
  const { id, source, mirror = false } = e.data;
  try {
    const bmp = source instanceof Blob ? await createImageBitmap(source, { imageOrientation: "from-image" }) : source;
    const full = await encode(bmp, LONG_EDGE, 0.86, mirror);
    const thumb = await encode(bmp, THUMB_EDGE, 0.78, mirror);
    bmp.close();
    (self as unknown as Worker).postMessage({ id, ok: true, full: full.blob, thumb: thumb.blob, width: full.w, height: full.h });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String((err as Error)?.message ?? err) });
  }
};
