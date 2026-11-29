"use client";

import Link from "next/link";
import { useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle, getSalutation, setSalutation } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { useUploadQueue } from "@/lib/client/uploads";
import { InstallGuide } from "@/components/app/InstallGuide";
import { Field, Monogram, RowLink, SectionTitle, useToast } from "@/components/ui/kit";
import { IconGallery, IconGift, IconPlus, IconUpload, IconChevronRight } from "@/components/motifs/Icons";

const SALUTATIONS = ["", "Mr", "Ms", "Mrs", "Dr"];

export default function Me() {
  const b = useBundle();
  const toast = useToast();
  const q = useUploadQueue(b.wedding.id);
  const [name, setName] = useState(b.me.display_name);
  const [sal, setSal] = useState(getSalutation(b.wedding.id));
  const [busy, setBusy] = useState(false);
  const [install, setInstall] = useState(false);
  const base = `/w/${b.wedding.id}`;

  async function save() {
    setBusy(true);
    try {
      setSalutation(b.wedding.id, sal);
      if (name.trim() !== b.me.display_name) {
        await api(`${"/api/w/" + b.wedding.id}/me`, { method: "PATCH", body: { displayName: name.trim() } });
        await b.refresh();
      }
      toast("Saved");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page px-4 pt-[max(env(safe-area-inset-top),16px)]">
      <div className="mt-6 flex justify-center"><Monogram a={b.wedding.couple_one} b={b.wedding.couple_two} src={b.wedding.monogram_url} className="h-20 w-20" /></div>
      <SectionTitle kicker={`${b.wedding.couple_one} & ${b.wedding.couple_two}`} title="You" className="mt-2" />

      <div className="card-royal mt-6 p-5">
        <p className="field-label">How should we greet you?</p>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {SALUTATIONS.map((s) => (
            <button key={s || "none"} aria-pressed={sal === s} className="chip !min-h-[34px] !px-3" onClick={() => setSal(s)}>{s || "Just my name"}</button>
          ))}
        </div>
        <Field label="Your name" hint="This is the name the family sees.">
          {(id) => <input id={id} className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy || !name.trim()} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
      </div>

      <div className="card mt-4 divide-y divide-line-soft overflow-hidden">
        {sectionLive(b, "gallery") && <RowLink href={`${base}/gallery`} icon={<IconGallery className="h-5 w-5" />} title="Gallery" subtitle="Everyone's photos" right={<IconChevronRight className="h-5 w-5 text-gold" />} />}
        {sectionLive(b, "shagun") && b.shagun && <RowLink href={`${base}/shagun`} icon={<IconGift className="h-5 w-5" />} title="Shagun" subtitle="Bless the couple" right={<IconChevronRight className="h-5 w-5 text-gold" />} />}
        <RowLink onClick={() => setInstall(true)} icon={<IconPlus className="h-5 w-5" />} title="Add to home screen" subtitle="Open the wedding in one tap" right={<IconChevronRight className="h-5 w-5 text-gold" />} />
        {(q.waiting > 0 || q.uploaded > 0) && (
          <RowLink icon={<IconUpload className="h-5 w-5" />} title="Uploads" subtitle={q.waiting ? `${q.waiting} waiting to upload` : `${q.uploaded} uploaded this visit`} />
        )}
      </div>

      <p className="mt-8 text-center text-sm text-ink-soft">
        Hosting this wedding? <Link href="/signin" className="text-primary underline">Sign in as a host</Link>
      </p>
      <InstallGuide open={install} onClose={() => setInstall(false)} couple={`${b.wedding.couple_one} & ${b.wedding.couple_two}`} />
    </main>
  );
}
