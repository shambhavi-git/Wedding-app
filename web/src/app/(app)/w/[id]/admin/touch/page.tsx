"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can } from "@/lib/client/types";
import { prepareMonogram, putToTarget } from "@/lib/client/image";
import { BackHeader, Field, Monogram, Toggle, useConfirm, useToast } from "@/components/ui/kit";
import { IconCard, IconCheck, IconUpload } from "@/components/motifs/Icons";
import { FloralCorner, Bouquet } from "@/components/motifs/Blossom";
import { MarigoldToran, ArchFrame } from "@/components/motifs/Ornaments";
import { lookOf } from "@/lib/client/look";

/**
 * The couple's own touch: their hashtag, a line of their own and the initials
 * designed for their invitation. Filled from the invite when it's read, or by
 * hand here; shown on the guest home, gallery and camera.
 */
export default function Touch() {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const w = b.wedding;
  const editable = can(b.me, "setup");
  const [hashtag, setHashtag] = useState(w.hashtag ?? "");
  const [tagline, setTagline] = useState(w.tagline ?? "");
  const [busy, setBusy] = useState(false);
  const [clearLight, setClearLight] = useState(true);
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function setLook(theme: "rajputana" | "blossom") {
    if (lookOf(w.theme) === lookOf(theme)) return;
    setBusy(true);
    try {
      await api(`/api/w/${w.id}`, { method: "PATCH", body: { theme } });
      await b.refresh();
      toast(theme === "blossom" ? "Blossom look on - guests see it straight away" : "Royal look on - guests see it straight away");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      await api(`/api/w/${w.id}`, { method: "PATCH", body: { hashtag: hashtag.trim() || null, tagline: tagline.trim() || null } });
      await b.refresh();
      toast("Saved - guests see it straight away");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function prepare(file: File, clear = clearLight) {
    try {
      const blob = await prepareMonogram(file, clear);
      if (preview) URL.revokeObjectURL(preview.url);
      setPreview({ blob, url: URL.createObjectURL(blob) });
      setLastFile(file);
    } catch {
      toast("We couldn't read that image. Try a PNG or a clear photo of the initials.", "error");
    }
  }

  async function uploadMonogram() {
    if (!preview) return;
    setBusy(true);
    try {
      const { upload } = await api<{ upload: { url: string; headers: Record<string, string> } }>(`/api/w/${w.id}/monogram`, { method: "POST" });
      await putToTarget(upload, preview.blob);
      await api(`/api/w/${w.id}/monogram`, { method: "PUT", body: { action: "complete" } });
      await b.refresh();
      URL.revokeObjectURL(preview.url);
      setPreview(null);
      toast("Your initials are in the app now");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function removeMonogram() {
    if (!(await confirm({ title: "Use the drawn initials instead?", action: "Remove my design" }))) return;
    setBusy(true);
    try {
      await api(`/api/w/${w.id}/monogram`, { method: "DELETE" });
      await b.refresh();
      toast("Back to the drawn initials");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page pb-10">
      <BackHeader kicker="Make it yours" title="Your wedding's touch" back={`/w/${w.id}/admin/more`} />
      <fieldset disabled={!editable || busy} className="space-y-5 px-4">
        <section className="card space-y-3 p-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-primary">Your wedding&apos;s look</h2>
            <p className="text-[15px] text-ink-soft">The whole app for you and every guest. Change it any time.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <LookCard
              name="Royal"
              note="Maroon, gold, marigolds"
              on={lookOf(w.theme) === "royal"}
              onPick={() => void setLook("rajputana")}
              preview={
                <div className="relative h-full w-full overflow-hidden rounded-xl" style={{ background: "radial-gradient(90% 70% at 50% 20%, #9b1b33, #3f0a14)" }}>
                  <MarigoldToran className="absolute inset-x-0 top-0 aspect-[13/2] w-full" />
                  <ArchFrame className="absolute inset-x-4 bottom-2 top-7 text-[#e3c07a]" />
                  <p className="absolute inset-x-0 top-[52%] text-center font-script text-2xl text-[#e3c07a]">{(w.couple_one ?? "A").charAt(0)} &amp; {(w.couple_two ?? "V").charAt(0)}</p>
                </div>
              }
            />
            <LookCard
              name="Blossom"
              note="Soft watercolour florals"
              on={lookOf(w.theme) === "blossom"}
              onPick={() => void setLook("blossom")}
              preview={
                <div className="relative h-full w-full overflow-hidden rounded-xl" style={{ background: "radial-gradient(80% 60% at 0% 0%, #f7dfe3, transparent 70%), radial-gradient(70% 60% at 100% 100%, #dfe7f1, transparent 70%), #fdf7f4" }}>
                  <Bouquet className="absolute left-1/2 top-2 h-10 w-20 -translate-x-1/2" />
                  <ArchFrame className="absolute inset-x-4 bottom-2 top-7 text-[#c09658]" />
                  <p className="absolute inset-x-0 top-[52%] text-center font-script text-2xl text-[#a8566f]">{(w.couple_one ?? "A").charAt(0)} &amp; {(w.couple_two ?? "V").charAt(0)}</p>
                  <FloralCorner className="absolute -bottom-2 -left-3 h-16 w-16" />
                  <FloralCorner flip className="absolute -bottom-2 -right-3 h-16 w-16" />
                </div>
              }
            />
          </div>
        </section>

        <Link href={`/w/${w.id}/admin/invite`} className="card flex items-center gap-3 p-4">
          <IconCard className="h-7 w-7 flex-none text-primary" />
          <span className="text-[15px] text-ink-soft">Have the invitation? <span className="font-semibold text-primary">Read it</span> and we pick up your hashtag for you. Or fill everything in here.</span>
        </Link>

        <section className="card-royal space-y-1 p-5">
          <Field label="Your hashtag" hint="Guests see it on the home screen and in the gallery.">
            {(id) => (
              <input id={id} className="input" value={hashtag} maxLength={61} placeholder="#AshaKiVikram"
                onChange={(e) => setHashtag(e.target.value.replace(/\s+/g, ""))} autoCapitalize="off" autoCorrect="off" />
            )}
          </Field>
          <Field label="A line of your own" hint="A punch line, a couplet, a promise - up to 120 letters.">
            {(id) => <input id={id} className="input" value={tagline} maxLength={120} placeholder="Two hearts, one forever" onChange={(e) => setTagline(e.target.value)} />}
          </Field>
          {(hashtag || tagline) && (
            <div className="rounded-2xl bg-surface p-4 text-center ring-1 ring-line-soft">
              <p className="kicker mb-1">Guests will see</p>
              {tagline && <p className="font-display text-xl italic text-primary">&ldquo;{tagline}&rdquo;</p>}
              {hashtag && <p className="mt-1 font-royal text-sm tracking-[0.12em] text-gold-deep">{hashtag.startsWith("#") ? hashtag : `#${hashtag}`}</p>}
            </div>
          )}
          <button className="btn btn-primary btn-block mt-2" onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
        </section>

        <section className="card space-y-3 p-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-primary">Your designed initials</h2>
            <p className="text-[15px] text-ink-soft">Got a monogram on your card? Upload it (a PNG is best, a clear photo works too). It replaces the drawn initials across the app, and sits on the camera screen.</p>
          </div>
          <div className="flex items-center justify-around rounded-2xl bg-surface py-4 ring-1 ring-line-soft">
            <div className="text-center">
              <Monogram a={w.couple_one} b={w.couple_two} src={preview?.url ?? w.monogram_url} className="h-28 w-28" />
              <p className="mt-1 text-xs text-ink-soft">On ivory</p>
            </div>
            <div className="text-center">
              <div className="rounded-3xl bg-bg-deep p-2"><Monogram a={w.couple_one} b={w.couple_two} src={preview?.url ?? w.monogram_url} className="h-24 w-24" light /></div>
              <p className="mt-1 text-xs text-ink-soft">{lookOf(w.theme) === "blossom" ? "On mauve" : "On maroon"}</p>
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void prepare(f); e.target.value = ""; }} />
          {preview ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] text-ink">Remove the light background<span className="block text-xs text-ink-soft">Best for a photo or scan of the card</span></span>
                <Toggle checked={clearLight} onChange={(v) => { setClearLight(v); if (lastFile) void prepare(lastFile, v); }} label="Remove the light background" />
              </div>
              <button className="btn btn-primary btn-block" onClick={() => void uploadMonogram()}>{busy ? "Saving…" : "Use these initials"}</button>
              <button className="btn btn-ghost btn-block" onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}>Cancel</button>
            </>
          ) : (
            <>
              <button className="btn btn-gold btn-block" onClick={() => fileRef.current?.click()}><IconUpload className="h-5 w-5" /> {w.monogram_url ? "Upload a different design" : "Upload initials"}</button>
              {w.monogram_url && <button className="btn btn-ghost btn-block" onClick={() => void removeMonogram()}>Use the drawn initials</button>}
            </>
          )}
        </section>
        {!editable && <p className="text-center text-sm text-ink-soft">The main owner can give you itinerary controls to edit these.</p>}
      </fieldset>
      {node}
    </main>
  );
}

function LookCard({ name, note, on, onPick, preview }: { name: string; note: string; on: boolean; onPick: () => void; preview: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={on}
      className={`relative flex flex-col gap-2 rounded-2xl p-2 text-left ring-2 transition ${on ? "bg-gold-pale/60 ring-primary" : "bg-surface ring-line-soft"}`}
    >
      <div className="aspect-[3/4] w-full">{preview}</div>
      <span className="px-1">
        <span className="flex items-center gap-1.5 font-display text-lg font-semibold text-primary">
          {name} {on && <IconCheck className="h-4 w-4" />}
        </span>
        <span className="block text-xs text-ink-soft">{note}</span>
      </span>
    </button>
  );
}
