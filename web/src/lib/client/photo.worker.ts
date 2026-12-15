/// <reference lib="webworker" />
/**
 * Photo processing off the main thread, so the screen never freezes while a
 * photo is resized and re-encoded (a frozen screen is what made taps feel
 * ignored). Receives a Blob (picked photo), an ImageBitmap or a VideoFrame
 * (camera shot), returns a high-quality JPEG (long edge 2560) and a thumbnail
 * (480). Re-encoding drops all metadata, including GPS location.
 *
 * Camera shots arrive as VideoFrames: grabbing one on the main thread is
 * instant (no pixel copy). They are copied here straight away, already at the
 * final size, and released at once - a camera only has a few frame buffers and
 * holding them would freeze the viewfinder. When asked, a small preview (the
 * viewfinder's crop) is sent back first for the "photo flies to the corner"
 * animation. Encoding then runs one photo at a time to keep memory low on
 * phones when many shots are taken quickly.
 */
type Preview = { sx: number; sy: number; sw: number; sh: number; w: number; h: number };
/** expect: the picture's size as the page shows it, to catch a frame that comes out sideways. */
type In = { id: number; source: Blob | ImageBitmap | VideoFrame; mirror?: boolean; preview?: Preview; expect?: { w: number; h: number } };

const LONG_EDGE = 2560;
const THUMB_EDGE = 480;
const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);
const isFrame = (s: unknown): s is VideoFrame => typeof VideoFrame !== "undefined" && s instanceof VideoFrame;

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

/** A camera frame, copied at (at most) the final photo size and released. */
async function fromFrame(frame: VideoFrame): Promise<ImageBitmap> {
  try {
    const fw = frame.displayWidth;
    const fh = frame.displayHeight;
    const scale = Math.min(1, LONG_EDGE / Math.max(fw, fh));
    return scale < 1
      ? await createImageBitmap(frame, { resizeWidth: Math.round(fw * scale), resizeHeight: Math.round(fh * scale), resizeQuality: "high" })
      : await createImageBitmap(frame);
  } finally {
    frame.close();
  }
}

function sendPreview(id: number, bmp: ImageBitmap, p: Preview, mirror: boolean) {
  // The crop was measured on the full camera frame (centred); bmp may be smaller.
  const k = bmp.width / Math.max(1, p.sw + 2 * p.sx);
  const c = new OffscreenCanvas(p.w, p.h);
  const ctx = c.getContext("2d")!;
  if (mirror) {
    ctx.translate(p.w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(bmp, p.sx * k, p.sy * k, p.sw * k, p.sh * k, 0, 0, p.w, p.h);
  const out = c.transferToImageBitmap();
  post({ id, preview: out }, [out]);
}

let chain: Promise<unknown> = Promise.resolve();

self.onmessage = async (e: MessageEvent<In>) => {
  const { id, source, mirror = false, preview, expect } = e.data;
  let bmp: ImageBitmap;
  try {
    bmp = source instanceof Blob ? await createImageBitmap(source, { imageOrientation: "from-image" }) : isFrame(source) ? await fromFrame(source) : source;
    if (expect && expect.w !== expect.h && bmp.width > bmp.height !== expect.w > expect.h) {
      // Sideways (a phone that leaves rotation to the page): the caller takes it the older way.
      bmp.close();
      throw new Error("frame_rotated");
    }
  } catch (err) {
    post({ id, ok: false, error: String((err as Error)?.message ?? err) });
    return;
  }
  if (preview) {
    try {
      sendPreview(id, bmp, preview, mirror);
    } catch {
      post({ id, preview: null });
    }
  }
  const job = chain.then(async () => {
    try {
      const full = await encode(bmp, LONG_EDGE, 0.86, mirror);
      const thumb = await encode(bmp, THUMB_EDGE, 0.78, mirror);
      post({ id, ok: true, full: full.blob, thumb: thumb.blob, width: full.w, height: full.h });
    } catch (err) {
      post({ id, ok: false, error: String((err as Error)?.message ?? err) });
    } finally {
      bmp.close();
    }
  });
  chain = job;
};
