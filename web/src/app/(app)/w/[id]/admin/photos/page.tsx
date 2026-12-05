"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can } from "@/lib/client/types";
import { relative } from "@/lib/client/format";
import { DownloadAll, Lightbox, PhotoGrid, usePhotos } from "@/components/app/Gallery";
import { CameraSheet } from "@/components/app/CameraSheet";
import { UpsellCard } from "@/components/app/Upsell";
import { Empty, Spinner, useToast } from "@/components/ui/kit";
import { IconCamera, IconCheck, IconEyeOff, IconFlag, IconGallery, IconTrash } from "@/components/motifs/Icons";

type Report = { id: string; media_id: string; reason: string | null; created_at: string; reporter: string | null; uploader_name: string; thumbUrl: string | null; hidden: boolean };

export default function PhotosPage() {
  return (
    <Suspense>
      <Photos />
    </Suspense>
  );
}

function Photos() {
  const b = useBundle();
  const toast = useToast();
  const params = useSearchParams();
  const [tab, setTab] = useState<string>(params.get("reports") ? "reports" : "all");
  const fn = tab !== "all" && tab !== "reports" ? tab : null;
  const photos = usePhotos(fn);
  const reports = useLoad<{ reports: Report[] }>(`/api/w/${b.wedding.id}/reports`);
  const [open, setOpen] = useState<number | null>(null);
  const [camera, setCamera] = useState(false);
  const mod = can(b.me, "photos");
  const current = b.functions.find((f) => f.id === fn);

  async function resolve(r: Report, action?: "hide" | "request_removal") {
    try {
      if (action) await api(`/api/w/${b.wedding.id}/media/${r.media_id}`, { body: { action } });
      await api(`/api/w/${b.wedding.id}/reports`, { body: { reportId: r.id } });
      toast(action === "request_removal" ? "Hidden - we'll remove it shortly" : action === "hide" ? "Photo hidden" : "Report dismissed");
      await reports.reload();
      await photos.reload();
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  const openReports = reports.data?.reports.length ?? 0;
  return (
    <main className="page pt-4">
      <div className="flex items-end justify-between px-4">
        <div>
          <p className="kicker">Moderation</p>
          <h1 className="title text-[32px]">Photos</h1>
        </div>
        <button className="btn btn-sm btn-primary" onClick={() => setCamera(true)}><IconCamera className="h-4 w-4" /> Add</button>
      </div>
      <div className="mx-4 mt-3 empty:hidden"><UpsellCard /></div>
      {b.wedding.status === "draft" && (
        <div className="mx-4 mt-3 rounded-2xl bg-surface p-3 text-sm text-ink ring-1 ring-line-soft">
          Not live yet - you can try the camera with up to {b.wedding.photo_cap ?? 50} test photos. Your photo space comes with your pack:
          Rasm 200 · Utsav 500 · Shahi unlimited.
        </div>
      )}
      {b.wedding.status !== "draft" && b.wedding.photo_cap !== null && (
        <div className="mx-4 mt-3 rounded-2xl bg-surface p-3 ring-1 ring-line-soft">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink">{b.wedding.photos_used} of {b.wedding.photo_cap} photos used</span>
            {can(b.me, "billing") && <Link href={`/w/${b.wedding.id}/admin/billing`} className="text-primary underline">Add space</Link>}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gold-pale">
            <div className={`h-full rounded-full ${b.wedding.photos_used / b.wedding.photo_cap > 0.9 ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.min(100, (b.wedding.photos_used / Math.max(1, b.wedding.photo_cap)) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="no-scrollbar sticky top-[76px] z-10 mt-4 flex gap-2 overflow-x-auto bg-bg/[0.97] px-4 py-2" role="tablist">
        <button role="tab" className="chip" aria-selected={tab === "all"} onClick={() => setTab("all")}>All</button>
        {b.functions.map((f) => <button key={f.id} role="tab" className="chip" aria-selected={tab === f.id} onClick={() => setTab(f.id)}>{f.name}</button>)}
        <button role="tab" className="chip" aria-selected={tab === "reports"} onClick={() => setTab("reports")}><IconFlag className="h-3.5 w-3.5" /> Reported{openReports ? ` (${openReports})` : ""}</button>
      </div>

      {tab === "reports" ? (
        <div className="space-y-3 px-4 pt-2">
          {reports.loading ? <div className="py-10"><Spinner /></div> : !openReports ? (
            <Empty icon={<IconCheck className="h-8 w-8" />} title="Nothing reported" body="When a guest reports a photo, it appears here. Please review reports within 24 hours." />
          ) : (
            reports.data!.reports.map((r) => (
              <div key={r.id} className="card flex gap-3 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.thumbUrl && <img src={r.thumbUrl} alt="" className="h-24 w-24 flex-none rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink-soft">By {r.uploader_name} · reported by {r.reporter ?? "a guest"} {relative(r.created_at)}</p>
                  {r.reason && <p className="mt-1 text-[15px] italic text-ink">“{r.reason}”</p>}
                  {mod ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {!r.hidden && <button className="btn btn-sm btn-ghost !min-h-[34px]" onClick={() => void resolve(r, "hide")}><IconEyeOff className="h-4 w-4" /> Hide</button>}
                      <button className="btn btn-sm btn-ghost !min-h-[34px] !text-danger" onClick={() => void resolve(r, "request_removal")}><IconTrash className="h-4 w-4" /> Ask us to remove</button>
                      <button className="btn btn-sm btn-ghost !min-h-[34px]" onClick={() => void resolve(r)}>Keep</button>
                    </div>
                  ) : <p className="mt-2 text-xs text-ink-soft">The main owner can give you photo controls.</p>}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          {current && <div className="flex justify-end px-4 pb-2"><DownloadAll functionId={current.id} functionName={current.name} /></div>}
          <div className="px-1 pt-1">
            {photos.loading ? <div className="py-16"><Spinner /></div> : !photos.items.length ? (
              <div className="px-3"><Empty
                  icon={<IconGallery className="h-8 w-8" />}
                  title={current ? `No ${current.name} photos yet` : "No photos yet"}
                  body={current ? `Photos taken during ${current.name} land here on their own.` : "Photos guests take appear here, sorted by function. Take the first one to see how it works."}
                  action={<button className="btn btn-primary" onClick={() => setCamera(true)}><IconCamera className="h-4 w-4" /> Take a photo</button>}
                /></div>
            ) : (
              <PhotoGrid photos={photos.items} onOpen={setOpen} hasMore={photos.hasMore} onMore={() => void photos.more()} />
            )}
          </div>
        </>
      )}
      {open !== null && <Lightbox photos={photos.items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} onRemoved={photos.remove} onPatched={photos.patch} />}
      <CameraSheet open={camera} onClose={() => setCamera(false)} presetFunctionId={fn} />
    </main>
  );
}
