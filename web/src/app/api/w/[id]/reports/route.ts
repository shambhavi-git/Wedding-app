import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";
import { signedUrls } from "@/lib/server/storage";

/** Open photo reports, for admins (takedown within 24h - IT Rules). */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const rows = await asUser(s, (tx) =>
    tx.query<{ id: string; media_id: string; reason: string | null; created_at: string; reporter: string; uploader_name: string; thumb_key: string | null; r2_key: string; hidden: boolean }>(
      `select r.id, r.media_id, r.reason, r.created_at, m.display_name as reporter,
              md.uploader_name, md.thumb_key, md.r2_key, (md.hidden_at is not null) as hidden
       from public.media_reports r
       join public.media md on md.wedding_id = r.wedding_id and md.id = r.media_id
       left join public.memberships m on m.wedding_id = r.wedding_id and m.user_id = r.reporter_id
       where r.wedding_id = $1 and r.resolved_at is null and md.status <> 'deleted'
       order by r.created_at`,
      [id],
    ),
  );
  const urls = await signedUrls(rows.map((r) => r.thumb_key ?? r.r2_key), 3600);
  return { reports: rows.map(({ thumb_key, r2_key, ...r }) => ({ ...r, thumbUrl: urls[thumb_key ?? r2_key] ?? null })) };
});

const Schema = z.object({ reportId: uuid });

export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Schema);
  await asUser(s, (tx) => tx.query("select public.resolve_media_report($1, $2)", [id, b.reportId]));
  return { ok: true };
});
