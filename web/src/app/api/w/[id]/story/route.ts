import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { createUploadTarget, signedUrls } from "@/lib/server/storage";

type ChapterRow = {
  id: string;
  sort: number;
  title: string;
  when_label: string | null;
  place: string | null;
  body: string | null;
  icon: string;
  video_kind: string | null;
  video_ref: string | null;
  hidden: boolean;
};
type PhotoRow = { id: string; chapter_id?: string; storage_key: string; width: number | null; height: number | null; sort: number; status: string };

/**
 * The whole story for the person asking: the couple photos (home screen
 * slideshow) and the chapters with their photos and video. The database
 * decides what each person sees: guests get published chapters only while the
 * story is on for their wedding; admins also get drafts.
 */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const { couple, chapters, photos } = await asUser(s, async (tx) => ({
    couple: await tx.query<PhotoRow>(
      "select id, storage_key, width, height, sort, status from public.couple_photos where wedding_id = $1 order by sort, created_at",
      [id],
    ),
    chapters: await tx.query<ChapterRow>(
      `select id, sort, title, when_label, place, body, icon, video_kind, video_ref, hidden
       from public.story_chapters where wedding_id = $1 order by sort, created_at`,
      [id],
    ),
    photos: await tx.query<PhotoRow>(
      `select id, chapter_id, storage_key, width, height, sort, status
       from public.story_photos where wedding_id = $1 and status = 'live' order by sort, created_at`,
      [id],
    ),
  }));
  const live = couple.filter((r) => r.status === "live");
  const urls = await signedUrls([...live, ...photos].map((r) => r.storage_key), 12 * 3600);
  const pic = (r: PhotoRow) => ({ id: r.id, url: urls[r.storage_key] ?? null, width: r.width, height: r.height, sort: r.sort });
  return {
    photos: live.map(pic),
    chapters: chapters.map((c) => ({
      id: c.id,
      sort: c.sort,
      title: c.title,
      when_label: c.when_label,
      place: c.place,
      body: c.body,
      icon: c.icon,
      hidden: c.hidden,
      video: c.video_kind && c.video_ref ? { kind: c.video_kind, ref: c.video_ref } : null,
      photos: photos.filter((ph) => ph.chapter_id === c.id).map(pic).filter((ph) => ph.url),
    })),
  };
});

const Create = z.object({
  id: uuid,
  width: z.number().int().positive().max(20000),
  height: z.number().int().positive().max(20000),
});

/**
 * Start a couple photo upload. Needs the "setup" control and a pack with the
 * couple story (drafts on Utsav/Shahi can set it up before paying); the
 * database also enforces the 12-photo limit.
 */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Create);
  const key = `w/${id}/c/${b.id}.jpg`;
  await asUser(s, async (tx) => {
    const [ok] = await tx.query<{ allowed: boolean }>(
      `select exists (select 1 from public.pack_features pf join public.weddings w on w.pack_id = pf.pack_id
                      where w.id = $1 and pf.feature_id = 'couple_story') as allowed`,
      [id],
    );
    if (!ok?.allowed) throw new HttpError(403, "feature_locked");
    await tx.query(
      `insert into public.couple_photos (wedding_id, id, storage_key, width, height, sort, created_by)
       values ($1, $2, $3, $4, $5, (select coalesce(max(sort), 0) + 1 from public.couple_photos where wedding_id = $1), auth.uid())
       on conflict do nothing`,
      [id, b.id, key, b.width, b.height],
    );
  });
  return { upload: await createUploadTarget(key, "image/jpeg") };
});
