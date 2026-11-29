import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { createUploadTarget, signedUrls } from "@/lib/server/storage";

/** Couple photos for the admin screen (finished ones, with links). */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query<{ id: string; storage_key: string; width: number | null; height: number | null; sort: number; status: string }>(
      "select id, storage_key, width, height, sort, status from public.couple_photos where wedding_id = $1 order by sort, created_at",
      [id],
    ),
  );
  const live = rows.filter((r) => r.status === "live");
  const urls = await signedUrls(live.map((r) => r.storage_key), 3600);
  return { photos: live.map((r) => ({ id: r.id, url: urls[r.storage_key] ?? null, width: r.width, height: r.height, sort: r.sort })) };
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
