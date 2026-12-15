"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useBundle } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { useT } from "@/lib/client/i18n";
import { DownloadAll, GalleryEmpty, Lightbox, PhotoGrid, usePhotos } from "@/components/app/Gallery";
import { Empty, SectionTitle, Spinner } from "@/components/ui/kit";
import { IconGallery } from "@/components/motifs/Icons";

export default function GalleryPage() {
  return (
    <Suspense>
      <Gallery />
    </Suspense>
  );
}

function Gallery() {
  const b = useBundle();
  const router = useRouter();
  const params = useSearchParams();
  const initial = params.get("f");
  const [fn, setFn] = useState<string | null>(initial && b.functions.some((f) => f.id === initial) ? initial : null);
  const [mine, setMine] = useState(false);
  const { items, loading, error, stale, more, hasMore, remove, patch } = usePhotos(fn, { mine });
  const [open, setOpen] = useState<number | null>(null);
  const { t } = useT();
  const current = b.functions.find((f) => f.id === fn);

  if (!sectionLive(b, "gallery"))
    return (
      <main className="page px-4 pt-16">
        <Empty icon={<IconGallery className="h-8 w-8" />} title={t("Gallery is closed")} body={t("The family hasn't opened the photo gallery.")} />
      </main>
    );

  const pick = (id: string | null) => {
    setFn(id);
    router.replace(id ? `?f=${id}` : "?", { scroll: false });
  };

  return (
    <main className="page pt-[max(env(safe-area-inset-top),16px)]">
      <SectionTitle kicker={b.wedding.hashtag ?? t("Captured by everyone")} title={t("Gallery")} className="mt-6 px-4" />
      <div className="no-scrollbar sticky top-0 z-10 mt-5 flex gap-2 overflow-x-auto bg-bg/[0.97] px-4 py-2" role="tablist">
        <button role="tab" aria-selected={!fn && !mine} className="chip" onClick={() => { setMine(false); pick(null); }}>{t("All")}</button>
        {b.functions.map((f) => (
          <button key={f.id} role="tab" aria-selected={fn === f.id && !mine} className="chip" onClick={() => { setMine(false); pick(f.id); }}>{t(f.name)}</button>
        ))}
        <button role="tab" aria-selected={mine} className="chip" onClick={() => { setMine(true); pick(null); }}>{t("Mine")}</button>
      </div>
      {current && (
        <div className="flex items-center justify-between px-4 pb-2 pt-1">
          <p className="text-sm text-ink-soft">{items.length}{hasMore ? "+" : ""} {t("photos")}</p>
          <DownloadAll functionId={current.id} functionName={current.name} />
        </div>
      )}
      {stale && (
        <p role="status" className="mx-4 mb-2 rounded-2xl bg-gold-pale/60 px-4 py-2.5 text-sm text-ink ring-1 ring-line">{t("No signal - showing the photos from when you were last online.")}</p>
      )}
      <div className="px-1 pt-1">
        {loading ? (
          <div className="py-16"><Spinner label={t("Opening the album…")} /></div>
        ) : error ? (
          <p className="px-4 py-10 text-center text-ink-soft">{error}</p>
        ) : !items.length ? (
          <div className="px-3"><GalleryEmpty name={mine ? undefined : current?.name} /></div>
        ) : (
          <PhotoGrid photos={items} onOpen={setOpen} hasMore={hasMore} onMore={() => void more()} />
        )}
      </div>
      {open !== null && (
        <Lightbox photos={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} onRemoved={remove} onPatched={patch} />
      )}
    </main>
  );
}
