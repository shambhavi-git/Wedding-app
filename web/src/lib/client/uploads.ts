"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ApiError, api } from "./api";
import { processPhoto, takenAt } from "./image";

/**
 * The photo queue. A photo is saved on the phone (IndexedDB) the moment it is
 * taken, before anything touches the network, so nothing is lost when signal
 * drops or the app is closed. A worker uploads in order with backoff and
 * resumes whenever the app opens or signal returns. The UI shows an honest
 * count of what is still waiting.
 */
export type QueueItem = {
  id: string;
  weddingId: string;
  functionId: string | null;
  takenAt: string | null;
  createdAt: number;
  state: "waiting" | "uploading" | "needs_function" | "failed";
  attempts: number;
  error?: string;
  full?: Blob;
  thumb?: Blob;
  width?: number;
  height?: number;
  original?: Blob;
};

const DB = "jharokha";
const STORE = "uploads";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r ? (r as IDBRequest<T>).result : undefined);
    t.onerror = () => reject(t.error);
  });
}

const put = (item: QueueItem) => tx("readwrite", (s) => s.put(item));
const remove = (id: string) => tx("readwrite", (s) => s.delete(id));
const all = async () => ((await tx<QueueItem[]>("readonly", (s) => s.getAll())) ?? []).sort((a, b) => a.createdAt - b.createdAt);

// ---------------------------------------------------------------- store for React

type Snapshot = { items: Omit<QueueItem, "full" | "thumb" | "original">[]; uploaded: number };
let snapshot: Snapshot = { items: [], uploaded: 0 };
const listeners = new Set<() => void>();

async function refresh() {
  const items = (await all()).map(({ full: _f, thumb: _t, original: _o, ...rest }) => rest);
  snapshot = { ...snapshot, items };
  listeners.forEach((l) => l());
}

export function useUploadQueue(weddingId: string) {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
    () => snapshot,
  );
  useEffect(() => {
    startWorker();
  }, []);
  const mine = snap.items.filter((i) => i.weddingId === weddingId);
  return {
    items: mine,
    waiting: mine.filter((i) => i.state === "waiting" || i.state === "uploading").length,
    needsFunction: mine.filter((i) => i.state === "needs_function"),
    failed: mine.filter((i) => i.state === "failed"),
    uploaded: snap.uploaded,
  };
}

// ---------------------------------------------------------------- adding photos

/** Save photos to the phone queue straight away; processing happens next. */
export async function enqueue(weddingId: string, files: File[], opts: { functionId?: string | null; fromCamera?: boolean }) {
  for (const file of files) {
    if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) continue;
    const t = opts.fromCamera ? new Date() : ((await takenAt(file)) ?? (file.lastModified ? new Date(file.lastModified) : null));
    await put({
      id: crypto.randomUUID(),
      weddingId,
      functionId: opts.functionId ?? null,
      takenAt: t ? t.toISOString() : null,
      createdAt: Date.now(),
      state: "waiting",
      attempts: 0,
      original: file,
    });
  }
  await refresh();
  kick();
}

/** A camera shot already resized in the background: queue it as-is. */
export async function enqueueProcessed(
  weddingId: string,
  photo: { full: Blob; thumb: Blob; width: number; height: number },
  opts: { functionId: string | null },
) {
  await put({
    id: crypto.randomUUID(),
    weddingId,
    functionId: opts.functionId,
    takenAt: new Date().toISOString(),
    createdAt: Date.now(),
    state: "waiting",
    attempts: 0,
    full: photo.full,
    thumb: photo.thumb,
    width: photo.width,
    height: photo.height,
  });
  await refresh();
  kick();
}

export async function setFunction(id: string, functionId: string) {
  const item = (await all()).find((i) => i.id === id);
  if (!item) return;
  await put({ ...item, functionId, state: "waiting", attempts: 0, error: undefined });
  await refresh();
  kick();
}

export async function retryAll() {
  for (const i of await all()) if (i.state === "failed") await put({ ...i, state: "waiting", attempts: 0 });
  await refresh();
  kick();
}

export async function discard(id: string) {
  await remove(id);
  await refresh();
}

// ---------------------------------------------------------------- worker

let running = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
const onUploadedFns = new Set<(weddingId: string) => void>();
export const onUploaded = (fn: (weddingId: string) => void) => {
  onUploadedFns.add(fn);
  return () => onUploadedFns.delete(fn);
};

function startWorker() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("online", kick);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && kick());
  // Ask the browser not to evict the queue under storage pressure.
  navigator.storage?.persist?.().catch(() => {});
  refresh().then(kick);
}

function kick() {
  if (timer) clearTimeout(timer);
  timer = null;
  void run();
}

async function putPart(url: string, headers: Record<string, string>, blob: Blob) {
  const res = await fetch(url, { method: "PUT", headers, body: blob });
  if (!res.ok && res.status !== 409) throw new ApiError("upload_failed", res.status);
}

async function run() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const items = await all();
      const next = items.find((i) => i.state === "waiting" || i.state === "uploading");
      if (!next) break;
      if (!navigator.onLine) break;
      try {
        let item = next;
        if (!item.full) {
          const p = await processPhoto(item.original!);
          item = { ...item, full: p.full, thumb: p.thumb, width: p.width, height: p.height, original: undefined };
        }
        item = { ...item, state: "uploading" };
        await put(item);
        await refresh();
        const reg = await api<{ uploads: { orig: { url: string; headers: Record<string, string> }; thumb: { url: string; headers: Record<string, string> } | null }; status: string }>(
          `/api/w/${item.weddingId}/media`,
          {
            body: {
              id: item.id,
              functionId: item.functionId,
              contentType: "image/jpeg",
              bytes: item.full!.size,
              width: item.width,
              height: item.height,
              takenAt: item.takenAt,
              hasThumb: true,
            },
          },
        );
        if (reg.status !== "live") {
          await putPart(reg.uploads.orig.url, reg.uploads.orig.headers, item.full!);
          if (reg.uploads.thumb) await putPart(reg.uploads.thumb.url, reg.uploads.thumb.headers, item.thumb!);
          await api(`/api/w/${item.weddingId}/media/${item.id}/complete`, { method: "POST" });
        }
        await remove(item.id);
        snapshot = { ...snapshot, uploaded: snapshot.uploaded + 1 };
        await refresh();
        onUploadedFns.forEach((f) => f(item.weddingId));
      } catch (e) {
        const code = e instanceof ApiError ? e.code : "upload_failed";
        const cur = (await all()).find((i) => i.id === next.id);
        if (!cur) continue;
        if (code === "pick_function") {
          await put({ ...cur, state: "needs_function", error: code });
        } else if (code === "photo_limit_reached" || code === "not_member" || code === "removed") {
          // Not temporary: keep the photo on the phone and tell the guest why.
          await put({ ...cur, state: "failed", attempts: cur.attempts + 1, error: code });
        } else if (code === "offline" || (e instanceof ApiError && (e.status === 0 || e.status >= 500 || e.status === 409 || e.status === 429))) {
          // Temporary: back off and retry (honest count stays visible).
          const attempts = cur.attempts + 1;
          await put({ ...cur, state: "waiting", attempts, error: code });
          await refresh();
          timer = setTimeout(kick, Math.min(60_000, 2000 * 2 ** Math.min(attempts, 5)));
          break;
        } else {
          await put({ ...cur, state: "failed", attempts: cur.attempts + 1, error: code });
        }
        await refresh();
      }
    }
  } finally {
    running = false;
  }
}
