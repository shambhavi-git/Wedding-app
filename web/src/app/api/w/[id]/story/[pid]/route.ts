import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { deleteObjects, objectSize } from "@/lib/server/storage";

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete") }),
  z.object({ action: z.literal("sort"), sort: z.number().int().min(0).max(1000) }),
]);

/** Finish an upload (the file must really be there) or move a photo in the story. */
export const POST = handle<{ id: string; pid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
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
        ? await tx.query("update public.couple_photos set status = 'live' where wedding_id = $1 and id = $2 returning id", [id, pid])
        : await tx.query("update public.couple_photos set sort = $3 where wedding_id = $1 and id = $2 returning id", [id, pid, b.sort]);
    return rows.length;
  });
  if (!n) throw new HttpError(403, "not_allowed");
  return { ok: true };
});

/** Admins take a couple photo out of the story (these are the couple's own, not guests' memories). */
export const DELETE = handle<{ id: string; pid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const pid = uuid.parse(p.pid);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query<{ storage_key: string }>("delete from public.couple_photos where wedding_id = $1 and id = $2 returning storage_key", [id, pid]),
  );
  if (!rows.length) throw new HttpError(403, "not_allowed");
  await deleteObjects([rows[0].storage_key]);
  return { ok: true };
});
