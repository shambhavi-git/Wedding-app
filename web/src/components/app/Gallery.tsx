"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { onUploaded } from "@/lib/client/uploads";
import { can, type Photo } from "@/lib/client/types";
import { relative, plural } from "@/lib/client/format";
import { Sheet, Spinner, useConfirm, useToast } from "@/components/ui/kit";
import { IconChevronLeft, IconChevronRight, IconDownload, IconEyeOff, IconEye, IconFlag, IconMove, IconShare, IconTrash, IconX, IconGallery } from "@/components/motifs/Icons";

type Page = { items: Photo[]; nextBefore: string | null };

/** Photos the current person can see, newest first; polls for new ones. */
export function usePhotos(functionId: string | null, opts: { mine?: boolean; poll?: boolean } = {}) {
  const b = useBundle();
  const [items, setItems] = useState<Photo[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const newest = useRef<string | null>(null);
  const qs = (extra: Record<string, string>) =>
    new URLSearchParams({ ...(functionId ? { function: functionId } : {}), ...(opts.mine ? { mine: "1" } : {}), ...extra }).toString();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api<Page>(`/api/w/${b.wedding.id}/media?${qs({ limit: "60" })}`);
      setItems(r.items);
      setNext(r.nextBefore);
      newest.current = r.items[0]?.createdAt ?? null;
      setError(null);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.wedding.id, functionId, opts.mine]);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const r = await api<Page>(`/api/w/${b.wedding.id}/media?${qs(newest.current ? { since: newest.current, limit: "60" } : { limit: "60" })}`);
      if (r.items.length) {
        newest.current = r.items[0].createdAt;
        setItems((cur) => {
          const ids = new Set(cur.map((c) => c.id));
          return [...r.items.filter((x) => !ids.has(x.id)), ...cur];
        });
      }
    } catch {
      /* offline: keep what we have */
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
  return { items, loading, error, more, hasMore: Boolean(next), reload: load, remove, patch };
}

/* ---------------------------------------------------------------- grid */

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
          <button key={p.id} onClick={() => onOpen(i)} className="fade relative aspect-square overflow-hidden rounded-md bg-surface-2" style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
            {p.thumbUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URLs
              <img src={p.thumbUrl} alt={`Photo by ${p.uploaderName}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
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
  if (!items.length) return <p className="card px-4 py-5 text-center text-[15px] text-ink-soft">No photos yet - be the first to add one.</p>;
  return (
    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {items.slice(0, 12).map((p) => (
        <Link key={p.id} href={`/w/${b.wedding.id}/gallery?f=${functionId}`} className="h-24 w-24 flex-none overflow-hidden rounded-xl bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.thumbUrl && <img src={p.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}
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
  const touch = useRef<number | null>(null);
  const p = photos[index];
  const fn = b.functions.find((f) => f.id === p?.functionId);
  const mod = can(b.me, "photos");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onIndex(Math.min(photos.length - 1, index + 1));
      if (e.key === "ArrowLeft") onIndex(Math.max(0, index - 1));
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, photos.length, onIndex, onClose]);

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
    <div className="fixed inset-0 z-[55] flex flex-col bg-[#0d0205]" role="dialog" aria-label="Photo">
      <div className="safe-top flex items-center justify-between px-3 pb-2 text-primary-ink">
        <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><IconX className="h-5 w-5" /></button>
        <div className="min-w-0 px-2 text-center">
          <p className="truncate font-display text-lg">{fn?.name}</p>
          <p className="text-xs text-primary-ink/60">by {p.mine ? "you" : p.uploaderName} · {relative(p.createdAt)}</p>
        </div>
        <span className="w-11 text-right text-xs text-primary-ink/60">{index + 1}/{photos.length}</span>
      </div>
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (dx < -50) onIndex(Math.min(photos.length - 1, index + 1));
          if (dx > 50) onIndex(Math.max(0, index - 1));
          touch.current = null;
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={p.id} src={p.fullUrl ?? p.thumbUrl ?? ""} alt={`Photo by ${p.uploaderName}`} className="scale-in max-h-full max-w-full object-contain" />
        {index > 0 && <button aria-label="Previous" onClick={() => onIndex(index - 1)} className="absolute left-2 hidden h-11 w-11 place-items-center rounded-full bg-white/10 text-white sm:grid"><IconChevronLeft className="h-6 w-6" /></button>}
        {index < photos.length - 1 && <button aria-label="Next" onClick={() => onIndex(index + 1)} className="absolute right-2 hidden h-11 w-11 place-items-center rounded-full bg-white/10 text-white sm:grid"><IconChevronRight className="h-6 w-6" /></button>}
      </div>
      <div className="safe-bottom flex justify-around px-2 pt-3 text-primary-ink">
        <Action icon={typeof navigator !== "undefined" && "share" in navigator ? IconShare : IconDownload} label="Save" onClick={() => void download()} />
        {!p.mine && <Action icon={IconFlag} label="Report" disabled={busy} onClick={async () => {
          if (await confirm({ title: "Report this photo?", body: "The family will review it. It stays private to the wedding.", action: "Report" })) {
            if (await act("report")) toast("Thank you. The family will take a look.");
          }
        }} />}
        {mod && <Action icon={p.hidden ? IconEye : IconEyeOff} label={p.hidden ? "Unhide" : "Hide"} disabled={busy} onClick={async () => {
          if (await act(p.hidden ? "unhide" : "hide")) {
            onPatched(p.id, { hidden: !p.hidden });
            toast(p.hidden ? "Visible to guests again" : "Hidden from guests");
          }
        }} />}
        {mod && <Action icon={IconMove} label="Move" onClick={() => setMoveOpen(true)} />}
        {(p.mine || mod) && <Action icon={IconTrash} label="Delete" disabled={busy} onClick={async () => {
          if (await confirm({ title: "Delete this photo?", body: "It will be removed for everyone.", action: "Delete", danger: true })) {
            if (await act("delete")) {
              onRemoved(p.id);
              toast("Deleted");
              if (photos.length <= 1) onClose();
              else onIndex(Math.min(index, photos.length - 2));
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
    <button onClick={onClick} disabled={disabled} className="flex min-w-[64px] flex-col items-center gap-1 rounded-2xl px-2 py-1.5 disabled:opacity-40">
      <Icon className="h-6 w-6" />
      <span className="text-xs">{label}</span>
    </button>
  );
}

/* ---------------------------------------------------------------- download all */

/**
 * Downloads every photo of a function as ZIP files of up to 60 photos each,
 * so phones with little memory cope with large galleries.
 */
export function DownloadAll({ functionId, functionName }: { functionId: string; functionName: string }) {
  const b = useBundle();
  const toast = useToast();
  const [state, setState] = useState<{ done: number; total: number } | null>(null);
  if (!b.tools.includes("download_all")) return null;

  async function run() {
    try {
      const all: Photo[] = [];
      let before: string | null = null;
      for (;;) {
        const qs: string = new URLSearchParams({ function: functionId, limit: "120", ...(before ? { before } : {}) }).toString();
        const r: Page = await api<Page>(`/api/w/${b.wedding.id}/media?${qs}`);
        all.push(...r.items.filter((p) => p.status === "live"));
        if (!r.nextBefore) break;
        before = r.nextBefore;
      }
      if (!all.length) return toast("No photos to download yet.", "info");
      const { zipSync } = await import("fflate");
      setState({ done: 0, total: all.length });
      const SET = 60;
      for (let s = 0; s < all.length; s += SET) {
        const files: Record<string, Uint8Array> = {};
        for (const [i, p] of all.slice(s, s + SET).entries()) {
          const buf = new Uint8Array(await (await fetch(p.fullUrl!)).arrayBuffer());
          files[`${functionName} ${String(s + i + 1).padStart(4, "0")}.jpg`] = buf;
          setState({ done: s + i + 1, total: all.length });
        }
        const zipped = zipSync(files, { level: 0 });
        const url = URL.createObjectURL(new Blob([zipped as BlobPart], { type: "application/zip" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${b.wedding.title} - ${functionName}${all.length > SET ? ` (part ${s / SET + 1})` : ""}.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      toast(`${plural(all.length, "photo")} downloaded`);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setState(null);
    }
  }

  return (
    <button className="btn btn-sm btn-ghost" disabled={Boolean(state)} onClick={() => void run()}>
      <IconDownload className="h-4 w-4" />
      {state ? `Preparing ${state.done}/${state.total}` : "Download all"}
    </button>
  );
}

export function GalleryEmpty({ name }: { name?: string }) {
  return (
    <div className="card-royal mx-auto mt-4 flex flex-col items-center px-6 py-10 text-center">
      <IconGallery className="h-10 w-10 text-gold" />
      <h3 className="mt-3 font-display text-2xl font-semibold text-primary">No photos{name ? ` from ${name}` : ""} yet</h3>
      <p className="mt-2 max-w-xs text-[15px] text-ink-soft">Tap the gold camera below to add the first one. Everyone at the wedding will see it here.</p>
    </div>
  );
}
