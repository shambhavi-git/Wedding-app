"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { prepareCouplePhoto, putToTarget } from "@/lib/client/image";
import { Field, Sheet, Toggle, useConfirm, useToast } from "@/components/ui/kit";
import { IconCheck, IconChevronLeft, IconChevronRight, IconPlus, IconTrash } from "@/components/motifs/Icons";
import { CHAPTER_ICONS } from "./ChapterIcon";
import { VIDEO_NAMES, parseVideoLink, videoPageUrl } from "./video";
import { storyError } from "./errors";
import type { Chapter, ChapterIcon } from "./types";

export const PHOTOS_PER_CHAPTER = 8;
const ICON_NAMES: Record<ChapterIcon, string> = {
  heart: "Love",
  coffee: "Chai",
  ring: "Ring",
  travel: "Travel",
  camera: "Shoot",
  home: "Home",
  star: "Magic",
  music: "Song",
};

/**
 * Everything about one chapter in one sheet: words, when and where, an icon,
 * and photos OR a video link. Photos upload the moment they're picked; the
 * rest is saved with "Save chapter".
 */
export function ChapterEditor({
  weddingId,
  chapter,
  number,
  onClose,
  onChanged,
}: {
  weddingId: string;
  chapter: Chapter;
  number: number;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [title, setTitle] = useState(chapter.title);
  const [when, setWhen] = useState(chapter.when_label ?? "");
  const [place, setPlace] = useState(chapter.place ?? "");
  const [body, setBody] = useState(chapter.body ?? "");
  const [icon, setIcon] = useState<ChapterIcon>(chapter.icon);
  const [visible, setVisible] = useState(!chapter.hidden);
  const [mode, setMode] = useState<"photos" | "video">(chapter.video ? "video" : "photos");
  const [link, setLink] = useState(chapter.video ? videoPageUrl(chapter.video) : "");
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = `/api/w/${weddingId}/story/chapters/${chapter.id}`;
  const photos = chapter.photos;
  const parsed = link.trim() ? parseVideoLink(link) : null;
  const linkBad = mode === "video" && link.trim().length > 0 && !parsed;
  const savedVideo = Boolean(chapter.video);

  const fail = (e: unknown) => toast(storyError(e), "error");

  async function save() {
    if (!title.trim()) return toast("Give the chapter a title.", "error");
    if (mode === "video" && !parsed) return toast(link.trim() ? "That link isn't one we can show. Paste a YouTube, Vimeo, Instagram or Google Drive link." : "Paste the video link, or switch to Photos.", "error");
    setBusy("Saving…");
    try {
      await api(base, {
        method: "PATCH",
        body: {
          title: title.trim(),
          whenLabel: when,
          place,
          body,
          icon,
          hidden: !visible,
          video: mode === "video" ? link.trim() : savedVideo ? null : undefined,
        },
      });
      await onChanged();
      toast(visible ? "Chapter saved - guests can read it" : "Saved as a draft - only admins see it");
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const room = PHOTOS_PER_CHAPTER - photos.length;
    if (room <= 0) return toast(`A chapter holds up to ${PHOTOS_PER_CHAPTER} photos.`, "error");
    const list = Array.from(files).slice(0, room);
    if (files.length > room) toast(`Room for ${room} more - the first ${room} are being added.`);
    try {
      for (const [n, f] of list.entries()) {
        setBusy(`Adding ${n + 1} of ${list.length}…`);
        const id = crypto.randomUUID();
        const p = await prepareCouplePhoto(f);
        const { upload } = await api<{ upload: { url: string; headers: Record<string, string> } }>(`${base}/photos`, { body: { id, width: p.width, height: p.height } });
        try {
          await putToTarget(upload, p.blob);
          await api(`${base}/photos/${id}`, { body: { action: "complete" } });
        } catch (e) {
          await api(`${base}/photos/${id}`, { method: "DELETE" }).catch(() => {});
          throw e;
        }
      }
      await onChanged();
      toast(list.length === 1 ? "Photo added" : `${list.length} photos added`);
    } catch (e) {
      fail(e);
      await onChanged();
    } finally {
      setBusy(null);
    }
  }

  async function movePhoto(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const order = [...photos];
    [order[i], order[j]] = [order[j], order[i]];
    setBusy("Saving order…");
    try {
      await Promise.all(order.map((p, n) => (p.sort === n + 1 ? null : api(`${base}/photos/${p.id}`, { body: { action: "sort", sort: n + 1 } }))));
      await onChanged();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function removePhoto(id: string) {
    if (!(await confirm({ title: "Take this photo out of the chapter?", action: "Remove", danger: true }))) return;
    setBusy("Removing…");
    try {
      await api(`${base}/photos/${id}`, { method: "DELETE" });
      await onChanged();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function dropVideo() {
    setBusy("Removing the video…");
    try {
      await api(base, { method: "PATCH", body: { video: null } });
      setLink("");
      await onChanged();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function removeChapter() {
    if (!(await confirm({ title: `Delete "${chapter.title}"?`, body: "The chapter and its photos are removed for everyone.", action: "Delete chapter", danger: true }))) return;
    setBusy("Deleting…");
    try {
      await api(base, { method: "DELETE" });
      await onChanged();
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open onClose={() => !busy && onClose()} title={`Chapter ${number}`}>
      <Field label="Title">{(id) => <input id={id} className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="How we met" />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="When">{(id) => <input id={id} className="input" value={when} maxLength={40} onChange={(e) => setWhen(e.target.value)} placeholder="Monsoon 2019" />}</Field>
        <Field label="Where">{(id) => <input id={id} className="input" value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} placeholder="Hauz Khas, Delhi" />}</Field>
      </div>

      <p className="field-label">Icon on the timeline</p>
      <div className="mb-4 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Icon">
        {(Object.keys(CHAPTER_ICONS) as ChapterIcon[]).map((k) => {
          const I = CHAPTER_ICONS[k];
          const on = k === icon;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={ICON_NAMES[k]}
              onClick={() => setIcon(k)}
              className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-xs ring-1 transition-colors ${on ? "bg-primary text-gold-light ring-primary" : "bg-surface text-ink-soft ring-line-soft"}`}
            >
              <I className="h-6 w-6" />
              {ICON_NAMES[k]}
            </button>
          );
        })}
      </div>

      <Field label="Your words" hint={`${body.length} / 3000 · guests read this as the chapter's story`}>
        {(id) => (
          <textarea
            id={id}
            className="input min-h-[150px] py-3"
            value={body}
            maxLength={3000}
            onChange={(e) => setBody(e.target.value)}
            placeholder="It was raining, the metro was late, and she was holding the wrong umbrella…"
          />
        )}
      </Field>

      <p className="field-label">Photos or a video</p>
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-2xl bg-surface-2 p-1 ring-1 ring-line-soft" role="tablist">
        {(["photos", "video"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-xl py-2 text-[15px] font-semibold transition-colors ${mode === m ? "bg-primary text-primary-ink shadow" : "text-ink-soft"}`}
          >
            {m === "photos" ? `Photos${photos.length ? ` (${photos.length})` : ""}` : "Video link"}
          </button>
        ))}
      </div>

      {mode === "photos" ? (
        savedVideo ? (
          <div className="card mb-4 p-4 text-[15px] text-ink-soft">
            This chapter has a video. A chapter shows photos or a video, not both.
            <button className="btn btn-ghost btn-block mt-3" disabled={!!busy} onClick={() => void dropVideo()}>Remove the video and add photos</button>
          </div>
        ) : (
          <div className="mb-4">
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <div key={p.id} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface ring-1 ring-line-soft">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.url && <img src={p.url} alt="" className="h-full w-full object-cover" />}
                  <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/70 to-transparent p-1">
                    <button aria-label="Move photo earlier" disabled={!!busy || i === 0} onClick={() => void movePhoto(i, -1)} className="grid h-8 w-8 place-items-center rounded-full text-white disabled:opacity-30"><IconChevronLeft className="h-4 w-4" /></button>
                    <button aria-label="Remove photo" disabled={!!busy} onClick={() => void removePhoto(p.id)} className="grid h-8 w-8 place-items-center rounded-full text-white"><IconTrash className="h-4 w-4" /></button>
                    <button aria-label="Move photo later" disabled={!!busy || i === photos.length - 1} onClick={() => void movePhoto(i, 1)} className="grid h-8 w-8 place-items-center rounded-full text-white disabled:opacity-30"><IconChevronRight className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
              {photos.length < PHOTOS_PER_CHAPTER && (
                <button disabled={!!busy} onClick={() => fileRef.current?.click()} className="grid aspect-[3/4] place-items-center rounded-2xl border-2 border-dashed border-gold/50 text-primary">
                  <span className="text-center"><IconPlus className="mx-auto h-7 w-7" /><span className="mt-1 block text-sm">Add photos</span></span>
                </button>
              )}
            </div>
            <p className="mt-2 text-sm text-ink-soft">Up to {PHOTOS_PER_CHAPTER} - pre-wedding shoot, old favourites. Added straight away; no photos is fine too.</p>
            <input ref={fileRef} type="file" accept="image/*" multiple aria-label="Add chapter photos" className="hidden" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
          </div>
        )
      ) : photos.length > 0 ? (
        <div className="card mb-4 p-4 text-[15px] text-ink-soft">
          This chapter has {photos.length === 1 ? "a photo" : `${photos.length} photos`}. A chapter shows photos or a video, not both - remove them under Photos to use a video here.
        </div>
      ) : (
        <Field
          label="Video link"
          error={linkBad ? "We can show YouTube, Vimeo, Instagram and Google Drive links." : null}
          hint={parsed ? (
            <span className="inline-flex items-center gap-1 text-success"><IconCheck className="h-4 w-4" /> {VIDEO_NAMES[parsed.kind]} video found{parsed.kind === "instagram" || parsed.kind === "drive" ? " - guests tap to open it" : " - plays inside the app"}</span>
          ) : "Paste a YouTube, Vimeo, Instagram or Google Drive link. Videos aren't uploaded, so keep it shared with anyone who has the link."}
        >
          {(id) => <input id={id} className="input" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" />}
        </Field>
      )}

      <div className="card mb-4 flex items-center justify-between gap-3 p-4">
        <span>
          <span className="block font-semibold text-ink">Guests can read this</span>
          <span className="block text-sm text-ink-soft">{visible ? "Shown in the story" : "Draft - only admins see it"}</span>
        </span>
        <Toggle checked={visible} onChange={setVisible} label="Guests can read this" />
      </div>

      <button className="btn btn-primary btn-block" disabled={!!busy} onClick={() => void save()}>{busy ?? "Save chapter"}</button>
      <button className="btn btn-ghost btn-block mt-2 text-danger" disabled={!!busy} onClick={() => void removeChapter()}>
        <IconTrash className="h-4 w-4" /> Delete chapter
      </button>
      {node}
    </Sheet>
  );
}
