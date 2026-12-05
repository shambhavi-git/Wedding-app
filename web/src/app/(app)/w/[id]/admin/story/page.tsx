"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { can } from "@/lib/client/types";
import { prepareCouplePhoto, putToTarget } from "@/lib/client/image";
import { packById } from "@/lib/packs";
import { BackHeader, Sheet, Spinner, useConfirm, useToast } from "@/components/ui/kit";
import { StoryHero } from "@/components/app/StoryHero";
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconEdit, IconEye, IconEyeOff, IconLock, IconPlus, IconTrash } from "@/components/motifs/Icons";
import { weddingDates } from "@/lib/client/format";
import { ChapterGlyph } from "@/components/story/ChapterIcon";
import { ChapterEditor } from "@/components/story/ChapterEditor";
import { storyError } from "@/components/story/errors";
import { VIDEO_NAMES } from "@/components/story/video";
import type { ChapterIcon, StoryData } from "@/components/story/types";

const MAX = 12;
const MAX_CHAPTERS = 20;

/** Ideas to start from: saved as drafts the couple fills in (or deletes). */
const IDEAS: { title: string; icon: ChapterIcon }[] = [
  { title: "How we met", icon: "heart" },
  { title: "Our first date", icon: "coffee" },
  { title: "The proposal", icon: "ring" },
  { title: "Pre-wedding shoot", icon: "camera" },
  { title: "Our first trip", icon: "travel" },
  { title: "Meeting the families", icon: "home" },
  { title: "Our song", icon: "music" },
];

/**
 * Our story: chapters (words, photos or a video link) for the guests' story
 * screen, and up to 12 photos of the two of you for the home screen arch.
 */
export default function Story() {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const w = b.wedding;
  const { data, loading, reload } = useLoad<StoryData>(`/api/w/${w.id}/story`);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const included = Boolean(b.features.find((f) => f.feature_id === "couple_story")?.included);
  const editable = can(b.me, "setup");
  const photos = data?.photos ?? [];
  const chapters = data?.chapters ?? [];
  const editingIndex = chapters.findIndex((c) => c.id === editing);
  const refresh = async () => {
    await Promise.all([reload(), b.refresh()]);
  };

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast(storyError(e), "error");
      await reload();
    } finally {
      setBusy(null);
    }
  }

  const startIdeas = () =>
    run("Adding chapters…", async () => {
      await api(`/api/w/${w.id}/story/chapters`, { body: { starters: ["met", "date", "proposal", "shoot"] } });
      await refresh();
      toast("Four chapters added as drafts - fill them in, or delete any you don't need");
    });

  const createChapter = (title: string, icon: ChapterIcon) =>
    run("Adding…", async () => {
      const r = await api<{ id: string }>(`/api/w/${w.id}/story/chapters`, { body: { title, icon, hidden: true } });
      await refresh();
      setAdding(false);
      setNewTitle("");
      setEditing(r.id);
    });

  const moveChapter = (i: number, d: number) =>
    run("Saving order…", async () => {
      const j = i + d;
      if (j < 0 || j >= chapters.length) return;
      const order = chapters.map((c) => c.id);
      [order[i], order[j]] = [order[j], order[i]];
      await api(`/api/w/${w.id}/story/chapters`, { method: "PUT", body: { order } });
      await refresh();
    });

  const toggleHidden = (id: string, hidden: boolean) =>
    run("Saving…", async () => {
      await api(`/api/w/${w.id}/story/chapters/${id}`, { method: "PATCH", body: { hidden } });
      await refresh();
      toast(hidden ? "Hidden from guests" : "Guests can read it now");
    });

  async function removeChapter(id: string, title: string) {
    if (!(await confirm({ title: `Delete "${title}"?`, body: "The chapter and its photos are removed for everyone.", action: "Delete chapter", danger: true }))) return;
    await run("Deleting…", async () => {
      await api(`/api/w/${w.id}/story/chapters/${id}`, { method: "DELETE" });
      await refresh();
    });
  }

  async function addCouple(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX - photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) toast(`Room for ${room} more - the first ${room} are being added.`);
    await run("Adding…", async () => {
      for (const [n, f] of list.entries()) {
        setBusy(`Adding ${n + 1} of ${list.length}…`);
        const p = await prepareCouplePhoto(f);
        const id = crypto.randomUUID();
        const { upload } = await api<{ upload: { url: string; headers: Record<string, string> } }>(`/api/w/${w.id}/story`, { body: { id, width: p.width, height: p.height } });
        try {
          await putToTarget(upload, p.blob);
          await api(`/api/w/${w.id}/story/${id}`, { body: { action: "complete" } });
        } catch (e) {
          await api(`/api/w/${w.id}/story/${id}`, { method: "DELETE" }).catch(() => {});
          throw e;
        }
      }
      await refresh();
      toast("Added to your story");
    });
  }

  const moveCouple = (i: number, d: number) =>
    run("Saving order…", async () => {
      const j = i + d;
      if (j < 0 || j >= photos.length) return;
      const order = [...photos];
      [order[i], order[j]] = [order[j], order[i]];
      await Promise.all(order.map((p, n) => (p.sort === n + 1 ? null : api(`/api/w/${w.id}/story/${p.id}`, { body: { action: "sort", sort: n + 1 } }))));
      await refresh();
    });

  async function removeCouple(id: string) {
    if (!(await confirm({ title: "Take this photo out of your story?", action: "Remove", danger: true }))) return;
    await run("Removing…", async () => {
      await api(`/api/w/${w.id}/story/${id}`, { method: "DELETE" });
      await refresh();
    });
  }

  const preview = (
    <Link href={`/w/${w.id}/story`} className="flex h-11 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold text-primary shadow-sm ring-1 ring-line-soft">
      <IconEye className="h-4 w-4" /> Preview
    </Link>
  );

  return (
    <main className="page pb-10">
      <BackHeader kicker="The couple" title="Our story" back={`/w/${w.id}/admin/more`} right={included ? preview : undefined} />
      <div className="space-y-4 px-4">
        {!included ? (
          <div className="card-dark p-6 text-center">
            <IconLock className="mx-auto h-8 w-8 text-gold-light" />
            <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Part of {packById("utsav")?.name} and {packById("shahi")?.name}</p>
            <p className="mt-1 text-primary-ink/80">Tell guests your story in chapters - how you met, the proposal, your pre-wedding shoot - with words, photos and video links, on a gold timeline that comes alive as they scroll. Plus up to 12 photos of the two of you inside the palace arch on every guest&apos;s home screen.</p>
            <Link href={`/w/${w.id}/admin/billing`} className="btn btn-gold btn-block mt-5">See upgrade</Link>
          </div>
        ) : loading ? (
          <div className="py-10"><Spinner /></div>
        ) : (
          <>
            {/* ------------------------------------------------ chapters */}
            <section>
              <p className="kicker">Chapters</p>
              <h2 className="title text-[26px]">Your story, chapter by chapter</h2>
              <p className="mt-1 text-[15px] text-ink-soft">Each chapter has your words, and photos or a video link. Guests scroll through them on a gold timeline. Drafts stay hidden until you switch them on.</p>
            </section>

            {chapters.length === 0 ? (
              <div className="card-royal px-5 py-6 text-center">
                <p className="font-display text-2xl font-semibold text-primary">Start with four ready chapters</p>
                <p className="mt-1 text-[15px] text-ink-soft">How we met · Our first date · The proposal · Pre-wedding shoot. They&apos;re saved as drafts: fill in what you like and delete the rest.</p>
                {editable ? (
                  <>
                    <button className="btn btn-primary btn-block mt-4" disabled={!!busy} onClick={() => void startIdeas()}>{busy ?? "Use these four"}</button>
                    <button className="btn btn-ghost btn-block mt-2" disabled={!!busy} onClick={() => setAdding(true)}>Write my own chapter</button>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-ink-soft">The main owner can give you itinerary controls to write the story.</p>
                )}
              </div>
            ) : (
              <ol className="space-y-3">
                {chapters.map((c, i) => {
                  const n = c.photos.length;
                  const media = c.video ? `Video · ${VIDEO_NAMES[c.video.kind]}` : n ? `${n} photo${n === 1 ? "" : "s"}` : "Words only";
                  return (
                    <li key={c.id} className="card p-4">
                      <div className="flex items-start gap-3">
                        <span className={`grid h-11 w-11 flex-none place-items-center rounded-full ${c.hidden ? "bg-surface-2 text-ink-soft ring-1 ring-line" : "bg-primary text-gold-light"}`}>
                          <ChapterGlyph icon={c.icon} className="h-5 w-5" />
                        </span>
                        <button className="min-w-0 flex-1 text-left" disabled={!editable} onClick={() => setEditing(c.id)} aria-label={`Edit ${c.title}`}>
                          <span className="kicker block truncate">Chapter {i + 1}{c.when_label ? ` · ${c.when_label}` : ""}</span>
                          <span className="block truncate font-display text-xl font-semibold text-primary">{c.title}</span>
                          <span className="block truncate text-sm text-ink-soft">{c.body ? c.body.slice(0, 80) : "No words yet"}</span>
                          <span className="mt-1.5 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-gold-pale/70 px-2 py-0.5 text-xs text-gold-deep">{media}</span>
                            <span className={`rounded-full px-2 py-0.5 text-xs ${c.hidden ? "bg-surface-2 text-ink-soft ring-1 ring-line-soft" : "bg-success/10 text-success"}`}>{c.hidden ? "Draft · only admins" : "Guests see this"}</span>
                          </span>
                        </button>
                      </div>
                      {editable && (
                        <div className="mt-3 flex items-center justify-between border-t border-line-soft pt-2">
                          <div className="flex">
                            <button aria-label="Move up" disabled={!!busy || i === 0} onClick={() => void moveChapter(i, -1)} className="grid h-10 w-10 place-items-center rounded-full text-primary disabled:opacity-30"><IconChevronDown className="h-5 w-5 rotate-180" /></button>
                            <button aria-label="Move down" disabled={!!busy || i === chapters.length - 1} onClick={() => void moveChapter(i, 1)} className="grid h-10 w-10 place-items-center rounded-full text-primary disabled:opacity-30"><IconChevronDown className="h-5 w-5" /></button>
                          </div>
                          <div className="flex items-center gap-1">
                            <button aria-label={c.hidden ? "Show to guests" : "Hide from guests"} disabled={!!busy} onClick={() => void toggleHidden(c.id, !c.hidden)} className="grid h-10 w-10 place-items-center rounded-full text-primary">
                              {c.hidden ? <IconEye className="h-5 w-5" /> : <IconEyeOff className="h-5 w-5" />}
                            </button>
                            <button aria-label="Delete chapter" disabled={!!busy} onClick={() => void removeChapter(c.id, c.title)} className="grid h-10 w-10 place-items-center rounded-full text-danger"><IconTrash className="h-5 w-5" /></button>
                            <button disabled={!!busy} onClick={() => setEditing(c.id)} className="btn btn-sm btn-ghost"><IconEdit className="h-4 w-4" /> Edit</button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {editable && chapters.length > 0 && chapters.length < MAX_CHAPTERS && (
              <button className="btn btn-primary btn-block" disabled={!!busy} onClick={() => setAdding(true)}>
                <IconPlus className="h-5 w-5" /> Add a chapter
              </button>
            )}
            {chapters.length >= MAX_CHAPTERS && <p className="text-center text-sm text-ink-soft">Your story has all {MAX_CHAPTERS} chapters it can hold.</p>}
            {busy && <p className="text-center text-sm text-ink-soft">{busy}</p>}

            {/* ------------------------------------------------ couple photos */}
            <div className="hairline my-2" />
            <section>
              <p className="kicker">Home screen</p>
              <h2 className="title text-[26px]">Photos of the two of you</h2>
              <p className="mt-1 text-[15px] text-ink-soft">Up to {MAX} photos - they drift and dissolve inside the arch on every guest&apos;s home screen, and on the cover of your story.</p>
            </section>
            {photos.some((p) => p.url) && (
              <div className="card overflow-hidden pb-6 pt-2">
                <p className="kicker text-center">What guests see</p>
                <StoryHero photos={photos.filter((p): p is typeof p & { url: string } => Boolean(p.url))} one={w.couple_one ?? ""} two={w.couple_two ?? ""} dates={weddingDates(w.starts_on, w.ends_on)} city={w.city} />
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
                      <button aria-label="Move earlier" disabled={!!busy || i === 0} onClick={() => void moveCouple(i, -1)} className="grid h-8 w-8 place-items-center rounded-full text-white disabled:opacity-30"><IconChevronLeft className="h-4 w-4" /></button>
                      <button aria-label="Remove" disabled={!!busy} onClick={() => void removeCouple(p.id)} className="grid h-8 w-8 place-items-center rounded-full text-white"><IconTrash className="h-4 w-4" /></button>
                      <button aria-label="Move later" disabled={!!busy || i === photos.length - 1} onClick={() => void moveCouple(i, 1)} className="grid h-8 w-8 place-items-center rounded-full text-white disabled:opacity-30"><IconChevronRight className="h-4 w-4" /></button>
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
            <p className="text-center text-sm text-ink-soft">{`${photos.length} of ${MAX}`}</p>
            <input ref={fileRef} type="file" accept="image/*" multiple aria-label="Add photos of the two of you" className="hidden" onChange={(e) => { void addCouple(e.target.files); e.target.value = ""; }} />
            {!editable && <p className="text-center text-sm text-ink-soft">The main owner can give you itinerary controls to change the story.</p>}
          </>
        )}
      </div>

      <Sheet open={adding} onClose={() => !busy && setAdding(false)} title="New chapter">
        <p className="field-label">Start from an idea</p>
        <div className="mb-4 flex flex-wrap gap-2">
          {IDEAS.filter((x) => !chapters.some((c) => c.title === x.title)).map((x) => (
            <button key={x.title} className="chip" disabled={!!busy} onClick={() => void createChapter(x.title, x.icon)}>
              <ChapterGlyph icon={x.icon} className="h-4 w-4" /> {x.title}
            </button>
          ))}
        </div>
        <label htmlFor="new-chapter" className="field-label">Or your own title</label>
        <input id="new-chapter" className="input" value={newTitle} maxLength={80} placeholder="The day we got a dog" onChange={(e) => setNewTitle(e.target.value)} />
        <button className="btn btn-primary btn-block mt-4" disabled={!!busy || !newTitle.trim()} onClick={() => void createChapter(newTitle.trim(), "heart")}>
          {busy ?? "Create chapter"}
        </button>
        <p className="mt-2 text-center text-sm text-ink-soft">It starts as a draft only admins see.</p>
      </Sheet>

      {editing && editingIndex >= 0 && (
        <ChapterEditor key={editing} weddingId={w.id} chapter={chapters[editingIndex]} number={editingIndex + 1} onClose={() => setEditing(null)} onChanged={refresh} />
      )}
      {node}
    </main>
  );
}
