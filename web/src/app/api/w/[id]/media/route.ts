import { z } from "zod";
import { asUser, type Tx } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { createUploadTarget, signedUrls } from "@/lib/server/storage";

type Row = {
  id: string;
  function_id: string;
  uploader_name: string;
  mine: boolean;
  status: string;
  hidden: boolean;
  taken_at: string | null;
  created_at: string;
  width: number | null;
  height: number | null;
  r2_key: string;
  thumb_key: string | null;
};

/**
 * A page of gallery photos the current person may see (RLS), newest first,
 * with short-lived signed URLs. ?since= returns only newer photos (polling).
 */
export const GET = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const url = new URL(req.url);
  const fn = url.searchParams.get("function");
  const before = url.searchParams.get("before");
  const since = url.searchParams.get("since");
  const mine = url.searchParams.get("mine") === "1";
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 60) || 60, 120);
  if (fn) uuid.parse(fn);
  for (const t of [before, since]) if (t && Number.isNaN(Date.parse(t))) throw new HttpError(400, "invalid_input");

  const rows = await asUser(s, (tx) =>
    tx.query<Row>(
      `select id, function_id, uploader_name, (uploader_id = auth.uid()) as mine, status,
              (hidden_at is not null) as hidden, taken_at, created_at, width, height, r2_key, thumb_key
       from public.media
       where wedding_id = $1
         and ($2::uuid is null or function_id = $2::uuid)
         and ($3::timestamptz is null or created_at < $3::timestamptz)
         and ($4::timestamptz is null or created_at > $4::timestamptz)
         and (not $5 or uploader_id = auth.uid())
       order by created_at desc, id desc
       limit $6`,
      [id, fn, before, since, mine, limit],
    ),
  );
  const keys = rows.flatMap((r) => (r.thumb_key ? [r.thumb_key, r.r2_key] : [r.r2_key]));
  const urls = await signedUrls(keys, 3 * 3600);
  return {
    items: rows.map((r) => ({
      id: r.id,
      functionId: r.function_id,
      uploaderName: r.uploader_name,
      mine: r.mine,
      status: r.status,
      hidden: r.hidden,
      takenAt: r.taken_at,
      createdAt: r.created_at,
      width: r.width,
      height: r.height,
      thumbUrl: urls[r.thumb_key ?? r.r2_key] ?? null,
      fullUrl: urls[r.r2_key] ?? null,
    })),
    nextBefore: rows.length === limit ? rows[rows.length - 1].created_at : null,
  };
});

const Create = z.object({
  id: uuid,
  functionId: uuid.nullable().optional(),
  contentType: z.enum(["image/jpeg", "image/webp", "image/png", "image/heic", "image/heif"]),
  bytes: z.number().int().positive().max(26214400),
  width: z.number().int().positive().max(20000).nullable().optional(),
  height: z.number().int().positive().max(20000).nullable().optional(),
  takenAt: z.string().datetime({ offset: true }).nullable().optional(),
  hasThumb: z.boolean().optional(),
});

async function targets(tx: Tx, weddingId: string, mediaId: string) {
  const [r] = await tx.query<{ r2_key: string; thumb_key: string | null; function_id: string; status: string; name: string; content_type: string }>(
    `select md.r2_key, md.thumb_key, md.function_id, md.status, md.content_type, f.name
     from public.media md join public.functions f on f.wedding_id = md.wedding_id and f.id = md.function_id
     where md.wedding_id = $1 and md.id = $2 and md.uploader_id = auth.uid()`,
    [weddingId, mediaId],
  );
  if (!r) throw new HttpError(404, "media_not_found");
  return {
    id: mediaId,
    status: r.status,
    functionId: r.function_id,
    functionName: r.name,
    uploads: {
      orig: await createUploadTarget(r.r2_key, r.content_type),
      thumb: r.thumb_key ? await createUploadTarget(r.thumb_key, "image/jpeg") : null,
    },
  };
}

/**
 * Register a photo before uploading it. The database checks the person may
 * post to that function (or files it by when it was taken), then the phone
 * gets one-time upload URLs. Safe to retry with the same id.
 */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Create);
  return asUser(s, async (tx) => {
    const [existing] = await tx.query("select 1 from public.media where wedding_id = $1 and id = $2", [id, b.id]);
    if (!existing) {
      await tx.query(
        `insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, content_type, bytes, width, height, taken_at, thumb_key)
         values ($1, $2, $3::uuid, auth.uid(), '', $4, $5, $6, $7, $8::timestamptz,
                 $9)`,
        [id, b.id, b.functionId ?? null, b.contentType, b.bytes, b.width ?? null, b.height ?? null, b.takenAt ?? null,
         b.hasThumb ? `w/${id}/m/${b.id}/thumb.jpg` : null],
      );
    }
    return targets(tx, id, b.id);
  });
});
