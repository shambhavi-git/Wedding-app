"use client";

/**
 * On-device text reading for invites: photos of the card, PDFs, and video
 * invites (frames sampled across the video). Uses Tesseract (English + Hindi)
 * running in the browser; text PDFs are read directly without OCR. Nothing is
 * uploaded to any service.
 */
export type Progress = (label: string, fraction: number) => void;

type Worker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let workerPromise: Promise<Worker> | null = null;

async function worker(progress: Progress): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      progress("Getting the reader ready…", 0.05);
      return createWorker(["eng", "hin"], 1, {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "loading language traineddata") progress("Learning English and Hindi…", 0.05 + m.progress * 0.15);
        },
      });
    })();
    workerPromise.catch(() => (workerPromise = null));
  }
  return workerPromise;
}

async function canvasFrom(src: CanvasImageSource, w: number, h: number, maxEdge = 2200) {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

async function ocrCanvas(c: HTMLCanvasElement, progress: Progress, at: number, span: number, label: string) {
  const w = await worker(progress);
  progress(label, at);
  const { data } = await w.recognize(c);
  progress(label, at + span);
  return data.text;
}

async function readImage(file: Blob, progress: Progress, at: number, span: number, label: string) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const c = await canvasFrom(bmp, bmp.width, bmp.height);
  bmp.close();
  return ocrCanvas(c, progress, at, span, label);
}

async function readPdf(file: Blob, progress: Progress) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = Math.min(doc.numPages, 8);
  const out: string[] = [];
  for (let i = 1; i <= pages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // Rebuild lines from text runs (y position changes = new line).
    let lastY: number | null = null;
    let line = "";
    const lines: string[] = [];
    for (const item of content.items as { str: string; transform: number[] }[]) {
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        lines.push(line);
        line = "";
      }
      line += (line && !line.endsWith(" ") ? " " : "") + item.str;
      lastY = y;
    }
    lines.push(line);
    const text = lines.join("\n").trim();
    if (text.replace(/\s/g, "").length > 40) {
      out.push(text);
      progress(`Reading page ${i} of ${pages}…`, 0.2 + (0.75 * i) / pages);
    } else {
      // Scanned/designed PDF: render the page and read the picture.
      const viewport = page.getViewport({ scale: 2 });
      const c = document.createElement("canvas");
      c.width = viewport.width;
      c.height = viewport.height;
      await page.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport }).promise;
      out.push(await ocrCanvas(c, progress, 0.2 + (0.75 * (i - 1)) / pages, 0.75 / pages, `Reading page ${i} of ${pages}…`));
    }
  }
  return out.join("\n");
}

async function readVideo(file: Blob, progress: Progress) {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("video_unreadable"));
    });
    const duration = Math.min(video.duration || 0, 600);
    const n = Math.max(4, Math.min(14, Math.round(duration / 4)));
    const texts: string[] = [];
    for (let i = 0; i < n; i++) {
      video.currentTime = Math.min(duration - 0.1, ((i + 0.5) * duration) / n);
      await new Promise<void>((r) => (video.onseeked = () => r()));
      const c = await canvasFrom(video, video.videoWidth, video.videoHeight, 1600);
      const t = await ocrCanvas(c, progress, 0.2 + (0.75 * i) / n, 0.75 / n, `Watching the invite… ${i + 1}/${n}`);
      if (t.trim() && !texts.includes(t.trim())) texts.push(t.trim());
    }
    return texts.join("\n");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readInviteFiles(files: File[], progress: Progress): Promise<string> {
  const parts: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const label = files.length > 1 ? `Reading picture ${i + 1} of ${files.length}…` : "Reading your invite…";
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) parts.push(await readPdf(f, progress));
    else if (f.type.startsWith("video/")) parts.push(await readVideo(f, progress));
    else parts.push(await readImage(f, progress, 0.2 + (0.75 * i) / files.length, 0.75 / files.length, label));
  }
  progress("Almost done…", 0.97);
  return parts.join("\n");
}
