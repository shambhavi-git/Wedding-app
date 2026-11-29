import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { createUploadTarget, deleteObjects, objectSize } from "@/lib/server/storage";

const key = (id: string) => `w/${id}/brand/monogram.png`;

/** Can the current person change the wedding's look? (database decides, "setup" control) */
async function canEdit(s: Awaited<ReturnType<typeof requireSession>>, id: string) {
  const rows = await asUser(s, (tx) => tx.query("update public.weddings set hashtag = hashtag where id = $1 returning id", [id]));
  if (!rows.length) throw new HttpError(403, "not_allowed");
}

/** Start uploading the couple's designed initials (a PNG prepared on the phone). */
export const POST = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  await canEdit(s, id);
  return { upload: await createUploadTarget(key(id), "image/png") };
});

const Done = z.object({ action: z.literal("complete") });

/** The upload finished: check the file is really there, then use it everywhere. */
export const PUT = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  await body(req, Done);
  const size = await objectSize(key(id));
  if (!size) throw new HttpError(400, "upload_missing");
  if (size > 4 * 1024 * 1024) throw new HttpError(400, "file_too_large");
  const rows = await asUser(s, (tx) =>
    tx.query("update public.weddings set monogram_key = $2 where id = $1 returning id", [id, key(id)]),
  );
  if (!rows.length) throw new HttpError(403, "not_allowed");
  return { ok: true };
});

/** Go back to the drawn initials. */
export const DELETE = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query("update public.weddings set monogram_key = null where id = $1 returning id", [id]),
  );
  if (!rows.length) throw new HttpError(403, "not_allowed");
  await deleteObjects([key(id)]);
  return { ok: true };
});
