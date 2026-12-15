import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { deleteObjects, objectSize } from "@/lib/server/storage";

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete") }),
  z.object({ action: z.literal("sort"), sort: z.number().int().min(0).max(1000) }),
]);

/** Finish an upload (the file must really be there) or move a photo within its chapter. */
export const POST = handle<{ id: string; cid: string; pid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const cid = uuid.parse(p.cid);
  const pid = uuid.parse(p.pid);
  const s = await requireSession();
  const b = await body(req, Schema);
  if (b.action === "complete") {
    const size = await objectSize(`w/${id}/c/${pid}.jpg`);
    if (!size) throw new HttpError(400, "upload_missing");
    if (size > 15 * 1024 * 1024) throw new HttpError(400, "file_too_large");
  }
  const n = await asUser(s, async (tx) => {
    const rows =
      b.action === "complete"
        ? await tx.query("update public.story_photos set status = 'live' where wedding_id = $1 and chapter_id = $2 and id = $3 returning id", [id, cid, pid])
        : await tx.query("update public.story_photos set sort = $4 where wedding_id = $1 and chapter_id = $2 and id = $3 returning id", [id, cid, pid, b.sort]);
    return rows.length;
  });
  if (!n) throw new HttpError(403, "not_allowed");
  return { ok: true };
});

/** Take a photo out of its chapter (file too). */
export const DELETE = handle<{ id: string; cid: string; pid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const cid = uuid.parse(p.cid);
  const pid = uuid.parse(p.pid);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query<{ storage_key: string }>(
      "delete from public.story_photos where wedding_id = $1 and chapter_id = $2 and id = $3 returning storage_key",
      [id, cid, pid],
    ),
  );
  if (!rows.length) throw new HttpError(403, "not_allowed");
  await deleteObjects([rows[0].storage_key]);
  return { ok: true };
});
