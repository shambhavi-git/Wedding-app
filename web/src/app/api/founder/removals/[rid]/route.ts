import { z } from "zod";
import { asService } from "@/lib/server/db";
import { requireFounder } from "@/lib/server/founder";
import { HttpError, body, handle, uuid } from "@/lib/server/http";
import { deleteObjects } from "@/lib/server/storage";

const Schema = z.object({ action: z.enum(["remove", "keep"]) });

/**
 * Act on a wedding admin's "please remove this photo" request: remove it for
 * good (files too), or keep it hidden and close the request.
 */
export const POST = handle<{ rid: string }>(async (req, p) => {
  const rid = uuid.parse(p.rid);
  await requireFounder();
  const b = await body(req, Schema);
  const [r] = await asService((tx) =>
    tx.query<{ wedding_id: string; media_id: string; resolved_at: string | null }>(
      "select wedding_id, media_id, resolved_at from public.removal_requests where id = $1",
      [rid],
    ),
  );
  if (!r) throw new HttpError(404, "not_found");
  if (r.resolved_at) return { ok: true };
  if (b.action === "keep") {
    await asService((tx) => tx.query("update public.removal_requests set resolved_at = now() where id = $1", [rid]));
    return { ok: true };
  }
  const [m] = await asService((tx) =>
    tx.query<{ r2_key: string; thumb_key: string | null; web_key: string | null }>(
      "select r2_key, thumb_key, web_key from public.media where wedding_id = $1 and id = $2",
      [r.wedding_id, r.media_id],
    ),
  );
  if (m) await deleteObjects([m.r2_key, m.thumb_key, m.web_key].filter((k): k is string => Boolean(k)));
  await asService((tx) => tx.query("select public.delete_media($1, $2)", [r.wedding_id, r.media_id]));
  return { ok: true };
});
