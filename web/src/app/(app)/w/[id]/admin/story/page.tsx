"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can } from "@/lib/client/types";
import { prepareCouplePhoto, putToTarget } from "@/lib/client/image";
import { packById } from "@/lib/packs";
import { BackHeader, Spinner, useConfirm, useToast } from "@/components/ui/kit";
import { StoryHero } from "@/components/app/StoryHero";
import { IconChevronLeft, IconChevronRight, IconLock, IconPlus, IconTrash } from "@/components/motifs/Icons";
import { weddingDates } from "@/lib/client/format";

type P = { id: string; url: string | null; width: number | null; height: number | null; sort: number };
const MAX = 12;

/** Our story: up to 12 photos of the couple, animated on every guest's home screen. */
export default function Story() {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const w = b.wedding;
  const { data, loading, reload } = useLoad<{ photos: P[] }>(`/api/w/${w.id}/story`);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const included = Boolean(b.features.find((f) => f.feature_id === "couple_story")?.included);
  const editable = can(b.me, "setup");
  const photos = data?.photos ?? [];

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX - photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) toast(`Room for ${room} more - the first ${room} are being added.`);
    try {
      for (const [n, f] of list.entries()) {
        setBusy(`Adding ${n + 1} of ${list.length}…`);
        const p = await prepareCouplePhoto(f);
        const id = crypto.randomUUID();
        const { upload } = await api<{ upload: { url: string; headers: Record<string, string> } }>(`/api/w/${w.id}/story`, { body: { id, width: p.width, height: p.height } });
        await putToTarget(upload, p.blob);
        await api(`/api/w/${w.id}/story/${id}`, { body: { action: "complete" } });
      }
      await Promise.all([reload(), b.refresh()]);
      toast("Added to your story");
    } catch (e) {
      toast(friendly(e), "error");
      await reload();
    } finally {
      setBusy(null);
    }
  }

  async function move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const order = [...photos];
    [order[i], order[j]] = [order[j], order[i]];
    setBusy("Saving order…");
    try {
      await Promise.all(order.map((p, n) => (p.sort === n + 1 ? null : api(`/api/w/${w.id}/story/${p.id}`, { body: { action: "sort", sort: n + 1 } }))));
      await Promise.all([reload(), b.refresh()]);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(null);
    }
  }

  async function remove(p: P) {
    if (!(await confirm({ title: "Take this photo out of your story?", action: "Remove", danger: true }))) return;
    setBusy("Removing…");
    try {
      await api(`/api/w/${w.id}/story/${p.id}`, { method: "DELETE" });
      await Promise.all([reload(), b.refresh()]);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="page pb-10">
      <BackHeader kicker="The couple" title="Our story" back={`/w/${w.id}/admin/more`} />
      <div className="space-y-4 px-4">
        {!included ? (
          <div className="card-dark p-6 text-center">
            <IconLock className="mx-auto h-8 w-8 text-gold-light" />
            <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Part of {packById("utsav")?.name} and {packById("shahi")?.name}</p>
            <p className="mt-1 text-primary-ink/80">Up to 12 photos of the two of you, slowly animated inside the palace arch on every guest&apos;s home screen.</p>
            <Link href={`/w/${w.id}/admin/billing`} className="btn btn-gold btn-block mt-5">See upgrade</Link>
          </div>
        ) : (
          <>
            <p className="text-[15px] text-ink-soft">Up to {MAX} photos of the two of you - pre-wedding shoots, old favourites, the proposal. Guests see them drift and dissolve inside the arch on their home screen.</p>
            {loading ? (
              <div className="py-10"><Spinner /></div>
            ) : (
              <>
                {photos.some((p) => p.url) && (
                  <div className="card overflow-hidden pb-6 pt-2">
                    <p className="kicker text-center">What guests see</p>
                    <StoryHero photos={photos.filter((p): p is P & { url: string } => Boolean(p.url))} one={w.couple_one ?? ""} two={w.couple_two ?? ""} dates={weddingDates(w.starts_on, w.ends_on)} city={w.city} />
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((p, i) => (
                    <div key={p.id} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface ring-1 ring-line-soft">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.url && <img src={p.url} alt="" className="h-full w-full object-cover" />}
                      <span className="absolute left-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/50 text-xs text-white">{i + 1}</span>
                      {editable && (
                        <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/70 to-transparent p-1">
                          <button aria-label="Move earlier" disabled={!!busy || i === 0} onClick={() => void move(i, -1)} className="grid h-8 w-8 place-items-center rounded-full text-white disabled:opacity-30"><IconChevronLeft className="h-4 w-4" /></button>
                          <button aria-label="Remove" disabled={!!busy} onClick={() => void remove(p)} className="grid h-8 w-8 place-items-center rounded-full text-white"><IconTrash className="h-4 w-4" /></button>
                          <button aria-label="Move later" disabled={!!busy || i === photos.length - 1} onClick={() => void move(i, 1)} className="grid h-8 w-8 place-items-center rounded-full text-white disabled:opacity-30"><IconChevronRight className="h-4 w-4" /></button>
                        </div>
                      )}
                    </div>
                  ))}
                  {editable && photos.length < MAX && (
                    <button disabled={!!busy} onClick={() => fileRef.current?.click()} className="grid aspect-[3/4] place-items-center rounded-2xl border-2 border-dashed border-gold/50 text-primary">
                      <span className="text-center"><IconPlus className="mx-auto h-7 w-7" /><span className="mt-1 block text-sm">Add photos</span></span>
                    </button>
                  )}
                </div>
                <p className="text-center text-sm text-ink-soft">{busy ?? `${photos.length} of ${MAX}`}</p>
                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
                {!editable && <p className="text-center text-sm text-ink-soft">The main owner can give you itinerary controls to add photos.</p>}
              </>
            )}
          </>
        )}
      </div>
      {node}
    </main>
  );
}
