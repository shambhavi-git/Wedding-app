import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";
import { createUploadTarget, deleteObjects } from "@/lib/server/storage";
import { requireStoryPack } from "@/components/story/server";

const Create = z.object({
  id: uuid,
  width: z.number().int().positive().max(20000),
  height: z.number().int().positive().max(20000),
});

/**
 * Start a chapter photo upload (setup control, Utsav/Shahi). The database
 * keeps a chapter to photos OR a video, at most 8 photos a chapter. Uploads
 * that never finished (over an hour old) are cleared first so they never take
 * a place.
 */
export const POST = handle<{ id: string; cid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const cid = uuid.parse(p.cid);
  const s = await requireSession();
  const b = await body(req, Create);
  const key = `w/${id}/c/${b.id}.jpg`;
  const stale = await asUser(s, async (tx) => {
    await requireStoryPack(tx, id);
    const old = await tx.query<{ storage_key: string }>(
      `delete from public.story_photos where wedding_id = $1 and status = 'pending' and created_at < now() - interval '1 hour'
       returning storage_key`,
      [id],
    );
    await tx.query(
      `insert into public.story_photos (wedding_id, id, chapter_id, storage_key, width, height, sort, created_by)
       values ($1, $2, $3, $4, $5, $6,
               (select coalesce(max(sort), 0) + 1 from public.story_photos where wedding_id = $1 and chapter_id = $3), auth.uid())
       on conflict (wedding_id, id) do nothing`,
      [id, b.id, cid, key, b.width, b.height],
    );
    return old.map((r) => r.storage_key);
  });
  if (stale.length) await deleteObjects(stale);
  return { upload: await createUploadTarget(key, "image/jpeg") };
});
