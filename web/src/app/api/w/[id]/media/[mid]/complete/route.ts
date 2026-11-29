import { asService, asUser } from "@/lib/server/db";
import { HttpError, handle, requireSession, uuid } from "@/lib/server/http";
import { objectSize } from "@/lib/server/storage";

/**
 * The phone says the upload finished. The server checks the file really is in
 * storage and within limits, then publishes it to the gallery. The phone
 * already re-encoded the photo, which strips location data (EXIF GPS).
 */
export const POST = handle<{ id: string; mid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const mid = uuid.parse(p.mid);
  const s = await requireSession();
  const [row] = await asUser(s, (tx) =>
    tx.query<{ r2_key: string; status: string }>(
      "select r2_key, status from public.media where wedding_id = $1 and id = $2 and uploader_id = auth.uid()",
      [id, mid],
    ),
  );
  if (!row) throw new HttpError(404, "media_not_found");
  if (row.status === "live") return { ok: true, status: "live" };
  if (row.status !== "pending") throw new HttpError(409, "media_not_pending");
  const size = await objectSize(row.r2_key);
  if (size === null) throw new HttpError(409, "upload_missing");
  if (size <= 0 || size > 26214400) {
    await asService((tx) => tx.query("update public.media set status = 'rejected' where wedding_id = $1 and id = $2", [id, mid]));
    throw new HttpError(400, "file_rejected");
  }
  await asService((tx) =>
    tx.query("update public.media set status = 'live', bytes = $3 where wedding_id = $1 and id = $2 and status = 'pending'", [id, mid, size]),
  );
  return { ok: true, status: "live" };
});
