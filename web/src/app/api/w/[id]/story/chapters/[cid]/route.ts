import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { deleteObjects } from "@/lib/server/storage";
import { ChapterFields, chapterColumns, requireStoryPack } from "@/components/story/server";

/** Edit a chapter: words, when and where, icon, video link, shown to guests or not. */
export const PATCH = handle<{ id: string; cid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const cid = uuid.parse(p.cid);
  const s = await requireSession();
  const b = await body(req, ChapterFields);
  const cols = chapterColumns(b);
  const sets: string[] = [];
  const vals: unknown[] = [id, cid];
  for (const [k, v] of Object.entries(cols)) {
    if (v === undefined) continue;
    vals.push(v);
    sets.push(`${k} = $${vals.length}`);
  }
  if (!sets.length) return { ok: true };
  const n = await asUser(s, async (tx) => {
    await requireStoryPack(tx, id);
    const rows = await tx.query(`update public.story_chapters set ${sets.join(", ")} where wedding_id = $1 and id = $2 returning id`, vals);
    return rows.length;
  });
  if (!n) throw new HttpError(403, "not_allowed");
  return { ok: true };
});

/** Delete a chapter with its photos (files too). */
export const DELETE = handle<{ id: string; cid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const cid = uuid.parse(p.cid);
  const s = await requireSession();
  const keys = await asUser(s, async (tx) => {
    await requireStoryPack(tx, id);
    const photos = await tx.query<{ storage_key: string }>(
      "select storage_key from public.story_photos where wedding_id = $1 and chapter_id = $2",
      [id, cid],
    );
    const rows = await tx.query("delete from public.story_chapters where wedding_id = $1 and id = $2 returning id", [id, cid]);
    if (!rows.length) throw new HttpError(403, "not_allowed");
    return photos.map((r) => r.storage_key);
  });
  await deleteObjects(keys);
  return { ok: true };
});
