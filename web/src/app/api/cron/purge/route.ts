import { asService } from "@/lib/server/db";
import { deleteObjects } from "@/lib/server/storage";

export const maxDuration = 60;

/**
 * Daily (03:00 India time): galleries past their pack's retention date are
 * closed - photos, couple photos and invite files are deleted from storage, photo rows are
 * removed, and the wedding is archived. Database rules already hide these
 * photos from the moment the date passes; this frees the storage.
 * Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const due = await asService((tx) =>
    tx.query<{ id: string }>(
      "select id from public.weddings where purge_after is not null and purge_after < current_date and status <> 'archived' limit 20",
    ),
  );
  const done: { wedding: string; files: number }[] = [];
  for (const { id } of due) {
    const keys = await asService(async (tx) => {
      const media = await tx.query<{ k: string }>(
        `select unnest(array[r2_key, thumb_key, web_key]) as k from public.media where wedding_id = $1`,
        [id],
      );
      const invites = await tx.query<{ k: string }>("select file_key as k from public.parse_jobs where wedding_id = $1", [id]);
      const couple = await tx.query<{ k: string }>("select storage_key as k from public.couple_photos where wedding_id = $1", [id]);
      const story = await tx.query<{ k: string }>("select storage_key as k from public.story_photos where wedding_id = $1", [id]);
      return [...media, ...invites, ...couple, ...story].map((r) => r.k).filter(Boolean);
    });
    await deleteObjects(keys);
    await asService(async (tx) => {
      await tx.query("delete from public.media where wedding_id = $1", [id]);
      await tx.query("delete from public.couple_photos where wedding_id = $1", [id]);
      await tx.query("delete from public.story_photos where wedding_id = $1", [id]);
      await tx.query("update public.weddings set status = 'archived' where id = $1", [id]);
      await tx.query(
        "insert into public.audit_log (wedding_id, actor_id, action, target) values ($1, null, 'gallery.closed', $2)",
        [id, JSON.stringify({ files: keys.length })],
      );
    });
    done.push({ wedding: id, files: keys.length });
  }
  return Response.json({ ok: true, closed: done });
}
