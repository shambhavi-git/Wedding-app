"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can } from "@/lib/client/types";
import { istIso, istParts } from "@/lib/client/format";
import { ShareCard, useOrigin, type JoinLink } from "@/components/app/ShareCard";
import { BackHeader, Field, Sheet, Spinner, useConfirm, useToast } from "@/components/ui/kit";
import { IconDownload, IconLock, IconRefresh, IconCalendar } from "@/components/motifs/Icons";

export default function Share() {
  const b = useBundle();
  const toast = useToast();
  const origin = useOrigin();
  const { confirm, node } = useConfirm();
  const { data, loading, reload } = useLoad<{ links: JoinLink[] }>(`/api/w/${b.wedding.id}/links`);
  const manage = can(b.me, "guests");
  const [windowFor, setWindowFor] = useState<JoinLink | null>(null);
  const links = data?.links.filter((l) => l.role === "guest") ?? [];
  const main = links.find((l) => !l.function_id);

  async function reset(l: JoinLink) {
    if (!(await confirm({ title: "Reset this link?", body: "The old link and QR stop working for new guests. Everyone who already joined stays in. You'll need to share the new link.", action: "Reset link", danger: true }))) return;
    try {
      await api(`/api/w/${b.wedding.id}/links/${l.id}`, { body: { action: "reset" } });
      toast("New link created");
      await reload();
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  return (
    <main className="page pb-10">
      <BackHeader kicker="Invite your guests" title="Share" back={`/w/${b.wedding.id}/admin`} />
      <div className="space-y-4 px-4">
        {b.wedding.status === "draft" && (
          <div className="card-dark p-5">
            <p className="font-display text-xl font-semibold text-primary-ink">Your link is ready - guests can join once you go live.</p>
            <Link href={`/w/${b.wedding.id}/admin/billing`} className="btn btn-gold btn-block mt-3">Choose a pack</Link>
          </div>
        )}
        {loading ? (
          <div className="py-10"><Spinner /></div>
        ) : main ? (
          <>
            <ShareCard link={main} />
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-ghost" onClick={() => void downloadQrCard(b.wedding.couple_one ?? "", b.wedding.couple_two ?? "", `${origin}/j/${main.token}`)}><IconDownload className="h-4 w-4" /> Table card with QR</button>
              {manage && <button className="btn btn-ghost" onClick={() => setWindowFor(main)}><IconCalendar className="h-4 w-4" /> When it works</button>}
            </div>
            {manage && <button className="flex w-full items-center justify-center gap-2 py-2 text-sm text-danger" onClick={() => void reset(main)}><IconRefresh className="h-4 w-4" /> Reset link (if it was shared too widely)</button>}
          </>
        ) : (
          manage && (
            <button className="btn btn-primary btn-block" onClick={async () => {
              try {
                await api(`/api/w/${b.wedding.id}/links`, { body: {} });
                await reload();
                toast("Your wedding link is ready to share");
              } catch (e) {
                toast(friendly(e), "error");
              }
            }}>Create the wedding link</button>
          )
        )}

      </div>
      <WindowSheet link={windowFor} onClose={() => setWindowFor(null)} onSaved={() => void reload()} />
      {node}
    </main>
  );
}

function WindowSheet({ link, onClose, onSaved }: { link: JoinLink | null; onClose: () => void; onSaved: () => void }) {
  const b = useBundle();
  const toast = useToast();
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  useEffect(() => {
    if (!link) return;
    setFrom(istParts(link.valid_from).date);
    setUntil(istParts(link.valid_until).date);
  }, [link]);
  async function save(clear = false) {
    if (!link) return;
    try {
      await api(`/api/w/${b.wedding.id}/links/${link.id}`, {
        body: { action: "window", validFrom: clear || !from ? null : istIso(from, "00:00"), validUntil: clear || !until ? null : istIso(until, "23:59") },
      });
      toast(clear ? "The link works any time" : "Saved");
      onSaved();
      onClose();
    } catch (e) {
      toast(friendly(e), "error");
    }
  }
  return (
    <Sheet open={Boolean(link)} onClose={onClose} title="When the link works">
      <p className="-mt-1 mb-4 text-ink-soft">Optional. New guests can join only between these dates. People already in are never affected.</p>
      {b.wedding.ends_on && (
        <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
          <button className="chip" aria-pressed={!from && until === b.wedding.ends_on} onClick={() => { setFrom(""); setUntil(b.wedding.ends_on!); }}>Until the last day</button>
          {b.wedding.starts_on && (
            <button className="chip" aria-pressed={from === b.wedding.starts_on && until === b.wedding.ends_on} onClick={() => { setFrom(b.wedding.starts_on!); setUntil(b.wedding.ends_on!); }}>Only the wedding days</button>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">{(id) => <input id={id} type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="Until">{(id) => <input id={id} type="date" className="input" value={until} min={from || undefined} onChange={(e) => setUntil(e.target.value)} />}</Field>
      </div>
      <button className="btn btn-primary btn-block" onClick={() => void save()}>Save</button>
      <button className="btn btn-ghost btn-block mt-2" onClick={() => void save(true)}>Works any time</button>
    </Sheet>
  );
}

/** A printable card with the couple's names and the QR, to display at the venue. */
async function downloadQrCard(a: string, b: string, url: string) {
  const QR = await import("qrcode");
  const W = 1200;
  const H = 1600;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#9b1b33");
  bg.addColorStop(1, "#3f0a14");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#e3c07a";
  g.lineWidth = 6;
  g.strokeRect(50, 50, W - 100, H - 100);
  g.lineWidth = 2;
  g.strokeRect(74, 74, W - 148, H - 148);
  await document.fonts.ready;
  g.textAlign = "center";
  g.fillStyle = "#e3c07a";
  g.font = "600 40px Cinzel, serif";
  g.fillText("SCAN TO JOIN THE CELEBRATION", W / 2, 230);
  g.font = "140px 'Great Vibes', cursive";
  g.fillText(`${a} & ${b}`, W / 2, 430);
  const qr = await QR.toDataURL(url, { width: 640, margin: 1, color: { dark: "#3f0a14", light: "#fffaf1" } });
  const img = new Image();
  img.src = qr;
  await img.decode();
  g.fillStyle = "#fffaf1";
  g.fillRect(W / 2 - 360, 540, 720, 720);
  g.drawImage(img, W / 2 - 320, 580, 640, 640);
  g.fillStyle = "#fcebd0";
  g.font = "italic 46px 'Cormorant Garamond', serif";
  g.fillText("Itinerary · menus · live photo gallery", W / 2, 1360);
  g.font = "34px Lora, serif";
  g.fillText("Open your phone camera and point it at the code", W / 2, 1430);
  // Share to WhatsApp / a print shop from the phone; download elsewhere.
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/png"));
  const file = blob ? new File([blob], `${a} & ${b} - table card.png`, { type: "image/png" }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${a} & ${b} - table card` });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const link = document.createElement("a");
  link.download = `${a} & ${b} - table card.png`;
  link.href = c.toDataURL("image/png");
  link.click();
}
