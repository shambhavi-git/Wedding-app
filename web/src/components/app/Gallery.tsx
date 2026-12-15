"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { onUploaded } from "@/lib/client/uploads";
import { can, type Photo } from "@/lib/client/types";
import { relative, plural } from "@/lib/client/format";
import { tr } from "@/lib/client/i18n";
import { useBackClose } from "@/lib/client/backClose";
import { Sheet, Spinner, useConfirm, useToast } from "@/components/ui/kit";
import { IconChevronLeft, IconChevronRight, IconDownload, IconEyeOff, IconEye, IconFlag, IconMove, IconShare, IconTrash, IconX, IconGallery } from "@/components/motifs/Icons";

type Page = { items: Photo[]; nextBefore: string | null };

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Photos the current person can see, newest first; polls for new ones. */
export function usePhotos(functionId: string | null, opts: { mine?: boolean; poll?: boolean } = {}) {
  const b = useBundle();
  const [items, setItems] = useState<Photo[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // True while we are showing the copy saved on this phone because the server could not be reached.
  const [stale, setStale] = useState(false);
  const newest = useRef<string | null>(null);
  const qs = (extra: Record<string, string>) =>
    new URLSearchParams({ ...(functionId ? { function: functionId } : {}), ...(opts.mine ? { mine: "1" } : {}), ...extra }).toString();

  const cacheKey = `jh:photos:${b.wedding.id}:${functionId ?? "all"}:${opts.mine ? "mine" : "all"}`;

  const load = useCallback(async () => {
    // Show the last page seen on this phone straight away (photo files are kept by the service worker).
    let cached: Page | null = null;
    try {
      cached = JSON.parse(localStorage.getItem(cacheKey) ?? "null") as Page | null;
    } catch {}
    if (cached?.items?.length) {
      setItems(cached.items);
      setNext(cached.nextBefore);
      newest.current = cached.items[0]?.createdAt ?? null;
      setLoading(false);
    } else setLoading(true);
    try {
      const r = await api<Page>(`/api/w/${b.wedding.id}/media?${qs({ limit: "60" })}`);
      setItems(r.items);
      setNext(r.nextBefore);
      newest.current = r.items[0]?.createdAt ?? null;
      setError(null);
      setStale(false);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(r));
      } catch {
        /* storage full */
      }
    } catch (e) {
      if (cached?.items?.length) setStale(true);
      else setError(friendly(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.wedding.id, functionId, opts.mine, cacheKey]);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const r = await api<Page>(`/api/w/${b.wedding.id}/media?${qs(newest.current ? { since: newest.current, limit: "60" } : { limit: "60" })}`);
      setStale(false);
      if (r.items.length) {
        newest.current = r.items[0].createdAt;
        setItems((cur) => {
          const ids = new Set(cur.map((c) => c.id));
          return [...r.items.filter((x) => !ids.has(x.id)), ...cur];
        });
      }
    } catch {
      /* offline: keep what we have, and say so */
      setStale(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.wedding.id, functionId, opts.mine]);

  const more = useCallback(async () => {
    if (!next) return;
    const r = await api<Page>(`/api/w/${b.wedding.id}/media?${qs({ before: next, limit: "60" })}`);
    setItems((cur) => [...cur, ...r.items.filter((x) => !cur.some((c) => c.id === x.id))]);
    setNext(r.nextBefore);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.wedding.id, functionId, next, opts.mine]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (opts.poll === false) return;
    const t = setInterval(() => void poll(), 15_000);
    const off = onUploaded((wid) => wid === b.wedding.id && void poll());
    return () => {
      clearInterval(t);
      off();
    };
  }, [poll, opts.poll, b.wedding.id]);

  const remove = (id: string) => setItems((cur) => cur.filter((x) => x.id !== id));
  const patch = (id: string, p: Partial<Photo>) => setItems((cur) => cur.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return { items, loading, error, stale, more, hasMore: Boolean(next), reload: load, remove, patch };
}

/* ---------------------------------------------------------------- grid */

/**
 * Photos fade and settle in once they've loaded (`.img-in`); their tile
 * already has its final size, so nothing on the page moves. The ref covers
 * images that were already in the phone's cache before React saw them.
 */
const onImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => e.currentTarget.classList.add("is-loaded");
const markLoaded = (el: HTMLImageElement | null) => {
  if (el?.complete && el.naturalWidth) el.classList.add("is-loaded");
};

export function PhotoGrid({ photos, onOpen, hasMore, onMore }: { photos: Photo[]; onOpen: (i: number) => void; hasMore: boolean; onMore: () => void }) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hasMore || !sentinel.current) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && onMore(), { rootMargin: "600px" });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [hasMore, onMore]);
  return (
    <>
      <div className="grid grid-cols-3 gap-1">
        {photos.map((p, i) => (
          <button key={p.id} data-pid={p.id} onClick={() => onOpen(i)} aria-label={tr(p.hidden ? "Open photo {n} by {name} (hidden)" : "Open photo {n} by {name}", { n: i + 1, name: p.uploaderName })} className="tap fade relative aspect-square overflow-hidden rounded-md bg-surface-2" style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
            {p.thumbUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URLs
              <img ref={markLoaded} onLoad={onImgLoad} src={p.thumbUrl} alt={tr("Photo by {name}", { name: p.uploaderName })} loading="lazy" decoding="async" className="img-in h-full w-full object-cover" />
            )}
            {(p.hidden || p.status === "pending") && (
              <span className="absolute left-1 top-1 rounded-full bg-bg-deeper/75 px-2 py-0.5 text-[10px] text-primary-ink">{p.hidden ? "Hidden" : "Processing"}</span>
            )}
          </button>
        ))}
      </div>
      {hasMore && <div ref={sentinel} className="py-6"><Spinner className="h-8 w-8" /></div>}
    </>
  );
}

/** A short row of the latest photos of one function. */
export function PhotoStrip({ functionId }: { functionId: string }) {
  const b = useBundle();
  const { items, loading } = usePhotos(functionId, { poll: false });
  if (loading) return <div className="flex gap-1.5">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20 w-20" />)}</div>;
  if (!items.length) return <p className="card px-4 py-5 text-center text-[15px] text-ink-soft">{tr("No photos yet - be the first to add one.")}</p>;
  return (
    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {items.slice(0, 12).map((p) => (
        <Link key={p.id} href={`/w/${b.wedding.id}/gallery?f=${functionId}`} className="tap h-24 w-24 flex-none overflow-hidden rounded-xl bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.thumbUrl && <img ref={markLoaded} onLoad={onImgLoad} src={p.thumbUrl} alt="" loading="lazy" className="img-in h-full w-full object-cover" />}
        </Link>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- lightbox */

export function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  onRemoved,
  onPatched,
}: {
  photos: Photo[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onRemoved: (id: string) => void;
  onPatched: (id: string, p: Partial<Photo>) => void;
}) {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [moveOpen, setMoveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const zoomer = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const chrome = useRef<HTMLDivElement[]>([]);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; axis: "x" | "y" | null } | null>(null);
  const busyMove = useRef(false);
  const closing = useRef(false);
  const p = photos[index];
  const fn = b.functions.find((f) => f.id === p?.functionId);
  const mod = can(b.me, "photos");

  /** Where the photo sits in the stage, as a transform that puts it over its grid thumbnail. */
  const overThumb = useCallback((photo: Photo) => {
    const s = stage.current;
    const el = document.querySelector<HTMLElement>(`[data-pid="${CSS.escape(photo.id)}"]`);
    if (!s || !el) return null;
    const r = el.getBoundingClientRect();
    const S = s.getBoundingClientRect();
    if (!r.width || !S.width || r.bottom < S.top || r.top > S.bottom) return null;
    // The photo is shown "contain" in the middle of the stage; work out its box.
    const a = photo.width && photo.height ? photo.width / photo.height : 1;
    const w = Math.min(S.width, S.height * a);
    const h = w / a;
    const sc = Math.max(r.width / w, r.height / h);
    // Translate in % of the stage so it stays right inside the zoomed laptop frame.
    const tx = ((r.left + r.width / 2 - (S.left + S.width / 2)) / S.width) * 100;
    const ty = ((r.top + r.height / 2 - (S.top + S.height / 2)) / S.height) * 100;
    return `translate(${tx}%, ${ty}%) scale(${sc})`;
  }, []);

  // Opening: the photo grows out of its thumbnail while the dark backdrop fades in.
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const from = p ? overThumb(p) : null;
    shade.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    chrome.current.forEach((c) => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 80, easing: "ease-out", fill: "backwards" }));
    zoomer.current?.animate(
      from ? [{ transform: from, opacity: 0.6 }, { transform: "none", opacity: 1 }] : [{ transform: "scale(0.94)", opacity: 0 }, { transform: "none", opacity: 1 }],
      { duration: from ? 340 : 240, easing: EASE },
    );
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new photo is in the middle: put the strip back to rest before the screen paints.
  useLayoutEffect(() => {
    const t = track.current;
    if (!t) return;
    t.style.transition = "none";
    t.style.transform = "";
    if (shade.current) shade.current.style.opacity = "";
    busyMove.current = false;
  }, [index]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reducedMotion() || !p) return onClose();
    const to = overThumb(p);
    const t = track.current;
    const z = zoomer.current;
    const opts = { duration: to ? 280 : 200, easing: EASE, fill: "forwards" as const };
    // Keep whatever a swipe-down left on the strip, and carry on from there.
    const start = t?.style.transform || "none";
    if (t) t.style.transition = "none";
    chrome.current.forEach((c) => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }));
    shade.current?.animate([{ opacity: Number(shade.current.style.opacity || 1) }, { opacity: 0 }], opts);
    t?.animate([{ transform: start }, { transform: "none" }], opts);
    const anim = z?.animate(to ? [{ transform: "none" }, { transform: to, opacity: 0.85 }] : [{ transform: "none", opacity: 1 }, { transform: "scale(0.92)", opacity: 0 }], opts);
    if (anim) anim.onfinish = () => onClose();
    else onClose();
  }, [p, overThumb, onClose]);

  /** Slide to the next (+1) or previous (-1) photo, or spring back (0). */
  const settle = useCallback(
    (dir: -1 | 0 | 1) => {
      const t = track.current;
      const target = index + dir;
      if (!t || busyMove.current) return;
      if (dir !== 0 && (target < 0 || target >= photos.length)) dir = 0;
      if (reducedMotion() && dir !== 0) return onIndex(target);
      busyMove.current = dir !== 0;
      t.style.transition = `transform ${dir ? 300 : 260}ms ${EASE}`;
      t.style.transform = dir ? `translate3d(${-dir * 100}%, 0, 0)` : "";
      if (shade.current) shade.current.style.opacity = "";
      if (!dir) return;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        t.removeEventListener("transitionend", finish);
        onIndex(target);
      };
      t.addEventListener("transitionend", finish);
      setTimeout(finish, 360); // in case transitionend never fires
    },
    [index, photos.length, onIndex],
  );

  // Back closes the photo (with its shrink-back animation) and stays on the page.
  useBackClose(true, close);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") settle(1);
      if (e.key === "ArrowLeft") settle(-1);
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settle, close]);

  // Swipe: the photo follows the finger. Sideways changes photo, down closes.
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 1) {
      // Two fingers: a pinch to zoom, not a swipe.
      if (drag.current) settle(0);
      drag.current = null;
      return;
    }
    if (busyMove.current || closing.current) return;
    drag.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, dy: 0, axis: null };
    if (track.current) track.current.style.transition = "none";
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const d = drag.current;
    const t = track.current;
    const s = stage.current;
    if (!d || !t || !s) return;
    // Screen pixels to the app's own pixels (the laptop frame is zoomed).
    const k = s.getBoundingClientRect().width / (s.offsetWidth || 1) || 1;
    d.dx = (e.touches[0].clientX - d.x) / k;
    d.dy = (e.touches[0].clientY - d.y) / k;
    if (!d.axis && Math.hypot(d.dx, d.dy) > 8) d.axis = Math.abs(d.dx) > Math.abs(d.dy) ? "x" : "y";
    if (d.axis === "x") {
      const edge = (d.dx > 0 && index === 0) || (d.dx < 0 && index === photos.length - 1);
      t.style.transform = `translate3d(${edge ? d.dx * 0.3 : d.dx}px, 0, 0)`;
    } else if (d.axis === "y" && d.dy > 0) {
      t.style.transform = `translate3d(0, ${d.dy}px, 0) scale(${Math.max(0.8, 1 - d.dy / 1200)})`;
      if (shade.current) shade.current.style.opacity = String(Math.max(0.25, 1 - d.dy / 380));
    }
  };
  const onTouchEnd = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.axis) return;
    const w = stage.current?.offsetWidth ?? 360;
    if (d.axis === "x") settle(d.dx < -Math.min(70, w * 0.18) ? 1 : d.dx > Math.min(70, w * 0.18) ? -1 : 0);
    else if (d.dy > 110) close();
    else settle(0);
  };

  if (!p) return null;

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      await api(`/api/w/${b.wedding.id}/media/${p.id}`, { body: { action, ...extra } });
      return true;
    } catch (e) {
      toast(friendly(e), "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const url = `/api/w/${b.wedding.id}/media/${p.id}`;
    try {
      if (navigator.share && navigator.canShare && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        const blob = await (await fetch(p.fullUrl ?? url)).blob();
        const file = new File([blob], `${b.wedding.title} - ${fn?.name ?? "photo"}.jpg`, { type: "image/jpeg" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          return;
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <div className="fixed inset-0 z-[55] flex flex-col" role="dialog" aria-label="Photo">
      <div ref={shade} className="absolute inset-0 bg-[#0d0205]" aria-hidden="true" />
      <div ref={(el) => { if (el) chrome.current[0] = el; }} className="safe-top relative z-10 flex items-center justify-between px-3 pb-2 text-primary-ink">
        <button onClick={close} aria-label="Close" className="tap grid h-11 w-11 place-items-center rounded-full bg-white/10"><IconX className="h-5 w-5" /></button>
        <div className="min-w-0 px-2 text-center">
          <p className="truncate font-display text-lg">{fn ? tr(fn.name) : ""}</p>
          <p className="text-xs text-primary-ink/60">{tr("by {name}", { name: p.mine ? tr("you") : p.uploaderName })} · {relative(p.createdAt)}</p>
        </div>
        <span className="w-11 text-right text-xs tabular-nums text-primary-ink/60">{index + 1}/{photos.length}</span>
      </div>
      <div ref={stage} className="relative flex-1 overflow-hidden [touch-action:pinch-zoom]" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
        <div ref={track} className="absolute inset-0 will-change-transform">
          {[-1, 0, 1].map((off) => {
            const q = photos[index + off];
            if (!q) return null;
            return (
              <div key={q.id} className="absolute inset-0" style={{ transform: `translate3d(${off * 100}%, 0, 0)` }} aria-hidden={off !== 0}>
                <div ref={off === 0 ? zoomer : undefined} className="absolute inset-0">
                  {/* The small copy is already on the phone: show it at once, the full photo fades in over it. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {q.thumbUrl && q.fullUrl && <img src={q.thumbUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none object-contain" />}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img ref={markLoaded} onLoad={onImgLoad} src={q.fullUrl ?? q.thumbUrl ?? ""} alt={tr("Photo by {name}", { name: q.uploaderName })} draggable={false} className="lb-img absolute inset-0 h-full w-full select-none object-contain" />
                </div>
              </div>
            );
          })}
        </div>
        {index > 0 && <button aria-label="Previous" onClick={() => settle(-1)} className="absolute left-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white sm:grid"><IconChevronLeft className="h-6 w-6" /></button>}
        {index < photos.length - 1 && <button aria-label="Next" onClick={() => settle(1)} className="absolute right-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white sm:grid"><IconChevronRight className="h-6 w-6" /></button>}
      </div>
      <div ref={(el) => { if (el) chrome.current[1] = el; }} className="safe-bottom relative z-10 flex justify-around px-2 pt-3 text-primary-ink">
        <Action icon={typeof navigator !== "undefined" && "share" in navigator ? IconShare : IconDownload} label={tr("Save")} onClick={() => void download()} />
        {!p.mine && <Action icon={IconFlag} label={tr("Report")} disabled={busy} onClick={async () => {
          if (await confirm({ title: tr("Report this photo?"), body: tr("The family will review it. It stays private to the wedding."), action: tr("Report") })) {
            if (await act("report")) toast(tr("Thank you. The family will take a look."));
          }
        }} />}
        {mod && <Action icon={p.hidden ? IconEye : IconEyeOff} label={p.hidden ? "Unhide" : "Hide"} disabled={busy} onClick={async () => {
          if (await act(p.hidden ? "unhide" : "hide")) {
            onPatched(p.id, { hidden: !p.hidden });
            toast(p.hidden ? "Visible to guests again" : "Hidden from guests");
          }
        }} />}
        {mod && <Action icon={IconMove} label="Move" onClick={() => setMoveOpen(true)} />}
        {mod && <Action icon={IconTrash} label="Remove" disabled={busy} onClick={async () => {
          if (await confirm({ title: "Ask us to remove this photo?", body: "It's hidden from guests straight away. Our team removes it for good, usually within 24 hours. It still counts toward your photo space.", action: "Ask to remove" })) {
            if (await act("request_removal")) {
              onPatched(p.id, { hidden: true });
              toast("Hidden from guests. We'll remove it shortly.");
            }
          }
        }} />}
      </div>
      <Sheet open={moveOpen} onClose={() => setMoveOpen(false)} title="Move to another function">
        <div className="space-y-2">
          {b.functions.map((f) => (
            <button key={f.id} disabled={f.id === p.functionId || busy} className="card flex w-full items-center justify-between p-4 text-left disabled:opacity-50" onClick={async () => {
              if (await act("move", { functionId: f.id })) {
                onPatched(p.id, { functionId: f.id });
                setMoveOpen(false);
                toast(`Moved to ${f.name}`);
              }
            }}>
              <span className="font-display text-xl text-ink">{f.name}</span>
              {f.id === p.functionId && <span className="text-sm text-ink-soft">Current</span>}
            </button>
          ))}
        </div>
      </Sheet>
      {node}
    </div>
  );
}

function Action({ icon: Icon, label, onClick, disabled }: { icon: (p: { className?: string }) => React.ReactElement; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className="tap flex min-w-[64px] flex-col items-center gap-1 rounded-2xl px-2 py-1.5 disabled:opacity-40">
      <Icon className="h-6 w-6" />
      <span className="text-xs">{label}</span>
    </button>
  );
}

/* ---------------------------------------------------------------- save all */

const SHARE_SET = 10;
const ZIP_SET = 60;

async function allPhotos(weddingId: string, functionId: string): Promise<Photo[]> {
  const all: Photo[] = [];
  let before: string | null = null;
  for (;;) {
    const qs: string = new URLSearchParams({ function: functionId, limit: "120", ...(before ? { before } : {}) }).toString();
    const r: Page = await api<Page>(`/api/w/${weddingId}/media?${qs}`);
    all.push(...r.items.filter((p) => p.status === "live" && p.fullUrl));
    if (!r.nextBefore) break;
    before = r.nextBefore;
  }
  return all;
}

const canShareFiles = () => {
  if (typeof navigator === "undefined" || !navigator.canShare) return false;
  try {
    return navigator.canShare({ files: [new File([new Blob(["x"], { type: "image/jpeg" })], "x.jpg", { type: "image/jpeg" })] });
  } catch {
    return false;
  }
};

/**
 * Save a whole function's photos. On phones: the share sheet in sets of 10
 * ("Save to Photos", Google Drive, Files...); each set needs one tap because
 * phones only allow sharing right after a tap. On laptops: ZIP files of up
 * to 60 photos so low-memory devices cope. Included from Utsav.
 */
export function DownloadAll({ functionId, functionName }: { functionId: string; functionName: string }) {
  const b = useBundle();
  const toast = useToast();
  const [state, setState] = useState<{ done: number; total: number } | null>(null);
  const [sets, setSets] = useState<{ photos: Photo[]; next: number } | null>(null);
  const [busySet, setBusySet] = useState(false);
  if (!b.tools.includes("download_all")) return null;
  const phone = /iPhone|iPad|Android/i.test(typeof navigator === "undefined" ? "" : navigator.userAgent) && canShareFiles();
  const fileName = (i: number) => `${b.wedding.title} - ${functionName} ${String(i + 1).padStart(4, "0")}.jpg`.replace(/[^\w &.-]+/g, "");

  async function start() {
    try {
      setState({ done: 0, total: 0 });
      const photos = await allPhotos(b.wedding.id, functionId);
      setState(null);
      if (!photos.length) return toast(tr("No photos to save yet."), "info");
      if (phone) return setSets({ photos, next: 0 });
      const { zipSync } = await import("fflate");
      setState({ done: 0, total: photos.length });
      for (let s = 0; s < photos.length; s += ZIP_SET) {
        const files: Record<string, Uint8Array> = {};
        for (const [i, p] of photos.slice(s, s + ZIP_SET).entries()) {
          files[fileName(s + i)] = new Uint8Array(await (await fetch(p.fullUrl!)).arrayBuffer());
          setState({ done: s + i + 1, total: photos.length });
        }
        const url = URL.createObjectURL(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${b.wedding.title} - ${functionName}${photos.length > ZIP_SET ? ` (part ${s / ZIP_SET + 1})` : ""}.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      toast(`${plural(photos.length, "photo")} downloaded`);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setState(null);
    }
  }

  async function shareNext() {
    if (!sets) return;
    setBusySet(true);
    try {
      const slice = sets.photos.slice(sets.next, sets.next + SHARE_SET);
      const files = await Promise.all(
        slice.map(async (p, i) => new File([await (await fetch(p.fullUrl!)).blob()], fileName(sets.next + i), { type: "image/jpeg" })),
      );
      await navigator.share({ files });
      const next = sets.next + slice.length;
      if (next >= sets.photos.length) {
        setSets(null);
        toast(`All ${plural(sets.photos.length, "photo")} shared`);
      } else setSets({ ...sets, next });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast(friendly(e), "error");
    } finally {
      setBusySet(false);
    }
  }

  return (
    <>
      <button className="btn btn-sm btn-ghost" disabled={Boolean(state)} onClick={() => void start()}>
        <IconDownload className="h-4 w-4" />
        {state ? (state.total ? tr("Preparing {done}/{total}", { done: state.done, total: state.total }) : tr("Gathering…")) : tr("Save all")}
      </button>
      <Sheet open={Boolean(sets)} onClose={() => setSets(null)} title={tr("Save {name}", { name: tr(functionName) })}>
        {sets && (
          <>
            <p className="-mt-1 mb-4 text-ink-soft">
              {tr("{n} photos, in sets of {size}.", { n: sets.photos.length, size: SHARE_SET })} {tr("Tap below, then choose")} <strong>Save Images</strong> (iPhone),{" "}
              <strong>Save to Photos</strong>, {tr("or")} <strong>Drive</strong>.
            </p>
            <div className="mb-4 h-2 overflow-hidden rounded-full bg-gold-pale">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(sets.next / sets.photos.length) * 100}%` }} />
            </div>
            <button className="btn btn-primary btn-block" disabled={busySet} onClick={() => void shareNext()}>
              {busySet ? tr("Preparing…") : tr("Save photos {from}-{to}", { from: sets.next + 1, to: Math.min(sets.next + SHARE_SET, sets.photos.length) })}
            </button>
          </>
        )}
      </Sheet>
    </>
  );
}

export function GalleryEmpty({ name }: { name?: string }) {
  return (
    <div className="card-royal mx-auto mt-4 flex flex-col items-center px-6 py-10 text-center">
      <IconGallery className="h-10 w-10 text-gold" />
      <h3 className="mt-3 font-display text-2xl font-semibold text-primary">{name ? tr("No photos from {name} yet", { name: tr(name) }) : tr("No photos yet")}</h3>
      <p className="mt-2 max-w-xs text-[15px] text-ink-soft">{tr("Tap the gold camera below to add the first one. Everyone at the wedding will see it here.")}</p>
    </div>
  );
}
