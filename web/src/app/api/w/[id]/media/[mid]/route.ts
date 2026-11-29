import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { signedUrls } from "@/lib/server/storage";

/** Download the full photo with a friendly file name (only if you can see it). */
export const GET = handle<{ id: string; mid: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const mid = uuid.parse(p.mid);
  const s = await requireSession();
  const [row] = await asUser(s, (tx) =>
    tx.query<{ r2_key: string; fn: string; title: string; n: number }>(
      `select md.r2_key, f.name as fn, w.title,
              (select count(*)::int from public.media x where x.wedding_id = md.wedding_id and x.function_id = md.function_id
                 and x.created_at <= md.created_at) as n
       from public.media md
       join public.functions f on f.wedding_id = md.wedding_id and f.id = md.function_id
       join public.weddings w on w.id = md.wedding_id
       where md.wedding_id = $1 and md.id = $2`,
      [id, mid],
    ),
  );
  if (!row) throw new HttpError(404, "media_not_found");
  const ext = row.r2_key.split(".").pop();
  const name = `${row.title} - ${row.fn} - ${String(row.n).padStart(3, "0")}.${ext}`.replace(/[^\w &.-]+/g, "");
  const urls = await signedUrls([row.r2_key], 600, name);
  const url = urls[row.r2_key];
  if (!url) throw new HttpError(404, "media_not_found");
  return Response.redirect(new URL(url, _req.url), 302);
});

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("hide") }),
  z.object({ action: z.literal("unhide") }),
  z.object({ action: z.literal("request_removal"), reason: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("move"), functionId: uuid }),
  z.object({ action: z.literal("report"), reason: z.string().trim().max(500).optional() }),
]);

/** Moderation and reporting. The database checks who may do what. */
export const POST = handle<{ id: string; mid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const mid = uuid.parse(p.mid);
  const s = await requireSession();
  const b = await body(req, Schema);
  await asUser(s, async (tx) => {
    switch (b.action) {
      case "hide":
      case "unhide":
        await tx.query("select public.set_media_hidden($1, $2, $3)", [id, mid, b.action === "hide"]);
        break;
      case "request_removal":
        await tx.query("select public.request_media_removal($1, $2, $3)", [id, mid, b.reason ?? null]);
        break;
      case "move":
        await tx.query("select public.move_media($1, $2, $3)", [id, mid, b.functionId]);
        break;
      case "report":
        await tx.query(
          `insert into public.media_reports (wedding_id, media_id, reporter_id, reason) values ($1, $2, auth.uid(), $3)
           on conflict (wedding_id, media_id, reporter_id) do nothing`,
          [id, mid, b.reason ?? null],
        );
        break;
    }
  });
  return { ok: true };
});
